import { BASE_WORLDS, EMPIRE_TRANSITION_DUNGEONS } from './worlds.js';
import { enemyIntentText } from './enemy-intent-text.js';
import { combatScale, scaleLevelEffects } from './combat-scale.js';
import { WILDERNESS_LEVEL_RANGE } from './content/wilderness-encounters.js';

const MAP_LEVELS = Object.freeze({
  mill: 1,
  'moss-hollow': 2,
  'graystone-quarry': 5,
  'black-market': 7,
  'silver-shield-exhibition': 8,
  'duel-arena': 11,
  'border-watch': 6,
  'whisper-grove': 10,
  forest: 11,
  'silver-cistern': 15,
  frost: 16,
  ruins: 20,
  'ash-foundry': 20,
  forge: 21,
  'astral-sanctum': 25,
  tide: 26,
  'clocktower-gallery': 17,
  'clocktower-radiant': 20,
  'firmament-cascade': 11,
  'mistgrave-town': 13,
  'dragonhusk-sanctum': 21,
  'dragonhusk-laboratory': 23,
  wilderness: WILDERNESS_LEVEL_RANGE[0],
});
const MAIN_OFFSETS = [0, 1, 1, 2, 2, 3];

function seedOf(text) {
  let value = 2166136261;
  for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

export function encounterLevel(entry) {
  if (!entry || entry.tutorial) return 1;
  if (Number.isInteger(entry.level)) return Math.max(1, Math.min(99, entry.level));
  const id = entry.world?.id || entry.map;
  const base = Object.hasOwn(MAP_LEVELS, entry.map) ? MAP_LEVELS[entry.map] : 5;
  if (Number.isInteger(entry.levelOffset) && !entry.endless) {
    return Math.max(1, Math.min(99, base + entry.levelOffset));
  }
  const official = BASE_WORLDS.includes(id) || EMPIRE_TRANSITION_DUNGEONS.includes(id);
  const sequence = Number.isInteger(entry.sequence) && entry.sequence >= 0 ? entry.sequence : 0;
  if (official && sequence < 6) return base + MAIN_OFFSETS[sequence];
  const tier = Math.floor(sequence / 6) + (official ? 0 : 1);
  return Math.min(99, base + (official ? 3 : 0) + 5 * tier);
}

export function enemyGrowth(entry, index, id, boss = false, elite = false, growthRate = 1) {
  const level = encounterLevel(entry);
  const unitIndex = Number.isInteger(index) && index >= 0 ? index : 0;
  const roll =
    level === 1 || boss || elite || entry?.tutorial
      ? 0
      : (seedOf(`${entry.seed}:${unitIndex}:${id}`) % 3) - 1;
  const [minLevel, maxLevel] = entry?.enemyLevelRange || [1, 99];
  const unitLevel = Math.max(minLevel, Math.min(maxLevel, level + roll));
  const scale = combatScale(unitLevel) ** growthRate;
  return { level: unitLevel, hpScale: scale, damageScale: scale };
}

/** Decorate an authored move once, including tactical and multi-part boss attacks. */
export function leveledIntent(move, bonus = 0, scale = 1) {
  const hasDamage = move.effects?.some((effect) => effect.type === 'damage' && !effect.flat);
  if (move.fixedFirstSlot || (scale === 1 && (!bonus || !hasDamage)) || move.lowestHpPosition)
    return move;
  const effects = scaleLevelEffects(move.effects || [], scale, bonus);
  const scalePos = (v) => (v > 0 ? Math.max(1, Math.round(v * scale)) : v);
  const scaled = { ...move, effects };
  if (move.selfShield) scaled.selfShield = scalePos(move.selfShield);
  if (move.selfHeal) scaled.selfHeal = scalePos(move.selfHeal);
  if (move.selfBuff && scale !== 1 && (move.selfBuff.poison || move.selfBuff.bleed)) {
    scaled.selfBuff = { ...move.selfBuff };
    for (const key of ['poison', 'bleed'])
      if (scaled.selfBuff[key]) scaled.selfBuff[key] = scalePos(scaled.selfBuff[key]);
  }
  return { ...scaled, text: enemyIntentText({ ...scaled, text: '' }) };
}
