import test from 'node:test';
import assert from 'node:assert/strict';
import { overlandOrigin, overlandPlan, overlandRunPlan } from '../src/overland-travel.js';
import { combatRank, combatScale, scaleMoveEffects } from '../src/combat-scale.js';
import { grownCombat, restoreGrowth } from '../src/growth.js';
import { EDITH } from '../src/content/edith.js';
import { enemyGrowth } from '../src/enemy-growth.js';
import { SILVER_CROWN_PLACES } from '../src/content/silver-crown-scenes.js';
import { explorationScene } from '../src/exploration/scenes.js';
import { chooseDiscoveryPoint, placeDiscovery, routePoints } from '../src/atlas-discoveries.js';
import {
  normalizeQuestCharacter,
  normalizeSocialQuest,
  questRecruitmentReady,
} from '../src/tavern-quests.js';
import { chatResponse } from '../src/ai/pipeline/chat-response.js';
import { createMapExpansion } from '../src/app/map-expansion.js';
import { CITIES, cityForScene, cityPlaceId } from '../src/city-directory.js';
import { destinationMap, destinationRegionTerrain } from '../src/destination-map.js';
import { explorationPreview } from '../src/exploration.js';
import { newLibrary } from '../src/ai/library.js';

test('map expansion applies once without starting a legacy summary request', async () => {
  const world = { id: 'world-example', name: '地点', map: 'ruins', enemyDefinitions: {} };
  const node = { id: 'cleared', map: 'ruins', world };
  const library = {
    worlds: [world],
    exploration: { [world.id]: { cleared: [node], frontier: [{ world }], completed: 2 } },
    history: [],
  };
  const calls = [];
  const controller = createMapExpansion({
    session: { ai: { library, generationOptions: {} }, runtime: {} },
    generation: { save: () => true },
    apiClient: {
      async request(path, input) {
        calls.push(path);
        assert.equal(input.existing.id, world.id);
        return { world: { ...input.existing, background: '新区域的线索' } };
      },
    },
  });
  void controller.extend(node);
  await controller.extend(node);
  assert.deepEqual(calls, ['generate/map']);
  assert.equal(library.exploration[world.id].frontier[0].world.expandedAt, 2);
});

test('chat accepts one optional lead and high-level recruits keep a later party requirement', async () => {
  const lead = {
    title: '钟声',
    description: '追查没有响过的钟。',
    hook: '失踪的钟匠',
    type: 'social',
    level: 5,
  };
  const body = '<wanxiang_output>【旁白】钟楼传来异响。</wanxiang_output>';
  const tail = '<wanxiang_quest>' + JSON.stringify(lead) + '</wanxiang_quest>';
  const read = (value, questOffer = true) =>
    chatResponse('quick-chat', value, [], { questOffer }, async (_scripts, items) => items);
  assert.deepEqual((await read(body + tail)).quest, lead);
  assert.equal((await read(body + tail + tail)).quest, undefined);
  assert.equal((await read(body + tail, false)).quest, undefined);
  const plan = normalizeQuestCharacter(
    {
      scene: 'court',
      story: '人物在庭院讲述发生的事。'.repeat(44),
      level: 80,
      requirements: { tavern: 2, affection: 1, partyLevel: 1, difficulty: 'medium' },
    },
    { court: '庭院' },
  );
  assert.equal(plan.requirements.partyLevel, 70);
  const library = {
    daily: { rank: 2 },
    party: ['a'],
    characters: [{ id: 'a', growth: { level: 70 } }],
  };
  assert(!questRecruitmentReady(library, { plan, affection: 100 }));
  assert(questRecruitmentReady(library, { plan, affection: 100, negotiated: true }));
  assert.throws(() => normalizeSocialQuest({ acts: [] }, {}), /五幕/);
});

