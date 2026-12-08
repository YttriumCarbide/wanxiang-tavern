import { BUFFS } from './buffs.js';
import { CHANGJING_YUEXI } from './content/changjing-yuexi.js';
import { FOREST_ENEMIES, FOREST_BOSSES } from './content/forest-adversaries.js';
import { FROST_ENEMIES, FROST_BOSSES } from './content/frost-adversaries.js';
import { UNIVERSAL_ENEMIES, UNIVERSAL_BOSSES } from './content/universal-adversaries.js';
import { LADDER_ENEMIES, LADDER_BOSSES } from './content/ladder-adversaries.js';
import { COMMON_ENEMIES, COMMON_BOSSES } from './content/common-adversaries.js';
import { MILL_ENEMIES, MILL_BOSSES } from './content/mill-adversaries.js';
import { QUARRY_ENEMIES, QUARRY_BOSSES } from './content/quarry-adversaries.js';
import { RELICLIGHT_ENEMIES, RELICLIGHT_BOSSES } from './content/reliclight-adversaries.js';
import { FIRMAMENT_ENEMIES, FIRMAMENT_BOSSES } from './content/firmament-adversaries.js';
import { ELEMENTAL_SPIRIT_ENEMIES } from './content/elemental-spirits.js';
import { WILDERNESS_ENEMIES, WILDERNESS_BOSSES } from './content/wilderness-adversaries.js';
import {
  ARENA_QUALIFIER_ENEMIES,
  ARENA_QUALIFIER_BOSSES,
} from './content/arena-qualifier-adversaries.js';
import {
  SILVER_CROWN_SYNDICATE_ENEMIES,
  SILVER_CROWN_SYNDICATE_BOSSES,
} from './content/silver-crown-syndicate-adversaries.js';
import { applyEnemyTaxonomy } from './enemy-taxonomy.js';
import {
  EXTRA_ENEMIES,
  EXTRA_BOSSES,
  RUINS_ADVERSARIES,
  RUINS_BOSSES,
} from './content/new-adversaries.js';
import { EROSION_ENEMIES, EROSION_BOSSES } from './content/erosion-adversaries.js';
import {
  DRAGONHUSK_BOSSES,
  DRAGONHUSK_ENEMIES,
  GRAVE_BOSSES,
  GRAVE_ENEMIES,
  LABORATORY_BOSSES,
  LABORATORY_ENEMIES,
} from './content/new-dungeon-adversaries.js';

const OVERLORD_MODEL_OVERRIDES = Object.freeze({
  apepLamb: { model: 'apep-lamb.glb' },
  moonEye: { model: 'moon-eye.glb', anatomyIndex: 0 },
  moonCrown: { model: 'moon-eye.glb', anatomyIndex: 1 },
  moonRoot: { model: 'moon-eye.glb', anatomyIndex: 2 },
  ares: { model: 'ares.glb', anatomyIndex: 0 },
  aresCannonLeft: { model: 'ares.glb', anatomyIndex: 1 },
  aresCannonRight: { model: 'ares.glb', anatomyIndex: 2 },
  radiantWyvern: { model: 'radiant-wyvern.glb' },
  alchemicalPuppet: { model: 'alchemical-puppet.glb' },
  darkscaleWarlord: { model: 'darkscale-warlord.glb' },
  banditSyndicateKing: { model: 'bandit-syndicate-king.glb' },
  arenaQualifierIronCoach: { model: 'arena-q-iron-coach.glb' },
  silverCrownSyndicateArchon: { model: 'silver-crown-syndicate-archon.glb' },
  reliclightClock: { model: 'reliclight-clock.glb' },
  firmamentSkyShark: { model: 'firmament-shark.glb' },
  reliclightPatroller: { model: 'reliclight-patroller.glb' },
  graveCorruptedKeeper: { model: 'grave-corrupted-keeper.glb' },
  shedPrismaticCube: { model: 'shed-prismatic-cube.glb' },
  huskProfessor: { model: 'husk-professor.glb' },
});

