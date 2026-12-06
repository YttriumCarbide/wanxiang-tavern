import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { UNIVERSAL_ENEMIES, UNIVERSAL_BOSSES } from '../src/content/universal-adversaries.js';
import { DEFINITIONS } from '../src/data.js';
import { validateGameData } from '../src/validation.js';
import { newBattle, preview, advance, intent, makeReposition } from '../src/engine.js';
import { definitionsFor } from '../src/catalog.js';
import { lockEnemyDecisions } from '../src/enemy-tactics.js';
import { worldReference, normalizeWorld } from '../src/worlds.js';
import { syncBuiltinWorldbook } from '../src/ai/worldbook.js';
import { universalEnemyBlocks } from '../tools/build-universal-enemies.mjs';
import { renderVoxelEnemyPortrait } from '../tools/voxel-enemy-art.mjs';

const all = [...UNIVERSAL_ENEMIES, ...UNIVERSAL_BOSSES];
const normal = (ids) => advance(preview(newBattle(ids), []));

test('ten neutral enemies and three phased bosses are usable by maps and the existing archive', () => {
  assert.equal(UNIVERSAL_ENEMIES.length, 10);
  assert.equal(UNIVERSAL_BOSSES.length, 3);
  assert.deepEqual(validateGameData(), []);
  const reference = worldReference();
  for (const enemy of all) {
    assert(reference.enemies.some((entry) => entry.id === enemy.id));
    assert(reference.appearances.some((entry) => entry.portrait === enemy.portrait));
    const canonical = DEFINITIONS[enemy.id];
    assert(canonical, `${enemy.id} must keep a registered stable ID`);
    assert.equal(canonical.id, enemy.id);
    assert.equal(canonical.name, enemy.name);
    assert.equal(canonical.category, enemy.category);
    assert.equal(canonical.baseSpecies, enemy.baseSpecies);
  }
  const world = normalizeWorld({
    id: 'world-universal',
    map: 'ruins',
    name: '无所属旅途',
    background: '路途、聚落与沿途生物组成一个自足的世界。'.repeat(9),
    landmarks: ['落脚点', '旧路', '离开此地的方向'],
    enemies: [],
    enemyIds: ['greyProwler', 'manyShellBeast'],
  });
  assert.deepEqual(world.enemyIds, ['greyProwler', 'manyShellBeast']);
});

test('hunter aims at a visible position once and a planned swap still dodges it', () => {
  const state = newBattle(['greyProwler']);
  state.units.lyria.hp = 18;
  state.units.greyProwler.buffs.slow = 3;
  const start = advance(preview(state, []));
  assert.equal(intent(start, 'greyProwler').slot, 1);
  const result = preview(start, [makeReposition(0, 1, 0)]);
  assert.equal(result.valid, true, JSON.stringify(result.invalid));
  const event = result.events.find((entry) => entry.type === 'enemy');
  assert.deepEqual(event.targets, ['aegis']);
  assert.equal(event.after.units.lyria.hp, 18);
  assert.deepEqual(start.formation.slice(0, 2), ['aegis', 'lyria']);
  assert.equal(intent(event.after, 'greyProwler').slot, 1);
});

test('support enemies choose a wounded enemy ally without healing player characters', () => {
  const state = normal(['veilMender', 'hollowSentry']);
  state.units.hollowSentry.hp = 10;
  state.units.lyria.hp = 5;
  lockEnemyDecisions(state, definitionsFor(state));
  assert.equal(intent(state, 'veilMender').name, '紧急包扎');
  const healAmount = intent(state, 'veilMender').effects.find(
    (effect) => effect.type === 'heal',
  ).value;
  const result = preview(state, []);
  assert(result.valid, JSON.stringify(result.invalid));
  const healIndex = result.events.findIndex(
    (entry) => entry.actor === 'veilMender' && entry.type === 'enemy',
  );
  const heal = result.events[healIndex];
  assert(heal);
  const before = result.events[healIndex - 1]?.after || state;
  assert.equal(
    heal.after.units.hollowSentry.hp,
    Math.min(before.units.hollowSentry.maxHp, before.units.hollowSentry.hp + healAmount),
  );
  assert.equal(heal.after.units.lyria.hp, before.units.lyria.hp);
  assert.equal(heal.after.units.lyria.hp, 5);
  state.round = 2;
  lockEnemyDecisions(state, definitionsFor(state));
  assert.equal(intent(state, 'veilMender').name, '微光投射');
});

test('skitter, breaker, poison spread and boss tactics respond to different start-of-round states', () => {
  const state = normal(['facetSkitter', 'hollowSentry', 'greyStinger']);
  state.units.facetSkitter.hp = 10;
  state.units.lyria.buffs.iron = 3;
  state.units.lyria.buffs.poison = 4;
  state.units.morrow.buffs.poison = 3;
  lockEnemyDecisions(state, definitionsFor(state));
  assert.equal(intent(state, 'facetSkitter').name, '闭壳修复');
  assert.equal(intent(state, 'hollowSentry').name, '碎盾重锤');
  assert.equal(intent(state, 'hollowSentry').slot, 1);
  assert.equal(intent(state, 'greyStinger').slot, 0);
  const boss = normal(['manyShellBeast']);
  assert.deepEqual(intent(boss, 'manyShellBeast').slots, [0, 1, 2]);
  boss.formation[0] = null;
  boss.formation[1] = null;
  boss.units.manyShellBeast.hp = 80;
  lockEnemyDecisions(boss, definitionsFor(boss));
  assert.equal(intent(boss, 'manyShellBeast').name, '裂牙追猎');
  assert.deepEqual(intent(boss, 'manyShellBeast').slots, [2]);
  const result = preview(boss, []);
  assert.deepEqual(preview(boss, []), result);
  assert(result.valid);
});

