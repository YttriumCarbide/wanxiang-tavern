import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite } from '../server/disk-store.mjs';
import { newWorldEntry, normalizeWorldbook, syncBuiltinWorldbook } from '../src/ai/worldbook.js';

const demoRoot = fileURLToPath(new URL('../', import.meta.url));
const savePath = path.join(demoRoot, '存档', '当前存档.json');
const builtinPath = path.join(demoRoot, 'assets', 'builtin-worldbook.json');
const protagonistPath = path.join(demoRoot, 'src', 'content', 'protagonist.js');

const SKIP_EXTENSION_KEYS = new Set(['userEdited', 'builtinHash', 'monsterKeywordFixed']);

function stripSyncFlags(wanxiang) {
  if (!wanxiang || typeof wanxiang !== 'object') return undefined;
  const next = {};
  for (const [k, v] of Object.entries(wanxiang)) {
    if (!SKIP_EXTENSION_KEYS.has(k)) next[k] = v;
  }
  return Object.keys(next).length ? next : undefined;
}

function entryIdentity(entry) {
  const w = entry?.extensions?.wanxiang;
  if (w) {
    if (w.officialDungeonId || w.dungeonId)
      return `dungeonId:${w.officialDungeonId || w.dungeonId}`;
    for (const field of [
      'generationRule',
      'canon',
      'currencyRule',
      'officialNpcId',
      'monsterId',
      'mainWorld',
      'millLore',
      'quarryLore',
      'blackMarketLore',
      'cityFactionLore',
      'clocktowerLore',
    ]) {
      if (w[field]) return `${field}:${w[field]}`;
    }
    if (w.characterId) return `characterId:${w.characterId}`;
    if (w.dining) return 'dining:true';
  }
  if (entry?.comment === '万象酒馆 · 基础设定') return 'canon:tavern';
  return entry?.comment ? `comment:${entry.comment}` : '';
}

function isPersonalSaveEntry(entry) {
  const w = entry?.extensions?.wanxiang;
  if (w?.characterCategory === 'ai-character' || w?.archivedNpcId) return true;
  if (w?.characterId?.startsWith('official-')) return false;
  if (w?.characterId || /^(主角设定|人物详情)[：:]/u.test(entry?.comment || '')) {
    return w?.characterId !== 'character-xier' || entry.comment !== '主角设定：希尔';
  }
  return false;
}

function parseSections(content) {
  const blocks = String(content || '')
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  const map = new Map();
  for (const b of blocks) {
    const idx = b.search(/[：｜]/u);
    if (idx > 0) map.set(b.slice(0, idx).trim(), b);
  }
  return map;
}

function replaceSingleQuotedProp(src, anchor, prop, newValue) {
  const anchorIdx = src.indexOf(anchor);
  if (anchorIdx === -1) return src;
  const sub = src.slice(anchorIdx);
  const re = new RegExp(`(${prop}:\\s*\\n?\\s*)'([^']*)'`);
  const m = sub.match(re);
  if (!m) return src;
  const escaped = newValue.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return src.slice(0, anchorIdx) + sub.replace(re, `$1'${escaped}'`);
}

async function syncProtagonistToCode(saveEntry) {
  const sections = parseSections(saveEntry.content);
  const isFemale = /女/.test(sections.get('性别') || '');
  const appearanceBlock = sections.get('外貌');

  let src = await readFile(protagonistPath, 'utf8');
  if (appearanceBlock) {
    const appearanceText = appearanceBlock.replace(/^外貌：\s*/u, '');
    src = replaceSingleQuotedProp(
      src,
      isFemale ? 'female: Object.freeze({' : 'male: Object.freeze({',
      'appearance',
      appearanceText,
    );
  }

  const linesToKeep = [
    '`姓名：${nameText}`',
    '`性别：${preset.gender}`',
    '`年龄：${preset.age}`',
    '`外貌：${preset.appearance}`',
  ];
  const allBlocks = String(saveEntry.content || '')
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const b of allBlocks) {
    if (/^(姓名|性别|年龄|外貌)：/u.test(b)) continue;
    const escaped = b.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    linesToKeep.push(`'${escaped}'`);
  }

  const fnStart = src.indexOf('function buildWorldbook(preset, displayName)');
  const fnEnd = src.indexOf('export function buildPresetProtagonist(');
  if (fnStart !== -1 && fnEnd !== -1 && linesToKeep.length > 4) {
    const replacement = [
      'function buildWorldbook(preset, displayName) {',
      "  const nameText = displayName || '未命名旅人';",
      '  return [',
      ...linesToKeep.map((line) => `    ${line},`),
      "  ].join('\\n\\n');",
      '}',
      '',
      '',
    ].join('\n');
    src = src.slice(0, fnStart) + replacement + src.slice(fnEnd);
  }
  await atomicWrite(protagonistPath, src);
  return true;
}

