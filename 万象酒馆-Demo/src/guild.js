import { IMPERIAL_DUNGEONS } from './content/imperial-network.js';
import { REGIONS } from './content/regions.js';
import { createRng } from './equipment-scale.js';
import { createBountyQuest } from './tavern-quests.js';
import { LEARNABLE_SKILLS, LEARNABLE_SKILL_CATEGORIES } from './content/learnable-skills.js';
import { learnUniversalSkill, restoreLearnedSkills } from './learnable-skills.js';
import { spawnBountySkirmish } from './skirmishes.js';

export const GUILD_RANKS = Object.freeze([
  Object.freeze({ rank: 'E', title: '铁章新锐', minMerit: 0, discount: 0, bonusPct: 0 }),
  Object.freeze({ rank: 'D', title: '铜星旅人', minMerit: 100, discount: 0.05, bonusPct: 10 }),
  Object.freeze({ rank: 'C', title: '银月执剑', minMerit: 280, discount: 0.1, bonusPct: 20 }),
  Object.freeze({ rank: 'B', title: '辉金精锐', minMerit: 580, discount: 0.15, bonusPct: 30 }),
  Object.freeze({ rank: 'A', title: '秘银协理', minMerit: 1000, discount: 0.2, bonusPct: 45 }),
  Object.freeze({ rank: 'S', title: '星冠传奇', minMerit: 1600, discount: 0.25, bonusPct: 60 }),
]);

