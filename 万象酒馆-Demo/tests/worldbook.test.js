import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  normalizeWorldbook,
  normalizeWorldSettings,
  newWorldEntry,
  characterWorldEntry,
  syncBuiltinWorldbook,
  syncCharacterWorldEntries,
} from '../src/ai/worldbook.js';
import { scanWorldbooks, injectWorldbookMessages } from '../src/ai/worldbook-scan.js';
import { createWorldbookStore } from '../server/worldbook-store.mjs';
import { generationRequest } from '../server/prompts.mjs';
import { requestTokenReport } from '../server/request-tokens.mjs';
import { createWorldbookCounter, createCharacterReader } from '../server/character-reader.mjs';
import { readGenerationResult } from '../server/generation-result.mjs';
import { UNIVERSAL_ENEMIES, UNIVERSAL_BOSSES } from '../src/content/universal-adversaries.js';
import { newLibrary, restoreLibrary } from '../src/ai/library.js';
import {
  bondStoryDialogues,
  hasUnreadBondStories,
  restoreBondStories,
  storeBondStory,
  unreadBondStories,
} from '../src/bond-stories.js';
import { addPairAffection } from '../src/relationships.js';
import {
  buildVariableRequest,
  VARIABLE_OUTPUT_SCHEMA,
} from '../src/ai/pipeline/variable-request.js';
import { characterDocument, tavernPresetFixture } from './fixtures/ai.js';

const book = (entries) => ({
  id: 'test',
  name: '测试世界',
  entries: Object.fromEntries(
    entries.map((entry, index) => [
      index,
      { ...newWorldEntry(index), content: `正文${index}`, ...entry },
    ]),
  ),
});
const scan = (entries, options = {}) =>
  scanWorldbooks({
    books: [book(entries)],
    settings: { globalSelect: ['test'], budgetCap: 10000 },
    context: { kind: 'character', messages: [{ role: 'user', content: '遗迹 光明 信任' }] },
    countTokens: (text) => text.length,
    ...options,
  });

test('output tag migration updates owned prompt rules and preserves user entries', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const source = book([
    {
      extensions: { wanxiang: { generationRule: 'script-output' } },
      content: '格式 <wanxiang_json>{}</wanxiang_json> 与 <wanxiang_chat>正文</wanxiang_chat>',
    },
    { comment: '我的格式补充', content: '请保留 <wanxiang_chat>原样</wanxiang_chat>' },
  ]);
  const upgraded = syncBuiltinWorldbook(source, builtin);
  assert.match(upgraded.entries[0].content, /<wanxiang_output>/u);
  assert.equal(upgraded.entries[1].content, source.entries[1].content);
});

test('ST books and embedded character books round-trip every field and unknown extensions', () => {
  const source = book([
    {
      key: ['遗迹'],
      keysecondary: ['光明'],
      selectiveLogic: 3,
      position: 4,
      role: 1,
      depth: 2,
      probability: 45,
      sticky: 3,
      cooldown: 2,
      delay: 1,
      group: 'a,b',
      groupOverride: true,
      groupWeight: 123,
      matchCharacterDescription: true,
      characterFilter: { names: ['甲'], tags: ['伙伴'], isExclude: false },
      extensions: { test: { preserve: true } },
    },
  ]);
  const normalized = normalizeWorldbook(source).book;
  assert.deepEqual(normalizeWorldbook(JSON.parse(JSON.stringify(normalized))).book, normalized);
  assert.deepEqual(normalized.entries[0].extensions.test, source.entries[0].extensions.test);
  assert.deepEqual(normalized.entries[0].extensions.wanxiang.apiTargets, ['character', 'script']);
  const embedded = normalizeWorldbook({
    character_book: {
      name: '内嵌',
      entries: [
        {
          keys: ['林地'],
          secondary_keys: ['露营'],
          content: '有一处营地',
          enabled: true,
          insertion_order: 200,
          position: 'after_char',
          extensions: {
            position: 4,
            depth: 3,
            match_character_description: true,
            ignore_budget: true,
          },
        },
      ],
    },
  }).book;
  assert.equal(embedded.entries[0].position, 4);
  assert.equal(embedded.entries[0].depth, 3);
  assert.equal(embedded.entries[0].matchCharacterDescription, true);
  assert.equal(embedded.entries[0].ignoreBudget, true);
  assert.throws(() => normalizeWorldbook({ entries: { 1: { uid: 1, position: 99 } } }), /位置/);
});

test('worldbook targets use the current APIs and map legacy quick-chat to chat', () => {
  const normalized = normalizeWorldbook({
    entries: {
      0: {
        uid: 0,
        apiTargets: ['script', 'quick-chat', 'chat', 'summary', 'creation', 'variable'],
        content: '怪物设定',
      },
    },
  }).book;
  assert.deepEqual(normalized.entries[0].apiTargets, ['script', 'chat', 'variable']);
  assert.deepEqual(normalized.entries[0].extensions.wanxiang.apiTargets, [
    'script',
    'chat',
    'variable',
  ]);
  assert.throws(() =>
    normalizeWorldbook({ entries: { 0: { uid: 0, apiTargets: ['quick-chat-old'] } } }),
  );
  const quickChatScan = scan(
    [
      {
        key: ['怪物名'],
        content: '被聊天提及的怪物设定',
        apiTargets: ['chat'],
      },
    ],
    { context: { kind: 'quick-chat', messages: [{ role: 'user', content: '怪物名' }] } },
  );
  assert.equal(quickChatScan.entries[0].content, '被聊天提及的怪物设定');
});

