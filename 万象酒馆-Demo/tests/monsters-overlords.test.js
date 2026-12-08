import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateGameData } from '../src/validation.js';
import { DEFINITIONS, encounterSpec } from '../src/data.js';
import { WORLD_PHENOMENA } from '../src/content/world-phenomena.js';
import { LADDER_ENEMIES, LADDER_BOSSES } from '../src/content/ladder-adversaries.js';
import { COMMON_ENEMIES, COMMON_BOSSES } from '../src/content/common-adversaries.js';
import { EROSION_ENEMIES, EROSION_BOSSES } from '../src/content/erosion-adversaries.js';
import {
  DRAGONHUSK_BOSSES,
  DRAGONHUSK_ENEMIES,
  GRAVE_BOSSES,
  GRAVE_ENEMIES,
  LABORATORY_BOSSES,
  LABORATORY_ENEMIES,
} from '../src/content/new-dungeon-adversaries.js';
import { REGIONS } from '../src/content/regions.js';
import { NEW_DUNGEON_REGIONS } from '../src/content/new-dungeon-regions.js';
import { DROP_GROUPS } from '../src/content/enemy-drops.js';
import { ALL_MONSTER_LORE, monsterWorldbook } from '../src/content/monsters.js';
import { SKIRMISH_ECOLOGIES } from '../src/skirmishes.js';
import { shouldStandOnCard, overlordAssetUrls } from '../src/overlord-registry.js';
import { syncBuiltinWorldbook } from '../src/ai/worldbook.js';
import { buildEnemyArchiveEntries } from '../src/archive-enemies.js';

const ASSETS = fileURLToPath(new URL('../assets', import.meta.url));