function prepareEnemyDefinition(entry) {
  const modelOverride = OVERLORD_MODEL_OVERRIDES[entry.id];
  return applyEnemyTaxonomy(modelOverride ? { ...entry, ...modelOverride } : entry);
}
export { BUFFS };
export const HEROES = [
  CHANGJING_YUEXI,
  {
    id: 'lyria',
    weapon: 'sword',
    name: '绯璃',
    color: '#d48c98',
    portrait: 'swordswoman',
    hp: 36,
    mp: 18,
    limit: 2,
    attack: 9,
    attackName: '斩击',
    skills: [
      {
        id: 'blade-dance',
        name: '二重刃舞',
        ap: 2,
        mp: 3,
        target: 'enemy',
        text: '造成22伤害，施加4流血。',
        effects: [
          { type: 'damage', value: 22 },
          { type: 'buff', buff: 'bleed', value: 4 },
        ],
      },
      {
        id: 'edge',
        name: '战锋',
        passive: true,
        location: '前场',
        text: '身处前场时获得1力量。',
        buff: 'strength',
        value: 1,
      },
    ],
    entrySkill: {
      id: 'entry-lyria',
      name: '拔刀·瞬斩',
      text: '换入时对正对位敌人造成12点伤害并施加4层流血。',
      target: 'opposite',
      effects: [
        { type: 'damage', value: 12 },
        { type: 'buff', buff: 'bleed', value: 4 },
      ],
    },
  },
  {
    id: 'morrow',
    weapon: 'staff',
    name: '时砂',
    color: '#89c6cd',
    portrait: 'chronomancer',
    hp: 30,
    mp: 26,
    limit: 1,
    attack: 5,
    attackName: '砂针',
    skills: [
      {
        id: 'delay',
        name: '迟滞',
        ap: 1,
        mp: 3,
        target: 'enemy',
        text: '施加2迟缓与1虚弱，后移敌人行动。',
        effects: [
          { type: 'buff', buff: 'slow', value: 2 },
          { type: 'buff', buff: 'weak', value: 1 },
        ],
      },
      {
        id: 'hourglass',
        name: '凝固时刻',
        ap: 2,
        mp: 5,
        target: 'enemy',
        text: '造成15伤害，施加3迟缓。',
        effects: [
          { type: 'damage', value: 15 },
          { type: 'buff', buff: 'slow', value: 3 },
        ],
      },
    ],
    entrySkill: {
      id: 'entry-morrow',
      name: '时隙停滞',
      text: '换入时对所有敌人施加1层迟缓，实时后移其行动顺序。',
      target: 'allEnemies',
      effects: [{ type: 'buff', buff: 'slow', value: 1 }],
    },
  },
  {
    id: 'serin',
    weapon: 'staff',
    name: '塞琳',
    color: '#b7cb98',
    portrait: 'healer',
    hp: 32,
    mp: 26,
    limit: 1,
    attack: 4,
    attackName: '光矢',
    skills: [
      {
        id: 'prayer',
        name: '春息祈祷',
        ap: 1,
        mp: 3,
        target: 'ally',
        text: '回复10生命，施加4再生。',
        effects: [
          { type: 'heal', value: 10 },
          { type: 'buff', buff: 'regen', value: 4 },
        ],
      },
      {
        id: 'comfort',
        name: '后援慰藉',
        passive: true,
        location: '后场',
        text: '身处后场时，回合末为生命最低的存活队友额外回复2生命。',
        endHeal: 2,
      },
    ],
    entrySkill: {
      id: 'entry-serin',
      name: '战地圣愈',
      text: '换入时为生命比例最低的存活队友回复8点生命并施加4层再生。',
      target: 'lowestAlly',
      effects: [
        { type: 'heal', value: 8 },
        { type: 'buff', buff: 'regen', value: 4 },
      ],
    },
  },
  {
    id: 'vesper',
    weapon: 'staff',
    name: '鸦隐',
    color: '#b39acb',
    portrait: 'warlock',
    hp: 30,
    mp: 24,
    limit: 1,
    attack: 5,
    attackName: '蚀影',
    skills: [
      {
        id: 'corrosion',
        name: '侵蚀印记',
        ap: 1,
        mp: 3,
        target: 'enemy',
        text: '施加6中毒与2易伤。',
        effects: [
          { type: 'buff', buff: 'poison', value: 6 },
          { type: 'buff', buff: 'vulnerable', value: 2 },
        ],
      },
      {
        id: 'raven-ward',
        name: '鸦羽护身',
        passive: true,
        location: '全战斗',
        text: '本场战斗中持续获得1铁皮。',
        buff: 'iron',
        value: 1,
      },
    ],
    entrySkill: {
      id: 'entry-vesper',
      name: '影羽寄生',
      text: '换入时甩出暗紫鸦羽没入正对位敌人影子，造成8点伤害并附加4层中毒与1层易伤。',
      target: 'opposite',
      effects: [
        { type: 'damage', value: 8 },
        { type: 'buff', buff: 'poison', value: 4 },
        { type: 'buff', buff: 'vulnerable', value: 1 },
      ],
    },
  },
  {
    id: 'rook',
    weapon: 'bow',
    name: '游隼',
    color: '#cfb782',
    portrait: 'ranger',
    hp: 34,
    mp: 18,
    limit: 2,
    attack: 8,
    attackName: '穿弦',
    skills: [
      {
        id: 'snipe',
        name: '压制射击',
        ap: 1,
        mp: 2,
        target: 'enemy',
        text: '造成13伤害，施加2虚弱。',
        effects: [
          { type: 'damage', value: 13 },
          { type: 'buff', buff: 'weak', value: 2 },
        ],
      },
      {
        id: 'provisions',
        name: '远行整备',
        passive: true,
        location: '战斗外',
        text: '在酒馆整备时增加4点蓝量上限，进入副本时填满；战斗中不回蓝。',
        bonusMp: 4,
      },
    ],
    entrySkill: {
      id: 'entry-rook',
      name: '鹰眼狙击',
      text: '换入时挽弓疾射精准狙击生命最低的敌人，造成16点穿透伤害。',
      target: 'lowestEnemy',
      effects: [{ type: 'damage', value: 16 }],
    },
  },
];
export const ENEMIES = [
  {
    id: 'mossSlime',
    attackStyle: 'slime-bounce',
    name: '苔藓史莱姆',
    title: '弱怪 / 简单攻击',
    color: '#91bb78',
    portrait: 'moss-slime',
    model: 'moss-slime.glb',
    hp: 26,
    mp: 0,
    speed: 3,
    limit: 1,
    buffs: {},
    intents: [
      {
        name: '轻撞',
        slot: 0,
        text: '攻击左位7伤害',
        effects: [{ type: 'damage', value: 7 }],
      },
    ],
  },
  {
    id: 'sprout',
    attackStyle: 'mushroom-bonk',
    name: '腐木魔菇',
    title: '弱怪 / 缓慢攻击',
    color: '#d1a776',
    portrait: 'sprout',
    model: 'sprout.glb',
    hp: 24,
    mp: 0,
    speed: 1,
    limit: 1,
    buffs: {},
    intents: [
      {
        name: '敲打',
        slot: 2,
        text: '攻击右位6伤害',
        effects: [{ type: 'damage', value: 6 }],
      },
    ],
  },
  {
    id: 'pebble',
    attackStyle: 'pebble-shards',
    name: '碎石魔灵',
    title: '弱怪 / 薄盾',
    color: '#a9b3b6',
    portrait: 'pebble',
    model: 'pebble.glb',
    hp: 34,
    mp: 0,
    speed: 2,
    limit: 1,
    buffs: {},
    intents: [
      {
        name: '缩壳撞',
        slot: 1,
        text: '获得3护盾，攻击中位7伤害',
        selfShield: 3,
        effects: [{ type: 'damage', value: 7 }],
      },
    ],
  },
  {
    id: 'hound',
    attackStyle: 'claw-pounce',
    name: '裂隙猎犬',
    title: '快速 / 流血',
    color: '#b46e57',
    portrait: 'hound',
    model: 'hound.glb',
    hp: 64,
    mp: 0,
    speed: 5,
    limit: 1,
    buffs: {},
    intents: [
      {
        name: '撕咬',
        slot: 0,
        text: '攻击左位17伤害，施加4流血',
        effects: [
          { type: 'damage', value: 17 },
          { type: 'buff', buff: 'bleed', value: 4 },
        ],
      },
      {
        name: '扑击',
        slot: 2,
        text: '攻击右位18伤害',
        effects: [{ type: 'damage', value: 18 }],
      },
    ],
  },
  {
    id: 'warden',
    attackStyle: 'stone-slam',
    name: '遗迹石卫',
    title: '精英 / 守门巨像',
    elite: true,
    color: '#8d9fa6',
    portrait: 'golem',
    model: 'warden.glb',
    hp: 118,
    mp: 0,
    speed: 3,
    limit: 1,
    buffs: { iron: 1 },
    openingIntent: {
      name: '封门震击',
      slot: 1,
      selfShield: 12,
      text: '获得12护盾，震击中位17伤害',
      effects: [{ type: 'damage', value: 17 }],
    },
    intents: [
      {
        name: '重盾反震',
        slot: 1,
        selfShield: 15,
        selfBuff: { guard: 1 },
        text: '获得15护盾与1层守势，反震中位17伤害',
        effects: [{ type: 'damage', value: 17 }],
      },
      {
        name: '崩壁重锤',
        slot: 0,
        text: '猛砸左位22伤害，施加2易伤',
        effects: [
          { type: 'damage', value: 22 },
          { type: 'buff', buff: 'vulnerable', value: 2 },
        ],
      },
    ],
  },
  {
    id: 'hexer',
    attackStyle: 'ember-bolt',
    name: '余烬祭司',
    title: '法术 / 中毒',
    color: '#b097c6',
    portrait: 'cultist',
    model: 'hexer.glb',
    hp: 62,
    mp: 0,
    speed: 1,
    limit: 1,
    buffs: {},
    intents: [
      {
        name: '毒焰',
        slot: 2,
        text: '攻击右位13伤害，施加5中毒',
        effects: [
          { type: 'damage', value: 13 },
          { type: 'buff', buff: 'poison', value: 5 },
        ],
      },
      {
        name: '衰败咒',
        slot: 1,
        text: '攻击中位14伤害，施加2虚弱',
        effects: [
          { type: 'damage', value: 14 },
          { type: 'buff', buff: 'weak', value: 2 },
        ],
      },
    ],
  },
  ...EXTRA_ENEMIES,
  ...UNIVERSAL_ENEMIES,
  ...FOREST_ENEMIES,
  ...FROST_ENEMIES,
  ...MILL_ENEMIES,
  ...QUARRY_ENEMIES,
  ...EROSION_ENEMIES,
  ...GRAVE_ENEMIES,
  ...DRAGONHUSK_ENEMIES,
  ...LABORATORY_ENEMIES,
  ...ARENA_QUALIFIER_ENEMIES,
  ...SILVER_CROWN_SYNDICATE_ENEMIES,
  ...RELICLIGHT_ENEMIES,
  ...FIRMAMENT_ENEMIES,
  ...ELEMENTAL_SPIRIT_ENEMIES,
  ...WILDERNESS_ENEMIES,
].map(prepareEnemyDefinition);
export const BOSSES = [
  {
    id: 'bossGate',
    attackStyle: 'gate-crush',
    name: '缚界巨像',
    title: 'Boss / 石卫与界门核心',
    boss: true,
    actions: 2,
    enragedActions: 3,
    splitActions: true,
    color: '#dfb46d',
    portrait: 'boss-gate',
    model: 'boss-gate.glb',
    hp: 158,
    mp: 0,
    speed: 3,
    limit: 1,
    buffs: { iron: 1 },
    phaseThreshold: 0.5,
    intents: [
      { name: '重铠震击', slot: 1, selfShield: 9, effects: [{ type: 'damage', value: 10 }] },
      {
        name: '两翼崩塌',
        slots: [0, 2],
        effects: [
          { type: 'damage', value: 6 },
          { type: 'buff', buff: 'vulnerable', value: 1 },
        ],
      },
      {
        name: '界门蓄势',
        slot: 0,
        selfShield: 8,
        effects: [{ type: 'damage', value: 8 }],
      },
    ],
    enragedIntents: [
      {
        name: '裂核重锤',
        slot: 1,
        effects: [
          { type: 'damage', value: 11 },
          { type: 'buff', buff: 'bleed', value: 2 },
        ],
      },
      { name: '崩壁震击', slots: [0, 1, 2], effects: [{ type: 'damage', value: 6 }] },
      {
        name: '残垣压顶',
        slots: [0, 2],
        selfShield: 8,
        effects: [
          { type: 'damage', value: 7 },
          { type: 'buff', buff: 'weak', value: 1 },
        ],
      },
    ],
  },
  {
    id: 'bossBloom',
    attackStyle: 'spore-volley',
    name: '夜蕈母体',
    title: 'Boss / 古林孢子与再生',
    boss: true,
    actions: 2,
    enragedActions: 3,
    splitActions: true,
    phaseMode: 'threshold',
    color: '#bdaaed',
    portrait: 'boss-bloom',
    model: 'boss-bloom.glb',
    hp: 132,
    mp: 0,
    speed: 4,
    limit: 1,
    buffs: { regen: 2 },
    phaseThreshold: 0.5,
    intents: [
      {
        name: '毒花绽放',
        slot: 2,
        effects: [
          { type: 'damage', value: 7 },
          { type: 'buff', buff: 'poison', value: 2 },
        ],
      },
      {
        name: '缠根缚',
        slots: [0, 1],
        effects: [
          { type: 'damage', value: 6 },
          { type: 'buff', buff: 'bleed', value: 2 },
        ],
      },
      {
        name: '汲露聚孢',
        slot: 1,
        selfShield: 6,
        effects: [{ type: 'damage', value: 8 }],
      },
    ],
    enragedIntents: [
      {
        name: '狂孢风暴',
        slots: [0, 1, 2],
        effects: [
          { type: 'damage', value: 5 },
          { type: 'buff', buff: 'poison', value: 2 },
        ],
      },
      {
        name: '噬生藤',
        slot: 0,
        selfHeal: 5,
        effects: [
          { type: 'damage', value: 8 },
          { type: 'buff', buff: 'weak', value: 1 },
        ],
      },
      {
        name: '狂藤绞杀',
        slots: [1, 2],
        effects: [
          { type: 'damage', value: 7 },
          { type: 'buff', buff: 'bleed', value: 2 },
        ],
      },
    ],
  },
  ...EXTRA_BOSSES,
  ...UNIVERSAL_BOSSES,
  ...FOREST_BOSSES,
  ...FROST_BOSSES,
  ...MILL_BOSSES,
  ...QUARRY_BOSSES,
  ...EROSION_BOSSES,
  ...GRAVE_BOSSES,
  ...DRAGONHUSK_BOSSES,
  ...LABORATORY_BOSSES,
  ...ARENA_QUALIFIER_BOSSES,
  ...SILVER_CROWN_SYNDICATE_BOSSES,
  ...RELICLIGHT_BOSSES,
  ...FIRMAMENT_BOSSES,
  ...WILDERNESS_BOSSES,
].map(prepareEnemyDefinition);
const additionalEnemies = [
  ...RUINS_ADVERSARIES,
  ...RUINS_BOSSES,
  ...LADDER_ENEMIES,
  ...LADDER_BOSSES,
  ...COMMON_ENEMIES,
  ...COMMON_BOSSES,
].map(prepareEnemyDefinition);
export const DEFINITIONS = Object.fromEntries(
  [...HEROES, ...ENEMIES, ...BOSSES, ...additionalEnemies].map((d) => [d.id, d]),
);
export const ENCOUNTERS = [
  {
    name: '遗迹外厅',
    map: 'ruins',
    enemyIds: ['mossSlime', 'sprout'],
    hpScale: 1,
    description: '两只弱小生物挡在门口。观察攻击位置，练习普通攻击与换位。',
  },
  {
    name: '霜晶矿窟',
    map: 'frost',
    enemyIds: ['pebble', 'sprout'],
    hpScale: 1,
    description: '碎石魔灵和腐木魔菇守着回廊。魔灵会给自己加盾，试试连续行动。',
  },
  {
    name: '余烬铸坊',
    map: 'forge',
    enemyIds: ['cinderImp', 'pebble'],
    hpScale: 0.8,
    description: '灰炉机兵在锻台间弹射火星，与碎石魔灵一同守住铸坊。',
  },
  {
    name: '潮汐星殿',
    map: 'tide',
    enemyIds: ['crystalBeetle', 'tideJelly'],
    hpScale: 0.8,
    description: '晶背甲虫与潮灯水母守在星盘旁，注意薄盾和微量中毒。',
  },
  {
    name: '封印核心',
    map: 'ruins',
    boss: true,
    hpScale: 0.65,
    description: '最终对决。敌人降到半血后更换意图。',
  },
];
const BOSS_MAP_OVERRIDES = Object.freeze({
  millVoleAlpha: 'mill',
  millRoachSwarm: 'mill',
  millVampireBat: 'mill',
  millMoldSlimeBoss: 'mill',
  alchemicalPuppet: 'mill',
  bossBloom: 'forest',
  moonEye: 'forest',
  bossTide: 'tide',
  abyssDevourerPython: 'tide',
  unmooredJudge: 'tide',
  ares: 'frost',
  radiantWyvern: 'relic',
  darkscaleWarlord: 'graystone-quarry',
  banditSyndicateKing: 'black-market',
  arenaQualifierTowerCaptain: 'duel-arena',
  arenaQualifierPikeCaptain: 'duel-arena',
  arenaQualifierMaul: 'duel-arena',
  arenaQualifierBladeCaptain: 'duel-arena',
  arenaQualifierHoundCaptain: 'duel-arena',
  arenaQualifierVeteran: 'duel-arena',
  arenaQualifierIronCoach: 'duel-arena',
  silverCrownSyndicateArchon: 'silver-shield-exhibition',
  reliclightSolarValkyrie: 'wilderness',
  reliclightGrandOrrery: 'wilderness',
  reliclightSovereignAutomaton: 'wilderness',
  wildernessWindwolfMatriarch: 'wilderness',
  wildernessSkybannerGriffin: 'wilderness',
  wildernessCairnTitan: 'wilderness',
  wildernessMeadowSovereign: 'wilderness',
  wildernessSunroadCenturion: 'wilderness',
  reliclightPatroller: 'wilderness',
  reliclightClock: 'clocktower-gallery',
  firmamentLeviathanSerpent: 'firmament-cascade',
  firmamentSkyRoc: 'firmament-cascade',
  firmamentAetherUndine: 'firmament-cascade',
  firmamentSkyShark: 'firmament-cascade',
});

