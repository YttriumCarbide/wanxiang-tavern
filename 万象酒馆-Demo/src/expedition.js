import { ENCOUNTERS, HEROES, encounterSpec } from './data.js';
import { newEncounter, campRest } from './engine.js';
import { withoutDiningBonus } from './dining.js';
import { explorationSpec } from './exploration.js';
import { FINAL_ENCOUNTER, STORY_RING_CHARGE } from './content/journey-rules.js';
import { expeditionActs, expeditionNodeType } from './adventure/definition.js';
import { adventureReady } from './adventure/state.js';
import { recordExpeditionHarvest } from './expedition-harvest.js';

export { expeditionActs, expeditionNodeType };
export function newExpedition(boss = 'bossGate', heroDefinitions = {}, exploration = null) {
  const quickTestBoss = Boolean(exploration?.quickTestBoss);
  return {
    id: crypto.randomUUID(),
    boss,
    heroDefinitions: structuredClone(heroDefinitions),
    index: quickTestBoss ? FINAL_ENCOUNTER : 0,
    records: [],
    carried: null,
    status: 'active',
    exploration: exploration ? structuredClone(exploration) : null,
  };
}
export function currentEncounterSpec(expedition, index = expedition.index) {
  if (expedition.developerEncounter) return expedition.developerEncounter;
  if (expedition.overlandBattle) return expedition.overlandBattle.spec;
  if (expedition.ambushBattle) return expedition.ambushBattle.spec;
  if (expedition.prologueBattle) return expedition.prologueBattle.spec;
  if (expedition.prologueBattle) return expedition.prologueBattle.spec;
  const spec = expedition.exploration
    ? explorationSpec(expedition.exploration, index)
    : encounterSpec(index, expedition.boss);
  if (expedition.adventure && expedition.exploration?.tutorial && index === 2)
    return {
      ...spec,
      enemyIds: ['millNettle', 'millGiantVole'],
      initialEnemyBuffs: { millNettle: { vulnerable: 1 } },
    };
  return spec;
}
export function beginEncounter(expedition) {
  if (expedition.status !== 'active') throw Error('Expedition already finished');
  if (expedition.restPending) throw Error('请先选择睡眠或用餐');
  if (
    !expedition.ambushBattle &&
    ['event', 'quest', 'story'].includes(expeditionNodeType(expedition))
  )
    throw Error('当前是RP节点，不创建战斗');
  return newEncounter(
    {
      ...currentEncounterSpec(expedition),
      initialHeroDebuffs: expedition.nextBattleDebuffs,
      initialHeroBuffs: expedition.nextBattleBuffs,
      ...(expedition.corridorRing?.actor && expedition.corridorRing.encounter === expedition.index
        ? { initialEmblemCharge: { [expedition.corridorRing.actor]: STORY_RING_CHARGE } }
        : {}),
      ...(expedition.emblemArrival?.recipient?.actor && expedition.index === 4
        ? { initialEmblemCharge: { [expedition.emblemArrival.recipient.actor]: STORY_RING_CHARGE } }
        : {}),
    },
    expedition.carried,
    expedition.index,
    expedition.heroDefinitions,
  );
}