export const GUILD_BOUNTIES = Object.freeze([
  Object.freeze({
    id: 'bounty-mill-vermin',
    rank: 'E',
    tier: '低阶',
    title: '绿蕨磨坊 · 水渠清鼠',
    description:
      '星钟城南门执政官签发｜奉帝国行省政务官之命张贴此告：凡身手尚可之佣兵或冒险者皆可揭榜。近日西南郊绿蕨磨坊干渠内巨鼠成群，夜间更有废弃齿轮自行咬合之异响。接榜后速往水渠外围清剿鼠巢并击退鼠王，持胜绩回公会账房兑银。',
    level: 2,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['mill']),
    objectiveLabel: '完成绿蕨磨坊任意路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 70,
    ether: 24,
    merit: 60,
  }),
  Object.freeze({
    id: 'bounty-moss-clear',
    rank: 'E',
    tier: '低阶',
    title: '翠苔浅谷 · 兽害清剿',
    description:
      '星钟城卫戍队委任｜西南牧道连日遭遇苔泥魔物滋扰，两辆载运干草的牛车被迫折返。执政署悬红招募新锐小队深入翠苔浅谷，逐杀盘踞浅滩的狂躁魔核，为过往商旅重开试炼通道。',
    level: 3,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['moss-hollow']),
    objectiveLabel: '完成翠苔浅谷任意路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 75,
    ether: 28,
    merit: 65,
  }),
  Object.freeze({
    id: 'bounty-road-patrol',
    rank: 'E',
    tier: '低阶',
    title: '出城草坡 · 官道肃清令',
    description:
      '帝国驿路总管悬赏｜凡过往旅人皆当留神：星钟城西南「出城草坡」一带近来频见游荡魔物伺机拦路。接下此帖即按线报标定敌踪——可直赴大地图「出城草坡」截杀游荡兽群，或顺路清扫断垣戍堡，事毕凭印信支领赏金。',
    level: 5,
    targetKind: 'any-road',
    targetMaps: Object.freeze(['border-watch']),
    spawnSkirmish: Object.freeze({
      nodeId: 'cross-meadow',
      ecology: 'plains',
      tier: 'elite',
      level: 5,
      label: '草坡劫道兽群 · 悬赏',
    }),
    objectiveLabel: '于大地图击败「出城草坡」等游荡敌群，或通关断垣戍堡 1 次',
    targetCount: 1,
    gold: 105,
    ether: 36,
    merit: 85,
  }),
  Object.freeze({
    id: 'bounty-downs-raiders',
    rank: 'D',
    tier: '低阶',
    title: '风草长坡 · 荒野狼群猎杀',
    description:
      '西境商会联名告示｜风草长坡昨夜又有驼队遭野群伏击，哨探已在古道丘脊处盯住它们的巢迹。接取委托后可直接前往大地图「风草长坡」巡敌开战；凡将作祟兽群击溃者，商会将按约加付以太碎晶与公会功勋。',
    level: 9,
    targetKind: 'any-road',
    targetMaps: Object.freeze(['border-watch']),
    spawnSkirmish: Object.freeze({
      nodeId: 'cross-downs',
      ecology: 'plains',
      tier: 'boss',
      level: 9,
      label: '风草长坡 · 悬赏凶首',
      exclusiveNode: true,
    }),
    objectiveLabel: '前往大地图「风草长坡」击败悬赏刷新敌群 1 次',
    targetCount: 1,
    gold: 155,
    ether: 55,
    merit: 120,
  }),
  Object.freeze({
    id: 'bounty-pines-stalker',
    rank: 'C',
    tier: '中阶',
    title: '松林古道 · 林缘异兽赏格',
    description:
      '月痕护林哨所密呈｜老松官道深处林影近来多有异兽徘徊，猎户不敢独行。公会特派资深旅人前去清缴，接单后敌群将在大地图「松林古道」即时现形。勿问源由，只需令林道重归宁静，赏格即刻兑现。',
    level: 12,
    targetKind: 'any-road',
    targetMaps: Object.freeze(['whisper-grove', 'forest']),
    spawnSkirmish: Object.freeze({
      nodeId: 'cross-pines',
      ecology: 'forest',
      tier: 'boss',
      level: 12,
      label: '松林异兽群 · 悬赏',
      exclusiveNode: true,
    }),
    objectiveLabel: '前往大地图「松林古道」击败悬赏刷新敌群 1 次',
    targetCount: 1,
    gold: 230,
    ether: 85,
    merit: 165,
  }),
  Object.freeze({
    id: 'bounty-whisper-spores',
    rank: 'C',
    tier: '中阶',
    title: '微光苔林 · 荧光毒瘴',
    description:
      '炼金药师公契约｜微光苔林北麓菌群浓度异乎寻常，几名采药学徒被毒雾困在枯木外圈。悬红征召耐力过人之士深入林缘，击散荧光孢子簇并剖出核心魔晶交予管事查验。',
    level: 11,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['whisper-grove', 'forest']),
    objectiveLabel: '完成微光苔林或月痕古林任意路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 210,
    ether: 80,
    merit: 150,
  }),
  Object.freeze({
    id: 'bounty-ridge-hunt',
    rank: 'B',
    tier: '中阶',
    title: '白石山口 · 边军协防讨伐',
    description:
      '艾诺布林边军校尉批文｜通往白石山口的军粮补给道频频失联，疑似高阶霜原异怪借雪雾截击哨兵。揭榜即于大地图「白石山口」标出目标方位，直接前往迎战歼灭，以军功券换取公会厚酬。',
    level: 17,
    targetKind: 'any-road',
    targetMaps: Object.freeze(['frost']),
    spawnSkirmish: Object.freeze({
      nodeId: 'cross-ridge',
      ecology: 'highland',
      tier: 'boss',
      level: 17,
      label: '白石山口 · 冰原恶兽',
      exclusiveNode: true,
    }),
    objectiveLabel: '前往大地图「白石山口」击败悬赏刷新敌群 1 次',
    targetCount: 1,
    gold: 330,
    ether: 125,
    merit: 235,
  }),
  Object.freeze({
    id: 'bounty-cistern-check',
    rank: 'B',
    tier: '中阶',
    title: '旧都水窖 · 防线复核',
    description:
      '银冠水务署密札｜银冠城北麓旧水窖与霜晶矿窟的古老守卫核心双双失序。因恐民夫生乱，水务署不愿大张旗鼓，特经由公会私下聘请精锐队伍入窟镇压，事成另有高阶以太奉上。',
    level: 16,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['silver-cistern', 'frost']),
    objectiveLabel: '完成旧都水窖或霜晶矿窟任意路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 310,
    ether: 120,
    merit: 220,
  }),
  Object.freeze({
    id: 'bounty-ruins-survey',
    rank: 'B',
    tier: '高阶',
    title: '界隙遗迹 · 高地深勘',
    description:
      '炼金魔法学院外聘委托｜野果坡彼端的界隙遗迹地脉震颤愈发频密，学院学士急需实勘石室守卫强度与核心矿脉读数。凡敢深入古代回廊击破守门构造体者，公会照约批付重金。',
    level: 22,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['ruins']),
    objectiveLabel: '完成界隙遗迹任意路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 440,
    ether: 180,
    merit: 310,
  }),
  Object.freeze({
    id: 'bounty-aqueduct-warden',
    rank: 'A',
    tier: '高阶',
    title: '旧渠拱道 · 古代构装截杀',
    description:
      '帝国工部高阶通缉｜东境「旧渠拱道」石桥下近来涌出失控古代金属造物，重型货车已停运七日。揭榜后将由线人实时标定桥下伏击点，赴大地图「旧渠拱道」迎战击毁者，赏金如数奉上。',
    level: 22,
    targetKind: 'any-road',
    targetMaps: Object.freeze(['ash-foundry', 'forge']),
    spawnSkirmish: Object.freeze({
      nodeId: 'cross-aqueduct',
      ecology: 'coast',
      tier: 'boss',
      level: 22,
      label: '旧渠拱道 · 古代构装',
      exclusiveNode: true,
    }),
    objectiveLabel: '前往大地图「旧渠拱道」击败悬赏刷新敌群 1 次',
    targetCount: 1,
    gold: 460,
    ether: 190,
    merit: 325,
  }),
  Object.freeze({
    id: 'bounty-ash-expedition',
    rank: 'A',
    tier: '高阶',
    title: '东境炽渊 · 古窑与星殿',
    description:
      '皇室枢密院加急文书｜灰烬古窑、余烬铸坊乃至星陨古坛相继传出高烈度魔力异常。兹以皇室印玺担保：凡能踏破指定高阶险境、清剿其中领主级隐患之勇者，必得丰厚封赏与传奇功勋。',
    level: 22,
    targetKind: 'dungeon',
    targetMaps: Object.freeze(['ash-foundry', 'forge', 'astral-sanctum', 'tide']),
    objectiveLabel: '完成任一指定高阶副本的路线节点，含首领战，共 1 次',
    targetCount: 1,
    gold: 480,
    ether: 200,
    merit: 340,
  }),
]);

