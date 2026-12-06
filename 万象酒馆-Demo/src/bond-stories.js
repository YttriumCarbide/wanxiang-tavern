import {
  affectionRank,
  affectionThreshold,
  bondTierLevel,
  relationshipBetween,
} from './relationships.js';

export function restoreBondStories(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (story) =>
        story &&
        typeof story.id === 'string' &&
        Array.isArray(story.pair) &&
        story.pair.length === 2 &&
        story.pair.every((id) => typeof id === 'string') &&
        ['C', 'B', 'A'].includes(story.tier) &&
        typeof story.title === 'string' &&
        Array.isArray(story.lines) &&
        story.lines.length >= 3 &&
        story.lines.length <= 24 &&
        story.lines.every((line) => typeof line === 'string'),
    )
    .slice(-500);
}

export function bondStoryId(pair, tier) {
  return `bond-${[...pair].sort().join('-')}-${tier}`;
}

export function nextBondCandidate(library, preferredIds = [], excludedPairs = []) {
  const members = new Map((library.characters || []).map((entry) => [entry.id, entry]));
  const protagonist = library.campaign?.protagonistId;
  const preferred = new Set(preferredIds || []);
  const stories = restoreBondStories(library.bondStories);
  const pairs = [];
  const excluded = new Set(
    excludedPairs.map(({ pair }) => (pair?.length === 2 ? [...pair].sort().join('::') : '')),
  );
  const ids = [...members.keys()];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const pair = [ids[i], ids[j]];
      if (excluded.has([...pair].sort().join('::'))) continue;
      const relation = relationshipBetween(library, pair[0], pair[1]);
      const owned = new Set(
        stories
          .filter((story) => pair.every((id) => story.pair.includes(id)))
          .map((story) => story.tier),
      );
      const tier = ['C', 'B', 'A'].find((candidate) => !owned.has(candidate));
      if (!tier) continue;
      const tierLevel = bondTierLevel(tier);
      const unlockPoints = Array.from({ length: tierLevel }, (_, level) =>
        affectionThreshold(level),
      ).reduce((total, points) => total + points, 0);
      pairs.push({
        pair,
        tier,
        distance: Math.max(0, unlockPoints - (relation.affection || 0)),
        relevant: pair.every((id) => preferred.has(id)),
        protagonistPair: pair.includes(protagonist),
      });
    }
  }
  pairs.sort(
    (a, b) =>
      Number(b.relevant) - Number(a.relevant) ||
      a.distance - b.distance ||
      Number(b.protagonistPair) - Number(a.protagonistPair) ||
      a.pair.join('::').localeCompare(b.pair.join('::')),
  );
  return pairs[0] || null;
}

export function bondStoryDialogues(story, members, protagonistId) {
  return story.lines.map((line, index) => {
    const narration = /^【(?:旁白|旁)[：:]?\s*】/.exec(line);
    if (narration) {
      return { speaker: '旁白', text: line.slice(narration[0].length) };
    }
    const tagged = /^【对白[：:]([^】]+)】/.exec(line);
    const rawTag = tagged ? tagged[1].trim() : '';
    const speakerId = tagged
      ? ['user', 'player'].includes(rawTag)
        ? protagonistId || story.pair[0]
        : rawTag
      : story.pair[index % 2];
    const byId = members.get(speakerId)?.setting?.name;
    const byName =
      !byId && rawTag
        ? [...members.values()].find((entry) => entry?.setting?.name === rawTag)?.setting?.name
        : null;
    const speaker = byId || byName || '旁白';
    return { speaker, text: tagged ? line.slice(tagged[0].length) : line };
  });
}

export function storeBondStory(library, story) {
  if (!story) return null;
  const id = bondStoryId(story.pair, story.tier);
  library.bondStories = restoreBondStories(library.bondStories);
  const existing = library.bondStories.find((entry) => entry.id === id);
  const next = { id, ...structuredClone(story), read: existing?.read === true };
  if (existing) Object.assign(existing, next);
  else library.bondStories.push(next);
  library.bondStories = library.bondStories.slice(-500);
  return next;
}

export function unlockedBondStories(library, characterId) {
  return restoreBondStories(library?.bondStories).filter((story) => {
    if (!story.pair.includes(characterId)) return false;
    const relation = relationshipBetween(library, story.pair[0], story.pair[1]);
    return affectionRank(relation.affection || 0).level >= bondTierLevel(story.tier);
  });
}

export function unreadBondStories(library, characterId = null) {
  return restoreBondStories(library?.bondStories).filter((story) => {
    if (story.read === true) return false;
    if (characterId && !story.pair.includes(characterId)) return false;
    const relation = relationshipBetween(library, story.pair[0], story.pair[1]);
    return affectionRank(relation.affection || 0).level >= bondTierLevel(story.tier);
  });
}

export function hasUnreadBondStories(library, characterId = null) {
  return unreadBondStories(library, characterId).length > 0;
}