async function inspectGlb(filename) {
  const bytes = await readFile(path.join(ASSETS, filename));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${filename}: invalid GLB magic`);
  assert.equal(bytes.readUInt32LE(4), 2, `${filename}: expected glTF version 2`);
  const jsonLen = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
  let triangles = 0;
  for (const mesh of doc.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if (Number.isInteger(prim.indices)) {
        triangles += Math.floor((doc.accessors?.[prim.indices]?.count || 0) / 3);
      } else if (Number.isInteger(prim.attributes?.POSITION)) {
        triangles += Math.floor((doc.accessors?.[prim.attributes.POSITION]?.count || 0) / 3);
      }
    }
  }
  return { doc, triangles, meshes: (doc.meshes || []).length };
}

function isNonVoxelOverlordDoc(doc) {
  return (
    doc.extras?.nonVoxel === true ||
    Boolean(doc.nodes?.[0]?.extras?.nonVoxel) ||
    doc.nodes?.[0]?.extras?.modelType === 'Articulated procedural creature'
  );
}

test('validateGameData accepts all expanded monsters and overlord flags cleanly', () => {
  assert.doesNotThrow(() => validateGameData());
});

test("all 22 Jacob's Ladder monsters, 18 common monsters, lore, drops and worldbook entries resolve", async () => {
  const phenomenon = WORLD_PHENOMENA.find((entry) => entry.id === 'jacobs-ladder-exploration');
  assert(phenomenon, 'Missing jacobs-ladder-exploration phenomenon');
  assert.equal(phenomenon.comment, '地点详情：雅各布天梯');
  const parseNames = (prefix) => {
    const line = phenomenon.content
      .split('\n')
      .map((s) => s.trim())
      .find((s) => s.startsWith(prefix));
    assert(line, `Missing ${prefix} line in world-phenomena.js`);
    return line
      .slice(prefix.length)
      .replace(/。$/, '')
      .split('，')
      .map((s) => s.trim())
      .filter(Boolean);
  };
  const mobNames = parseNames('1.小怪：');
  const eliteNames = parseNames('2.精英：');
  const bossNames = parseNames('3.首领：');
  const overlordNames = parseNames('4.霸主：');
  assert.equal(mobNames.length, 9);
  assert.equal(eliteNames.length, 6);
  assert.equal(bossNames.length, 6);
  assert.equal(overlordNames.length, 1);

  const byName = new Map(Object.values(DEFINITIONS).map((def) => [def.name, def]));
  for (const name of mobNames) {
    const def = byName.get(name);
    assert(def, `Missing Jacob's Ladder mob ${name}`);
    assert(!def.elite && !def.boss && !def.overlord);
  }
  for (const name of eliteNames) {
    const def = byName.get(name);
    assert(def, `Missing Jacob's Ladder elite ${name}`);
    assert(def.elite && !def.boss);
  }
  for (const name of bossNames) {
    const def = byName.get(name);
    assert(def, `Missing Jacob's Ladder boss ${name}`);
    assert(def.boss && !def.overlord);
  }
  for (const name of overlordNames) {
    const def = byName.get(name);
    assert(def, `Missing Jacob's Ladder overlord ${name}`);
    assert(def.boss && def.overlord);
  }
  assert.equal(DEFINITIONS.radiantWyvern.overlord, true);
  assert.equal(DEFINITIONS.radiantWyvern.standOnCard, true);
  assert.equal(DEFINITIONS.ladderWebSpider.boss, true);
  assert.equal(DEFINITIONS.ladderCrowman.boss, true);

  const book = JSON.parse(await readFile(path.join(ASSETS, 'builtin-worldbook.json'), 'utf8'));
  const worldEntriesByMonster = new Map(
    Object.values(book.entries || {})
      .filter((e) => e.extensions?.wanxiang?.monsterId)
      .map((e) => [e.extensions.wanxiang.monsterId, e]),
  );
  const groupedEntriesByMonster = new Map();
  for (const entry of Object.values(book.entries || {})) {
    for (const mid of entry.extensions?.wanxiang?.monsterIds || []) {
      groupedEntriesByMonster.set(mid, entry);
    }
  }
  const apepEntry = worldEntriesByMonster.get('apepLamb');
  assert(apepEntry);
  assert.deepEqual(apepEntry.key, ['apepLamb', '阿佩普的羔羊']);

  assert.equal(LADDER_ENEMIES.length, 15);
  assert.equal(LADDER_BOSSES.length, 7);
  assert.equal(COMMON_ENEMIES.length, 15);
  assert.equal(COMMON_BOSSES.length, 3);

  const ecologyPool = new Set(
    Object.values(SKIRMISH_ECOLOGIES).flatMap((eco) => [
      ...(eco.mobs || []),
      ...(eco.elites || []),
      ...(eco.bosses || []),
    ]),
  );
  for (const enemy of [...COMMON_ENEMIES, ...COMMON_BOSSES]) {
    assert(ecologyPool.has(enemy.id), `Missing ${enemy.id} in SKIRMISH_ECOLOGIES`);
  }

  const portraitDrops = new Set(Object.values(DROP_GROUPS).flat());
  for (const enemy of [...LADDER_ENEMIES, ...LADDER_BOSSES, ...COMMON_ENEMIES, ...COMMON_BOSSES]) {
    const def = DEFINITIONS[enemy.id];
    assert(def, `Missing DEFINITIONS entry for ${enemy.id}`);
    assert(portraitDrops.has(def.portrait), `Missing DROP_GROUPS for ${def.portrait}`);
    assert(ALL_MONSTER_LORE[def.id], `Missing ALL_MONSTER_LORE for ${def.id}`);
    assert(monsterWorldbook(def.id, def.name).length > 10);
    assert(
      def.boss || def.overlord
        ? worldEntriesByMonster.has(def.id)
        : groupedEntriesByMonster.has(def.id),
      `Missing builtin-worldbook entry for ${def.id}`,
    );
  }
});

