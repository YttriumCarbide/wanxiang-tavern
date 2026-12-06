import { materializeEquipment } from './equipment-materialize.js';
export {
  materializeEquipment,
  normalizeEquipment,
  restoreEquipment,
} from './equipment-materialize.js';
import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CRAFT_CATEGORIES,
  EQUIPMENT_SLOT_ORDER,
  inferLegacyEquipmentCategory,
  normalizeEquipmentCategory,
  resolveEquipmentTemplate,
} from './equipment-slots.js';
export {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CRAFT_CATEGORIES,
  EQUIPMENT_SLOT_ORDER,
  hasLegacyCategorizedEquipment,
  inferLegacyEquipmentCategory,
  normalizeEquipmentCategory,
  resolveEquipmentTemplate,
} from './equipment-slots.js';
export { applyEquipment } from './equipment-combat.js';
export {
  upgradeToV2GearModel,
  localEquipmentDescriptor,
  grantDecoration,
  socketDecoration,
  unsocketDecoration,
  returnSocketedDecorations,
  materializeV2Equipment,
} from './equipment-v2.js';

import {
  EQUIPMENT_QUALITIES,
  clampEquipmentLevel,
  hashSeed,
  qualityFromValue,
  resolveEquipmentQuality,
} from './equipment-scale.js';
export {
  EQUIPMENT_QUALITIES,
  EQUIPMENT_QUALITY_ORDER,
  EQUIPMENT_STATS,
  STAT_UNIT_COSTS,
  clampEquipmentLevel,
  equipmentBudget,
  equipmentCost,
  hashSeed,
  levelStatScale,
  qualityFromValue,
  resolveEquipmentQuality,
  rollEquipmentQuality,
} from './equipment-scale.js';
import { encounterLevel } from './enemy-growth.js';
import { findGemById, gemBonusText } from './content/gems.js';
import {
  compileEquippedSkillRules,
  addSocketedDecorationDefinitions,
  instantiateEquipmentFromDescriptor as instantiateEquipmentDescriptor,
  localEquipmentDescriptor,
  materializeV2Equipment,
  reforgeEquipmentInstance,
  scaleGearBase,
  returnSocketedDecorations,
  upgradeToV2GearModel,
} from './equipment-v2.js';

/**
 * @typedef {object} EquipmentVariableDescriptor
 * @property {string} id
 * @property {string} name
 * @property {string} flavor
 * @property {number} value
 * @property {'weapon'|'armor'|'pendant'} [category]
 * @property {number} [level]
 * @property {string} [quality]
 * @property {number} [seed]
 * @property {object} [source]
 */

/**
 * Build legal equipment dimensions from the variable API's name/value/flavor shell.
 * Pass the library in options.library to use the current unlocked level when descriptor.level is absent.
 * @param {EquipmentVariableDescriptor} descriptor
 * @param {object} [options]
 */
export function instantiateEquipmentFromDescriptor(descriptor, options = {}) {
  const defaultLevel =
    options.defaultLevel ??
    (options.library ? maxUnlockedEquipmentLevel(options.library) : undefined);
  return instantiateEquipmentDescriptor(descriptor, {
    ...options,
    ...(defaultLevel === undefined ? {} : { defaultLevel }),
  });
}

export function equipmentInstanceView(template, instance = null) {
  if (!template) return null;
  return { ...structuredClone(template), ...(instance ? structuredClone(instance) : {}) };
}

export function favoriteEquipment(library, id) {
  const state = library.equipment;
  if (!state.catalog.some((item) => item.id === id)) throw Error('装备方案不存在');
  state.favorites ||= [];
  state.favorites = state.favorites.includes(id)
    ? state.favorites.filter((key) => key !== id)
    : [...state.favorites, id];
}

export function deleteEquipmentPlan(library, id) {
  const state = library.equipment;
  if (!state.catalog.some((item) => item.id === id)) throw Error('装备方案不存在');
  state.hidden = [...new Set([...(state.hidden || []), id])];
  state.favorites = (state.favorites || []).filter((key) => key !== id);
}

