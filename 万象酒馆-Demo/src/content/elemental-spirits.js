const hit = (value) => ({ type: 'damage', value });
const buff = (key, value, target = 'opponents') => ({ type: 'buff', buff: key, value, target });
const selfBuff = (key, value) => ({ type: 'buff', buff: key, value, target: 'self' });
const heal = (value, target = 'lowestAlly') => ({ type: 'heal', value, target });

function move(name, text, effects, extra = {}) {
  return { name, text, effects, ...extra };
}

function slug(id) {
  return id.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
}

function spiritUnit(id, name, config, intents, extra = {}) {
  const art = slug(id);
  return {
    id,
    name,
    faction: '万象灵境',
    category: 'spirit',
    baseSpecies: '魔灵',
    color: config.color,
    portrait: art,
    model: `${art}.glb`,
    attackStyle: config.attackStyle || 'tide-ribbon',
    attackType: config.attackType,
    weaknesses: config.weaknesses,
    toughness: config.toughness,
    hp: config.hp,
    mp: 0,
    speed: config.speed,
    limit: config.limit || 1,
    title: config.title,
    description: config.description,
    buffs: config.buffs || {},
    tactic: config.tactic || { target: 'exposed' },
    intents,
    ...extra,
  };
}

/**
 * 12 尊元素灵体（6 基础元素灵体 + 6 富饶元素灵体），供地图 API 复用与生成池选用。
 */
