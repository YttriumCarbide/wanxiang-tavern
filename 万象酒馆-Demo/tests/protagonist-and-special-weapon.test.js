import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFINITIONS } from '../src/data.js';
import { PANDORA } from '../src/content/pandora.js';
import { EDITH } from '../src/content/edith.js';
import { CHANGJING_YUEXI } from '../src/content/changjing-yuexi.js';
import {
  DEFAULT_PROTAGONIST_NAME,
  PRESET_PROTAGONISTS,
  buildPresetProtagonist,
  defaultProtagonist,
} from '../src/content/qingyuan.js';
import {
  breakImpactDelta,
  resolveEnemyBreakProfile,
  pickIronCoachWeaknesses,
  revealedWeaknessesFor,
} from '../src/octopath.js';
import { inferDamageType, resolveBasicAttackType } from '../src/damage-types.js';
import { newBattle, preview, advance, makeAction } from '../src/engine.js';
import { restoreLibrary } from '../src/ai/library.js';

test('special-weapon (奇兵) never appears in monster weaknesses and always reduces break toughness by 1', () => {
  for (const def of Object.values(DEFINITIONS)) {
    if (!def || def.side === 'hero') continue;
    for (const stage of [1, 2, 3]) {
      const profile = resolveEnemyBreakProfile(def, stage);
      assert.equal(
        profile.weaknesses.includes('special-weapon'),
        false,
        `${def.id} stage ${stage} must not list special-weapon as weakness`,
      );
      assert.notEqual(profile.majorWeakness, 'special-weapon');
    }
  }
  const synthetic = resolveEnemyBreakProfile(
    { id: 'synthetic-boss', boss: true, weaknesses: ['special-weapon', 'fire', 'ice'] },
    1,
  );
  assert.equal(synthetic.weaknesses.includes('special-weapon'), false);

  const coachPicked = pickIronCoachWeaknesses(
    { seed: 7, round: 2, formation: ['character-qingyuan', 'edith', 'aegis'] },
    {
      'character-qingyuan': buildPresetProtagonist({ gender: 'male', name: '测试剑士' }).combat,
      edith: EDITH,
      aegis: CHANGJING_YUEXI,
    },
    { id: 'arenaQualifierIronCoach', weaknesses: ['special-weapon', 'fire', 'lightning'] },
    2,
  );
  assert.equal(coachPicked.weaknesses.includes('special-weapon'), false);

  const specialWindow = {
    active: true,
    mode: 'special',
    current: 3,
    max: 3,
    majorWeakness: 'fire',
    minorWeaknesses: ['ice', 'sword'],
  };
  assert.equal(breakImpactDelta(specialWindow, 'special-weapon'), 1);
  assert.equal(breakImpactDelta(specialWindow, 'dark'), 0);

  const hero = buildPresetProtagonist({ gender: 'female', name: '星光' }).combat;
  const testSkillHero = {
    ...hero,
    id: 'lyria',
    skills: [
      {
        id: 'test-qi',
        name: '奇兵测试',
        ap: 1,
        mp: 0,
        target: 'enemy',
        damageType: 'special-weapon',
        effects: [{ type: 'damage', value: 10 }],
      },
    ],
  };
  const defs = { ...DEFINITIONS, lyria: testSkillHero };
  let state = newBattle(['bossGate'], 37, defs);
  state = advance(preview(state, [], defs));
  state.units.bossGate.breakWindow = { ...specialWindow };
  state.units.bossGate.toughness = 3;
  const act = makeAction(state, 'lyria', 'test-qi', 'bossGate', 0, defs);
  const previewed = preview(state, [act], defs);
  assert.equal(previewed.valid, true);
  assert.equal(previewed.events[0].after.units.bossGate.toughness, 2);
  assert.deepEqual(revealedWeaknessesFor(previewed.final.revealedWeaknesses, 'bossGate'), []);

  // Verify 1-pip remaining breakWindow is broken outright by a single special-weapon hit
  state.units.bossGate.breakWindow = { ...specialWindow, current: 1 };
  state.units.bossGate.toughness = 1;
  const breakPreview = preview(state, [act], defs);
  assert.equal(breakPreview.events[0].after.units.bossGate.broken, true);
  assert.equal(breakPreview.final.units.bossGate.broken, true);
  assert.equal(
    breakPreview.events.some((event) => event.type === 'enemy' && event.actor === 'bossGate'),
    false,
    'broken bossGate must have its remaining turns cancelled',
  );
  assert.deepEqual(revealedWeaknessesFor(breakPreview.final.revealedWeaknesses, 'bossGate'), []);
});