test('Overlord formations, standOnCard flags, and non-voxel vs 3-tier voxel GLB progression hold strictly', async () => {
  for (const id of [
    'apepLamb',
    'moonCrown',
    'moonEye',
    'moonRoot',
    'ares',
    'radiantWyvern',
    'alchemicalPuppet',
    'darkscaleWarlord',
    'banditSyndicateKing',
    'graveCorruptedKeeper',
    'shedPrismaticCube',
    'huskProfessor',
  ]) {
    assert.equal(DEFINITIONS[id].overlord, true, `${id} must be overlord`);
    assert.equal(DEFINITIONS[id].standOnCard, true, `${id} must stand on card`);
  }
  for (const id of ['aresCannonLeft', 'aresCannonRight']) {
    assert.equal(DEFINITIONS[id].standOnCard, true, `${id} must stand on card`);
  }
  assert.equal(shouldStandOnCard(DEFINITIONS.apepLamb), true);
  assert.equal(shouldStandOnCard(DEFINITIONS.mossSlime), false);

  const urls = overlordAssetUrls(DEFINITIONS);
  assert.equal(urls.length, 15);
  for (const modelName of [
    'apep-lamb.glb',
    'radiant-wyvern.glb',
    'ares.glb',
    'moon-eye.glb',
    'alchemical-puppet.glb',
    'darkscale-warlord.glb',
    'bandit-syndicate-king.glb',
    'silver-crown-syndicate-archon.glb',
    'arena-q-iron-coach.glb',
    'reliclight-clock.glb',
    'firmament-shark.glb',
    'reliclight-patroller.glb',
    'grave-corrupted-keeper.glb',
    'shed-prismatic-cube.glb',
    'husk-professor.glb',
  ]) {
    assert(urls.includes(`./assets/${modelName}`), `Missing overlord URL ${modelName}`);
  }
  for (const modelName of [
    'arena-q-tower-captain.glb',
    'arena-q-pike-captain.glb',
    'arena-q-maul.glb',
    'arena-q-blade-captain.glb',
    'arena-q-hound-captain.glb',
    'arena-q-veteran.glb',
  ]) {
    assert(
      !urls.includes(`./assets/${modelName}`),
      `Non-overlord arena boss ${modelName} must stand inside card`,
    );
  }

  for (const bossId of [
    'moonEye',
    'radiantWyvern',
    'banditSyndicateKing',
    'goblinKingGorg',
    'erosionRiftTyrant',
  ]) {
    const spec = encounterSpec(4, bossId);
    assert(spec.enemyIds.includes(bossId), `encounterSpec failed to mount ${bossId}`);
  }

  const mobTris = [];
  const eliteTris = [];
  const bossTris = [];
  const overlordTris = [];

  for (const enemy of [
    ...LADDER_ENEMIES,
    ...LADDER_BOSSES,
    ...COMMON_ENEMIES,
    ...COMMON_BOSSES,
    ...EROSION_ENEMIES,
    ...EROSION_BOSSES,
    ...GRAVE_ENEMIES,
    ...GRAVE_BOSSES,
    ...DRAGONHUSK_ENEMIES,
    ...DRAGONHUSK_BOSSES,
    ...LABORATORY_ENEMIES,
    ...LABORATORY_BOSSES,
  ]) {
    const svg = await readFile(path.join(ASSETS, 'portraits', `${enemy.portrait}.svg`), 'utf8');
    assert.match(svg, /width="600"\s+height="900"/, `${enemy.portrait}.svg portrait dimensions`);
    const info = await inspectGlb(enemy.model);
    if (enemy.overlord) {
      assert.equal(isNonVoxelOverlordDoc(info.doc), true, `${enemy.model}: expected nonVoxel=true`);
      assert.equal(info.doc.extras?.voxelBoxes ?? 0, 0, `${enemy.model}: expected voxelBoxes=0`);
      assert(info.meshes >= 6, `${enemy.model}: expected >= 6 meshes`);
      assert(info.triangles >= 3800, `${enemy.model}: expected >= 3800 triangles`);
      overlordTris.push(info.triangles);
    } else if (enemy.boss) {
      assert.equal(info.doc.extras?.nonVoxel, false);
      assert(info.doc.extras?.voxelBoxes >= 195 && info.doc.extras?.voxelBoxes <= 300);
      assert(info.meshes >= 4);
      bossTris.push(info.triangles);
    } else if (enemy.elite) {
      assert.equal(info.doc.extras?.nonVoxel, false);
      assert(info.doc.extras?.voxelBoxes >= 105 && info.doc.extras?.voxelBoxes <= 165);
      assert(info.meshes >= 4);
      eliteTris.push(info.triangles);
    } else {
      assert.equal(info.doc.extras?.nonVoxel, false);
      assert(info.doc.extras?.voxelBoxes >= 45 && info.doc.extras?.voxelBoxes <= 80);
      assert(info.meshes >= 4);
      mobTris.push(info.triangles);
    }
  }

  for (const modelName of [
    'apep-lamb.glb',
    'radiant-wyvern.glb',
    'ares.glb',
    'ares-cannon-left.glb',
    'ares-cannon-right.glb',
    'moon-crown.glb',
    'moon-eye.glb',
    'moon-root.glb',
    'darkscale-warlord.glb',
    'bandit-syndicate-king.glb',
    'firmament-shark.glb',
    'reliclight-patroller.glb',
    'grave-corrupted-keeper.glb',
    'shed-prismatic-cube.glb',
    'husk-professor.glb',
  ]) {
    const portraitSlug = modelName.replace(/\.glb$/, '');
    const portraitSvg = await readFile(
      path.join(ASSETS, 'portraits', `${portraitSlug}.svg`),
      'utf8',
    );
    assert.match(portraitSvg, /width="600"\s+height="900"/, `${portraitSlug}.svg dimensions`);
    assert.match(
      portraitSvg,
      /data-art-style="sculpted-overlord-v1"/,
      `${portraitSlug}.svg must use the sculpted overlord artwork`,
    );
    const info = await inspectGlb(modelName);
    assert.equal(isNonVoxelOverlordDoc(info.doc), true, `${modelName}: expected nonVoxel=true`);
    assert.equal(info.doc.extras?.voxelBoxes ?? 0, 0, `${modelName}: expected voxelBoxes=0`);
    assert(info.meshes >= 6, `${modelName}: expected >= 6 meshes`);
    assert(info.triangles >= 4000, `${modelName}: expected >= 4000 triangles`);
    if (modelName === 'firmament-shark.glb' || modelName === 'reliclight-patroller.glb') {
      assert(!info.doc.nodes.some(({ name }) => /halo/i.test(name)), `${modelName}: back halo`);
      const clips = new Set(info.doc.animations.map(({ name }) => name));
      for (const clip of [
        'Idle',
        'Normal_Attack',
        'Special_Attack',
        'Special_Action',
        'Talon_Rend',
      ]) {
        assert(clips.has(clip), `${modelName}: missing ${clip}`);
      }
    }
    if (modelName === 'reliclight-patroller.glb') {
      const nodes = new Map(info.doc.nodes.map((node, index) => [node.name, index]));
      assert(
        info.doc.animations.some(({ name }) => name === 'Patroller_Stampede'),
        'reliclight-patroller.glb: missing Patroller_Stampede',
      );
      const strike = info.doc.animations.find(({ name }) => name === 'Normal_Attack');
      const animated = new Set(strike.channels.map(({ target }) => target.node));
      for (let index = 0; index < 6; index++) {
        const hip = nodes.get(`Leg_${index}_Hip`);
        const knee = nodes.get(`Leg_${index}_Knee`);
        const foot = nodes.get(`Leg_${index}_Foot`);
        assert(info.doc.nodes[hip]?.children.includes(knee), `leg ${index}: missing knee joint`);
        assert(info.doc.nodes[knee]?.children.includes(foot), `leg ${index}: missing foot joint`);
        if (index < 2) assert(animated.has(foot), `leg ${index}: front foot must animate`);
      }
    }
    if (!['radiant-wyvern.glb', 'bandit-syndicate-king.glb'].includes(modelName))
      overlordTris.push(info.triangles);
  }

  assert.equal(mobTris.length, 57);
  assert.equal(eliteTris.length, 24);
  assert.equal(bossTris.length, 21);
  assert.equal(overlordTris.length, 18);
  assert(Math.max(...mobTris) < Math.min(...eliteTris), 'Mobs must have fewer tris than elites');
  assert(
    Math.max(...eliteTris) < Math.min(...bossTris),
    'Elites must have fewer tris than standard bosses',
  );
  assert(
    Math.max(...bossTris) < Math.min(...overlordTris),
    'Standard bosses must have fewer tris than Overlords',
  );
});

