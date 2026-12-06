import { definition } from './catalog.js';
import {
  overlordTargetStage,
  overlordPhaseProfile,
  pickBombTarget,
  patrollerActionAdjustment,
  patrollerSpeedPenalty,
  patrollerBrokenCount,
} from './overlord-mechanics.js';
import { shouldEnrage, aresDecision } from './ares.js';
import { leveledIntent } from './enemy-growth.js';
import { tacticalDecision } from './enemy-tactics.js';
import { livingEnemies } from './battle-state-readers.js';
function pickDynamicSlot(s, id, actionIndex, move) {
  if (!move?.randomSlot) return null;
  const front = (s.formation || [])
    .slice(0, 3)
    .map((actor, slot) => (actor && s.units?.[actor]?.hp > 0 ? slot : -1))
    .filter((slot) => slot >= 0);
  const pool = front.length ? front : [0, 1, 2];
  let hash =
    ((Number(s.seed) || 37) + Math.imul(Math.max(1, s.round), 1103515245) + actionIndex * 97) >>> 0;
  for (const ch of String(id || '')) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pool[hash % pool.length];
}
export function enemyActionsCount(s, id) {
  const def = definition(s, id);
  const unit = s?.units?.[id];
  if (!def || !unit || unit.hp <= 0) return 0;
  if (s.phase === 'opening') return 1;
  const fixedExtra = def.fixedFirstSlot ? 1 : 0;
  if (Array.isArray(def.overlordPhases) && def.overlordPhases.length >= 2) {
    const stage = Math.max(unit.bossStage || 1, overlordTargetStage(unit, def));
    let reg = overlordPhaseProfile(def, stage).regularActions;
    if (id === 'reliclightPatroller' && stage >= 2) {
      reg = patrollerActionAdjustment(unit, reg);
    }
    return reg + fixedExtra;
  }
  const enraged = !!(
    def.boss &&
    def.phaseMode !== 'cycle' &&
    (unit.enraged || shouldEnrage(s, id, def))
  );
  const count = enraged ? (def.enragedActions ?? def.actions ?? 1) : (def.actions ?? 1);
  return Math.max(1, Number(count) || 1) + fixedExtra;
}
function fixedFirstIntent(s, id, authored) {
  const bombTarget = pickBombTarget(s, s.round);
  const frontSlot = bombTarget ? (s.formation || []).slice(0, 3).indexOf(bombTarget) : -1;
  const slot = frontSlot >= 0 ? frontSlot : 1;
  const unit = s.units?.[id];
  const stage = Math.max(unit?.bossStage || 1, overlordTargetStage(unit, authored));
  const sec = overlordPhaseProfile(authored, stage).bombSeconds;
  return {
    ...authored.fixedFirstSlot,
    name: `${authored.fixedFirstSlot.name}（${sec}s）`,
    text: `先制投出定时炼金炸弹，下回合需在 ${sec} 秒内确认结算，否则引爆造成高额伤害并强制结束回合。`,
    slot,
    slots: [slot],
    effects: [],
    enraged: stage >= 2,
    fixedFirstSlot: true,
    bombTarget,
    bombSeconds: sec,
  };
}
export function intent(s, id, actionIndex = 0) {
  const rawIntent = resolveRawIntent(s, id, actionIndex);
  if (id === 'reliclightPatroller' && patrollerBrokenCount(s?.units?.[id]) >= 6 && rawIntent) {
    const isStampedeOrLeg =
      ['奔袭践踏', '狂踏奔袭', '六足横扫'].includes(rawIntent.name) ||
      ((rawIntent.clip === 'Patroller_Stampede' || rawIntent.clip === 'Talon_Rend') &&
        !/激光|日冕/.test(rawIntent.name || ''));
    if (isStampedeOrLeg) {
      const unit = s?.units?.[id];
      const authored = definition(s, id);
      const bossStage = Array.isArray(authored?.overlordPhases)
        ? Math.max(unit?.bossStage || 1, overlordTargetStage(unit, authored))
        : 1;
      const isEnragedOrStage3 = Boolean(rawIntent.enraged || unit?.enraged || bossStage >= 2);
      const pool = [
        ...(authored?.finalPhaseIntents || []),
        ...(authored?.enragedIntents || []),
        ...(authored?.intents || []),
      ];
      const preferredNames = isEnragedOrStage3
        ? actionIndex % 2 === 1
          ? ['日冕扫射', '定点激光', '锁定激光']
          : ['定点激光', '日冕扫射', '锁定激光']
        : ['锁定激光', '定点激光', '日冕扫射'];
      const pickedLaser =
        preferredNames.map((n) => pool.find((m) => m.name === n)).find(Boolean) ||
        pool.find((m) => /激光|日冕/.test(m.name || '')) ||
        rawIntent;
      const fallbackSlot = pickedLaser.slot ?? rawIntent.slot ?? 1;
      const fallbackSlots = pickedLaser.slots || [fallbackSlot];
      const scaledLaser = leveledIntent(
        {
          ...pickedLaser,
          slot: fallbackSlot,
          slots: [...fallbackSlots],
          effects: [...(pickedLaser.effects || [])],
          enraged: isEnragedOrStage3 || Boolean(pickedLaser.enraged),
        },
        unit?.attackBonus,
        unit?.damageScale,
      );
      return scaledLaser;
    }
  }
  return rawIntent;
}

