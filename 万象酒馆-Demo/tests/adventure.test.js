import test from 'node:test';
import assert from 'node:assert/strict';
import { adventureTestScript } from '../src/content/generation-mode.js';
import { normalizeScript } from '../src/ai/contracts.js';
import { scriptOutputSchema, scriptInputSchema } from '../src/ai/script-schema.js';
import { checkOutputSchema } from '../src/ai/schema-check.js';
import {
  adventureDefinitionSchema,
  fallbackChoiceOutcomeText,
  normalizeAdventureDefinition,
  normalizeSceneOverview,
} from '../src/adventure/definition.js';
import {
  createAdventureState,
  confirmEventChoice,
  adventureTurnContext,
  acceptAdventureReply,
  adventureReady,
  applyQuestSpotResult,
  lockBoss,
  resolveLocalEventChoice,
  synthesizeFallbackQuestSpots,
} from '../src/adventure/state.js';
import { applyBossPatches, linesProse } from '../src/adventure/patches.js';
import { HEROES } from '../src/data.js';
import { newLibrary, restoreLibrary, compileRoster } from '../src/ai/library.js';
import {
  newExpedition,
  beginEncounter,
  completeAdventureNode,
  completeEncounter,
  expeditionActs,
  expeditionNodeType,
} from '../src/expedition.js';
import { completeExploration } from '../src/exploration.js';
import { journeyMemories } from '../src/memory.js';
import { adventureSnapshot, validAdventureSnapshot } from '../src/adventure/snapshot.js';
import { createCheckpoint } from '../src/storage/checkpoint.js';
import { chatResponse } from '../src/ai/pipeline/chat-response.js';
import { adventureChatRules, adventureScriptRules } from '../src/ai/adventure-prompt.js';
import { tutorialCommitIssue } from '../src/tutorial-progress.js';
import { chatRequest } from '../src/ai/pipeline/chat-request.js';
import { normalizePromptPreset } from '../src/ai/presets.js';
import { normalizeWorldSettings, syncBuiltinWorldbook } from '../src/ai/worldbook.js';
import { tavernPresetFixture } from './fixtures/ai.js';
import { readGenerationResult } from '../server/generation-result.mjs';
import { ALL_OFFICIAL_DUNGEONS } from '../src/content/official-dungeons.js';
import { RP_CHAPTERS, rpChapterDirection } from '../src/content/rp-outlines.js';
import { readFile } from 'node:fs/promises';
import { createAiPipeline } from '../src/ai/pipeline/runtime.js';
import { EVENT_REWARD_POOL, rollEventReward, validEventReward } from '../src/adventure/rewards.js';
import {
  applyFutureDialogue,
  dialogueTargets,
  dungeonDialogueScenes,
} from '../src/app/future-dialogue.js';

test('quick chat applies later scenes and keeps the body when dialogue data is malformed', async () => {
  const book = { story: ['【旁白】当前剧情。', '【旁白】后续甲。', '【旁白】后续乙。'] };
  const scenes = dungeonDialogueScenes(book, {}, 0);
  const dialogueScenes = dialogueTargets(scenes);
  const patches = dialogueScenes.map(({ id, revision, lines }) => ({
    id,
    revision,
    patches: [{ op: 'replace', id: lines[0].id, speaker: '旁白', text: '承接本轮对话。' }],
  }));
  const regex = async (_scripts, tasks) => tasks.map(({ text }) => ({ text }));
  const body = '<wanxiang_output>本轮回复。</wanxiang_output>';
  const result = await chatResponse(
    'quick-chat',
    body + '<wanxiang_dialogue>' + JSON.stringify(patches) + '</wanxiang_dialogue>',
    [],
    { dialogueScenes },
    regex,
  );
  applyFutureDialogue(scenes, result.dialogue, 'turn');
  assert.deepEqual(book.story, [
    '【旁白】当前剧情。',
    '【旁白】承接本轮对话。',
    '【旁白】承接本轮对话。',
  ]);
  for (const appendix of ['', '<wanxiang_dialogue>[{']) {
    const reply = await chatResponse('quick-chat', body + appendix, [], { dialogueScenes }, regex);
    assert.equal(reply.content, '本轮回复。');
    assert.equal(reply.dialogue, undefined);
  }
});

test('RP raw replies retain protocol tags for review while redacting the connection secret', async () => {
  const f = fixture();
  f.expedition.index = 3;
  const turn = adventureTurnContext(f.expedition, f.book, '看看四周');
  const content =
    '<wanxiang_chat>【旁白】远处传来鸟鸣。</wanxiang_chat><wanxiang_adventure>' +
    JSON.stringify({ episodeId: turn.episodeId, revision: 0, tasks: [], patches: [] }) +
    '</wanxiang_adventure>';
  const pipeline = createAiPipeline({
    worlds: { async commit() {} },
    regexStore: { get: () => [] },
    runRegexTasks: async (_scripts, tasks) => tasks.map(({ text }) => ({ text, changes: [] })),
  });
  const result = await pipeline.acceptResult(
    {
      kind: 'quick-chat',
      input: { text: '看看四周', characters: [], adventure: turn },
      profile: { apiKey: 'fixture-secret' },
      source: normalizePromptPreset(tavernPresetFixture()).preset,
      prepared: { nextWorldState: { step: 1 } },
    },
    { content, rawContent: '<think>fixture-secret</think>' + content },
  );
  assert.match(result.diagnostic.rawText, /wanxiang_adventure/);
  assert(!result.diagnostic.rawText.includes('fixture-secret'));
  assert(result.diagnostic.rawText.includes('[密钥已隐藏]'));
  assert.equal(result.content, '【旁白】远处传来鸟鸣。');
});