test('syncBuiltinWorldbook resets legacy blue-light monster entries back to green-light keyword trigger once', async () => {
  const builtin = JSON.parse(await readFile(path.join(ASSETS, 'builtin-worldbook.json'), 'utf8'));
  const saved = syncBuiltinWorldbook({ entries: {} }, builtin);
  for (const entry of Object.values(saved.entries)) {
    if (entry.extensions?.wanxiang?.monsterId || entry.extensions?.wanxiang?.monsterGroupId) {
      entry.constant = true;
      entry.selective = false;
      delete entry.extensions.wanxiang.monsterKeywordFixed;
    }
  }
  const repaired = syncBuiltinWorldbook(saved, builtin);
  for (const entry of Object.values(repaired.entries)) {
    if (entry.extensions?.wanxiang?.monsterId || entry.extensions?.wanxiang?.monsterGroupId) {
      assert.equal(entry.constant, false, `${entry.comment} must reset to keyword green light`);
      assert.equal(entry.selective, true);
      assert.equal(entry.extensions.wanxiang.monsterKeywordFixed, 1);
    }
  }
  assert.deepEqual(syncBuiltinWorldbook(repaired, builtin), repaired);
});

test('buildEnemyArchiveEntries splits 4 enemy tiers and combines 3 Mother Tree parts into one Overlord', () => {
  const buckets = buildEnemyArchiveEntries(DEFINITIONS);
  assert(buckets.minion.length > 0);
  assert(buckets.elite.length > 0);
  assert(buckets.boss.length > 0);
  assert.deepEqual(
    buckets.overlord.map((item) => item.id),
    [
      'apepLamb',
      'moonTree',
      'ares',
      'radiantWyvern',
      'alchemicalPuppet',
      'darkscaleWarlord',
      'banditSyndicateKing',
      'silverCrownSyndicateArchon',
      'arenaQualifierIronCoach',
      'reliclightClock',
      'firmamentSkyShark',
      'reliclightPatroller',
      ...Object.values(NEW_DUNGEON_REGIONS).map(({ boss }) => boss),
    ],
  );
  const moonTree = buckets.overlord.find((item) => item.id === 'moonTree');
  assert.equal(moonTree.name, '母树');
  assert.equal(moonTree.overlord, true);
  assert.equal(moonTree.isComposite, true);
  assert.deepEqual(
    moonTree.parts.map((part) => part.id),
    ['moonCrown', 'moonEye', 'moonRoot'],
  );
  assert.deepEqual(moonTree.models, ['moon-eye.glb', 'moon-eye.glb', 'moon-eye.glb']);
});

