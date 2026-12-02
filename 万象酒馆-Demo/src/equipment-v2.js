import {
  EQUIPMENT_QUALITIES,
  STAT_UNIT_COSTS,
  clampEquipmentLevel,
  createRng,
  equipmentBudget,
  hashSeed,
  levelStatScale,
  resolveEquipmentQuality,
} from './equipment-scale.js';
import {
  EQUIPMENT_SKILL_LIST,
  compileCharacterEquipmentSkills,
  normalizeSkillGrants,
  skillGrantsBudgetCost,
} from './content/equipment-skills.js';
import {
  DECORATION_POOL,
  normalizeEquipmentSockets,
  normalizeSocketedIds,
  findDecorationById,
  findDecorationBySkill,
  restoreDecorations,
} from './content/decorations.js';
import { EQUIPMENT_CRAFT_CATEGORIES, inferLegacyEquipmentCategory } from './equipment-slots.js';
import { equipmentDescription } from './skill-text.js';

const SOCKET_COSTS = Object.freeze({ 1: 3, 2: 6, 3: 10 });
const PRIMARY_STAT_POOLS = Object.freeze({
  weapon: Object.freeze(['attack', 'skillDamage']),
  armor: Object.freeze(['hp', 'startingShield']),
});
const CATEGORY_WEIGHTS = Object.freeze({
  weapon: Object.freeze({
    attack: 9,
    skillDamage: 9,
    hp: 1,
    mp: 2,
    startingShield: 1,
    manaCost: 1,
    limit: 1,
  }),
  armor: Object.freeze({
    startingShield: 8,
    hp: 8,
    mp: 3,
    skillDamage: 3,
    attack: 2,
    manaCost: 1,
    limit: 1,
  }),
  pendant: Object.freeze({
    mp: 11,
    manaCost: 5,
    limit: 2,
    hp: 2,
    attack: 1,
    skillDamage: 1,
    startingShield: 1,
  }),
});
const SOCKET_PROFILES = Object.freeze({
  common: Object.freeze({
    counts: [
      [0, 80],
      [1, 20],
    ],
    sizes: [[1, 100]],
  }),
  uncommon: Object.freeze({
    counts: [
      [0, 50],
      [1, 50],
    ],
    sizes: [
      [1, 85],
      [2, 15],
    ],
  }),
  rare: Object.freeze({
    counts: [
      [1, 75],
      [2, 25],
    ],
    sizes: [
      [1, 70],
      [2, 30],
    ],
  }),
  epic: Object.freeze({
    counts: [
      [1, 35],
      [2, 55],
      [3, 10],
    ],
    sizes: [
      [1, 45],
      [2, 55],
    ],
  }),
  legendary: Object.freeze({
    counts: [
      [2, 70],
      [3, 30],
    ],
    sizes: [
      [1, 35],
      [2, 65],
    ],
  }),
});

function maxInnateSkills(tier) {
  return tier <= 3 ? 1 : 2;
}

function maxSocketsForQuality(quality) {
  const counts = SOCKET_PROFILES[quality]?.counts || [[1, 100]];
  return Math.max(...counts.map(([count]) => count));
}

function weightedPick(entries, rng) {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let ticket = rng() * total;
  for (const [value, weight] of entries) {
    ticket -= weight;
    if (ticket < 0) return value;
  }
  return entries.at(-1)?.[0];
}

function pickSockets(quality, budget, rng) {
  const profile = SOCKET_PROFILES[quality];
  const desired = weightedPick(profile.counts, rng);
  const sockets = [];
  let spent = 0;
  for (let index = 0; index < desired; index += 1) {
    let size = weightedPick(profile.sizes, rng);
    if (quality === 'legendary' && index === 0) size = Math.max(2, size);
    if (spent + SOCKET_COSTS[size] > budget * 0.34) {
      const affordable = [3, 2, 1].find(
        (candidate) => spent + SOCKET_COSTS[candidate] <= budget * 0.34,
      );
      if (!affordable) break;
      size = affordable;
    }
    sockets.push(size);
    spent += SOCKET_COSTS[size];
  }
  return { sockets: sockets.sort((a, b) => b - a), spent };
}

function eligibleStats(category, tier) {
  return Object.entries(CATEGORY_WEIGHTS[category]).filter(([key]) => {
    if (key === 'manaCost') return tier >= 3;
    if (key === 'limit') return tier >= 4;
    return true;
  });
}