/** Maximum equipment level unlocked across party growth, explored frontiers, and loot archives. */
export function maxUnlockedEquipmentLevel(library) {
  let maxLevel = 1;
  for (const member of library?.characters || []) {
    maxLevel = Math.max(maxLevel, Number(member?.growth?.level) || 1);
  }
  for (const item of library?.archives?.items || []) {
    maxLevel = Math.max(maxLevel, Number(item?.level) || 1);
  }
  for (const owned of library?.equipment?.owned || []) {
    maxLevel = Math.max(maxLevel, Number(owned?.level) || 1);
  }
  for (const [map, state] of Object.entries(library?.exploration || {})) {
    if (!state || typeof state !== 'object') continue;
    if (Array.isArray(state.frontier)) {
      for (const node of state.frontier) {
        maxLevel = Math.max(maxLevel, encounterLevel({ ...node, map: node.map || map }));
      }
    }
    if (state.world?.sites) {
      for (let seq = 0; seq < (state.clears || 0); seq++) {
        maxLevel = Math.max(maxLevel, encounterLevel({ map, sequence: seq, world: state.world }));
      }
    }
  }
  return clampEquipmentLevel(maxLevel);
}

export function migrateLegacyEquipmentArchives(library) {
  if (!library?.equipment || !Array.isArray(library.archives?.items)) return [];
  const migrated = [];
  for (const archived of library.archives.items) {
    if (
      !archived ||
      archived.refinedTemplateId ||
      ['gem', 'decoration'].includes(archived.category)
    )
      continue;
    const sourceName = String(archived.name || '').trim();
    const sourceDescription = String(archived.description || '').trim();
    const value = Math.max(0, Math.trunc(Number(archived.value) || 0));
    const existing = library.equipment.catalog.find(
      (item) =>
        item.sourceName === sourceName &&
        item.sourceDescription === sourceDescription &&
        item.price === value &&
        item.map === (archived.map || archived.source?.map || 'ruins'),
    );
    if (existing) {
      archived.refinedTemplateId = existing.id;
      continue;
    }
    const category =
      normalizeEquipmentCategory(archived.category) ||
      inferLegacyEquipmentCategory(sourceName, archived.id);
    const baseId = `archive-gear-${hashSeed(`${archived.id || sourceName}:${value}`)}`;
    let id = baseId;
    let suffix = 1;
    while (library.equipment.catalog.some((item) => item.id === id)) id = `${baseId}-${suffix++}`;
    const template = upgradeToV2GearModel(
      { ...archived, category, name: sourceName || '遗留装备', flavor: sourceDescription, value },
      { id, kind: 'archive', level: maxUnlockedEquipmentLevel(library) },
    );
    library.equipment.catalog.push(template);
    archived.refinedTemplateId = id;
    migrated.push(template);
  }
  return migrated;
}
export function reforgeCost(template, instance) {
  const tier =
    EQUIPMENT_QUALITIES[resolveEquipmentQuality(instance?.quality, template?.price)].tier;
  const level = clampEquipmentLevel(instance?.level || template?.level || 1);
  return Math.max(3, Math.ceil(((template?.price || 10) * 0.35 + level * 1.2) * (tier * 0.45)));
}

export function temperCost(template, instance, targetLevel = (instance?.level || 1) + 1) {
  const tier =
    EQUIPMENT_QUALITIES[resolveEquipmentQuality(instance?.quality, template?.price)].tier;
  const current = clampEquipmentLevel(instance?.level || template?.level || 1);
  const delta = Math.max(1, clampEquipmentLevel(targetLevel) - current);
  return Math.max(4, Math.ceil(delta * (2.5 + tier * 1.6 + (template?.price || 10) * 0.06)));
}

export function dismantleEther(template, instance) {
  const invested = Math.max(0, Math.trunc(Number(instance?.investedEther) || 0));
  const baseValue = Number(template?.value ?? template?.price ?? instance?.value ?? 0);
  const qualityBase = { common: 2, uncommon: 3, rare: 4, epic: 8, legendary: 16 };
  const quality = resolveEquipmentQuality(template?.quality ?? instance?.quality);
  const base =
    template || instance
      ? baseValue > 0
        ? Math.max(1, Math.floor(baseValue * 0.25))
        : qualityBase[quality] || 2
      : 0;
  return base + Math.floor(invested * 0.4);
}

export function blacksmithSaleGold(template) {
  const price = Math.max(0, Number(template?.price) || 0);
  return price > 0 ? Math.max(1, Math.floor(price * 0.6)) : 0;
}

export function blacksmithSaleFits(library, template) {
  return (library.inventory.gold || 0) + blacksmithSaleGold(template) <= 999999999;
}

export function buyEquipment(library, templateId, instanceId, options = {}) {
  return addEquipmentInstance(library, templateId, instanceId, options, true);
}

