import { EQUIPMENT_SKILL_LIST, findEquipmentSkill } from './equipment-skills.js';
import { hashSeed } from '../equipment-scale.js';

const SLOT_BADGES = Object.freeze({
  1: '【1】',
  2: '【2】',
  3: '【3】',
});

export const DECORATION_RARITIES = Object.freeze({
  common: Object.freeze({ id: 'common', name: '普通', order: 1 }),
  uncommon: Object.freeze({ id: 'uncommon', name: '精良', order: 2 }),
  rare: Object.freeze({ id: 'rare', name: '稀有', order: 3 }),
});

export const DECORATION_POOL = Object.freeze(
  EQUIPMENT_SKILL_LIST.map((skill) => {
    const rarity = Object.hasOwn(DECORATION_RARITIES, skill.rarity) ? skill.rarity : 'common';
    return Object.freeze({
      id: `deco-${skill.id}`,
      code: skill.code,
      skillId: skill.id,
      skillName: skill.name,
      slotSize: skill.slotSize,
      rarity,
      rarityName: DECORATION_RARITIES[rarity].name,
      points: 1,
      name: `${skill.jewelPrefix}珠${SLOT_BADGES[skill.slotSize] || '【1】'}`,
      summary: skill.summary,
    });
  }),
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

function pickWeighted(seedKey, weights, fallback) {
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  if (total <= 0) return fallback;
  let ticket = hashSeed(seedKey) % total;
  for (const [value, w] of weights) {
    ticket -= w;
    if (ticket < 0) return value;
  }
  return fallback;
}

/**
 * Deterministic local decoration drop roll gated by enemy tier and level rarity weights.
 * Normal encounters drop common/uncommon jewels only; rare jewels drop from elites and bosses.
 */
export function rollDecorationDrop(
  seed,
  tier = 'normal',
  { level = 1, chanceOverride = null } = {},
) {
  const baseChance =
    chanceOverride !== null ? chanceOverride : tier === 'boss' ? 1 : tier === 'elite' ? 0.55 : 0.25;
  const roll = (hashSeed(`${seed}:deco-drop`) % 10000) / 10000;
  if (roll >= baseChance) return null;

  const rarityWeights =
    tier === 'boss'
      ? level >= 15
        ? [
            ['common', 15],
            ['uncommon', 45],
            ['rare', 40],
          ]
        : [
            ['common', 30],
            ['uncommon', 45],
            ['rare', 25],
          ]
      : tier === 'elite'
        ? level >= 10
          ? [
              ['common', 45],
              ['uncommon', 40],
              ['rare', 15],
            ]
          : [
              ['common', 60],
              ['uncommon', 35],
              ['rare', 5],
            ]
        : level >= 8
          ? [
              ['common', 85],
              ['uncommon', 15],
            ]
          : [['common', 100]];

  const pickedRarity = pickWeighted(`${seed}:deco-rarity`, rarityWeights, 'common');
  const rarityCandidates = DECORATION_POOL.filter((item) => item.rarity === pickedRarity);
  const pool = rarityCandidates.length ? rarityCandidates : DECORATION_POOL;

  const slotWeights =
    tier === 'boss'
      ? [
          [1, 40],
          [2, 60],
        ]
      : tier === 'elite'
        ? [
            [1, 60],
            [2, 40],
          ]
        : [
            [1, 86],
            [2, 14],
          ];
  const availableSizes = new Set(pool.map((item) => item.slotSize));
  const filteredSlots = slotWeights.filter(([size]) => availableSizes.has(size));
  const pickedSize = filteredSlots.length
    ? pickWeighted(`${seed}:deco-slot`, filteredSlots, pool[0].slotSize)
    : pool[0].slotSize;
  const candidates = pool.filter((item) => item.slotSize === pickedSize);
  const finalPool = candidates.length ? candidates : pool;
  return finalPool[hashSeed(`${seed}:deco-pick`) % finalPool.length] || DECORATION_POOL[0];
}
