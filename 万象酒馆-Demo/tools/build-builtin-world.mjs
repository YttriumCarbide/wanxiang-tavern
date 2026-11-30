import { readFile } from 'node:fs/promises';
import { atomicWrite } from '../server/disk-store.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newWorldEntry, normalizeWorldbook } from '../src/ai/worldbook.js';
import { isMonsterWorldEntry, monsterNarrativeText } from '../src/ai/monster-narrative.js';
import { COMBAT_ENCYCLOPEDIA_APPEND, MILL_WORLDBOOK_ENTRIES } from '../src/content/mill-lore.js';
import { QUARRY_WORLDBOOK_ENTRIES } from '../src/content/quarry-lore.js';
import { BLACK_MARKET_WORLDBOOK_ENTRIES } from '../src/content/black-market-lore.js';
import { CITY_AND_FACTION_WORLDBOOK_ENTRIES } from '../src/content/city-and-faction-lore.js';
import { MAIN_WORLD_LORE } from '../src/content/main-world-lore.js';
import { LADDER_ENEMIES, LADDER_BOSSES } from '../src/content/ladder-adversaries.js';
import { ALL_MONSTER_LORE, monsterWorldbook } from '../src/content/monsters.js';
import { MILL_DUNGEONS } from '../src/content/official-dungeons.js';
import { DEFINITIONS } from '../src/data.js';
import { overlordDialoguePack } from '../src/overlord-mechanics.js';
import {
  ENEMY_DISPLAY_NAME_OVERRIDES,
  ENEMY_LEGACY_DISPLAY_NAME_OVERRIDES,
} from '../src/enemy-taxonomy.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const LADDER_MONSTER_IDS = new Set([...LADDER_ENEMIES, ...LADDER_BOSSES].map((enemy) => enemy.id));

function updateCombatEncyclopediaInPlace(raw) {
  const target = Object.values(raw.entries || {}).find(
    (entry) => entry.extensions?.wanxiang?.generationRule === 'combat-encyclopedia',
  );
  if (!target) return;
  const cleaned = String(target.content || '')
    .replace(/\n*(?:五、武器与魔法伤害类型|四、武器与魔法伤害类型)[\s\S]*$/u, '')
    .replace(/\n*四、【后续开发与维护提示】[\s\S]*$/u, '')
    .trimEnd();
  target.content = [
    cleaned,
    COMBAT_ENCYCLOPEDIA_APPEND.trim(),
    `七、【后续开发与维护提示】\n今后若游戏内新增、删改通用 Buff、Debuff 或伤害类型与韧性规则，请直接原地编辑本条目说明；**禁止再另建版本号或“修正/补充”类 \`EX\` 补丁条目**。`,
  ].join('\n\n');
}

function updateGalNpcNamingRulesInPlace(raw) {
  for (const entry of Object.values(raw.entries || {})) {
    const keys = Array.isArray(entry.key) ? entry.key : [];
    const text = String(entry.content || '');
    if (keys.includes('script:gal')) {
      entry.content = text
        .replace(
          '- `【对白:npc:姓名|立绘编号】非队伍 NPC 的台词`：例如 `【对白:npc:城门女卫兵|guardWoman】`。',
          '- `【对白:npc:姓名|立绘编号】非队伍 NPC 的台词`：其中“姓名”必须采用「短身份·真实人名」（例如 `【对白:npc:女守卫·玛莎|guardWoman】`、`【对白:npc:老学者·温特|scholar】`），以配合通用立绘区分不同路人；严禁只写「女性守卫」「城门女卫兵」「商贩」「路人」等无名代号。',
        )
        .replace(
          '- `【登场:角色ID】`、`【登场:npc:姓名|立绘编号】`：角色中途入场时使用；',
          '- `【登场:角色ID】`、`【登场:npc:姓名|立绘编号】`（同样采用「短身份·真实人名」）：角色中途入场时使用；',
        );
    } else if (keys.includes('chat:tavern')) {
      entry.content = text.replace(
        '- 路人或临时 NPC 写 `【对白:npc:姓名|立绘编号】`（登场 `【登场:npc:姓名|立绘编号】`、退场 `【退场:npc:姓名】`），同一人保持同编号，绝对别给队友或官方角色贴 `npc:`：',
        '- 路人或临时 NPC 写 `【对白:npc:姓名|立绘编号】`（登场 `【登场:npc:姓名|立绘编号】`、退场 `【退场:npc:姓名】`），其中“姓名”一律写成「短身份·真实人名」（如 `【对白:npc:女守卫·玛莎|guardWoman】`），严禁只用「女性守卫」「商贩」「路人」等无名代号；同一人保持同编号与真名，绝对别给队友或官方角色贴 `npc:`：',
      );
    } else if (keys.includes('script:npc-required')) {
      entry.content = text
        .replace(
          '现场为其赋予具体姓名，',
          '在人名未指定时现场补全「短身份·真实人名」（如 `女守卫·玛莎`），严禁使用“女性守卫/商贩/路人”等无名代号，',
        )
        .replace(
          '并用规范的 `【对白:npc:姓名|立绘编号】` 演出。',
          '并用规范的 `【对白:npc:姓名|立绘编号】`（姓名填「短身份·真实人名」）演出。',
        );
    }
  }
}