test('ordinary keywords, secondary logic and field overrides work while retired patterns stay inactive', () => {
  const result = scan(
    [
      { key: ['遗迹'], keysecondary: ['光明'], selectiveLogic: 0 },
      { key: ['遗迹'], keysecondary: ['光明', '未出现'], selectiveLogic: 1 },
      { key: ['遗迹'], keysecondary: ['未出现'], selectiveLogic: 2 },
      { key: ['遗迹'], keysecondary: ['光明', '信任'], selectiveLogic: 3 },
      { key: ['/遗.\\s光明/u'] },
      { key: ['TRUST'], caseSensitive: true },
      { key: ['小遗迹'], matchCharacterDescription: true },
    ],
    {
      context: {
        kind: 'character',
        characters: '小遗迹的来客',
        messages: [{ content: '遗迹 光明 信任 trust' }],
      },
    },
  );
  assert.deepEqual(
    result.entries.map((entry) => entry.uid),
    [0, 1, 2, 3, 6],
  );
  const words = scan(
    [
      { key: ['cat'], matchWholeWords: true },
      { key: ['cat'], matchWholeWords: false },
    ],
    { context: { messages: [{ content: 'concatenate' }] } },
  );
  assert.deepEqual(
    words.entries.map((entry) => entry.uid),
    [1],
  );
});

test('recursion, group exclusion, probability and budget restrictions report explicit reasons', () => {
  const result = scan(
    [
      {
        constant: true,
        content: '初始触发词',
        order: 300,
        group: 'exclusive',
        groupOverride: true,
      },
      { constant: true, content: '不会入选', order: 100, group: 'exclusive' },
      { key: ['初始触发词'], content: '递归内容', delayUntilRecursion: 1 },
      { constant: true, probability: 0 },
      { constant: true, content: 'x'.repeat(100), order: 0 },
    ],
    { settings: { globalSelect: ['test'], recursive: true, budgetCap: 30 } },
  );
  assert(result.entries.some((entry) => entry.uid === 2));
  assert(!result.entries.some((entry) => [1, 3, 4].includes(entry.uid)));
  assert(result.report.find((entry) => entry.uid === 1).reason.includes('互斥'));
  assert(result.report.find((entry) => entry.uid === 3).reason.includes('概率'));
  assert(result.report.find((entry) => entry.uid === 4).reason.includes('预算'));
  const prevented = scan([
    { constant: true, content: '递归词', preventRecursion: true },
    { key: ['递归词'] },
  ]);
  assert.equal(prevented.entries.length, 1);
});

test('dry previews share probability and timed state; sticky/cooldown/delay advance only on committed generations', () => {
  const entries = [
    { key: ['遗迹'], sticky: 2, cooldown: 1 },
    { constant: true, delay: 2 },
  ];
  const first = scan(entries);
  assert.deepEqual(scan(entries), first);
  const second = scan(entries, {
    state: first.nextState,
    context: { kind: 'character', messages: [{ content: '不再匹配' }] },
  });
  assert(second.entries.some((entry) => entry.uid === 0));
  const third = scan(entries, { state: second.nextState });
  assert(!third.entries.some((entry) => entry.uid === 0));
  assert(third.entries.some((entry) => entry.uid === 1));
  const fourth = scan(entries, { state: third.nextState });
  assert(fourth.entries.some((entry) => entry.uid === 0));
});

test('all eight anchors are placed once, outlets expand only where requested, and final schema stays last', async () => {
  const source = tavernPresetFixture();
  source.prompts[0].content = '世界出口：{{outlet::map}}';
  const world = book(
    Array.from({ length: 8 }, (_, position) => ({
      constant: true,
      position,
      outletName: position === 7 ? 'map' : '',
      content: `ANCHOR_${position}`,
      depth: 0,
    })),
  );
  world.entries[8] = {
    ...newWorldEntry(8),
    constant: true,
    ignoreBudget: true,
    preventRecursion: true,
    position: 4,
    depth: 0,
    order: 9999,
    content: 'CHARACTER v4 JSON Schema：{{outputSchema}}',
    extensions: { wanxiang: { generationRule: 'character-output' } },
  };
  const countTokens = createWorldbookCounter();
  const request = await generationRequest('character', { brief: '角色生成' }, source, {
    worldInfo: { books: [world], settings: { globalSelect: ['test'] }, state: {} },
    countTokens,
    maxOutput: 32768,
  });
  for (let position = 0; position < 8; position++)
    assert.equal(
      request.messages
        .map((message) => message.content)
        .join('\n')
        .split(`ANCHOR_${position}`).length - 1,
      1,
    );
  assert(request.messages.at(-1).content.includes('CHARACTER v4'));
  assert.equal(
    request.tokens.contentTokens,
    request.messages.reduce((sum, message) => sum + countTokens(message.content), 0),
  );
  assert(request.warnings.some((warning) => warning.includes('不是完整JSON')));
  const placed = injectWorldbookMessages(
    [{ role: 'user', content: '{"task":"x"}' }],
    [{ position: 4, depth: 0, role: 2, content: '深度注入' }],
  );
  assert.equal(placed.at(-1).role, 'assistant');
});

