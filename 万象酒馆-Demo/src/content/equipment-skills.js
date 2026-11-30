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
 * First-batch 20 Monster-Hunter-Rise inspired preset equipment skills (S01-S20).
 * Every rule uses verified triggers.js primitives and deterministic scopes/limits.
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 5, pendant: 3 }),
    summary: '承受中毒时净化毒蚀，满级附带再生。',
    buildRules(level, _scale) {
      const limits = [1, 2, 4];
      const effects = [{ type: 'cleanse', buffs: ['poison'] }];
      if (level >= 3) effects.push({ type: 'buff', buff: 'regen', value: 1 });
      return [
        {
          mode: 'event',
          event: 'gainNegative',
          scope: 'battle',
          limit: limits[level - 1],
          triggerRevision: 2,
          conditions: [{ type: 'buff', buff: 'poison', value: 1 }],
          target: 'self',
          effects,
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 5, pendant: 3 }),
    summary: '承受流血时立刻止血并补给护盾。',
    buildRules(level, scale) {
      const limits = [1, 2, 4];
      const shieldBase = [4, 6, 9][level - 1];
      return [
        {
          mode: 'event',
          event: 'gainNegative',
          scope: 'battle',
          limit: limits[level - 1],
          triggerRevision: 2,
          conditions: [{ type: 'buff', buff: 'bleed', value: 1 }],
          target: 'self',
          effects: [
            { type: 'cleanse', buffs: ['bleed'] },
            { type: 'shield', value: scaledValue(shieldBase, scale) },
          ],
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 6, pendant: 2 }),
    summary: '开战构筑护盾并附加守势放大后续获盾。',
    buildRules(level, scale) {
      const shieldBase = [6, 10, 15][level - 1];
      return [
        {
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'shield', value: scaledValue(shieldBase, scale) },
            { type: 'buff', buff: 'guard', value: level },
          ],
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 4, pendant: 4 }),
    summary: '受疗时追加恢复，高阶开场附带再生。',
    buildRules(level, scale) {
      const healBase = [4, 7, 9][level - 1];
      const rules = [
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
      if (level >= 2) {
        rules.push({
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'buff', buff: 'regen', value: level - 1 }],
        });
      }
      return rules;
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 2, pendant: 6 }),
    summary: '消耗法力后定额回流SP续航。',
    buildRules(level, scale) {
      const manaBase = [2, 3, 3][level - 1];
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 4, armor: 1, pendant: 4 }),
    summary: '开局提振力量，高阶兼备护盾势能。',
    buildRules(level, scale) {
      const effects = [{ type: 'buff', buff: 'strength', value: level >= 3 ? 2 : 1 }];
      if (level >= 2) {
        effects.push({ type: 'shield', value: scaledValue(level >= 3 ? 9 : 6, scale) });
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
    weightTier: 'low',
    slotWeights: Object.freeze({ weapon: 1, armor: 4, pendant: 5 }),
    summary: '使用道具时支援友方治疗与护盾，满级扩展至全体。',
    buildRules(level, scale) {
      const healBase = [6, 8, 7][level - 1];
      const shieldBase = [5, 7, 6][level - 1];
      return [
        {
          mode: 'event',
          event: 'itemUsed',
          scope: 'battle',
          limit: level >= 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: level >= 3 ? 'allAllies' : 'lowestAlly',
          effects: [
            { type: 'heal', value: scaledValue(healBase, scale) },
            { type: 'shield', value: scaledValue(shieldBase, scale) },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'weakness-exploit',
    code: 'S08',
    name: '弱点洞察',
    jewelPrefix: '洞察',
    slotSize: 1,
    maxLevel: 3,
    budgetCost: 8,
    weightTier: 'medium-low',
    slotWeights: Object.freeze({ weapon: 6, armor: 1, pendant: 2 }),
    summary: '进攻破甲挂易伤，高阶进攻前凝聚力量。',
    buildRules(level) {
      const rules = [
        {
          mode: 'event',
          event: 'afterAttack',
          scope: level >= 3 ? 'round' : 'battle',
          limit: level === 2 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'buff', buff: 'vulnerable', value: 1 }],
        },
      ];
      if (level >= 2) {
        rules.push({
          mode: 'event',
          event: 'beforeAttack',
          scope: 'battle',
          limit: level >= 3 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'buff', buff: 'strength', value: 1 }],
        });
      }
      return rules;
    },
  }),
  Object.freeze({
    id: 'earplugs-poise',
    code: 'S09',
    name: '磐石耳塞',
    jewelPrefix: '耳塞',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 1, armor: 5, pendant: 4 }),
    summary: '开战赋予人工制品屏障，并净化禁锢、混乱与致盲。',
    buildRules(level) {
      return [
        {
          mode: 'event',
          event: 'battleStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'buff', buff: 'artifact', value: level >= 3 ? 2 : 1 }],
        },
        {
          mode: 'event',
          event: 'gainNegative',
          scope: 'battle',
          limit: level,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'cleanse', buffs: ['bind', 'confusion', 'blind'] }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'agitator-spirit',
    code: 'S10',
    name: '昂扬战意',
    jewelPrefix: '昂扬',
    slotSize: 2,
    maxLevel: 5,
    budgetCost: 9,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 6, armor: 2, pendant: 1 }),
    summary: '进攻后叠加力量，Lv.3起追加高额战意追击。',
    buildRules(level, scale) {
      const strLimits = [1, 2, 2, 3, 4];
      const rules = [
        {
          mode: 'event',
          event: 'afterAttack',
          scope: 'battle',
          limit: strLimits[level - 1],
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [{ type: 'buff', buff: 'strength', value: 1 }],
        },
      ];
      if (level >= 3) {
        const dmgBase = [0, 0, 8, 11, 13][level - 1];
        rules.push({
          mode: 'event',
          event: 'afterAttack',
          scope: 'battle',
          limit: level >= 5 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'damage', value: scaledValue(dmgBase, scale) }],
        });
      }
      return rules;
    },
  }),
  Object.freeze({
    id: 'critical-boost',
    code: 'S11',
    name: '超会心',
    jewelPrefix: '超心',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 12,
    weightTier: 'medium-high',
    slotWeights: Object.freeze({ weapon: 6, armor: 1, pendant: 2 }),
    summary: '施放主动技能追加重击，自身力量充盈时触发二段压制。',
    buildRules(level, scale) {
      const baseDmg = [7, 10, 12][level - 1];
      const rules = [
        {
          mode: 'event',
          event: 'skillCast',
          scope: level >= 3 ? 'round' : 'battle',
          limit: level >= 3 ? 1 : 2,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'damage', value: scaledValue(baseDmg, scale) }],
        },
      ];
      if (level >= 2) {
        rules.push({
          mode: 'event',
          event: 'skillCast',
          scope: 'battle',
          limit: level >= 3 ? 2 : 1,
          triggerRevision: 2,
          conditions: [{ type: 'buff', buff: 'strength', value: 2 }],
          target: 'lowestEnemy',
          effects: [
            { type: 'damage', value: scaledValue(level >= 3 ? 9 : 6, scale) },
            { type: 'buff', buff: 'weak', value: 1 },
          ],
        });
      }
      return rules;
    },
  }),
  Object.freeze({
    id: 'peak-performance',
    code: 'S12',
    name: '无伤',
    jewelPrefix: '无伤',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 4, armor: 1, pendant: 4 }),
    summary: '维持高血线时���驻高额力量光环。',
    buildRules(level) {
      const thresholds = [85, 82, 80];
      return [
        {
          mode: 'continuous',
          conditions: [{ type: 'hpAbove', value: thresholds[level - 1] }],
          target: 'self',
          effects: [{ type: 'buff', buff: 'strength', value: level }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'resentment-fortitude',
    code: 'S13',
    name: '逆境不屈',
    jewelPrefix: '逆境',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 3, armor: 5, pendant: 1 }),
    summary: '受到生命伤害后反补力量与应急护盾。',
    buildRules(level, scale) {
      const shieldBase = [6, 9, 12][level - 1];
      return [
        {
          mode: 'event',
          event: 'damageTaken',
          scope: 'battle',
          limit: level,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'buff', buff: 'strength', value: level >= 3 ? 2 : 1 },
            { type: 'shield', value: scaledValue(shieldBase, scale) },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'provoke-ironwall',
    code: 'S14',
    name: '挑衅铁壁',
    jewelPrefix: '铁壁',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 11,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 1, armor: 7, pendant: 1 }),
    summary: '位于前场时常驻铁皮减伤光环。',
    buildRules(level) {
      return [
        {
          mode: 'continuous',
          conditions: [{ type: 'front' }],
          target: 'self',
          effects: [{ type: 'buff', buff: 'iron', value: level }],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'venom-erosion',
    code: 'S15',
    name: '剧毒侵蚀',
    jewelPrefix: '剧毒',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 6, armor: 1, pendant: 2 }),
    summary: '造成生命伤害后追加缩放中毒层数。',
    buildRules(level, scale) {
      const poisonBase = [4, 6, 7][level - 1];
      return [
        {
          mode: 'event',
          event: 'damageDealt',
          scope: 'round',
          limit: level >= 3 ? 2 : 1,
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
    code: 'S16',
    name: '裂伤收割',
    jewelPrefix: '裂伤',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 6, armor: 2, pendant: 1 }),
    summary: '进攻附加流血，击杀敌人时双回生命与法力。',
    buildRules(level, scale) {
      const bleedBase = [4, 6, 7][level - 1];
      const healBase = [7, 9, 12][level - 1];
      const manaBase = [2, 3, 4][level - 1];
      return [
        {
          mode: 'event',
          event: 'afterAttack',
          scope: 'round',
          limit: level >= 3 ? 2 : 1,
          triggerRevision: 2,
          conditions: [],
          target: 'lowestEnemy',
          effects: [{ type: 'buff', buff: 'bleed', value: scaledValue(bleedBase, scale, 2000) }],
        },
        {
          mode: 'event',
          event: 'kill',
          scope: 'battle',
          limit: level,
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
    code: 'S17',
    name: '游走换位',
    jewelPrefix: '游走',
    slotSize: 2,
    maxLevel: 3,
    budgetCost: 10,
    weightTier: 'medium',
    slotWeights: Object.freeze({ weapon: 1, armor: 4, pendant: 5 }),
    summary: '进前场获盾加攻，退后场回蓝并获得飞行减伤。',
    buildRules(level, scale) {
      const shieldBase = [6, 8, 10][level - 1];
      const manaBase = [2, 3, 4][level - 1];
      const scope = level >= 3 ? 'round' : 'battle';
      const limit = level === 2 ? 2 : 1;
      return [
        {
          mode: 'event',
          event: 'enterFront',
          scope,
          limit,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'shield', value: scaledValue(shieldBase, scale) },
            { type: 'buff', buff: 'strength', value: level >= 3 ? 2 : 1 },
          ],
        },
        {
          mode: 'event',
          event: 'enterRear',
          scope,
          limit,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'mana', value: scaledMpValue(manaBase, scale) },
            { type: 'buff', buff: 'flying', value: 1 },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'wirebug-surge',
    code: 'S18',
    name: '迅捷连动',
    jewelPrefix: '迅捷',
    slotSize: 3,
    maxLevel: 3,
    budgetCost: 15,
    weightTier: 'high',
    slotWeights: Object.freeze({ weapon: 4, armor: 1, pendant: 5 }),
    summary: '赋予敏捷拓展每回合行动上限，满级开战即发且击杀续接。',
    buildRules(level, scale) {
      if (level === 1) {
        return [
          {
            mode: 'event',
            event: 'roundStart',
            scope: 'expedition',
            limit: 1,
            triggerRevision: 2,
            conditions: [{ type: 'roundAtLeast', value: 2 }],
            target: 'self',
            effects: [{ type: 'buff', buff: 'haste', value: 1 }],
          },
        ];
      }
      if (level === 2) {
        return [
          {
            mode: 'event',
            event: 'roundStart',
            scope: 'battle',
            limit: 1,
            triggerRevision: 2,
            conditions: [{ type: 'roundAtLeast', value: 2 }],
            target: 'self',
            effects: [{ type: 'buff', buff: 'haste', value: 1 }],
          },
        ];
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
          effects: [{ type: 'buff', buff: 'haste', value: 1 }],
        },
        {
          mode: 'event',
          event: 'kill',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'self',
          effects: [
            { type: 'buff', buff: 'haste', value: 1 },
            { type: 'mana', value: scaledMpValue(2, scale) },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'dragonheart',
    code: 'S19',
    name: '龙气炼化',
    jewelPrefix: '龙气',
    slotSize: 3,
    maxLevel: 3,
    budgetCost: 17,
    weightTier: 'very-high',
    slotWeights: Object.freeze({ weapon: 4, armor: 5, pendant: 1 }),
    summary: '血线压低时激发龙气，常驻高额力量与铁皮减伤。',
    buildRules(level) {
      const hpThresholds = [55, 65, 75];
      return [
        {
          mode: 'continuous',
          conditions: [{ type: 'hpBelow', value: hpThresholds[level - 1] }],
          target: 'self',
          effects: [
            { type: 'buff', buff: 'strength', value: level + 1 },
            { type: 'buff', buff: 'iron', value: level },
          ],
        },
      ];
    },
  }),
  Object.freeze({
    id: 'overload-concerto',
    code: 'S20',
    name: '超载协奏',
    jewelPrefix: '超载',
    slotSize: 3,
    maxLevel: 3,
    budgetCost: 18,
    weightTier: 'very-high',
    slotWeights: Object.freeze({ weapon: 1, armor: 1, pendant: 7 }),
    summary: '战局中段赋予自身超限双重行动，满级施法鼓舞全队。',
    buildRules(level, scale) {
      if (level === 1) {
        return [
          {
            mode: 'event',
            event: 'roundStart',
            scope: 'expedition',
            limit: 1,
            triggerRevision: 2,
            conditions: [
              { type: 'roundAtLeast', value: 3 },
              { type: 'mpAbove', value: 50 },
            ],
            target: 'self',
            effects: [{ type: 'buff', buff: 'overload', value: 1 }],
          },
        ];
      }
      if (level === 2) {
        return [
          {
            mode: 'event',
            event: 'roundStart',
            scope: 'battle',
            limit: 1,
            triggerRevision: 2,
            conditions: [
              { type: 'roundAtLeast', value: 2 },
              { type: 'mpAbove', value: 40 },
            ],
            target: 'self',
            effects: [{ type: 'buff', buff: 'overload', value: 1 }],
          },
        ];
      }
      return [
        {
          mode: 'event',
          event: 'roundStart',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [{ type: 'roundAtLeast', value: 2 }],
          target: 'self',
          effects: [{ type: 'buff', buff: 'overload', value: 1 }],
        },
        {
          mode: 'event',
          event: 'skillCast',
          scope: 'battle',
          limit: 1,
          triggerRevision: 2,
          conditions: [],
          target: 'allAllies',
          effects: [
            { type: 'buff', buff: 'strength', value: 1 },
            { type: 'shield', value: scaledValue(6, scale) },
          ],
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
    merged.set(grant.skillId, Math.min(skill.maxLevel, (merged.get(grant.skillId) || 0) + grant.points));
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
  return normalizeRules(skill.buildRules(activeLevel, scale));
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
    (a, b) => b.activeLevel - a.activeLevel || b.slotSize - a.slotSize || a.code.localeCompare(b.code),
  );
}