function minimumStatCost(key, level) {
  return STAT_UNIT_COSTS[key] / levelStatScale(key, level);
}

function skillRoom(budget, sockets) {
  return Math.max(0, budget - sockets.spent - Math.ceil(budget * 0.28));
}

function skillCandidates(category, tier, room, occupied = new Set()) {
  const maxSlot = Math.min(2, tier >= 3 ? 2 : 1);
  const eligible = EQUIPMENT_SKILL_LIST.filter(
    (skill) => skill.slotSize <= maxSlot && skill.budgetCost <= room && !occupied.has(skill.id),
  );
  const preferred = eligible.filter((skill) => (skill.slotWeights?.[category] || 0) > 0);
  const pool = preferred.length ? preferred : eligible;
  return pool.map((skill) => [skill, skill.slotWeights?.[category] || 1]);
}

function rollSkills(category, tier, budget, sockets, rng, preferredSkillId = '') {
  const maxSkills = maxInnateSkills(tier);
  const room = skillRoom(budget, sockets);
  const grants = [];
  const occupied = new Set();
  let spent = 0;
  for (let index = 0; index < maxSkills; index += 1) {
    const candidates = skillCandidates(category, tier, room - spent, occupied);
    const extraChance = tier >= 5 ? 0.55 : 0.45;
    if (!candidates.length || (index > 0 && rng() >= extraChance)) break;
    const preferred =
      index === 0 ? candidates.find(([candidate]) => candidate.id === preferredSkillId)?.[0] : null;
    const skill = preferred || weightedPick(candidates, rng);
    const canAddSecondPoint =
      tier === 5 && skill.maxLevel > 1 && spent + skill.budgetCost * 2 <= room;
    const points = canAddSecondPoint && rng() < 0.15 ? 2 : 1;
    grants.push({ skillId: skill.id, points });
    occupied.add(skill.id);
    spent += skill.budgetCost * points;
  }
  return { grants: normalizeSkillGrants(grants), spent };
}

function rollBaseStats(category, tier, level, availableBudget, rng) {
  const count = tier <= 1 ? 1 : tier <= 3 ? 2 : tier === 4 && rng() < 0.4 ? 2 : 3;
  const source = eligibleStats(category, tier);
  const keys = [];
  let remaining = availableBudget;
  const primaryPool = PRIMARY_STAT_POOLS[category];
  if (primaryPool) {
    const primaryCandidates = source.filter(
      ([key]) => primaryPool.includes(key) && minimumStatCost(key, level) <= remaining + 1e-8,
    );
    if (primaryCandidates.length) {
      const primaryKey = weightedPick(primaryCandidates, rng);
      keys.push(primaryKey);
      remaining -= minimumStatCost(primaryKey, level);
    }
  }
  while (keys.length < count) {
    const candidates = source.filter(
      ([key]) => !keys.includes(key) && minimumStatCost(key, level) <= remaining + 1e-8,
    );
    if (!candidates.length) break;
    const key = weightedPick(candidates, rng);
    keys.push(key);
    remaining -= minimumStatCost(key, level);
  }
  const priorities = keys.map(() => 0.75 + rng() * 0.55);
  let totalWeight = priorities.reduce((sum, value) => sum + value, 0);
  const minimumCost = keys.reduce((sum, key) => sum + minimumStatCost(key, level), 0);
  let spare = Math.max(0, availableBudget - minimumCost);
  const stats = {};
  const statRanges = {};
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    const unit = minimumStatCost(key, level);
    const center = 1 + (spare * priorities[index]) / (totalWeight * unit);
    let min = 1;
    let max = 1;
    if (key === 'manaCost') max = tier >= 5 && center >= 2 ? 2 : 1;
    else if (key !== 'limit') {
      min = Math.max(1, Math.floor(center * 0.85));
      max = Math.max(min, Math.floor(center * 1.15));
    }
    max = Math.min(max, 1 + Math.floor((spare + 1e-8) / unit));
    min = Math.min(min, max);
    const value = min + Math.floor(rng() * (max - min + 1));
    stats[key] = value;
    statRanges[key] = [min, max];
    spare = Math.max(0, spare - (value - 1) * unit);
    totalWeight -= priorities[index];
  }
  const scalableKeys = keys.filter((key) => key !== 'limit' && key !== 'manaCost');
  let cursor = 0;
  while (scalableKeys.length && cursor < scalableKeys.length * 64) {
    let progressed = false;
    for (const key of scalableKeys) {
      const unit = minimumStatCost(key, level);
      if (unit <= spare + 1e-8) {
        stats[key] += 1;
        statRanges[key][1] = Math.max(statRanges[key][1], stats[key]);
        spare = Math.max(0, spare - unit);
        progressed = true;
      }
    }
    if (!progressed) break;
    cursor += 1;
  }
  return { stats, statRanges };
}