test('worldbook CRUD, bindings and timer state survive restart without changing source application data', async () => {
  const directory = await mkdtemp(path.join(process.cwd(), '.runtime/tests/worldbook-'));
  const store = await createWorldbookStore(directory);
  const imported = await store.save({ book: book([{ constant: true, content: '可编辑世界' }]) });
  const settings = normalizeWorldSettings({
    globalSelect: [],
    script: [imported.id],
    bindings: { 'hero-a': [imported.id] },
  });
  await store.configure(settings);
  assert.equal((await store.resolve('character', {})).books.length, 0);
  assert.equal((await store.resolve('script', {})).books[0].id, imported.id);
  assert.equal(
    (await store.resolve('character', { party: [{ id: 'hero-a' }] })).books[0].id,
    imported.id,
  );
  assert(await store.commit('character', { step: 1, effects: {} }, 0));
  assert.equal(await store.commit('character', { step: 2, effects: {} }, 0), false);
  const restored = await createWorldbookStore(directory);
  assert.equal((await restored.resolve('character', {})).state.step, 1);
  await restored.delete(imported.id);
  assert.deepEqual((await restored.visible()).settings.script, []);
  await restored.delete('tavern-canon');
  await restored.delete('tavern-world');
  assert.equal((await (await createWorldbookStore(directory)).list()).length, 0);
});

test('monster lore splits bosses as standalone entries and compresses minions into species groups with migration cleanup', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const result = syncBuiltinWorldbook({ entries: {} }, builtin);
  const standaloneEntries = Object.values(result.entries).filter(
    (entry) => entry.extensions?.wanxiang?.monsterId,
  );
  const groupEntries = Object.values(result.entries).filter(
    (entry) => entry.extensions?.wanxiang?.monsterGroupId,
  );
  assert(standaloneEntries.length >= UNIVERSAL_BOSSES.length + 1);
  assert(groupEntries.length >= 12 && groupEntries.length <= 16);
  assert(!Object.values(result.entries).some((entry) => /通用敌人库/.test(entry.comment || '')));
  for (const entry of standaloneEntries) {
    assert.equal(entry.comment, '怪物图鉴：' + entry.key[1]);
    assert.equal(entry.key[0], entry.extensions.wanxiang.monsterId);
    assert(entry.key.length >= 2);
    assert.deepEqual(entry.apiTargets, ['script', 'chat']);
    assert(!/速度均为|行动顺序|必须全部击败|替代旧数字/.test(entry.content));
  }
  const groupedIds = new Set();
  for (const entry of groupEntries) {
    assert(entry.comment.startsWith('怪物种类：'));
    assert.deepEqual(entry.apiTargets, ['script', 'chat', 'map']);
    assert.equal(entry.constant, false);
    assert.equal(entry.selective, true);
    assert(Array.isArray(entry.extensions.wanxiang.monsterIds));
    for (const id of entry.extensions.wanxiang.monsterIds) {
      groupedIds.add(id);
      assert(entry.key.includes(id), `group ${entry.comment} key includes ${id}`);
    }
    assert(!/速度均为|行动顺序|必须全部击败|替代旧数字/.test(entry.content));
    assert(
      !/区域变体|精英变体|\s\/\s/.test(entry.content),
      `no truncated/fallback placeholders in ${entry.comment}`,
    );
    const variantLines = entry.content.split('\n').filter((line) => line.startsWith('- '));
    assert.equal(variantLines.length, entry.extensions.wanxiang.monsterIds.length);
    for (const line of variantLines) {
      const desc = line.split('：')[1] || '';
      assert(desc.replace(/（精英）/g, '').trim().length >= 8, `complete variant prose: ${line}`);
    }
  }
  const automatonGroup = groupEntries.find(
    (entry) => entry.extensions?.wanxiang?.monsterGroupId === 'automaton',
  );
  assert(automatonGroup, 'automaton group exists');
  assert(automatonGroup.content.includes('- 无主机兵：识别镜破损，本能焊修残件'));
  assert(automatonGroup.content.includes('- 废铁机兵：按旧名录逐客的废铁机犬'));
  assert(automatonGroup.content.includes('- 石门机关弩：嵌固砖墙的自校准机关弩'));
  assert(automatonGroup.content.includes('- 黄铜机兵：黄铜悬浮机兵，底座激光孔'));
  for (const enemy of UNIVERSAL_ENEMIES) {
    assert(groupedIds.has(enemy.id), `universal minion ${enemy.id} covered by a species group`);
  }
  const spiritGroup = groupEntries.find(
    (entry) => entry.extensions?.wanxiang?.monsterGroupId === 'elemental-spirit',
  );
  assert(spiritGroup, 'elemental-spirit group exists');
  for (const id of [
    'basicWaterSpirit',
    'basicFireSpirit',
    'basicWindSpirit',
    'basicLightningSpirit',
    'basicLightSpirit',
    'basicDarkSpirit',
    'abundantWaterSpirit',
    'abundantFireSpirit',
    'abundantWindSpirit',
    'abundantLightningSpirit',
    'abundantLightSpirit',
    'abundantDarkSpirit',
  ]) {
    assert(spiritGroup.extensions.wanxiang.monsterIds.includes(id), `spirit ${id} included`);
    assert(spiritGroup.key.includes(id), `spirit ${id} in trigger keys`);
  }

  // Legacy single-monster entries absorbed by a group are cleaned unless userEdited === true.
  const legacySave = {
    entries: {
      500: {
        uid: 500,
        key: ['mossSlime', '苔藓史莱姆'],
        comment: '怪物图鉴：苔藓史莱姆',
        content: '名称：苔藓史莱姆\n旧单怪条目。',
        extensions: { wanxiang: { monsterId: 'mossSlime' } },
      },
      501: {
        uid: 501,
        key: ['sprout', '腐木魔菇'],
        comment: '怪物图鉴：腐木魔菇',
        content: '名称：腐木魔菇\n玩家手动改写过的条目。',
        extensions: { wanxiang: { monsterId: 'sprout', userEdited: true } },
      },
    },
  };
  const migrated = syncBuiltinWorldbook(legacySave, builtin);
  assert(
    !Object.values(migrated.entries).some(
      (entry) => entry.extensions?.wanxiang?.monsterId === 'mossSlime',
    ),
    'un-edited legacy minion entry is removed once absorbed by a species group',
  );
  const keptEdited = Object.values(migrated.entries).find(
    (entry) => entry.extensions?.wanxiang?.monsterId === 'sprout',
  );
  assert(keptEdited && keptEdited.content.includes('玩家手动改写过的条目'));

  // Anti-NPC-spam guidance exists in script rules and mill lore.
  const entriesList = Object.values(result.entries);
  const galRule = entriesList.find((entry) => (entry.key || []).includes('script:gal'));
  const choiceRule = entriesList.find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'script-act-choice',
  );
  const questRule = entriesList.find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'adventure-nodes',
  );
  const millEcology = entriesList.find(
    (entry) => entry.extensions?.wanxiang?.millLore === 'mill-ecology',
  );
  assert.match(galRule.content, /NPC 出场克制/);
  assert.match(choiceRule.content, /NPC 出场克制/);
  assert.match(questRule.content, /默认 \*\*0 外部 NPC\*\*/);
  assert.match(millEcology.content, /可选备选人物池/);
});

