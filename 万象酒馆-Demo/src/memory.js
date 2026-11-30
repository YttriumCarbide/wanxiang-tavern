import { scriptProse } from './chat.js';
import { dailyDateTimeText } from './daily.js';

export function isTestScriptRecord(entry) {
  return Boolean(
    entry &&
    (entry.testScript === true ||
      entry.title === '旅途测试' ||
      entry.title === '战斗测试' ||
      entry.exploration?.quickTestBoss === true),
  );
}

export function purgeScriptFromLibrary(library, book) {
  if (!library || !book) return;
  if (Array.isArray(library.history)) {
    library.history = library.history.filter(
      (record) => record.runId !== book.runId && (!book.id || record.scriptId !== book.id),
    );
  }
  if (Array.isArray(library.scripts) && book.id) {
    library.scripts = library.scripts.filter((entry) => entry.id !== book.id);
  }
  if (book.id && library.prepared === book.id) {
    library.prepared = null;
  }
}

export function gameTime(daily) {
  return dailyDateTimeText(daily);
}

export function recordJourneyActivity(library, kind, title) {
  (library.journeyActivities ||= []).push({
    kind,
    title,
    gameTime: gameTime(library.daily),
    finishedAt: Date.now(),
  });
  library.journeyActivities = library.journeyActivities.slice(-100);
}

