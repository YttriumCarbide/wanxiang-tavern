import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiPipeline } from '../src/ai/pipeline/runtime.js';
import { readGenerationResult } from '../src/ai/pipeline/generation-result.js';
import { mapResponse } from '../src/ai/pipeline/map-request.js';
import { buildVariableRequest, readVariableResponse } from '../src/ai/pipeline/variable-request.js';
import { scriptOutputSchema } from '../src/ai/script-schema.js';
import { characterDocument, scriptFixture } from './fixtures/ai.js';
import {
  makePipelinePorts,
  presetFixture,
  profileFixture,
} from './backend-pipeline-harness.test.js';

const readText = async () => 'fixture-system';
const usage = { input: 3, output: 5 };
const wrap = (value) => `<wanxiang_output>${JSON.stringify(value)}</wanxiang_output>`;
const chatInput = { text: 'fixture', place: 'table', selected: [], characters: [], history: [] };

async function runtimeJob(pipeline, kind, input, preset = presetFixture()) {
  const prepared = await pipeline.buildRequest(kind, input, preset);
  const requestId = 'fixture-request';
  if (prepared.nextWorldState) {
    pipeline.pendingWorldStates.set(requestId, {
      kind,
      nextState: prepared.nextWorldState,
      expectedStep: prepared.nextWorldState.step - 1,
    });
  }
  return {
    kind,
    input,
    prepared,
    requestId,
    profile: profileFixture(),
    messages: prepared.messages,
    requestReport: { id: requestId, tokens: prepared.tokens },
  };
}

test('script build and acceptance reject all pairs of submodes and preserve legacy script', async () => {
  const ports = makePipelinePorts({ readText });
  const pipeline = createAiPipeline(ports);
  const preset = presetFixture();
  const modes = ['socialQuest', 'invitation'];
  const conflict = { code: 'AI_SCRIPT_MODE_CONFLICT', status: 400 };
  for (const [i, first] of modes.entries()) {
    for (const second of modes.slice(i + 1)) {
      const input = { [first]: {}, [second]: {} };
      await assert.rejects(pipeline.buildRequest('script', input, preset), conflict);
      await assert.rejects(
        pipeline.acceptResult({ kind: 'script', input }, { content: wrap('fixture'), usage }),
        conflict,
      );
    }
  }
  for (const retired of ['invitationTopics', 'overland'])
    await assert.rejects(pipeline.buildRequest('script', { [retired]: {} }, preset), {
      status: 400,
    });
  assert.equal(ports.resolves.length, 0);
  assert.equal(ports.commits.length, 0);
  const input = { brief: 'fixture', boss: 'bossGate', party: [{ id: 'actor', name: 'fixture' }] };
  const job = await runtimeJob(pipeline, 'script', input, preset);
  const reply = await pipeline.acceptResult(job, {
    content: wrap(scriptFixture(['actor'])),
    usage,
  });
  assert.ok(reply.entry);
  assert.equal(ports.commits.length, 1);
});

test('social quest exposes top-level usage and retains request usage', async () => {
  const ports = makePipelinePorts({ readText });
  const pipeline = createAiPipeline(ports);
  const input = { brief: 'fixture', socialQuest: { scenes: { tavern: 'fixture' }, archives: [] } };
  const output = {
    acts: Array.from({ length: 5 }, () => ({
      scene: 'tavern',
      title: 'fixture',
      story: 'fixture',
    })),
    reward: { name: 'fixture', description: 'fixture', value: 10, stat: 'hp' },
  };
  const job = await runtimeJob(pipeline, 'script', input);
  const reply = await pipeline.acceptResult(job, { content: wrap(output), usage });
  assert.ok(reply.quest);
  assert.deepEqual(reply.usage, usage);
  assert.deepEqual(reply.request.usage, usage);
  assert.equal(ports.commits.length, 1);
});

