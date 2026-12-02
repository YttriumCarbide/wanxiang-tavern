import { GAL_NPC_PORTRAITS } from './content/gal-npc-portraits.js';

// Public dialogue suffixes and their reading pace. No model-supplied animation values are used.
const GAL_EMOTIONS = Object.freeze({
  hop: 11,
  'hop:alert': 11,
  'hop:note': 11,
  shake: 11,
  sweat: 36,
  lean: 20,
  back: 20,
  nod: 20,
  sway: 36,
  question: 36,
});

export function galEmotionTag(value) {
  return typeof value === 'string' && Object.hasOwn(GAL_EMOTIONS, value) ? value : '';
}

export function galTypingDelay(emotion, character = '', next = '') {
  const delay = GAL_EMOTIONS[galEmotionTag(emotion)] ?? 20;
  const pause = /[，,、—–]/u;
  return delay === 36 && pause.test(character) && !pause.test(next) ? delay + 300 : delay;
}

/** Lightweight prose markers; the stored story remains complete, readable text. */
export function galRequestInput(kind, input) {
  if (!['script', 'chat', 'quick-chat'].includes(kind)) return input;
  return { ...input, presentationMode: 'gal' };
}

const GAL_STAGE_TAG =
  /【(旁白|旁|清场|清|(?:对白|登场|登|退场|退)[:：][^】\n]{1,80}|@[^】\n]{1,80})】/gu;

function cleanGalMarkup(source) {
  return String(source || '')
    .replace(/<br\s*\/?\s*>|<\/(?:p|div)>/giu, '\n')
    .replace(/<\/?(?:p|div|span|em|strong|b|i|small)\b[^>]*>/giu, '');
}