function fixture() {
  const raw = adventureTestScript();
  const book = { ...normalizeScript(raw, 'book'), runId: 'run', party: [], chapter: 1 };
  const library = newLibrary();
  library.scripts = [book];
  const expedition = newExpedition();
  expedition.adventure = createAdventureState(book, expedition.id);
  expedition.index = 1;
  return { raw, book, library, expedition, state: expedition.adventure };
}

test('v6 keeps prose and metadata, assigns stable IDs and preserves original through restoration', () => {
  const f = fixture();
  const legacy = structuredClone(f.raw);
  const raw = {
    schemaVersion: 6,
    story: legacy.story,
    data: {
      title: legacy.data.title,
      npcs: legacy.data.npcs,
      adventure: legacy.data.adventure,
      prologue: legacy.data.prologue,
      battleLines: legacy.data.battleLines,
      epilogueGal: legacy.data.epilogueGal,
      epilogueProse: legacy.data.epilogueProse,
    },
  };
  checkOutputSchema(raw, scriptOutputSchema(), 'script');
  checkOutputSchema(raw, scriptInputSchema(), 'script');
  assert.equal(
    readGenerationResult('script', JSON.stringify(raw), {
      party: [{ id: '伊蒂丝', name: '伊蒂丝' }],
      adventureVersion: 1,
    }).entry.schemaVersion,
    6,
  );
  const compactNpcRaw = {
    ...raw,
    data: {
      ...raw.data,
      npcs: ['游学剑客·沈惊鸿|观礼席侧边冷眼旁观的东方武者|3', '寒门剑士·布伦|1'],
    },
  };
  checkOutputSchema(compactNpcRaw, scriptOutputSchema(), 'script');
  const parsedCompact = readGenerationResult('script', JSON.stringify(compactNpcRaw), {
    party: [{ id: '伊蒂丝', name: '伊蒂丝' }],
    adventureVersion: 1,
  }).entry;
  assert.deepEqual(parsedCompact.npcs, [
    {
      id: 'npc-1',
      name: '游学剑客·沈惊鸿',
      roleHint: '观礼席侧边冷眼旁观的东方武者',
      encounter: 3,
    },
    { id: 'npc-2', name: '寒门剑士·布伦', roleHint: '寒门剑士·布伦', encounter: 1 },
  ]);
  assert.throws(
    () =>
      readGenerationResult(
        'script',
        JSON.stringify({ ...raw, data: { ...raw.data, npcs: ['错场NPC|身份|9'] } }),
        { party: [{ id: '伊蒂丝', name: '伊蒂丝' }], adventureVersion: 1 },
      ),
    /NPC初次出现章节/,
  );
  assert.equal(f.book.adventure.quest.goals[0].id, 'goal-1');
  const original = structuredClone(f.book.original);
  f.book.story[4] = '【旁白】修改后的入口';
  const saved = restoreLibrary(f.library).scripts[0];
  assert.deepEqual(saved.original, original);
  assert.equal(saved.story[4], f.book.story[4]);
  assert.equal(saved.runId, 'run');
  const invalid = structuredClone(raw);
  invalid.data.adventure.quest.goals.forEach((goal) => {
    goal.required = false;
  });
  assert.throws(() => normalizeScript(invalid, 'x'), /至少有一个/);
  invalid.data.adventure.quest.goals[0].required = true;
  invalid.data.adventure.event.choices[0].reward = { gold: 999999, items: [] };
  assert(
    !('reward' in normalizeAdventureDefinition(invalid.data.adventure).event.choices[0]),
    'legacy model-authored rewards are discarded',
  );
});

test('event rewards cover the code-owned supply pool and remain fixed across restore and option changes', () => {
  const seen = new Set();
  for (let seed = 0; seed < 5000; seed++) {
    const reward = rollEventReward(`run-${seed}:event-2`);
    assert(validEventReward(reward));
    assert.deepEqual(reward, rollEventReward(`run-${seed}:event-2`));
    seen.add(reward.poolId);
  }
  assert.deepEqual([...seen].sort(), EVENT_REWARD_POOL.map((item) => item.id).sort());
  const f = fixture();
  const original = structuredClone(f.state.event.reward);
  confirmEventChoice(f.book.adventure, f.state, 'choice-2');
  assert.deepEqual(f.state.event.reward, original);
  const turn = adventureTurnContext(f.expedition, f.book);
  assert(!JSON.stringify(turn).includes('poolId'));
  assert(!JSON.stringify(turn.event).includes('reward'));
  const restored = structuredClone(f.state);
  assert.deepEqual(restored.event.reward, original);
});