function normalizeDescriptor(descriptor, options = {}) {
  if (!descriptor || typeof descriptor !== 'object') throw Error('装备描述无效');
  const id = String(descriptor.id || '').trim();
  const name = String(descriptor.name || '').trim();
  if (!id || id.length > 200 || !name || name.length > 60) throw Error('装备标识或名称无效');
  const value = Math.max(
    0,
    Math.min(10000, Math.trunc(Number(descriptor.value ?? descriptor.price) || 0)),
  );
  const category =
    descriptor.category && EQUIPMENT_CRAFT_CATEGORIES.includes(descriptor.category)
      ? descriptor.category
      : inferLegacyEquipmentCategory(name, id);
  const level = clampEquipmentLevel(options.level ?? descriptor.level ?? options.defaultLevel ?? 1);
  const quality = resolveEquipmentQuality(options.quality ?? descriptor.quality, value || 10);
  const seed = Number.isInteger(options.seed ?? descriptor.seed)
    ? Number(options.seed ?? descriptor.seed) >>> 0
    : hashSeed(`${id}:${name}:${value}:${options.visitId || ''}`);
  return {
    id,
    name,
    flavor: String(descriptor.flavor ?? descriptor.description ?? '')
      .trim()
      .slice(0, 500),
    value,
    category,
    level,
    quality,
    seed,
    preferredSkillId: EQUIPMENT_SKILL_LIST.some((skill) => skill.id === descriptor.preferredSkillId)
      ? descriptor.preferredSkillId
      : '',
    source:
      descriptor.source && typeof descriptor.source === 'object'
        ? structuredClone(descriptor.source)
        : undefined,
  };
}

/** Pure local fallback shell for voucher redemption and offline drops. */
export function localEquipmentDescriptor(category, quality, seed) {
  const normalizedCategory = EQUIPMENT_CRAFT_CATEGORIES.includes(category) ? category : 'weapon';
  const qualityKey = resolveEquipmentQuality(quality, 10);
  const qualityTier = EQUIPMENT_QUALITIES[qualityKey].tier;
  const partNames = { weapon: '武器', armor: '护甲', pendant: '挂坠' };
  const nameRng = createRng(hashSeed(`${seed}:local-name`));
  const gearSeed = hashSeed(`${seed}:gear`);
  const budget = equipmentBudget({ quality: qualityKey });
  const sockets = pickSockets(qualityKey, budget, createRng(gearSeed));
  const candidates = skillCandidates(normalizedCategory, qualityTier, skillRoom(budget, sockets));
  const preferredSkill = candidates.length
    ? weightedPick(candidates, nameRng)
    : EQUIPMENT_SKILL_LIST[0];
  const value = { common: 10, uncommon: 30, rare: 60, epic: 100, legendary: 160 }[qualityKey];
  const id = `local-${normalizedCategory}-${hashSeed(`${seed}:${qualityKey}`)}`;
  return {
    id,
    name: `${EQUIPMENT_QUALITIES[qualityKey].name}${partNames[normalizedCategory]} · ${preferredSkill.name}`,
    flavor: `初始固有技能：${preferredSkill.name}。`,
    value,
    category: normalizedCategory,
    quality: qualityKey,
    seed: gearSeed,
    preferredSkillId: preferredSkill.id,
  };
}

