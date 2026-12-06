import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newBattle,
  newEncounter,
  preview,
  advance,
  makeAction,
  makeSwap,
  effectiveBuff,
  campRest,
} from '../src/engine.js';
import {
  EQUIPMENT_QUALITIES,
  normalizeEquipment,
  buyEquipment,
  equip,
  equippedDefinitions,
  applyEquipment,
  reforgeEquipment,
  reforgeCost,
  temperEquipment,
  temperCost,
  dismantleEquipment,
  maxUnlockedEquipmentLevel,
  restoreEquipment,
  rollEquipmentQuality,
  materializeEquipment,
  summarizeEquippedStats,
} from '../src/equipment.js';
import { rulesFor } from '../src/triggers.js';
import { compileEquipmentSkillRules } from '../src/content/equipment-skills.js';
import { equipmentBaseStatsText, equipmentDescription } from '../src/skill-text.js';
import { instantiateEquipmentFromDescriptor } from '../src/equipment.js';
import { EQUIPMENT_SKILL_LIST } from '../src/content/equipment-skills.js';
import { DECORATION_POOL } from '../src/content/decorations.js';
import { readVariableResponse } from '../src/ai/pipeline/variable-request.js';
import { applyDungeonVariables } from '../src/journey-variables.js';
import { archiveMilestone, archiveOverlandLoot } from '../src/archives.js';
import { normalizeRules } from '../src/triggers.js';
import { HEROES } from '../src/data.js';
import { newLibrary, compileRoster, restoreLibrary } from '../src/ai/library.js';
import {
  recordSettlement,
  pandoraEligible,
  joinPandora,
  performedFrontRearSwap,
} from '../src/companion-events.js';
import { officialSummonPool } from '../src/summoning.js';
import { developerOption, restoreGenerationOptions } from '../src/generation-options.js';

function withRules(rules) {
  const hero = structuredClone(HEROES[0]);
  hero.equipment = [{ id: 'test-ring', name: '试炼指环', stats: {}, rules: normalizeRules(rules) }];
  return { [hero.id]: hero };
}
function eventRule(event, effects, target = 'self', limit = 2) {
  return { mode: 'event', event, target, effects, conditions: [], limit };
}

test('dungeon equipment is delivered once and unlocks additional copies for exchange', () => {
  const library = newLibrary();
  const job = {
    runId: 'loot-run',
    map: 'ruins',
    level: 3,
    npcPlaceholders: [],
    seen: [],
    won: true,
  };
  const result = {
    npcs: [],
    equipment: [{ name: '回廊短剑', category: 'weapon', value: 20, flavor: '旅途收获' }],
  };
  library.history.push({ runId: job.runId, complete: true });
  const [drop] = applyDungeonVariables(library, job, result);
  assert.equal(drop.level, 3);
  assert.equal(drop.source.runId, job.runId);
  assert.equal(drop.investedEther, 0);
  assert.equal(library.inventory.ether, 0);
  assert.deepEqual(applyDungeonVariables(library, job, result), []);

  const old = structuredClone(library);
  old.equipment.owned = [];
  delete old.equipment.catalog.find((item) => item.id === drop.templateId).lootReceived;
  const recovered = restoreLibrary(old);
  assert(recovered.equipment.owned.some((item) => item.id === drop.id));
  recovered.equipment.owned = [];
  assert(!restoreLibrary(recovered).equipment.owned.some((item) => item.id === drop.id));

  library.inventory.ether = 20;
  const extra = buyEquipment(library, drop.templateId, 'extra-copy');
  assert.equal(extra.templateId, drop.templateId);
  assert.equal(library.inventory.ether, 0);
  assert.equal(library.equipment.owned.length, 2);
});