export const GUILD_TRIALS = Object.freeze([
  Object.freeze({
    id: 'trial-novice',
    name: '公会初阶合练',
    level: 4,
    tier: 'E 级模拟',
    description: '不耗精力也无需 API，与公会驯化魔偶及浅谷拟态体切磋磨合阵容连携。',
    enemyIds: Object.freeze(['mossSlime', 'sprout', 'pebble']),
    merit: 18,
    gold: 25,
  }),
  Object.freeze({
    id: 'trial-adept',
    name: '银月小队演武',
    level: 11,
    tier: 'C 级演练',
    description: '模拟帝国中游战区协同攻防，检验奶妈、护盾与集火破防节奏。',
    enemyIds: Object.freeze(['hound', 'warden', 'livingVine']),
    merit: 40,
    gold: 60,
  }),
  Object.freeze({
    id: 'trial-master',
    name: '高阶战术对抗演习',
    level: 19,
    tier: 'A 级高压',
    description: '面对高阶魔导核心与铁卫防线的高压模拟演习，胜出可获大额功勋。',
    enemyIds: Object.freeze(['cinderImp', 'hollowSentry', 'hexer']),
    merit: 75,
    gold: 120,
  }),
]);

export function newGuildState() {
  return {
    merit: 0,
    completedBounties: 0,
    sparringWins: 0,
    unlockedIntel: [],
  };
}