test('design notes do not reject valid characters, while missing design and unknown executable data remain invalid', () => {
  const raw = characterDocument();
  raw.setting.attack.description_note = '这是辅助备注，不是角色正文';
  const text = JSON.stringify(raw);
  const result = readGenerationResult('character', text, {}, createCharacterReader());
  assert.equal(result.diagnostic.rawText, text);
  assert(
    result.diagnostic.repairs.some(
      (repair) => repair.path === 'character.setting.attack.description_note',
    ),
  );
  assert(!result.entry.setting.worldbook.includes('辅助备注'));
  const missing = structuredClone(raw);
  delete missing.setting.attack.description;
  assert.throws(
    () => readGenerationResult('character', JSON.stringify(missing), {}, createCharacterReader()),
    /description/,
  );
  raw.data.addExtraAction = true;
  assert.throws(
    () => readGenerationResult('character', JSON.stringify(raw), {}, createCharacterReader()),
    /addExtraAction/,
  );
});

test('token reports separate content, estimated protocol/schema overhead and output allowance; official lore edits restore independently', () => {
  const count = createWorldbookCounter();
  const messages = [
    { role: 'system', content: '规则' },
    { role: 'user', content: '遗迹冒险' },
  ];
  const report = requestTokenReport(messages, count, { type: 'object' }, 32768);
  assert.equal(report.contentTokens, count('规则') + count('遗迹冒险'));
  assert.equal(
    report.inputEstimate,
    report.contentTokens + report.overheadEstimate + report.responseFormatTokens,
  );
  assert.equal(report.totalBudgetEstimate, report.inputEstimate + 32768);
  const library = newLibrary();
  const originalCombat = structuredClone(library.characters[0].combat);
  library.characters[0].setting.worldbook = '玩家编辑的人物设定。';
  library.characters[0].setting.edited = true;
  const restored = restoreLibrary(JSON.parse(JSON.stringify(library)));
  assert.equal(restored.characters[0].setting.worldbook, '玩家编辑的人物设定。');
  assert.deepEqual(restored.characters[0].combat, originalCombat);
});

test('character worldbook entries conform to specification and are triggered during script requests', async () => {
  const dummyChar = {
    id: 'character-test-1',
    setting: {
      name: '测试勇者',
      worldbook: '姓名：测试勇者\n\n职业：剑士\n\n经历：来自异界的旅行者。',
    },
  };
  const entry = characterWorldEntry(dummyChar, 42);
  assert.equal(entry.comment, 'ai角色条目：测试勇者');
  assert.deepEqual(entry.apiTargets, ['script', 'chat']);
  assert.equal(entry.constant, false); // 绿灯
  assert.equal(entry.position, 1); // 角色定义之后
  assert.equal(entry.order, 100);
  assert.equal(entry.probability, 100);
  assert.deepEqual(entry.key, ['character-test-1', '测试勇者']);
  assert.equal(entry.content, dummyChar.setting.worldbook);
  assert.equal(entry.excludeRecursion, true);
  assert.equal(entry.preventRecursion, true);
  assert.equal(entry.disable, false);

  const directory = await mkdtemp(path.join(process.cwd(), '.runtime/tests/char-wi-'));
  const store = await createWorldbookStore(directory);
  const library = newLibrary();
  const input = {
    brief: '准备启程踏入暗影沼泽',
    boss: 'bossGate',
    party: library.characters.map((item) => ({
      id: item.id,
      name: item.setting.name,
      worldbook: item.setting.worldbook,
    })),
    history: [],
  };
  const preset = {
    name: '剧本测试预设',
    prompts: [
      { identifier: 'main', role: 'system', content: '故事预设。' },
      { identifier: 'worldInfoAfter', marker: true },
      { identifier: 'charDescription', marker: true },
      { identifier: 'chatHistory', marker: true },
    ],
    prompt_order: [
      {
        character_id: 100001,
        order: [
          { identifier: 'main', enabled: true },
          { identifier: 'charDescription', enabled: true },
          { identifier: 'worldInfoAfter', enabled: true },
          { identifier: 'chatHistory', enabled: true },
        ],
      },
    ],
  };
  const request = await generationRequest('script', input, preset, {
    worldInfo: await store.resolve('script', input),
    countTokens: (text) => text.length,
  });
  // 验证出场六名角色的关键词全部被触发，世界书条目全部作为 position 1 (worldInfoAfter) 发出
  for (const member of input.party) {
    assert(
      request.messages.some(
        (msg) => msg.content.includes(member.name) && msg.content.includes('技能动作描写'),
      ),
      `出场角色 ${member.name} 的世界书条目应被触发并发送`,
    );
  }
});