export const ELEMENTAL_SPIRIT_ENEMIES = Object.freeze([
  // ---- 6 基础元素灵体 ----
  spiritUnit(
    'basicWaterSpirit',
    '水元素灵体',
    {
      title: '基础灵体 / 涌泉水精',
      color: '#58b8e6',
      attackStyle: 'tide-ribbon',
      attackType: 'ice',
      weaknesses: ['lightning', 'wind', 'spear'],
      toughness: 2,
      hp: 40,
      speed: 3,
      description:
        '由清冽活水凝聚而成的晶莹灵体，环绕着轻旋的水环与浮珠，受惊时会扬起潮带冲刷前排。',
    },
    [
      move('水击', '卷起弧形水带抽击中位，造成 8 点伤害。', [hit(8)], { slot: 1 }),
      move('滋润', '聚拢水汽为己方血量最低者回复 7 点生命。', [heal(7, 'lowestAlly')], {
        slot: 1,
      }),
    ],
  ),
  spiritUnit(
    'basicFireSpirit',
    '火元素灵体',
    {
      title: '基础灵体 / 跃焰火精',
      color: '#f2783a',
      attackStyle: 'ember-bolt',
      attackType: 'fire',
      weaknesses: ['ice', 'wind', 'spear'],
      toughness: 2,
      hp: 38,
      speed: 4,
      description: '在炽热火芯外裹着金红焰冠的活跃火灵，飘行时拖出零星火星，偏向直接灼烧目标。',
    },
    [
      move(
        '火弹',
        '甩出灼热火球轰击左位，造成 9 点伤害并施加 1 层易伤。',
        [hit(9), buff('vulnerable', 1)],
        {
          slot: 0,
        },
      ),
      move('火星', '炸开一圈火星掠过前排左、中两格，各造成 6 点伤害。', [hit(6)], {
        slots: [0, 1],
      }),
    ],
  ),
  spiritUnit(
    'basicWindSpirit',
    '风元素灵体',
    {
      title: '基础灵体 / 轻岚风精',
      color: '#7cd9b4',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['fire', 'ice', 'sword'],
      toughness: 2,
      hp: 34,
      speed: 5,
      description: '半透明的青碧气旋缠绕着淡金风羽，身形轻灵难捉，善以细密风刃同时掠过多个站位。',
    },
    [
      move('风刃', '旋出两道青翠风刃切向右、中两格，各造成 6 点伤害。', [hit(6)], {
        slots: [1, 2],
      }),
      move(
        '疾风',
        '卷起上升气流令自身获得 1 层敏捷并轻割正前格 5 点伤害。',
        [hit(5), selfBuff('haste', 1)],
        {
          slot: 0,
        },
      ),
    ],
  ),
  spiritUnit(
    'basicLightningSpirit',
    '电元素灵体',
    {
      title: '基础灵体 / 鸣弧雷精',
      color: '#e8c94f',
      attackStyle: 'cinder-spark',
      attackType: 'lightning',
      weaknesses: ['wind', 'axe', 'brawl'],
      toughness: 2,
      hp: 36,
      speed: 5,
      description: '核心跳动着亮黄电弧的菱晶灵体，周围悬着细小雷针，行动迅疾并容易打乱防线。',
    },
    [
      move(
        '电击',
        '劈出一道直落雷矢打击中位，造成 8 点伤害并附加 1 层易伤。',
        [hit(8), buff('vulnerable', 1)],
        { slot: 1 },
      ),
      move('跳电', '电弧在左右两格间跳跃，各造成 6 点伤害。', [hit(6)], { slots: [0, 2] }),
    ],
  ),
  spiritUnit(
    'basicLightSpirit',
    '光元素灵体',
    {
      title: '基础灵体 / 澄辉光精',
      color: '#f5df8c',
      attackStyle: 'astral-cascade',
      attackType: 'light',
      weaknesses: ['dark', 'sword', 'spear'],
      toughness: 2,
      hp: 39,
      speed: 3,
      description: '如浮空棱镜般柔和发亮的圣白光灵，羽状光片缓速旋动，既能投射光束也能为同伴覆盾。',
    },
    [
      move(
        '光矢',
        '射出细亮光束灼击正中，造成 8 点伤害并施加 1 层致盲。',
        [hit(8), buff('blind', 1)],
        { slot: 1 },
      ),
      move(
        '光盾',
        '洒下暖白微光，为己方全体提供 5 点护盾。',
        [{ type: 'shield', value: 5, target: 'allAllies' }],
        { slot: 1 },
      ),
    ],
  ),
  spiritUnit(
    'basicDarkSpirit',
    '暗元素灵体',
    {
      title: '基础灵体 / 幽幕暗精',
      color: '#8f63d6',
      attackStyle: 'specter-wail',
      attackType: 'dark',
      weaknesses: ['light', 'fire', 'sword'],
      toughness: 2,
      hp: 39,
      speed: 4,
      description: '暗紫雾纱缠绕深曜核心的微光暗灵，边缘不断逸散墨色烟丝，习惯以虚弱诅咒削磨对手。',
    },
    [
      move(
        '暗蚀',
        '探出暗紫雾触拍击右位，造成 8 点伤害并附加 1 层虚弱。',
        [hit(8), buff('weak', 1)],
        { slot: 2 },
      ),
      move('低语', '散开薄暗影幕扫过全排，各造成 5 点伤害。', [hit(5)], { slots: [0, 1, 2] }),
    ],
  ),

  // ---- 6 进阶富饶元素灵体（精英）----
  spiritUnit(
    'abundantWaterSpirit',
    '富饶水灵体',
    {
      title: '富饶元素精英 / 丰沛沧澜灵',
      color: '#3298d6',
      attackStyle: 'tide-ribbon',
      attackType: 'ice',
      weaknesses: ['lightning', 'wind', 'spear', 'axe'],
      toughness: 3,
      hp: 96,
      speed: 3,
      description:
        '吸纳充沛泉脉凝成的高阶水元素灵体，冠顶悬着三重液态水环与湛蓝灵珠，潮涌所及皆泛丰润水光。',
    },
    [
      move('丰泉洪涌', '引动满盈水环冲刷前排全员，各造成 11 点伤害。', [hit(11)], {
        slots: [0, 1, 2],
      }),
      move(
        '沧澜厚幕',
        '令自身获得 12 点护盾与 2 层再生，同时水柱拍击中位 12 点伤害。',
        [hit(12), selfBuff('regen', 2)],
        { slot: 1, selfShield: 12 },
      ),
      move('甘霖倾注', '倾泻丰沛水华，为己方全体回复 10 点生命。', [heal(10, 'allAllies')], {
        slot: 1,
      }),
    ],
    { elite: true, tactic: { target: 'exposed', mode: 'medic' } },
  ),
  spiritUnit(
    'abundantFireSpirit',
    '富饶火灵体',
    {
      title: '富饶元素精英 / 炽盛炎冕灵',
      color: '#e85828',
      attackStyle: 'ember-bolt',
      attackType: 'fire',
      weaknesses: ['ice', 'wind', 'spear', 'sword'],
      toughness: 3,
      hp: 94,
      speed: 4,
      description:
        '火焰密集如太阳花冠的高阶火灵，双层金红火轮在身后轮转，炽热气浪能瞬间点燃整条战线。',
    },
    [
      move(
        '烈阳火雨',
        '降下密集火羽覆盖前排三格，各造成 10 点伤害并施加 2 层流血。',
        [hit(10), buff('bleed', 2)],
        { slots: [0, 1, 2] },
      ),
      move(
        '炽冕贯击',
        '凝聚高热火柱猛轰正前格，造成 16 点伤害并施加 2 层易伤。',
        [hit(16), buff('vulnerable', 2)],
        { slot: 0 },
      ),
      move('丰焰蓄势', '鼓动火冠令自身获得 2 层力量与 8 点护盾。', [selfBuff('strength', 2)], {
        slot: 1,
        selfShield: 8,
      }),
    ],
    { elite: true },
  ),
  spiritUnit(
    'abundantWindSpirit',
    '富饶风灵体',
    {
      title: '富饶元素精英 / 繁岚翠翼灵',
      color: '#4fc99b',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['fire', 'ice', 'sword', 'brawl'],
      toughness: 3,
      hp: 88,
      speed: 5,
      description:
        '生出四片翠光风翼与多层回旋涡环的丰沛风灵，所过之处草木皆随风势俯仰，攻守灵动如疾风。',
    },
    [
      move('繁岚旋切', '四翼共振卷出翠风横扫全场，各造成 10 点伤害。', [hit(10)], {
        slots: [0, 1, 2],
      }),
      move(
        '翠羽急袭',
        '以疾风连掠左、右两格，各造成 12 点伤害并使自身获得 1 层敏捷。',
        [hit(12), selfBuff('haste', 1)],
        { slots: [0, 2] },
      ),
      move(
        '风幕回护',
        '卷起贴身风墙，为己方全体提供 9 点护盾。',
        [{ type: 'shield', value: 9, target: 'allAllies' }],
        { slot: 1 },
      ),
    ],
    { elite: true },
  ),
  spiritUnit(
    'abundantLightningSpirit',
    '富饶电灵体',
    {
      title: '富饶元素精英 / 煌雷曜核灵',
      color: '#f0be2e',
      attackStyle: 'cinder-spark',
      attackType: 'lightning',
      weaknesses: ['wind', 'axe', 'brawl', 'ice'],
      toughness: 3,
      hp: 90,
      speed: 5,
      description: '周身悬浮六枚金蓝雷棱的饱满电灵，高频电芒在核心与棱晶间织成光网，极擅高频压制。',
    },
    [
      move(
        '雷网齐鸣',
        '六枚雷棱同时放电轰击全排，各造成 10 点伤害并施加 1 层易伤。',
        [hit(10), buff('vulnerable', 1)],
        { slots: [0, 1, 2] },
      ),
      move('煌雷贯穿', '束聚耀眼电枪直击中位，造成 17 点伤害。', [hit(17)], { slot: 1 }),
      move(
        '过载聚能',
        '激发电核令自身获得 2 层力量与 1 层敏捷。',
        [selfBuff('strength', 2), selfBuff('haste', 1)],
        { slot: 1 },
      ),
    ],
    { elite: true },
  ),
  spiritUnit(
    'abundantLightSpirit',
    '富饶光灵体',
    {
      title: '富饶元素精英 / 曜冕圣辉灵',
      color: '#ffe078',
      attackStyle: 'astral-cascade',
      attackType: 'light',
      weaknesses: ['dark', 'sword', 'spear', 'axe'],
      toughness: 3,
      hp: 96,
      speed: 3,
      description:
        '头顶浮现金色圣环与双层白金光翼的高阶光灵，浑身溢出丰盈暖辉，能大幅强化己方存续能力。',
    },
    [
      move(
        '耀日审光',
        '降下璀璨金光柱打击前排左、中两格，各造成 13 点伤害并施加 1 层致盲。',
        [hit(13), buff('blind', 1)],
        { slots: [0, 1] },
      ),
      move(
        '圣辉恩泽',
        '展开光翼为己方全体提供 11 点护盾并回复 7 点生命。',
        [{ type: 'shield', value: 11, target: 'allAllies' }, heal(7, 'allAllies')],
        { slot: 1 },
      ),
      move('辉芒散射', '折射多道光矢扫过全排，各造成 9 点伤害。', [hit(9)], { slots: [0, 1, 2] }),
    ],
    { elite: true, tactic: { target: 'exposed', mode: 'medic' } },
  ),
  spiritUnit(
    'abundantDarkSpirit',
    '富饶暗灵体',
    {
      title: '富饶元素精英 / 渊华夜冕灵',
      color: '#7946cc',
      attackStyle: 'specter-wail',
      attackType: 'dark',
      weaknesses: ['light', 'fire', 'sword', 'spear'],
      toughness: 3,
      hp: 98,
      speed: 4,
      description:
        '凝聚浓醇夜华的紫金暗灵，多重蚀月暗环绕核心流转，每一次脉动都伴随蚀骨暗雾与生命汲取。',
    },
    [
      move(
        '夜华蚀潮',
        '释放浓重暗紫浪潮覆盖全场，各造成 10 点伤害并施加 1 层虚弱。',
        [hit(10), buff('weak', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '暗冕汲魂',
        '凝出暗矛穿刺右位造成 15 点伤害并使自身回复 8 点生命。',
        [hit(15), heal(8, 'self')],
        { slot: 2 },
      ),
      move('蚀月凝盾', '收束暗环为自身施加 12 点护盾与 2 层力量。', [selfBuff('strength', 2)], {
        slot: 1,
        selfShield: 12,
      }),
    ],
    { elite: true },
  ),
]);