export function restoreGuildState(value) {
  const base = newGuildState();
  if (!value || typeof value !== 'object') return base;
  const merit =
    Number.isSafeInteger(value.merit) && value.merit >= 0 ? Math.min(9999999, value.merit) : 0;
  const completedBounties =
    Number.isSafeInteger(value.completedBounties) && value.completedBounties >= 0
      ? Math.min(99999, value.completedBounties)
      : 0;
  const sparringWins =
    Number.isSafeInteger(value.sparringWins) && value.sparringWins >= 0
      ? Math.min(99999, value.sparringWins)
      : 0;
  const validDungeonIds = new Set(IMPERIAL_DUNGEONS.map((d) => d.id));
  const unlockedIntel = Array.isArray(value.unlockedIntel)
    ? [...new Set(value.unlockedIntel.filter((id) => validDungeonIds.has(id)))]
    : [];
  return { merit, completedBounties, sparringWins, unlockedIntel };
}

export function guildRankInfo(merit = 0) {
  const currentMerit = Math.max(0, Number(merit) || 0);
  let currentIndex = 0;
  for (let i = 0; i < GUILD_RANKS.length; i++) {
    if (currentMerit >= GUILD_RANKS[i].minMerit) currentIndex = i;
  }
  const current = GUILD_RANKS[currentIndex];
  const next = GUILD_RANKS[currentIndex + 1] || null;
  const pct = next
    ? Math.min(
        100,
        Math.round(((currentMerit - current.minMerit) / (next.minMerit - current.minMerit)) * 100),
      )
    : 100;
  return { current, next, currentMerit, pct };
}

export function guildIntelList(library) {
  const unlocked = new Set(library?.guild?.unlockedIntel || []);
  const visited = new Set(library?.unlockedDungeons || []);
  return [...IMPERIAL_DUNGEONS]
    .sort((a, b) => a.level - b.level)
    .map((dungeon) => {
      const region = REGIONS[dungeon.id] || {};
      const cost = 20 + Math.floor(dungeon.level / 5) * 15;
      return {
        id: dungeon.id,
        name: dungeon.name,
        tier: dungeon.tier || region.tier || '常规',
        level: dungeon.level,
        biome: dungeon.biome || region.biome || dungeon.id,
        boss: region.boss || null,
        hookTitle: region.taskHooks?.[0]?.title || '',
        hookDesc: region.taskHooks?.[0]?.description || region.description || '',
        bossName: region.taskHooks?.[0]?.bossName || '',
        enemies: dungeon.enemyIds || region.enemies || [],
        unlocked: unlocked.has(dungeon.id),
        visitedOnMap: visited.has(dungeon.id),
        cost,
      };
    });
}

export function unlockGuildIntel(library, dungeonId) {
  if (!library) return { ok: false, reason: '存档未就绪' };
  library.guild = restoreGuildState(library.guild);
  const item = guildIntelList(library).find((entry) => entry.id === dungeonId);
  if (!item) return { ok: false, reason: '情报条目不存在' };
  if (item.unlocked) return { ok: true, already: true, item };
  if ((library.inventory?.gold || 0) < item.cost) {
    return { ok: false, reason: `金币不足（查阅卷宗需 ${item.cost} 金币）` };
  }
  library.inventory.gold -= item.cost;
  library.guild.unlockedIntel.push(dungeonId);
  return { ok: true, cost: item.cost, item: { ...item, unlocked: true } };
}