/** Build the three equipment dimensions from the API-owned name/value/flavor shell. */
export function instantiateEquipmentFromDescriptor(descriptor, options = {}) {
  const shell = normalizeDescriptor(descriptor, options);
  const rng = createRng(shell.seed);
  const baseBudget = equipmentBudget(shell);
  const modeMultiplier = Math.max(0.85, Math.min(1.3, Number(options.budgetMultiplier) || 1));
  const totalBudget = Math.max(8, Math.round(baseBudget * modeMultiplier));
  const tier = EQUIPMENT_QUALITIES[shell.quality].tier;
  const sockets = pickSockets(shell.quality, totalBudget, rng);
  const skills = rollSkills(
    shell.category,
    tier,
    totalBudget,
    sockets,
    rng,
    shell.preferredSkillId,
  );
  const baseBudgetLeft = totalBudget - sockets.spent - skills.spent;
  const base = rollBaseStats(shell.category, tier, shell.level, baseBudgetLeft, rng);
  const costs = equipmentDimensionCost(
    { stats: base.stats, skillGrants: skills.grants, sockets: sockets.sockets },
    shell.level,
  );
  const rollPercent = Math.round((totalBudget / baseBudget) * 100);
  const template = {
    id: shell.id,
    name: shell.name,
    flavor: shell.flavor,
    description: shell.flavor,
    price: shell.value,
    value: shell.value,
    category: shell.category,
    level: shell.level,
    quality: shell.quality,
    seed: shell.seed,
    stats: base.stats,
    rules: [],
    skillGrants: skills.grants,
    sockets: sockets.sockets,
    budget: { total: totalBudget, ...costs },
    statRanges: base.statRanges,
    statBasis: {
      level: shell.level,
      stats: structuredClone(base.stats),
      statRanges: structuredClone(base.statRanges),
    },
    rollPercent,
    ...(shell.source ? { source: shell.source } : {}),
  };
  template.description = equipmentDescription(template);
  const instance = {
    id: options.instanceId || `gear-owned-${hashSeed(shell.id)}-${shell.seed}`,
    templateId: shell.id,
    category: shell.category,
    level: shell.level,
    quality: shell.quality,
    seed: shell.seed,
    stats: structuredClone(template.stats),
    rules: [],
    skillGrants: structuredClone(template.skillGrants),
    sockets: structuredClone(template.sockets),
    socketedDecorationIds: Array(template.sockets.length).fill(null),
    statRanges: structuredClone(template.statRanges),
    rollPercent: template.rollPercent,
    budget: structuredClone(template.budget),
    statBasis: {
      level: shell.level,
      stats: structuredClone(template.stats),
      statRanges: structuredClone(template.statRanges),
    },
    investedEther: 0,
  };
  return { template, instance };
}