test('reliclightPatroller single-target laser intents can target any front slot across seeds', async () => {
  const { newEncounter, intent } = await import('../src/engine.js');
  const { encounterSpec } = await import('../src/data.js');
  const seenNormal = new Set();
  const seenEnraged = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const state = newEncounter({ ...encounterSpec(4, 'reliclightPatroller'), level: 10 }, null, 4);
    state.seed = seed;
    state.round = 1;
    state.phase = 'plan';
    const laser = intent(state, 'reliclightPatroller', 1);
    assert.equal(laser.clip, 'Special_Attack');
    assert.equal(laser.slots.length, 1);
    seenNormal.add(laser.slot);

    state.units.reliclightPatroller.hp = Math.floor(state.units.reliclightPatroller.maxHp * 0.5);
    state.units.reliclightPatroller.enraged = true;
    state.units.reliclightPatroller.bossStage = 2;
    delete state.enemyDecisions;
    const enragedLaser = intent(state, 'reliclightPatroller', 2);
    assert.equal(enragedLaser.clip, 'Special_Attack');
    assert.equal(enragedLaser.slots.length, 1);
    seenEnraged.add(enragedLaser.slot);
  }
  assert.deepEqual([...seenNormal].sort(), [0, 1, 2]);
  assert.deepEqual([...seenEnraged].sort(), [0, 1, 2]);
});

test('reliclightPatroller six legs break progressively on weakness/break and apply penalties', async () => {
  const { newEncounter, preview, advance, enemyTimeline } = await import('../src/engine.js');
  const { encounterSpec } = await import('../src/data.js');
  const state = advance(
    preview(newEncounter({ ...encounterSpec(4, 'reliclightPatroller'), level: 1 }, null, 4), []),
  );
  const boss = state.units.reliclightPatroller;
  assert.equal(boss.patrollerLegsTotal, 6);
  assert.deepEqual(boss.patrollerLegsBroken, []);
  assert.equal(boss.patrollerLegWear, 0);

  // Use official front hero aegis (bastion is axe weakness) across 2 rounds to exceed leg-break threshold (32)
  const s0 = enemyTimeline(state).findIndex((x) => x === null);
  const hitRes1 = preview(state, [
    {
      id: 'a1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightPatroller',
      start: s0,
      ap: 1,
    },
  ]);
  const round2State = advance(hitRes1);
  const s1 = enemyTimeline(round2State).findIndex((x) => x === null);
  const hitRes = preview(round2State, [
    {
      id: 'a2',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightPatroller',
      start: s1,
      ap: 1,
    },
  ]);
  const after1 = hitRes.final.units.reliclightPatroller;
  assert.ok(after1.patrollerLegsBroken.length >= 1, 'weakness hits should break at least one leg');
  assert.ok(
    after1.hp < round2State.units.reliclightPatroller.hp - 21,
    'leg break deals structural bonus damage',
  );
  const legEv = hitRes.events.find((ev) => ev.patrollerLegBreak);
  assert.ok(legEv, 'event should carry patrollerLegBreak');
  assert.deepEqual(legEv.patrollerLegsBroken, after1.patrollerLegsBroken);

  // Break trigger breaks an additional leg
  const breakState = structuredClone(state);
  breakState.units.reliclightPatroller.toughness = 1;
  breakState.units.reliclightPatroller.maxToughness = 3;
  breakState.units.reliclightPatroller.breakWindow = {
    active: true,
    mode: 'special',
    current: 1,
    max: 3,
    majorWeakness: 'axe',
    minorWeaknesses: ['lightning', 'brawl', 'dark'],
    weaknesses: ['axe', 'lightning', 'brawl', 'dark'],
    triggerActionIndex: 1,
  };
  const tlB = enemyTimeline(breakState);
  const sb = tlB.findIndex((x) => x === null);
  const breakRes = preview(breakState, [
    {
      id: 'b1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightPatroller',
      start: sb,
      ap: 1,
    },
  ]);
  assert.equal(breakRes.final.units.reliclightPatroller.broken, true);
  assert.ok(breakRes.final.units.reliclightPatroller.patrollerLegsBroken.length >= 1);

  // Full 6 legs broken: +25% incoming damage and zero selfShield
  const crippledState = structuredClone(state);
  crippledState.units.reliclightPatroller.patrollerLegsBroken = [0, 1, 2, 3, 4, 5];
  crippledState.units.reliclightPatroller.patrollerLegWear = 0;
  crippledState.units.reliclightPatroller.block = 0;
  const beforeHp = crippledState.units.reliclightPatroller.hp;
  const tlC = enemyTimeline(crippledState);
  const sc = tlC.findIndex((x) => x === null);
  const cripRes = preview(crippledState, [
    {
      id: 'c1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightPatroller',
      start: sc,
      ap: 1,
    },
  ]);
  const hpLost = beforeHp - cripRes.final.units.reliclightPatroller.hp;
  assert.ok(hpLost >= 19, `crippled patroller takes 1.25x damage (15 -> ~19, lost ${hpLost})`);
  assert.equal(cripRes.final.units.reliclightPatroller.block, 0);
});