test('overlapping acceptance shares success or conflict and preserves a later registration with the same ID', async () => {
  for (const conflict of [false, true]) {
    const ports = makePipelinePorts({ readText });
    const pipeline = createAiPipeline(ports);
    const job = await runtimeJob(pipeline, 'chat', chatInput);
    const commit = ports.worlds.commit;
    const started = Promise.withResolvers();
    const gate = Promise.withResolvers();
    ports.worlds.commit = async (...args) => {
      const result = await commit(...args);
      started.resolve();
      await gate.promise;
      return conflict ? false : result;
    };
    const replies = Promise.allSettled([
      pipeline.acceptResult(job, { content: wrap('fixture'), usage }),
      pipeline.acceptResult(job, { content: wrap('fixture'), usage }),
    ]);
    await Promise.race([started.promise, replies]);
    const replacement = { kind: 'chat', nextState: { step: 2, effects: {} }, expectedStep: 1 };
    pipeline.pendingWorldStates.set(job.requestId, replacement);
    gate.resolve();
    const outcomes = await replies;
    for (const outcome of outcomes) {
      assert.equal(outcome.status, conflict ? 'rejected' : 'fulfilled');
      if (conflict) {
        assert.equal(outcome.reason.code, 'AI_STATE_CONFLICT');
        assert.equal(outcome.reason.status, 409);
        assert.equal(outcome.reason.message, '世界书状态已变更，请基于当前状态重新规划后再试');
      }
    }
    assert.equal(ports.commits.length, 1);
    assert.strictEqual(pipeline.pendingWorldStates.get(job.requestId), replacement);
    ports.worlds.commit = commit;
    await pipeline.commitWorldState(job.requestId, 'chat');
    assert.equal(ports.commits.length, 2);
    assert.deepEqual(ports.commits[1].nextState, replacement.nextState);
    assert.equal(pipeline.pendingWorldStates.has(job.requestId), false);
  }
});

test('variable contract rejects AI-authored equipment mechanics and requires the output envelope', async () => {
  const ports = makePipelinePorts({ readText });
  const pipeline = createAiPipeline(ports);
  const input = { mode: 'dungeon', markedVictory: true, npcPlaceholders: [] };
  const output = {
    schemaVersion: 1,
    mode: 'dungeon',
    summary: '',
    nextHook: '',
    npcs: [],
    equipment: [{ id: 'shell', name: 'fixture', value: 10, flavor: 'fixture' }],
    topics: { unrelated: '', weak: [], strong: '' },
    bond: null,
  };
  const job = await runtimeJob(pipeline, 'variable', input);
  await assert.rejects(pipeline.acceptResult(job, { content: JSON.stringify(output), usage }));
  const variableResult = await pipeline.acceptResult(job, { content: wrap(output), usage });
  assert.equal(variableResult.variable.equipment[0].name, 'fixture');
  assert.equal(variableResult.rawText, wrap(output));
  assert.equal(variableResult.diagnostic?.rawText, wrap(output));
  for (const field of ['stats', 'rules', 'sockets']) {
    const invalid = structuredClone(output);
    invalid.equipment[0][field] = field === 'stats' ? { attack: 100 } : [];
    const invalidJob = await runtimeJob(pipeline, 'variable', input);
    await assert.rejects(
      pipeline.acceptResult(invalidJob, { content: wrap(invalid), usage }),
      (failure) => {
        assert.equal(failure.diagnostic?.kind, 'variable');
        assert.equal(failure.diagnostic?.stage, 'variable-response');
        assert.equal(failure.diagnostic?.rawText, wrap(invalid));
        return true;
      },
    );
  }

  // Empty map JSON fails the map schema in either form. Both forms must reach that parser.
  const map = { brief: 'fixture' };
  const mapJob = await runtimeJob(pipeline, 'map', map);
  let mapError;
  assert.throws(
    () => mapResponse('{}', map),
    (failure) => {
      mapError = failure.message;
      return true;
    },
  );
  for (const content of ['{}', wrap({})]) {
    await assert.rejects(pipeline.acceptResult(mapJob, { content, usage }), (failure) => {
      assert.equal(failure.message, mapError);
      assert.equal(failure.diagnostic.stage, 'asset-response');
      return true;
    });
  }
  assert.equal(ports.commits.length, 1);

  const character = {
    brief: 'fixture',
    complexity: 1,
    rollId: 'fixture-roll',
    purpose: 'protagonist',
  };
  const characterJob = await runtimeJob(pipeline, 'character', character);
  const document = characterDocument();
  await assert.rejects(
    pipeline.acceptResult(characterJob, { content: JSON.stringify(document), usage }),
    (failure) => {
      assert.equal(failure.diagnostic.stage, 'envelope');
      return true;
    },
  );
  assert.equal(ports.commits.length, 1);
  const accepted = await pipeline.acceptResult(characterJob, { content: wrap(document), usage });
  assert.equal(accepted.entry.combat.limit, 2);
  assert.equal(ports.commits.length, 2);
});