/** Remove stage markers from prose fields such as prologues, epilogues and battle lines. */
export function stripGalTags(source) {
  return cleanGalMarkup(source)
    .replace(GAL_STAGE_TAG, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function galSpeakerParts(value, allowEmotion) {
  const [identity, ...suffixes] = String(value || '')
    .split(/[|｜]/u)
    .map((part) => part.trim());
  const portrait = /^npc[:：]/u.test(identity) && Object.hasOwn(GAL_NPC_PORTRAITS, suffixes[0]);
  const emotionSlot = portrait ? 1 : 0;
  const emotion =
    allowEmotion && suffixes.length === emotionSlot + 1 ? galEmotionTag(suffixes[emotionSlot]) : '';
  return {
    speaker: portrait ? `${identity}|${suffixes[0]}` : identity,
    ...(emotion ? { emotion } : {}),
  };
}

export function parseGalText(source, defaultSpeaker = '') {
  const text = cleanGalMarkup(source);
  const pattern = new RegExp(GAL_STAGE_TAG.source, 'gu');
  const beats = [];
  let cursor = 0;
  let kind = defaultSpeaker ? 'dialogue' : 'narration';
  let identity = galSpeakerParts(defaultSpeaker, Boolean(defaultSpeaker));
  function append(end) {
    const content = text.slice(cursor, end).trim();
    if (!content) return;
    beats.push({ type: kind, ...identity, text: content });
    // Stage cues can interrupt a line, but only its first text beat owns the reaction.
    if (identity.emotion) identity = { speaker: identity.speaker };
  }
  for (const match of text.matchAll(pattern)) {
    append(match.index);
    const token = match[1];
    cursor = match.index + match[0].length;
    if (token.startsWith('@')) {
      const spec = token.slice(1).trim();
      if (spec === '旁' || spec === '旁白') {
        kind = 'narration';
        identity = { speaker: '' };
        continue;
      }
      if (/^[|｜]/u.test(spec)) {
        const emotion = galEmotionTag(spec.slice(1).trim());
        if (kind === 'dialogue' && identity.speaker) {
          identity = { speaker: identity.speaker, ...(emotion ? { emotion } : {}) };
        }
        continue;
      }
      identity = galSpeakerParts(spec, true);
      kind = identity.speaker ? 'dialogue' : 'narration';
      continue;
    }
    const delimiter = token.search(/[:：]/u);
    const label = delimiter < 0 ? token : token.slice(0, delimiter);
    const id = delimiter < 0 ? '' : token.slice(delimiter + 1);
    if (label === '旁白' || label === '旁') {
      kind = 'narration';
      identity = { speaker: '' };
    } else if (label === '对白') {
      identity = galSpeakerParts(id, true);
      kind = identity.speaker ? 'dialogue' : 'narration';
    } else {
      const cue = galSpeakerParts(id, false);
      beats.push({
        type:
          label === '清场' || label === '清'
            ? 'clear'
            : label === '登场' || label === '登'
              ? 'enter'
              : 'exit',
        ...cue,
        text: '',
      });
    }
  }
  append(text.length);
  return beats;
}

/** Only authored dialogue has a known speaker: separate its quoted speech from stage narration. */
export function authoredGalContent(content, defaultSpeaker = '伊蒂丝') {
  return content.flatMap((source) => {
    const line = typeof source === 'string' ? { speaker: defaultSpeaker, text: source } : source;
    if (
      line.levelUp ||
      line.keepQuotes ||
      ['旁白', 'narrator'].includes(line.speaker) ||
      !/“[^”]+”/u.test(line.text)
    )
      return [line];
    const parts = [];
    let cursor = 0;
    for (const match of line.text.matchAll(/“([^”]+)”/gu)) {
      const narration = line.text.slice(cursor, match.index).trim();
      if (narration) parts.push({ speaker: '旁白', text: narration });
      parts.push({ ...line, text: match[1] });
      cursor = match.index + match[0].length;
    }
    if (line.text.slice(cursor).trim())
      parts.push({ speaker: '旁白', text: line.text.slice(cursor).trim() });
    return parts;
  });
}

/** Prefer one or two complete sentences; retain punctuation and the original text exactly. */
function pacedPageEnd(characters, limit) {
  let sentenceEnd = 0;
  let sentences = 0;
  for (let index = 0; index < limit; index++) {
    const character = characters[index];
    if (character === '\n') return index + 1;
    const period =
      character === '.' &&
      (!characters[index + 1] || /[\s”’"」』）)]/u.test(characters[index + 1]));
    if (!period && !/[。！？!?；;…]/u.test(character)) continue;
    let end = index + 1;
    while (end < characters.length && /[。！？!?；;….”’"」』）》】)]/u.test(characters[end])) end++;
    if (end > limit) break;
    sentenceEnd = end;
    sentences++;
    if (sentences === 2) return end;
    index = end - 1;
  }
  if (sentenceEnd) return sentenceEnd;
  if (limit === characters.length) return limit;
  for (let index = limit - 1; index >= Math.floor(limit * 0.45); index--)
    if (/[，,、：:\s]/u.test(characters[index])) return index + 1;
  let end = limit;
  while (end > 1 && /[，,。！？!?；;、：:….”’"」』）》】)]/u.test(characters[end])) end--;
  while (end > 1 && /[“‘"「『（(《【]/u.test(characters[end - 1])) end--;
  return end;
}

export function paginateGalBeat(beat, capacity = 140) {
  if (!beat.text) return [beat];
  const result = [];
  let remaining = Array.from(beat.text);
  const compact = capacity <= 80;
  const pageLimit = Math.min(
    capacity,
    beat.type === 'dialogue' ? (compact ? 48 : 64) : compact ? 60 : 80,
  );
  while (remaining.length) {
    let end = 0;
    let lines = 1;
    let column = 0;
    const columns = Math.ceil(capacity / 3);
    while (end < remaining.length && end < pageLimit) {
      if (remaining[end] === '\n') {
        lines++;
        column = 0;
      } else if (++column > columns) {
        lines++;
        column = 1;
      }
      if (lines > 3) break;
      end++;
    }
    end = Math.max(1, end);
    end = pacedPageEnd(remaining, end);
    result.push({ ...beat, text: remaining.slice(0, end).join('') });
    remaining = remaining.slice(end);
  }
  return result;
}

export function readableGalText(source, actors = [], protagonistId) {
  if (!new RegExp(GAL_STAGE_TAG.source, 'u').test(source)) return source;
  return parseGalText(source)
    .filter((beat) => beat.text)
    .map((beat) =>
      beat.type === 'dialogue'
        ? `${resolveGalActor(beat.speaker, actors, protagonistId)?.name || beat.speaker}：${beat.text}`
        : beat.text,
    )
    .join('\n\n');
}

export function resolveGalActor(speaker, actors, protagonistId) {
  const identity = String(speaker || '')
    .split(/[|｜]/u)[0]
    .trim()
    .replace(/\s*·\s*Lv\.\d+$/u, '')
    .replace(/^npc[:：]/u, '');
  if (!identity || ['旁白', '旁', 'narrator'].includes(identity)) return null;
  if (['user', 'player', '<user>', '主角', '玩家', '你'].includes(identity))
    return (
      actors.find((actor) => actor.id === protagonistId) || { id: 'user', name: '你', user: true }
    );
  const matches = actors.filter(
    (actor) =>
      actor.id === identity ||
      actor.id === `npc:${identity}` ||
      actor.name === identity ||
      actor.aliases?.includes(identity),
  );
  return matches.length === 1 ? matches[0] : { id: identity, name: identity };
}

/** Bind each NPC once per reply to a whitelisted asset; known party portraits always win. */
export function galActorsForBeats(actors, beats) {
  const cast = actors.map((actor) => ({ ...actor }));
  const assigned = new Set();
  for (const beat of beats) {
    if (!['dialogue', 'enter'].includes(beat.type) || !/^npc[:：]/u.test(beat.speaker)) continue;
    const actor = resolveGalActor(beat.speaker, cast);
    const existing = cast.find((entry) => entry.id === actor.id);
    if (existing && !existing.npc) continue;
    const portrait = beat.speaker.split('|')[1]?.trim();
    if (existing && (!Object.hasOwn(GAL_NPC_PORTRAITS, portrait) || assigned.has(actor.id)))
      continue;
    const selected = Object.hasOwn(GAL_NPC_PORTRAITS, portrait);
    const npc = existing || { ...actor, npc: true, fullSprite: true };
    npc.sprite = selected ? GAL_NPC_PORTRAITS[portrait] : GAL_NPC_PORTRAITS.shadowMan;
    if (!existing) cast.push(npc);
    if (selected) assigned.add(actor.id);
  }
  return cast;
}

/** A speaker enters on their first line; narration dims but never invents an exit. */
export function nextGalStage(stage, beat, actor) {
  if (beat.type === 'clear') return [];
  if (beat.type === 'exit')
    return stage.filter((entry) => entry !== actor?.id && entry !== beat.speaker);
  if (!['dialogue', 'enter'].includes(beat.type) || !actor?.sprite || actor.user) return [...stage];
  if (stage.includes(actor.id)) return [...stage];
  return [...stage.slice(-1), actor.id];
}

/** Selection order owns two portrait slots; a missing sprite leaves its slot empty. */
export function selectedGalStage(ids, actors, protagonistId) {
  return ids
    .slice(0, 2)
    .map((id) => resolveGalActor(id, actors, protagonistId))
    .filter((actor) => actor?.sprite && !actor.user)
    .map((actor) => actor.id);
}