test('firmamentSkyShark submerged reduces damage 35%, breach/break exposes +30% and extra break', async () => {
  const { newEncounter, preview, advance, enemyTimeline } = await import('../src/engine.js');
  const { encounterSpec } = await import('../src/data.js');
  const baseState = advance(
    preview(newEncounter({ ...encounterSpec(4, 'firmamentSkyShark'), level: 1 }, null, 4), []),
  );
  const shark = baseState.units.firmamentSkyShark;
  assert.equal(shark.sharkStance, 'submerged');
  assert.equal(shark.sharkBreachTurns, 0);

  // Bind shark for slot 0 so it stays submerged when aegis attacks -> 35% reduction (15 * 0.65 = 10)
  const subState = structuredClone(baseState);
  subState.units.firmamentSkyShark.buffs.bind = 1;
  const tlSub = enemyTimeline(subState);
  const sSub = tlSub.findIndex((x) => x === null);
  const subRes = preview(subState, [
    {
      id: 's1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'firmamentSkyShark',
      start: sSub,
      ap: 1,
    },
  ]);
  const subHeroEv = subRes.events.find((e) => e.actor === 'aegis' && e.type === 'hero');
  assert.ok(subHeroEv, 'hero bastion event recorded while shark submerged');
  // 15 base dmg * 0.65 submerged = 10
  assert.equal(
    subState.units.firmamentSkyShark.hp - subHeroEv.after.units.firmamentSkyShark.hp,
    10,
  );

  // Without bind, pick slot right after shark's first action (破浪跃噬 at speed 4 -> slot 1, so slot 2) -> hits breached (+30%: 15 -> 20)
  const firstSharkSlot = tlSub.indexOf('firmamentSkyShark');
  const sAfterShark = tlSub.findIndex((x, idx) => x === null && idx > firstSharkSlot);
  assert.ok(sAfterShark > firstSharkSlot);
  const naturalBreachRes = preview(structuredClone(baseState), [
    {
      id: 's1b',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'firmamentSkyShark',
      start: sAfterShark,
      ap: 1,
    },
  ]);
  const natEvIdx = naturalBreachRes.events.findIndex(
    (e) => e.actor === 'aegis' && e.type === 'hero',
  );
  const natBefore = naturalBreachRes.events[natEvIdx - 1]?.after || baseState;
  const natEv = naturalBreachRes.events[natEvIdx];
  assert.equal(natBefore.units.firmamentSkyShark.sharkStance, 'breached');
  assert.equal(natBefore.units.firmamentSkyShark.hp - natEv.after.units.firmamentSkyShark.hp, 20);

  // Breached stance increases damage by 30% (15 -> 20) and weakness deals +1 extra break delta
  const breachState = structuredClone(baseState);
  breachState.units.firmamentSkyShark.sharkStance = 'breached';
  breachState.units.firmamentSkyShark.sharkBreachTurns = 1;
  breachState.units.firmamentSkyShark.toughness = 2;
  breachState.units.firmamentSkyShark.maxToughness = 3;
  breachState.units.firmamentSkyShark.breakWindow = {
    active: true,
    mode: 'special',
    current: 2,
    max: 3,
    majorWeakness: 'spear',
    minorWeaknesses: ['lightning', 'axe', 'dark'],
    weaknesses: ['spear', 'lightning', 'axe', 'dark'],
    triggerActionIndex: 1,
  };
  const tlBr = enemyTimeline(breachState);
  const sBr = tlBr.findIndex((x) => x === null);
  const breachRes = preview(breachState, [
    {
      id: 's2',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'firmamentSkyShark',
      start: sBr,
      ap: 1,
    },
  ]);
  const brEvIdx = breachRes.events.findIndex((e) => e.actor === 'aegis' && e.type === 'hero');
  const brBefore = breachRes.events[brEvIdx - 1]?.after || breachState;
  const brHeroEv = breachRes.events[brEvIdx];
  assert.ok(brHeroEv);
  // 15 base dmg * 1.30 breached = 20
  assert.equal(brBefore.units.firmamentSkyShark.hp - brHeroEv.after.units.firmamentSkyShark.hp, 20);
  // Minor weakness (-1) + breached extra (-1) = 2 -> breaks toughness from 2 to 0
  assert.equal(brHeroEv.after.units.firmamentSkyShark.broken, true);

  // Breaking shark while submerged forces it to surface ('breached')
  const forceSurfaceState = structuredClone(baseState);
  forceSurfaceState.units.firmamentSkyShark.buffs.bind = 1;
  forceSurfaceState.units.firmamentSkyShark.toughness = 1;
  forceSurfaceState.units.firmamentSkyShark.maxToughness = 3;
  forceSurfaceState.units.firmamentSkyShark.breakWindow = {
    active: true,
    mode: 'special',
    current: 1,
    max: 3,
    majorWeakness: 'spear',
    minorWeaknesses: ['lightning', 'axe', 'dark'],
    weaknesses: ['spear', 'lightning', 'axe', 'dark'],
    triggerActionIndex: 1,
  };
  const tlFs = enemyTimeline(forceSurfaceState);
  const sFs = tlFs.findIndex((x) => x === null);
  const fsRes = preview(forceSurfaceState, [
    {
      id: 's3',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'firmamentSkyShark',
      start: sFs,
      ap: 1,
    },
  ]);
  const fsHeroEv = fsRes.events.find((e) => e.actor === 'aegis' && e.type === 'hero');
  assert.equal(fsHeroEv.after.units.firmamentSkyShark.broken, true);
  assert.equal(fsHeroEv.after.units.firmamentSkyShark.sharkStance, 'breached');
  assert.equal(fsHeroEv.sharkStanceChange, 'breached');
});