function resolveRawIntent(s, id, actionIndex = 0) {
  const authored = definition(s, id);
  const scaleIntent = (move) =>
    move.fixedFirstSlot
      ? move
      : leveledIntent(move, s.units[id]?.attackBonus, s.units[id]?.damageScale);
  if (authored.tactic?.mode === 'ares') return scaleIntent(aresDecision(s, id, authored));
  const hasFixedFirst = s.phase !== 'opening' && Boolean(authored.fixedFirstSlot);
  if (hasFixedFirst && actionIndex === 0) return fixedFirstIntent(s, id, authored);
  const regIndex = hasFixedFirst ? Math.max(0, actionIndex - 1) : actionIndex;
  if (s.phase !== 'opening' && authored.ironCoachMechanic) {
    const coach = authored.ironCoachMechanic;
    const unit = s.units[id];
    const bossStage = Math.max(unit?.bossStage || 1, overlordTargetStage(unit, authored));
    const totalReg = enemyActionsCount(s, id) - (hasFixedFirst ? 1 : 0);
    if (regIndex >= totalReg - 1) {
      const slam = coach.chargeSlamsByPhase?.[bossStage - 1] || coach.chargeSlamsByPhase?.[0];
      if (slam) return scaleIntent({ ...slam, fixedSpeed: 1, enraged: bossStage >= 2 });
    }
    const phasePool = coach.normalPoolByPhase?.[bossStage - 1] || coach.normalPoolByPhase?.[0];
    const attacks = phasePool?.attacks || authored.intents || [];
    const defenses = phasePool?.defenses || authored.intents || [];
    const hash = Math.abs(
      Math.imul(
        (Number(s.seed) || 37) + s.round * 97 + regIndex * 31 + bossStage * 13,
        2654435761,
      ) | 0,
    );
    const useDefense = defenses.length > 0 && hash % 3 === 0;
    const bucket = useDefense ? defenses : attacks;
    const picked = bucket[(hash >>> 2) % bucket.length] || authored.intents[0];
    return scaleIntent({ ...picked, enraged: bossStage >= 2 });
  }
  const chargeSpec = authored.chargeMechanic;
  const totalRegCount = Math.max(1, enemyActionsCount(s, id) - (hasFixedFirst ? 1 : 0));
  const chargeSlotIndex = authored.collectorMechanic ? totalRegCount - 1 : 0;
  if (s.phase !== 'opening' && chargeSpec && regIndex === chargeSlotIndex) {
    const unit = s.units[id];
    const bossStage = Array.isArray(authored.overlordPhases)
      ? Math.max(unit?.bossStage || 1, overlordTargetStage(unit, authored))
      : 1;
    if (unit?.chargingMove) {
      const release =
        chargeSpec.releaseMovesByPhase?.[bossStage - 1] || chargeSpec.releaseMovesByPhase?.[0];
      if (release) {
        return scaleIntent({
          ...release,
          enraged: bossStage >= 2,
          isChargedRelease: true,
        });
      }
    }
    const cadence = Math.max(2, Number(chargeSpec.cadenceRounds) || 3);
    const chargeBaseline =
      unit?.lastChargeRound ??
      (Number.isInteger(chargeSpec.firstChargeRound)
        ? chargeSpec.firstChargeRound - cadence
        : -cadence);
    if (
      chargeSpec.chargeMove &&
      unit?.lastChargeRound !== s.round &&
      s.round - chargeBaseline >= cadence
    ) {
      const chargeMove = chargeSpec.chargeMove;
      return {
        ...chargeMove,
        slots: chargeMove.slots || [chargeMove.slot ?? 1],
        effects: chargeMove.effects || [],
        enraged: bossStage >= 2,
        isCharge: true,
      };
    }
  }
  const tactical =
    s.enemyDecisions?.[id]?.round === s.round
      ? s.enemyDecisions[id]
      : tacticalDecision(s, id, definition(s, id));
  if (tactical) {
    const def = definition(s, id);
    const bossStage =
      tactical.bossStage ||
      (Array.isArray(def.overlordPhases)
        ? Math.max(s.units[id]?.bossStage || 1, overlordTargetStage(s.units[id], def))
        : tactical.enraged
          ? 2
          : 1);
    const list =
      bossStage >= 3 && def.finalPhaseIntents?.length
        ? def.finalPhaseIntents
        : tactical.enraged
          ? def.enragedIntents
          : def.intents;
    const useOpening =
      Boolean(authored.openingIntent) &&
      !s.units[id]?.openingAttackUsed &&
      (!authored.openingIntent.lowestHpPosition || s.round <= 1);
    if (useOpening && regIndex === 0) {
      const opening = authored.openingIntent;
      const openingSlot = opening.slot ?? tactical.slot;
      const openingSlots =
        opening.slots ||
        (opening.adjacent ? [openingSlot, openingSlot === 2 ? 1 : openingSlot + 1] : [openingSlot]);
      return scaleIntent({
        ...opening,
        slot: openingSlot,
        slots: openingSlots,
        enraged: tactical.enraged,
      });
    }
    const offset = useOpening ? regIndex - 1 : regIndex;
    const tacticalIndex = (tactical.index + offset) % list.length;
    const move = list[tacticalIndex];
    const dynamicSlot = pickDynamicSlot(s, id, regIndex, move);
    if (regIndex === 0 && !hasFixedFirst) {
      if (dynamicSlot !== null) {
        return scaleIntent({ ...move, ...tactical, slot: dynamicSlot, slots: [dynamicSlot] });
      }
      return scaleIntent({ ...move, ...tactical });
    }
    const targetSlot =
      dynamicSlot !== null
        ? dynamicSlot
        : def.tactic?.target === 'fixed'
          ? (move.slot ?? tactical.slot ?? 1)
          : (move.slot ?? tactical.slot);
    const targetSlots =
      dynamicSlot !== null
        ? [dynamicSlot]
        : move.slots ||
          (move.adjacent ? [targetSlot, targetSlot === 2 ? 1 : targetSlot + 1] : [targetSlot]);
    return scaleIntent({
      ...move,
      slot: targetSlot,
      slots: targetSlots,
      enraged: tactical.enraged || bossStage >= 2,
    });
  }
  const def = definition(s, id),
    stage = Array.isArray(def.overlordPhases)
      ? Math.max(s.units[id].bossStage || 1, overlordTargetStage(s.units[id], def))
      : def.boss &&
          def.phaseMode !== 'cycle' &&
          (s.units[id].enraged || s.units[id].hp <= s.units[id].maxHp * def.phaseThreshold)
        ? 2
        : 1,
    enraged = stage >= 2;
  const list =
    stage >= 3 && def.finalPhaseIntents?.length
      ? def.finalPhaseIntents
      : enraged
        ? def.enragedIntents
        : def.intents;
  const useOpening =
    def.openingIntent &&
    !s.units[id].openingAttackUsed &&
    (!def.openingIntent.lowestHpPosition || s.round <= 1);
  const move =
    useOpening && regIndex === 0
      ? def.openingIntent
      : useOpening && regIndex > 0
        ? list[(regIndex - 1) % list.length]
        : s.units[id].openingUsedRound === s.round
          ? list[Math.max(0, regIndex - 1) % list.length]
          : list[(Math.max(1, s.round) - 1 + regIndex) % list.length];
  const dynamicSlot = pickDynamicSlot(s, id, regIndex, move);
  return scaleIntent({
    ...move,
    ...(dynamicSlot !== null ? { slot: dynamicSlot, slots: [dynamicSlot] } : {}),
    ...(move.lowestHpPosition
      ? s.openingTargetSlots?.[id] !== undefined
        ? { slot: s.openingTargetSlots[id] }
        : {
            slot: s.formation
              .slice(0, 3)
              .reduce(
                (lowest, id, slot) =>
                  s.units[id]?.hp > 0 &&
                  (lowest < 0 || s.units[id].hp < s.units[s.formation[lowest]].hp)
                    ? slot
                    : lowest,
                -1,
              ),
          }
      : {}),
    ...(s.enemyIntentSlots?.[id] !== undefined ? { slot: s.enemyIntentSlots[id] } : {}),
    enraged: !!enraged,
  });
}
export function enemyIntents(s, id) {
  const count = enemyActionsCount(s, id);
  return Array.from({ length: count }, (_, actionIndex) => intent(s, id, actionIndex));
}
function buildTimelineEntries(s, extraSlow = {}) {
  const enemies = livingEnemies(s);
  return enemies.map((e, i) => {
    const unit = s.units[e.id];
    const stage =
      unit?.bossStage || (Array.isArray(e.overlordPhases) ? overlordTargetStage(unit, e) : 1);
    const chargingStage3 = Boolean(e.overlord && unit?.chargingMove && stage >= 3);
    const legPenalty = e.id === 'reliclightPatroller' ? patrollerSpeedPenalty(unit) : 0;
    const baseSpeed = Math.max(
      1,
      (chargingStage3 ? Math.max(1, e.speed - 1) : e.speed) - legPenalty,
    );
    const priority = Boolean(e.tactic?.mode === 'ares' && aresDecision(s, e.id, e).priority);
    return {
      def: e,
      id: e.id,
      count: enemyActionsCount(s, e.id),
      fixedFirst: Boolean(e.fixedFirstSlot),
      priority,
      baseSpeed: Math.max(1, baseSpeed - (unit.buffs.slow || 0) - (extraSlow[e.id] || 0)),
      tie:
        e.tactic?.mode === 'moon-tree'
          ? { crown: 2, eye: 1, root: 0 }[e.tactic.part]
          : (i * 17 + s.seed + s.round * 11) % 31,
    };
  });
}