test('equipment has three slots, unique physical ownership, exact ether price and persists into combat', () => {
  const library = newLibrary();
  const template = normalizeEquipment(
    { name: '碎晶剑', description: '普攻增加2', stats: { attack: 2 }, rules: [] },
    { id: 'ore', value: 25, name: '晶矿', map: 'frost' },
  );
  library.equipment.catalog.push(template);
  library.inventory.ether = 25;
  buyEquipment(library, 'ore', 'owned-1');
  assert.equal(library.inventory.ether, 0);
  equip(library, 'official-aegis', 0, 'owned-1');
  assert.throws(() => equip(library, 'official-lyria', 0, 'owned-1'), /已被使用/);
  assert.throws(() => equip(library, 'official-aegis', 4, null), /装备槽/);
  const restored = restoreLibrary(JSON.parse(JSON.stringify(library)));
  const roster = compileRoster(restored);
  assert.equal(roster.aegis.attack, HEROES[0].attack + library.equipment.owned[0].stats.attack);
  const battle = newBattle(['sprout'], roster);
  assert.equal(battle.units.aegis.maxMp, HEROES[0].mp, 'attack-only gear preserves blue bar');
  assert.equal(battle.units.aegis.mp, HEROES[0].mp);
  assert.equal(equippedDefinitions(restored, restored.characters[0])[0].price, 25);
  assert.throws(() => buyEquipment(library, 'ore', 'owned-2'), /以太不足/);
  assert.throws(
    () =>
      normalizeEquipment(
        { name: '伪造', description: '', stats: { constructor: 1, attack: 40 } },
        { id: 'invalid', name: '石片', value: 1 },
      ),
    /属性/,
  );
});

test('conditional equipment aura follows real formation and disappears when owner dies', () => {
  const rules = [
    {
      mode: 'continuous',
      target: 'self',
      conditions: [{ type: 'front' }],
      effects: [{ type: 'buff', buff: 'iron', value: 2 }],
    },
  ];
  const state = newBattle(['sprout'], withRules(rules));
  assert.equal(effectiveBuff(state, 'aegis', 'iron'), 2);
  state.formation = ['serin', 'lyria', 'morrow', 'aegis', 'vesper', 'rook'];
  assert.equal(effectiveBuff(state, 'aegis', 'iron'), 0);
  state.formation.reverse();
  state.units.aegis.hp = 0;
  assert.equal(effectiveBuff(state, 'aegis', 'iron'), 0);
  const haste = newBattle(
    ['sprout'],
    withRules([
      { mode: 'continuous', target: 'self', effects: [{ type: 'buff', buff: 'haste', value: 3 }] },
    ]),
  );
  haste.units.aegis.buffs.haste = 2;
  assert.equal(effectiveBuff(haste, 'aegis', 'haste'), 2);
});

test('preview is pure, event limits persist across encounters and reset for a new dungeon', () => {
  const definitions = withRules([eventRule('afterAttack', [{ type: 'shield', value: 3 }])]);
  let state = newBattle(['sprout'], definitions);
  const original = JSON.stringify(state);
  let result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);
  assert.equal(JSON.stringify(state), original);
  assert.deepEqual(
    preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]).final,
    result.final,
  );
  state = newEncounter(
    { enemyIds: ['sprout'], hpScale: 1, map: 'ruins' },
    campRest(advance(result)).state,
    1,
  );
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);
  state = newEncounter({ enemyIds: ['sprout'], hpScale: 1, map: 'ruins' }, result.final, 2);
  assert.equal(
    preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]).final.units.aegis.block,
    0,
  );
  state = newBattle(['sprout'], definitions);
  assert.equal(
    preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]).final.units.aegis.block,
    3,
  );
});

test('equipment buffs and heals cannot recursively proc gain/healed rules', () => {
  const rules = [
    eventRule('afterAttack', [{ type: 'buff', buff: 'strength', value: 1 }]),
    eventRule('gainPositive', [{ type: 'shield', value: 5 }]),
    eventRule('healed', [{ type: 'heal', value: 3 }]),
  ];
  const state = newBattle(['sprout'], withRules(rules));
  const result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.buffs.strength, 1);
  assert.equal(result.final.units.aegis.block, 0);
  const active = structuredClone(HEROES[0]);
  active.skills[0].effects = [{ type: 'buff', buff: 'strength', value: 1 }];
  active.skills[0].target = 'self';
  active.equipment = withRules(rules).aegis.equipment;
  const natural = newBattle(['sprout'], { aegis: active });
  const buff = preview(natural, [makeAction(natural, 'aegis', active.skills[0].id, 'aegis', 0)]);
  assert.equal(buff.final.units.aegis.block, 5);
});

test('new generic passives use the same rule engine as equipment; front/rear swaps are actual events', () => {
  const hero = structuredClone(HEROES[3]);
  hero.skills[1] = {
    id: 'rear-support',
    name: '援护',
    passive: true,
    location: '全战斗',
    rules: normalizeRules([eventRule('enterFront', [{ type: 'shield', value: 4 }], 'self', 1)]),
  };
  const state = newBattle(['sprout'], { serin: hero });
  const result = preview(state, [makeSwap('serin', 0, 0)]);
  assert.equal(result.final.units.serin.block, 4);
  assert.equal(performedFrontRearSwap(state, result), true);
});

