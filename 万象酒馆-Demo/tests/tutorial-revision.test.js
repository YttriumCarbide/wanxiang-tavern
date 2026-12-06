import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, firstCompanion } from '../src/campaign.js';
import { defaultProtagonist } from '../src/content/protagonist.js';
import { compileRoster, restoreLibrary } from '../src/ai/library.js';
import { prepareCorridorRing, prepareBossEmblem } from '../src/emblem-progression.js';
import { newExpedition, beginEncounter, completeEncounter, chooseRest } from '../src/expedition.js';
import { preview, advance, makeEngage, intent } from '../src/engine.js';
import { readFile } from 'node:fs/promises';
import { COMBINE_SKILL, DRAGON_EMBLEM_ID, EMBLEM_ID, OVERLOAD_EMBLEM_ID } from '../src/emblems.js';
import { syncBuiltinWorldbook } from '../src/ai/worldbook.js';
import { GROWTH_REVISION } from '../src/growth.js';

test('new Edith begins with 48 hp while saved level growth is retained', () => {
  const library = newCampaign(defaultProtagonist());
  const edith = library.characters.find((member) => member.id === 'official-edith');
  assert.equal(edith.combat.hp, 48);
  edith.growth = { level: 3, xp: 20, rarity: 'rare', seed: 12, bonus: { hp: 4 } };
  const restoredLibrary = restoreLibrary(library);
  const restored = restoredLibrary.characters.find((member) => member.id === edith.id);
  assert.equal(restored.combat.hp, 48);
  assert.equal(restored.growth.level, 3);
  assert.equal(restored.growth.revision, GROWTH_REVISION);
  assert.equal(restored.growth.rolls.length, 2);
  assert.equal(Object.hasOwn(restored.growth, 'bonus'), false);
  const reloaded = restoreLibrary(structuredClone(restoredLibrary)).characters.find(
    (member) => member.id === edith.id,
  );
  assert.deepEqual(reloaded.growth, restored.growth);
});

export function corridorFixture() {
  const library = newCampaign(defaultProtagonist());
  library.campaign.completed = true;
  library.inventory.summonContracts = 1;
  firstCompanion(library);
  library.campaign.tutorial = 'complete';
  const route = { ...library.exploration.ruins.frontier[0], sequence: 1 };
  const expedition = newExpedition('ruinsGate', compileRoster(library), route);
  expedition.partyIds = [...library.party];
  for (let index = 0; index < 4; index++) {
    assert.equal(prepareCorridorRing(library, expedition), false);
    const state = beginEncounter(expedition);
    state.phase = 'victory';
    completeEncounter(expedition, state);
    if (expedition.restPending) chooseRest(expedition, 'sleep');
  }
  return { library, expedition };
}

test('a new adventure resets borrowed protagonist growth while loading a save preserves its levels', () => {
  const saved = defaultProtagonist();
  saved.growth = { level: 8, xp: 90, bonus: { hp: 9, attack: 2 }, rarity: 'epic', seed: 42 };
  const library = newCampaign(saved);
  assert.equal(library.characters[0].growth.level, 1);
  assert.equal(library.characters[0].growth.xp, 0);
  assert.equal(library.characters[0].growth.revision, GROWTH_REVISION);
  assert.deepEqual(library.characters[0].growth.rolls, []);
  assert.equal(library.characters[0].growth.rarity, 'epic');
  assert.equal(saved.growth.level, 8);
  library.characters[0].growth = structuredClone(saved.growth);
  assert.equal(restoreLibrary(library).characters[0].growth.level, 8);
});