const bossSquadFor = (boss) => {
  const squads = {
    millVoleAlpha: ['millVolePup', boss, 'millCanalFrog'],
    millRoachSwarm: ['millMossBug', boss, 'millShellBeetle'],
    millVampireBat: ['millDustBat', boss, 'millStrayCat'],
    millMoldSlimeBoss: ['millMiniMoldSlime', boss, 'millPaleSlug'],
    alchemicalPuppet: [boss],
    darkscaleWarlord: [boss],
    bossBloom: ['warden', boss, 'hound'],
    moonEye: ['moonCrown', 'moonEye', 'moonRoot'],
    radiantWyvern: ['pureCreationElemental', boss, 'pureDestructionElemental'],
    bossTide: ['tideJelly', boss, 'crystalBeetle'],
    abyssDevourerPython: ['tideJelly', boss, 'crystalBeetle'],
    unmooredJudge: ['crystalBeetle', boss, 'tideJelly'],
    returningCore: ['cinderImp', boss, 'pebble'],
    ruinsGate: ['patrolHound', boss, 'stoneBallista'],
    chasmBeast: ['viperShadow', boss, 'raptorStorm'],
    brassColossus: ['stoneBeetle', boss, 'brassSeeker'],
    cinderPriest: ['tombBeetle', boss, 'cultistSpecter'],
    apepLamb: [boss],
    ares: ['aresCannonLeft', boss, 'aresCannonRight'],
    ladderWebSpider: ['ladderCliffLizard', boss, 'ladderCarrionBat'],
    ladderCrowman: ['ladderCarrionBat', boss, 'drakeBadlandFalcon'],
    banditSyndicateKing: [boss],
    arenaQualifierTowerCaptain: ['arenaQualifierWoodShield', boss, 'arenaQualifierSlinger'],
    arenaQualifierPikeCaptain: ['arenaQualifierStaff', boss, 'arenaQualifierPitchfork'],
    arenaQualifierMaul: ['arenaQualifierSmith', boss, 'arenaQualifierStick'],
    arenaQualifierBladeCaptain: ['arenaQualifierKnives', boss, 'arenaQualifierNet'],
    arenaQualifierHoundCaptain: ['arenaQualifierHound', boss, 'arenaQualifierRam'],
    arenaQualifierVeteran: ['arenaQualifierWoodShield', boss, 'arenaQualifierSmith'],
    arenaQualifierIronCoach: [boss],
    silverCrownSyndicateArchon: [boss],
    goblinKingGorg: ['goblinShaman', boss, 'goblinSapper'],
    erosionAlphaHound: ['erosionHound', boss, 'erosionWing'],
    erosionBroodScorpion: ['erosionSapper', boss, 'erosionSpitter'],
    erosionRiftTyrant: ['erosionSpitter', boss, 'erosionWing'],
    erosionCrystalColossus: ['erosionSapper', boss, 'erosionWeaver'],
    erosionAbyssHerald: ['erosionStalker', boss, 'erosionWeaver'],
    graveUndertakerAbomination: ['graveCoffinCrawler', boss, 'graveLanternWisp'],
    graveWhiteCoffin: ['graveBurialHound', boss, 'graveBellShade'],
    graveBellMatron: ['graveMourningBride', boss, 'graveGallowsCrow'],
    graveCorruptedKeeper: [boss],
    shedSanctumLancer: ['shedVotiveHound', boss, 'shedCandleDrone'],
    shedVotiveColossus: ['shedAegisPawn', boss, 'shedScriptureTurret'],
    shedChoirArchon: ['shedCantor', boss, 'shedHaloSentry'],
    shedPrismaticCube: [boss],
    huskLimbSculptor: ['huskClawTechnician', boss, 'huskShedling'],
    huskPaleHydra: ['huskPitRunner', boss, 'huskVialSpitter'],
    huskThroneReclaimer: ['huskScaleDrudge', boss, 'huskWingRover'],
    huskProfessor: [boss],
    reliclightSolarValkyrie: ['reliclightSparkDrone', boss, 'reliclightChimeMoth'],
    reliclightGrandOrrery: ['reliclightPrismTurret', boss, 'reliclightScribeAutomaton'],
    reliclightSovereignAutomaton: ['reliclightAegisPawn', boss, 'reliclightHalberdSentry'],
    reliclightClock: [boss],
    firmamentLeviathanSerpent: ['firmamentRippleFin', boss, 'firmamentGildedEel'],
    firmamentSkyRoc: ['firmamentSkyGull', boss, 'firmamentHaloSwallow'],
    firmamentAetherUndine: ['firmamentFoamSprite', boss, 'firmamentGaleWisp'],
    firmamentSkyShark: [boss],
    wildernessWindwolfMatriarch: ['wildernessGrassHound', boss, 'wildernessGaleHawk'],
    wildernessSkybannerGriffin: ['wildernessGaleHawk', boss, 'wildernessBreezeWasp'],
    wildernessCairnTitan: ['wildernessCairnGolem', boss, 'wildernessPebbleBeetle'],
    wildernessMeadowSovereign: ['wildernessCloverSlime', boss, 'wildernessSuncapShroom'],
    wildernessSunroadCenturion: ['wildernessRoadScout', boss, 'wildernessSteppeRam'],
    reliclightPatroller: [boss],
  };
  return squads[boss] || ['hound', boss, 'hexer'];
};

