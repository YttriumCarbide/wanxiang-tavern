import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import { instantiateEquipmentFromDescriptor } from '../src/equipment-v2.js';
import { readVariableResponse } from '../src/ai/pipeline/variable-request.js';
import { needsContinuationWorld, continuationInput } from '../src/continuation-world.js';
import { newLibrary } from '../src/ai/library.js';
import {
  completeExploration,
  addWorldRoute,
  restoreExploration,
  explorationPreview,
  explorationSpec,
} from '../src/exploration.js';
import { mapResponse } from '../src/ai/pipeline/map-request.js';
import { worldFixture } from './fixtures/multiverse.js';
import { generationInput } from '../src/ai/pipeline/prompts.js';
import { buildTriggerIds } from '../src/ai/worldbook-triggers.js';
import { createWorldbookStore } from '../server/worldbook-store.mjs';
import { generationRequest } from '../server/prompts.mjs';
import { createWorldbookCounter } from '../server/character-reader.mjs';
import { emblemRing, EMBLEM_ID } from '../src/emblems.js';
import { EDITH } from '../src/content/edith.js';
import { finalSkillText } from '../src/skill-text.js';

test('variable API returns text-only equipment shells that compile locally into bounded gear', () => {
  const input = { mode: 'dungeon', markedVictory: true, npcPlaceholders: [] };
  const shell = {
    id: 'variable-gear',
    name: '星潮短剑',
    value: 60,
    flavor: '刃上留有潮汐般的微光。',
    category: 'weapon',
  };
  const output = {
    schemaVersion: 1,
    mode: 'dungeon',
    summary: '',
    nextHook: '',
    npcs: [],
    equipment: [shell],
    topics: { unrelated: '', weak: [], strong: '' },
    bond: null,
  };
  const accepted = readVariableResponse(
    '<wanxiang_output>' + JSON.stringify(output) + '</wanxiang_output>',
    input,
  );
  assert.deepEqual(accepted.equipment, [shell]);
  const compiled = instantiateEquipmentFromDescriptor(shell, { seed: 42, level: 5 });
  assert(compiled.instance.stats.attack > 0 || compiled.instance.stats.skillDamage > 0);
  assert.equal(compiled.template.name, shell.name);
  assert.equal(compiled.template.flavor, shell.flavor);
  assert(Array.isArray(compiled.instance.skillGrants));
  assert(Array.isArray(compiled.instance.sockets));
  for (const invalid of [
    { ...shell, stats: { attack: 999 } },
    { ...shell, rules: [] },
    { ...shell, sockets: [3] },
  ]) {
    assert.throws(() =>
      readVariableResponse(
        '<wanxiang_output>' +
          JSON.stringify({ ...output, equipment: [invalid] }) +
          '</wanxiang_output>',
        input,
      ),
    );
  }
});

test('six completed stories feed one guarded continuation world with three fresh goals and a new boss', async () => {
  const library = newLibrary();
  for (let sequence = 0; sequence < 6; sequence++) {
    const node = library.exploration.ruins.frontier[0];
    const id = 'main-' + sequence;
    library.scripts.push({ id, exploration: structuredClone(node) });
    library.history.push({
      scriptId: id,
      runId: id,
      map: 'ruins',
      nodeId: node.id,
      complete: true,
      title: '第' + (sequence + 1) + '关',
      lines: [{ text: '主线实际正文' + sequence, speaker: '旁白', stage: 'before' }],
    });
    completeExploration(library.exploration, node);
  }
  const seventh = library.exploration.ruins.frontier[0];
  assert(needsContinuationWorld(library, seventh));
  assert.equal(explorationSpec(seventh).name, '继续探索');
  assert.equal(explorationSpec(library.exploration.ruins.cleared[5]).name, '诅咒显现');
  const continuation = continuationInput(library, 'ruins');
  assert.equal(continuation.completedStories.length, 6);
  assert(
    continuation.completedStories.every((record, index) => record.story === '主线实际正文' + index),
  );
  const existing = {
    id: 'ruins',
    map: 'ruins',
    name: '界隙遗迹',
    background: '旧世界',
    landmarks: [],
    enemyIds: ['apepLamb'],
    enemyDefinitions: {},
  };
  const fixture = {
    ...worldFixture(),
    map: 'ruins',
    goals: ['前往北港寻找失踪商队', '拜访独立山城的学者', '进入地下水道关闭裂隙'],
  };
  assert.throws(
    () =>
      mapResponse(JSON.stringify({ ...fixture, goals: ['一个目标'] }), { existing, continuation }),
    /三个/,
  );
  const world = mapResponse(JSON.stringify(fixture), { existing, continuation });
  library.worlds.push(world);
  addWorldRoute(library.exploration, world);
  assert(!needsContinuationWorld(library, library.exploration.ruins.frontier[0]));
  const restored = restoreExploration(library.exploration, 1, library.worlds);
  assert.equal(restored.ruins.cleared.length, 6);
  assert(restored.ruins.cleared.every((node) => !node.world));
  assert.equal(explorationPreview(restored.ruins, 'ruins').length, 7);
  assert.equal(restored.ruins.frontier[0].world.goals.length, 3);
  const scriptInput = {
    brief: '继续旅行',
    boss: 'apepLamb',
    exploration: restored.ruins.frontier[0],
    party: library.characters.map((member) => ({
      id: member.id,
      name: member.setting.name,
      worldbook: member.setting.worldbook,
    })),
  };
  const context = generationInput('script', scriptInput);
  assert(buildTriggerIds('script', scriptInput).includes('script:endless'));
  assert(!context.request.narrativeParts.at(-1).includes('Boss'));
  const directory = await mkdtemp(path.join(process.cwd(), '.runtime/tests/endless-world-'));
  const store = await createWorldbookStore(directory);
  const { settings } = await store.resolve('script', scriptInput);
  await store.configure({ ...settings, contextSize: 131072, budgetCap: 32768, recursive: false });
  const request = await generationRequest('script', scriptInput, undefined, {
    worldInfo: await store.resolve('script', scriptInput),
    countTokens: createWorldbookCounter(),
  });
  const text = request.messages.map((message) => message.content).join('\n');
  assert(text.includes('可以分离'));
  assert(text.includes('data.encounters'));
});

test('emblem future segments blink distinctly without replacing actual current charge; HP cost stays in its UI label', () => {
  const markup = emblemRing({ emblemId: EMBLEM_ID }, { emblemCharge: 2 }, false, {
    emblemCharge: 4,
  });
  assert.equal((markup.match(/class="lit"/g) || []).length, 2);
  assert.equal((markup.match(/class="future-charge"/g) || []).length, 2);
  assert(!markup.includes('emblem-ring charged'));
  const settled = emblemRing({ emblemId: EMBLEM_ID }, { emblemCharge: 4 });
  assert.equal((settled.match(/class="lit"/g) || []).length, 4);
  assert(!settled.includes('future-charge'));
  assert.equal(EDITH.skills[1].hp, 6);
  assert(!finalSkillText(EDITH.skills[1]).includes('消耗'));
});