export function acceptGuildBounty(library, bountyId) {
  if (!library) return { ok: false, reason: '存档未就绪' };
  const spec = guildBountyBoard(library).find((entry) => entry.id === bountyId);
  if (!spec) return { ok: false, reason: '这张悬赏未张贴在当前告示板上' };
  const quests = (library.tavernQuests ||= []);
  const existing = quests.find((entry) => entry.bountyId === spec.id);
  if (existing && existing.status === 'active') {
    return { ok: false, reason: '该悬赏已在委托名录中' };
  }
  const quest = createBountyQuest(spec);
  for (const entry of quests) entry.tracked = false;
  quest.tracked = true;
  if (existing && existing.status === 'completed') {
    const idx = quests.indexOf(existing);
    quests[idx] = quest;
  } else {
    quests.push(quest);
  }
  const spawnedSkirmish = spawnBountySkirmish(library, spec);
  return { ok: true, quest, spawnedSkirmish };
}

/** Read-only daily snapshot; only accepting a posted notice enqueues a bounty in the journal. */
export function guildBountyBoard(library) {
  const day = Math.max(1, Math.trunc(Number(library?.daily?.day) || 1));
  const current = new Set(
    (library?.tavernQuests || [])
      .filter((quest) => quest.status === 'active')
      .map((quest) => quest.bountyId),
  );
  const regular = GUILD_BOUNTIES.filter((bounty) => bounty.rank === 'E');
  const rotating = GUILD_BOUNTIES.filter((bounty) => bounty.rank !== 'E');
  const random = createRng(`guild-board:${day}`);
  const shuffle = (bounties) =>
    bounties
      .map((bounty) => ({ bounty, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ bounty }) => bounty);
  // Use the same game-day seed at render and accept time; leave room for next day’s notices.
  const count = Math.min(
    rotating.length,
    1 + Math.floor(random() * Math.max(1, rotating.length - 1)),
  );
  const posted = [...regular, ...shuffle(rotating).slice(0, count)];
  const active = GUILD_BOUNTIES.filter(
    (bounty) => current.has(bounty.id) && !posted.includes(bounty),
  );
  return shuffle([...posted, ...active]);
}

export function isBountyReadyToClaim(quest) {
  if (!quest || quest.type !== 'bounty' || quest.claimed || quest.status === 'completed') {
    return false;
  }
  return (
    Array.isArray(quest.objectives) &&
    quest.objectives.length > 0 &&
    quest.objectives.every((obj) => (obj.current || 0) >= (obj.target || 1))
  );
}

export function recordGuildCombatProgress(library, { kind, map, nodeId } = {}) {
  if (!library) return { updatedQuests: [], readyQuests: [], passiveMerit: 0 };
  library.guild = restoreGuildState(library.guild);
  const passiveMerit = kind === 'dungeon' ? 12 : kind === 'skirmish' ? 8 : 0;
  if (passiveMerit > 0) library.guild.merit += passiveMerit;

  const updatedQuests = [];
  const readyQuests = [];
  for (const quest of library.tavernQuests || []) {
    if (quest.type !== 'bounty' || quest.status !== 'active') continue;
    const exclusiveNode = Boolean(
      quest.spawnSkirmish?.exclusiveNode && quest.spawnSkirmish?.nodeId,
    );
    const matchesDungeon =
      kind === 'dungeon' &&
      !exclusiveNode &&
      (!quest.targetMaps?.length || quest.targetMaps.includes(map));
    const matchesRoad =
      quest.targetKind === 'any-road' &&
      ((kind === 'skirmish' &&
        (!exclusiveNode || !nodeId || nodeId === quest.spawnSkirmish.nodeId)) ||
        (kind === 'dungeon' && !exclusiveNode && quest.targetMaps?.includes(map)));
    if (!matchesDungeon && !matchesRoad) continue;
    let changed = false;
    for (const obj of quest.objectives || []) {
      if ((obj.current || 0) < (obj.target || 1)) {
        obj.current = Math.min(obj.target || 1, (obj.current || 0) + 1);
        changed = true;
      }
    }
    if (changed) {
      updatedQuests.push(quest);
      if (isBountyReadyToClaim(quest)) readyQuests.push(quest);
    }
  }
  return { updatedQuests, readyQuests, passiveMerit };
}