export function completeAdventureNode(expedition, book) {
  const index = expedition.index;
  const acts = expeditionActs(expedition);
  const nodeType = expeditionNodeType(expedition);
  if (!expedition.adventure || !['event', 'quest', 'story'].includes(nodeType))
    throw Error('当前不是RP节点');
  if (nodeType === 'event' && !expedition.adventure.event.resolved) throw Error('请先完成事件选择');
  if (nodeType === 'quest' && !adventureReady(book.adventure, expedition.adventure))
    throw Error('主要目标尚未完成');
  if (expedition.records.some((record) => record.index === index)) throw Error('此节点已完成');
  const nodeName =
    nodeType === 'event'
      ? book.adventure.event.title
      : nodeType === 'quest'
        ? book.adventure.quest.title
        : `${book?.title || '故事章节'} · 第 ${index + 1} 幕`;
  expedition.records.push({
    index,
    name: nodeName,
    map: expedition.exploration?.map || 'ruins',
    type: nodeType,
    rounds: 0,
    rewards: {},
    rewardId: `${expedition.id}:node-${index}`,
    party: {},
  });
  expedition.index++;
  if (expedition.index >= acts.length) expedition.status = 'complete';
}
export function completeEncounter(expedition, state) {
  if (state.phase !== 'victory') throw Error('Encounter has not been won');
  delete expedition.nextBattleDebuffs;
  delete expedition.nextBattleBuffs;
  if (expedition.ambushBattle) {
    const rest = campRest(withoutDiningBonus(state));
    expedition.carried = rest.state;
    const rewards = { summonContracts: 0, gold: 15 };
    const rewardId = `${expedition.id}:ambush:${expedition.index}:${expedition.records.length}:${Date.now()}`;
    recordExpeditionHarvest(expedition, rewardId, rewards);
    delete expedition.ambushBattle;
    expedition.ambushReturned = true;
    return {
      complete: false,
      ambushCleared: true,
      rewards,
      rewardId,
      changes: rest.changes,
    };
  }
  if (expedition.records.some((r) => r.index === state.encounter))
    throw Error('Encounter already recorded');
  if (state.encounter !== expedition.index) throw Error('Encounter does not match expedition');
  const spec = currentEncounterSpec(expedition, state.encounter);
  expedition.id ||= crypto.randomUUID();
  const rewardId = `${expedition.id}:${state.encounter}`;
  const rewards = {
    summonContracts:
      (expedition.overlandBattle && spec.boss) || state.encounter === ENCOUNTERS.length - 1 ? 1 : 0,
    gold: spec.boss ? 100 : 20,
    ...(expedition.exploration?.replay && state.encounter === ENCOUNTERS.length - 1
      ? { ether: expedition.recollectionEther || 0 }
      : {}),
    ...(spec.itemRewards ? { items: structuredClone(spec.itemRewards) } : {}),
  };
  recordExpeditionHarvest(expedition, rewardId, rewards);
  expedition.records.push({
    index: state.encounter,
    name: spec.name,
    map: spec.map,
    rounds: Math.max(1, state.round),
    rewards,
    rewardId,
    party: Object.fromEntries(
      state.formation
        .filter(Boolean)
        .map((id) => [id, { hp: state.units[id].hp, mp: state.units[id].mp }]),
    ),
  });
  if (expedition.overlandBattle || state.encounter === ENCOUNTERS.length - 1) {
    expedition.status = 'complete';
    return { complete: true, changes: [], rewards, rewardId };
  }
  const rest = campRest(withoutDiningBonus(state));
  expedition.carried = rest.state;
  expedition.index++;
  if (state.encounter === 2) expedition.restPending = true;
  return {
    complete: false,
    rewards,
    rewardId,
    changes: rest.changes,
    next: currentEncounterSpec(expedition),
  };
}

/** Save post-battle hero HP, MP, ring charges, and expedition state before the next skirmish wave. */
export function carrySkirmishWave(expedition, state) {
  const rest = campRest(withoutDiningBonus(state));
  expedition.carried = rest.state;
  return rest;
}

/** A single choice after battle three; the returned engine changes drive every recovery animation. */
export function chooseRest(expedition, choice) {
  if (!expedition.restPending || !expedition.carried || expedition.index !== 3)
    throw Error('当前不能休整');
  const result = campRest(expedition.carried, choice);
  expedition.carried = result.state;
  expedition.restPending = false;
  expedition.restChoice = choice;
  return result.changes;
}

/** Accumulate per-battle contribution into the active expedition without double-counting encounters. */
export function recordRunContribution(expedition, battle) {
  if (!expedition || !battle?.contribution) return;
  const encounterKey = Number.isInteger(battle.encounter) ? battle.encounter : 0;
  const counted = (expedition.countedContributionEncounters ||= []);
  if (counted.includes(encounterKey)) return;
  counted.push(encounterKey);
  const totals = (expedition.runContribution ||= {});
  HEROES.forEach((slot, index) => {
    const id = expedition.partyIds?.[index] || slot.id;
    const contribution = battle.contribution?.[slot.id];
    if (!id || !contribution) return;
    const entry = (totals[id] ||= { damage: 0, healing: 0, shield: 0, kills: 0 });
    entry.damage += contribution.damage || 0;
    entry.healing += contribution.healing || 0;
    entry.shield += contribution.shield || 0;
    entry.kills += contribution.kills || 0;
  });
}

/** Resolve the single dungeon MVP across accumulated expedition contributions (only when complete). */
export function selectRunMvpId(battle, expedition) {
  const runTotals = expedition?.runContribution || null;
  const candidates = HEROES.map((slot, index) => {
    const id = expedition?.partyIds?.[index] || slot.id;
    const unit = battle?.units?.[slot.id];
    const contribution = (runTotals && runTotals[id]) || battle?.contribution?.[slot.id] || {};
    const score =
      (contribution.damage || 0) +
      (contribution.healing || 0) * 1.5 +
      (contribution.shield || 0) +
      (contribution.kills || 0) * 15;
    if (!id) return null;
    if (!runTotals && (unit?.side !== 'hero' || unit.hp <= 0)) return null;
    return { id, score, alive: Boolean(unit?.side === 'hero' && unit.hp > 0) };
  }).filter(Boolean);
  candidates.sort(
    (left, right) => right.score - left.score || Number(right.alive) - Number(left.alive),
  );
  return candidates[0]?.id || null;
}