function upsertEntry(raw, matchFn, makeEntry, nextUidRef) {
  const existing = Object.values(raw.entries || {}).find(matchFn);
  if (existing) {
    const updated = makeEntry(existing.uid);
    raw.entries[existing.uid] = {
      ...existing,
      ...updated,
      uid: existing.uid,
      extensions: {
        ...existing.extensions,
        ...updated.extensions,
        wanxiang: {
          ...existing.extensions?.wanxiang,
          ...updated.extensions?.wanxiang,
        },
      },
    };
    return;
  }
  const uid = nextUidRef.current++;
  raw.entries[uid] = makeEntry(uid);
}

/** Migrate old official monster labels without discarding custom trigger keys or lore. */
export function reconcileLegacyMonsterNames(raw) {
  for (const entry of Object.values(raw.entries || {})) {
    const id = entry.extensions?.wanxiang?.monsterId;
    const name = ENEMY_DISPLAY_NAME_OVERRIDES[id];
    const legacyName = ENEMY_LEGACY_DISPLAY_NAME_OVERRIDES[id];
    if (!name || !legacyName) continue;
    const retainedKeys = (Array.isArray(entry.key) ? entry.key : []).filter(
      (key) => key !== id && key !== name && key !== legacyName,
    );
    entry.key = [id, name, legacyName, ...retainedKeys];
    entry.comment = '怪物图鉴：' + name;
    const content = String(entry.content || '');
    entry.content = /^名称：[\s\S]*?(?=\r?\n|$)/u.test(content)
      ? content.replace(/^名称：[\s\S]*?(?=\r?\n|$)/u, '名称：' + name)
      : '名称：' + name + '\n' + content;
  }
}

/** Ensure the quarry boss can regenerate its summoned monster entry from an older worldbook. */
export function ensureQuarrySummonEntry(raw, nextUidRef) {
  const { id, name } = DEFINITIONS.riftDarkDust;
  upsertEntry(
    raw,
    (entry) => entry.extensions?.wanxiang?.monsterId === id,
    (uid) => ({
      ...newWorldEntry(uid),
      comment: '怪物图鉴：' + name,
      key: [id, name, '裂隙游离暗尘'],
      content: `名称：${name}\n行动方式：${overlordDialoguePack('darkscaleWarlord').rallyDust}`,
      constant: false,
      selective: true,
      order: 180,
      position: 1,
      matchScenario: true,
      excludeRecursion: true,
      preventRecursion: true,
      apiTargets: ['script', 'chat'],
      extensions: { wanxiang: { monsterId: id, apiTargets: ['script', 'chat'] } },
    }),
    nextUidRef,
  );
}