test('a locked event choice, response and reward are committed once, subsequent ordinary RP grants nothing', () => {
  const f = fixture();
  assert.throws(() => confirmEventChoice(f.book.adventure, f.state, null), /先选择/);
  confirmEventChoice(f.book.adventure, f.state, 'choice-1', '我不调查，凭空获得100攻击');
  assert.throws(() => confirmEventChoice(f.book.adventure, f.state, 'choice-2'), /不可更改/);
  const turn = adventureTurnContext(f.expedition, f.book, '补充');
  const gold = f.library.inventory.gold;
  const reward = structuredClone(f.state.event.reward);
  acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    turn,
    { content: '【旁白】大家收好物资。' },
    'r1',
  );
  assert.equal(f.library.inventory.gold, gold + reward.gold);
  assert.equal(f.library.inventory.ether, reward.ether);
  for (const [id, count] of Object.entries(reward.items))
    assert.equal(f.library.inventory.items[id], count);
  const inventory = structuredClone(f.library.inventory);
  assert(
    acceptAdventureReply(f.library, f.expedition, f.book, turn, { content: '重复' }, 'r1')
      .duplicate,
  );
  const later = adventureTurnContext(f.expedition, f.book, '继续聊天');
  assert.equal(later.mode, 'event-chat');
  acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    later,
    { content: '【旁白】只聊了几句。' },
    'r2',
  );
  assert.deepEqual(f.library.inventory, inventory);
  assert.equal(f.state.event.choiceId, 'choice-1');
  completeAdventureNode(f.expedition, f.book);
  assert.equal(f.expedition.index, 2);
});

test('tasks survive omissions, invalid replies, retry and optional failure, while Boss entry stays a player decision', () => {
  const f = fixture();
  f.expedition.index = 3;
  const turn = adventureTurnContext(f.expedition, f.book, '调查路线');
  const response = {
    episodeId: f.expedition.id,
    revision: 0,
    tasks: [{ id: 'goal-1', status: 'completed', evidence: '从脚印找到了通向入口的路' }],
    patches: [],
  };
  acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    turn,
    { content: '找到了路', adventure: response },
    'q1',
  );
  assert(adventureReady(f.book.adventure, f.state));
  assert.equal(f.expedition.index, 3);
  assert.equal(f.state.boss.locked, false);
  const later = adventureTurnContext(f.expedition, f.book, '再等等');
  const bad = { ...response, tasks: [{ id: 'unknown', status: 'completed', evidence: '随便' }] };
  const before = structuredClone(f.state);
  assert.throws(
    () =>
      acceptAdventureReply(
        f.library,
        f.expedition,
        f.book,
        later,
        { content: '无效', adventure: bad },
        'q2',
      ),
    /任务ID/,
  );
  assert.deepEqual(f.state, before);
  acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    later,
    { content: '只聊天', adventure: { ...response, tasks: [] } },
    'q2',
  );
  assert.equal(f.state.goals['goal-1'].status, 'completed');
  lockBoss(f.expedition, f.book);
  completeAdventureNode(f.expedition, f.book);
  assert.equal(f.expedition.index, 4);
  assert.throws(
    () => acceptAdventureReply(f.library, f.expedition, f.book, later, { content: '晚到' }, 'late'),
    /切换/,
  );
});

test('patch IDs and multi-round insertions remain stable, stale and malformed patches cannot mutate combat or old text', () => {
  const { state } = fixture();
  const boss = state.boss;
  const [first, second] = boss.lines;
  assert(first && second);
  const ids = boss.lines.map((line) => line.id);
  assert.deepEqual(
    applyBossPatches(
      boss,
      [{ op: 'replace', id: first.id, speaker: '旁白', text: '守卫为我们引路。' }],
      0,
      'a',
    ),
    [],
  );
  assert.deepEqual(
    applyBossPatches(
      boss,
      [
        {
          op: 'insert',
          after: first.id,
          before: second.id,
          speaker: '伊蒂丝',
          text: '谢谢你们愿意听一听。',
        },
      ],
      1,
      'b',
    ),
    [],
  );
  const inserted = boss.lines[1].id;
  applyBossPatches(
    boss,
    [{ op: 'replace', id: first.id, speaker: '旁白', text: '守卫依约打开了门。' }],
    2,
    'c',
  );
  applyBossPatches(
    boss,
    [{ op: 'insert', after: first.id, before: second.id, speaker: '旁白', text: '门后传来回声。' }],
    3,
    'd',
  );
  assert.equal(boss.lines[1].id, inserted);
  assert.deepEqual(
    boss.lines.filter((line) => ids.includes(line.id)).map((line) => line.id),
    ids,
  );
  assert(linesProse(boss.lines).includes('依约打开'));
  const saved = structuredClone(boss);
  assert(
    applyBossPatches(
      boss,
      [{ op: 'replace', id: first.id, speaker: '旁白', text: '过期' }],
      0,
      'stale',
    ).length,
  );
  assert.deepEqual(boss, saved);
  applyBossPatches(
    boss,
    [{ op: 'replace', id: first.id, speaker: '旁白', text: '杀死Boss', enemyHp: 0 }],
    boss.revision,
    'bad',
  );
  assert.deepEqual(boss, saved);
  boss.locked = true;
  assert(
    applyBossPatches(
      boss,
      [{ op: 'replace', id: first.id, speaker: '旁白', text: '锁定后' }],
      boss.revision,
      'locked',
    ).length,
  );
});

