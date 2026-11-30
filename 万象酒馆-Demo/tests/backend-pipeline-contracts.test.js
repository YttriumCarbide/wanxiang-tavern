import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiPipeline } from '../src/ai/pipeline/runtime.js';
import { mapResponse } from '../src/ai/pipeline/map-request.js';
import { newWorldEntry } from '../src/ai/worldbook.js';
import { characterDocument, scriptFixture } from './fixtures/ai.js';
import {
  makePipelinePorts,
  presetFixture,
  profileFixture,
  worldFixture,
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
    await assert.rejects(pipeline.buildRequest('script', { [retired]: {} }, preset), { status: 400 });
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
  for (const field of ['stats', 'rules', 'sockets']) {
    const invalid = structuredClone(output);
    invalid.equipment[0][field] = field === 'stats' ? { attack: 100 } : [];
    const invalidJob = await runtimeJob(pipeline, 'variable', input);
    await assert.rejects(pipeline.acceptResult(invalidJob, { content: wrap(invalid), usage }));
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
  assert.equal(ports.commits.length, 2);
  const accepted = await pipeline.acceptResult(characterJob, { content: wrap(document), usage });
  assert.equal(accepted.entry.combat.limit, 2);
  assert.equal(ports.commits.length, 3);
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