export function encounterSpec(index, boss = 'bossGate') {
  if (!Number.isInteger(index) || !ENCOUNTERS[index]) throw Error('战斗序号无效');
  const spec = { ...ENCOUNTERS[index] };
  if (spec.boss) {
    spec.name = DEFINITIONS[boss]?.name || '首领战';
    spec.map = BOSS_MAP_OVERRIDES[boss] || 'ruins';
    spec.enemyIds = bossSquadFor(boss);
  } else spec.enemyIds = [...spec.enemyIds];
  return spec;
}
/** Empty enemy positions keep their stone bases; non-boss elites take center stage while preserving authored boss layouts. */
export function enemySlots(ids, definitions = DEFINITIONS) {
  if (!Array.isArray(ids) || !ids.length) return [];
  const eliteIdx = ids.findIndex((id) => definitions?.[id]?.elite && !definitions?.[id]?.boss);
  if (eliteIdx >= 0) {
    if (ids.length === 1) return [null, ids[0], null];
    if (ids.length === 2) {
      return eliteIdx === 0 ? [null, ids[0], ids[1]] : [ids[0], ids[1], null];
    }
    if (eliteIdx === 1) return [...ids];
    const rest = ids.filter((_, idx) => idx !== eliteIdx);
    return [rest[0], ids[eliteIdx], rest[1], ...rest.slice(2)];
  }
  if (ids.length === 1) return [null, ids[0], null];
  if (ids.length === 2) return [ids[0], null, ids[1]];
  return [...ids];
}
export const positionText = (move) =>
  (move.slots || [move.slot]).map((i) => ['左', '中', '右'][i]).join('、') + '位';
export const BASIC = { id: 'attack', name: '普通攻击', ap: 1, mp: 0, target: 'enemy' };
export function ability(id, skillId, definitions = DEFINITIONS) {
  const d = definitions[id];
  if (!d) return undefined;
  if (skillId === 'attack')
    return {
      ...BASIC,
      name: d.attackName,
      target: d.attackTarget || BASIC.target,
      ...(d.basicAttackInjuredMark ? { basicAttackInjuredMark: true } : {}),
      effects: [{ type: 'damage', value: d.attack }],
    };
  return d.skills?.find((s) => s.id === skillId && !s.passive);
}