test('discoveries sample every fixed route point including destinations, then exhaust in either direction', () => {
  const plan = overlandPlan('outskirts', 'road-capital');
  const reverse = overlandPlan('road-capital', 'outskirts');
  const route = routePoints(plan);
  assert.equal(route.length, 4);
  const discoveries = [];
  for (let index = 0; index < 4; index++) {
    const point = chooseDiscoveryPoint(index % 2 ? reverse : plan, discoveries, () => 0.999);
    if (index === 0) assert.equal(point.id, 'road-capital');
    const location = placeDiscovery(
      { id: 'world-stop-' + index, name: '支路 ' + index },
      { linkId: point.id, direction: '北' },
      point,
      route,
      discoveries,
      () => 0.5,
    );
    discoveries.push(location);
    const trip = overlandPlan('outskirts', location.id, location);
    assert.equal(trip.stages.at(-1).from.id, point.id);
    assert.equal(trip.stages.at(-1).to.id, location.id);
  }
  assert.equal(chooseDiscoveryPoint(reverse, discoveries), null);
});
import {
  ETERNAL_CITY_GATE,
  ETERNAL_CITY_PLACES,
  ETERNAL_CITY_STOPS,
} from '../src/content/eternal-city-scenes.js';
import { ATLAS_PLACES, ATLAS_ROUTES } from '../src/content/atlas-geography.js';

test('the capital route has condensed two-act stages, full legs with bends, and working travel in either direction', () => {
  const expected = ['outskirts', ...Object.keys(ETERNAL_CITY_STOPS), ETERNAL_CITY_GATE];
  assert.equal(expected.length, 5);
  const outward = overlandPlan(expected[0], expected.at(-1));
  const home = overlandPlan(expected.at(-1), expected[0]);
  assert.equal(outward.turns, 13);
  assert.equal(home.turns, outward.turns);
  assert.deepEqual(
    outward.legs.map(({ to }) => to.id),
    expected.slice(1),
  );
  assert.deepEqual(
    home.legs.map(({ to }) => to.id),
    expected.slice(0, -1).reverse(),
  );
  assert.deepEqual(
    outward.stages.map(({ to }) => to.id),
    ['eternal-road-mill', ETERNAL_CITY_GATE],
  );
  assert.deepEqual(
    home.stages.map(({ to }) => to.id),
    ['eternal-road-mill', 'outskirts'],
  );
  for (const { from, to } of outward.legs) {
    assert(ATLAS_PLACES[to.id]);
    assert(ATLAS_ROUTES.some(([a, b, bends]) => a === from.id && b === to.id && bends.length > 0));
  }
  const across = overlandPlan('road-capital', ETERNAL_CITY_GATE);
  assert.equal(across.turns, 23);
  assert.equal(across.stages.length, 2);
  assert.equal(across.stages[0].to.id, 'outskirts');
  assert.equal(across.legs[2].to.id, 'outskirts');
});

test('all ten capital panoramas are reachable from the gate and have reciprocal exits', () => {
  assert.equal(Object.keys(ETERNAL_CITY_PLACES).length, 10);
  const pending = new Set([ETERNAL_CITY_GATE]);
  const visited = new Set();
  for (const id of pending) {
    visited.add(id);
    assert.equal(overlandOrigin(id), ETERNAL_CITY_GATE);
    const scene = explorationScene(id);
    assert(Math.abs(scene.illustration.aspect - 16 / 9) < 0.01);
    for (const { destination } of scene.points) {
      assert(explorationScene(destination).points.some((point) => point.destination === id));
      if (!visited.has(destination)) pending.add(destination);
    }
  }
  assert.equal(visited.size, 10);
});

test('Silver Crown links every city scene to its gate and shares the tavern through one courtyard', () => {
  const places = Object.entries(SILVER_CROWN_PLACES);
  assert.equal(places.filter(([, place]) => place.wide).length, 5);
  assert.equal(places.filter(([, place]) => !place.wide).length, 6);
  assert.equal(places.filter(([, place]) => place.night).length, 8);
  for (const [id, place] of places) {
    assert.equal(overlandOrigin(id), 'road-capital');
    assert(Object.keys(explorationScene(id).illustration.spots).length > 0);
    for (const destination of Object.keys(place.exits)) {
      if (destination === 'tavern') assert.equal(id, 'crown-tavern-door');
      else assert(explorationScene(destination).points.some((point) => point.destination === id));
    }
  }
  assert(
    !explorationScene('outskirts').points.some((point) => point.destination?.startsWith('road-')),
  );
  assert.equal(overlandOrigin('road-pines'), 'outskirts');
  assert.equal(overlandOrigin('road-orchard'), 'road-bridge');
  assert.equal(overlandOrigin('road-causeway'), 'road-reeds');
});

