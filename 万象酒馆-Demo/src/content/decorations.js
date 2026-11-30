import { EQUIPMENT_SKILL_LIST, findEquipmentSkill } from './equipment-skills.js';
import { hashSeed } from '../equipment-scale.js';

const SLOT_BADGES = Object.freeze({
  1: '【1】',
  2: '【2】',
  3: '【3】',
});

export const DECORATION_POOL = Object.freeze(
  EQUIPMENT_SKILL_LIST.map((skill) =>
    Object.freeze({
      id: `deco-${skill.id}`,
      code: skill.code,
      skillId: skill.id,
      skillName: skill.name,
      slotSize: skill.slotSize,
      points: 1,
      name: `${skill.jewelPrefix}珠${SLOT_BADGES[skill.slotSize] || '【1】'}`,
      summary: skill.summary,
    }),
  ),
);

const DECORATION_MAP = Object.freeze(
  Object.fromEntries(DECORATION_POOL.map((deco) => [deco.id, deco])),
);

const DECORATION_BY_SKILL = Object.freeze(
  Object.fromEntries(DECORATION_POOL.map((deco) => [deco.skillId, deco])),
);

export function findDecorationById(id) {
  if (typeof id !== 'string') return null;
  return DECORATION_MAP[id.trim()] || null;
}

export function findDecorationBySkill(skillId) {
  const skill = findEquipmentSkill(skillId);
  return skill ? DECORATION_BY_SKILL[skill.id] || null : null;
}

export function socketSlotGlyph(size) {
  return { 1: '①', 2: '②', 3: '③' }[size] || '○';
}

export function normalizeEquipmentSockets(rawSockets) {
  if (!Array.isArray(rawSockets)) return [];
  return rawSockets
    .map((size) => Math.trunc(Number(size)))
    .filter((size) => size === 1 || size === 2 || size === 3)
    .slice(0, 3);
}

export function normalizeSocketedIds(rawSocketed, sockets = []) {
  return sockets.map((_, idx) => {
    const val = Array.isArray(rawSocketed) ? rawSocketed[idx] : null;
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  });
}

export function restoreDecorations(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];
  for (const item of rawList) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || item.id.length > 120) continue;
    const id = item.id.trim();
    if (seen.has(id)) continue;
    const deco = findDecorationById(item.decorationId);
    if (!deco) continue;
    seen.add(id);
    result.push({ id, decorationId: deco.id });
    if (result.length >= 2000) break;
  }
  return result;
}

/**
 * Deterministic local decoration drop roll for encounters & dungeon completions.
 * - normal: ~45% chance (mostly [1], occasional [2])
 * - elite: ~75% chance ([1] & [2], rare [3])
 * - boss: 100% guaranteed ([2] & [3], boosted [3] at mid/high level)
 */
export function rollDecorationDrop(seed, tier = 'normal', { level = 1, chanceOverride = null } = {}) {
  const baseChance =
    chanceOverride !== null
      ? chanceOverride
      : tier === 'boss'
        ? 1
        : tier === 'elite'
          ? 0.75
          : 0.45;
  const roll = (hashSeed(`${seed}:deco-drop`) % 10000) / 10000;
  if (roll >= baseChance) return null;

  const weights =
    tier === 'boss'
      ? level >= 15
        ? [
            [1, 10],
            [2, 55],
            [3, 35],
          ]
        : [
            [1, 20],
            [2, 62],
            [3, 18],
          ]
      : tier === 'elite'
        ? [
            [1, 54],
            [2, 38],
            [3, 8],
          ]
        : [
            [1, 86],
            [2, 14],
            [3, 0],
          ];

  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let ticket = hashSeed(`${seed}:deco-slot`) % total;
  let pickedSize = 1;
  for (const [size, w] of weights) {
    ticket -= w;
    if (ticket < 0) {
      pickedSize = size;
      break;
    }
  }
  const candidates = DECORATION_POOL.filter((item) => item.slotSize === pickedSize);
  return candidates[hashSeed(`${seed}:deco-pick`) % candidates.length] || DECORATION_POOL[0];
}
