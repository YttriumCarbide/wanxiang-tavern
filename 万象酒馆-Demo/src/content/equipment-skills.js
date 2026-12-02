import { combatScale } from '../combat-scale.js';
import { clampEquipmentLevel } from '../equipment-scale.js';
import { normalizeRules } from '../triggers.js';

function scaledValue(base, scale, max = 5000) {
  return Math.max(1, Math.min(max, Math.round(base * scale)));
}

function scaledMpValue(base, scale) {
  return Math.max(1, Math.min(5000, Math.round(base * Math.sqrt(scale))));
}

/**
 * Starter RPG equipment skill pool (S01-S14): restrained tactical adjustments,
 * capped status mitigation, and modest scaling; stronger endgame tiers are deferred.
 */
export const EQUIPMENT_SKILL_LIST = Object.freeze([
  Object.freeze({
    id: 'poison-resist',
    code: 'S01',
    name: '毒抗性',
    jewelPrefix: '毒抗',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 5,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 5, pendant: 3 }),
    summary: '受到中毒时削减至多2～3层毒蚀，缓解持续伤害。',
    buildRules(level) {
      const limits = [1, 2, 2];
      const maxStacks = level >= 3 ? 3 : 2;
      return [
        {
          mode: 'event',
          event: 'gainNegative',
          scope: 'round',
          limit: limits[level - 1],
          triggerRevision: 2,
          conditions: [{ type: 'gainedBuff', buff: 'poison' }],
          target: 'self',
          effects: [{ type: 'cleanse', buffs: ['poison'], maxStacks }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'bleed-ward',
    code: 'S02',
    name: '止血韧性',
    jewelPrefix: '止血',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 5,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 5, pendant: 3 }),
    summary: '受到流血时削减至多2～3层伤势，减轻行动前失血。',
    buildRules(level) {
      const limits = [1, 2, 2];
      const maxStacks = level >= 3 ? 3 : 2;
      return [
        {
          mode: 'event',
          event: 'gainNegative',
          scope: 'round',
          limit: limits[level - 1],
          triggerRevision: 2,
          conditions: [{ type: 'gainedBuff', buff: 'bleed' }],
          target: 'self',
          effects: [{ type: 'cleanse', buffs: ['bleed'], maxStacks }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'bastion-grace',
    code: 'S03',
    name: '坚壁加护',
    jewelPrefix: '坚壁',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 6,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 6, pendant: 2 }),
    summary: '开战提供基础护盾，高阶附带1层守势。',
    buildRules(level, scale) {
      const shieldBase = [7, 10, 14][level - 1];
      const effects = [{ type: 'shield', value: scaledValue(shieldBase, scale) }];
      if (level >= 2) effects.push({ type: 'buff', buff: 'guard', value: 1 });
      return [
        {
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects,
        },
      ];
    },
  }),
  Object.freeze({
    id: 'recovery-up',
    code: 'S04',
    name: '体力回复量UP',
    jewelPrefix: '治愈',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 6,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 4, pendant: 4 }),
    summary: '获得治疗时追补少量生命，提升单体续航效率。',
    buildRules(level, scale) {
      const healBase = [5, 7, 10][level - 1];
      return [
        {
          mode: 'event',
          event: 'healed',
          scope: 'round',
          limit: level >= 3 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'heal', value: scaledValue(healBase, scale) }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'mana-reflux',
    code: 'S05',
    name: '魔泉回流',
    jewelPrefix: '魔泉',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 6,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 2, pendant: 6 }),
    summary: '消耗法力后定额返还少许SP，缓和技能耗蓝压力。',
    buildRules(level, scale) {
      const manaBase = [2, 2, 3][level - 1];
      return [
        {
          mode: 'event',
          event: 'manaSpent',
          scope: level >= 3 ? 'round' : 'battle',
          limit: level === 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'mana', value: scaledMpValue(manaBase, scale) }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'swift-prep',
    code: 'S06',
    name: '急行备战',
    jewelPrefix: '急行',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 6,
    rarity: 'uncommon',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 4, armor: 1, pendant: 4 }),
    summary: '开局赋予1层力量，高阶兼备开局护盾稳步起手。',
    buildRules(level, scale) {
      const effects = [{ type: 'buff', buff: 'strength', value: 1 }];
      if (level >= 2) {
        effects.push({ type: 'shield', value: scaledValue(level >= 3 ? 8 : 5, scale) });
      }
      return [
        {
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects,
        },
      ];
    },
  }),
  Object.freeze({
    id: 'elixir-craft',
    code: 'S07',
    name: '灵药巧手',
    jewelPrefix: '巧手',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 6,
    rarity: 'common',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 4, pendant: 5 }),
    summary: '使用道具时顺带救援血线最低队友，补充适量生命与护盾。',
    buildRules(level, scale) {
      const healBase = [5, 7, 9][level - 1];
      const shieldBase = [4, 6, 7][level - 1];
      return [
        {
          mode: 'event',
          event: 'itemUsed',
          scope: 'battle',
          limit: level >= 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestAlly',
          effects: [
            { type: 'heal', value: scaledValue(healBase, scale) },
            { type: 'shield', value: scaledValue(shieldBase, scale) },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'resentment-fortitude',
    code: 'S08',
    name: '逆境不屈',
    jewelPrefix: '逆境',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 7,
    rarity: 'uncommon',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 0, armor: 5, pendant: 2 }),
    summary: '受到生命伤害后生成应急护盾，满级附加1层守势。',
    buildRules(level, scale) {
      const shieldBase = [5, 8, 11][level - 1];
      const effects = [{ type: 'shield', value: scaledValue(shieldBase, scale) }];
      if (level >= 3) effects.push({ type: 'buff', buff: 'guard', value: 1 });
      return [
        {
          mode: 'event',
          event: 'damageTaken',
          scope: 'battle',
          limit: level >= 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects,
        },
      ];
    },
  }),
  Object.freeze({
    id: 'provoke-ironwall',
    code: 'S09',
    name: '挑衅铁壁',
    jewelPrefix: '铁壁',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    rarity: 'uncommon',
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 0, armor: 7, pendant: 1 }),
    summary: '位于前场时常驻1层铁皮减伤，高阶开战附带少许护盾。',
    buildRules(level, scale) {
      const rules = [
        {
          mode: 'continuous',
          conditions: [{ type: 'front' }],
          target: 'self',
          effects: [{ type: 'buff', buff: 'iron', value: 1 }],
        },
      ];
      if (level >= 2) {
        rules.push({
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'shield', value: scaledValue(level >= 3 ? 9 : 5, scale) }],
        });
      }
      return rules;
    },
  }),
  Object.freeze({
    id: 'peak-performance',
    code: 'S10',
    name: '无伤',
    jewelPrefix: '无伤',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    rarity: 'rare',
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 4, armor: 1, pendant: 4 }),
    summary: '维持健康血线时常驻1层力量，满级兼备1层守势。',
    buildRules(level) {
      const thresholds = [90, 85, 80];
      const effects = [{ type: 'buff', buff: 'strength', value: 1 }];
      if (level >= 3) effects.push({ type: 'buff', buff: 'guard', value: 1 });
      return [
        {
          mode: 'continuous',
          conditions: [{ type: 'hpAbove', value: thresholds[level - 1] }],
          target: 'self',
          effects,
        },
      ];
    },
  }),
  Object.freeze({
    id: 'venom-erosion',
    code: 'S11',
    name: '剧毒侵蚀',
    jewelPrefix: '剧毒',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 9,
    rarity: 'uncommon',
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 6, armor: 0, pendant: 2 }),
    summary: '造成生命伤害后附加适量中毒，配合持续伤害消耗对手。',
    buildRules(level, scale) {
      const poisonBase = [3, 4, 5][level - 1];
      return [
        {
          mode: 'event',
          event: 'damageDealt',
          scope: level >= 3 ? 'round' : 'battle',
          limit: level === 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'buff', buff: 'poison', value: scaledValue(poisonBase, scale, 2000) }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'rend-harvest',
    code: 'S12',
    name: '裂伤收割',
    jewelPrefix: '裂伤',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    rarity: 'rare',
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 6, armor: 0, pendant: 1 }),
    summary: '进攻附加流血，击杀敌人时回复少量生命与法力。',
    buildRules(level, scale) {
      const bleedBase = [3, 4, 5][level - 1];
      const healBase = [6, 8, 11][level - 1];
      const manaBase = [2, 2, 3][level - 1];
      return [
        {
          mode: 'event',
          event: 'afterAttack',
          scope: level >= 2 ? 'round' : 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'buff', buff: 'bleed', value: scaledValue(bleedBase, scale, 2000) }],
        },
        {
          mode: 'event',
          event: 'kill',
          scope: 'battle',
          limit: level >= 3 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'heal', value: scaledValue(healBase, scale) },
            { type: 'mana', value: scaledMpValue(manaBase, scale) },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'stance-dancer',
    code: 'S13',
    name: '游走换位',
    jewelPrefix: '游走',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    rarity: 'uncommon',
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 0, armor: 4, pendant: 5 }),
    summary: '进前场获盾稳固阵线，退后场少许回蓝，满级附带飞行。',
    buildRules(level, scale) {
      const shieldBase = [4, 6, 8][level - 1];
      const manaBase = [1, 2, 2][level - 1];
      const scope = level >= 3 ? 'round' : 'battle';
      const limit = level === 2 ? 2 : 1;
      const frontEffects = [{ type: 'shield', value: scaledValue(shieldBase, scale) }];
      if (level >= 3) frontEffects.push({ type: 'buff', buff: 'strength', value: 1 });
      const rearEffects = [{ type: 'mana', value: scaledMpValue(manaBase, scale) }];
      if (level >= 3) rearEffects.push({ type: 'buff', buff: 'flying', value: 1 });
      return [
        {
          mode: 'event',
          event: 'enterFront',
          scope,
          limit,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: frontEffects,
        },
        {
          mode: 'event',
          event: 'enterRear',
          scope,
          limit,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: rearEffects,
        },
      ];
    },
  }),
  Object.freeze({
    id: 'critical-boost',
    code: 'S14',
    name: '超会心',
    jewelPrefix: '超心',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 7,
    rarity: 'rare',
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 6, armor: 0, pendant: 2 }),
    summary: '施放主动技能后追加固定直伤补刀，不叠加额外倍率。',
    buildRules(level, scale) {
      const baseDmg = [4, 6, 9][level - 1];
      return [
        {
          mode: 'event',
          event: 'skillCast',
          scope: level >= 3 ? 'round' : 'battle',
          limit: level === 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'damage', value: scaledValue(baseDmg, scale), flat: true }],
        },
      ];
    },
  }),
]);