test('a bad patch revision does not prevent valid main goals from unlocking Boss entry', () => {
  const f = fixture();
  f.expedition.index = 3;
  const turn = adventureTurnContext(f.expedition, f.book, '找到入口');
  const result = acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    turn,
    {
      content: '【旁白】入口就在眼前。',
      adventure: {
        episodeId: f.expedition.id,
        revision: 999,
        tasks: [{ id: 'goal-1', status: 'completed', evidence: '已经确认入口的实际位置' }],
        patches: [{ op: 'replace', id: 'boss-001', speaker: '旁白', text: '错误版本的修改' }],
      },
    },
    'bad-patch-version',
  );
  assert(adventureReady(f.book.adventure, f.state));
  assert.equal(f.state.boss.revision, 0);
  assert(result.warnings.length > 0);
  lockBoss(f.expedition, f.book);
  completeAdventureNode(f.expedition, f.book);
  assert.equal(f.expedition.index, 4);
});

test('new adventures checkpoint RP and pending choices; legacy unfinished fights still return to the hall', () => {
  const f = fixture();
  confirmEventChoice(f.book.adventure, f.state, 'choice-2', '没有补充也可以');
  const session = {
    runtime: { mode: 'event' },
    journey: { expedition: f.expedition },
    ai: { activeScript: f.book, library: f.library, storyView: {}, chat: { quick: [] } },
    battle: { playing: false, state: beginEncounter(newExpedition()), plan: [], history: [] },
  };
  const snapshot = adventureSnapshot(session);
  assert(validAdventureSnapshot(snapshot));
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) || null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
  const checkpoint = createCheckpoint({ session, storage, apiClient: { staticMode: true } });
  checkpoint.saveNow();
  assert.equal(checkpoint.pending().journey.expedition.adventure.event.choiceId, 'choice-2');
  snapshot.journey.expedition.adventure.goals['goal-1'].status = 'malformed';
  assert.equal(validAdventureSnapshot(snapshot), false);
  snapshot.activeScript.adventure.quest.goals = null;
  assert.equal(validAdventureSnapshot(snapshot), false);
  checkpoint.dispose();
});

test('journey memories include completed records and exclude unfinished stories', () => {
  const library = newLibrary();
  for (let index = 0; index < 4; index++)
    library.history.push({
      runId: 'r' + index,
      title: '独立旅程' + index,
      adventureVersion: 1,
      complete: index < 3,
      lines: [{ speaker: '旁白', text: '真实经历' + index }],
    });
  const memories = journeyMemories(library);
  assert.deepEqual(
    memories.map((item) => item.id),
    ['dungeon:r0', 'dungeon:r1', 'dungeon:r2'],
  );
  assert.deepEqual(
    memories.map((item) => item.text),
    ['旁白：真实经历0', '旁白：真实经历1', '旁白：真实经历2'],
  );
});

test('RP protocol separates data from prose and rejects malformed task data without treating it as dialogue', async () => {
  const f = fixture();
  f.expedition.index = 3;
  const turn = adventureTurnContext(f.expedition, f.book, '调查');
  const json = JSON.stringify({ episodeId: turn.episodeId, revision: 0, tasks: [], patches: [] });
  const regex = async (_scripts, tasks) => tasks.map(({ text }) => ({ text }));
  const response = await chatResponse(
    'quick-chat',
    `<wanxiang_chat>【旁白】你听见了回声。</wanxiang_chat><wanxiang_adventure>${json}</wanxiang_adventure>`,
    [],
    { adventure: turn },
    regex,
  );
  assert.equal(response.content, '【旁白】你听见了回声。');
  assert(response.adventure);
  const sample =
    '<wanxiang_adventure>{"episodeId":"示例副本","revision":0,"tasks":[],"patches":[]}</wanxiang_adventure>';
  const final = `<wanxiang_chat>【旁白】你听见了回声。</wanxiang_chat><wanxiang_adventure>${json}</wanxiang_adventure>`;
  const noisy = `<think>${sample}<analysis>${sample}</analysis></think>\n\`\`\`example\n${sample}\n\`\`\`\n${sample}${final}`;
  assert.deepEqual(
    (await chatResponse('quick-chat', noisy, [], { adventure: turn }, regex)).adventure,
    response.adventure,
  );
  await assert.rejects(
    chatResponse(
      'quick-chat',
      final + `<wanxiang_adventure>${json}</wanxiang_adventure>`,
      [],
      { adventure: turn },
      regex,
    ),
    /多组/,
  );
  await assert.rejects(
    chatResponse(
      'quick-chat',
      '<wanxiang_chat>正文</wanxiang_chat>',
      [],
      { adventure: turn },
      regex,
    ),
    /缺少任务/,
  );
  await assert.rejects(
    chatResponse(
      'quick-chat',
      '<wanxiang_chat>正文</wanxiang_chat><wanxiang_adventure>{broken}</wanxiang_adventure>',
      [],
      { adventure: turn },
      regex,
    ),
    /任务数据无效/,
  );
  const rules = adventureChatRules(turn);
  assert(rules.includes('过去') || rules.includes('已发生'));
  assert(rules.includes('patches'));
  assert(!adventureChatRules({ mode: 'event' }).includes('wanxiang_adventure'));
});