test('judge locks armor and adjacent positions, while the core repairs only its own side on cooldown', () => {
  const judge = normal(['unmooredJudge']);
  judge.units.lyria.buffs.strength = 2;
  lockEnemyDecisions(judge, definitionsFor(judge));
  assert.equal(intent(judge, 'unmooredJudge').slot, 1);
  assert.equal(intent(judge, 'unmooredJudge').name, '强者裁定');
  judge.units.unmooredJudge.hp = 70;
  lockEnemyDecisions(judge, definitionsFor(judge));
  assert.deepEqual(intent(judge, 'unmooredJudge').slots, [1, 2]);
  judge.units.aegis.buffs.iron = 2;
  lockEnemyDecisions(judge, definitionsFor(judge));
  assert.equal(intent(judge, 'unmooredJudge').name, '壁垒终裁');
  assert.deepEqual(intent(judge, 'unmooredJudge').slots, [0]);
  const core = normal(['returningCore', 'greyProwler']);
  core.units.greyProwler.hp = 1;
  core.units.greyProwler.buffs.bind = 1;
  core.round = 2;
  lockEnemyDecisions(core, definitionsFor(core));
  assert.equal(intent(core, 'returningCore').name, '光潮扩散');
  core.round = 3;
  lockEnemyDecisions(core, definitionsFor(core));
  assert.equal(intent(core, 'returningCore').name, '返光修补');
  const healAmount = intent(core, 'returningCore').effects.find(
    (effect) => effect.type === 'heal',
  ).value;
  const result = preview(core, []);
  assert(result.valid, JSON.stringify(result.invalid));
  const eventIndex = result.events.findIndex(
    (entry) => entry.actor === 'returningCore' && entry.type === 'enemy',
  );
  const event = result.events[eventIndex];
  assert(event);
  const before = result.events[eventIndex - 1]?.after || core;
  assert.equal(
    event.after.units.greyProwler.hp,
    Math.min(before.units.greyProwler.maxHp, before.units.greyProwler.hp + healAmount),
  );
  assert.equal(event.after.units.aegis.hp, before.units.aegis.hp);
  assert.equal(event.after.units.aegis.hp, core.units.aegis.hp);
});

test('every enemy has reproducible matching GLB source and full-size plinth-free card art', async () => {
  for (const enemy of all) {
    const blocks = universalEnemyBlocks(enemy);
    const source = JSON.parse(
      await readFile(
        new URL(`../../万象异境-体素模型/通用敌人/${enemy.portrait}.json`, import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(source.blocks, JSON.parse(JSON.stringify(blocks)));
    assert(blocks.length >= 25 && new Set(blocks.map((block) => block.group)).size >= 4);
    assert(!blocks.some((block) => /base|plinth|pedestal/i.test(block.group)));
    const svg = await readFile(
      new URL(`../assets/portraits/${enemy.portrait}.svg`, import.meta.url),
      'utf8',
    );
    const upgradedIsoPortrait =
      svg.includes('data-art-style="isometric-voxel-v3"') &&
      svg.startsWith('<svg') &&
      svg.trimEnd().endsWith('</svg>');
    if (!upgradedIsoPortrait) {
      assert.equal(svg, renderVoxelEnemyPortrait(enemy, blocks));
    }
    const glb = await readFile(new URL(`../assets/${enemy.model}`, import.meta.url));
    assert.equal(glb.toString('ascii', 0, 4), 'glTF');
    assert.equal(glb.readUInt32LE(8), glb.length);
  }
});

test('the additive prompt migration is idempotent and preserves custom entries and switches', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const source = {
    entries: { 2: { uid: 2, content: '玩家自定义的背景', disable: true, order: 123 } },
  };
  const next = syncBuiltinWorldbook(source, builtin);
  assert.equal(next.entries[2].content, source.entries[2].content);
  assert.equal(next.entries[2].disable, true);
  assert.equal(next.entries[2].order, 123);
  assert.deepEqual(syncBuiltinWorldbook(next, builtin), next);
  const monsterIds = new Set();
  for (const entry of Object.values(next.entries)) {
    if (entry.extensions?.wanxiang?.monsterId) {
      monsterIds.add(entry.extensions.wanxiang.monsterId);
    }
    for (const id of entry.extensions?.wanxiang?.monsterIds || []) {
      monsterIds.add(id);
    }
  }
  for (const enemy of all) assert(monsterIds.has(enemy.id));
  assert.equal(Object.keys(source.entries).length, 1);
});
