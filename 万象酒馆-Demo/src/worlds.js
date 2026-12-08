import { isPositiveEnemyEffect } from './enemy-targets.js';
import { MAP_API_ONLY_DUNGEONS, REGIONS } from './content/regions.js';
import { MAP_IDS } from './content/biomes.js';
import { DEFINITIONS, BUFFS } from './data.js';
import { EXCLUSIVE_BUFFS } from './triggers.js';
import { ENEMY_ATTACKS } from './combat-art.js';
import { HUMANOID_ENEMY_TEMPLATES, restoredEnemyPortrait } from './content/enemy-templates.js';
import {
  ENEMY_ARCHIVE_CATEGORIES,
  enemyCategoryForSpecies,
  enemyTaxonomy,
  isEnemyCategory,
} from './enemy-taxonomy.js';
import {
  ENEMY_BASE_REVISION,
  ENEMY_DESIGN_LIMITS,
  ENEMY_TIERS,
  ENEMY_TIER_GUIDE,
  ENEMY_TIER_TABLES,
  compileEnemyDesign,
  restoreEnemyBaseValues,
} from './enemy-base-values.js';

export const MAINLINE_DUNGEONS = Object.freeze([
  'mill',
  'ruins',
  'forest',
  'frost',
  'forge',
  'tide',
]);
export const BASE_WORLDS = MAINLINE_DUNGEONS;
export const CONTINUATION_DUNGEONS = Object.freeze([...MAINLINE_DUNGEONS, 'wilderness']);
export const EMPIRE_TRANSITION_DUNGEONS = Object.freeze([
  'moss-hollow',
  'graystone-quarry',
  'border-watch',
  'whisper-grove',
  'firmament-cascade',
  'silver-cistern',
  'ash-foundry',
  'astral-sanctum',
  'clocktower-gallery',
  'clocktower-radiant',
  'mistgrave-town',
  'dragonhusk-sanctum',
  'dragonhusk-laboratory',
]);
export const CITY_DUNGEONS = Object.freeze([
  'black-market',
  'silver-shield-exhibition',
  'duel-arena',
  'wilderness',
]);
export const UNLOCKABLE_DUNGEONS = Object.freeze([
  ...MAINLINE_DUNGEONS,
  ...EMPIRE_TRANSITION_DUNGEONS.filter((id) => !MAP_API_ONLY_DUNGEONS.includes(id)),
  ...CITY_DUNGEONS,
]);
export const routeKey = (entry) => entry.world?.id || entry.map;
export const isEndless = (entry) => {
  if (!entry) return false;
  if (entry.world || entry.endless === true) return true;
  if (MAINLINE_DUNGEONS.includes(entry.map) && entry.sequence >= 6) return true;
  if (entry.authored === true || entry.branch === true || typeof entry.nodeId === 'string')
    return false;
  return entry.sequence >= (REGIONS[entry.map]?.sites?.length || 6);
};
export function worldRegion(library, id) {
  const world = library.worlds?.find((entry) => entry.id === id);
  return world
    ? {
        ...REGIONS[world.map],
        ...world,
        description: world.background,
        atmosphere: world.background,
        boss: world.enemyIds.find(
          (id) => world.enemyDefinitions[id]?.boss || DEFINITIONS[id]?.boss,
        ),
        enemies: world.enemyIds,
      }
    : REGIONS[id];
}
export function worldReference() {
  return {
    styles: MAP_IDS.map((id) => ({
      id,
      name: REGIONS[id].name,
      architecture: REGIONS[id].description,
      atmosphere: REGIONS[id].atmosphere,
      ...(REGIONS[id].levelRange ? { levelRange: [...REGIONS[id].levelRange] } : {}),
    })),
    enemies: Object.values(DEFINITIONS)
      .filter((entry) => entry.speed)
      .map((entry) => structuredClone(entry)),
    enemyTaxonomy: {
      categories: structuredClone(ENEMY_ARCHIVE_CATEGORIES),
      namingPattern: '[2字词缀]+[基础种]',
      categoryRequired: true,
      baseSpeciesOptionalForCustomSpecies: true,
    },
    appearances: [
      ...Object.values(DEFINITIONS).filter((entry) => entry.speed),
      ...HUMANOID_ENEMY_TEMPLATES,
    ].map(({ portrait, name }) => ({ portrait, name })),
    enemyNumbers: structuredClone(ENEMY_TIER_GUIDE),
  };
}
const number = (value, min, max, label) => {
  if (!Number.isInteger(value) || value < min || value > max) throw Error(label + '数值无效');
  return value;
};
const text = (value, min, max, label) => {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max)
    throw Error(label + '长度无效');
  return value.trim();
};
function validatedEnemyEffectTarget(effect, restoring = false) {
  if (!['damage', 'buff', 'heal', 'shield', 'mana', 'cleanse'].includes(effect.type))
    throw Error('敌人效果类型无效');
  const positive = isPositiveEnemyEffect(effect);
  const target = effect.target || (positive ? 'self' : 'opponents');
  if (!['opponents', 'self', 'allAllies', 'lowestAlly'].includes(target))
    throw Error('敌人效果目标无效');
  if (positive && target === 'opponents')
    throw Error('敌人治疗及正面状态必须指向敌方自身或敌方伙伴');
  if (effect.type === 'buff' && effect.buff === 'slow' && target === 'opponents') {
    if (restoring) return null;
    throw Error('禁止给玩家队友施加迟缓；迟缓只影响敌人的行动速度');
  }
  if (
    effect.type === 'buff' &&
    (!Object.hasOwn(BUFFS, effect.buff) ||
      EXCLUSIVE_BUFFS.includes(effect.buff) ||
      (!restoring && effect.buff === 'overload'))
  ) {
    if (restoring) return null;
    throw Error('敌人状态无效');
  }
  if (
    !restoring &&
    (effect.type === 'damage' || (effect.type === 'buff' && !positive)) &&
    target !== 'opponents'
  )
    throw Error('敌人伤害及负面状态必须指向对手目标');
  return target;
}
function validatedSlots(move) {
  const slots = move.slots || [move.slot];
  if (
    !Array.isArray(slots) ||
    !slots.length ||
    slots.length > 3 ||
    new Set(slots).size !== slots.length ||
    slots.some((slot) => !Number.isInteger(slot) || slot < 0 || slot > 2)
  )
    throw Error('敌人攻击位置无效');
  return slots;
}
function effects(list, restoring = false, boss = false) {
  if (!Array.isArray(list) || (!list.length && !restoring) || list.length > 5)
    throw Error('敌人效果数量无效');
  const tier = boss ? 'boss' : 'ordinary';
  return list.flatMap((effect) => {
    const target = validatedEnemyEffectTarget(effect, restoring);
    if (!target) return [];
    if (effect.type === 'cleanse') return [{ type: 'cleanse', target }];
    let maximum = ENEMY_DESIGN_LIMITS.support[1];
    if (effect.type === 'damage') maximum = ENEMY_DESIGN_LIMITS[tier].damage[1];
    if (effect.type === 'buff') {
      const savedDot = restoring && ['poison', 'bleed'].includes(effect.buff);
      maximum = savedDot ? ENEMY_TIER_TABLES[tier].dot.high[1] : 3;
    }
    const value = number(effect.value, 1, maximum, '效果');
    return [
      {
        type: effect.type,
        target,
        value,
        ...(effect.type === 'buff' ? { buff: effect.buff } : {}),
      },
    ];
  });
}
function tieredMoves(list) {
  if (!Array.isArray(list) || !list.length || list.length > 6) throw Error('敌人行动意图无效');
  return list.map((move) => {
    if (!Array.isArray(move.effects) || !move.effects.length || move.effects.length > 5)
      throw Error('敌人效果数量无效');
    if (move.selfShield !== undefined)
      throw Error('请将护盾作为effects中的shield效果并填power，不要填写selfShield数值');
    const compiledEffects = move.effects.map((effect) => {
      const target = validatedEnemyEffectTarget(effect, false);
      if (effect.value !== undefined)
        throw Error('新敌人请使用power档位(low/medium/high)，不能直接填写效果数值');
      if (!ENEMY_TIERS.includes(effect.power)) throw Error('敌人效果强度档位无效');
      return {
        type: effect.type,
        target,
        power: effect.power,
        ...(effect.type === 'buff' ? { buff: effect.buff } : {}),
      };
    });
    return {
      name: text(move.name, 1, 40, '意图名称'),
      slots: validatedSlots(move),
      effects: compiledEffects,
    };
  });
}
function moves(list, restoring = false, boss = false) {
  if (!Array.isArray(list) || !list.length || list.length > 6) throw Error('敌人行动意图无效');
  return list.map((move) => ({
    name: text(move.name, 1, 40, '意图名称'),
    text: text(move.text, 1, 300, '意图说明'),
    slots: validatedSlots(move),
    effects: effects(move.effects, restoring, boss),
    ...(move.selfShield ? { selfShield: number(move.selfShield, 1, 30, '护盾') } : {}),
  }));
}
function normalizeEnemyTaxonomy(enemy, restoring) {
  const { category, baseSpecies } = enemy;
  if (!restoring) {
    if (category === undefined) throw Error('敌人分类必须填写');
    if (!isEnemyCategory(category)) throw Error('敌人分类无效');
    const ordinaryBaseSpecies =
      !enemy.boss && enemy.elite !== true && category !== 'other'
        ? ENEMY_ARCHIVE_CATEGORIES.flatMap(({ species }) => species).find(
            (species) => typeof enemy.name === 'string' && enemy.name.endsWith(species),
          )
        : undefined;
    if (ordinaryBaseSpecies && baseSpecies === undefined)
      throw Error('非「其他」分类的敌人必须填写基础种');
    if (baseSpecies !== undefined) {
      const speciesCategory = enemyCategoryForSpecies(baseSpecies);
      if (!speciesCategory) throw Error('敌人基础种无效');
      if (category !== speciesCategory) throw Error('敌人分类与基础种不匹配');
      if (ordinaryBaseSpecies && baseSpecies !== ordinaryBaseSpecies)
        throw Error('敌人基础种与名称后缀不匹配');
    }
  }
  return enemyTaxonomy(enemy);
}