test('all thirty official chapter directions leave methods open and overview survives old and new saves', async () => {
  assert.equal(Object.values(RP_CHAPTERS).flat().length, 30);
  for (const map of Object.keys(RP_CHAPTERS)) {
    assert.equal(RP_CHAPTERS[map].length, 6);
    assert.match(rpChapterDirection({ map, sequence: 0 }), /第四节点RP改编/);
  }
  const f = fixture();
  assert.match(f.book.adventure.quest.overview[0].detail, /岗亭/);
  assert.equal(f.book.adventure.quest.goals[0].title, '找到继续前进的路');
  delete f.raw.data.adventure.quest.overview;
  assert.deepEqual(
    normalizeScript(f.raw, 'legacy').adventure.quest.overview,
    normalizeSceneOverview(f.raw.data.adventure.quest.description),
  );
  const legacyGoal = f.raw.data.adventure.quest.goals[0];
  legacyGoal.title = legacyGoal.objective;
  legacyGoal.description = '旧版任务说明';
  delete legacyGoal.objective;
  assert.equal(
    normalizeScript(f.raw, 'legacy-goals').adventure.quest.goals[0].title,
    legacyGoal.title,
  );
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const officialDungeonIds = ALL_OFFICIAL_DUNGEONS.filter((dungeon) =>
    /^(ruins|forest|frost)-/.test(dungeon.id),
  ).map((dungeon) => dungeon.id);
  assert.strictEqual(
    officialDungeonIds.length,
    18,
    'expected 18 source dungeon definitions (3 maps x 6 stages)',
  );

  const entriesByDungeonId = new Map();
  for (const entry of Object.values(builtin.entries)) {
    const dungeonId = entry.extensions?.wanxiang?.officialDungeonId;
    if (!dungeonId) continue;
    const existing = entriesByDungeonId.get(dungeonId) ?? [];
    existing.push(entry);
    entriesByDungeonId.set(dungeonId, existing);
  }
  for (const dungeonId of officialDungeonIds) {
    const matched = entriesByDungeonId.get(dungeonId) ?? [];
    assert.strictEqual(matched.length, 1, `expected exactly 1 builtin entry for ${dungeonId}`);
  }

  // These two dungeons were rewritten and intentionally no longer carry the historical marker text.
  const rewrittenDungeonIds = new Set(['ruins-curse', 'forest-bog']);
  const expectedMarkerIds = officialDungeonIds
    .filter((dungeonId) => !rewrittenDungeonIds.has(dungeonId))
    .sort();
  const actualMarkerIds = Object.values(builtin.entries)
    .filter((entry) => entry.content.includes('第四节点RP改编'))
    .map((entry) => entry.extensions.wanxiang.officialDungeonId)
    .sort();
  assert.deepEqual(actualMarkerIds, expectedMarkerIds);

  for (const dungeonId of rewrittenDungeonIds) {
    const matched = entriesByDungeonId.get(dungeonId) ?? [];
    assert.strictEqual(matched.length, 1, `expected rewritten dungeon ${dungeonId} to exist`);
    assert.ok(
      !matched[0].content.includes('第四节点RP改编'),
      `rewritten dungeon ${dungeonId} should not contain marker`,
    );
  }
});

test('new tutorial elite retains vulnerable, slow and multiple-intent gates in the same battle', () => {
  const library = newLibrary();
  library.campaign = {
    protagonistId: library.party[0],
    completed: false,
    adventureTutorial: true,
    tasks: { vulnerable: false },
  };
  const expedition = newExpedition('bossGate', compileRoster(library), {
    ...library.exploration.ruins.frontier[0],
    tutorial: true,
  });
  const f = fixture();
  expedition.adventure = f.state;
  expedition.index = 2;
  const state = beginEncounter(expedition);
  assert.deepEqual(state.enemyIds.filter(Boolean), ['millNettle', 'millGiantVole']);
  const forecast = { final: structuredClone(state), events: [] };
  assert.equal(tutorialCommitIssue(library, state, forecast), '');
  state.phase = 'plan';
  assert(tutorialCommitIssue(library, state, forecast).includes('易伤'));
  library.campaign.tasks.vulnerable = true;
  assert(tutorialCommitIssue(library, state, forecast).includes('迟缓'));
});

test('worldbook sync updates owned output rules, retains user lore and is idempotent', () => {
  const source = {
    entries: {
      0: { content: '我的世界观' },
      1: { content: '旧格式', extensions: { wanxiang: { generationRule: 'script-output' } } },
    },
  };
  const builtin = {
    entries: {
      1: { content: '新格式', extensions: { wanxiang: { generationRule: 'script-output' } } },
    },
  };
  const migrated = syncBuiltinWorldbook(source, builtin);
  assert.equal(migrated.entries[0].content, '我的世界观');
  assert.equal(migrated.entries[1].content, '新格式');
  assert.deepEqual(syncBuiltinWorldbook(migrated, builtin), migrated);
});