test('trigger damage cannot masquerade as a natural kill and chain another equipment effect', () => {
  const rules = [
    eventRule('damageDealt', [{ type: 'damage', value: 20 }], 'target'),
    eventRule('kill', [{ type: 'shield', value: 5 }]),
  ];
  const state = newBattle(['sprout'], withRules(rules));
  const result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.sprout.hp, 0);
  assert.equal(result.final.units.aegis.block, 0);
  state.units.sprout.hp = 1;
  assert.equal(
    preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]).final.units.aegis.block,
    5,
  );
});

test('variable equipment shells stay text-only while local blueprints build legal three-dimensional gear', () => {
  const descriptors = [];
  for (const quality of Object.keys(EQUIPMENT_QUALITIES)) {
    for (const category of ['weapon', 'armor', 'pendant']) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const descriptor = {
          id: `${quality}-${category}-${seed}`,
          name: '变量 API 命名的装备',
          value: 100,
          flavor: '变量 API 返回的简介。',
          category,
          quality,
          level: 1,
          seed,
        };
        const { template, instance } = instantiateEquipmentFromDescriptor(descriptor);
        descriptors.push(instance);
        assert.equal(template.name, descriptor.name);
        assert.equal(template.flavor, descriptor.flavor);
        assert.ok(Object.keys(template.stats).length > 0);
        assert.ok(template.skillGrants.length > 0);
        const tier = EQUIPMENT_QUALITIES[quality].tier;
        assert.ok(template.skillGrants.length <= (tier <= 3 ? 1 : 2));
        assert.ok(template.sockets.length <= (tier <= 2 ? 1 : tier === 3 ? 2 : 3));
        assert.ok(template.budget.used <= template.budget.total + 1e-8);
        assert.deepEqual(instance.statBasis.stats, instance.stats);
      }
    }
  }
  assert.equal(descriptors.length, 180);
  assert.equal(EQUIPMENT_SKILL_LIST.length, 14);
  assert.ok(EQUIPMENT_SKILL_LIST.every((skill) => skill.slotSize <= 2));
  assert.equal(DECORATION_POOL.length, EQUIPMENT_SKILL_LIST.length);
  const input = { mode: 'dungeon', markedVictory: true, npcPlaceholders: [], bondCandidate: null };
  const shell = {
    schemaVersion: 1,
    mode: 'dungeon',
    summary: '',
    nextHook: '',
    npcs: [],
    equipment: [{ id: 'variable-gear', name: '长夜短剑', value: 60, flavor: '刃上凝着冷光。' }],
    topics: { unrelated: '', weak: [], strong: '' },
    bond: null,
  };
  const parsed = readVariableResponse(
    `<wanxiang_output>${JSON.stringify(shell)}</wanxiang_output>`,
    input,
  );
  assert.equal(parsed.equipment[0].name, '长夜短剑');
  assert.throws(() =>
    readVariableResponse(
      `<wanxiang_output>${JSON.stringify({ ...shell, equipment: [{ ...shell.equipment[0], stats: { attack: 1 } }] })}</wanxiang_output>`,
      input,
    ),
  );
});

test('Pandora is excluded from all official draws and only joins once after two distinct settlements', () => {
  const library = newLibrary();
  const book = {
    entries: {
      0: { content: '潘多拉', extensions: { wanxiang: { characterId: 'official-pandora' } } },
    },
  };
  assert.deepEqual(officialSummonPool(library, book), []);
  recordSettlement(library, 'run1');
  recordSettlement(library, 'run1');
  assert.equal(pandoraEligible(library), false);
  recordSettlement(library, 'run2');
  assert.equal(joinPandora(library), true);
  assert.equal(joinPandora(library), false);
  assert.equal(library.characters.filter((member) => member.id === 'official-pandora').length, 1);
  assert.equal(restoreLibrary(library).progression.swapLesson, 'pending');
});

test('developer-only retreat and archive editing require both switches; equipment mana reduction clamps to zero', () => {
  assert.equal(
    developerOption(restoreGenerationOptions({ allowRetreat: true }), 'allowRetreat'),
    false,
  );
  assert.equal(
    developerOption(
      restoreGenerationOptions({ developerMode: true, allowRetreat: true }),
      'allowRetreat',
    ),
    true,
  );
  const combat = applyEquipment(HEROES[0], [
    { stats: { manaCost: 2 }, rules: [] },
    { stats: { manaCost: 2 }, rules: [] },
  ]);
  assert.ok(combat.skills.every((skill) => skill.passive || skill.mp >= 0));
});