/** Migrate saved equipment/archive shells without dropping identity or old fixed rules. */
export function upgradeToV2GearModel(legacyItem, context = {}) {
  if (!legacyItem || typeof legacyItem !== 'object') return null;
  const kind = context.kind || 'owned';
  if (legacyItem.category === 'gem') return structuredClone(legacyItem);
  const id = String(legacyItem.id || legacyItem.templateId || context.id || 'legacy-gear');
  const template = context.template || legacyItem;
  const descriptor = {
    id:
      kind === 'archive'
        ? context.id || `gear-${hashSeed(`${id}:${legacyItem.name}`)}`
        : String(template.id || id),
    name:
      String(legacyItem.name || template.name || '旧式装备')
        .trim()
        .slice(0, 60) || '旧式装备',
    flavor: String(legacyItem.flavor || legacyItem.description || template.flavor || ''),
    value: Number(legacyItem.value ?? legacyItem.price ?? template.price ?? 10),
    category: legacyItem.category || template.category,
    level: legacyItem.level || template.level || context.level || 1,
    quality: legacyItem.quality || template.quality,
    seed:
      legacyItem.seed ??
      hashSeed(
        `${id}:${legacyItem.name || template.name || ''}:${legacyItem.value ?? legacyItem.price ?? template.price ?? 10}`,
      ),
    source: legacyItem.source,
  };
  const generated = instantiateEquipmentFromDescriptor(descriptor, { instanceId: id });
  if (kind === 'archive') {
    const archived = {
      ...generated.template,
      id: descriptor.id,
      sourceName: descriptor.name,
      sourceDescription: descriptor.flavor,
      map: legacyItem.map || legacyItem.source?.map || 'ruins',
    };
    return archived;
  }
  const existingStats =
    legacyItem.stats && typeof legacyItem.stats === 'object' && Object.keys(legacyItem.stats).length
      ? structuredClone(legacyItem.stats)
      : generated.instance.stats;
  const existingRules = Array.isArray(legacyItem.rules) ? structuredClone(legacyItem.rules) : [];
  const sockets = normalizeEquipmentSockets(legacyItem.sockets ?? generated.instance.sockets);
  const socketedDecorationIds = normalizeSocketedIds(
    legacyItem.socketedDecorationIds || legacyItem.socketed,
    sockets,
  );
  const migrated = structuredClone(legacyItem);
  delete migrated.affixes;
  delete migrated.affix;
  return {
    ...migrated,
    ...(context.templateId ? { templateId: context.templateId } : {}),
    category: generated.instance.category,
    level: generated.instance.level,
    quality: generated.instance.quality,
    seed: generated.instance.seed,
    stats: existingStats,
    rules: existingRules,
    skillGrants: normalizeSkillGrants(legacyItem.skillGrants ?? generated.instance.skillGrants),
    sockets,
    socketedDecorationIds,
    socketedDecorations: Array.isArray(legacyItem.socketedDecorations)
      ? structuredClone(legacyItem.socketedDecorations)
      : [],
    statRanges:
      legacyItem.statRanges ||
      Object.fromEntries(
        Object.entries(existingStats).map(([key, value]) => [key, [value, value]]),
      ),
    statBasis: legacyItem.statBasis || {
      level: legacyItem.level || generated.instance.level,
      stats: structuredClone(existingStats),
      statRanges: structuredClone(
        legacyItem.statRanges ||
          Object.fromEntries(
            Object.entries(existingStats).map(([key, value]) => [key, [value, value]]),
          ),
      ),
    },
    rollPercent: Number.isInteger(legacyItem.rollPercent)
      ? legacyItem.rollPercent
      : generated.instance.rollPercent,
    ...(legacyItem.budget ? { budget: structuredClone(legacyItem.budget) } : {}),
  };
}

export function normalizeDecorationInventory(raw) {
  return restoreDecorations(raw);
}

export function addSocketedDecorationDefinitions(equipment, decorations = []) {
  const byId = new Map(decorations.map((entry) => [entry.id, entry]));
  return equipment.map((item) => {
    const socketedDecorations = (item.socketedDecorationIds || []).map((id) => {
      if (!id) return null;
      const entry = byId.get(id);
      const deco = DECORATION_POOL.find((candidate) => candidate.id === entry?.decorationId);
      return deco ? { skillId: deco.skillId, points: deco.points } : null;
    });
    return { ...item, socketedDecorations };
  });
}

/** Return embedded decorations to the physical inventory before an item is replaced or sold. */
export function returnSocketedDecorations(library, item) {
  if (!library?.equipment || !item) return [];
  const inventory = (library.equipment.decorations ||= []);
  const returned = [];
  const occupied = new Set(inventory.map((entry) => entry.id));
  const socketedIds = normalizeSocketedIds(
    item.socketedDecorationIds || item.socketed,
    normalizeEquipmentSockets(item.sockets || []),
  );
  for (const [index, id] of socketedIds.entries()) {
    if (!id) continue;
    if (inventory.some((entry) => entry.id === id)) {
      returned.push(id);
      continue;
    }
    const skillId = item.socketedDecorations?.[index]?.skillId;
    const definition = findDecorationBySkill(skillId);
    if (!definition || occupied.has(id) || inventory.length >= 2000) continue;
    inventory.push({ id, decorationId: definition.id });
    occupied.add(id);
    returned.push(id);
  }
  item.socketedDecorationIds = Array(socketedIds.length).fill(null);
  delete item.socketedDecorations;
  return returned;
}

export function scaleGearBase(item, level) {
  const basis = item.statBasis || {
    level: item.level,
    stats: item.stats,
    statRanges: item.statRanges,
  };
  const scale = (key, value) =>
    Math.max(
      0,
      Math.round((value * levelStatScale(key, level)) / levelStatScale(key, basis.level)),
    );
  const stats = {};
  const statRanges = {};
  for (const [key, value] of Object.entries(basis.stats || {})) {
    if (!Number.isFinite(value) || value <= 0) continue;
    stats[key] = Math.max(1, scale(key, value));
    const [min, max] = Array.isArray(basis.statRanges?.[key]) ? basis.statRanges[key] : [];
    const scaledMin = Number.isFinite(min) ? scale(key, min) : stats[key];
    const scaledMax = Number.isFinite(max) ? scale(key, max) : stats[key];
    statRanges[key] = [Math.min(scaledMin, stats[key]), Math.max(scaledMax, stats[key])];
  }
  return { stats, statRanges, statBasis: structuredClone(basis) };
}

