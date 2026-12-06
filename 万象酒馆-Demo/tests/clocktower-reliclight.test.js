import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BIOMES, MAP_IDS } from '../src/content/biomes.js';
import { REGIONS } from '../src/content/regions.js';
import { FINAL_ENCOUNTER } from '../src/content/journey-rules.js';
import { DEFINITIONS, encounterSpec } from '../src/data.js';
import { worldReference, EMPIRE_TRANSITION_DUNGEONS, UNLOCKABLE_DUNGEONS } from '../src/worlds.js';
import {
  addWorldRoute,
  newExploration,
  explorationSpec,
  quickTestOverlordFrontier,
  unlockDungeonMap,
} from '../src/exploration.js';
import { mapResponse } from '../src/ai/pipeline/map-request.js';
import { quickTestOverlordMaps } from '../src/developer-quick-test.js';
import { rpBackground } from '../src/content/rp-backgrounds.js';
import { shouldStandOnCard } from '../src/overlord-registry.js';
import { OVERLORD_DIALOGUES, overlordDialoguePack } from '../src/overlord-mechanics.js';
import {
  OVERLORD_TUTORIALS,
  detectOverlordTutorialTrigger,
} from '../src/content/overlord-tutorials.js';
import { OVERLORD_MUSIC, MUSIC } from '../src/audio/config.js';
import { combatCues } from '../src/audio/cues.js';
import { buildEnemyArchiveEntries } from '../src/archive-enemies.js';
import { resolveEnemyBreakProfile } from '../src/octopath.js';
import { resolveTheaterTheme } from '../src/app/theater-themes.js';
import { planPeriphery } from '../src/content/periphery.js';
import { advance, enemyIntents, enemyTimeline, newEncounter, preview } from '../src/engine.js';
import { IMPERIAL_BRANCH_LEGS, IMPERIAL_DUNGEONS } from '../src/content/imperial-network.js';
import { cityDungeons } from '../src/city-directory.js';
import { deriveClearedDungeons, isCrossroadVisible } from '../src/exploration/atlas-travel.js';
import { canAccessOverlandDestination } from '../src/app/destinations.js';

test('clocktower-gallery requires wilderness clear while firmament-cascade remains independent', () => {
  const clocktower = IMPERIAL_DUNGEONS.find((entry) => entry.id === 'clocktower-gallery');
  const cascade = IMPERIAL_DUNGEONS.find((entry) => entry.id === 'firmament-cascade');
  assert.equal(clocktower?.requiresCleared, 'wilderness');
  assert.equal(cascade?.requiresCleared, undefined);
  const wilderness = IMPERIAL_DUNGEONS.find(({ id }) => id === 'wilderness');
  assert(clocktower.point[0] > wilderness.point[0] && clocktower.point[1] < wilderness.point[1]);
  assert.equal(IMPERIAL_BRANCH_LEGS.find(({ to }) => to === clocktower.id).from, wilderness.id);
  assert(
    !cityDungeons('starbell', [], { includeLocked: true }).some(({ id }) => id === wilderness.id),
  );

  const freshExploration = newExploration(9001);
  freshExploration.wilderness.completed = 1;
  freshExploration.wilderness.cleared = [{ nodeId: 'wilderness-ruts' }];
  const lockedLibrary = { unlockedDungeons: ['clocktower-gallery'], exploration: freshExploration };

  assert.equal(
    isCrossroadVisible(clocktower, {
      clearedDungeons: [],
      exploration: freshExploration,
      includeLockedDungeons: false,
    }),
    false,
  );
  assert.equal(
    isCrossroadVisible(cascade, {
      clearedDungeons: [],
      exploration: freshExploration,
      includeLockedDungeons: false,
    }),
    true,
  );
  assert.equal(
    canAccessOverlandDestination(lockedLibrary, 'clocktower-gallery', { quickTest: false }),
    false,
  );
  assert.equal(
    canAccessOverlandDestination(lockedLibrary, 'firmament-cascade', { quickTest: false }),
    true,
  );

  const clearedExploration = newExploration(9001);
  clearedExploration.wilderness.cleared = [{ nodeId: 'wilderness-outpost' }];
  const clearedSet = deriveClearedDungeons([], clearedExploration);
  const clearedLibrary = {
    unlockedDungeons: ['clocktower-gallery'],
    exploration: clearedExploration,
  };

  assert.equal(
    isCrossroadVisible(clocktower, {
      clearedDungeons: clearedSet,
      exploration: clearedExploration,
      includeLockedDungeons: false,
    }),
    true,
  );
  assert.equal(
    canAccessOverlandDestination(clearedLibrary, 'clocktower-gallery', { quickTest: false }),
    true,
  );

  assert.equal(
    isCrossroadVisible(clocktower, {
      clearedDungeons: [],
      exploration: freshExploration,
      includeLockedDungeons: true,
    }),
    false,
  );
  assert.equal(
    canAccessOverlandDestination(lockedLibrary, 'clocktower-gallery', { quickTest: true }),
    false,
  );
});