test('RP prompt carries task state and latest Boss IDs while sending actual conversation history once', async () => {
  const f = fixture();
  f.expedition.index = 3;
  const history = [{ role: 'assistant', content: '这是一条唯一的真实RP历史x731' }];
  const turn = adventureTurnContext(f.expedition, f.book, '继续调查');
  turn.history = history;
  const request = await chatRequest(
    'quick-chat',
    { text: '继续调查', characters: [], selected: [], history, adventure: turn },
    normalizePromptPreset(tavernPresetFixture()).preset,
    {
      profile: { maxTokens: 1000, contextSize: 131072, promptProcessing: 'none' },
      worldInfo: { books: [], settings: normalizeWorldSettings({}), state: {} },
      regexScripts: [],
      countTokens: (text) => String(text).length,
      runRegexTasks: async (_scripts, tasks) => tasks.map(({ text }) => ({ text })),
    },
  );
  const text = request.messages.map((message) => message.content).join('\n');
  assert.equal(text.split(history[0].content).length - 1, 1);
  assert(text.includes('boss-001') && text.includes('goal-1') && text.includes('未来预定'));
  assert.equal(turn.history, history);
  const boundary = request.messages.at(-1).content;
  assert.match(boundary, /任务结果输出边界/);
  assert(
    boundary.includes(
      JSON.stringify({
        episodeId: turn.episodeId,
        revision: turn.boss.revision,
        tasks: [],
        patches: [],
      }),
    ),
  );
  assert.match(boundary, /不能省略数据块/);
});

test('Node 2 pre-authored outcomes, v6 commonState removal, Node 4 click-to-investigate and ambush battles behave cleanly', () => {
  const schemaV6 = scriptOutputSchema();
  const v6QuestProps = schemaV6.properties.data.properties.adventure.properties.quest.properties;
  assert.equal('commonState' in v6QuestProps, false);
  assert.equal('commonState' in adventureDefinitionSchema().properties.quest.properties, false);
  assert.equal(
    'commonState' in
      adventureDefinitionSchema({ allowCommonState: true }).properties.quest.properties,
    true,
  );

  const normalized = normalizeAdventureDefinition({
    event: {
      title: '歧路机关',
      description: '旧门前悬着三根拉索。',
      choices: [
        {
          label: '稳妥拆解',
          detail: '慢工拆下外锁。',
          tier: 'steady',
          successText: '【旁白】锁芯应声松脱。',
          failText: '【旁白】指尖划破少许。',
        },
        { label: '强行撬开', detail: '用长剑抵开石闩。', tier: 'risky' },
      ],
    },
    quest: {
      title: '密室寻钥',
      description: '四面石壁各藏线索。',
      overview: [
        { location: '石桌', detail: '散落半张账页' },
        { location: '书架', detail: '少了一卷典籍' },
        { location: '壁炉', detail: '灰烬尚未冷却' },
        { location: '窗框', detail: '留着抓痕' },
      ],
      goals: [
        { objective: '打开内门锁钥', required: true },
        { objective: '收集石室笔记', required: false },
      ],
    },
  });
  assert.equal(normalized.event.choices[0].tier, 'steady');
  assert.equal(normalized.event.choices[0].successText, '【旁白】锁芯应声松脱。');
  assert.match(fallbackChoiceOutcomeText(normalized.event.choices[1], '青鸢', false), /强行撬开/);

  const f = fixture();
  f.expedition.index = 1;
  const goldBefore = f.library.inventory.gold;
  resolveLocalEventChoice(
    f.library,
    f.expedition,
    f.book,
    'choice-1',
    { actorId: f.library.characters[0].id, outcome: 'success', success: true },
    { narrative: '【旁白】本地秒结。' },
  );
  assert.equal(f.state.event.resolved, true);
  assert.equal(f.library.inventory.gold, goldBefore + f.state.event.reward.gold);

  // Node 2/4 ambush skirmish returns to same node without advancing expedition.index or adding records
  f.expedition.ambushBattle = {
    returnNode: 1,
    spec: { name: '伏兵突袭', map: 'ruins', boss: false, elite: false, enemyIds: ['mossSlime'] },
  };
  const heroSlotId = HEROES[0].id;
  f.expedition.nextBattleBuffs = { [heroSlotId]: { strength: 2 } };
  const ambushState = beginEncounter(f.expedition);
  assert.equal(ambushState.units[heroSlotId].buffs.strength, 2);
  ambushState.phase = 'victory';
  const recordsBefore = f.expedition.records.length;
  const ambushDone = completeEncounter(f.expedition, ambushState);
  assert.equal(ambushDone.ambushCleared, true);
  assert.equal(f.expedition.index, 1);
  assert.equal(f.expedition.records.length, recordsBefore);
  assert.equal(f.expedition.ambushReturned, true);
  assert.equal(f.expedition.nextBattleBuffs, undefined);

  // Node 4 fallback spots & Fail Forward guarantees no softlock after repeated fails
  f.expedition.index = 3;
  const spots = synthesizeFallbackQuestSpots(f.book.adventure.quest);
  assert.equal(spots.length, 4);
  for (let i = 0; i < 3; i++) {
    applyQuestSpotResult(
      f.library,
      f.expedition,
      f.book,
      i,
      spots[i],
      { outcome: 'fail', success: false },
      null,
    );
  }
  assert.equal(adventureReady(f.book.adventure, f.state), true);
});