test('timeline orders dual speed-5 actions in front slots and caps charge/release speed at 2', async () => {
  const { newEncounter, enemyTimeline } = await import('../src/engine.js');
  const dualFastState = newEncounter(
    {
      map: 'wilderness-outpost',
      enemyIds: ['customFastDual'],
      enemyDefinitions: {
        customFastDual: {
          id: 'customFastDual',
          name: '双速先锋',
          category: 'other',
          color: '#ffffff',
          portrait: 'moss-slime',
          model: 'moss-slime.glb',
          attackStyle: 'claw-pounce',
          attackType: 'brawl',
          weaknesses: ['sword'],
          toughness: 2,
          hp: 100,
          speed: 3,
          actions: 2,
          splitActions: true,
          intents: [
            {
              name: '疾风一击',
              slots: [0],
              fixedSpeed: 5,
              effects: [{ type: 'damage', value: 6 }],
            },
            {
              name: '疾风二击',
              slots: [1],
              fixedSpeed: 5,
              effects: [{ type: 'damage', value: 6 }],
            },
          ],
        },
      },
    },
    null,
    4,
  );
  dualFastState.phase = 'plan';
  dualFastState.round = 1;
  const tl = enemyTimeline(dualFastState);
  assert.equal(tl[0], 'customFastDual');
  assert.equal(tl[1], 'customFastDual');

  const chargeState = newEncounter(
    {
      map: 'wilderness-outpost',
      enemyIds: ['customChargeBoss'],
      enemyDefinitions: {
        customChargeBoss: {
          id: 'customChargeBoss',
          name: '蓄力构装',
          category: 'other',
          color: '#ffffff',
          portrait: 'moss-slime',
          model: 'moss-slime.glb',
          attackStyle: 'stone-slam',
          attackType: 'brawl',
          weaknesses: ['axe'],
          toughness: 3,
          hp: 200,
          speed: 6,
          actions: 2,
          splitActions: true,
          intents: [
            { name: '蓄力前摇', slots: [0], isCharge: true, effects: [] },
            {
              name: '蓄力释放',
              slots: [0, 1],
              isChargedRelease: true,
              effects: [{ type: 'damage', value: 15 }],
            },
          ],
        },
      },
    },
    null,
    4,
  );
  chargeState.phase = 'plan';
  chargeState.round = 1;
  const chargeTl = enemyTimeline(chargeState);
  const chargeSlots = chargeTl
    .map((id, idx) => (id === 'customChargeBoss' ? idx : -1))
    .filter((idx) => idx >= 0);
  assert.equal(chargeSlots.length, 2);
  // With base speed 6 capped to 2 and timeline length 5, desired slot is 5 - 2 = 3 (tail end, not slot 0)
  assert.ok(chargeSlots[0] >= 2, `charge action should not take front slot 0, got ${chargeSlots}`);
  assert.ok(
    chargeSlots[1] >= 2,
    `charged release should not take front slot 0, got ${chargeSlots}`,
  );
});