async function readGlb(filename) {
  const bytes = await readFile(new URL(`../assets/${filename}`, import.meta.url));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${filename} should be valid GLB`);
  assert.equal(bytes.readUInt32LE(8), bytes.length, `${filename} length header matches`);
  const jsonLen = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
}

test('Clocktower gallery and Firmament Cascade are open overland dungeons while radiant remains Map API only', () => {
  const styles = worldReference().styles.map(({ id }) => id);
  const quickMaps = quickTestOverlordMaps();
  const library = { unlockedDungeons: [], exploration: newExploration(9001) };
  for (const map of ['clocktower-gallery', 'firmament-cascade']) {
    assert(styles.includes(map));
    assert(UNLOCKABLE_DUNGEONS.includes(map));
    assert(EMPIRE_TRANSITION_DUNGEONS.includes(map));
    assert(quickMaps.includes(map));
    assert.equal(unlockDungeonMap(library, map), true);
  }
  assert(styles.includes('clocktower-radiant'));
  assert(!UNLOCKABLE_DUNGEONS.includes('clocktower-radiant'));
  assert(!quickMaps.includes('clocktower-radiant'));
  assert.equal(unlockDungeonMap(library, 'clocktower-radiant'), false);
  const radiant = REGIONS['clocktower-radiant'];
  const world = mapResponse(
    JSON.stringify({
      id: 'world-clocktower-radiant',
      name: radiant.name,
      map: 'clocktower-radiant',
      background: [radiant.description, radiant.atmosphere, ...radiant.sites].join('\n'),
      landmarks: radiant.sites,
      enemies: [],
      enemyIds: [radiant.boss, ...radiant.enemies],
    }),
    {},
  );
  addWorldRoute(library.exploration, world, 9001);
  const [route] = library.exploration[world.id].frontier;
  const encounter = explorationSpec(route, FINAL_ENCOUNTER);
  assert.equal(route.world.id, world.id);
  assert.equal(encounter.map, 'clocktower-radiant');
  assert.deepEqual(encounter.enemyIds, ['reliclightClock']);
  assert(!styles.includes('clocktower-belfry'));
  assert.equal(REGIONS['firmament-cascade'].level, 11);
  assert.equal(REGIONS['firmament-cascade'].nodes.length, 6);
  assert.equal(REGIONS['firmament-cascade'].nodes.at(-1).levelOffset, 5);
  assert.equal(REGIONS['clocktower-gallery'].level, 17);
  assert.equal(REGIONS['clocktower-gallery'].nodes.at(-1).levelOffset, 5);
});

test('the three new scenes load their own event and quest artwork in RP and Theater', async () => {
  for (const map of ['clocktower-gallery', 'clocktower-radiant', 'firmament-cascade']) {
    for (const [index, suffix, modes] of [
      [1, 'event', ['intro', 'event-opening']],
      [3, 'quest', ['epilogue', 'quest-opening']],
    ]) {
      const artwork = `./assets/events/${map}-${suffix}.webp`;
      assert.equal(rpBackground(map, index), artwork);
      for (const mode of modes) assert.equal(resolveTheaterTheme({ map, mode }).artwork, artwork);
      const bytes = await readFile(new URL(`../${artwork.slice(2)}`, import.meta.url));
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    }
  }
});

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
    '十二时鸣',
  );

  const bossEncounter = encounterSpec(4, 'reliclightClock');
  assert.equal(bossEncounter.map, 'clocktower-gallery');
  assert.deepEqual(bossEncounter.enemyIds, ['reliclightClock']);

  assert(EMPIRE_TRANSITION_DUNGEONS.includes('clocktower-gallery'));
  assert(EMPIRE_TRANSITION_DUNGEONS.includes('clocktower-radiant'));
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
    ['十二时鸣', { clip: 'Talon_Rend', slots: [0, 1, 2] }],
    ['星摆连坠', { clip: 'Normal_Attack', slots: [1] }],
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

test('Reliclight Clock twelve-hand dial ticks on hero and boss actions, slow suppresses ticks, and bell tolls fire', () => {
  const spec = encounterSpec(4, 'reliclightClock');
  const initial = newEncounter(spec, null, 4);
  assert.equal(initial.units.reliclightClock.clockHand, 0);
  assert.equal(initial.units.reliclightClock.clockMode, 'normal');
  assert.equal(initial.units.reliclightClock.clockTollCount, 0);

  const planState = advance(preview(initial, []));
  const s0 = enemyTimeline(planState).findIndex((slot) => slot === null);
  const heroActionRes = preview(planState, [
    {
      id: 'hero_act_1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightClock',
      start: s0,
      ap: 1,
    },
  ]);
  const heroEv = heroActionRes.events.find((ev) => ev.actor === 'aegis' && ev.type === 'hero');
  assert.ok(heroEv?.clockTick, 'hero action should emit clockTick on reliclightClock');
  assert.equal(heroEv.clockTick.delta, 1);

  const slowState = structuredClone(planState);
  slowState.units.reliclightClock.clockHand = 3;
  slowState.units.reliclightClock.buffs.slow = 2;
  const slowRes = preview(slowState, []);
  const slowClockEvs = slowRes.events.filter(
    (ev) => ev.actor === 'reliclightClock' && ev.type === 'enemy',
  );
  assert.ok(slowClockEvs.length >= 1);
  assert.equal(slowClockEvs[0].clockTick.delta, 0);
  assert.equal(slowClockEvs[0].clockHand, 3);

  const twelveState = structuredClone(planState);
  twelveState.units.reliclightClock.clockHand = 11;
  twelveState.units.reliclightClock.bossStage = 2;
  twelveState.units.reliclightClock.clockMode = 'accelerated';
  const twelveRes = preview(twelveState, []);
  const tollTwelveEv = twelveRes.events.find((ev) => ev.clockBellToll?.kind === 'twelve');
  assert.ok(tollTwelveEv, 'reaching 12 hands should trigger kind="twelve" clockBellToll');
  assert.equal(tollTwelveEv.clockBellToll.tollCount, 1);
  assert.equal(tollTwelveEv.clockHand, 0);

  const phaseThreeState = structuredClone(planState);
  phaseThreeState.units.reliclightClock.clockHand = 5;
  phaseThreeState.units.reliclightClock.bossStage = 3;
  phaseThreeState.units.reliclightClock.clockMode = 'accelerated';
  const sPhase3 = enemyTimeline(phaseThreeState).findIndex((slot) => slot === null);
  const sixRes = preview(phaseThreeState, [
    {
      id: 'hero_six_1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightClock',
      start: sPhase3,
      ap: 1,
    },
  ]);
  const tollSixEv = sixRes.events.find((ev) => ev.clockBellToll?.kind === 'six');
  assert.ok(tollSixEv, 'crossing VI in phase 3 should trigger kind="six" clockBellToll');
});

test('Reliclight Clock break triggers clockRewind, halts dial, shatters shield, boosts damage, and xier logs resonance', () => {
  const spec = encounterSpec(4, 'reliclightClock');
  const baseState = advance(preview(newEncounter(spec, null, 4), []));
  const breakState = structuredClone(baseState);
  breakState.units.reliclightClock.clockHand = 7;
  breakState.units.reliclightClock.block = 18;
  breakState.units.reliclightClock.toughness = 1;
  breakState.units.reliclightClock.maxToughness = 3;
  breakState.units.reliclightClock.breakWindow = {
    active: true,
    mode: 'special',
    current: 1,
    max: 3,
    majorWeakness: 'axe',
    minorWeaknesses: ['lightning', 'brawl', 'dark'],
    weaknesses: ['axe', 'lightning', 'brawl', 'dark'],
    triggerActionIndex: 1,
  };
  const sBreak = enemyTimeline(breakState).findIndex((slot) => slot === null);
  const breakRes = preview(breakState, [
    {
      id: 'break_hit_1',
      actor: 'aegis',
      kind: 'skill',
      skill: 'bastion',
      target: 'reliclightClock',
      start: sBreak,
      ap: 1,
    },
  ]);
  const rewindEv = breakRes.events.find((ev) => ev.clockRewind);
  assert.ok(rewindEv, 'breaking reliclightClock should emit clockRewind');
  assert.equal(rewindEv.clockRewind.from, 7);
  assert.equal(rewindEv.clockRewind.to, 3);
  assert.equal(rewindEv.clockRewind.shatteredShield, 5);
  assert.equal(rewindEv.clockMode, 'halted');
  assert.equal(rewindEv.after.units.reliclightClock.block, 0);

  const xierState = structuredClone(baseState);
  xierState.formation = ['aegis', 'xier', ...xierState.formation.slice(2)];
  xierState.units.reliclightClock.hp = Math.floor(xierState.units.reliclightClock.maxHp * 0.5);
  const xierRes = preview(xierState, []);
  const phaseEv = xierRes.events.find((ev) => ev.type === 'bossPhase');
  assert.ok(phaseEv, 'phase transition event should be recorded');
  assert.match(
    phaseEv.logs.join('\n'),
    /同源星轨共鸣|希尔/,
    'xier in formation should log origin resonance line on phase transition',
  );
});

test('three new overlords trigger tutorial immediately on Round 1 plan even with empty events', () => {
  for (const bossId of ['reliclightClock', 'reliclightPatroller', 'firmamentSkyShark']) {
    assert.equal(OVERLORD_TUTORIALS[bossId]?.revision, 2);
    const triggered = detectOverlordTutorialTrigger(
      { events: [] },
      { phase: 'plan', round: 1, enemyIds: [bossId] },
    );
    assert.equal(triggered, bossId);
  }
});

test('three new overlords render icon-only mechanic badges with title tooltips and no visible Chinese label', async () => {
  const { overlordMechanicBadges } = await import('../src/battle-overlord-badges.js');
  const { DEFINITIONS } = await import('../src/data.js');

  const patrollerState = {
    units: {
      reliclightPatroller: {
        id: 'reliclightPatroller',
        hp: 300,
        patrollerLegsBroken: [0, 2],
      },
    },
  };
  const patrollerHtml = overlordMechanicBadges(
    patrollerState,
    'reliclightPatroller',
    DEFINITIONS.reliclightPatroller,
  );
  assert.match(patrollerHtml, /<svg\b[^>]*class="[^"]*overlord-patroller-svg/);
  assert.match(patrollerHtml, /title="[^"]*4\/6/);
  assert.equal(patrollerHtml.replace(/title="[^"]*"/g, '').match(/[\u4e00-\u9fff]/), null);

  const sharkSubState = {
    units: {
      firmamentSkyShark: {
        id: 'firmamentSkyShark',
        hp: 300,
        sharkStance: 'submerged',
      },
    },
  };
  const sharkSubHtml = overlordMechanicBadges(
    sharkSubState,
    'firmamentSkyShark',
    DEFINITIONS.firmamentSkyShark,
  );
  assert.match(sharkSubHtml, /<svg\b[^>]*class="[^"]*overlord-shark-svg/);
  assert.ok(sharkSubHtml.includes('-35%'));
  assert.equal(sharkSubHtml.replace(/title="[^"]*"/g, '').match(/[\u4e00-\u9fff]/), null);

  const sharkBreachState = {
    units: {
      firmamentSkyShark: {
        id: 'firmamentSkyShark',
        hp: 300,
        sharkStance: 'breached',
      },
    },
  };
  const sharkBreachHtml = overlordMechanicBadges(
    sharkBreachState,
    'firmamentSkyShark',
    DEFINITIONS.firmamentSkyShark,
  );
  assert.ok(sharkBreachHtml.includes('+30%'));
  assert.equal(sharkBreachHtml.replace(/title="[^"]*"/g, '').match(/[\u4e00-\u9fff]/), null);

  const clockState = {
    units: {
      reliclightClock: {
        id: 'reliclightClock',
        hp: 300,
        clockHand: 7,
        clockMode: 'accelerated',
        bossStage: 3,
      },
    },
  };
  const clockHtml = overlordMechanicBadges(
    clockState,
    'reliclightClock',
    DEFINITIONS.reliclightClock,
  );
  assert.match(clockHtml, /<svg\b[^>]*class="[^"]*overlord-clock-svg/);
  assert.ok(clockHtml.includes('VII / XII'));
  assert.equal(clockHtml.replace(/title="[^"]*"/g, '').match(/[\u4e00-\u9fff]/), null);
});