test('Node 2 and Node 4 old modes preserve classic confirmation and commonState RP paths', () => {
  const f = fixture();
  f.book.nodeModes = { node2: 'old', node4: 'old' };
  f.book.adventure.quest.commonState = '通道尽头的铁门仍半掩着，雾气自门缝渗出。';
  f.expedition.index = 1;
  confirmEventChoice(f.book.adventure, f.state, 'choice-1');
  assert.equal(f.state.event.choiceId, 'choice-1');
  const eventTurn = adventureTurnContext(f.expedition, f.book, '小心拆解外锁');
  assert.equal(eventTurn.mode, 'event');
  acceptAdventureReply(
    f.library,
    f.expedition,
    f.book,
    eventTurn,
    { content: '队友稳妥拆开了旧锁。' },
    'old-n2',
  );
  assert.equal(f.state.event.resolved, true);

  f.expedition.index = 3;
  const questTurn = adventureTurnContext(f.expedition, f.book, '观察铁门缝隙');
  assert.equal(questTurn.mode, 'quest');
  assert.equal(questTurn.scene.commonState, f.book.adventure.quest.commonState);
  const old2New4 = adventureScriptRules({ node2Mode: 'old', node4Mode: 'new' });
  const new2Old4 = adventureScriptRules({ node2Mode: 'new', node4Mode: 'old' });
  assert.match(old2New4, /旧版实时对话判定/);
  assert.match(new2Old4, /commonState/);
  assert.match(new2Old4, /obstacle/);
  assert.match(new2Old4, /hiddenFact/);
  assert.match(new2Old4, /严禁写出具体解法步骤/);
  assert.match(new2Old4, /反抄题\/反结果声明/);
});

test('node4 free mode goal obstacle and hiddenFact normalize, validate, pass through context, and guide rules', () => {
  const schema = adventureDefinitionSchema({ node4Mode: 'old' });
  const questWithSecrets = {
    title: '暗巷突围',
    description: '守卫封锁了两侧通道，现场暗流涌动。',
    overview: [
      { location: '侧门', detail: '门闩上挂着未干的油渍与铜铃。' },
      { location: '酒窖', detail: '木桶后隐约传出低语。' },
      { location: '哨岗', detail: '值守卫兵正焦躁地摩挲火把。' },
      { location: '暗渠', detail: '栅栏缝隙透出微弱反光。' },
    ],
    commonState: '通道已被打通，众人准备迎战首领。',
    goals: [
      {
        objective: '设法绕开哨岗进入后院',
        required: true,
        obstacle: '哨兵紧盯正门且火把充足，硬闯会惊动援军',
        hiddenFact: '后厨通风口可通往后院，但需先引开守卫注意力',
      },
      {
        objective: '查明幕后联络人身份',
        required: false,
        obstacle: '   ',
        hiddenFact: '',
      },
    ],
  };
  checkOutputSchema(questWithSecrets, schema.properties.quest, 'quest');

  const f = fixture();
  const normalized = normalizeAdventureDefinition({
    ...f.book.adventure,
    quest: questWithSecrets,
  });
  assert.equal(normalized.quest.goals[0].obstacle, '哨兵紧盯正门且火把充足，硬闯会惊动援军');
  assert.equal(normalized.quest.goals[0].hiddenFact, '后厨通风口可通往后院，但需先引开守卫注意力');
  assert.equal('obstacle' in normalized.quest.goals[1], false);
  assert.equal('hiddenFact' in normalized.quest.goals[1], false);
  assert.deepEqual(Object.keys(normalized.quest.goals[1]).sort(), [
    'description',
    'id',
    'required',
    'title',
  ]);

  f.book.adventure = normalized;
  f.state.goals = Object.fromEntries(
    normalized.quest.goals.map((g) => [g.id, { status: 'pending', evidence: '' }]),
  );
  f.expedition.index = 3;
  const turn = adventureTurnContext(f.expedition, f.book, '看看哨岗和后厨');
  assert.equal(turn.goals[0].obstacle, normalized.quest.goals[0].obstacle);
  assert.equal(turn.goals[0].hiddenFact, normalized.quest.goals[0].hiddenFact);
  assert.equal('obstacle' in turn.goals[1], false);

  const chatPrompt = adventureChatRules(turn);
  assert.match(chatPrompt, /自由任务保密与反抄题裁定/);
  assert.match(chatPrompt, /pending/);
  assert.match(chatPrompt, /completed/);
});