test('equipment quality tiers, Lv.1..99 scaling, reforge, temper, dismantle, restore and natural text', () => {
  const library = newLibrary();
  const droppedBook = {
    id: 'book-1',
    title: '深层回廊',
    boss: true,
    exploration: { map: 'frost', sequence: 6 },
    items: [{ name: '冰髓指环', description: '寒气环绕', value: 42, encounter: 4 }],
    npcs: [],
  };
  const record = { runId: 'run-frost-6', map: 'frost' };
  archiveMilestone(library, droppedBook, record, 4);
  const dropped = library.archives.items.at(-1);
  assert(dropped.level >= 1 && dropped.level <= 99);
  assert(dropped.quality in EQUIPMENT_QUALITIES);

  const rolledBoss = rollEquipmentQuality({ context: 'boss', value: 42, seed: 99 });
  assert(rolledBoss in EQUIPMENT_QUALITIES);

  const design = {
    statFocus: ['attack', 'hp'],
    rules: [
      {
        mode: 'event',
        event: 'damageTaken',
        target: 'self',
        conditions: [],
        effects: [{ type: 'shield', power: 'medium' }],
      },
    ],
  };
  const rolledSpec = materializeEquipment({ design, level: 8, quality: 'rare', seed: 11 });
  const template = normalizeEquipment(
    {
      name: '深寒长靴',
      flavor: '踏雪留霜。',
      level: 8,
      quality: 'rare',
      description: '临时描述',
      design,
      ...rolledSpec,
      rules: normalizeRules(rolledSpec.rules),
    },
    { id: 'boots', name: '雪靴残片', value: 60, map: 'frost', level: 8, quality: 'rare' },
  );
  template.description = equipmentDescription(template);
  assert(template.description.includes(`hp上限 +${template.stats.hp}`));
  assert(
    template.description.includes(
      `受到hp伤害后，自身获得${template.rules[0].effects[0].value}点护盾`,
    ),
  );
  assert(!template.description.includes('skillDamage'));

  library.equipment.catalog.push(template);
  library.inventory.ether = 2000;
  library.inventory.gold = 1000;
  library.characters[0].growth = { ...(library.characters[0].growth || {}), level: 12 };
  const bought = buyEquipment(library, template.id, 'inst-1', { seed: 11 });
  assert.equal(bought.level, 8);
  assert.equal(bought.quality, 'rare');
  assert.equal(maxUnlockedEquipmentLevel(library) >= 12, true);

  const afterBuyEther = library.inventory.ether;
  const invested = bought.investedEther;
  let remainingGold = library.inventory.gold - reforgeCost(template, bought);
  const reforged = reforgeEquipment(library, 'inst-1', 77);
  assert.equal(library.inventory.gold, remainingGold);
  assert(reforged.rollPercent >= 0 && reforged.rollPercent <= 100);
  remainingGold -= temperCost(template, reforged, 12);
  const tempered = temperEquipment(library, 'inst-1', 12);
  assert.equal(library.inventory.gold, remainingGold);
  assert.equal(tempered.level, 12);
  assert.throws(
    () => temperEquipment(library, 'inst-1', maxUnlockedEquipmentLevel(library) + 1),
    /解锁/,
  );

  assert.equal(library.inventory.ether, afterBuyEther);
  assert.equal(tempered.investedEther, invested);

  const restoredEq = restoreEquipment(JSON.parse(JSON.stringify(library.equipment)));
  assert.equal(restoredEq.owned[0].quality, 'rare');
  assert.equal(restoredEq.owned[0].level, 12);
  assert(restoredEq.owned[0].statRanges);
  assert(restoredEq.owned[0].statBasis);

  equip(library, library.characters[0].id, 1, 'inst-1');
  assert.throws(() => dismantleEquipment(library, 'inst-1'), /穿戴/);
  equip(library, library.characters[0].id, 1, '');
  const beforeEther = library.inventory.ether;
  const refund = dismantleEquipment(library, 'inst-1');
  assert(refund > 0);
  assert.equal(library.inventory.ether, beforeEther + refund);
  assert.equal(library.equipment.owned.length, 0);

  archiveOverlandLoot(library, {
    runId: 'overland-test-1',
    title: '古道试炼',
    leg: { id: 'outskirts->road-bridge', level: 5, to: { name: '石桥' } },
    items: [
      { stageId: 'outskirts->road-bridge', name: '巡林短匕', description: '轻巧刀锋', value: 18 },
    ],
  });
  const ol = library.archives.items.find((entry) => entry.source?.overland);
  assert.equal(ol.level, 5);
  assert(ol.quality in EQUIPMENT_QUALITIES);
});