export function grantEquipment(library, templateId, instanceId, options = {}) {
  return addEquipmentInstance(library, templateId, instanceId, options, false);
}

/** Variable API equipment shells are earned loot once per completed run. */
export function deliverJourneyEquipment(library) {
  const { catalog, owned, hidden } = library.equipment;
  const delivered = [];
  for (const template of catalog) {
    if (
      !template.id.startsWith('variable-') ||
      !template.source?.runId ||
      template.lootReceived ||
      hidden?.includes(template.id)
    )
      continue;
    if (owned.some((item) => item.templateId === template.id)) {
      template.lootReceived = true;
      continue;
    }
    if (owned.length >= 1000) break;
    const item = grantEquipment(library, template.id, `loot-${template.id}`, {
      seed: template.seed ?? hashSeed(template.id),
    });
    item.source = structuredClone(template.source);
    template.lootReceived = true;
    delivered.push(item);
  }
  return delivered;
}

function addEquipmentInstance(library, templateId, instanceId, options, purchase) {
  const template = library.equipment.catalog.find((item) => item.id === templateId);
  if (!template || library.equipment.hidden?.includes(templateId)) throw Error('装备方案已删除');
  if (purchase && library.inventory.ether < template.price) throw Error('以太不足');
  if (library.equipment.owned.length >= 1000) throw Error('装备背包已满');
  if (library.equipment.owned.some((item) => item.id === instanceId)) throw Error('装备标识重复');
  const level = clampEquipmentLevel(options.level ?? template.level ?? 1);
  const quality = resolveEquipmentQuality(options.quality ?? template.quality, template.price);
  const seed =
    options.seed !== undefined
      ? Number(options.seed) >>> 0
      : hashSeed(`${instanceId}:${library.equipment.owned.length}:${Date.now()}`);
  const rolled =
    template.skillGrants || template.sockets
      ? materializeV2Equipment(template, { level, quality, seed, instanceId })
      : materializeEquipment({
          design: template.design,
          stats: template.stats,
          rules: template.rules,
          level,
          quality,
          seed,
        });
  if (purchase) library.inventory.ether -= template.price;
  library.equipment.owned.push({
    id: instanceId,
    templateId,
    category: template.category,
    investedEther: purchase ? Math.max(0, Math.trunc(Number(template.price) || 0)) : 0,
    ...rolled,
  });
  return library.equipment.owned.at(-1);
}