test('acceptResult normalizes returned and diagnostic usage without mutating upstream', async () => {
  const pipeline = createAiPipeline(makePipelinePorts({ readText }));
  const input = { brief: 'fixture', complexity: 1, rollId: 'fixture-roll', purpose: 'protagonist' };
  const job = await runtimeJob(pipeline, 'character', input);
  const upstreamUsage = {
    input: '3',
    output: 5.5,
    total: Infinity,
    completion_tokens_details: { reasoning_tokens: -1, note: 'kept' },
  };
  const upstream = { content: wrap(characterDocument()), usage: upstreamUsage };
  const before = structuredClone(upstream);
  const reply = await pipeline.acceptResult(job, upstream);
  const expected = {
    input: 0,
    output: 5.5,
    completion_tokens_details: { note: 'kept' },
  };
  assert.deepEqual(reply.usage, expected);
  assert.strictEqual(job.requestReport.usage, reply.usage);
  assert.deepEqual(reply.diagnostic.request.usage, expected);
  assert.notStrictEqual(reply.usage, upstreamUsage);
  assert.strictEqual(upstream.usage, upstreamUsage);
  assert.deepEqual(upstream, before);
});

test('variable request supports quest mode spots and v6 script schema excludes commonState', async () => {
  const v6Quest = scriptOutputSchema().properties.data.properties.adventure.properties.quest;
  assert.equal('commonState' in v6Quest.properties, false);
  assert.equal(v6Quest.required.includes('commonState'), false);

  const input = {
    mode: 'quest',
    title: '废墟探查',
    overview: [
      { location: '石柱旁', detail: '刻痕微亮' },
      { location: '铁门前', detail: '锁孔泛锈' },
    ],
    goals: [{ id: 'goal-1', title: '查明机关', required: true }],
    party: [{ id: 'character-qingyuan', name: '青鸢' }],
  };
  const req = buildVariableRequest(
    input,
    profileFixture(),
    (t) => t.length,
    null,
    presetFixture(),
    {
      reassembly: false,
    },
  );
  assert.ok(req.messages.some((m) => String(m.content).includes('quest 模式')));
  assert.equal(req.nextWorldState, undefined);

  const validQuestReply = wrap({
    schemaVersion: 1,
    mode: 'quest',
    summary: '',
    nextHook: '',
    npcs: [],
    equipment: [],
    topics: { unrelated: '', weak: [], strong: '' },
    bond: null,
    questSpots: [
      {
        index: 0,
        label: '检查石柱',
        actionPrompt: '仔细摩挲石柱上的古老刻痕',
        attr: 'int',
        dcOffset: 0,
        successText: '【旁白】刻痕亮起微光，指明了暗锁规律。',
        failText: '【旁白】石尘簌簌落下，虽未全懂却摸清了材质。',
        clueReveal: '石柱纹路对应内门三枚暗钮。',
        goalId: 'goal-1',
      },
    ],
  });
  const parsed = readVariableResponse(validQuestReply, input);
  assert.equal(parsed.mode, 'quest');
  assert.equal(parsed.questSpots.length, 1);

  assert.throws(
    () =>
      readVariableResponse(
        wrap({
          schemaVersion: 1,
          mode: 'dungeon',
          summary: '回顾',
          nextHook: '伏笔',
          npcs: [],
          equipment: [],
          topics: { unrelated: '', weak: [], strong: '' },
          bond: null,
          questSpots: parsed.questSpots,
        }),
        { mode: 'dungeon', markedVictory: true, npcPlaceholders: [] },
      ),
    /不得包含节点4调查项/,
  );

  const ports = makePipelinePorts({ readText });
  const pipeline = createAiPipeline(ports);
  const unifiedDungeonInput = {
    mode: 'dungeon',
    markedVictory: true,
    npcPlaceholders: [],
    questTitle: '废墟探查',
    overview: input.overview,
    goals: input.goals,
  };
  const dungeonJob = await runtimeJob(pipeline, 'variable', unifiedDungeonInput);
  assert.ok(dungeonJob.prepared.nextWorldState);
  await assert.rejects(
    pipeline.acceptResult(dungeonJob, {
      content: wrap({
        schemaVersion: 1,
        mode: 'dungeon',
        summary: '通关回顾',
        nextHook: '',
        npcs: [],
        equipment: [],
        topics: { unrelated: '', weak: [], strong: '' },
        bond: null,
      }),
      usage,
    }),
    /缺少节点4调查内容/,
  );

  const unifiedAccepted = await pipeline.acceptResult(
    await runtimeJob(pipeline, 'variable', unifiedDungeonInput),
    {
      content: wrap({
        schemaVersion: 1,
        mode: 'dungeon',
        summary: '通关回顾',
        nextHook: '',
        npcs: [],
        equipment: [],
        topics: { unrelated: '', weak: [], strong: '' },
        bond: null,
        questSpots: parsed.questSpots,
      }),
      usage,
    },
  );
  assert.equal(unifiedAccepted.variable.mode, 'dungeon');
  assert.equal(unifiedAccepted.variable.questSpots.length, 1);
  assert.equal(ports.commits.length, 1);
});

