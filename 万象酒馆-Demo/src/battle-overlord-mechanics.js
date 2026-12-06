import { NEGATIVE_STATUSES, statusStacks } from './status-rules.js';
import { combatScale } from './combat-scale.js';
import { DAMAGE_TYPE_IDS, damageTypeMeta, isDamageType } from './damage-types.js';
import {
  createBreakWindow,
  partyAvailableDamageTypes,
  pickIronCoachWeaknesses,
  resolveEnemyBreakProfile,
} from './octopath.js';

export const PATROLLER_LEGS_TOTAL = 6;
export const SHARK_BREACH_MOVES = new Set(['破浪跃噬', '飞瀑俯冲', '断浪咬']);
export const SHARK_SUBMERGE_MOVES = new Set(['天瀑裂潮', '瀑压水吐', '狂澜水炮']);
export const CLOCK_TEMPORAL_MOVES = new Set(['星盘鸣响', '时序校准', '逆转钟律', '十二时鸣']);

const ROMAN_TWELVE = Object.freeze([
  'XII',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
]);

const XIER_CLOCK_RESONANCE_LINE =
  '同源星轨共鸣：希尔腰间与圣殿穹顶的遗光时序纹章同时亮起，十二刻星轨与古刻律微微呼应。';

export function reliclightClockRoman(hand = 0) {
  const clamped = Math.max(0, Math.min(12, Math.floor(Number(hand) || 0)));
  return ROMAN_TWELVE[clamped] || 'XII';
}

export function normalizeReliclightClock(unit) {
  if (!unit) return null;
  const rawHand = Number(unit.clockHand);
  const clockHand = Number.isFinite(rawHand) ? Math.max(0, Math.min(12, Math.floor(rawHand))) : 0;
  const clockMode = ['normal', 'accelerated', 'halted'].includes(unit.clockMode)
    ? unit.clockMode
    : unit.broken
      ? 'halted'
      : (unit.bossStage || 1) >= 2
        ? 'accelerated'
        : 'normal';
  const rawToll = Number(unit.clockTollCount);
  const clockTollCount = Number.isFinite(rawToll) ? Math.max(0, Math.floor(rawToll)) : 0;
  unit.clockHand = clockHand;
  unit.clockMode = clockMode;
  unit.clockTollCount = clockTollCount;
  return unit;
}

export function patrollerBrokenCount(unit) {
  if (!unit) return 0;
  if (Array.isArray(unit.patrollerLegsBroken)) {
    return Math.max(0, Math.min(PATROLLER_LEGS_TOTAL, unit.patrollerLegsBroken.length));
  }
  return Math.max(0, Math.min(PATROLLER_LEGS_TOTAL, Number(unit.patrollerBrokenLegs) || 0));
}

export function patrollerDamageMultiplier(unit) {
  const broken = patrollerBrokenCount(unit);
  return Math.max(0.1, 1 - 0.08 * broken);
}

export function patrollerSpeedPenalty(unit) {
  return Math.floor(patrollerBrokenCount(unit) / 2);
}

export function patrollerShieldMultiplier(unit) {
  return patrollerBrokenCount(unit) >= 3 ? 0.5 : 1;
}

export function patrollerActionAdjustment(unit, baseActions) {
  if (patrollerBrokenCount(unit) >= 3) {
    return Math.max(2, baseActions - 1);
  }
  return baseActions;
}

export function sharkStanceOf(unit) {
  return unit?.sharkStance === 'breached' ? 'breached' : 'submerged';
}

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function xorshift32(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x;
  };
}