export const EQUIPMENT_SKILLS = Object.freeze(
  Object.fromEntries(EQUIPMENT_SKILL_LIST.map((skill) => [skill.id, skill])),
);

const SKILL_BY_CODE = Object.freeze(
  Object.fromEntries(EQUIPMENT_SKILL_LIST.map((skill) => [skill.code, skill])),
);

export const EQUIPMENT_SKILL_IDS = Object.freeze(EQUIPMENT_SKILL_LIST.map((skill) => skill.id));

export function findEquipmentSkill(idOrCode) {
  if (typeof idOrCode !== 'string') return null;
  const trimmed = idOrCode.trim();
  return EQUIPMENT_SKILLS[trimmed] || SKILL_BY_CODE[trimmed.toUpperCase()] || null;
}

export function normalizeSkillGrant(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const skill = findEquipmentSkill(raw.skillId || raw.id);
  if (!skill) return null;
  const points = Math.max(1, Math.min(skill.maxLevel, Math.trunc(Number(raw.points) || 1)));
  return { skillId: skill.id, points };
}

export function normalizeSkillGrants(list = []) {
  if (!Array.isArray(list)) return [];
  const merged = new Map();
  for (const item of list) {
    const grant = normalizeSkillGrant(item);
    if (!grant) continue;
    const skill = EQUIPMENT_SKILLS[grant.skillId];
    merged.set(
      grant.skillId,
      Math.min(skill.maxLevel, (merged.get(grant.skillId) || 0) + grant.points),
    );
  }
  return [...merged.entries()].map(([skillId, points]) => ({ skillId, points }));
}

