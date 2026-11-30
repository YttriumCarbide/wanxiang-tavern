import test from 'node:test';
import assert from 'node:assert/strict';
import * as memory from '../src/memory.js';
import {
  dungeonMemoryText,
  gameTime,
  journeyContinuity,
  journeyMemories,
  memoryChat,
  memoryHash,
  memoryHistory,
  previousDungeonMemory,
  scriptMemory,
  withInvitationMemories,
} from '../src/memory.js';
import { chatInput } from '../src/ai/pipeline/chat-request.js';
import { journeyMemoryBook } from '../src/ai/journey-memory-worldbook.js';
import { scanWorldbooks } from '../src/ai/worldbook-scan.js';
import { newLibrary, restoreLibrary } from '../src/ai/library.js';

test('completed dungeon summaries replace split Gal originals in history projections', () => {
  const record = {
    runId: 'split-gal',
    title: '五节点记录',
    complete: true,
    lines: [
      { speaker: '旁白', encounter: 0, text: '原文第一小段。' },
      { speaker: '伊蒂丝', encounter: 0, text: '原文第二小段。' },
    ],
  };
  record.summary = {
    text: '只发送这一份总结。',
    sourceHash: memoryHash(dungeonMemoryText(record)),
  };
  const library = { history: [record] };
  const book = {
    schemaVersion: 5,
    runId: record.runId,
    story: ['【旁白】原文第一小段。【对白:伊蒂丝】原文第二小段。', '其他原文'],
  };
  const historyProjections = () => [
    previousDungeonMemory(library),
    scriptMemory(library, book),
    JSON.stringify(memoryHistory(library, [record])),
  ];
  for (const projection of historyProjections()) {
    assert(projection.includes(record.summary.text));
    assert(!projection.includes('原文'));
  }
  record.lines[0].text = '编辑后的全文';
  book.story[0] = book.story[0].replace('原文第一小段。', record.lines[0].text);
  for (const projection of historyProjections()) {
    assert(projection.includes(record.lines[0].text));
    assert(!projection.includes(record.summary.text));
  }
});

test('journey continuity uses the newest ten completed records and preserves dates', () => {
  const library = newLibrary();
  library.history = Array.from({ length: 12 }, (_, index) => ({
    runId: 'layer-' + index,
    title: '层 ' + index,
    adventureVersion: 1,
    complete: true,
    finishedAt: index * 2,
    gameTime: '第 2 天 · 中午',
    lines: [{ text: '实际经过 ' + index }],
  }));
  for (const record of library.history)
    record.summary = {
      text: '简短摘要',
      sourceHash: memoryHash(dungeonMemoryText(record)),
    };
  library.journeyActivities.push({
    kind: 'service',
    title: '营业完成',
    finishedAt: 9,
    gameTime: '第 2 天 · 中午',
  });
  const continuity = journeyContinuity(library);
  const records = continuity.filter((entry) => entry.id);
  assert.equal(records.length, 10);
  assert.equal(records[0].id, 'dungeon:layer-2');
  assert.equal(records[0].gameTime, '第 2 天 · 中午');
  assert.equal(records[0].text, '简短摘要');
  assert.equal(continuity[3].kind, 'service');
  assert.equal(journeyMemories(library).length, 12);
});

test('a completed overland story keeps full history until its variable summary is stored', () => {
  const library = newLibrary();
  const record = {
    runId: 'bridge-trip',
    kind: 'overland',
    title: '桥边的约定',
    complete: true,
    place: '旧石桥',
    people: ['伊蒂丝'],
    finishedAt: 10,
    lines: [{ speaker: '旁白', text: '伊蒂丝在旧石桥拾到残页，约定明天归还。' }],
  };
  library.history.push(record);
  assert.equal(journeyMemories(library)[0].recent, true);
  const keywords = ['旧石桥', '伊蒂丝', '拾到残页', '残页', '明天归还'];
  record.summary = {
    text: '伊蒂丝约好归还残页。',
    keywords,
    sourceHash: memoryHash(dungeonMemoryText(record)),
  };
  const saved = restoreLibrary(JSON.parse(JSON.stringify(library)));
  const memories = journeyMemories(saved);
  const book = journeyMemoryBook({ journeyMemories: memories });
  const [entry] = Object.values(book.entries);
  assert.deepEqual(entry.key, ['overland:bridge-trip', ...keywords]);
  const scan = (text) =>
    scanWorldbooks({
      books: [book],
      settings: {},
      countTokens: (value) => value.length,
      context: { kind: 'chat', messages: [{ role: 'user', content: text }] },
    }).entries;
  assert.equal(scan('天气怎样？').length, 0);
  assert.match(scan('还记得旧石桥吗？')[0].content, /约好归还残页/u);
});