test('readGenerationResult resolves v6 adventure choice actor names in party and rejects outsiders', async () => {
  const input = {
    party: [
      { id: 'character-qingyuan', name: '青缘' },
      { id: 'official-aegis', name: '长景月汐' },
      { id: 'official-edith', name: '伊蒂丝' },
      { id: 'official-pandora', name: '潘多拉' },
    ],
    protagonistId: 'character-qingyuan',
  };
  const v6Script = (actorsByChoice) => ({
    schemaVersion: 6,
    story: [
      '【@npc:书记官·艾尔文|nobleMan】准备上场。【@character-qingyuan】多谢登记。',
      '【@official-edith|question】下一场怎么打？【@旁】潘多拉悄悄靠过来。',
      '【@npc:护具剑士·加雷斯|knightMan】站稳了。【@official-aegis】手底下见真章。',
      '【@npc:退役老兵·凯尔|villagerMan】留神暗道。【@official-pandora|hop:alert】东边有味道。',
      '【@npc:石锤壮汉·巴克|knightMan】来吧！【@character-qingyuan】迎战。',
    ],
    data: {
      title: '黄沙初鸣，冷门入阵',
      npcs: ['书记官·艾尔文|登记文官|0', '护具剑士·加雷斯|精英剑士|2'],
      adventure: {
        event: {
          title: '赔率牌下的讨价还价',
          description: '掮客拦路试探众人的底细。',
          choices: [
            {
              label: '婉拒试探，只问赛程风声',
              detail: '客气回绝后顺势打听风声。',
              tier: 'steady',
              attr: 'wis',
              dc: 9,
              actors: actorsByChoice[0],
              successText: '【@official-edith】打法全看临场。',
              failText: '【@official-edith】照常打嘛。',
            },
            {
              label: '留意账本折角，暗中核对名册',
              detail: '细看账本擦改痕迹。',
              tier: 'standard',
              attr: 'int',
              dc: 11,
              actors: actorsByChoice[1],
              successText: '【旁】潘多拉记下分组。',
              failText: '【@npc:掮客·路易斯|sweat】不兴白看。',
            },
            {
              label: '虚实相激，反套幕后动静',
              detail: '顺话锋套问底细。',
              tier: 'risky',
              attr: 'cha',
              dc: 13,
              actors: actorsByChoice[2],
              successText: '【@character-qingyuan】照单全收便是。',
              failText: '【@character-qingyuan】大可亲自来改。',
            },
          ],
        },
        quest: {
          title: '候场暗道里的手脚',
          description: '候场通道中暗算隐患不少，众人须在登台前理清通道陷阱、照看老兵并摸清站位。',
          overview: [
            { location: '石柱阴影处', detail: '老兵凯尔靠墙坐着。' },
            { location: '东侧铁闸滑轮架', detail: '齿槽卡着碎木楔。' },
            { location: '墙角兽栏铁栅口', detail: '散落拌药生肉碎渣。' },
            { location: '通道口值守木桌', detail: '扣着改过字迹的木牌。' },
          ],
          goals: [
            { objective: '照看老兵伤处并清理铁闸手脚', required: true },
            { objective: '核对对阵木牌摸清对手站位', required: false },
          ],
          dcHints: [{ action: '起出碎木楔', attr: 'dex', dc: 10 }],
        },
      },
      prologue: '秋日正午的阳光落在艾尔鲁斯凯旋大道，海选大幕就此拉开。',
      battleLines: {
        bossIntro: '老子这柄石锤专敲硬骨头！',
        partyReply: '先接住这一剑再说。',
        bossEnraged: '都站死在沙坑里！',
        bossDefeat: '哪来这么沉的劲道……',
      },
      epilogueGal: '【旁】巴克单膝跪地，看台响起喝彩。',
      epilogueProse: '斜阳染金，众人走出竞技场外环。',
    },
  });

  const { entry } = readGenerationResult(
    'script',
    JSON.stringify(v6Script([['伊蒂丝'], ['潘多拉'], ['青缘']])),
    input,
  );
  assert.deepEqual(
    entry.adventure.event.choices.map((c) => c.actors),
    [['official-edith'], ['official-pandora'], ['character-qingyuan']],
  );

  assert.throws(
    () =>
      readGenerationResult(
        'script',
        JSON.stringify(v6Script([['伊蒂丝'], ['潘多拉'], ['边军副官·海伦']])),
        input,
      ),
    /旅途选项指定了本次剧组以外的角色/,
  );

  const oldOldScript = v6Script([['伊蒂丝'], ['潘多拉'], ['青缘']]);
  for (const choice of oldOldScript.data.adventure.event.choices) {
    delete choice.tier;
    delete choice.successText;
    delete choice.failText;
  }
  oldOldScript.data.adventure.quest.commonState = '通道暗算已被清理，众人整装走向压轴沙台。';
  const pipeline = createAiPipeline(makePipelinePorts({ readText }));
  const oldReq = await pipeline.buildRequest(
    'script',
    {
      ...input,
      brief: '外环海选',
      boss: 'bossGate',
      adventureVersion: 1,
      node2Mode: 'old',
      node4Mode: 'old',
    },
    presetFixture(),
  );
  const oldPromptText = oldReq.messages.map((m) => String(m.content)).join('\n');
  assert.match(oldPromptText, /旧版实时对话判定/);
  assert.match(oldPromptText, /旧版自由RP/);
  assert.match(oldPromptText, /commonState/);
  const { entry: oldEntry } = readGenerationResult('script', JSON.stringify(oldOldScript), {
    ...input,
    adventureVersion: 1,
    node2Mode: 'old',
    node4Mode: 'old',
  });
  assert.equal(oldEntry.adventure.quest.commonState, oldOldScript.data.adventure.quest.commonState);

  const mixedOld2New4 = scriptOutputSchema({ node2Mode: 'old', node4Mode: 'new' });
  const mixedChoiceProps =
    mixedOld2New4.properties.data.properties.adventure.properties.event.properties.choices.items
      .properties;
  const mixedQuest = mixedOld2New4.properties.data.properties.adventure.properties.quest;
  assert.equal('tier' in mixedChoiceProps, false);
  assert.equal('successText' in mixedChoiceProps, false);
  assert.equal('commonState' in mixedQuest.properties, false);
});
