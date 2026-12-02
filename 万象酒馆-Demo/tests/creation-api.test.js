import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import { createAiApi } from '../server/ai-api.mjs';
import { readGenerationResult } from '../server/generation-result.mjs';
import { parseCharacterOutput } from '../src/ai/contracts.js';
import { compactCharacterDocument } from './fixtures/ai.js';

test('variable API returns text-only equipment shells and rejects the retired creation route', async () => {
  const directory = await mkdtemp(path.join(process.cwd(), '.runtime/tests/variable-api-'));
  const calls = [];
  let invalid = false;
  const api = await createAiApi({
    root: process.cwd(),
    port: 0,
    settingsFile: path.join(directory, 'config.json'),
    promptsDirectory: path.join(directory, 'prompts'),
    fetchImpl: async (_url, options) => {
      const payload = JSON.parse(options.body);
      calls.push(payload);
      assert(payload.messages.some((message) => message.content.includes('回廊通关摘要')));
      const output = {
        schemaVersion: 1,
        mode: 'dungeon',
        summary: '',
        nextHook: '',
        npcs: [],
        equipment: [{ id: 'shell-1', name: '回廊短剑', value: 40, flavor: '留有微光' }],
        topics: { unrelated: '', weak: [], strong: '' },
        bond: null,
      };
      if (invalid) output.equipment[0].stats = { attack: 999 };
      return Response.json({
        choices: [
          {
            message: {
              content: '<wanxiang_output>' + JSON.stringify(output) + '</wanxiang_output>',
            },
          },
        ],
        usage: { prompt_tokens: 100, completion_tokens: 40 },
      });
    },
  });
  const server = createServer((req, res) => void api(req, res, req.url));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  async function post(route, body) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/ai/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }
  try {
    const configured = await post('config', {
      kind: 'variable',
      baseUrl: 'http://127.0.0.1:9876/v1',
      model: 'variable-model',
      apiKey: '',
      maxTokens: 2048,
      contextSize: 16000,
      tokenField: 'max_tokens',
    });
    assert.equal(configured.status, 200);
    const input = {
      mode: 'dungeon',
      markedVictory: true,
      npcPlaceholders: [],
      brief: '回廊通关摘要',
    };
    const accepted = await post('generate/variable', input);
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data));
    assert.equal(accepted.data.variable.equipment[0].name, '回廊短剑');
    assert(!JSON.stringify(accepted.data.variable.equipment[0]).match(/stats|rules|sockets/));
    assert.equal(calls[0].model, 'variable-model');
    assert(
      calls[0].messages.some((message) =>
        message.content.includes('不得输出数值、技能、规则或孔位'),
      ),
    );
    assert.equal((await post('config', { kind: 'creation' })).status, 400);
    assert.equal((await post('generate/creation', input)).status, 404);
    invalid = true;
    assert.equal((await post('generate/variable', input)).status, 400);
    assert.equal(calls.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('NPC refinement preserves identity and ephemeral dialogue while generic passive rules compile through the character schema', () => {
  const raw = compactCharacterDocument();
  raw.data.skills[1] = {
    passive: true,
    text: '受伤后恢复生命，一趟三次',
    rules: [
      {
        mode: 'event',
        event: 'damageTaken',
        conditions: [{ type: 'front' }],
        target: 'self',
        effects: [{ type: 'heal', value: 2 }],
        limit: 3,
      },
    ],
  };
  raw.arrivalDialogue = [
    { speaker: 'character', text: '又见面了。' },
    { speaker: 'player', text: '欢迎。' },
  ];
  const input = {
    purpose: 'npc',
    npc: { id: 'known', name: raw.setting.name },
    brief: '细化已知NPC',
  };
  const result = readGenerationResult(
    'character',
    JSON.stringify(raw),
    input,
    parseCharacterOutput,
  );
  assert.equal(result.entry.combat.skills[1].rules[0].event, 'damageTaken');
  assert.equal(result.arrivalDialogue.length, 2);
  assert.equal('arrivalDialogue' in result.entry, false);
  assert(!result.entry.setting.worldbook.includes('又见面了'));
  assert.throws(
    () =>
      readGenerationResult(
        'character',
        JSON.stringify(raw),
        { ...input, npc: { name: '另一个人' } },
        parseCharacterOutput,
      ),
    /原姓名/,
  );
  raw.arrivalDialogue = [{ speaker: 'character', text: '只有一句' }];
  assert.throws(
    () => readGenerationResult('character', JSON.stringify(raw), input, parseCharacterOutput),
    /格式/,
  );
});