test('invitation variables provide per-character history without changing original transcripts', () => {
  const library = newLibrary();
  const transcript = '莉贝特打开琴盒。\n玩家：我在这里听。\n莉贝特拉完一段旋律。';
  const record = {
    id: 'tea',
    member: 'official-libet',
    title: '在广场试奏',
    text: transcript,
    recap: '莉贝特在广场试奏。',
    place: 'table',
    person: 'official-libet',
    finishedAt: 10,
  };
  record.summary = { text: '莉贝特在广场试奏。', sourceHash: memoryHash(transcript) };
  library.invitationHistory.push(record);
  const libet = { id: 'official-libet', name: '莉贝特', worldbook: '琴手' };
  const edith = { id: 'official-edith', name: '伊蒂丝', worldbook: '同行者' };
  const payload = { place: 'table', selected: [edith.id], characters: [libet, edith] };
  const input = (owner, text) =>
    chatInput('chat', withInvitationMemories('chat', { ...payload, text }, owner));
  assert.match(input(library, '莉贝特也来吗？').characters[0].invitationMemory, /广场试奏/);
  assert(!input(library, '今天聊点别的。').characters.some((member) => member.invitationMemory));
  const loaded = restoreLibrary(JSON.parse(JSON.stringify(library)));
  assert.equal(loaded.invitationHistory[0].text, transcript);
  assert.match(input(loaded, '莉贝特也来吗？').characters[0].invitationMemory, /广场试奏/);
  assert.equal(journeyMemories(loaded)[0].text, '莉贝特在广场试奏。');
  const [partyMember] = withInvitationMemories('script', { party: [libet] }, loaded).party;
  assert.match(partyMember.invitationMemory, /广场试奏/);
  assert.equal(libet.invitationMemory, undefined);
});

test('legacy chat summaries are read-only history; no new chat-summary generator remains', () => {
  const library = newLibrary();
  const player = { id: 'p', role: 'user', content: '我给潘多拉倒水，并答应明天再来。' };
  const reply = { id: 'a', role: 'assistant', content: '潘多拉接过水杯。' };
  reply.turnSummary = {
    text: '潘多拉接过水杯，双方约好明天再见。',
    sourceHash: memoryHash('玩家：' + player.content + '\n\nAI回应：' + reply.content),
  };
  library.tavernChat = [player, reply];
  const restored = restoreLibrary(JSON.parse(JSON.stringify(library)));
  assert.deepEqual(memoryChat(restored.tavernChat), [
    { role: 'assistant', content: '【已确认对话摘要】潘多拉接过水杯，双方约好明天再见。' },
  ]);
  assert.equal(typeof memory.pendingMemories, 'undefined');
  assert.equal(typeof memory.pendingAdventureMemories, 'undefined');
  assert.equal(typeof memory.applyMemorySummaries, 'undefined');
  restored.tavernChat[1].content = '潘多拉放下水杯。';
  assert.deepEqual(
    memoryChat(restored.tavernChat).map(({ role, content }) => ({ role, content })),
    [
      { role: 'user', content: player.content },
      { role: 'assistant', content: '潘多拉放下水杯。' },
    ],
  );
});

test('legacy per-turn summaries only apply to adjacent complete pairs', () => {
  const messages = [
    { role: 'assistant', content: '独立开场' },
    { role: 'user', content: '未获得回应' },
    { role: 'system', content: '换了位置', divider: true },
    { role: 'assistant', content: '另一处的开场' },
    { role: 'user', content: '你好' },
    { role: 'assistant', content: '欢迎回来' },
    { role: 'user', content: '尚未回复的草稿' },
  ];
  messages[5].turnSummary = {
    text: '双方互相问候',
    sourceHash: memoryHash('玩家：你好\n\nAI回应：欢迎回来'),
  };
  const history = memoryChat(messages);
  assert.equal(history.length, 6);
  assert(history.some((message) => message.content === '【已确认对话摘要】双方互相问候'));
  messages[5].content = '新的回答';
  const edited = memoryChat(messages);
  assert.equal(edited.length, 7);
  assert(edited.some((message) => message.content === '新的回答'));
});

test('gameTime formats daily snapshots using the 1463-08-24 calendar datum', () => {
  assert.equal(gameTime({ day: 1, period: 0 }), '1463年8月24日 · 上午');
  assert.equal(gameTime({ day: 27, period: 1 }), '1463年9月19日 · 中午');
  assert.equal(gameTime(null), '');
});