async function syncSaveToBuiltin({ forceAll = false } = {}) {
  const saveRaw = JSON.parse(await readFile(savePath, 'utf8'));
  const records = new Map(saveRaw.records || []);
  const wbRaw = records.get('world.book.tavern-world');
  if (!wbRaw) throw new Error('当前存档中没有 world.book.tavern-world 记录');
  const saveBook = normalizeWorldbook(
    typeof wbRaw === 'string' ? JSON.parse(wbRaw) : wbRaw,
    '万象酒馆世界书',
  ).book;
  const builtinRaw = JSON.parse(await readFile(builtinPath, 'utf8'));
  const builtinBook = normalizeWorldbook(builtinRaw, '万象酒馆世界书').book;

  const builtinById = new Map();
  for (const entry of Object.values(builtinBook.entries || {})) {
    const id = entryIdentity(entry);
    if (id && !builtinById.has(id)) builtinById.set(id, entry);
  }

  let nextUid = Math.max(-1, ...Object.keys(builtinBook.entries || {}).map(Number)) + 1;
  let updatedCount = 0;
  let addedCount = 0;
  let skippedPersonal = 0;
  let skippedUnedited = 0;
  let protagonistSynced = false;
  const changedNames = [];

  for (const saveEntry of Object.values(saveBook.entries || {})) {
    if (isPersonalSaveEntry(saveEntry)) {
      skippedPersonal++;
      continue;
    }
    const id = entryIdentity(saveEntry);
    const target = id ? builtinById.get(id) : null;
    const isUserEdited = Boolean(saveEntry.extensions?.wanxiang?.userEdited);
    const isPresetProtagonist = saveEntry.extensions?.wanxiang?.characterId === 'character-xier';

    if (target) {
      if (!forceAll && !isUserEdited) {
        if (target.content !== saveEntry.content || target.comment !== saveEntry.comment) {
          skippedUnedited++;
        }
        continue;
      }

      let nextContent = saveEntry.content;
      let nextComment = saveEntry.comment;
      let nextKeys = Array.isArray(saveEntry.key) ? [...saveEntry.key] : [...(target.key || [])];

      if (isPresetProtagonist) {
        protagonistSynced = await syncProtagonistToCode(saveEntry);
        const saveSections = parseSections(saveEntry.content);
        const targetSections = parseSections(target.content);
        const rebuilt = [];
        for (const [label, block] of saveSections) {
          if (
            (label === '姓名' || label === '性别' || label === '外貌') &&
            targetSections.has(label)
          ) {
            rebuilt.push(targetSections.get(label));
          } else {
            rebuilt.push(block);
          }
        }
        nextContent = rebuilt.join('\n\n');
        nextComment = target.comment;
        nextKeys = [...(target.key || [])];
      }

      const changed =
        target.content !== nextContent ||
        target.comment !== nextComment ||
        JSON.stringify(target.key) !== JSON.stringify(nextKeys) ||
        Boolean(target.disable) !== Boolean(saveEntry.disable) ||
        Boolean(target.constant) !== Boolean(saveEntry.constant) ||
        Number(target.order) !== Number(saveEntry.order) ||
        Number(target.position) !== Number(saveEntry.position);

      if (changed) {
        target.comment = nextComment;
        target.content = nextContent;
        target.key = nextKeys;
        target.disable = Boolean(saveEntry.disable);
        target.constant = Boolean(saveEntry.constant);
        target.selective = Boolean(saveEntry.selective);
        target.order = saveEntry.order;
        target.position = saveEntry.position;
        updatedCount++;
        changedNames.push(`更新: ${nextComment || id}`);
      }
    } else if (id) {
      const uid = nextUid++;
      const cleanWx = stripSyncFlags(saveEntry.extensions?.wanxiang);
      builtinBook.entries[uid] = {
        ...newWorldEntry(uid),
        ...structuredClone(saveEntry),
        uid,
        displayIndex: uid,
        extensions: {
          ...saveEntry.extensions,
          ...(cleanWx ? { wanxiang: cleanWx } : {}),
        },
      };
      if (!cleanWx && builtinBook.entries[uid].extensions) {
        delete builtinBook.entries[uid].extensions.wanxiang;
      }
      builtinById.set(id, builtinBook.entries[uid]);
      addedCount++;
      changedNames.push(`新增: ${saveEntry.comment || id}`);
    }
  }

  const normalized = normalizeWorldbook(builtinBook, '万象酒馆世界书').book;
  await atomicWrite(builtinPath, JSON.stringify(normalized, null, 2) + '\n');
  console.log(
    `[同步完成] 存档 -> 内置世界书: 更新 ${updatedCount} 条，新增 ${addedCount} 条，跳过个人角色/NPC ${skippedPersonal} 条，保留新版内置未改条目 ${skippedUnedited} 条` +
      (protagonistSynced ? '（已同步 protagonist.js）' : ''),
  );
  for (const line of changedNames) console.log('  -', line);
}

async function syncBuiltinToSave() {
  const saveRaw = JSON.parse(await readFile(savePath, 'utf8'));
  const records = new Map(saveRaw.records || []);
  const wbRaw = records.get('world.book.tavern-world');
  const existing = wbRaw ? (typeof wbRaw === 'string' ? JSON.parse(wbRaw) : wbRaw) : null;
  if (existing?.entries) {
    for (const entry of Object.values(existing.entries)) {
      if (entry.extensions?.wanxiang?.userEdited) delete entry.extensions.wanxiang.userEdited;
      if (entry.extensions?.wanxiang?.builtinHash) delete entry.extensions.wanxiang.builtinHash;
    }
  }
  const builtin = JSON.parse(await readFile(builtinPath, 'utf8'));
  const merged = syncBuiltinWorldbook(existing, builtin);
  records.set('world.book.tavern-world', JSON.stringify(merged));
  const nextRecords = [...records];
  const nextSave = {
    ...saveRaw,
    revision: Number(saveRaw.revision || 0) + 1,
    updatedAt: new Date().toISOString(),
    records: nextRecords,
    checksum: createHash('sha256').update(JSON.stringify(nextRecords)).digest('hex'),
  };
  await atomicWrite(savePath, JSON.stringify(nextSave));
  console.log('[同步完成] 内置世界书 -> 当前存档（已强制对齐并重算校验）');
}

const args = new Set(process.argv.slice(2));
if (args.has('--to-save')) {
  await syncBuiltinToSave();
} else {
  await syncSaveToBuiltin({ forceAll: args.has('--all') });
}
