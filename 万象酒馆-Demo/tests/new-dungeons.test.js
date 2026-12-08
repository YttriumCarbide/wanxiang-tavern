import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { DEFINITIONS, encounterSpec } from '../src/data.js';
import { NEW_DUNGEON_REGIONS } from '../src/content/new-dungeon-regions.js';
import {
  GRAVE_ENEMIES,
  GRAVE_BOSSES,
  DRAGONHUSK_ENEMIES,
  DRAGONHUSK_BOSSES,
  LABORATORY_ENEMIES,
  LABORATORY_BOSSES,
} from '../src/content/new-dungeon-adversaries.js';

const assets = new URL('../assets/', import.meta.url);
const regions = [
  ['mistgrave-town', GRAVE_ENEMIES, GRAVE_BOSSES],
  ['dragonhusk-sanctum', DRAGONHUSK_ENEMIES, DRAGONHUSK_BOSSES],
  ['dragonhusk-laboratory', LABORATORY_ENEMIES, LABORATORY_BOSSES],
];
const clips = [
  'Idle',
  'Charge_Up',
  'Normal_Attack',
  'Special_Attack',
  'Special_Action',
  'Talon_Rend',
  'Break_Stagger',
];

test('new regions connect routes, enemies, portraits, models and overlord animations', async () => {
  const worldbook = JSON.parse(await readFile(new URL('builtin-worldbook.json', assets), 'utf8'));
  for (const [id, enemies, bosses] of regions) {
    const region = NEW_DUNGEON_REGIONS[id];
    assert.equal(enemies.length, 15, id);
    assert.equal(bosses.length, 4, id);
    assert.equal(region.nodes.filter((node) => node.kind === 'mainline').length, 5, id);
    assert.equal(region.nodes.filter((node) => node.kind === 'branch').length, 1, id);
    assert.equal(bosses.filter((enemy) => enemy.overlord).length, 1, id);
    for (const file of [`${id}.glb`, `preview-${id}.glb`]) {
      await access(new URL(file, assets));
    }
    assert(
      Object.values(worldbook.entries).some((entry) => entry.key?.includes(`map:${id}`)),
      id,
    );
    for (const enemy of [...enemies, ...bosses]) {
      assert(DEFINITIONS[enemy.id], enemy.id);
      await access(new URL(enemy.model, assets));
      await access(new URL(`portraits/${enemy.portrait}.svg`, assets));
      assert(
        Object.values(worldbook.entries).some(
          (entry) =>
            entry.extensions?.wanxiang?.monsterId === enemy.id ||
            entry.extensions?.wanxiang?.monsterIds?.includes(enemy.id),
        ),
        `${enemy.id} worldbook`,
      );
    }
    const overlord = bosses.find((enemy) => enemy.overlord);
    assert(encounterSpec(4, overlord.id).enemyIds.includes(overlord.id));
    const bytes = await readFile(new URL(overlord.model, assets));
    assert.equal(bytes.readUInt32LE(0), 0x46546c67);
    const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
    assert.deepEqual(
      doc.animations.map((animation) => animation.name),
      clips,
      `${overlord.id} animations`,
    );
  }
});
