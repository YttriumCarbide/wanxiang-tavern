export function relationship(library, id) {
  const stored = library.relationships?.[id] || { affection: 0, gains: 0, agreed: false };
  const protagonist = library.campaign?.protagonistId;
  const key = relationshipPairKey(protagonist, id);
  const pair = key && library.relationships?.pairs?.[key];
  return pair ? { ...stored, affection: pair.affection } : stored;
}

export function affectionThreshold(level = 0) {
  return Math.min(100, 20 + Math.max(0, Math.floor(Number(level) || 0)) * 10);
}

export function affectionRank(points = 0) {
  let remaining = Math.max(0, Number.isSafeInteger(points) ? points : 0);
  for (let level = 0; level < 8; level += 1) {
    const required = affectionThreshold(level);
    if (remaining < required) return { level, progress: remaining, required };
    remaining -= required;
  }
  return { level: 8 + Math.floor(remaining / 100), progress: remaining % 100, required: 100 };
}

export function affectionLabel(points) {
  const { level, progress, required } = affectionRank(points);
  return `好感 Lv.${level} · ${progress}/${required}`;
}

export function bondTier(level) {
  return level >= 5 ? 'A' : level >= 3 ? 'B' : level >= 1 ? 'C' : null;
}

export function bondTierLevel(tier) {
  return { C: 1, B: 3, A: 5 }[tier] || 0;
}

export function relationshipPairKey(left, right) {
  if (!left || !right || left === right) return '';
  return [left, right].sort().join('::');
}

export function relationshipBetween(library, left, right) {
  const key = relationshipPairKey(left, right);
  const stored = key && library.relationships?.pairs?.[key];
  if (stored) return stored;
  const protagonist = library.campaign?.protagonistId;
  if (left === protagonist || right === protagonist) {
    const other = left === protagonist ? right : left;
    const legacy = library.relationships?.[other];
    if (legacy) return legacy;
  }
  return { affection: 0, gains: 0 };
}

export function addPairAffection(library, left, right, amount) {
  const key = relationshipPairKey(left, right);
  if (!key) return null;
  library.relationships ||= {};
  library.relationships.pairs ||= {};
  const current = relationshipBetween(library, left, right);
  const relation = (library.relationships.pairs[key] ||= {
    affection: current.affection || 0,
    gains: 0,
  });
  const delta = Math.max(
    0,
    Math.min(Math.trunc(Number(amount) || 0), Number.MAX_SAFE_INTEGER - relation.affection),
  );
  relation.affection += delta;
  const protagonist = library.campaign?.protagonistId;
  if (left === protagonist || right === protagonist) {
    const other = left === protagonist ? right : left;
    (library.relationships[other] ||= { ...current }).affection = relation.affection;
  }
  return { key, left, right, affection: relation.affection, delta };
}

export function awardPartyPairAffection(library, ids, amount = 5) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  const changes = [];
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const change = addPairAffection(library, unique[i], unique[j], amount);
      if (change?.delta) changes.push(change);
    }
  }
  return changes;
}

export function resetRelationshipGains(library) {
  for (const value of Object.values(library.relationships || {})) {
    if (value && typeof value === 'object' && 'gains' in value) value.gains = 0;
  }
}

/** Only validated tavern replies affect main-character relationship values. */
export function applyRelationshipActions(library, actions = {}, residents = []) {
  library.relationships ||= {};
  const companions = new Set(
    library.characters
      .filter((entry) => entry.id !== library.campaign?.protagonistId)
      .map((entry) => entry.id),
  );
  const changed = [];
  const seen = new Set();
  for (const item of actions.affection || []) {
    if ((!companions.has(item.id) && !residents.includes(item.id)) || seen.has(item.id)) continue;
    seen.add(item.id);
    if (!Number.isInteger(item.delta) || item.delta === 0 || item.delta < -5 || item.delta > 5)
      continue;
    const protagonistId = library.campaign?.protagonistId;
    const pairKey = relationshipPairKey(protagonistId, item.id);
    const current = relationship(library, item.id);
    const pair = pairKey
      ? ((library.relationships.pairs ||= {})[pairKey] ||= {
          affection: current.affection || 0,
          gains: 0,
        })
      : null;
    const state = (library.relationships[item.id] ||= { ...current });
    if (pair) state.affection = pair.affection;
    if (item.delta < 0) {
      const next = Math.max(-100, state.affection + item.delta);
      const loss = next - state.affection;
      if (loss !== 0) {
        state.affection = next;
        if (pair) pair.affection = state.affection;
        changed.push({ id: item.id, delta: loss });
      }
      continue;
    }
    if (state.gains >= 3) continue;
    const gain = Math.min(item.delta, Number.MAX_SAFE_INTEGER - state.affection);
    if (gain <= 0) continue;
    state.affection += gain;
    state.gains++;
    if (pair) pair.affection = state.affection;
    changed.push({ id: item.id, delta: gain });
  }
  for (const id of actions.agreeToAdventure || []) {
    if (companions.has(id))
      (library.relationships[id] ||= { ...relationship(library, id) }).agreed = true;
  }
  return changed;
}