function buildRegularActionItems(s, entries, length, minSlot, actionSlows = {}) {
  const actions = [];
  for (const entry of entries) {
    const regularCount = Math.max(0, entry.count - (entry.fixedFirst ? 1 : 0));
    if (!regularCount) continue;
    const speedFor = (actionIndex) => {
      if (entry.priority) return length + 1;
      const move = intent(s, entry.id, actionIndex);
      const actionSlow = actionSlows[`${entry.id}:${actionIndex}`] || 0;
      if (move?.fixedSpeed !== undefined && move?.fixedSpeed !== null) {
        const slowPenalty = actionSlow + (s.units?.[entry.id]?.buffs?.slow || 0);
        return Math.max(1, Number(move.fixedSpeed) - slowPenalty);
      }
      if (move?.isCharge || move?.isChargedRelease) {
        return Math.max(1, Math.min(entry.baseSpeed, 2) - actionSlow);
      }
      return Math.max(1, entry.baseSpeed - actionSlow);
    };
    if (entry.def.ironCoachMechanic) {
      const normalCount = Math.max(0, regularCount - 1);
      for (let actionIndex = 0; actionIndex < normalCount; actionIndex++) {
        const actionIdx = actionIndex + (entry.fixedFirst ? 1 : 0);
        const speed = speedFor(actionIdx);
        const normalFirst = Math.max(
          minSlot,
          Math.min(length - 3, length - 1 - speed - Math.max(0, normalCount - 1)),
        );
        const desired =
          normalCount === 1
            ? Math.max(minSlot, Math.min(length - 2, length - speed))
            : Math.min(length - 2, normalFirst + actionIndex * 2);
        actions.push({
          id: entry.id,
          speed,
          tie: entry.tie,
          actionIndex: actionIdx,
          desired,
          immovable: entry.priority,
        });
      }
      actions.push({
        id: entry.id,
        speed: 1,
        tie: entry.tie,
        actionIndex: regularCount - 1 + (entry.fixedFirst ? 1 : 0),
        desired: Math.max(minSlot, length - 1),
        immovable: true,
      });
    } else if (entry.def.collectorMechanic) {
      const isCharging = Boolean(s.units[entry.id]?.chargingMove);
      const normalCount = Math.max(0, regularCount - 1);
      for (let actionIndex = 0; actionIndex < normalCount; actionIndex++) {
        const actionIdx = actionIndex + (entry.fixedFirst ? 1 : 0);
        const speed = speedFor(actionIdx);
        const normalFirst = Math.max(
          minSlot,
          Math.min(length - 2, length - 1 - speed - Math.max(0, normalCount - 1)),
        );
        const normalSpan = Math.max(0, length - 2 - normalFirst);
        const desired =
          normalCount === 1
            ? Math.max(minSlot, Math.min(length - 2, length - speed))
            : Math.min(
                length - 2,
                normalFirst + Math.round((actionIndex * normalSpan) / Math.max(1, normalCount - 1)),
              );
        actions.push({
          id: entry.id,
          speed,
          tie: entry.tie,
          actionIndex: actionIdx,
          desired,
          immovable: false,
        });
      }
      const tailIdx = regularCount - 1 + (entry.fixedFirst ? 1 : 0);
      const speed = speedFor(tailIdx);
      const tailSpeed = isCharging ? 1 : Math.min(speed, 4);
      actions.push({
        id: entry.id,
        speed: tailSpeed,
        tie: entry.tie,
        actionIndex: tailIdx,
        desired: Math.max(
          minSlot,
          isCharging ? length - 1 : Math.min(length - 1, length - tailSpeed),
        ),
        immovable: isCharging,
      });
    } else if (regularCount === 1 || entry.def.splitActions === false) {
      for (let actionIndex = 0; actionIndex < regularCount; actionIndex++) {
        const actionIdx = actionIndex + (entry.fixedFirst ? 1 : 0);
        const speed = speedFor(actionIdx);
        const desired = Math.max(minSlot, Math.min(length - 1, length - speed));
        actions.push({
          id: entry.id,
          speed,
          tie: entry.tie,
          actionIndex: actionIdx,
          desired,
          immovable: entry.priority,
        });
      }
    } else {
      for (let actionIndex = 0; actionIndex < regularCount; actionIndex++) {
        const actionIdx = actionIndex + (entry.fixedFirst ? 1 : 0);
        const speed = speedFor(actionIdx);
        const desired = Math.max(minSlot, Math.min(length - 1, length - speed));
        actions.push({
          id: entry.id,
          speed,
          tie: entry.tie,
          actionIndex: actionIdx,
          desired,
          immovable: entry.priority,
        });
      }
    }
  }
  return actions;
}