export function skillGrantsBudgetCost(grants = []) {
  return normalizeSkillGrants(grants).reduce((sum, grant) => {
    const skill = EQUIPMENT_SKILLS[grant.skillId];
    return sum + (skill?.budgetCost || 6) * grant.points;
  }, 0);
}

/** Compile one preset skill at an exact clamped level and reference combat scale level. */
export function compileEquipmentSkillRules(skillId, rawLevel = 1, scaleLevel = 1) {
  const skill = findEquipmentSkill(skillId);
  if (!skill) return [];
  const activeLevel = Math.max(1, Math.min(skill.maxLevel, Math.trunc(Number(rawLevel) || 1)));
  const scale = combatScale(clampEquipmentLevel(scaleLevel));
  return normalizeRules(skill.buildRules(activeLevel, scale)).map((rule) => ({
    ...rule,
    skillId: skill.id,
    skillName: skill.name,
    skillLevel: activeLevel,
    maxLevel: skill.maxLevel,
  }));
}

/**
 * Aggregate MHR-style skill points from equipped weapon/armor/pendant inherent grants
 * plus socketed decorations (+1 point each), cap at maxLevel, and compile deduplicated rules.
 */
export function compileCharacterEquipmentSkills(equipmentList = [], fallbackLevel = 1) {
  const totals = new Map();
  const levelWeights = new Map();
  const mainGearLevels = [];

  for (const item of equipmentList || []) {
    if (!item || item.category === 'gem') continue;
    const itemLevel = clampEquipmentLevel(item.level || fallbackLevel || 1);
    mainGearLevels.push(itemLevel);
    for (const grant of normalizeSkillGrants(item.skillGrants)) {
      totals.set(grant.skillId, (totals.get(grant.skillId) || 0) + grant.points);
      const prev = levelWeights.get(grant.skillId) || { sum: 0, weight: 0 };
      prev.sum += itemLevel * grant.points;
      prev.weight += grant.points;
      levelWeights.set(grant.skillId, prev);
    }
    for (const deco of item.socketedDecorations || []) {
      const skill = findEquipmentSkill(deco?.skillId);
      if (!skill) continue;
      const pts = Math.max(1, Math.trunc(Number(deco.points) || 1));
      totals.set(skill.id, (totals.get(skill.id) || 0) + pts);
      const prev = levelWeights.get(skill.id) || { sum: 0, weight: 0 };
      prev.sum += itemLevel * pts;
      prev.weight += pts;
      levelWeights.set(skill.id, prev);
    }
  }

  const defaultScaleLevel = mainGearLevels.length
    ? Math.round(mainGearLevels.reduce((a, b) => a + b, 0) / mainGearLevels.length)
    : clampEquipmentLevel(fallbackLevel);

  const compiled = [];
  for (const skill of EQUIPMENT_SKILL_LIST) {
    const totalPoints = totals.get(skill.id) || 0;
    if (totalPoints <= 0) continue;
    const activeLevel = Math.min(totalPoints, skill.maxLevel);
    const overflow = Math.max(0, totalPoints - skill.maxLevel);
    const lw = levelWeights.get(skill.id);
    const scaleLevel = lw && lw.weight > 0 ? Math.round(lw.sum / lw.weight) : defaultScaleLevel;
    compiled.push({
      skillId: skill.id,
      code: skill.code,
      name: skill.name,
      slotSize: skill.slotSize,
      totalPoints,
      activeLevel,
      maxLevel: skill.maxLevel,
      overflow,
      scaleLevel,
      summary: skill.summary,
      rules: compileEquipmentSkillRules(skill.id, activeLevel, scaleLevel),
    });
  }

  return compiled.sort(
    (a, b) =>
      b.activeLevel - a.activeLevel || b.slotSize - a.slotSize || a.code.localeCompare(b.code),
  );
}