export function materializeV2Equipment(
  template,
  { level = template.level, quality = template.quality, seed = template.seed, instanceId } = {},
) {
  const sockets = normalizeEquipmentSockets(template.sockets);
  const statBasis = {
    level: template.statBasis?.level ?? template.level ?? level,
    stats: template.statBasis?.stats || template.stats || {},
    statRanges: template.statBasis?.statRanges || template.statRanges || {},
  };
  return {
    id: instanceId,
    templateId: template.id,
    category: template.category,
    level,
    quality,
    seed,
    ...scaleGearBase({ ...template, statBasis }, level),
    skillGrants: normalizeSkillGrants(template.skillGrants),
    sockets,
    socketedDecorationIds: Array(sockets.length).fill(null),
    rules: structuredClone(template.rules || []),
    ...(template.budget ? { budget: structuredClone(template.budget) } : {}),
    rollPercent: template.rollPercent,
  };
}

function equipmentDimensionCost(item, level = item.level || 1) {
  const statCost = Object.entries(item.stats || {}).reduce((sum, [key, value]) => {
    const numeric = Number(value);
    return (
      sum +
      ((Number.isFinite(numeric) ? numeric : 0) * (STAT_UNIT_COSTS[key] || 0)) /
        levelStatScale(key, level)
    );
  }, 0);
  const skillCost = skillGrantsBudgetCost(item.skillGrants || []);
  const socketCost = normalizeEquipmentSockets(item.sockets || []).reduce(
    (sum, size) => sum + (SOCKET_COSTS[size] || 0),
    0,
  );
  return {
    stats: statCost,
    skills: skillCost,
    sockets: socketCost,
    used: statCost + skillCost + socketCost,
  };
}

function reforgeMutations(item, level, quality, rng) {
  const tier = EQUIPMENT_QUALITIES[quality].tier;
  const category = CATEGORY_WEIGHTS[item.category] ? item.category : 'weapon';
  const socketLimit = Math.max(...SOCKET_PROFILES[quality].sizes.map(([size]) => size));
  const maxSockets = maxSocketsForQuality(quality);
  const skillSlotLimit = Math.min(2, tier >= 3 ? 2 : 1);
  const skillCountLimit = maxInnateSkills(tier);
  const mutations = [];
  const add = (group, deltaCost, change, apply) =>
    mutations.push({ group, deltaCost, change, apply });

  for (const [key] of eligibleStats(category, tier)) {
    const value = item.stats[key] || 0;
    const step = Math.max(1, Math.round(value * (0.04 + rng() * 0.04)));
    const cap = key === 'limit' ? 1 : key === 'manaCost' ? (tier >= 5 ? 2 : 1) : 5000;
    const unitCost = minimumStatCost(key, level);
    const choices = value > 1 ? [Math.max(1, value - step)] : [];
    if (value < cap) choices.push(Math.min(cap, value + step));
    for (const next of choices) {
      add(
        'stat:' + key,
        (next - value) * unitCost,
        { type: 'stat', key, before: value, after: next },
        (draft) => {
          draft.stats[key] = next;
        },
      );
    }
  }

  const existingSkills = new Map(item.skillGrants.map((grant) => [grant.skillId, grant.points]));
  for (const skill of EQUIPMENT_SKILL_LIST) {
    const before = existingSkills.get(skill.id) || 0;
    if (!before && skill.slotSize > skillSlotLimit) continue;
    for (const delta of [-1, 1]) {
      const after = before + delta;
      if (after < 0 || after > skill.maxLevel) continue;
      add(
        'skill:' + skill.id,
        skill.budgetCost * delta,
        { type: 'skill', skillId: skill.id, before, after },
        (draft) => {
          const index = draft.skillGrants.findIndex((entry) => entry.skillId === skill.id);
          if (after === 0) draft.skillGrants.splice(index, 1);
          else if (index >= 0) draft.skillGrants[index].points = after;
          else if (draft.skillGrants.length < skillCountLimit)
            draft.skillGrants.push({ skillId: skill.id, points: after });
          else return false;
          return true;
        },
      );
    }
  }

  item.sockets.forEach((size, index) => {
    const lowest = index === item.sockets.length - 1 ? 0 : 1;
    for (const next of [size - 1, size + 1]) {
      if (next < lowest || next > socketLimit) continue;
      add(
        'socket:' + index,
        (SOCKET_COSTS[next] || 0) - SOCKET_COSTS[size],
        { type: 'socket', index, before: size, after: next },
        (draft) => {
          if (index >= draft.sockets.length || (!next && index !== draft.sockets.length - 1))
            return false;
          if (next) draft.sockets[index] = next;
          else draft.sockets.pop();
          return true;
        },
      );
    }
  });
  if (item.sockets.length < maxSockets) {
    const index = item.sockets.length;
    add(
      'socket:' + index,
      SOCKET_COSTS[1],
      { type: 'socket', index, before: 0, after: 1 },
      (draft) => {
        if (draft.sockets.length !== index) return false;
        draft.sockets.push(1);
        return true;
      },
    );
  }

  for (let index = mutations.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1));
    [mutations[index], mutations[other]] = [mutations[other], mutations[index]];
  }
  return mutations;
}