function placeTimelineActions(actions, slots, slotActions, length, floorSlot) {
  actions.sort((a, b) => b.speed - a.speed || a.tie - b.tie || a.actionIndex - b.actionIndex);
  for (const item of actions) {
    const desired = Math.max(floorSlot, Math.min(length - 1, item.desired));
    let at = desired;
    while (at < length && slots[at]) at++;
    if (at === length) {
      at = desired - 1;
      while (at >= floorSlot && slots[at]) at--;
      if (at < floorSlot) {
        at = length - 1;
        while (at >= floorSlot && slots[at]) at--;
      }
    }
    if (at >= floorSlot) {
      slots[at] = item.id;
      if (slotActions) slotActions[at] = item;
    }
  }
}

export function enemyTimelineWithMeta(s, extraSlow = {}) {
  if (s.phase === 'opening') {
    return { slots: [null], slotActions: [null], entries: [], minSlot: 0, length: 1 };
  }
  const entries = buildTimelineEntries(s, extraSlow);
  const totalEnemyActions = entries.reduce((sum, entry) => sum + entry.count, 0);
  const length = 3 + totalEnemyActions;
  const slots = Array(length).fill(null);
  const slotActions = Array(length).fill(null);
  let lockedFrontCount = 0;
  for (const entry of entries) {
    if (!entry.fixedFirst) continue;
    while (lockedFrontCount < length && slots[lockedFrontCount]) lockedFrontCount++;
    if (lockedFrontCount < length) {
      slots[lockedFrontCount] = entry.id;
      slotActions[lockedFrontCount] = {
        id: entry.id,
        speed: length + 2,
        tie: entry.tie,
        actionIndex: 0,
        desired: lockedFrontCount,
        immovable: true,
        fixedFirst: true,
      };
      lockedFrontCount++;
    }
  }
  const minSlot = lockedFrontCount;
  const actions = buildRegularActionItems(s, entries, length, minSlot);
  placeTimelineActions(actions, slots, slotActions, length, minSlot);
  return { slots, slotActions, entries, minSlot, length };
}

export function recomputeFutureEnemySlots(s, timelineMeta, actionSlows, cutoff) {
  if (s.phase === 'opening') return false;
  const { slots, slotActions, entries, minSlot, length } = timelineMeta;
  const futureKeys = new Set();
  for (let i = Math.max(0, cutoff + 1); i < length; i++) {
    const meta = slotActions[i];
    if (meta) futureKeys.add(`${meta.id}:${meta.actionIndex}`);
  }
  if (!futureKeys.size) return false;
  for (let i = Math.max(0, cutoff + 1); i < length; i++) {
    slots[i] = null;
    slotActions[i] = null;
  }
  const allRegular = buildRegularActionItems(s, entries, length, minSlot, actionSlows);
  const futureActions = allRegular.filter((item) =>
    futureKeys.has(`${item.id}:${item.actionIndex}`),
  );
  const floorSlot = Math.max(minSlot, cutoff + 1);
  placeTimelineActions(futureActions, slots, slotActions, length, floorSlot);
  return true;
}

export function enemyTimeline(s, extraSlow = {}) {
  return enemyTimelineWithMeta(s, extraSlow).slots;
}