export function claimGuildBountyReward(library, questOrBountyId) {
  if (!library) return { ok: false, reason: '存档未就绪' };
  library.guild = restoreGuildState(library.guild);
  const quest = (library.tavernQuests || []).find(
    (entry) => entry.id === questOrBountyId || entry.bountyId === questOrBountyId,
  );
  if (!quest || !isBountyReadyToClaim(quest)) {
    return { ok: false, reason: '悬赏目标尚未达成或已领奖' };
  }
  const beforeRank = guildRankInfo(library.guild.merit).current.rank;
  const bonusPct = guildRankInfo(library.guild.merit).current.bonusPct || 0;
  const scale = 1 + bonusPct / 100;
  const gold = Math.round((quest.rewards?.gold || 0) * scale);
  const ether = Math.round((quest.rewards?.ether || 0) * scale);
  const merit = quest.rewards?.merit || 0;

  library.inventory.gold = Math.min(999999999, (library.inventory?.gold || 0) + gold);
  library.inventory.ether = Math.min(999999999, (library.inventory?.ether || 0) + ether);
  library.guild.merit += merit;
  library.guild.completedBounties += 1;
  quest.status = 'completed';
  quest.claimed = true;
  const afterRank = guildRankInfo(library.guild.merit).current;
  return {
    ok: true,
    quest,
    rewards: { gold, ether, merit },
    rankedUp: afterRank.rank !== beforeRank ? afterRank : null,
  };
}

export function recordGuildSparringWin(library, trial) {
  if (!library) return { merit: 0, gold: 0, rankedUp: null };
  library.guild = restoreGuildState(library.guild);
  const beforeRank = guildRankInfo(library.guild.merit).current.rank;
  const merit = trial?.merit || 15;
  const gold = trial?.gold || 20;
  library.guild.merit += merit;
  library.guild.sparringWins += 1;
  library.inventory.gold = Math.min(999999999, (library.inventory?.gold || 0) + gold);
  const afterRank = guildRankInfo(library.guild.merit).current;
  return { merit, gold, rankedUp: afterRank.rank !== beforeRank ? afterRank : null };
}

export function guildSkillCatalog(library) {
  const guildState = restoreGuildState(library?.guild);
  const rank = guildRankInfo(guildState.merit).current;
  const learnedSet = new Set(restoreLearnedSkills(library?.learnedSkills));
  return LEARNABLE_SKILLS.map((skill) => ({
    ...skill,
    categoryLabel: LEARNABLE_SKILL_CATEGORIES[skill.category] || skill.category,
    learned: learnedSet.has(skill.id),
    unlockedByMerit: guildState.merit >= (skill.meritReq || 0),
    discountedCost:
      skill.price > 0 ? Math.max(1, Math.round(skill.price * (1 - rank.discount))) : 0,
  }));
}

export function buyGuildSkillManual(library, skillId) {
  if (!library) return { ok: false, reason: '存档未就绪' };
  library.guild = restoreGuildState(library.guild);
  library.learnedSkills = restoreLearnedSkills(library.learnedSkills);
  const item = guildSkillCatalog(library).find((entry) => entry.id === skillId);
  if (!item) return { ok: false, reason: '未知的战技秘籍' };
  if (item.learned) return { ok: false, reason: '已研习该特技' };
  if (!item.unlockedByMerit) {
    return { ok: false, reason: `需要公会功勋达到 ${item.meritReq} 后方可研习` };
  }
  const cost = item.discountedCost;
  const gold = library.inventory?.gold || 0;
  if (gold < cost) return { ok: false, reason: `金币不足（需要 ${cost} 金币）` };
  library.inventory.gold = gold - cost;
  learnUniversalSkill(library, skillId);
  return { ok: true, skill: item, cost };
}
