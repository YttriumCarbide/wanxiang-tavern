import { readFile } from 'node:fs/promises';
import { atomicWrite } from '../server/disk-store.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newWorldEntry, normalizeWorldbook, characterWorldEntry } from '../src/ai/worldbook.js';
import { isMonsterWorldEntry, monsterNarrativeText } from '../src/ai/monster-narrative.js';
import { DEFAULT_PROTAGONIST_NAME, buildPresetProtagonist } from '../src/content/qingyuan.js';
import { COMBAT_ENCYCLOPEDIA_APPEND, MILL_WORLDBOOK_ENTRIES } from '../src/content/mill-lore.js';
import { QUARRY_WORLDBOOK_ENTRIES } from '../src/content/quarry-lore.js';
import { BLACK_MARKET_WORLDBOOK_ENTRIES } from '../src/content/black-market-lore.js';
import { CITY_AND_FACTION_WORLDBOOK_ENTRIES } from '../src/content/city-and-faction-lore.js';
import { CLOCKTOWER_WORLDBOOK_ENTRIES } from '../src/content/clocktower-lore.js';
import { MAIN_WORLD_LORE } from '../src/content/main-world-lore.js';
import { LADDER_ENEMIES, LADDER_BOSSES } from '../src/content/ladder-adversaries.js';
import { ALL_MONSTER_LORE, monsterWorldbook } from '../src/content/monsters.js';
import { MILL_DUNGEONS } from '../src/content/official-dungeons.js';
import { tavernCanonText } from '../src/content/world.js';
import { EDITH_SETTING } from '../src/content/edith.js';
import { PANDORA_SETTING } from '../src/content/pandora.js';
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