test('reliclightPatroller with all 6 legs broken only returns laser intents and never stampede or leg sweeps', async () => {
  const { newEncounter, enemyIntents } = await import('../src/engine.js');
  const { encounterSpec } = await import('../src/data.js');
  for (const enraged of [false, true]) {
    for (let round = 1; round <= 4; round++) {
      const state = newEncounter(
        { ...encounterSpec(4, 'reliclightPatroller'), level: 10 },
        null,
        4,
      );
      state.seed = 100 + round;
      state.round = round;
      state.phase = 'plan';
      const unit = state.units.reliclightPatroller;
      unit.patrollerLegsBroken = [0, 1, 2, 3, 4, 5];
      unit.patrollerLegWear = 0;
      if (enraged) {
        unit.hp = Math.floor(unit.maxHp * 0.4);
        unit.enraged = true;
        unit.bossStage = 2;
      }
      const moves = enemyIntents(state, 'reliclightPatroller');
      assert.ok(moves.length >= 2);
      for (const m of moves) {
        assert.ok(
          !['奔袭践踏', '狂踏奔袭', '六足横扫'].includes(m.name),
          `crippled patroller must not use ${m.name}`,
        );
        assert.notEqual(m.clip, 'Patroller_Stampede');
        assert.notEqual(m.clip, 'Talon_Rend');
        assert.ok(/激光|日冕/.test(m.name), `expected laser intent, got ${m.name}`);
      }
    }
  }
});

test('graystone-quarry enemy pool, node bosses, and erosion skirmish ecology are wired', async () => {
  const { buildSkirmishEncounterPlan } = await import('../src/skirmishes.js');
  const quarry = REGIONS['graystone-quarry'];
  assert.ok(quarry, 'Missing graystone-quarry region');
  assert.ok(!quarry.enemies.includes('pebble'), 'graystone-quarry must not include pebble');
  const elites = quarry.enemies.filter((id) => DEFINITIONS[id]?.elite && !DEFINITIONS[id]?.boss);
  assert.ok(elites.length >= 3, `expected >= 3 quarry elites, got ${elites.length}`);

  for (const node of quarry.nodes || []) {
    const bossDef = DEFINITIONS[node.boss];
    assert.ok(bossDef, `Missing definition for node boss ${node.boss}`);
    assert.ok(
      bossDef.elite || bossDef.boss,
      `Node ${node.id} boss ${node.boss} must be elite or boss`,
    );
  }

  assert.ok(SKIRMISH_ECOLOGIES.erosion, 'Missing erosion ecology in SKIRMISH_ECOLOGIES');
  const plan = buildSkirmishEncounterPlan({
    nodeId: 'graystone-quarry',
    ecology: 'erosion',
    tier: 'boss',
    waveCount: 3,
    level: 5,
    seed: 731,
  });
  assert.equal(plan.ecology, 'erosion');
  const spawnedIds = plan.encounters.flatMap((wave) => wave.enemies);
  assert.ok(spawnedIds.length > 0, 'Expected skirmish plan enemies for graystone-quarry');
  for (const id of spawnedIds) {
    assert.ok(
      /^erosion/u.test(id) || id === 'darkscaleWarlord',
      `Expected erosion enemy in graystone-quarry skirmish, got ${id}`,
    );
  }
});