/** Summaries are derived context only; original messages and confirmed events remain intact. */
export function memoryHash(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length}:${hash >>> 0}`;
}

export function restoredSummary(value, original) {
  if (
    !value ||
    typeof value.text !== 'string' ||
    !value.text.trim() ||
    value.text.length > 12000 ||
    value.sourceHash !== memoryHash(original)
  )
    return null;
  return {
    text: value.text,
    sourceHash: value.sourceHash,
    ...(Array.isArray(value.keywords) ? { keywords: memoryKeywords(value.keywords) } : {}),
  };
}

export function memoryKeywords(value) {
  return Array.from({ length: 5 }, (_, index) =>
    typeof value?.[index] === 'string' ? value[index].trim().slice(0, 60) : '',
  );
}

export function tavernPrelude(library) {
  return (library.tavernChat || []).flatMap((message, index) => {
    if (message.divider || message.outing || message.journeyArchived || message.role === 'system')
      return [];
    return [
      {
        id: message.id || `legacy-${index}-${memoryHash(message.content)}`,
        role: message.role,
        content: message.content,
        speakerName: message.speakerName,
      },
    ];
  });
}

export function archiveTavernPrelude(library, prelude, archive = true) {
  const ids = new Set((prelude || []).map((message) => message.id));
  for (const [index, message] of (library.tavernChat || []).entries()) {
    if (archive && ids.has(message.id || `legacy-${index}-${memoryHash(message.content)}`))
      message.journeyArchived = true;
  }
  return (prelude || []).map((message) => ({
    speaker: message.role === 'user' ? '玩家（酒馆）' : message.speakerName || '旁白（酒馆）',
    text: message.content,
    stage: 'tavern-prelude',
    encounter: 0,
  }));
}

export function memoryText(original, summary) {
  const valid = restoredSummary(summary, original);
  return valid ? `【已确认摘要】${valid.text}` : original;
}

export function conversationText(player, reply) {
  return `玩家：${player.content}\n\n${reply.speakerName || 'AI回应'}：${reply.content}`;
}

export function dungeonMemoryText(record) {
  return (record.lines || [])
    .map((line) => `${line.speaker || '旁白'}：${line.text || ''}`)
    .join('\n\n');
}

export function restoreInvitationHistory(raw) {
  const records = new Map();
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (
      typeof entry?.id !== 'string' ||
      !entry.id ||
      entry.id.length > 100 ||
      typeof entry.member !== 'string' ||
      !entry.member ||
      entry.member.length > 100 ||
      typeof entry.text !== 'string' ||
      !entry.text.trim()
    )
      continue;
    const summary = restoredSummary(entry.summary, entry.text);
    records.set(entry.id, {
      id: entry.id,
      member: entry.member,
      title: String(entry.title || '一次约见').slice(0, 70),
      text: entry.text,
      recap: typeof entry.recap === 'string' ? entry.recap : '',
      ...(typeof entry.place === 'string' ? { place: entry.place } : {}),
      ...(typeof entry.person === 'string' ? { person: entry.person } : {}),
      ...(Number.isFinite(entry.finishedAt) ? { finishedAt: entry.finishedAt } : {}),
      ...(typeof entry.gameTime === 'string' ? { gameTime: entry.gameTime.slice(0, 60) } : {}),
      ...(summary ? { summary } : {}),
    });
  }
  return [...records.values()];
}

export const INVITATION_CONTEXT_LIMIT = 6000;

export function withInvitationMemories(kind, input, library) {
  const history = library?.invitationHistory;
  if (!history?.length || !['script', 'chat', 'quick-chat'].includes(kind)) return input;
  const key = kind === 'script' ? 'party' : 'characters';
  if (!Array.isArray(input?.[key])) return input;
  return {
    ...input,
    [key]: input[key].map((member) => {
      const lines = [];
      let available = INVITATION_CONTEXT_LIMIT;
      for (let index = history.length - 1; index >= 0 && available > 100; index--) {
        const entry = history[index];
        if (entry.member !== member?.id) continue;
        const text = restoredSummary(entry.summary, entry.text)?.text || entry.recap || entry.text;
        const line = `《${entry.title}》\n${text}`;
        const length = Math.min(1600, available - 2);
        lines.unshift(line.length > length ? line.slice(0, length - 1) + '…' : line);
        available -= lines[0].length + 2;
      }
      return lines.length ? { ...member, invitationMemory: lines.join('\n\n') } : member;
    }),
  };
}

function isConversation(player, reply) {
  return (
    player?.role === 'user' &&
    reply?.role === 'assistant' &&
    !player.divider &&
    !reply.divider &&
    typeof player.content === 'string' &&
    typeof reply.content === 'string' &&
    !!player.content.trim() &&
    !!reply.content.trim()
  );
}

function journeySources(library) {
  const sources = [];
  for (const [recordIndex, record] of (library?.history || []).entries()) {
    if (isTestScriptRecord(record) || record.failed === true) continue;
    sources.push({
      id: `${['overland', 'quest'].includes(record.kind) ? record.kind : 'dungeon'}:${record.runId || recordIndex}`,
      kind: ['overland', 'quest'].includes(record.kind) ? record.kind : 'dungeon',
      label: record.title || '副本经历',
      ...(record.place ? { place: record.place } : {}),
      ...(record.people?.length ? { people: record.people } : {}),
      ...(record.gameTime ? { gameTime: record.gameTime } : {}),
      text: dungeonMemoryText(record),
      target: record,
    });
  }
  for (const [index, record] of (library?.invitationHistory || []).entries()) {
    sources.push({
      id: `invitation:${record.id || index}`,
      kind: 'invitation',
      label: record.title || '一次约见',
      ...(record.gameTime ? { gameTime: record.gameTime } : {}),
      text: record.text,
      target: record,
    });
  }
  return sources.filter((item) => typeof item.text === 'string' && item.text.trim());
}

export function journeyMemories(library) {
  if (!library) return [];
  const sources = journeySources(library).filter(
    (item) =>
      item.kind === 'invitation' ||
      ['overland', 'quest'].includes(item.kind) ||
      (item.kind === 'dungeon' && item.target.complete),
  );
  sources.sort((a, b) => (a.target.finishedAt || 0) - (b.target.finishedAt || 0));
  const recent = new Set(sources.slice(-10).map((item) => item.id));
  return sources.flatMap((item) => {
    const summary = restoredSummary(item.target.summary, item.text);
    if (!summary && !recent.has(item.id)) return [];
    return [
      {
        id: item.id,
        title: item.label,
        text: summary?.text || item.text,
        finishedAt: item.target.finishedAt || 0,
        ...(item.gameTime ? { gameTime: item.gameTime } : {}),
        ...(recent.has(item.id) ? { recent: true } : {}),
        ...(summary ? { summarized: true } : {}),
        ...(summary
          ? {
              keywords:
                summary.keywords ||
                [item.place, ...(item.people || []), item.label].filter(Boolean),
            }
          : {}),
      },
    ];
  });
}

export function journeyContinuity(library, records = journeyMemories(library)) {
  const recent = records.filter((record) => record.recent);
  const since = recent[0]?.finishedAt ?? 0;
  return [
    ...recent.map(({ id, title, text, gameTime, finishedAt, summarized }) => ({
      id,
      title,
      text,
      gameTime,
      finishedAt,
      summarized: Boolean(summarized),
    })),
    ...(library?.journeyActivities || []).filter((entry) => entry.finishedAt >= since).slice(-30),
  ]
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .map(({ finishedAt: _time, ...entry }) => entry);
}

export function journeyContinuityMessage(input) {
  if (!Array.isArray(input?.journeyContinuity) || !input.journeyContinuity.length) return [];
  return [
    {
      role: 'system',
      content:
        '【已发生的经历，按时间顺序】以下内容是已发生的历史事实，仅供保持文风一致、人物关系延续与大体因果连贯。创作新剧情时严禁模仿或复刻上文的桥段结构、开场方式与遇敌套路（如避免机械重复“男主进入秘境/道路→小怪冒出来拦路”等上文模式）。\n' +
        JSON.stringify(input.journeyContinuity.slice(-40)),
    },
  ];
}

export function memoryChat(messages) {
  const history = [];
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index];
    const reply = messages[index + 1];
    const summary = isConversation(message, reply)
      ? restoredSummary(reply.turnSummary, conversationText(message, reply))
      : null;
    if (summary) {
      history.push({ role: 'assistant', content: `【已确认对话摘要】${summary.text}` });
      index++;
    } else
      history.push({ role: message.role, content: memoryText(message.content, message.summary) });
  }
  return history;
}

/** Route history contains copies of confirmed lines; match both speaker and original text. */
export function memoryHistory(library, records) {
  const neededTexts = new Set();
  for (const record of records) {
    for (const line of record.confirmedEvents || record.lines || []) {
      if (!line.summary) neededTexts.add(line.text);
    }
  }
  const summaries = new Map();
  for (const record of library.history || []) {
    for (const line of record.lines || []) {
      if (neededTexts.has(line.text) && restoredSummary(line.summary, line.text))
        summaries.set(JSON.stringify([line.speaker, line.text]), line.summary);
    }
  }
  return records.map((record) => {
    const original = (library.history || []).find((entry) =>
      record.runId
        ? entry.runId === record.runId
        : entry.title === record.title &&
          dungeonMemoryText(entry) ===
            dungeonMemoryText({ lines: record.confirmedEvents || record.lines }),
    );
    const summary = original && restoredSummary(original.summary, dungeonMemoryText(original));
    return {
      title: record.title,
      ...(record.setting ? { setting: record.setting } : {}),
      confirmedEvents: summary
        ? [{ speaker: '副本记忆', text: `【已确认副本摘要】${summary.text}` }]
        : (record.confirmedEvents || record.lines || []).map((line) => ({
            speaker: line.speaker,
            text: memoryText(
              line.text,
              line.summary || summaries.get(JSON.stringify([line.speaker, line.text])),
            ),
            ...(Number.isInteger(line.encounter) ? { encounter: line.encounter } : {}),
            ...(line.stage ? { stage: line.stage } : {}),
          })),
      unresolvedHook: record.unresolvedHook || (record.complete ? record.nextHook : null),
    };
  });
}

export function previousDungeonMemory(library) {
  const record = library.history?.at(-1);
  if (!record) return '';
  const summary = restoredSummary(record.summary, dungeonMemoryText(record));
  if (summary) return `${record.title}\n\n【已确认副本摘要】${summary.text}`;
  return [
    record.title,
    ...(record.lines || [])
      .filter((line) => line.stage !== 'combat')
      .map((line) => `${line.speaker || '旁白'}：${memoryText(line.text, line.summary)}`),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function scriptMemory(library, book) {
  const record = library.history?.find((item) => item.runId === book.runId);
  const summary = record && restoredSummary(record.summary, dungeonMemoryText(record));
  if (summary) {
    if (record.complete) return `【已确认副本摘要】${summary.text}`;
    const confirmed = new Set((record.lines || []).map((line) => line.text));
    const reached = new Set((record.lines || []).map((line) => line.encounter));
    let included = false;
    return scriptProse(book, (text, index) => {
      if (!confirmed.has(text) && !(book.schemaVersion >= 3 && reached.has(index))) return text;
      if (included) return '';
      included = true;
      return `【已确认副本摘要】${summary.text}`;
    });
  }
  const summaries = new Map((record?.lines || []).map((line) => [line.text, line.summary]));
  return scriptProse(book, (text) => memoryText(text, summaries.get(text)));
}