/** Normalizes and supplements monster lore, mill worldbook data, and the combat encyclopedia. */
export async function buildBuiltinWorld() {
  const assetPath = path.join(root, 'assets/builtin-worldbook.json');
  const raw = JSON.parse(await readFile(assetPath, 'utf8'));
  for (const entry of Object.values(raw.entries || {})) {
    if (isMonsterWorldEntry(entry)) {
      entry.content = monsterNarrativeText(entry.content);
      if (Array.isArray(entry.key) && entry.key.some(Boolean)) {
        entry.constant = false;
        entry.selective = true;
      }
    }
  }
  reconcileLegacyMonsterNames(raw);
  const existingMonsterIds = new Set(
    Object.values(raw.entries || {})
      .map((entry) => entry.extensions?.wanxiang?.monsterId)
      .filter(Boolean),
  );
  const nextUidRef = {
    current: Math.max(-1, ...Object.keys(raw.entries || {}).map(Number)) + 1,
  };
  for (const id of Object.keys(ALL_MONSTER_LORE)) {
    const def = DEFINITIONS[id];
    if (!def) continue;
    if (existingMonsterIds.has(id) && !LADDER_MONSTER_IDS.has(id)) continue;
    const legacyName = ENEMY_LEGACY_DISPLAY_NAME_OVERRIDES[id];
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.monsterId === id,
      (uid) => ({
        ...newWorldEntry(uid),
        comment: `怪物图鉴：${def.name}`,
        key: [id, def.name, ...(legacyName ? [legacyName] : [])],
        content: monsterNarrativeText(monsterWorldbook(id, def.name)),
        constant: false,
        selective: true,
        order: 180,
        position: 1,
        matchScenario: true,
        excludeRecursion: true,
        preventRecursion: true,
        apiTargets: ['script', 'chat'],
        extensions: {
          wanxiang: {
            monsterId: id,
            apiTargets: ['script', 'chat'],
          },
        },
      }),
      nextUidRef,
    );
  }
  ensureQuarrySummonEntry(raw, nextUidRef);
  const validMainWorldIds = new Set(MAIN_WORLD_LORE.map((lore) => lore.id));
  for (const [uid, entry] of Object.entries(raw.entries || {})) {
    const mainWorldId = entry.extensions?.wanxiang?.mainWorld;
    if (mainWorldId && !validMainWorldIds.has(mainWorldId)) delete raw.entries[uid];
  }
  for (const lore of MAIN_WORLD_LORE) {
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.mainWorld === lore.id,
      (uid) => {
        const base = {
          ...newWorldEntry(uid),
          comment: lore.comment,
          key: [...lore.key],
          content: lore.content,
          constant: false,
          selective: true,
          order: lore.order,
          position: lore.position ?? 0,
          matchWholeWords: false,
          matchScenario: true,
          excludeRecursion: true,
          preventRecursion: true,
          apiTargets: [...(lore.apiTargets || ['character', 'script', 'chat', 'map'])],
          extensions: {
            wanxiang: {
              mainWorld: lore.id,
              ...(lore.apiTargets ? { apiTargets: [...lore.apiTargets] } : {}),
            },
          },
        };
        return base;
      },
      nextUidRef,
    );
  }
  for (const lore of MILL_WORLDBOOK_ENTRIES) {
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.millLore === lore.id,
      (uid) => ({
        ...newWorldEntry(uid),
        comment: lore.comment,
        key: [...lore.key],
        content: lore.content,
        constant: false,
        selective: true,
        order: lore.order,
        position: lore.position,
        matchWholeWords: false,
        matchScenario: true,
        excludeRecursion: true,
        preventRecursion: true,
        apiTargets: [...lore.apiTargets],
        extensions: {
          wanxiang: {
            millLore: lore.id,
            apiTargets: [...lore.apiTargets],
          },
        },
      }),
      nextUidRef,
    );
  }
  for (const lore of QUARRY_WORLDBOOK_ENTRIES) {
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.quarryLore === lore.id,
      (uid) => ({
        ...newWorldEntry(uid),
        comment: lore.comment,
        key: [...lore.key],
        content: lore.content,
        constant: false,
        selective: true,
        order: lore.order,
        position: lore.position,
        matchWholeWords: false,
        matchScenario: true,
        excludeRecursion: true,
        preventRecursion: true,
        apiTargets: [...lore.apiTargets],
        extensions: {
          wanxiang: {
            quarryLore: lore.id,
            apiTargets: [...lore.apiTargets],
          },
        },
      }),
      nextUidRef,
    );
  }
  for (const [entries, field] of [
    [BLACK_MARKET_WORLDBOOK_ENTRIES, 'blackMarketLore'],
    [CITY_AND_FACTION_WORLDBOOK_ENTRIES, 'cityFactionLore'],
  ]) {
    for (const lore of entries) {
      upsertEntry(
        raw,
        (entry) => entry.extensions?.wanxiang?.[field] === lore.id,
        (uid) => ({
          ...newWorldEntry(uid),
          comment: lore.comment,
          key: [...lore.key],
          content: lore.content,
          constant: false,
          selective: true,
          order: lore.order,
          position: lore.position,
          matchWholeWords: false,
          matchScenario: true,
          excludeRecursion: true,
          preventRecursion: true,
          apiTargets: [...lore.apiTargets],
          extensions: {
            wanxiang: {
              [field]: lore.id,
              apiTargets: [...lore.apiTargets],
            },
          },
        }),
        nextUidRef,
      );
    }
  }
  for (const dungeon of MILL_DUNGEONS) {
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.officialDungeonId === dungeon.id,
      (uid) => ({
        ...newWorldEntry(uid),
        comment: `官设副本：${dungeon.name}`,
        key: [dungeon.key],
        content: dungeon.outline,
        constant: false,
        selective: true,
        order: 850,
        position: 1,
        matchScenario: true,
        excludeRecursion: true,
        preventRecursion: true,
        apiTargets: ['script'],
        extensions: {
          wanxiang: {
            officialDungeonId: dungeon.id,
            apiTargets: ['script'],
          },
        },
      }),
      nextUidRef,
    );
  }
  updateGalNpcNamingRulesInPlace(raw);
  updateCombatEncyclopediaInPlace(raw);
  const { book } = normalizeWorldbook(raw, '万象酒馆世界书');
  await atomicWrite(assetPath, JSON.stringify(book, null, 2) + '\n');
  return book;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await buildBuiltinWorld();