test('character entries use three dialogue purposes and separate protagonist, generated and recruitable categories', async () => {
  const { classifyCharacterEntry, characterEntryCategory } = await import('../src/ai/worldbook.js');
  const entries = [
    characterWorldEntry(
      {
        id: 'character-player',
        source: 'generated',
        setting: { name: '玩家', worldbook: '玩家资料' },
      },
      0,
      'character-player',
    ),
    characterWorldEntry(
      {
        id: 'character-new',
        source: 'generated',
        setting: { name: '新客', worldbook: 'AI角色资料' },
      },
      1,
    ),
    characterWorldEntry(
      {
        id: 'official-aegis',
        source: 'official',
        setting: { name: '长景月汐', worldbook: '攻击方式｜月闪：挥剑。' },
      },
      2,
    ),
  ];
  assert.deepEqual(
    entries.map((entry) => entry.comment),
    ['主角设定：玩家', 'ai角色条目：新客', '角色条目：长景月汐'],
  );
  for (const entry of entries) assert.deepEqual(entry.apiTargets, ['script', 'chat']);
  assert.deepEqual(entries.map(characterEntryCategory), [
    'protagonist',
    'ai-character',
    'character',
  ]);
  const classified = classifyCharacterEntry(
    {
      ...entries[1],
      comment: '人物详情：新客',
      apiTargets: ['character', 'script'],
      order: 456,
      content: '玩家编辑过的设定',
    },
    { id: 'character-new', source: 'generated', setting: { name: '新客' } },
  );
  assert.equal(classified.comment, 'ai角色条目：新客');
  assert.equal(classified.order, 456);
  assert.equal(classified.content, '玩家编辑过的设定');
  assert.deepEqual(classified.apiTargets, ['script', 'chat']);
  assert.equal(
    classifyCharacterEntry(
      entries[1],
      { id: 'character-new', source: 'generated', setting: { name: '新客' } },
      'character-new',
    ).comment,
    '主角设定：新客',
  );
});

test('all builtin character and official NPC entries include IDs in keys and trigger modular rules via ID combinations', async () => {
  const { buildTriggerIds } = await import('../src/ai/worldbook-triggers.js');
  const { syncSummaryWorldbook, syncArchivedNpcEntries } =
    await import('../src/ai/journey-memory-worldbook.js');
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  for (const entry of Object.values(builtin.entries)) {
    const w = entry.extensions?.wanxiang;
    if (w?.characterId) assert(entry.key.includes(w.characterId), entry.comment);
    if (w?.officialNpcId) {
      assert(entry.key.includes(w.officialNpcId), entry.comment);
      assert(entry.apiTargets.includes('chat'), entry.comment);
    }
  }
  assert.deepEqual(
    new Set(
      buildTriggerIds('script', {
        invitation: { activity: 'walk', stageCount: 3 },
        party: [{ id: 'official-edith', name: '伊蒂丝' }],
      }),
    ),
    new Set(['official-edith', 'script:gal', 'script:invitation', 'script:invitation-acts-3']),
  );
  assert.deepEqual(buildTriggerIds('variable', { mode: 'dungeon' }), ['variable:output']);
  const library = newLibrary();
  library.archives.npcs = [
    { id: 'npc-gray', name: '灰伯', content: '港口老钟表匠。', recent: true },
    { id: 'official-edith', name: '伊蒂丝', content: '重复测试' },
  ];
  library.summaryWorldbook = {
    id: 'tavern-summary',
    name: '总结世界书',
    entries: {
      99: {
        comment: 'NPC角色条目：灰伯',
        content: '旧摘要NPC',
        key: ['灰伯'],
        extensions: { wanxiang: { archivedNpcId: 'npc-gray' } },
      },
    },
    extensions: { sources: { 'npc:npc-gray': { uid: 99 } } },
  };
  const summaryBook = syncSummaryWorldbook(library, []);
  assert.equal(
    Object.values(summaryBook.entries).some((entry) => /NPC角色条目/.test(entry.comment)),
    false,
  );
  const mainBook = {
    id: 'tavern-world',
    name: '万象酒馆世界书',
    entries: structuredClone(builtin.entries),
  };
  assert.equal(syncArchivedNpcEntries(mainBook, library.archives.npcs), true);
  const npcEntries = Object.values(mainBook.entries).filter(
    (entry) => entry.extensions?.wanxiang?.archivedNpcId,
  );
  assert.equal(npcEntries.length, 1);
  assert.deepEqual(npcEntries[0].key, ['npc-gray', '灰伯']);
});