function createSeededRandom(seed) {
  let state = (hashSeed(String(seed ?? 'voucher')) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resolve protagonist current level from library party/characters (clamped to 1..99). */
export function protagonistLevel(library) {
  const chars = Array.isArray(library?.characters) ? library.characters : [];
  const protagonist =
    chars.find((item) => item?.id && item.id === library?.protagonistId) ||
    chars.find((item) => item?.protagonist === true || item?.role === 'protagonist') ||
    chars[0];
  return clampEquipmentLevel(Number(protagonist?.growth?.level ?? protagonist?.level ?? 1) || 1);
}

/** Voucher exchange creates a ready-to-use local descriptor at the unlocked frontier. */
export function rollVoucherEquipmentSpec(library, options = {}) {
  const rand =
    typeof options.random === 'function'
      ? options.random
      : options.seed !== undefined
        ? createSeededRandom(options.seed)
        : Math.random;
  const qualityWeights = Object.entries(EQUIPMENT_QUALITIES).map(([id, quality]) => [
    id,
    quality.weight,
  ]);
  const totalWeight = qualityWeights.reduce((sum, [, weight]) => sum + weight, 0);
  let ticket = rand() * totalWeight;
  let quality = 'common';
  for (const [id, weight] of qualityWeights) {
    ticket -= weight;
    if (ticket < 0) {
      quality = id;
      break;
    }
  }
  if (options.quality && EQUIPMENT_QUALITIES[options.quality]) quality = options.quality;
  const category =
    options.category && EQUIPMENT_CRAFT_CATEGORIES.includes(options.category)
      ? options.category
      : EQUIPMENT_CRAFT_CATEGORIES[Math.floor(rand() * EQUIPMENT_CRAFT_CATEGORIES.length)];
  const heroLv = protagonistLevel(library);
  const downSpread = Math.max(2, Math.round(heroLv * 0.25));
  const upSpread = Math.max(2, Math.round(heroLv * 0.18));
  const minLevel = clampEquipmentLevel(Math.max(1, heroLv - downSpread));
  const maxLevel = clampEquipmentLevel(Math.min(99, heroLv + upSpread));
  const u1 = Math.max(1e-7, Number(options.unitNormals?.[0] ?? rand()));
  const u2 = Number(options.unitNormals?.[1] ?? rand());
  const zNorm = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const sigma = Math.max(1, (maxLevel - minLevel) / 3.6);
  const level = Math.max(minLevel, Math.min(maxLevel, Math.round(heroLv + zNorm * sigma)));
  const seed =
    options.seed === undefined ? Math.floor(rand() * 0xffffffff) : hashSeed(options.seed);
  const id =
    options.id ||
    `voucher-${Date.now().toString(36)}-${Math.floor(rand() * 0xffffff).toString(16)}`;
  const local = localEquipmentDescriptor(category, quality, `${id}:${seed}`);
  return { ...local, id, level, seed, bounds: { minLevel, maxLevel }, voucherForged: true };
}

/** Grant a preset gem directly into inventory without going through ether crafting. */
export function grantGem(library, gemId, instanceId) {
  const gem = findGemById(gemId);
  if (!gem) throw Error('宝石预设不存在');
  if (!library?.equipment?.owned) throw Error('装备背包未初始化');
  if (library.equipment.owned.length >= 1000) throw Error('装备背包已满');
  if (library.equipment.owned.some((item) => item.id === instanceId)) throw Error('宝石标识重复');
  const entry = {
    id: instanceId,
    templateId: gem.id,
    category: 'gem',
    level: 1,
    quality: gem.quality,
    stats: {},
    rules: [],
    investedEther: 0,
    dcBonus: structuredClone(gem.dcBonus),
    description: gemBonusText(gem.dcBonus),
    flavor: gem.flavor,
  };
  library.equipment.owned.push(entry);
  return entry;
}

function ownedWithTemplate(library, instanceId) {
  const instance = library.equipment?.owned.find((item) => item.id === instanceId);
  if (!instance) throw Error('未持有该装备实例');
  const template = resolveEquipmentTemplate(library, instance.templateId);
  if (!template) throw Error('装备蓝图不存在');
  return { instance, template };
}

function reforgeShapeSnapshot(instance) {
  return {
    level: clampEquipmentLevel(instance.level || 1),
    category: instance.category,
    quality: instance.quality,
    stats: structuredClone(instance.stats || {}),
    skillGrants: structuredClone(instance.skillGrants || []),
    sockets: structuredClone(instance.sockets || []),
    statRanges: structuredClone(instance.statRanges || {}),
    statBasis: structuredClone(
      instance.statBasis || {
        level: instance.level || 1,
        stats: instance.stats || {},
        statRanges: instance.statRanges || {},
      },
    ),
    budget: structuredClone(instance.budget || {}),
    rollPercent: instance.rollPercent,
  };
}

export function prepareReforgeEquipment(library, instanceId, seed = null) {
  const { instance, template } = ownedWithTemplate(library, instanceId);
  if (template.category === 'gem') throw Error('宝石专注于 DC 检定加成，无需重铸');
  const nextSeed =
    seed !== null && seed !== undefined
      ? Number(seed) >>> 0
      : hashSeed(
          instanceId + ':reforge:' + (instance.seed ?? 1) + ':' + Date.now() + ':' + Math.random(),
        );
  const initialShape = structuredClone(instance.reforgeBase || reforgeShapeSnapshot(instance));
  const { instance: localCandidate, changes } = reforgeEquipmentInstance(initialShape, {
    seed: nextSeed,
    level: instance.level || template.level || 1,
    quality: instance.quality || template.quality || qualityFromValue(template.price),
    category: template.category,
  });
  const after = {
    ...structuredClone(instance),
    ...structuredClone(localCandidate),
    id: instance.id,
    templateId: template.id,
    category: template.category,
    investedEther: instance.investedEther,
    socketedDecorationIds: Array(localCandidate.sockets.length).fill(null),
  };
  return {
    instanceId,
    templateId: template.id,
    cost: reforgeCost(template, instance),
    before: structuredClone(instance),
    after,
    template: structuredClone(template),
    initialShape,
    changes,
    seed: nextSeed,
  };
}

export function confirmReforgeEquipment(library, pending) {
  if (!pending || typeof pending.instanceId !== 'string') throw Error('重铸预览已失效');
  const { instance, template } = ownedWithTemplate(library, pending.instanceId);
  if (template.id !== pending.templateId) throw Error('重铸装备已变化');
  if (pending.before && JSON.stringify(instance) !== JSON.stringify(pending.before))
    throw Error('装备已变化，请重新生成重铸方案');
  const investedEther = instance.investedEther;
  const initialShape = structuredClone(
    instance.reforgeBase || pending.initialShape || reforgeShapeSnapshot(instance),
  );
  returnSocketedDecorations(library, instance);
  Object.assign(instance, structuredClone(pending.after));
  delete instance.description;
  instance.investedEther = investedEther;
  instance.templateId = template.id;
  instance.category = template.category;
  instance.reforgeBase = initialShape;
  instance.socketedDecorationIds = Array(instance.sockets?.length || 0).fill(null);
  delete instance.socketedDecorations;
  return instance;
}

export function reforgeEquipment(library, instanceId, seed = null) {
  const pending = prepareReforgeEquipment(library, instanceId, seed);
  if ((library.inventory.gold || 0) < pending.cost) throw Error('金币不足以重铸属性');
  library.inventory.gold -= pending.cost;
  return confirmReforgeEquipment(library, pending);
}
export function temperEquipment(library, instanceId, targetLevel = null) {
  const { instance, template } = ownedWithTemplate(library, instanceId);
  if (template.category === 'gem') throw Error('宝石专注于 DC 检定加成，无需淬炼');
  const currentLevel = clampEquipmentLevel(instance.level || template.level || 1);
  const maxUnlocked = maxUnlockedEquipmentLevel(library);
  const desired = targetLevel === null ? currentLevel + 1 : clampEquipmentLevel(targetLevel);
  if (desired <= currentLevel) throw Error('目标等级必须高于当前等级');
  if (desired > maxUnlocked) throw Error(`当前最高只解锁到 Lv.${maxUnlocked}`);
  const cost = temperCost(template, instance, desired);
  if ((library.inventory.gold || 0) < cost) throw Error('金币不足以淬炼升级');
  let rolled;
  if (template.skillGrants || template.sockets || instance.skillGrants || instance.sockets) {
    const sockets = structuredClone(instance.sockets || template.sockets || []);
    rolled = {
      ...structuredClone(instance),
      level: desired,
      quality: instance.quality || template.quality,
      ...scaleGearBase({ ...template, ...instance }, desired),
      rules: structuredClone(instance.rules || template.rules || []),
      skillGrants: structuredClone(instance.skillGrants || template.skillGrants || []),
      sockets,
      socketedDecorationIds: structuredClone(
        instance.socketedDecorationIds || Array(sockets.length).fill(null),
      ),
    };
  } else {
    rolled = materializeEquipment({
      design: template.design,
      stats: instance.stats || template.stats,
      rules: instance.rules || template.rules,
      level: desired,
      quality: instance.quality || template.quality || qualityFromValue(template.price),
      seed: instance.seed ?? hashSeed(`${instance.id}:${template.id}`),
    });
  }
  library.inventory.gold -= cost;
  Object.assign(instance, rolled);
  return instance;
}

function removeUnequippedGear(library, instanceId, action) {
  const { instance, template } = ownedWithTemplate(library, instanceId);
  if (library.characters?.some((member) => member.equipment?.includes(instanceId))) {
    throw Error(`该装备正在穿戴中，请先卸下再${action}`);
  }
  returnSocketedDecorations(library, instance);
  library.equipment.owned = library.equipment.owned.filter((item) => item.id !== instanceId);
  return { instance, template };
}

export function sellEquipmentToBlacksmith(library, instanceId) {
  const { template } = ownedWithTemplate(library, instanceId);
  if (template.category === 'gem') throw Error('第四槽宝石不可在铁匠铺出售');
  if (!blacksmithSaleFits(library, template)) throw Error('金币将超过持有上限');
  removeUnequippedGear(library, instanceId, '出售');
  const payment = blacksmithSaleGold(template);
  library.inventory.gold = (library.inventory.gold || 0) + payment;
  return payment;
}

export function dismantleEquipment(library, instanceId) {
  const { instance, template } = removeUnequippedGear(library, instanceId, '分解');
  const refund = dismantleEther(template, instance);
  library.inventory.ether = Math.min(999999999, (library.inventory.ether || 0) + refund);
  return refund;
}

export function equip(library, characterId, slot, instanceId) {
  const member = library.characters.find((item) => item.id === characterId);
  if (!member || !Number.isInteger(slot) || slot < 0 || slot >= EQUIPMENT_SLOT_ORDER.length)
    throw Error('装备槽无效');
  const slotCategory = EQUIPMENT_SLOT_ORDER[slot];
  if (instanceId && !library.equipment.owned.some((item) => item.id === instanceId))
    throw Error('未持有该装备');
  if (instanceId && library.characters.some((item) => item.equipment?.includes(instanceId)))
    throw Error('该装备已被使用，请先卸下');
  if (instanceId) {
    const instance = library.equipment.owned.find((item) => item.id === instanceId);
    const template = resolveEquipmentTemplate(library, instance?.templateId);
    const name = template?.name;
    if (
      equippedDefinitions(library, member).some(
        (item) => item.name === name && member.equipment?.[slot] !== item.id,
      )
    )
      throw Error('同名装备每名角色只能装备一件');
    if (template?.category && template.category !== slotCategory) {
      throw Error(`该槽位只能装备${EQUIPMENT_CATEGORIES[slotCategory].label}`);
    }
  }
  member.equipment ||= [null, null, null, null];
  while (member.equipment.length < EQUIPMENT_SLOT_ORDER.length) member.equipment.push(null);
  member.equipment = member.equipment.slice(0, EQUIPMENT_SLOT_ORDER.length);
  member.equipment[slot] = instanceId || null;
}

export function equippedDefinitions(library, member) {
  const names = new Set();
  const definitions = (member.equipment || [])
    .slice(0, EQUIPMENT_SLOT_ORDER.length)
    .map((id) => {
      if (!id) return null;
      const instance = library.equipment?.owned.find((item) => item.id === id);
      const template = resolveEquipmentTemplate(library, instance?.templateId);
      if (!template) return null;
      const stats = instance.stats || template.stats || {};
      const rules = instance.rules || template.rules || [];
      const dcBonus = instance.dcBonus || template.dcBonus;
      return {
        ...structuredClone(template),
        id,
        templateId: template.id,
        category: template.category,
        level: clampEquipmentLevel(instance.level ?? template.level ?? 1),
        quality: resolveEquipmentQuality(instance.quality ?? template.quality, template.price),
        ...(instance.seed !== undefined ? { seed: instance.seed } : {}),
        stats: structuredClone(stats),
        rules: structuredClone(rules),
        skillGrants: structuredClone(instance.skillGrants || template.skillGrants || []),
        sockets: structuredClone(instance.sockets || template.sockets || []),
        socketedDecorationIds: structuredClone(
          instance.socketedDecorationIds ||
            instance.socketed ||
            template.socketedDecorationIds ||
            [],
        ),
        ...(dcBonus ? { dcBonus: structuredClone(dcBonus) } : {}),
        ...(instance.statRanges ? { statRanges: structuredClone(instance.statRanges) } : {}),
        ...(Number.isInteger(instance.rollPercent) ? { rollPercent: instance.rollPercent } : {}),
        ...(instance.description ? { description: instance.description } : {}),
      };
    })
    .filter((item) => item && !names.has(item.name) && names.add(item.name));
  const withSocketed = addSocketedDecorationDefinitions(
    definitions,
    library.equipment?.decorations || [],
  );
  const skillRules = compileEquippedSkillRules(withSocketed);
  if (skillRules.length) {
    withSocketed.push({
      id: 'equipment-skills:' + member.id,
      name: '装备技能汇总',
      category: 'passive',
      level: 1,
      stats: {},
      rules: skillRules,
    });
  }
  return withSocketed;
}

/** Aggregate base stat bonuses and gem DC bonuses across a unit's equipped gear. */
export function summarizeEquippedStats(equipmentList = []) {
  const stats = {};
  const dcBonus = {};
  let manaCost = 0;
  let limit = 0;
  for (const item of equipmentList || []) {
    if (!item || item.category === 'passive') continue;
    for (const [key, value] of Object.entries(item.stats || {})) {
      if (!value) continue;
      if (key === 'manaCost') manaCost += value;
      else if (key === 'limit') limit += value;
      else stats[key] = (stats[key] || 0) + value;
    }
    for (const [attr, value] of Object.entries(item.dcBonus || {})) {
      if (value) dcBonus[attr] = (dcBonus[attr] || 0) + value;
    }
  }
  if (manaCost) stats.manaCost = Math.min(4, manaCost);
  if (limit) stats.limit = limit;
  return { stats, dcBonus };
}