test('pure story acts (Form A) and whole story nodes (Form B) support zero-check RP progression and schema adaptation', async () => {
  const mixedActs = ['battle', 'story', 'battle', 'story', 'boss'];
  const mixedSchema = scriptOutputSchema({ acts: mixedActs });
  assert.equal(mixedSchema.properties.story.minItems, 5);
  assert.equal('adventure' in mixedSchema.properties.data.properties, false);
  const partialSchema = scriptOutputSchema({
    acts: ['battle', 'story', 'battle', 'quest', 'boss'],
  });
  assert.equal('event' in partialSchema.properties.data.properties.adventure.properties, false);
  assert.equal('quest' in partialSchema.properties.data.properties.adventure.properties, true);

  const mixedRaw = adventureTestScript('duel-arena', { acts: mixedActs });
  checkOutputSchema(
    { schemaVersion: mixedRaw.schemaVersion, story: mixedRaw.story, data: mixedRaw.data },
    mixedSchema,
    'script',
  );
  const mixedBook = normalizeScript(mixedRaw, 'story-mixed', [], {
    map: 'duel-arena',
    acts: mixedActs,
  });
  const library = newLibrary();
  const arenaNode = library.exploration['duel-arena'].frontier[0];
  const mixedExpedition = newExpedition('bossGate', compileRoster(library), {
    ...arenaNode,
    acts: mixedActs,
  });
  mixedExpedition.adventure = createAdventureState(mixedBook, mixedExpedition.id);
  assert.deepEqual(expeditionActs(mixedExpedition), ['battle', 'story', 'battle', 'story', 'boss']);
  assert.equal(adventureReady(mixedBook.adventure, mixedExpedition.adventure), true);

  mixedExpedition.index = 1;
  assert.equal(expeditionNodeType(mixedExpedition), 'story');
  assert.throws(() => beginEncounter(mixedExpedition), /RP节点/);
  const storyTurn = adventureTurnContext(mixedExpedition, mixedBook, '与同僚打听近况');
  assert.equal(storyTurn.mode, 'story');
  const storyReq = await chatRequest(
    'quick-chat',
    { text: '与同僚打听近况', characters: [], selected: [], history: [], adventure: storyTurn },
    normalizePromptPreset(tavernPresetFixture()).preset,
    {
      profile: { maxTokens: 1000, contextSize: 131072, promptProcessing: 'none' },
      worldInfo: { books: [], settings: normalizeWorldSettings({}), state: {} },
      regexScripts: [],
      countTokens: (text) => String(text).length,
      runRegexTasks: async (_scripts, tasks) => tasks.map(({ text }) => ({ text })),
    },
  );
  assert.match(storyReq.messages.map((m) => m.content).join('\n'), /严禁进行属性\/DC检定/);
  acceptAdventureReply(
    library,
    mixedExpedition,
    mixedBook,
    storyTurn,
    { content: '【旁白】同僚低声交换了几句眼下的风向。' },
    'story-turn-1',
  );
  completeAdventureNode(mixedExpedition, mixedBook);
  assert.equal(mixedExpedition.index, 2);

  // Form B: Whole-node kind: 'story' (3 acts, zero battles)
  const storyActs = ['story', 'story', 'story'];
  const wholeSchema = scriptOutputSchema({ storyNode: true, acts: storyActs });
  assert.equal(wholeSchema.properties.story.minItems, 3);
  assert.equal('adventure' in wholeSchema.properties.data.properties, false);
  assert.equal('battleLines' in wholeSchema.properties.data.properties, false);

  const wholeRaw = adventureTestScript('duel-arena', { storyNode: true, acts: storyActs });
  const wholeEnvelope = {
    schemaVersion: wholeRaw.schemaVersion,
    story: wholeRaw.story,
    data: wholeRaw.data,
  };
  checkOutputSchema(wholeEnvelope, wholeSchema, 'script');
  checkOutputSchema(wholeEnvelope, scriptInputSchema(), 'script');
  const wholeBook = normalizeScript(wholeRaw, 'story-whole', [], {
    map: 'duel-arena',
    storyNode: true,
    acts: storyActs,
  });
  assert.equal(wholeBook.story.length, 3);
  assert.equal(wholeBook.storyNode, true);

  const wholeNode = { ...arenaNode, kind: 'story', acts: storyActs };
  const prepared = {
    ...wholeBook,
    party: library.characters.map(({ id }) => ({ id })),
    exploration: wholeNode,
    nodeModes: { node2: 'new', node4: 'old' },
    reservationSteps: 1,
  };
  const restored = restoreLibrary(
    JSON.parse(JSON.stringify({ ...library, scripts: [prepared], prepared: prepared.id })),
  );
  assert.equal(restored.prepared, prepared.id);
  assert.deepEqual(restored.scripts[0].story, wholeBook.story);
  assert.deepEqual(restored.scripts[0].nodeModes, prepared.nodeModes);
  assert.equal(restored.scripts[0].reservationSteps, prepared.reservationSteps);
  const wholeExp = newExpedition('bossGate', compileRoster(library), wholeNode);
  wholeExp.adventure = createAdventureState(wholeBook, wholeExp.id);
  assert.equal(
    validAdventureSnapshot({
      version: 2,
      state: null,
      plan: [],
      history: [],
      journey: { expedition: wholeExp, selectedNode: wholeNode, bossChoice: 'bossGate' },
      activeScript: { ...wholeBook, schemaVersion: 6 },
      storyView: { page: 0, latest: 0, pages: [[], [], []] },
      quick: [],
    }),
    true,
  );
  completeAdventureNode(wholeExp, wholeBook);
  completeAdventureNode(wholeExp, wholeBook);
  completeAdventureNode(wholeExp, wholeBook);
  assert.equal(wholeExp.index, 3);
  assert.equal(wholeExp.status, 'complete');

  const clearedResult = completeExploration(library.exploration, wholeNode, {
    title: wholeBook.title,
    encounters: [],
    lines: [],
  });
  assert.ok(clearedResult);
  assert(library.exploration['duel-arena'].frontier.length > 0);
});