test('shared combat encyclopedia targets only design APIs, prunes obsolete EX entries, and blocks exclusive buffs', async () => {
  const { characterGameReference } = await import('../src/ai/pipeline/game-reference.js');
  const { characterOutputSchema } = await import('../src/ai/character-schema.js');
  const { compileCharacterDesign, characterGenerationPlan } =
    await import('../src/character-generation.js');
  const { normalizeEnemy } = await import('../src/worlds.js');
  const { worldFixture } = await import('./fixtures/multiverse.js');
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const obsoleteBook = {
    id: 'tavern-world',
    entries: {
      901: {
        uid: 901,
        content: '旧以太',
        extensions: { wanxiang: { currencyRule: 'ether' } },
      },
      902: {
        uid: 902,
        content: '旧词典',
        extensions: { wanxiang: { generationRule: 'status-emblems' } },
      },
      903: {
        uid: 903,
        content: '旧休整',
        extensions: { wanxiang: { generationRule: 'battle-balance' } },
      },
      904: {
        uid: 904,
        content: '旧状态',
        extensions: { wanxiang: { generationRule: 'town-guest-statuses' } },
      },
    },
  };
  const synced = syncBuiltinWorldbook(obsoleteBook, builtin);
  for (const uid of [901, 902, 903, 904]) assert.equal(synced.entries[uid], undefined);
  const encyclopedia = Object.values(synced.entries).find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'combat-encyclopedia',
  );
  assert(encyclopedia);
  assert.equal(encyclopedia.constant, true);
  assert.deepEqual(encyclopedia.apiTargets, ['character', 'map']);

  const hasEncyclopedia = (kind) =>
    scanWorldbooks({
      books: [synced],
      settings: normalizeWorldSettings({ globalSelect: [synced.id] }),
      context: { kind, messages: [{ role: 'user', content: '测试' }] },
      countTokens: (text) => text.length,
    }).entries.some(
      (entry) => entry.extensions?.wanxiang?.generationRule === 'combat-encyclopedia',
    );

  for (const kind of ['character', 'map']) assert.equal(hasEncyclopedia(kind), true);
  for (const kind of ['script', 'chat', 'variable', 'summary'])
    assert.equal(hasEncyclopedia(kind), false);

  const refIds = characterGameReference().statuses.map((item) => item.id);
  for (const exclusive of ['meteor', 'balance', 'sacrifice']) assert(!refIds.includes(exclusive));
  const schemaText = JSON.stringify(
    characterOutputSchema({ plan: characterGenerationPlan({ complexity: 4 }) }),
  );
  for (const exclusive of ['meteor', 'balance', 'sacrifice'])
    assert(!schemaText.includes(`"${exclusive}"`));

  for (const exclusive of ['meteor', 'balance', 'sacrifice']) {
    assert.throws(() =>
      compileCharacterDesign({
        schemaVersion: 4,
        setting: {
          name: '试作员',
          gender: '女',
          appearance: '短发。',
          personality: '冷静。',
          history: '来自港口的测绘员。',
          attack: { name: '轻击', description: '攻击' },
          skills: [
            { name: '试作一', description: '造成伤害' },
            { name: '试作二', description: '赋予状态' },
          ],
          entrySkill: { name: '入场', description: '入场技' },
        },
        data: {
          archetype: 'lyria',
          weapon: 'sword',
          profile: 'balanced',
          skills: [
            {
              kind: 'active',
              ap: 1,
              cost: 'low',
              target: 'enemy',
              effects: [{ type: 'damage', power: 'standard' }],
            },
            {
              kind: 'active',
              ap: 1,
              cost: 'standard',
              target: 'self',
              effects: [{ type: 'buff', buff: exclusive, power: 'low' }],
            },
          ],
          entrySkill: { target: 'opposite', effects: [{ type: 'damage', power: 'low' }] },
        },
      }),
    );

    const enemy = {
      ...structuredClone(worldFixture().enemies[0]),
      id: `enemy-ex-${exclusive}`,
      intents: [
        {
          name: '越界',
          text: '专属状态',
          slots: [0],
          effects: [{ type: 'buff', buff: exclusive, value: 1, target: 'self' }],
        },
      ],
    };
    assert.throws(() => normalizeEnemy(enemy), /敌人状态无效/);
  }
});

test('city, faction, story-act and story-node triggers bind semantic IDs and rewritten prompt rules', async () => {
  const { buildTriggerIds } = await import('../src/ai/worldbook-triggers.js');
  const { scanWorldbooks } = await import('../src/ai/worldbook-scan.js');
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );

  const arenaIds = buildTriggerIds('script', {
    exploration: {
      map: 'duel-arena',
      nodeId: 'duel-arena-1-square',
      sequence: 0,
      seed: 1,
    },
    acts: ['battle', 'story', 'battle', 'story', 'boss'],
  });
  assert(arenaIds.includes('city:eternal'));
  assert(arenaIds.includes('map:duel-arena'));
  assert(arenaIds.includes('node:duel-arena-1-square'));
  assert(arenaIds.includes('faction:royal-paladins'));
  assert(arenaIds.includes('faction:knight-nobles'));
  assert(arenaIds.includes('faction:ainoblin-border'));
  assert(arenaIds.includes('script:act-story'));
  assert(arenaIds.includes('script:act-battle'));
  assert.equal(arenaIds.includes('script:act-choice'), false);
  assert.equal(arenaIds.includes('script:act-quest'), false);

  const storyNodeIds = buildTriggerIds('script', {
    exploration: {
      map: 'duel-arena',
      nodeId: 'duel-arena-2-outer',
      sequence: 1,
      seed: 2,
    },
    storyNode: true,
    acts: ['story', 'story', 'story'],
  });
  assert(storyNodeIds.includes('script:story-node'));
  assert(storyNodeIds.includes('script:act-story'));
  assert(storyNodeIds.includes('faction:all-saints'));
  assert.equal(storyNodeIds.includes('script:act-battle'), false);

  const chatTempleIds = buildTriggerIds('chat', { place: 'eternal-temple' });
  assert(chatTempleIds.includes('scene:eternal-temple'));
  assert(chatTempleIds.includes('city:eternal'));
  assert(chatTempleIds.includes('faction:all-saints'));

  const scan = scanWorldbooks({
    books: [builtin],
    settings: normalizeWorldSettings({ budget: 100, budgetCap: 20000, contextSize: 20000 }),
    countTokens: (text) => String(text || '').length,
    context: {
      kind: 'script',
      triggerIds: arenaIds,
      messages: [{ role: 'user', content: '开幕' }],
    },
  });
  const activeComments = scan.entries.map((entry) => entry.comment);
  assert(activeComments.some((c) => /单幕纯故事写法模块/.test(c)));
  assert(activeComments.some((c) => /艾尔德兰皇室与圣骑士团/.test(c)));
  assert(activeComments.some((c) => /艾尔鲁斯帝都格局/.test(c)));
  const choiceEntry = Object.values(builtin.entries).find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'script-act-choice',
  );
  assert.match(choiceEntry.content, /鸡毛蒜皮/);
});