test('companion and preset protagonist damage types match updated rules', () => {
  assert.equal(resolveBasicAttackType(PANDORA), 'dark');
  assert.equal(inferDamageType(PANDORA.skills[0], PANDORA), 'brawl');
  assert.equal(inferDamageType(EDITH.skills[0], EDITH), 'lightning');
  assert.equal(inferDamageType(CHANGJING_YUEXI.skills[0], CHANGJING_YUEXI), 'axe');

  assert.equal(DEFAULT_PROTAGONIST_NAME, '希尔');
  assert.equal(defaultProtagonist().setting.name, '希尔');
  assert.ok(PRESET_PROTAGONISTS.male && PRESET_PROTAGONISTS.female);
  const male = buildPresetProtagonist({ gender: 'male', name: '亚兰' });
  const female = buildPresetProtagonist({ gender: 'female', name: '露西娅' });
  assert.equal(male.setting.name, '亚兰');
  assert.equal(female.setting.name, '露西娅');
  assert.equal(male.combat.portrait, 'protagonist-male.jpg');
  assert.equal(female.combat.portrait, 'protagonist-female.jpg');
  assert.equal(male.combat.attackType, 'sword');
  assert.equal(male.combat.mechanicMark?.name, '日冕余辉');
  assert.equal(male.combat.basicAttackMark, 1);
  assert.equal(male.combat.skills[0].damageType, 'light');
  assert.equal(male.combat.skills[1].damageType, 'light');
  assert.equal(male.combat.entrySkill.damageType, 'special-weapon');
  assert.equal(male.setting.mvpLines.length, 4);
  assert.match(male.setting.worldbook, /混沌云幕|星钟城/);
  assert.match(male.setting.worldbook, /日冕提灯|星轨|八芒星/);
  assert.match(male.setting.worldbook, /纯净阳光.*金色星轨纹路/s);
  assert.doesNotMatch(male.setting.worldbook, /沧澜界|行云剑宗|多元宇宙/);

  // Verify Sun-Lantern -> Star-Track Finisher combat loop executes natively in engine
  const heroCombat = { ...male.combat, id: 'lyria' };
  const defs = { ...DEFINITIONS, lyria: heroCombat };
  let state = newBattle(['bossGate'], 41, defs);
  state = advance(preview(state, [], defs));
  const slots = preview(state, [], defs).slots;
  const pairStart = [0, 1, 2, 3, 4].find((idx) => !slots[idx] && !slots[idx + 1]);
  assert.notEqual(pairStart, undefined, 'expected two consecutive open slots');
  // 1 AP: 悬灯照隙 (AOE light + blind + selfShield + 1 日冕余辉) + 1 AP: 星轨裁锋 (consumes mark + vulnerable + shield haste)
  const actLantern = makeAction(state, 'lyria', 'generated-1', null, pairStart, defs);
  const actFinisher = makeAction(state, 'lyria', 'generated-2', 'bossGate', pairStart + 1, defs);
  const comboPreview = preview(state, [actLantern, actFinisher], defs);
  assert.equal(comboPreview.valid, true);
  const lanternEvent = comboPreview.events.find(
    (e) => e.actor === 'lyria' && e.skill === 'generated-1',
  );
  const finisherEvent = comboPreview.events.find(
    (e) => e.actor === 'lyria' && e.skill === 'generated-2',
  );
  assert.ok(lanternEvent && finisherEvent);
  assert.equal(lanternEvent.after.units.lyria.mark, 1);
  assert.ok(lanternEvent.after.units.lyria.block >= 8);
  assert.ok((lanternEvent.after.units.bossGate.buffs.blind || 0) >= 1);
  assert.equal(finisherEvent.after.units.lyria.mark, 0);
  assert.ok((finisherEvent.after.units.lyria.buffs.haste || 0) >= 1);
  assert.ok((finisherEvent.after.units.bossGate.buffs.vulnerable || 0) >= 1);

  // Verify save/restore preserves presetGender, custom portrait asset, mechanicMark, and all 4 mvpLines
  const restoredLib = restoreLibrary({
    version: 1,
    statusRevision: 36,
    campaign: { version: 3, protagonistId: female.id },
    characters: [female],
    party: [female.id, null, null, null, null, null],
  });
  const restoredProtag = restoredLib.characters.find((c) => c.id === female.id);
  assert.ok(restoredProtag);
  assert.equal(restoredProtag.presetGender, 'female');
  assert.equal(restoredProtag.combat.portrait, 'protagonist-female.jpg');
  assert.equal(restoredProtag.combat.mechanicMark?.name, '日冕余辉');
  assert.equal(restoredProtag.combat.basicAttackMark, 1);
  assert.equal(restoredProtag.setting.mvpLines.length, 4);
});
