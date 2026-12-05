import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BIOMES, MAP_IDS } from '../src/content/biomes.js';
import { REGIONS } from '../src/content/regions.js';
import { DEFINITIONS, encounterSpec } from '../src/data.js';
import { worldReference, EMPIRE_TRANSITION_DUNGEONS, UNLOCKABLE_DUNGEONS } from '../src/worlds.js';
import { newExploration, explorationSpec, quickTestOverlordFrontier } from '../src/exploration.js';
import { shouldStandOnCard } from '../src/overlord-registry.js';
import { OVERLORD_DIALOGUES, overlordDialoguePack } from '../src/overlord-mechanics.js';
import { OVERLORD_TUTORIALS } from '../src/content/overlord-tutorials.js';
import { OVERLORD_MUSIC, MUSIC } from '../src/audio/config.js';
import { combatCues } from '../src/audio/cues.js';
import { buildEnemyArchiveEntries } from '../src/archive-enemies.js';
import { resolveEnemyBreakProfile } from '../src/octopath.js';
import { resolveTheaterTheme } from '../src/app/theater-themes.js';
import { planPeriphery } from '../src/content/periphery.js';
import { advance, enemyIntents, newEncounter, preview } from '../src/engine.js';

async function readGlb(filename) {
  const bytes = await readFile(new URL(`../assets/${filename}`, import.meta.url));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${filename} should be valid GLB`);
  assert.equal(bytes.readUInt32LE(8), bytes.length, `${filename} length header matches`);
  const jsonLen = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
}

test('Reliclight Clocktower routes share one battlefield and one miniature', async () => {
  const asset = 'reliclight-clocktower';
  for (const id of ['clocktower-gallery']) {
    assert(MAP_IDS.includes(id));
    assert(REGIONS[id]);
    assert.equal(BIOMES[id].asset, asset);
    assert.equal(BIOMES[id].previewAsset, asset);
    assert(planPeriphery(id).boxes.length > 0, `periphery fallback exists for ${id}`);
    assert(resolveTheaterTheme({ map: id, mode: 'intro' }).artwork.length > 0);
    for (const prefix of ['', 'preview-']) {
      const oldModel = new URL(`../assets/${prefix}${id}.glb`, import.meta.url);
      await assert.rejects(readFile(oldModel), { code: 'ENOENT' });
    }
  }
  assert.equal(BIOMES['clocktower-belfry'], undefined);
  assert.equal(REGIONS['clocktower-belfry'], undefined);

  const gltf = await readGlb(`${asset}.glb`);
  const original = await readGlb('battle.glb');
  const anchors = ({ nodes }) =>
    Object.fromEntries(
      nodes
        .filter(({ name }) => /^Placeholder_(Friendly|Enemy)_0[1-3]$/.test(name))
        .map(({ name, translation, rotation, scale }) => [name, { translation, rotation, scale }]),
    );
  assert.equal(Object.keys(anchors(gltf)).length, 6);
  assert.deepEqual(anchors(gltf), anchors(original));
  assert.equal(gltf.extras.components.Six_Grounded_Foundations, 12);
  assert(gltf.extras.voxelBoxes >= 1500);
  const names = gltf.nodes.map(({ name }) => name);
  for (const name of [
    'West_Pendulum_Gallery',
    'East_Great_Bell',
    'East_Hanging_Chains',
    'East_Carillon_Pipes',
    ...gltf.extras.motionNodes,
  ]) {
    assert(names.includes(name), `Battlefield is missing ${name}`);
  }

  const miniature = await readGlb(`preview-${asset}.glb`);
  assert(miniature.extras.voxelBoxes >= 600);
  assert.equal(Object.keys(anchors(miniature)).length, 0);
  assert(miniature.extras.suspendedGreatBell);
  const miniatureNames = miniature.nodes.map(({ name }) => name);
  for (const name of ['Preview_Pendulum', 'Preview_Suspended_Bell', 'Preview_Hanging_Chain'])
    assert(miniatureNames.includes(name), `Miniature is missing ${name}`);

  const radiantId = 'clocktower-radiant';
  assert(MAP_IDS.includes(radiantId));
  assert(REGIONS[radiantId]);
  assert.equal(BIOMES[radiantId].asset, radiantId);
  assert.equal(BIOMES[radiantId].previewAsset, radiantId);
  assert(planPeriphery(radiantId).boxes.length > 0);
  assert(resolveTheaterTheme({ map: radiantId, mode: 'intro' }).artwork.length > 0);
  assert(worldReference().styles.some((style) => style.id === radiantId));

  const radiantGltf = await readGlb(`${radiantId}.glb`);
  assert.deepEqual(anchors(radiantGltf), anchors(original));
  assert.equal(radiantGltf.extras.components.Six_Grounded_Foundations, 12);
  assert(radiantGltf.extras.voxelBoxes >= 1500);
  const radiantNames = radiantGltf.nodes.map(({ name }) => name);
  for (const name of [
    'Motion_Clocktower_Gear_A',
    'Motion_Clocktower_Gear_B',
    'Motion_Clocktower_Pendulum',
    'Motion_Clocktower_Bench_Gear',
    'Motion_Belfry_Astrolabe',
    'Motion_Belfry_Great_Bell',
    'Motion_Belfry_Carillon_Halo',
    'Motion_Belfry_Weight_L',
    'Motion_Belfry_Weight_R',
  ]) {
    assert(radiantNames.includes(name), `Radiant battlefield is missing ${name}`);
  }

  const radiantMini = await readGlb(`preview-${radiantId}.glb`);
  assert(radiantMini.extras.voxelBoxes >= 600);
  assert.equal(Object.keys(anchors(radiantMini)).length, 0);
  assert(radiantMini.extras.suspendedGreatBell);
  const radiantMiniNames = radiantMini.nodes.map(({ name }) => name);
  for (const name of [
    'Motion_Clocktower_Pendulum',
    'Motion_Clocktower_Gear_A',
    'Motion_Belfry_Great_Bell',
    'Motion_Belfry_Carillon_Halo',
  ]) {
    assert(radiantMiniNames.includes(name), `Radiant miniature is missing ${name}`);
  }
});

test('Reliclight Clock overlord binds the standard 7-clip contract to its belfry intents', async () => {
  const gltf = await readGlb('reliclight-clock.glb');
  const clipNames = (gltf.animations || []).map((clip) => clip.name);
  assert(!gltf.nodes.some(({ name }) => name.startsWith('Chime_Orb_')));
  const resonance = gltf.materials.filter(({ name }) => name.startsWith('Relic_Resonance_'));
  assert.equal(resonance.length, 2);
  assert(resonance.every(({ alphaMode }) => alphaMode === 'BLEND'));
  assert.deepEqual([...clipNames].sort(), [
    'Break_Stagger',
    'Charge_Up',
    'Idle',
    'Normal_Attack',
    'Special_Action',
    'Special_Attack',
    'Talon_Rend',
  ]);

  const def = DEFINITIONS.reliclightClock;
  assert(def, 'reliclightClock registered in DEFINITIONS');
  assert.equal(def.overlord, true);
  assert.equal(shouldStandOnCard(def), true);
  assert.equal(def.model, 'reliclight-clock.glb');
  assert.equal(def.overlordAnchored, true);
  assert(def.overlordScaleHeight > 5.5, 'colossal bell remains larger than other overlords');

  const portrait = await readFile(
    new URL(`../assets/portraits/${def.portrait}.svg`, import.meta.url),
    'utf8',
  );
  assert.match(portrait, /<svg\b/);

  assert(OVERLORD_DIALOGUES.reliclightClock);
  assert.equal(overlordDialoguePack('reliclightClock'), OVERLORD_DIALOGUES.reliclightClock);
  assert(OVERLORD_TUTORIALS.reliclightClock);
  assert(MUSIC[OVERLORD_MUSIC.reliclightClock]);

  const breakProfile = resolveEnemyBreakProfile(def, 1);
  assert.equal(breakProfile.hasBreak, true);
  assert.equal(breakProfile.mode, 'special');
  assert.equal(breakProfile.maxToughness, 3);

  const archive = buildEnemyArchiveEntries(DEFINITIONS, []);
  assert.equal(
    archive.overlord.find((entry) => entry.id === 'reliclightClock')?.entry.archiveAnimationLabels
      ?.Talon_Rend,
    '十二时辰大钟鸣',
  );

  const bossEncounter = encounterSpec(4, 'reliclightClock');
  assert.equal(bossEncounter.map, 'clocktower-gallery');
  assert.deepEqual(bossEncounter.enemyIds, ['reliclightClock']);

  assert(EMPIRE_TRANSITION_DUNGEONS.includes('clocktower-gallery'));
  assert(EMPIRE_TRANSITION_DUNGEONS.includes('clocktower-radiant'));
  assert(UNLOCKABLE_DUNGEONS.includes('clocktower-gallery'));
  assert(UNLOCKABLE_DUNGEONS.includes('clocktower-radiant'));
  assert(UNLOCKABLE_DUNGEONS.includes('firmament-cascade'));

  const ref = worldReference();
  assert(ref.styles.some((style) => style.id === 'clocktower-gallery'));
  assert(ref.styles.some((style) => style.id === 'clocktower-radiant'));
  assert(ref.styles.some((style) => style.id === 'firmament-cascade'));
  assert(!ref.styles.some((style) => style.id === 'clocktower-belfry'));

  const routes = newExploration(9001);
  const quickFrontier = quickTestOverlordFrontier(
    routes['clocktower-gallery'],
    'clocktower-gallery',
    {
      developerMode: true,
      quickTestOverlords: true,
    },
  );
  assert.equal(quickFrontier[0].boss, 'reliclightClock');
  const belfrySpec = explorationSpec(quickFrontier[0], 4);
  assert.equal(belfrySpec.map, 'clocktower-gallery');
  assert.deepEqual(belfrySpec.enemyIds, ['reliclightClock']);

  const expected = new Map([
    ['巨钟摆击', { clip: 'Normal_Attack', slots: [0, 1] }],
    ['星盘鸣响', { clip: 'Special_Attack', slots: [0, 1, 2] }],
    ['时序校准', { clip: 'Special_Action', slots: [1] }],
    ['十二时辰大钟鸣', { clip: 'Talon_Rend', slots: [0, 1, 2] }],
    ['日冕星摆连坠', { clip: 'Normal_Attack', slots: [1] }],
    ['逆转钟律', { clip: 'Special_Action', slots: [0, 2] }],
  ]);
  const seen = new Set();
  for (const hpFraction of [1, 0.55]) {
    for (let round = 1; round <= 3; round++) {
      const state = advance(preview(newEncounter(belfrySpec, null, 4), []));
      const unit = state.units[def.id];
      unit.hp = Math.round(unit.maxHp * hpFraction);
      unit.bossStage = hpFraction < 1 ? 2 : 1;
      state.round = round;
      // Recompute the authored round's tactical decision from this fixture's health and front.
      state.enemyDecisions = {};
      const moves = enemyIntents(state, def.id);
      const events = preview(state, []).events.filter(
        ({ actor, type }) => actor === def.id && type === 'enemy',
      );
      for (const move of moves) {
        const spec = expected.get(move.name);
        assert(spec, `Unexpected Reliclight Clock move ${move.name}`);
        assert.equal(move.clip, spec.clip);
        assert.deepEqual(move.slots, spec.slots);
        assert(move.text);
        const animation = gltf.animations.find(({ name }) => name === move.clip);
        const bell = gltf.nodes.findIndex(({ name }) => name === 'Bell_Body_Pivot');
        assert(
          animation.channels.some(
            ({ target }) => target.node === bell && target.path === 'rotation',
          ),
        );
        assert(
          def.overlordImpactFractions[move.clip] > 0 && def.overlordImpactFractions[move.clip] < 1,
        );
        assert.deepEqual(
          events.find(({ label }) => label === move.name)?.targets,
          spec.slots.map((slot) => state.formation[slot]),
        );
        seen.add(move.name);
      }
    }
  }
  assert.deepEqual(seen, new Set(expected.keys()));
});

test('Reliclight Clock first attack triggers radiant sanctum transform and bell toll cue once', () => {
  const belfry = encounterSpec(4, 'reliclightClock');
  assert.equal(belfry.map, 'clocktower-gallery');
  const start = advance(preview(newEncounter(belfry, null, 4), []));
  assert.equal(Boolean(start.reliclightSanctumAwakened), false);

  const firstRound = preview(start, []);
  const clockAttacks = firstRound.events.filter(
    ({ actor, type }) => actor === 'reliclightClock' && type === 'enemy',
  );
  assert(clockAttacks.length >= 2, 'Reliclight Clock executes multiple actions on round 1');
  assert.equal(clockAttacks[0].sanctumTransform, 'clocktower-radiant');
  assert.equal(clockAttacks[0].after.reliclightSanctumAwakened, true);
  assert.equal(clockAttacks[1].sanctumTransform, undefined);

  const cues = combatCues(clockAttacks[0], start, 1, 1850);
  const bellCue = cues.find((cue) => cue.name === 'reliclight-bell-toll');
  assert(bellCue, 'First attack schedules reliclight-bell-toll cue');
  assert(bellCue.delay > 0.3 && bellCue.delay < 1.5);

  const secondCues = combatCues(clockAttacks[1], clockAttacks[0].after, 1, 1850);
  assert(!secondCues.some((cue) => cue.name === 'reliclight-bell-toll'));

  const nextState = advance(firstRound);
  assert.equal(nextState.reliclightSanctumAwakened, true);
  const roundTwoAttacks = preview(nextState, []).events.filter(
    ({ actor, type }) => actor === 'reliclightClock' && type === 'enemy',
  );
  assert(roundTwoAttacks.every((event) => !event.sanctumTransform));
});