function hasTieredEffects(enemy) {
  return [...(enemy.intents || []), ...(enemy.enragedIntents || [])].some((move) =>
    (move?.effects || []).some((effect) => effect?.power !== undefined),
  );
}
export function normalizeEnemy(enemy, { restoring = false } = {}) {
  if (!enemy || !/^enemy-[a-z0-9-]{1,70}$/.test(enemy.id) || DEFINITIONS[enemy.id])
    throw Error('新敌人ID无效');
  if (restoring) enemy = restoreEnemyBaseValues(enemy);
  const taxonomy = normalizeEnemyTaxonomy(enemy, restoring);
  const appearances = new Set(worldReference().appearances.map((entry) => entry.portrait));
  const portrait = restoring ? restoredEnemyPortrait(enemy.portrait) : enemy.portrait;
  if (!appearances.has(portrait) || !ENEMY_ATTACKS.includes(enemy.attackStyle))
    throw Error('敌人外貌或攻击表现无效');
  if (enemy.boss !== undefined && typeof enemy.boss !== 'boolean')
    throw Error('Boss标记必须是布尔值');
  const boss = !!enemy.boss;
  const tiered =
    !restoring && (enemy.tier !== undefined || enemy.hp === undefined || hasTieredEffects(enemy));
  if (tiered) {
    if (enemy.hp !== undefined)
      throw Error('新敌人请使用tier档位(low/medium/high)，不能直接填写hp');
    if (!ENEMY_TIERS.includes(enemy.tier)) throw Error('敌人生命档位无效');
    const speed = number(enemy.speed, 1, 5, '速度');
    const intents = tieredMoves(enemy.intents);
    const enraged = enemy.enragedIntents ? tieredMoves(enemy.enragedIntents) : null;
    const compiled = compileEnemyDesign(enemy.id, enemy.tier, speed, intents, enraged, boss);
    return {
      id: enemy.id,
      name: text(enemy.name, 1, 40, '敌人名称'),
      portrait,
      color: /^#[0-9a-f]{6}$/i.test(enemy.color) ? enemy.color : '#b3a996',
      ...taxonomy,
      baseRevision: ENEMY_BASE_REVISION,
      hp: compiled.hp,
      mp: 0,
      speed,
      attackStyle: enemy.attackStyle,
      buffs: {},
      intents: compiled.intents,
      ...(boss
        ? {
            boss: true,
            phaseThreshold: 0.5,
            enragedIntents: compiled.enragedIntents,
          }
        : {}),
    };
  }
  return {
    id: enemy.id,
    name: text(enemy.name, 1, 40, '敌人名称'),
    portrait,
    color: /^#[0-9a-f]{6}$/i.test(enemy.color) ? enemy.color : '#b3a996',
    ...taxonomy,
    baseRevision: ENEMY_BASE_REVISION,
    hp: number(enemy.hp, ...ENEMY_DESIGN_LIMITS[boss ? 'boss' : 'ordinary'].hp, '生命'),
    mp: 0,
    speed: number(enemy.speed, 1, 6, '速度'),
    attackStyle: enemy.attackStyle,
    buffs: {},
    intents: moves(enemy.intents, restoring, boss),
    ...(boss
      ? {
          boss: true,
          phaseThreshold: 0.5,
          enragedIntents: moves(enemy.enragedIntents || enemy.intents, restoring, true),
        }
      : {}),
  };
}
export function normalizeWorld(
  raw,
  existing = null,
  { restoring = false, knownEnemies = {} } = {},
) {
  if (!raw || typeof raw !== 'object') throw Error('地图数据无效');
  const id = existing?.id || text(raw.id, 1, 80, '地图ID');
  if (!/^world-[a-z0-9-]+$/.test(id) && !CONTINUATION_DUNGEONS.includes(id))
    throw Error('地图ID无效');
  if (!MAP_IDS.includes(raw.map)) throw Error('地图背景无效');
  if (existing && raw.map !== existing.map) throw Error('扩充不能更换已有地图背景');
  const definitions = { ...existing?.enemyDefinitions };
  if (!Array.isArray(raw.enemies) || raw.enemies.length > (restoring ? 500 : 30))
    throw Error('新敌人列表无效');
  const added = [];
  const reused = [];
  for (const enemy of raw.enemies) {
    if (!enemy || typeof enemy.id !== 'string') throw Error('新敌人ID无效');
    const old = DEFINITIONS[enemy.id] || definitions[enemy.id] || knownEnemies[enemy.id];
    if (old) {
      if (!DEFINITIONS[enemy.id] && !definitions[enemy.id])
        definitions[enemy.id] = normalizeEnemy(old, { restoring: true });
      reused.push(enemy.id);
      continue;
    }
    if (!/^enemy-[a-z0-9-]{1,70}$/.test(enemy.id)) throw Error('新敌人ID无效');
    const definition = normalizeEnemy(enemy, { restoring });
    definitions[enemy.id] = definition;
    added.push(enemy.id);
  }
  for (const id of raw.enemyIds || [])
    if (knownEnemies[id] && !definitions[id])
      definitions[id] = normalizeEnemy(knownEnemies[id], { restoring: true });
  const ids = [
    ...new Set([...(existing?.enemyIds || []), ...(raw.enemyIds || []), ...added, ...reused]),
  ];
  if (!existing && !restoring && !ids.some((id) => (definitions[id] || DEFINITIONS[id])?.boss))
    throw Error('新世界至少需要一位Boss');
  if (
    !ids.length ||
    ids.length > 500 ||
    ids.some((id) => !(definitions[id] || DEFINITIONS[id])?.speed)
  )
    throw Error('地图敌人池无效');
  const background = text(
    raw.background,
    restoring ? 1 : 100,
    restoring ? 2000000 : 20000,
    '世界背景',
  );
  if ((existing?.background.length || 0) + background.length + 2 > 2000000)
    throw Error('世界资料过长，请先精简后再扩充');
  if (!restoring && (!Array.isArray(raw.landmarks) || raw.landmarks.length < 3))
    throw Error('世界背景至少需要三个重要事件或地点');
  const landmarks = (raw.landmarks || []).map((entry) => text(entry, 1, 1000, '事件或地点'));
  return {
    id,
    map: raw.map,
    name: existing?.name || text(raw.name, 1, 40, '世界名称'),
    background: existing ? existing.background + '\n\n' + background : background,
    landmarks: [...(existing?.landmarks || []), ...landmarks],
    enemyIds: ids,
    enemyDefinitions: definitions,
    ...(existing?.expandedAt ||
    (restoring && Number.isSafeInteger(raw.expandedAt) && raw.expandedAt > 0)
      ? { expandedAt: existing?.expandedAt || raw.expandedAt }
      : {}),
    ...(existing?.baseLevel ||
    (restoring && Number.isInteger(raw.baseLevel) && raw.baseLevel >= 1 && raw.baseLevel <= 99)
      ? { baseLevel: existing?.baseLevel || raw.baseLevel }
      : {}),
    goals: [
      ...(existing?.goals || []),
      ...(Array.isArray(raw.goals) ? raw.goals.map((goal) => text(goal, 1, 2000, '后续目标')) : []),
    ],
    continuationPrepared:
      existing?.continuationPrepared === true || (restoring && raw.continuationPrepared === true),
  };
}
export function restoreWorlds(value) {
  const worlds = [];
  for (const saved of Array.isArray(value) ? value : []) {
    try {
      if (worlds.some((world) => world.id === saved.id)) continue;
      worlds.push(
        normalizeWorld({ ...saved, enemies: Object.values(saved.enemyDefinitions || {}) }, null, {
          restoring: true,
        }),
      );
    } catch {
      /* A damaged world cannot inject unsupported combat rules. */
    }
  }
  return worlds;
}
export function validateEncounters(list, entry) {
  if (!Array.isArray(list) || list.length !== 5) throw Error('无限探索需要五场敌人配置');
  const pool = entry.world?.enemyIds || [...REGIONS[entry.map].enemies, REGIONS[entry.map].boss];
  const definitions = { ...DEFINITIONS, ...entry.world?.enemyDefinitions };
  return list.map((room, index) => {
    const ids = room.enemyIds;
    if (
      !Array.isArray(ids) ||
      ids.length < 1 ||
      ids.length > 3 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !pool.includes(id))
    )
      throw Error('战斗敌人不属于当前世界的敌人池');
    if (index === 4 && !ids.some((id) => definitions[id].boss))
      throw Error('最终战必须包含当前世界的Boss');
    return { enemyIds: [...ids] };
  });
}