test('builtin worldbook includes 希尔 protagonist entry and activates only active save protagonist', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const xiErEntry = Object.values(builtin.entries).find(
    (entry) => entry.comment === '主角设定：希尔',
  );
  assert(xiErEntry, 'builtin-worldbook.json should contain 主角设定：希尔');
  assert.equal(xiErEntry.extensions?.wanxiang?.characterId, 'character-xier');
  assert.equal(xiErEntry.extensions?.wanxiang?.characterCategory, 'protagonist');
  assert.match(xiErEntry.content, /姓名：希尔/);

  const existing = book([
    {
      ...xiErEntry,
      uid: 0,
      content: '姓名：希尔\n\n自定义修改过的人设',
      extensions: { wanxiang: { ...xiErEntry.extensions.wanxiang, userEdited: true } },
    },
    {
      ...newWorldEntry(1),
      comment: '主角设定：旧版主角',
      key: ['character-xier', '旧版主角'],
      content: '姓名：旧版主角',
      extensions: {
        wanxiang: {
          characterId: 'character-xier',
          characterCategory: 'protagonist',
        },
      },
    },
    {
      ...newWorldEntry(2),
      comment: '主角设定：林夜',
      key: ['character-custom-1', '林夜'],
      content: '姓名：林夜',
      extensions: {
        wanxiang: {
          characterId: 'character-custom-1',
          characterCategory: 'protagonist',
        },
      },
    },
  ]);

  const syncedBuiltin = syncBuiltinWorldbook(existing, builtin);
  const protagonists = Object.values(syncedBuiltin.entries).filter(
    (entry) => entry.extensions?.wanxiang?.characterCategory === 'protagonist',
  );
  assert.equal(protagonists.length, 3);
  assert.match(
    protagonists.find((e) => e.comment === '主角设定：希尔').content,
    /自定义修改过的人设/,
  );

  // Save 1: active protagonist is 林夜 (character-custom-1)
  const save1Library = {
    campaign: { protagonistId: 'character-custom-1' },
    characters: [
      {
        id: 'character-custom-1',
        source: 'generated',
        setting: { name: '林夜', worldbook: '姓名：林夜' },
      },
    ],
  };
  syncCharacterWorldEntries(syncedBuiltin, save1Library);
  assert.equal(
    Object.values(syncedBuiltin.entries).find((e) => e.comment === '主角设定：林夜').disable,
    false,
  );
  assert.equal(
    Object.values(syncedBuiltin.entries).find((e) => e.comment === '主角设定：希尔').disable,
    true,
  );
  assert.equal(
    Object.values(syncedBuiltin.entries).find((e) => e.comment === '主角设定：旧版主角').disable,
    true,
  );

  // Save 2: switch to 希尔 (character-xier)
  const save2Library = {
    campaign: { protagonistId: 'character-xier' },
    characters: [
      {
        id: 'character-xier',
        source: 'generated',
        presetGender: 'male',
        setting: { name: '希尔', worldbook: '旧文本' },
      },
    ],
  };
  const save2Result = syncCharacterWorldEntries(syncedBuiltin, save2Library);
  assert.equal(
    Object.values(syncedBuiltin.entries).find((e) => e.comment === '主角设定：希尔').disable,
    false,
  );
  assert.equal(
    Object.values(syncedBuiltin.entries).find((e) => e.comment === '主角设定：林夜').disable,
    true,
  );
  assert.equal(save2Result.libraryDirty, true);
  assert.match(save2Library.characters[0].setting.worldbook, /自定义修改过的人设/);
});

test('bond stories support 3..24 lines, narration parsing, and paired unread indicator clearing', () => {
  const lines12 = [
    '【旁白】午后的阳光透过酒馆长窗落在木桌上，壁炉里的松木噼啪作响。',
    '【对白：user】今天难得清闲，把护臂的扣环也顺便上点油吧。',
    '【旁】她把茶壶轻轻放在桌角，接过擦拭布。',
    '【对白：hero-a】嗯，顺便把上次换下来的旧剑穗也整理好。',
    '【旁白】两人并肩坐在壁炉边慢慢忙碌，大厅里飘着烘烤面包的香气。',
    '【对白：user】听说露台那边晚上风很凉，待会儿给你留一件披风。',
    '【对白：hero-a】谢啦，其实我早就把备用披风挂在门后了。',
    '【旁白】话音刚落，窗外掠过一阵带着麦香的微风。',
    '【对白：user】那正好，等会儿一起去工坊看看新到的磨刀石。',
    '【对白：hero-a】一言为定，这杯红茶喝完就出发。',
    '【旁白】炉火微暖，茶香在安静的午后缓缓散开。',
    '【对白：user】这样平常的下午，偶尔多来几次也不错。',
  ];
  const restored = restoreBondStories([
    {
      id: 'bond-hero-a-hero-protag-C',
      pair: ['hero-protag', 'hero-a'],
      tier: 'C',
      title: '壁炉边的午茶时光',
      lines: lines12,
    },
    {
      id: 'bond-too-long',
      pair: ['hero-protag', 'hero-a'],
      tier: 'B',
      title: '超长无效',
      lines: Array.from({ length: 25 }, (_, i) => `【旁白】第${i + 1}句`),
    },
  ]);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].lines.length, 12);

  const members = new Map([
    ['hero-protag', { id: 'hero-protag', setting: { name: '希尔' } }],
    ['hero-a', { id: 'hero-a', setting: { name: '伊蒂丝' } }],
  ]);
  const dialogues = bondStoryDialogues(restored[0], members, 'hero-protag');
  assert.equal(dialogues[0].speaker, '旁白');
  assert.equal(dialogues[0].text, '午后的阳光透过酒馆长窗落在木桌上，壁炉里的松木噼啪作响。');
  assert.equal(dialogues[1].speaker, '希尔');
  assert.equal(dialogues[2].speaker, '旁白');
  assert.equal(dialogues[2].text, '她把茶壶轻轻放在桌角，接过擦拭布。');
  assert.equal(dialogues[3].speaker, '伊蒂丝');

  const lib = newLibrary();
  storeBondStory(lib, {
    pair: ['hero-protag', 'hero-a'],
    tier: 'C',
    title: '壁炉边的午茶时光',
    lines: lines12,
  });
  assert.equal(hasUnreadBondStories(lib), false);
  addPairAffection(lib, 'hero-protag', 'hero-a', 20);
  assert.equal(hasUnreadBondStories(lib), true);
  assert.equal(hasUnreadBondStories(lib, 'hero-protag'), true);
  assert.equal(hasUnreadBondStories(lib, 'hero-a'), true);
  assert.equal(hasUnreadBondStories(lib, 'other-hero'), false);
  assert.equal(unreadBondStories(lib, 'hero-a').length, 1);

  lib.bondStories[0].read = true;
  assert.equal(hasUnreadBondStories(lib), false);
  assert.equal(hasUnreadBondStories(lib, 'hero-protag'), false);
  assert.equal(hasUnreadBondStories(lib, 'hero-a'), false);
});