test('bridge and city request exactly the traversed legs, including reverse paths', () => {
  const bridge = overlandPlan('outskirts', 'road-bridge');
  assert.deepEqual(
    bridge.stages.map((leg) => [leg.turns, leg.type]),
    [[3, 'battle']],
  );
  const reeds = overlandPlan('outskirts', 'road-reeds');
  assert.equal(reeds.turns, 6);
  assert.deepEqual(
    reeds.stages.map((leg) => leg.type),
    ['battle', 'event'],
  );
  const city = overlandPlan('outskirts', 'road-capital');
  assert.equal(city.turns, 10);
  assert.deepEqual(
    city.legs.map((leg) => leg.to.id),
    ['road-bridge', 'road-reeds', 'road-capital'],
  );
  assert.deepEqual(
    city.stages.map((leg) => [leg.to.id, leg.turns]),
    [
      ['road-bridge', 3],
      ['road-capital', 7],
    ],
  );
  assert.deepEqual(
    overlandPlan('road-capital', 'outskirts').stages.map((leg) => [leg.to.id, leg.turns]),
    [
      ['road-bridge', 7],
      ['outskirts', 3],
    ],
  );
});

test('same-rank growth uses shared scales, SP grows slower, and multi-hit gets one bonus', () => {
  const build = (level) =>
    grownCombat({ id: 'edith', combat: EDITH, growth: restoreGrowth({ level }, 'edith') });
  assert.equal(combatRank(20), '普通');
  assert.equal(combatRank(21), '精锐');
  assert.equal(build(99).mp, 80);
  assert.equal(build(21).hp, Math.round(EDITH.hp * combatScale(21)));
  const boss = enemyGrowth({ level: 21, seed: 123 }, 0, 'ares', true);
  assert.equal(boss.hpScale, combatScale(21));
  assert.equal(boss.damageScale, combatScale(21));
  const multi = [3, 3, 4].map((value) => ({ type: 'damage', value }));
  assert.equal(
    scaleMoveEffects(multi, 3.1, 5).reduce((sum, hit) => sum + hit.value, 0),
    36,
  );
});

test('mill sits one turn directly southwest of Starbell outskirts while ruins lies further east', () => {
  const millPlan = overlandPlan('outskirts', 'mill');
  assert.equal(millPlan.turns, 1);
  assert.equal(millPlan.legs.length, 1);
  assert.equal(millPlan.legs[0].id, 'mill-approach');
  assert.equal(millPlan.legs[0].from.id, 'outskirts');
  assert.equal(millPlan.legs[0].to.id, 'mill');

  const ruinsPlan = overlandPlan('outskirts', 'ruins');
  assert(ruinsPlan.turns >= 3);
  assert.equal(ruinsPlan.legs.at(-1).id, 'ruins-approach');
  assert.equal(ruinsPlan.legs.at(-1).to.id, 'ruins');
});

test('city directories and dungeon maps resolve for local overland travel', () => {
  assert.equal(cityForScene('street'), 'starbell');
  assert.equal(cityForScene('starlamp-street'), 'starbell');
  assert.equal(cityForScene('road-capital'), 'silver-crown');
  assert.equal(cityPlaceId('road-capital'), 'crown-gateward');
  assert.equal(cityForScene('eternal-city'), 'eternal');
  assert.equal(cityForScene('road-bridge'), null);
  assert.equal(cityForScene('eternal-road-mill'), null);
  for (const [id, city] of Object.entries(CITIES)) {
    assert.equal(cityForScene(city.entry), id);
  }

  const lib = newLibrary();
  const entries = explorationPreview(lib.exploration.ruins, 'ruins');
  const { positions, width, height } = destinationMap(entries);
  const terrainSvg = destinationRegionTerrain('ruins', width, height, positions);
  assert.match(terrainSvg, /destination-terrain-layer/);
  assert.match(terrainSvg, /fansheng-atlas\.svg#paper-quarter/);
  assert.doesNotMatch(terrainSvg, /terrain-frame-outer/);
});