test('event rule scopes normalize limits and render unlimited descriptions without undefined', () => {
  const unlimited = normalizeRules([
    {
      mode: 'event',
      event: 'afterAttack',
      target: 'self',
      effects: [{ type: 'shield', value: 3 }],
      conditions: [],
      scope: 'unlimited',
    },
  ]);
  assert.equal(unlimited[0].scope, 'unlimited');
  assert.equal('limit' in unlimited[0], false);
  const battle = normalizeRules([
    { ...eventRule('afterAttack', [{ type: 'shield', value: 3 }], 'self', 2), scope: 'battle' },
  ]);
  assert.equal(battle[0].scope, 'battle');
  assert.equal(battle[0].limit, 2);
  const expedition = normalizeRules([
    {
      mode: 'event',
      event: 'afterAttack',
      target: 'self',
      effects: [{ type: 'shield', value: 3 }],
      conditions: [],
      scope: 'expedition',
      limit: 2,
    },
  ]);
  assert.equal(expedition[0].scope, 'expedition');
  assert.equal(expedition[0].limit, 2);
  assert.throws(
    () =>
      normalizeRules([
        {
          mode: 'event',
          event: 'afterAttack',
          target: 'self',
          effects: [{ type: 'shield', value: 3 }],
          conditions: [],
          scope: 'unlimited',
          limit: 2,
        },
      ]),
    /次数上限/,
  );
  assert.throws(
    () =>
      normalizeRules([
        {
          mode: 'event',
          event: 'afterAttack',
          target: 'self',
          effects: [{ type: 'shield', value: 3 }],
          conditions: [],
          scope: 'unknown',
        },
      ]),
    /次数范围/,
  );
  const description = equipmentDescription({
    name: '试炼指环',
    description: '',
    stats: {},
    rules: unlimited,
  });
  assert(description.includes('不限次数'));
  assert(!description.includes('undefined'));
});

test('event rule scopes reset across turns and encounters; unlimited never records proc uses', () => {
  const unlimitedRules = [
    {
      mode: 'event',
      event: 'afterAttack',
      target: 'self',
      effects: [{ type: 'shield', value: 3 }],
      conditions: [],
      scope: 'unlimited',
    },
  ];
  const battleRules = [
    {
      mode: 'event',
      event: 'afterAttack',
      target: 'self',
      effects: [{ type: 'shield', value: 3 }],
      conditions: [],
      scope: 'battle',
      limit: 1,
    },
  ];
  const expeditionRules = [
    {
      mode: 'event',
      event: 'afterAttack',
      target: 'self',
      effects: [{ type: 'shield', value: 3 }],
      conditions: [],
      scope: 'expedition',
      limit: 1,
    },
  ];
  const unlimitedDefs = withRules(unlimitedRules);
  delete unlimitedDefs.aegis.equipment[0].rules[0].limit;
  let state = newBattle(['sprout'], unlimitedDefs);
  const original = JSON.stringify(state);
  let result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(JSON.stringify(state), original);
  assert.equal(result.final.units.aegis.block, 3);
  assert(
    !Object.keys(result.final.procUses || {}).some((key) => key.includes('equipment:test-ring')),
  );
  state = newEncounter({ enemyIds: ['sprout'], hpScale: 1, map: 'ruins' }, result.final, 1);
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);
  assert(
    !Object.keys(result.final.procUses || {}).some((key) => key.includes('equipment:test-ring')),
  );

  const battleDefs = withRules(battleRules);
  state = newBattle(['sprout'], battleDefs);
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);
  state = newEncounter({ enemyIds: ['sprout'], hpScale: 1, map: 'ruins' }, result.final, 1);
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);

  const expeditionDefs = withRules(expeditionRules);
  state = newBattle(['sprout'], expeditionDefs);
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 3);
  state = newEncounter({ enemyIds: ['sprout'], hpScale: 1, map: 'ruins' }, result.final, 1);
  result = preview(state, [makeAction(state, 'aegis', 'attack', 'sprout', 0)]);
  assert.equal(result.final.units.aegis.block, 0);
});