/** Reforge a small set of equipment dimensions without exceeding its original budget. */
export function reforgeEquipmentInstance(
  source,
  { seed, level = source.level, quality = source.quality, category = source.category } = {},
) {
  const targetLevel = clampEquipmentLevel(level || 1);
  const qualityKey = resolveEquipmentQuality(quality, 10);
  const scaled = scaleGearBase(source, targetLevel);
  const base = {
    ...structuredClone(source),
    ...scaled,
    level: targetLevel,
    category,
    quality: qualityKey,
    stats: structuredClone(scaled.stats || source.stats || {}),
    skillGrants: normalizeSkillGrants(source.skillGrants || []),
    sockets: normalizeEquipmentSockets(source.sockets || []),
  };
  const originalCost = equipmentDimensionCost(base, targetLevel);
  const storedBudget = Number(base.budget?.total);
  const budgetLimit = Math.max(
    Number.isFinite(storedBudget) && storedBudget > 0
      ? storedBudget
      : equipmentBudget({ quality: qualityKey }),
    originalCost.used,
  );
  const rng = createRng(Number.isInteger(seed) ? seed >>> 0 : hashSeed(seed));
  const desired = 2 + Math.floor(rng() * 3);
  const mutations = reforgeMutations(base, targetLevel, qualityKey, rng);
  const increases = mutations.filter(({ deltaCost }) => deltaCost > 0);
  const decreases = mutations.filter(({ deltaCost }) => deltaCost < 0);
  const changes = [];
  const usedGroups = new Set();
  let draft = structuredClone(base);

  function tryMutation(mutation) {
    if (usedGroups.has(mutation.group)) return false;
    const candidate = structuredClone(draft);
    if (mutation.apply(candidate) === false) return false;
    if (equipmentDimensionCost(candidate, targetLevel).used > budgetLimit + 1e-8) return false;
    draft = candidate;
    changes.push(mutation.change);
    usedGroups.add(mutation.group);
    return true;
  }

  // Spend spare budget first. Trade one local decrease at a time when no gain fits.
  while (changes.length < desired) {
    if (increases.some(tryMutation) || decreases.some(tryMutation)) continue;
    break;
  }
  if (changes.length < 2) throw Error('装备预算不足，无法生成至少两项重铸变化');

  const costs = equipmentDimensionCost(draft, targetLevel);
  const ranges = structuredClone(base.statRanges);
  for (const change of changes) {
    if (change.type !== 'stat') continue;
    const previous = Array.isArray(ranges[change.key]) ? ranges[change.key] : [];
    const minimum = Number.isFinite(previous[0]) ? previous[0] : change.before;
    const maximum = Number.isFinite(previous[1]) ? previous[1] : change.before;
    ranges[change.key] = [Math.min(minimum, change.after), Math.max(maximum, change.after)];
  }
  draft.statRanges = ranges;
  draft.statBasis = {
    level: targetLevel,
    stats: structuredClone(draft.stats),
    statRanges: structuredClone(ranges),
  };
  draft.sockets = normalizeEquipmentSockets(draft.sockets);
  draft.socketedDecorationIds = Array(draft.sockets.length).fill(null);
  delete draft.socketedDecorations;
  draft.seed = Number.isInteger(seed) ? seed >>> 0 : source.seed;
  draft.budget = {
    ...(base.budget || {}),
    total: budgetLimit,
    stats: costs.stats,
    skills: costs.skills,
    sockets: costs.sockets,
    used: costs.used,
  };
  return { instance: draft, changes };
}