test('variable-request and builtin worldbook enforce pure daily detached 500-char bond stories', async () => {
  const bondLinesSchema = VARIABLE_OUTPUT_SCHEMA.properties.bond.anyOf[0].properties.lines;
  assert.equal(bondLinesSchema.minItems, 3);
  assert.equal(bondLinesSchema.maxItems, 24);
  assert.equal(bondLinesSchema.items.maxLength, 400);

  const req = buildVariableRequest(
    {
      mode: 'dungeon',
      markedVictory: true,
      party: [{ id: 'hero-1', name: '希尔' }],
      bondCandidate: { pair: ['hero-1', 'hero-2'], tier: 'C' },
    },
    { maxTokens: 4096 },
    (text) => text.length,
    null,
    tavernPresetFixture(),
    {},
  );
  const systemText = req.messages.map((m) => m.content).join('\n');
  assert.match(systemText, /日常向/);
  assert.match(systemText, /500\s*字/);

  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const varEntry = Object.values(builtin.entries).find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'variable-output',
  );
  assert(varEntry, 'builtin-worldbook.json should contain variable-output entry');
  assert.match(varEntry.content, /日常向/);
  assert.match(varEntry.content, /500\s*字/);
});

test('builtin worldbook includes firmament/wilderness lore, clean monster groups, and handwritten wilderness boss entries', async () => {
  const builtin = JSON.parse(
    await readFile(new URL('../assets/builtin-worldbook.json', import.meta.url), 'utf8'),
  );
  const entries = Object.values(builtin.entries);
  const firmamentEntries = entries.filter((e) => e.extensions?.wanxiang?.firmamentLore);
  const wildernessEntries = entries.filter((e) => e.extensions?.wanxiang?.wildernessLore);
  assert.equal(firmamentEntries.length, 2);
  assert.equal(wildernessEntries.length, 2);

  const houndGroup = entries.find((e) => e.extensions?.wanxiang?.monsterGroupId === 'hound-beast');
  const plantGroup = entries.find((e) => e.extensions?.wanxiang?.monsterGroupId === 'plant');
  const casterGroup = entries.find(
    (e) => e.extensions?.wanxiang?.monsterGroupId === 'humanoid-caster',
  );
  assert(houndGroup?.extensions?.wanxiang?.monsterIds?.includes('wildernessBrambleBoar'));
  assert(!plantGroup?.extensions?.wanxiang?.monsterIds?.includes('wildernessBrambleBoar'));
  assert.match(casterGroup?.content || '', /依托阵地施法/);
  assert(!JSON.stringify(builtin).includes('旷野换皮'));

  for (const id of [
    'wildernessWindwolfMatriarch',
    'wildernessSkybannerGriffin',
    'wildernessCairnTitan',
    'wildernessMeadowSovereign',
    'wildernessSunroadCenturion',
    'reliclightPatroller',
  ]) {
    const entry = entries.find((e) => e.extensions?.wanxiang?.monsterId === id);
    assert(
      entry && entry.content.includes('外形：') && entry.content.includes('行动方式：'),
      `missing handwritten lore for ${id}`,
    );
  }
});

test('a legacy player ID shared with a different worldbook persona keeps its own lore', () => {
  const id = 'character-legacy-player';
  const catalog = book([
    {
      ...newWorldEntry(0),
      comment: '主角设定：希尔',
      content: '姓名：希尔',
      extensions: { wanxiang: { characterId: id, characterCategory: 'protagonist' } },
    },
  ]);
  const player = {
    id,
    source: 'generated',
    setting: { name: '伊蒂丝', worldbook: '姓名：伊蒂丝' },
  };
  const saved = structuredClone(player);
  syncCharacterWorldEntries(catalog, { campaign: { protagonistId: id }, characters: [player] });
  assert.deepEqual(player, saved);
  assert.equal(catalog.entries[0].disable, true);
  assert.equal(
    Object.values(catalog.entries).find((entry) => !entry.disable).content,
    saved.setting.worldbook,
  );
});