test('materializeEquipment differentiates scopes for the same seed and quality', () => {
  const design = {
    ruleRevision: 2,
    statFocus: ['hp'],
    rules: [
      {
        mode: 'event',
        event: 'afterAttack',
        target: 'self',
        conditions: [],
        effects: [{ type: 'shield', power: 'medium' }],
      },
    ],
  };
  function compile(scope) {
    const scoped = structuredClone(design);
    scoped.rules[0].scope = scope;
    return materializeEquipment({ design: scoped, level: 20, quality: 'legendary', seed: 44 });
  }
  const unlimited = compile('unlimited');
  const battle = compile('battle');
  const expedition = compile('expedition');
  assert.equal(unlimited.rules[0].scope, 'unlimited');
  assert.equal(unlimited.rules[0].limit, undefined);
  assert.equal(battle.rules[0].scope, 'battle');
  assert.equal(battle.rules[0].limit, 3);
  assert.equal(expedition.rules[0].scope, 'expedition');
  assert.equal(expedition.rules[0].limit, 4);
  assert(unlimited.rules[0].effects[0].value < battle.rules[0].effects[0].value);
  assert(battle.rules[0].effects[0].value < expedition.rules[0].effects[0].value);
  assert.equal(unlimited.rules[0].triggerRevision, 2);
  assert.equal(battle.rules[0].triggerRevision, 2);
  assert.equal(expedition.rules[0].triggerRevision, 2);
});

test('legacy equipment blueprints keep their pre-scope materialization and budget semantics', () => {
  const design = {
    statFocus: ['hp'],
    rules: [
      {
        mode: 'event',
        event: 'afterAttack',
        target: 'self',
        conditions: [],
        effects: [{ type: 'shield', power: 'medium' }],
      },
    ],
  };
  const legacy = materializeEquipment({ design, level: 20, quality: 'legendary', seed: 44 });
  assert.equal(legacy.rules[0].scope, 'expedition');
  assert.equal(legacy.rules[0].limit, 3);
  assert.equal(legacy.rules[0].triggerRevision, undefined);
  assert.equal(legacy.rules[0].effects[0].value, 30);
});

test('equipment skill procs display skill name + level and summarizeEquippedStats totals gear stats', () => {
  const compiledRules = compileEquipmentSkillRules('provoke-ironwall', 2, 10);
  assert(compiledRules.length > 0);
  assert.equal(compiledRules[0].skillName, '挑衅铁壁');
  assert.equal(compiledRules[0].skillLevel, 2);

  const unitRules = rulesFor({
    skills: [],
    equipment: [
      {
        id: 'equipment-skills:hero',
        name: '装备技能汇总',
        category: 'passive',
        rules: compiledRules,
      },
    ],
  });
  assert.equal(unitRules[0].name, '挑衅铁壁 Lv.2');

  const totals = summarizeEquippedStats([
    { category: 'weapon', stats: { attack: 6, hp: 10 } },
    { category: 'armor', stats: { hp: 14, startingShield: 8, manaCost: 1 } },
    { category: 'gem', stats: { hp: 5 }, dcBonus: { str: 2 } },
    { category: 'passive', name: '装备技能汇总', stats: { attack: 999 } },
  ]);
  assert.deepEqual(totals.stats, { attack: 6, hp: 29, startingShield: 8, manaCost: 1 });
  assert.deepEqual(totals.dcBonus, { str: 2 });
});

test('equipmentBaseStatsText outputs only base stats without duplicating skill grants or sockets', () => {
  const mainGear = {
    stats: { hp: 18, attack: 6 },
    skillGrants: [{ skillId: 'provoke-ironwall', points: 2 }],
    sockets: [2, 1],
  };
  const baseText = equipmentBaseStatsText(mainGear);
  assert(baseText.includes('hp上限 +18'));
  assert(baseText.includes('普攻伤害 +6'));
  assert(!baseText.includes('固有技能'));
  assert(!baseText.includes('宝珠孔位'));

  const fullText = equipmentDescription(mainGear);
  assert(fullText.includes('固有技能'));
  assert(fullText.includes('宝珠孔位'));

  const gemText = equipmentBaseStatsText({ dcBonus: { str: 2 } });
  assert(gemText.includes('力量'));
});
