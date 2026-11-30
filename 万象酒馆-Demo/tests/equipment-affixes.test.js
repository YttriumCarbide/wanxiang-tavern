import test from 'node:test';
import assert from 'node:assert/strict';
import { newLibrary } from '../src/ai/library.js';
import {
  buyEquipment,
  grantDecoration,
  instantiateEquipmentFromDescriptor,
  prepareReforgeEquipment,
  confirmReforgeEquipment,
  socketDecoration,
  temperEquipment,
  temperCost,
  levelStatScale,
  restoreEquipment,
} from '../src/equipment.js';
import { DECORATION_POOL } from '../src/content/decorations.js';

function makeGear(library, overrides = {}) {
  const { template } = instantiateEquipmentFromDescriptor({
    id: 'gear-test',
    name: '守夜短剑',
    flavor: '变量 API 简介不被数值生成器覆盖。',
    value: 60,
    category: 'weapon',
    quality: 'rare',
    level: 1,
    seed: 778,
    ...overrides,
  });
  library.equipment.catalog.push(template);
  return template;
}

function prepared() {
  const library = newLibrary();
  library.inventory.ether = 1000;
  library.inventory.gold = 10000;
  library.characters[0].growth = { ...library.characters[0].growth, level: 5 };
  const template = makeGear(library);
  const instance = buyEquipment(library, template.id, 'owned-gear', { seed: 12 });
  return { library, template, instance };
}

test('equipment levels scale from one stable basis and never reroll skills or socket layout', () => {
  const { library, template, instance } = prepared();
  const originalStats = structuredClone(instance.stats);
  const originalSkills = structuredClone(instance.skillGrants);
  const originalSockets = structuredClone(instance.sockets);
  const firstCost = temperCost(template, instance, 2);
  temperEquipment(library, instance.id, 2);
  const secondCost = temperCost(template, instance, 5);
  temperEquipment(library, instance.id, 5);
  assert.equal(instance.level, 5);
  assert.deepEqual(instance.skillGrants, originalSkills);
  assert.deepEqual(instance.sockets, originalSockets);
  for (const [key, value] of Object.entries(originalStats)) {
    const expected = Math.max(1, Math.round(value * levelStatScale(key, 5)));
    assert.equal(instance.stats[key], expected, key);
  }
  assert.equal(library.inventory.gold, 10000 - firstCost - secondCost);
});

test('reforge is previewed before replacement and returns mounted decorations without loss', () => {
  const { library, template, instance } = prepared();
  const slotSize = instance.sockets[0];
  const jewel = DECORATION_POOL.find((entry) => entry.slotSize <= slotSize);
  const decoration = grantDecoration(library, jewel.id, 'jewel-owned');
  socketDecoration(library, instance.id, 0, decoration.id, { confirmed: true });
  const beforeGold = library.inventory.gold;
  const preview = prepareReforgeEquipment(library, instance.id, 224);
  assert.equal(library.inventory.gold, beforeGold, 'preview alone does not charge');
  assert.equal(preview.before.socketedDecorationIds[0], decoration.id);
  library.inventory.gold -= preview.cost;
  const after = confirmReforgeEquipment(library, preview);
  assert.equal(library.inventory.gold, beforeGold - preview.cost);
  assert.equal(after.investedEther, instance.investedEther);
  assert.deepEqual(after.socketedDecorationIds, Array(after.sockets.length).fill(null));
  assert.deepEqual(library.equipment.decorations.find((entry) => entry.id === decoration.id), decoration);
  assert.equal(library.equipment.catalog[0].name, template.name);
});

test('legacy socket restoration distinguishes absent socket state from an intentionally empty socket', () => {
  const { template, instance } = prepared();
  const jewel = DECORATION_POOL[0];
  const legacyDecoration = { skillId: jewel.skillId, points: 1 };
  const base = {
    id: 'legacy-mounted',
    templateId: template.id,
    category: 'weapon',
    level: 1,
    quality: 'rare',
    stats: { hp: 2 },
    rules: [],
    skillGrants: [],
    sockets: [3],
    socketedDecorations: [legacyDecoration],
  };
  const restored = restoreEquipment({
    catalog: [template],
    owned: [
      { ...base, id: 'legacy-empty', socketedDecorationIds: [null] },
      { ...base, id: 'legacy-mounted-2' },
    ],
    decorations: [],
  });
  const empty = restored.owned.find((entry) => entry.id === 'legacy-empty');
  const mounted = restored.owned.find((entry) => entry.id === 'legacy-mounted-2');
  assert.deepEqual(empty.socketedDecorationIds, [null]);
  assert.equal(restored.decorations.some((entry) => entry.id === 'legacy-empty:decoration:0'), false);
  assert.equal(mounted.socketedDecorationIds[0], 'legacy-mounted-2:decoration:0');
  assert.equal(restored.decorations.length, 1);
  assert.equal(instance.sockets.length > 0, true);
});