export function compileEquippedSkillRules(equipment) {
  return compileCharacterEquipmentSkills(equipment).flatMap((entry) => entry.rules);
}

function ownedEquipment(library, equipmentId) {
  const item = library?.equipment?.owned?.find((entry) => entry.id === equipmentId);
  if (!item || item.category === 'gem') throw Error('主装备实例不存在');
  return item;
}

function socketsFor(item) {
  const sockets = normalizeEquipmentSockets(item.sockets);
  const ids = normalizeSocketedIds(item.socketedDecorationIds ?? item.socketed, sockets);
  return { sockets, ids };
}

function assertSocketIndex(index, sockets) {
  if (!Number.isInteger(index) || index < 0 || index >= sockets.length)
    throw Error('宝珠孔位不存在');
}

export function grantDecoration(library, decorationId, instanceId) {
  const decoration = findDecorationById(decorationId);
  if (!decoration) throw Error('宝珠蓝图不存在');
  if (!library?.equipment) throw Error('装备背包未初始化');
  library.equipment.decorations ||= [];
  const id = typeof instanceId === 'string' ? instanceId.trim() : '';
  if (!id || id.length > 120 || library.equipment.decorations.some((entry) => entry.id === id))
    throw Error('宝珠标识无效或重复');
  if (library.equipment.decorations.length >= 2000) throw Error('宝珠背包已满');
  const instance = { id, decorationId: decoration.id };
  library.equipment.decorations.push(instance);
  return instance;
}

export function socketDecoration(
  library,
  equipmentId,
  slotIndex,
  decorationInstanceId,
  { confirmed = false } = {},
) {
  const item = ownedEquipment(library, equipmentId);
  const { sockets, ids } = socketsFor(item);
  assertSocketIndex(slotIndex, sockets);
  const decoration = library.equipment.decorations?.find(
    (entry) => entry.id === decorationInstanceId,
  );
  const definition = findDecorationById(decoration?.decorationId);
  if (!definition) throw Error('未持有该宝珠');
  if (definition.slotSize > sockets[slotIndex]) throw Error('宝珠等级高于孔位等级');
  let source = null;
  let sourceIndex = -1;
  for (const other of library.equipment.owned || []) {
    const otherIds = other === item ? ids : socketsFor(other).ids;
    const otherIndex = otherIds.indexOf(decorationInstanceId);
    if (otherIndex >= 0) {
      source = other;
      sourceIndex = otherIndex;
      break;
    }
  }
  if (source === item && sourceIndex === slotIndex) return item;
  if (!confirmed && source) throw Error(`确认将「${definition.name}」从其他孔位转移吗？`);
  if (!confirmed && ids[slotIndex]) throw Error('确认替换并退回原宝珠吗？');
  if (source) {
    const sourceIds = source === item ? ids : socketsFor(source).ids;
    sourceIds[sourceIndex] = null;
    source.socketedDecorationIds = sourceIds;
  }
  ids[slotIndex] = decorationInstanceId;
  item.socketedDecorationIds = ids;
  return item;
}

export function unsocketDecoration(library, equipmentId, slotIndex, { confirmed = false } = {}) {
  const item = ownedEquipment(library, equipmentId);
  const { sockets, ids } = socketsFor(item);
  assertSocketIndex(slotIndex, sockets);
  const decorationId = ids[slotIndex];
  if (!decorationId) return null;
  const decoration = library.equipment.decorations?.find((entry) => entry.id === decorationId);
  const definition = findDecorationById(decoration?.decorationId);
  if (!confirmed) throw Error(`确认将「${definition?.name || '宝珠'}」从装备上摘下吗？`);
  ids[slotIndex] = null;
  item.socketedDecorationIds = ids;
  return decoration || null;
}
