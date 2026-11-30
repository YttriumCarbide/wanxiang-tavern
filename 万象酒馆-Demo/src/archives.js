import { routeKey, isEndless } from './worlds.js';
import { encounterLevel } from './enemy-growth.js';
import {
  rollEquipmentQuality,
  resolveEquipmentQuality,
  clampEquipmentLevel,
  hashSeed,
  migrateLegacyEquipmentArchives,
} from './equipment.js';
import { memoryText, dungeonMemoryText, restoredSummary } from './memory.js';

const normalizedName = (name) =>
  String(name || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase();

export function restoreArchives(value) {
  return {
    npcs: Array.isArray(value?.npcs) ? structuredClone(value.npcs) : [],
    items: Array.isArray(value?.items) ? structuredClone(value.items) : [],
  };
}

function itemMap(library, item) {
  return (
    item.map ||
    item.source?.map ||
    library.history?.find((record) => record.runId === item.source?.runId)?.map ||
    library.scripts?.find((book) => book.id === item.source?.scriptId)?.exploration?.map ||
    'ruins'
  );
}

/** Backfill old loot from its saved journey, instead of assigning every old item to ruins. */
export function hydrateArchiveMaps(library) {
  for (const item of library.archives?.items || []) item.map = itemMap(library, item);
}

/** Archive only prose milestones the player has actually reached; rewrites cannot mint duplicates. */
export function archiveMilestone(library, book, record, encounter) {
  library.archives ||= restoreArchives();
  record.archiveClaims ||= [];
  const partyNames = new Set((book.party || []).map((member) => normalizedName(member.name)));
  const map = (book.exploration ? routeKey(book.exploration) : record.map) || 'ruins';
  const source = {
    runId: record.runId,
    scriptId: book.id,
    title: book.title,
    map,
    encounter,
    ...(book.exploration
      ? {
          sequence: book.exploration.sequence,
          endless: isEndless(book.exploration),
          ...(book.exploration.world ? { worldId: book.exploration.world.id } : {}),
        }
      : {}),
  };
  for (const [index, npc] of (book.npcs || []).entries()) {
    if (
      npc.roleHint || // Lightweight scripts leave full NPC records to the variable API.
      (npc.encounter ?? 0) !== encounter ||
      partyNames.has(normalizedName(npc.name)) ||
      library.refinedNpcs?.some((name) => normalizedName(name) === normalizedName(npc.name))
    )
      continue;
    const claim = `npc:${encounter}:${normalizedName(npc.name)}`;
    if (record.archiveClaims.includes(claim)) continue;
    let entry = library.archives.npcs.find(
      (item) => normalizedName(item.name) === normalizedName(npc.name),
    );
    const content = npc.setting || `外貌：${npc.appearance}\n经历：${npc.history}`;
    if (!entry) {
      entry = {
        id: `npc-${record.runId}-${index}`,
        name: npc.name,
        content,
        sources: [],
        keywords: [npc.name],
      };
      library.archives.npcs.push(entry);
    } else if (!entry.content.includes(content)) {
      entry.content += `\n\n【${book.title}】\n${content}`;
    }
    if (!entry.sources.some((item) => item.runId === record.runId && item.encounter === encounter))
      entry.sources.push(source);
    record.archiveClaims.push(claim);
  }
  for (const [index, item] of (book.items || []).entries()) {
    if (item.encounter !== encounter) continue;
    const claim = `item:${encounter}:${normalizedName(item.name)}`;
    if (record.archiveClaims.includes(claim)) continue;
    const old = library.archives.items.findLast(
      (archived) =>
        !archived.superseded &&
        !archived.conflictWith &&
        normalizedName(archived.name) === normalizedName(item.name),
    );
    const resolved = item.reference ? resolveItemReferences([item], old ? [old] : [])[0] : item;
    const conflict =
      old && (old.description !== resolved.description || old.value !== resolved.value);
    const dropLevel = Math.max(
      1,
      Math.min(
        99,
        Number(resolved.level) || (book.exploration ? encounterLevel(book.exploration) : 1),
      ),
    );
    const dropContext =
      book.boss && encounter >= 4 ? 'boss' : book.exploration?.elite ? 'elite' : 'dungeon';
    const quality = resolved.quality
      ? resolveEquipmentQuality(resolved.quality, resolved.value)
      : rollEquipmentQuality({
          context: dropContext,
          value: resolved.value,
          seed: hashSeed(`${record.runId}:${index}:${resolved.name}`),
        });
    library.archives.items.push({
      ...structuredClone(resolved),
      map,
      level: dropLevel,
      quality,
      ...(conflict ? { conflictWith: old.id } : {}),
      id: `item-${record.runId}-${index}`,
      source,
      converted: false,
    });
    record.archiveClaims.push(claim);
  }
  migrateLegacyEquipmentArchives(library);
}

export function archiveOverlandLoot(library, { runId, title, leg, items = [] }) {
  library.archives ||= restoreArchives();
  const matching = (items || []).filter((item) => item && item.stageId === leg.id);
  if (!matching.length) return [];
  if (library.archives.items.some((item) => item.source?.runId === runId)) return [];
  const level = clampEquipmentLevel(leg.level || 1);
  const source = {
    runId,
    title: title || leg.to?.name || '外出行程',
    map: 'forest',
    overland: true,
    legId: leg.id,
  };
  const added = [];
  for (const [index, item] of matching.entries()) {
    const old = library.archives.items.findLast(
      (archived) =>
        !archived.superseded &&
        !archived.conflictWith &&
        normalizedName(archived.name) === normalizedName(item.name),
    );
    const conflict = old && (old.description !== item.description || old.value !== item.value);
    const quality = rollEquipmentQuality({
      context: 'overland',
      value: item.value,
      seed: hashSeed(`${runId}:${index}:${item.name}`),
    });
    const archived = {
      id: `item-${runId}-${index}`,
      name: item.name,
      description: item.description,
      value: item.value,
      ...(item.category ? { category: item.category } : {}),
      map: 'forest',
      level,
      quality,
      ...(conflict ? { conflictWith: old.id } : {}),
      source,
      converted: false,
    };
    library.archives.items.push(archived);
    added.push(archived);
  }
  migrateLegacyEquipmentArchives(library);
  return added;
}

export function dungeonLoot(library, runId) {
  return (library.archives?.items || []).filter((item) => item.source?.runId === runId);
}

export function settleEther(library, runId) {
  library.rewardClaims ||= [];
  const claim = `ether:${runId}`;
  if (library.rewardClaims.includes(claim)) return 0;
  const items = dungeonLoot(library, runId);
  if (items.some((item) => item.conflictWith)) throw Error('请先处理同名物品冲突');
  const value = items.reduce((sum, item) => sum + item.value, 0);
  library.inventory.ether = Math.min(999999999, (library.inventory.ether || 0) + value);
  items.forEach((item) => {
    item.converted = true;
  });
  library.rewardClaims.push(claim);
  return value;
}

/** Keyword-triggered archives behave as local worldbook entries, never as future facts. */
export function relevantArchives(library, text, map = null) {
  const query = String(text || '').toLowerCase();
  const npcs = (library.archives?.npcs || [])
    .filter((entry) =>
      [entry.name, ...(entry.keywords || [])].some(
        (key) => key && query.includes(String(key).toLowerCase()),
      ),
    )
    .map((entry) => ({
      name: entry.name,
      content: entry.content,
      sources: entry.sources.map((source) => source.title),
    }));
  const stories = (library.history || [])
    .filter((record) =>
      (record.tags || []).some((key) => key && query.includes(String(key).toLowerCase())),
    )
    .map((record) => ({
      title: record.title,
      content:
        restoredSummary(record.summary, dungeonMemoryText(record))?.text ||
        (record.lines || [])
          .filter((line) => line.stage !== 'combat')
          .map((line) => memoryText(line.text, line.summary))
          .join('\n\n'),
    }));
  const known = new Map();
  for (const entry of mergedArchiveItems(library.archives?.items || [])) {
    const maps = new Set(entry.sources.map((source) => source.map || itemMap(library, { source })));
    if (entry.conflictWith || entry.superseded) continue;
    for (const mapId of maps) {
      if (!(map ? map === mapId : query.includes(normalizedName(entry.name)))) continue;
      known.set(mapId + ':' + normalizedName(entry.name), {
        name: entry.name,
        description: entry.description,
        value: entry.value,
        map: mapId,
      });
    }
  }
  return { npcs, stories, items: [...known.values()] };
}

export function resolveItemReferences(items, known) {
  return items.map((item) => {
    if (!item.reference) return item;
    const old = known.find((entry) => normalizedName(entry.name) === normalizedName(item.name));
    if (!old) throw Error('归档物品不存在：' + item.name + '，新物品必须提供描述与价值');
    return {
      name: old.name,
      description: old.description,
      value: old.value,
      ...(old.category ? { category: old.category } : {}),
      encounter: item.encounter,
    };
  });
}
export function itemConflicts(library, runId) {
  return (library.archives?.items || []).filter(
    (item) => item.source?.runId === runId && item.conflictWith,
  );
}
export function resolveItemConflict(library, id, choice, rename = '') {
  const items = library.archives.items;
  const current = items.find((item) => item.id === id);
  const old = items.find((item) => item.id === current?.conflictWith);
  if (!current || !old) throw Error('物品冲突已经变化');
  if (!['old', 'new', 'rename-new', 'rename-old'].includes(choice)) throw Error('请选择保留方式');
  const map = current.map || current.source.map;
  if (choice.startsWith('rename')) {
    const name = String(rename).trim().slice(0, 30);
    if (
      !name ||
      items.some(
        (item) =>
          item !== current &&
          item !== old &&
          (item.map || item.source?.map) === map &&
          normalizedName(item.name) === normalizedName(name),
      ) ||
      normalizedName(name) === normalizedName(current.name)
    )
      throw Error('请填写该地图内尚未使用的新名字');
    (choice === 'rename-new' ? current : old).name = name;
  } else if (choice === 'old') {
    current.description = old.description;
    current.value = old.value;
  } else
    for (const item of items)
      if (item !== current && normalizedName(item.name) === normalizedName(current.name))
        item.superseded = true;
  delete current.conflictWith;
  return current;
}

/** One catalog row per name, while physical acquisitions remain separate for exact run settlement. */
export function mergedArchiveItems(items) {
  const groups = new Map();
  for (const item of items) {
    const key = normalizedName(item.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()].map((group) => {
    const current = group.findLast((item) => !item.superseded && !item.conflictWith) || group[0];
    const sources = new Map();
    for (const item of group)
      for (const source of item.sources || [item.source]) {
        if (source)
          sources.set(JSON.stringify([source.runId, source.map, source.encounter]), source);
      }
    return { ...current, archiveIds: group.map((item) => item.id), sources: [...sources.values()] };
  });
}