test('mill:0 awakens Tan Hongyu; darkscaleWarlord awards Kamui once instead', async () => {
  const { grantMidBattleOverlordEmblem } = await import('../src/emblem-progression.js');
  const { library: ruinsLib, expedition: ruinsExp } = corridorFixture();
  assert.equal(
    prepareCorridorRing(ruinsLib, ruinsExp, () => 0),
    false,
  );
  const ruinsState = beginEncounter(ruinsExp);
  ruinsState.enemyIds = ['darkscaleWarlord'];
  ruinsState.units.darkscaleWarlord = {
    ...ruinsState.units.ruinsGate,
    id: 'darkscaleWarlord',
    bossStage: 2,
    enraged: true,
  };
  delete ruinsState.units.ruinsGate;
  ruinsState.phase = 'plan';
  ruinsState.round = 2;
  const darkscaleReward = grantMidBattleOverlordEmblem(ruinsLib, ruinsState, ruinsExp, () => 0);
  assert.equal(darkscaleReward?.id, DRAGON_EMBLEM_ID);
  assert.deepEqual(ruinsLib.emblems, [DRAGON_EMBLEM_ID]);
  assert.equal(
    grantMidBattleOverlordEmblem(ruinsLib, ruinsState, ruinsExp, () => 0),
    null,
  );

  const library = newCampaign(defaultProtagonist());
  library.campaign.completed = true;
  library.inventory.summonContracts = 1;
  firstCompanion(library);
  library.campaign.tutorial = 'complete';
  const millRoute = { ...library.exploration.mill.frontier[0], sequence: 0 };
  const expedition = newExpedition('bossGate', compileRoster(library), millRoute);
  expedition.partyIds = [...library.party];
  for (let index = 0; index < 4; index++) {
    assert.equal(prepareCorridorRing(library, expedition), false);
    const s = beginEncounter(expedition);
    s.phase = 'victory';
    completeEncounter(expedition, s);
    if (expedition.restPending) chooseRest(expedition, 'sleep');
  }
  assert.deepEqual(library.emblems, []);
  assert.equal(library.characters[0].emblemId ?? '', '');
  assert.equal(
    prepareCorridorRing(library, expedition, () => 0.99),
    true,
  );
  assert.equal(prepareCorridorRing(library, expedition), false);
  const opening = beginEncounter(expedition);
  assert.deepEqual(opening.enemyIds, ['millVolePup', 'millVoleAlpha', 'millCanalFrog']);
  const actor = expedition.corridorRing.actor;
  assert.equal(actor, 'aegis');
  assert.equal(expedition.corridorRing.memberId, library.campaign.protagonistId);
  assert.equal(opening.units[actor].emblemCharge, 6);
  const combine = {
    ...makeEngage(actor, 0),
    followUp: { skill: COMBINE_SKILL.id, target: 'millVoleAlpha' },
  };
  const result = preview(opening, [combine]);
  assert(result.valid, JSON.stringify(result.invalid));
  const state = advance(result);
  assert.equal(state.units.millVoleAlpha.buffs.balance, 1);
  assert.equal(intent(state, 'millVoleAlpha').effects[0].value > 0, true);
  assert.deepEqual(restoreLibrary(library).emblems, [EMBLEM_ID]);
  const thirdBoss = { index: 4, exploration: { map: 'ruins', sequence: 2 } };
  assert(prepareBossEmblem(library, thirdBoss));
  assert(library.emblems.includes(OVERLOAD_EMBLEM_ID));
  assert(!prepareBossEmblem(library, thirdBoss));
});

test('ring worldbook migration appends narrative without altering player text or injection switches', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const source = {
    entries: {
      0: {
        uid: 0,
        content: '自定义石门故事',
        disable: true,
        order: 888,
        extensions: { wanxiang: { dungeonId: 'ruins-corridor' } },
      },
    },
  };
  const result = syncBuiltinWorldbook(source, builtin);
  assert(result.entries[0].content.includes('【第二关纹章戒指事件】'));
  assert.equal(result.entries[0].disable, true);
  assert.equal(result.entries[0].order, 888);
  assert.deepEqual(syncBuiltinWorldbook(result, builtin), result);
  assert.equal(source.entries[0].content, '自定义石门故事');
});