function updateScriptNarrativeRulesInPlace(raw, nextUidRef) {
  for (const entry of Object.values(raw.entries || {})) {
    const rule = entry.extensions?.wanxiang?.generationRule;
    if (rule === 'script-act-choice') {
      entry.content = `【选择事件幕写法模块（用于 \`choice\` / \`event\` 幕）】
1. 紧扣主线冲突与当地势力，严禁凑“鸡毛蒜皮琐事”：第 2 幕必须围绕本章 \`taskHooks\` 的核心矛盾、对手阴谋或当前挂载势力的真实利益纠葛展开——例如「盘外暗算与试探」「阵营/幕僚抛出的立场通牒」「截获关键证人/密信」「对被擒线人或异常线索的强硬/怀柔处置」。
   - **严禁编写与主线割裂的生活琐事**：禁止再写“捡到发光硬币/买点心/路边小贩扯皮/同伴无故拌嘴/捡块奇怪石头”这类对主线与世界观零推进的水戏。
   - **同地图多关强制避重**：参考 \`previousStories\` 与已推进关卡进度，同一张地图连打几关时必须错开事件切口（例如第 1 关写立威与资格争夺、第 2 关写暗巷眼线与幕后赌盘、第 3 关写阵营拉拢与盘外狙击），绝对不准连着写同一款套路。
2. 在玩家拍板之前刹住车：开场只把真实的局势分歧、诱惑或两难摆到台面，停在需要玩家做决定的前一拍；2～4 个选项必须代表**截然不同的立场、手段或代价取向**，不能是毫无差别的敷衍选项。
3. 五节点副本选择数据（\`story[1]\` + \`data.adventure.event\`）：填写 \`{ "title": "事件标题", "description": "当前局势与分歧说明", "choices": [{ "label": "短选项名", "detail": "具体做法与潜在得失", "attr": "str|dex|con|int|wis|cha", "dc": 9, "actor": "可选执行人提示" }] }\`（2～4 项；每项可附 \`attr\`/\`dc\` 标注属性与 5～18 难度）。第 2 节点奖励由程序随机发，正文和选项绝不许写 \`reward\` 字段，不许预告或承诺金币、以太、药水、契约或战利品。`;
    } else if (rule === 'adventure-nodes') {
      entry.content = `【自由任务幕写法模块（用于 \`quest\` 幕，如副本第 4 节点 \`story[3]\` + \`data.adventure.quest\`）】
这一幕是**最终 Boss 战前夕的「临门掀底牌 / 核心矛盾破局」**，要让玩家亲自交涉、逼问、识破或抢夺先机，绝不在开场把事演完或剧透标准答案。
1. **必须直连主线、严禁重复杂活**：第 4 幕必须承接前 3 幕埋下的疑点、本关 Boss 设下的阻挠或当前势力的关键角力（例如当场拆穿篡改名册/私藏赃物、在倒计时前保住证人、破除核心结界或压服敌方副手）。
   - **严禁泛泛跑腿凑数**：禁止在同地图多关反复写“修好坏锁/找回遗失钥匙/搬开碎石/收集通用草药”这类千篇一律的机械杂活；每一关第 4 幕的场景锚点与人物关系都要有独特戏剧张力。
2. 开场正文（约 150～350 字）：写出抵达核心阻挠点时碰见谁、眼前正在上演什么紧迫局面，留足可介入空间。
3. \`quest.description\`（约 120～180 字）：显示在界面标题下、任务列表上方，用来交代当下处境、在场人物与矛盾缘由；不复制开场正文，不剧透解法或结局。
4. \`quest.overview\`（固定 4 项观察）：每项写 \`{ "location": "具体位置", "detail": "那里看得到/听得到什么具体事物" }\`。只列与破局相关的客观现象与痕迹，不直接解释“这东西拿来干嘛”。
5. \`quest.goals\`（2～6 项，至少一项 \`required: true\`）：每项只填 \`objective\` 与 \`required\`。用大白话说清“要达成什么局势结果”，不写谜语标题，不锁死唯一做法。
6. \`quest.dcHints\`（可选）：可附 1～3 条 \`{"action":"险阻或交涉情形","attr":"str|dex|con|int|wis|cha","dc":8~14}\`。
7. \`quest.commonState\`（仅旧版自由 RP 需要）：写明搞定所有必选目标后众人站到的新局面，后续 Boss 战从此局面接起，不假定玩家用了哪一种偏门手段。

【客观任务裁定】
1. 只回应玩家实际行动：只回应玩家本轮实际提出的行动，不替玩家补说关键台词、主动承诺或抢决定权。
2. 尊重 NPC 立场与事实门槛：NPC 有自身算计与防线，不主动白送答案或认怂；调查需有可核实发现，交涉需有等价筹码或明确回音，只靠靠近或口头宣称成功不算完成。
3. 允许分步推进：一次回复只取得部分进展属正常，不一次性包办所有目标。
4. 环境观察固定四条：每条客观简洁，不直接把攻略写在场景说明里。`;
    } else if (rule === 'script-plot') {
      entry.content = String(entry.content || '')
        .replace(
          '- `story[1]`【旅途插曲与抉择（承）】：战斗暂歇，借第 2 幕选择事件展现当地奇特风貌、路途小意外或同伴之间的性格反差，稳稳停在需要玩家做决定的那一刻。',
          '- `story[1]`【风波升级与抉择（承）】：具体幕类型看 `request.acts[1]`。若是选择事件幕，须紧扣本章主线冲突或本地势力摩擦抛出真实分歧与抉择，绝不写无关琐事；若是纯故事幕（`story`），则按「单幕纯故事写法模块」集中演透世界观与人物交锋。',
        )
        .replace(
          '- `story[3]`【关隘前的自由调查（蓄力）】：抵达最终区域前，开启第 4 幕自由任务（`quest`）。写出眼前亟待解决的机关、结界、交涉或救援困境；环境信息保持客观，但允许同伴在对话中提出带个人性格的猜测，把破局决定权留给玩家。',
          '- `story[3]`【终战前夕的掀底牌（蓄力）】：具体幕类型看 `request.acts[3]`。若是自由任务幕（`quest`），须直指本章核心阴谋或势力阻挠的临门一关；若是纯故事幕（`story`），则用关键对白/势力表态/城邦气象把气氛稳稳推到 Boss 战边缘。',
        );
    } else if (rule === 'script-output') {
      entry.content = String(entry.content || '').replace(
        '二、`story` 五幕数组（对应 `request.acts` 顺序，仅索引 `0, 2, 4` 进入战斗）',
        '二、`story` 五幕数组（按 `request.acts` 顺序与幕类型编写；若某幕 `type` 为 `"story"`，则该幕为无战斗、无检定的纯故事演出，对应不需要在正文里强行塞入战斗遭遇）',
      );
    }
  }

  upsertEntry(
    raw,
    (entry) => entry.extensions?.wanxiang?.generationRule === 'script-act-story',
    (uid) => ({
      ...newWorldEntry(uid),
      comment: '剧本：单幕纯故事写法模块 @D',
      key: ['script:act-story'],
      content: `【单幕纯故事写法模块（用于 \`request.acts\` 中 \`type:"story"\` 的幕）】
当某一幕被设为 \`story\`（常见于用第 2、4 幕替换原本的琐碎事件，专门扩展世界观与势力描写）时，遵循以下规则：
1. **零战斗、零检定、零水戏**：
   - 本幕不触发战斗、不强行刷出拦路小怪、不写属性/DC 检定（严禁 \`[[DC_CHECK]]\` 或 \`<wanxiang_dc>\`），也不得在正文里私自发放装备、金币或数值奖励。
2. **用“在场事件”演世界观，严禁念百科说明书**：
   - 不要让旁白或向导干念几百字的地理/政体/历史设定集；
   - 必须通过 **具体人物的言行、现场规则冲突或细节摩擦** 把背景演活：例如城卫核验凭证时的态度、万圣殿仲裁官与世袭贵族之间的冷场、炼金学士用“留影光镜”记账的高傲语气、御台上大人物不怒自威的气场、边军老兵对镀金兵器的嗤笑。
3. **吃准已挂载的势力、城市与 NPC 锚点**：
   - 优先使用本次激活世界书里命中的势力、地标与常驻/在场 NPC，展现他们在本章此刻的真实算计与态度；
   - 绝不提前剧透或抢走后续战斗 Boss 的终极对决戏（Boss 只宜留名、露背影、传出令谕或由外围爪牙映射其存在）。
4. **“可跳过也可插话”的戏剧收口（重点）**：
   - 玩家在本幕结束后既可以**直接翻向下一幕**，也可以**当场打字插话/回应在场人物**；
   - 因此严禁替玩家主角（\`protagonistId\`）一口气把表态说完或替其做长期政治承诺；每幕末尾停在同伴或 NPC 向众人抛出话头、追问或微妙沉默的那一拍，使“直接往后走”顺理成章，“玩家开口接话”也极有戏可演。`,
      constant: false,
      selective: true,
      order: 915,
      position: 0,
      matchWholeWords: false,
      matchScenario: false,
      excludeRecursion: true,
      preventRecursion: true,
      apiTargets: ['script'],
      extensions: {
        wanxiang: {
          generationRule: 'script-act-story',
          apiTargets: ['script'],
        },
      },
    }),
    nextUidRef,
  );

  upsertEntry(
    raw,
    (entry) => entry.extensions?.wanxiang?.generationRule === 'script-story-node',
    (uid) => ({
      ...newWorldEntry(uid),
      comment: '剧本：整关纯故事节点写法与输出格式 @D',
      key: ['script:story-node'],
      content: `【整关纯故事节点创作与输出规范（用于 \`kind:"story"\` 无战斗关卡）】
你正在编写一趟**不含任何战斗与属性检定**的纯剧情主线/世界观篇章节点（幕数以 \`request.acts.length\` 为准，通常为 3～5 幕）。

一、剧情推进重点（重在世界观、群像与势力交锋）
1. **结构分工（不靠打架撑篇幅）**：
   - 首幕：落地入城/进场的感官气象、体制规矩与同行者的第一反应（序幕 \`prologue\` 只管开场氛围，不剧透后文转折）；
   - 中间幕：沿着挂载的地点与势力展开**具体事件与对话交锋**（如多方势力照面暗流、风声打探、阵营规则试探、同伴彼此价值观碰撞），每幕推进一个新信息或新人物反应；
   - 末幕：把关键人情、势力态度的变化与下一步目标（指向后续战斗或下一节点）收束落地。
2. **禁止念设定、禁止替主角拍板、禁止战斗/检定**：
   - 全程不出现 \`[[DC_CHECK]]\`，不凭空开打，不私发装备/属性，不代替玩家主角下决定；
   - 每幕同样收束在“既可自然往下演、也欢迎玩家插话表态”的一拍。

二、输出格式（沿用 SCRIPT v6 精简字段）
仅在唯一一组 \`<wanxiang_output>\` 与 \`</wanxiang_output>\` 内输出 JSON：
- \`schemaVersion\`: \`6\`
- \`story\`: 长度严格等于 \`request.acts.length\` 的字符串数组（内部使用紧凑 Gal 标记 \`【旁】\` \`【@角色ID】\` \`【@npc:短身份·真名|立绘编号】\`）
- \`data\`:
  - \`title\`: 4～10 字章节标题（不剧透后半转折）
  - \`prologue\`: 2 段纯散文开场定场白（\\n\\n 分隔，无 Gal 标记）
  - \`epilogueGal\`: 收束后的同伴互动 Gal 尾声
  - \`epilogueProse\`: 几句纯散文收尾（与 \`prologue\` 呼应）
  - \`npcs\`: 实际出场的非剧组 NPC 短字符串数组（\`"姓名|简短身份|首次幕索引"\`）
- 本模式**无需** \`battleLines\` 与 \`adventure\` 字段（底部如附动态 JSON Schema，以 Schema 为准）。`,
      constant: false,
      selective: true,
      order: 916,
      position: 0,
      matchWholeWords: false,
      matchScenario: false,
      excludeRecursion: true,
      preventRecursion: true,
      apiTargets: ['script'],
      extensions: {
        wanxiang: {
          generationRule: 'script-story-node',
          apiTargets: ['script'],
        },
      },
    }),
    nextUidRef,
  );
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
    if (entry.extensions?.wanxiang?.canon === 'tavern') {
      entry.content = tavernCanonText();
    } else if (entry.extensions?.wanxiang?.characterId === 'official-edith') {
      entry.content = String(entry.content || '').replace(
        /经历：[^\n]+/u,
        `经历：${EDITH_SETTING.history}`,
      );
    } else if (entry.extensions?.wanxiang?.characterId === 'official-pandora') {
      entry.content = String(entry.content || '').replace(
        /经历：[^\n]+/u,
        `经历：${PANDORA_SETTING.history}`,
      );
    }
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
  upsertEntry(
    raw,
    (entry) =>
      entry.extensions?.wanxiang?.characterId === 'character-qingyuan' &&
      (entry.extensions?.wanxiang?.characterCategory === 'protagonist' ||
        /^主角设定[：:]/u.test(entry.comment || '')),
    (uid) =>
      characterWorldEntry(
        buildPresetProtagonist({ gender: 'male', name: DEFAULT_PROTAGONIST_NAME }),
        uid,
        'character-qingyuan',
      ),
    nextUidRef,
  );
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
    [CLOCKTOWER_WORLDBOOK_ENTRIES, 'clocktowerLore'],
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
  updateScriptNarrativeRulesInPlace(raw, nextUidRef);
  updateCombatEncyclopediaInPlace(raw);
  const { book } = normalizeWorldbook(raw, '万象酒馆世界书');
  await atomicWrite(assetPath, JSON.stringify(book, null, 2) + '\n');
  return book;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await buildBuiltinWorld();