function deterministicShuffle(list, seed) {
  const arr = [...list];
  const rand = xorshift32(seed);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rand() % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function isAlive(state, id) {
  const unit = state.units?.[id];
  return Boolean(unit && unit.hp > 0);
}

function positiveNegativeCount(unit) {
  let count = 0;
  for (const key of NEGATIVE_STATUSES) {
    if ((unit.buffs?.[key] || 0) > 0) count += 1;
  }
  return count;
}

export function lockHiddenWeapons(state, definitions) {
  if (!state || state.phase === 'opening' || !(state.round >= 1) || state.phase !== 'plan') {
    return [];
  }
  const round = state.round;
  state.activeHiddenWeapons ||= {};
  const locked = [];
  for (const id of state.enemyIds || []) {
    if (!isAlive(state, id)) continue;
    const def = definitions?.[id];
    const mechanic = def?.hiddenWeaponMechanic;
    if (!mechanic || mechanic.mode !== 'non-repeating-cycle') continue;
    const weapons = Array.isArray(mechanic.weapons) ? mechanic.weapons : [];
    if (!weapons.length) continue;

    const existing = state.activeHiddenWeapons[id];
    if (existing && existing.round === round) {
      locked.push({ actor: id, weapon: structuredClone(existing) });
      continue;
    }

    const seed = fnv1a(`${state.seed ?? 0}:${id}`);
    const order = deterministicShuffle(weapons, seed);
    const length = order.length;
    let index = (round - 1) % length;
    let weapon = order[index];

    if (existing && existing.id === weapon.id && length > 1) {
      index = (index + 1) % length;
      weapon = order[index];
    }

    const stored = { ...weapon, round };
    state.activeHiddenWeapons[id] = stored;
    locked.push({ actor: id, weapon: structuredClone(stored) });
  }
  return locked;
}

/** Sync White Crow's Collector Archive: top-1 damage type + Stage 2/3 random party attributes. */
export function syncCollectorArchive(state, definitions) {
  if (!state || state.phase === 'opening' || !(state.round >= 1) || state.phase !== 'plan') {
    return [];
  }
  const round = state.round;
  state.activeCollectorArchive ||= {};
  state.collectorDamageByType ||= {};
  const updated = [];
  for (const id of state.enemyIds || []) {
    if (!isAlive(state, id)) continue;
    const def = definitions?.[id];
    const mechanic = def?.collectorMechanic;
    if (!mechanic) continue;
    const existing = state.activeCollectorArchive[id];
    if (existing && existing.round === round) {
      updated.push({ actor: id, archive: structuredClone(existing) });
      continue;
    }
    const unit = state.units[id];
    const stage = unit.bossStage || (unit.enraged ? 2 : 1);
    const dmgMap = state.collectorDamageByType[id] || {};
    let topType = null;
    let topDmg = 0;
    for (const [dtype, amount] of Object.entries(dmgMap)) {
      if (!isDamageType(dtype) || !(amount > 0)) continue;
      if (amount > topDmg || (amount === topDmg && topType && dtype < topType)) {
        topDmg = amount;
        topType = dtype;
      }
    }
    const extraRandomCount = stage === 2 ? 1 : stage >= 3 ? 2 : 0;
    const collected = [];
    if (topType) collected.push(topType);
    const randomTypes = [];
    if (extraRandomCount > 0) {
      const candidates = DAMAGE_TYPE_IDS.filter((t) => !collected.includes(t));
      const shuffled = deterministicShuffle(
        candidates,
        fnv1a(`${state.seed ?? 37}:${round}:${stage}:${id}:collector`),
      );
      for (const pick of shuffled) {
        if (randomTypes.length >= extraRandomCount || collected.length >= 3) break;
        collected.push(pick);
        randomTypes.push(pick);
      }
    }
    const stored = { round, topType, randomTypes, collected };
    state.activeCollectorArchive[id] = stored;
    state.collectorDamageByType[id] = {};
    unit.collectorArchivedTypes = [...collected];
    if (unit.breakWindow?.mode === 'collector') {
      unit.breakWindow.collectedTypes = [...collected];
    }
    updated.push({ actor: id, archive: structuredClone(stored) });
  }
  return updated;
}

/** Keep Iron Coach Stage 2 majorWeakness reachable by living front-row heroes after formation swaps. */
export function refreshIronCoachFrontWeakness(state, definitions, log = null) {
  if (!state || state.phase === 'opening') return;
  for (const id of state.enemyIds || []) {
    if (!isAlive(state, id)) continue;
    const def = definitions?.[id];
    const unit = state.units[id];
    if (!def?.ironCoachMechanic || !unit || unit.broken || !unit.breakWindow?.active) continue;
    const stage = unit.bossStage || (unit.enraged ? 2 : 1);
    if (stage !== 2) continue;
    const frontTypes = partyAvailableDamageTypes(state, definitions, { frontOnly: true });
    if (frontTypes.includes(unit.breakWindow.majorWeakness)) continue;
    const picked = pickIronCoachWeaknesses(
      state,
      definitions,
      def,
      2,
      `:${(state.formation || []).slice(0, 3).join(',')}`,
      unit.coachUsedMajorWeaknesses || [],
    );
    unit.coachUsedMajorWeaknesses ||= [];
    if (picked.majorWeakness && !unit.coachUsedMajorWeaknesses.includes(picked.majorWeakness)) {
      unit.coachUsedMajorWeaknesses.push(picked.majorWeakness);
    }
    unit.breakWindow.majorWeakness = picked.majorWeakness;
    unit.breakWindow.minorWeaknesses = [...picked.minorWeaknesses];
    unit.weaknesses = [...picked.weaknesses];
    if (log) {
      log(
        `${def.name || id}盯紧前场站位变动，大弱点切换为【${damageTypeMeta(picked.majorWeakness).name}】`,
      );
    }
  }
}

export function createOverlordMechanics(state, definitions, ports) {
  function roundStart() {
    const locked = lockHiddenWeapons(state, definitions);
    for (const entry of locked) {
      ports.record('hiddenWeaponLock', entry.actor, entry.weapon.name, [], null, null, {
        weapon: entry.weapon,
      });
    }
    syncCollectorArchive(state, definitions);
  }

  function onAttackHit(actor, target, redirected = false) {
    if (!isAlive(state, actor) || !isAlive(state, target)) return;
    const def = definitions?.[actor];
    if (!def) return;
    const mechanic = def.hiddenWeaponMechanic;
    if (!mechanic) return;
    const actorUnit = state.units?.[actor];
    const targetUnit = state.units?.[target];
    if (!actorUnit || !targetUnit) return;
    if (actorUnit.side !== 'enemy') return;
    if (
      !redirected &&
      (targetUnit.side !== 'hero' || !state.formation.slice(0, 3).includes(target))
    )
      return;
    const active = state.activeHiddenWeapons?.[actor];
    if (!active || active.round !== state.round) return;
    const stacks = mechanic.stacksPerHit || 1;
    ports.buff(actor, target, active.buff, stacks, true, active.name);
  }

  function damageBonus(actor, damage) {
    if (!isAlive(state, actor)) return damage;
    const def = definitions?.[actor];
    const traits = def?.overlordTraits;
    if (!Array.isArray(traits) || !traits.includes('eclipsescaleOverlord')) return damage;
    const config = def.eclipsescaleConfig;
    if (!config) return damage;
    const unit = state.units[actor];
    const iron = Math.max(0, Math.floor(unit.buffs?.iron || 0));
    if (!iron) return damage;
    const percent = config.bonusDamagePercentPerIron || 0;
    const bonus = Math.round(damage * (1 + (iron * percent) / 100)) - damage;
    if (!bonus) return damage;
    return damage + bonus;
  }

  function onNegative(id) {
    const def = definitions?.[id];
    const traits = def?.overlordTraits;
    if (!Array.isArray(traits) || !traits.includes('eclipsescaleOverlord')) return;
    const config = def.eclipsescaleConfig;
    if (!config) return;
    const unit = state.units?.[id];
    if (!unit || unit.hp <= 0) return;
    const threshold = config.multiDebuffThreshold || 2;
    if (positiveNegativeCount(unit) < threshold) return;
    if (unit.eclipsescaleShedRound === state.round) return;
    const iron = Math.max(0, Math.floor(unit.buffs?.iron || 0));
    if (iron <= 0) return;
    const shed = Math.min(iron, config.shedIronOnMultiDebuff || 0);
    if (shed <= 0) return;
    unit.eclipsescaleShedRound = state.round;
    const remaining = iron - shed;
    if (remaining > 0) unit.buffs.iron = remaining;
    else delete unit.buffs.iron;
    ports.statusTrigger({ id, type: 'eclipsescaleShed', value: shed });
    ports.log(`${def.name || id} 蚀鳞震落：铁甲 -${shed}（剩余 ${remaining}）`);
  }

  function onBreak(id, detail = null) {
    const def = definitions?.[id];
    const unit = state.units?.[id];
    if (id === 'firmamentSkyShark' && unit && unit.hp > 0) {
      if (sharkStanceOf(unit) !== 'breached') {
        unit.sharkStance = 'breached';
        unit.sharkBreachTurns = Math.max(1, Number(unit.sharkBreachTurns) || 1);
        if (detail) {
          detail.sharkStanceChange = 'breached';
          detail.sharkStance = 'breached';
        }
        ports.log(`${def?.name || id}在水下遭破韧重创，被迫破水浮出水面！`);
      }
    }
    if (id === 'reliclightPatroller' && unit && unit.hp > 0) {
      unit.patrollerLegsTotal = PATROLLER_LEGS_TOTAL;
      unit.patrollerLegsBroken ||= [];
      if (unit.patrollerLegsBroken.length < PATROLLER_LEGS_TOTAL) {
        const nextIdx = [0, 1, 2, 3, 4, 5].find((idx) => !unit.patrollerLegsBroken.includes(idx));
        if (nextIdx !== undefined) {
          unit.patrollerLegsBroken.push(nextIdx);
          const brokenCount = unit.patrollerLegsBroken.length;
          const crippled = brokenCount >= PATROLLER_LEGS_TOTAL;
          const bonusDamage = Math.max(12, Math.round((unit.maxHp || 375) * 0.055));
          ports.log(
            `${def?.name || id}破韧震断 #${nextIdx + 1} 机械足（已断 ${brokenCount}/${PATROLLER_LEGS_TOTAL}），触发结构崩裂直伤 ${bonusDamage}！`,
          );
          if (detail) {
            detail.patrollerLegBreak = {
              legIndex: nextIdx,
              brokenCount,
              remaining: PATROLLER_LEGS_TOTAL - brokenCount,
              bonusDamage,
              crippled,
            };
            detail.patrollerLegsBroken = [...unit.patrollerLegsBroken];
            detail.patrollerPendingBreakDamage =
              (detail.patrollerPendingBreakDamage || 0) + bonusDamage;
          }
        }
      }
    }
    if (id === 'reliclightClock' && unit && unit.hp > 0) {
      normalizeReliclightClock(unit);
      const from = unit.clockHand;
      const to = Math.max(0, from - 4);
      const shatteredShield = Math.max(0, Math.floor(unit.block || 0));
      unit.clockHand = to;
      unit.clockMode = 'halted';
      unit.block = 0;
      ports.log(
        `${def?.name || id}刻律停摆！指针倒拨 ${from} → ${to}，击碎残余护盾 ${shatteredShield}，承伤提高 25%！`,
      );
      if (detail) {
        detail.clockRewind = { from, to, shatteredShield };
        detail.clockHand = to;
        detail.clockMode = 'halted';
      }
    }
    const traits = def?.overlordTraits;
    if (!Array.isArray(traits) || !traits.includes('eclipsescaleOverlord')) return;
    const config = def.eclipsescaleConfig;
    if (!config || !config.clearIronOnBreak) return;
    if (!unit || unit.hp <= 0) return;
    const iron = Math.max(0, Math.floor(unit.buffs?.iron || 0));
    if (iron <= 0) return;
    delete unit.buffs.iron;
    ports.statusTrigger({ id, type: 'eclipsescaleBreak', value: iron });
  }

  function roundEnd() {
    if (state.phase === 'opening' || !(state.round >= 1)) return;
    for (const id of state.enemyIds || []) {
      if (!isAlive(state, id)) continue;
      const def = definitions?.[id];
      const traits = def?.overlordTraits;
      if (!Array.isArray(traits) || !traits.includes('eclipsescaleOverlord')) continue;
      const config = def.eclipsescaleConfig;
      if (!config) continue;
      const unit = state.units[id];
      if (unit.broken) continue;
      if (positiveNegativeCount(unit) > 0) continue;

      const current = Math.max(0, Math.floor(unit.buffs?.iron || 0));
      const cap = config.maxIronStacks ?? Infinity;
      const gainPer = config.gainIronOnCleanRoundEnd || 0;
      const gain = Math.min(cap, current + gainPer) - current;
      if (gain > 0) {
        ports.buff(id, id, 'iron', gain, true);
        ports.statusTrigger({ id, type: 'eclipsescaleGrow', value: gain });
        ports.log(`${def.name || id} 蚀鳞生长：铁甲 +${gain}（${current} → ${current + gain}）`);
      }
      const shieldBase = (config.gainShieldOnCleanRoundEnd || 0) * (unit.damageScale || 1);
      if (shieldBase > 0) ports.shield(id, Math.round(shieldBase));
    }
  }

  function frontLivingHeroes() {
    return (state.formation || [])
      .slice(0, 3)
      .filter((hid) => hid && (state.units?.[hid]?.hp || 0) > 0);
  }

  function advanceReliclightClock(delta, targetObj = null) {
    const unit = state.units?.reliclightClock;
    if (!unit || !(unit.hp > 0) || state.phase === 'opening') return null;
    normalizeReliclightClock(unit);
    if (unit.clockMode === 'halted') return null;
    const phase = unit.bossStage || (unit.enraged ? 2 : 1);
    const from = unit.clockHand;
    const rawNext = from + delta;
    const dmgScale = unit.damageScale || 1;
    let bellToll = null;
    let finalHand = rawNext;

    if (phase >= 3 && from < 6 && rawNext >= 6 && rawNext < 12) {
      const minorDmg = Math.max(6, Math.round(9 * dmgScale));
      ports.piercingDamage?.('reliclightClock', minorDmg, '六刻小鸣', { frontOnly: true });
      bellToll = { kind: 'six', phase, tollCount: unit.clockTollCount, damage: minorDmg };
    } else if (rawNext >= 12) {
      finalHand = rawNext % 12;
      unit.clockTollCount += 1;
      const majorDmg = Math.max(12, Math.round(16 * dmgScale));
      ports.piercingDamage?.('reliclightClock', majorDmg, '十二刻终末钟响', { frontOnly: true });
      if (phase >= 2) {
        for (const hid of frontLivingHeroes()) {
          ports.buff('reliclightClock', hid, 'vulnerable', 1, true, '十二刻终末钟响');
        }
        ports.shield?.('reliclightClock', Math.round(12 * dmgScale));
      }
      bellToll = { kind: 'twelve', phase, tollCount: unit.clockTollCount, damage: majorDmg };
    }

    unit.clockHand = finalHand;
    const tick = {
      from,
      to: finalHand,
      delta,
      mode: unit.clockMode,
      phase,
    };
    if (targetObj) {
      targetObj.clockTick = tick;
      targetObj.clockHand = finalHand;
      targetObj.clockMode = unit.clockMode;
      if (bellToll) targetObj.clockBellToll = bellToll;
    }
    return { tick, bellToll };
  }

  function onBossTurnResume(id) {
    if (id !== 'reliclightClock') return;
    const unit = state.units?.[id];
    if (!unit || !(unit.hp > 0) || unit.broken) return;
    normalizeReliclightClock(unit);
    if (unit.clockMode === 'halted') {
      unit.clockMode = (unit.bossStage || 1) >= 2 ? 'accelerated' : 'normal';
    }
  }

  function onBossPhaseChange(id, nextStage, detail = null) {
    if (id !== 'reliclightClock') return;
    const unit = state.units?.[id];
    if (!unit) return;
    normalizeReliclightClock(unit);
    if (unit.clockMode !== 'halted') {
      unit.clockMode = nextStage >= 2 ? 'accelerated' : 'normal';
    }
    if ((state.formation || []).includes('xier')) {
      ports.log(XIER_CLOCK_RESONANCE_LINE);
      if (detail) detail.xierClockResonance = true;
    }
  }

  function onHeroAction(actor, event) {
    if (!event || state.phase === 'opening' || event.invalid || event.type !== 'hero') return;
    if (!isAlive(state, 'reliclightClock')) return;
    const result = advanceReliclightClock(1, event);
    if (result && event.after) {
      event.after = structuredClone(state);
    }
  }

  function afterMove(actor, move, detail = null) {
    if (!isAlive(state, actor)) return;
    const def = definitions?.[actor];
    const unit = state.units[actor];
    if (actor === 'reliclightClock') {
      normalizeReliclightClock(unit);
      if (unit.clockMode !== 'halted') {
        const phase = unit.bossStage || (unit.enraged ? 2 : 1);
        if ((unit.buffs?.slow || 0) > 0) {
          if (detail) {
            detail.clockTick = {
              from: unit.clockHand,
              to: unit.clockHand,
              delta: 0,
              mode: unit.clockMode,
              phase,
            };
            detail.clockHand = unit.clockHand;
            detail.clockMode = unit.clockMode;
          }
          ports.log(`${def?.name || actor}受【缓慢】迟滞，指针本动未推进`);
        } else {
          const delta = CLOCK_TEMPORAL_MOVES.has(move?.name) ? 2 : 1;
          advanceReliclightClock(delta, detail);
        }
      }
    }
    if (actor === 'firmamentSkyShark' && move?.name) {
      if (SHARK_BREACH_MOVES.has(move.name)) {
        const prev = sharkStanceOf(unit);
        unit.sharkStance = 'breached';
        unit.sharkBreachTurns = 1;
        if (prev !== 'breached' && detail) {
          detail.sharkStanceChange = 'breached';
        }
        if (detail) detail.sharkStance = 'breached';
        ports.log(`${def?.name || actor}施放【${move.name}】破水扑咬，转为破水露身态！`);
      } else if (SHARK_SUBMERGE_MOVES.has(move.name)) {
        const prev = sharkStanceOf(unit);
        unit.sharkStance = 'submerged';
        unit.sharkBreachTurns = 0;
        if (prev !== 'submerged' && detail) {
          detail.sharkStanceChange = 'submerged';
        }
        if (detail) detail.sharkStance = 'submerged';
        ports.log(`${def?.name || actor}施放【${move.name}】潜回深池，转入深潜隐匿态！`);
      }
    }
    const traits = def?.overlordTraits;
    if (!Array.isArray(traits) || !traits.includes('warlord')) return;
    const config = def.warlordCommand;
    if (!config) return;

    if (move?.warlordConsume === true) {
      const summonId = config.summonId;
      const consumed = [];
      for (const id of [...(state.enemyIds || [])]) {
        if (id === actor) continue;
        if (!isAlive(state, id)) continue;
        const other = state.units[id];
        const otherDef = definitions?.[id];
        const matches =
          other.speciesKey === summonId || otherDef?.speciesId === summonId || id === summonId;
        if (!matches) continue;
        other.hp = 0;
        other.withdrawn = true;
        other.buffs = {};
        state.enemyIds = state.enemyIds.filter((x) => x !== id);
        consumed.push(id);
      }

      if (consumed.length) {
        const shieldBase = Math.round(
          (config.consumeShieldPerMinion || 0) * (unit.damageScale || 1),
        );
        if (shieldBase > 0) {
          for (let i = 0; i < consumed.length; i += 1) {
            ports.shield(actor, shieldBase);
          }
        }
        const strengthGain = consumed.length * (config.consumeStrengthPerMinion || 0);
        if (strengthGain > 0) ports.buff(actor, actor, 'strength', strengthGain, true);
        ports.statusTrigger({
          id: actor,
          type: 'warlordConsume',
          value: consumed.length,
          targets: consumed,
        });
        ports.log(`${def.name || actor} 吞噬随从 ${consumed.length} 只`);
      }
    }

    if (!move?.warlordRally) return;
    if (!(state.round >= 1)) return;
    const cadence = Math.max(1, config.cadenceRounds || 2);
    const last = unit.lastWarlordRallyRound;
    if (last !== undefined && state.round - last < cadence) return;

    const summonId = config.summonId;
    const template = definitions?.[summonId];
    if (!template) return;

    const maxAlive = config.maxAlive || 3;
    let aliveDust = 0;
    for (const id of state.enemyIds || []) {
      if (!isAlive(state, id)) continue;
      const other = state.units[id];
      const otherDef = definitions?.[id];
      if (other.speciesKey === summonId || otherDef?.speciesId === summonId) aliveDust += 1;
    }
    const aliveCount = (state.enemyIds || []).filter((id) => isAlive(state, id)).length;
    const emptySlots = Math.max(0, 3 - aliveCount);
    const summonCount = config.summonCount || 1;
    const count = Math.min(summonCount, maxAlive - aliveDust, emptySlots);
    unit.lastWarlordRallyRound = state.round;
    if (count <= 0) return;

    const lvl = unit.level || state.level || 1;
    const scale = combatScale(lvl);
    const profile = resolveEnemyBreakProfile(template, 1);
    const alwaysBreakWindow = profile.alwaysBreakWindow === true;
    const maxToughness = alwaysBreakWindow ? profile.maxToughness : 0;

    const buffs = {};
    for (const [key, value] of Object.entries(template.buffs || {})) {
      const stacks = statusStacks(key, value);
      if (stacks > 0) buffs[key] = stacks;
    }

    const targets = [];
    for (let index = 0; index < count; index += 1) {
      state.warlordSummonSerial = (state.warlordSummonSerial || 0) + 1;
      const serial = state.warlordSummonSerial;
      const newId = `${summonId}:${actor}:${serial}`;

      const clone = structuredClone(template);
      clone.id = newId;
      clone.speciesId = summonId;
      clone.summoned = true;
      state.enemyDefinitions ||= {};
      state.enemyDefinitions[newId] = clone;
      definitions[newId] = clone;

      const breakWindow = alwaysBreakWindow ? createBreakWindow(clone, null, 1, false) : null;

      const summoned = {
        id: newId,
        speciesKey: summonId,
        level: lvl,
        hp: Math.round((template.hp || 0) * scale),
        maxHp: Math.round((template.hp || 0) * scale),
        damageScale: scale,
        mp: 0,
        maxMp: 0,
        block: 0,
        buffs: { ...buffs },
        entryReady: false,
        used: 0,
        side: 'enemy',
        bossStage: 1,
        weaknesses: [...(profile.weaknesses || [])],
        breakWindow,
        toughness: maxToughness,
        maxToughness,
      };
      state.units[newId] = summoned;

      let placed = false;
      for (let i = 0; i < (state.enemyIds || []).length; i += 1) {
        const id = state.enemyIds[i];
        const existing = state.units[id];
        if (!existing || existing.hp <= 0) {
          if (existing) existing.withdrawn = true;
          state.enemyIds[i] = newId;
          placed = true;
          break;
        }
      }
      if (!placed) state.enemyIds.push(newId);
      targets.push(newId);
    }

    ports.statusTrigger({
      id: actor,
      type: 'warlordRally',
      value: count,
      targets,
    });
    ports.log(`${def.name || actor} 召唤 ${template.name || summonId} ×${count}`);
  }

  function incomingDamageModifier(targetId, damageType, damage, options = {}) {
    if (!isAlive(state, targetId) || options.generated || options.flat) {
      return damage;
    }
    const def = definitions?.[targetId];
    const unit = state.units?.[targetId];
    let next = damage;
    if (targetId === 'reliclightPatroller' && unit) {
      const broken = patrollerBrokenCount(unit);
      if (broken >= PATROLLER_LEGS_TOTAL) {
        next = Math.round(next * 1.25);
      }
    }
    if (targetId === 'firmamentSkyShark' && unit) {
      const stance = sharkStanceOf(unit);
      if (stance === 'breached') {
        next = Math.round(next * 1.3);
      } else {
        next = Math.max(1, Math.round(next * 0.65));
      }
    }
    if (targetId === 'reliclightClock' && unit && unit.clockMode === 'halted') {
      next = Math.round(next * 1.25);
    }
    if (!isDamageType(damageType)) {
      return next;
    }
    if (!def?.collectorMechanic || !unit) return next;
    const collected =
      state.activeCollectorArchive?.[targetId]?.collected || unit.breakWindow?.collectedTypes || [];
    if (collected.includes(damageType)) {
      const mult = def.collectorMechanic.rejectMultiplier ?? 0.6;
      return Math.max(1, Math.round(next * mult));
    }
    if (unit.breakWindow?.active && unit.breakWindow.mode === 'collector') {
      const mult = def.collectorMechanic.appraiseMultiplier ?? 1.35;
      return Math.max(next + 1, Math.round(next * mult));
    }
    return next;
  }

  function recordIncomingDamage(targetId, damageType, amount) {
    if (!isAlive(state, targetId) || !isDamageType(damageType) || !(amount > 0)) return;
    const def = definitions?.[targetId];
    if (!def?.collectorMechanic) return;
    state.collectorDamageByType ||= {};
    state.collectorDamageByType[targetId] ||= {};
    state.collectorDamageByType[targetId][damageType] =
      (state.collectorDamageByType[targetId][damageType] || 0) + amount;
  }

  function checkCounterOnHit(
    actorId,
    targetId,
    damageType,
    { generated = false, missed = false } = {},
  ) {
    if (generated || missed || !actorId || !targetId) return null;
    if (!isAlive(state, actorId) || !isAlive(state, targetId)) return null;
    const actorUnit = state.units?.[actorId];
    const targetUnit = state.units?.[targetId];
    if (!actorUnit || !targetUnit || actorUnit.side !== 'hero' || targetUnit.side !== 'enemy') {
      return null;
    }
    if (targetUnit.broken || targetUnit.buffs?.bind || !isDamageType(damageType)) return null;
    const def = definitions?.[targetId];
    if (!def) return null;
    const stage = targetUnit.bossStage || (targetUnit.enraged ? 2 : 1);

    if (def.ironCoachMechanic && stage >= 2) {
      const coach = def.ironCoachMechanic;
      const weaknesses = targetUnit.breakWindow?.active
        ? [
            targetUnit.breakWindow.majorWeakness,
            ...(targetUnit.breakWindow.minorWeaknesses || []),
          ].filter(Boolean)
        : targetUnit.weaknesses || [];
      if (!weaknesses.includes(damageType)) {
        return {
          actor: targetId,
          target: actorId,
          name: coach.counterName || '教头截击',
          damage: coach.counterDamageByPhase?.[stage - 1] ?? 10,
          damageType: coach.counterDamageType || 'brawl',
          clip: coach.counterClip || 'Normal_Attack',
          reason: 'non-weakness',
        };
      }
    }

    if (def.collectorMechanic) {
      const col = def.collectorMechanic;
      const collected =
        state.activeCollectorArchive?.[targetId]?.collected ||
        targetUnit.breakWindow?.collectedTypes ||
        [];
      if (collected.includes(damageType)) {
        return {
          actor: targetId,
          target: actorId,
          name: col.counterName || '赝品拒收 · 以太点射',
          damage: col.counterDamageByPhase?.[stage - 1] ?? 10,
          damageType: col.counterDamageType || 'special-weapon',
          clip: col.counterClip || 'Special_Attack',
          reason: 'collected-reject',
        };
      }
    }
    return null;
  }

  function extraBreakDelta(targetId, damageType) {
    if (!isAlive(state, targetId) || !isDamageType(damageType)) return 0;
    const unit = state.units?.[targetId];
    if (targetId === 'firmamentSkyShark' && unit && sharkStanceOf(unit) === 'breached') {
      const weaknesses = unit.breakWindow?.active
        ? [unit.breakWindow.majorWeakness, ...(unit.breakWindow.minorWeaknesses || [])].filter(
            Boolean,
          )
        : unit.weaknesses || [];
      if (weaknesses.includes(damageType)) return 1;
    }
    return 0;
  }

  function applyPatrollerLegHit(actorId, targetId, damageType, rawDamage, detail = null) {
    if (targetId !== 'reliclightPatroller' || !(rawDamage > 0)) return;
    const attackerSide = state.units?.[actorId]?.side;
    if (attackerSide && attackerSide !== 'hero') return;
    const unit = state.units?.[targetId];
    if (!unit || unit.hp <= 0) return;
    unit.patrollerLegsTotal = PATROLLER_LEGS_TOTAL;
    unit.patrollerLegsBroken ||= [];
    unit.patrollerLegWear = Number(unit.patrollerLegWear) || 0;
    const weaknesses = unit.breakWindow?.active
      ? [unit.breakWindow.majorWeakness, ...(unit.breakWindow.minorWeaknesses || [])].filter(
          Boolean,
        )
      : unit.weaknesses || [];
    const isWeakness = Boolean(isDamageType(damageType) && weaknesses.includes(damageType));
    const wearDelta = rawDamage * (isWeakness ? 2 : 1);
    unit.patrollerLegWear += wearDelta;
    const threshold = Math.max(18, Math.round((unit.maxHp || 375) * 0.085));
    let brokenThisHit = 0;
    let lastBreak = null;
    let bonusTotal = 0;
    while (
      unit.patrollerLegWear >= threshold &&
      brokenThisHit < 2 &&
      unit.patrollerLegsBroken.length < PATROLLER_LEGS_TOTAL
    ) {
      const nextIdx = [0, 1, 2, 3, 4, 5].find((idx) => !unit.patrollerLegsBroken.includes(idx));
      if (nextIdx === undefined) break;
      unit.patrollerLegWear -= threshold;
      unit.patrollerLegsBroken.push(nextIdx);
      brokenThisHit += 1;
      const brokenCount = unit.patrollerLegsBroken.length;
      const remaining = PATROLLER_LEGS_TOTAL - brokenCount;
      const crippled = brokenCount >= PATROLLER_LEGS_TOTAL;
      const bonusDamage = Math.max(12, Math.round((unit.maxHp || 375) * 0.055));
      bonusTotal += bonusDamage;
      ports.log(
        `${definitions?.[targetId]?.name || targetId}第 ${nextIdx + 1} 条机械足断裂（剩余 ${remaining}/${PATROLLER_LEGS_TOTAL}），触发结构崩裂直伤 ${bonusDamage}！`,
      );
      lastBreak = {
        legIndex: nextIdx,
        brokenCount,
        remaining,
        bonusDamage,
        crippled,
      };
    }
    if (lastBreak && detail) {
      detail.patrollerLegBreak = lastBreak;
      detail.patrollerLegsBroken = [...unit.patrollerLegsBroken];
      if (bonusTotal > 0) {
        detail.patrollerPendingBreakDamage = (detail.patrollerPendingBreakDamage || 0) + bonusTotal;
      }
      if (brokenThisHit > 0) {
        detail.patrollerPendingToughnessHit =
          (detail.patrollerPendingToughnessHit || 0) + brokenThisHit;
      }
    }
  }

  function expireSharkBreachOnPlayerResponse() {
    for (const id of state.enemyIds || []) {
      if (id !== 'firmamentSkyShark' || !isAlive(state, id)) continue;
      const unit = state.units[id];
      if (sharkStanceOf(unit) === 'breached') {
        const turns = Number(unit.sharkBreachTurns) || 0;
        if (turns <= 1) {
          unit.sharkStance = 'submerged';
          unit.sharkBreachTurns = 0;
          ports.log(`${definitions?.[id]?.name || id}破水窗口结束，重新潜入深渊！`);
        } else {
          unit.sharkBreachTurns = turns - 1;
        }
      }
    }
  }

  return {
    roundStart,
    onAttackHit,
    damageBonus,
    incomingDamageModifier,
    recordIncomingDamage,
    checkCounterOnHit,
    extraBreakDelta,
    applyPatrollerLegHit,
    expireSharkBreachOnPlayerResponse,
    onNegative,
    onBreak,
    onBossPhaseChange,
    onBossTurnResume,
    onHeroAction,
    roundEnd,
    afterMove,
  };
}
