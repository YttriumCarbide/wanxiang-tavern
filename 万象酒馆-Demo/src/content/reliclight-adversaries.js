const hit = (value) => ({ type: 'damage', value });
const buff = (key, value, target = 'opponents') => ({ type: 'buff', buff: key, value, target });
const selfBuff = (key, value) => ({ type: 'buff', buff: key, value, target: 'self' });
const heal = (value, target = 'self') => ({ type: 'heal', value, target });

function move(name, text, effects, extra = {}) {
  return { name, text, effects, ...extra };
}

function slug(id) {
  return id.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
}

function unit(id, name, config, intents, extra = {}) {
  const art = slug(id);
  return {
    id,
    name,
    faction: '遗光机械',
    color: config.color || '#e8dec6',
    portrait: art,
    model: `${art}.glb`,
    attackStyle: config.attackStyle || 'cinder-spark',
    attackType: config.attackType || 'light',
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
    ...(extra.enragedIntents ? { phaseMode: 'threshold', phaseThreshold: 0.5 } : {}),
    ...extra,
  };
}

/**
 * 18 尊「遗光机械」单位：11 小怪 + 4 精英 + 3 首领。
 * 外观与主角希尔同源——象牙白甲片、曜石黑束带关结、鎏金八芒日冕纹章与暖金提灯核心。
 */
export const RELICLIGHT_ENEMIES = [
  // ---- 11 小怪（含序章第零关双战编制）----
  unit(
    'reliclightSparkDrone',
    '遗光萤灯机',
    {
      title: '遗光机械 / 巡游提灯浮机',
      color: '#eee7d6',
      attackStyle: 'cinder-spark',
      attackType: 'light',
      weaknesses: ['sword', 'lightning', 'dark'],
      toughness: 2,
      hp: 28,
      speed: 3,
      tactic: { target: 'fixed' },
      description:
        '悬停于旷野低空的八角浮灯机偶：象牙白弧形护翼环抱菱形暖金灯核，黑铜星纹吊环随气流轻颤，一经惊扰便向正前射出灼目星束。',
    },
    [
      move('微光探照束', '稳定聚焦正前格射出烫金光矢造成 5 伤害。', [hit(5)], { slot: 0 }),
      move('余烬灯环闪', '抖落八芒星芒轻灼前排左格造成 6 伤害，自身获 2 护盾。', [hit(6)], {
        slot: 0,
        selfShield: 2,
      }),
    ],
  ),
  unit(
    'reliclightLanternHound',
    '遗光衔灯猎犬',
    {
      title: '遗光机械 / 逐影星犬',
      color: '#e5dcc8',
      attackStyle: 'claw-pounce',
      attackType: 'sword',
      weaknesses: ['spear', 'lightning', 'ice'],
      toughness: 2,
      hp: 26,
      speed: 4,
      description:
        '修长优雅的象牙白猎犬型构装体，黑色皮带状金属束环扣紧四肢关节，嘴衔微型黄铜小提灯在草径间迅捷游猎。',
    },
    [
      move('提灯扑噬', '贴地跃击中位造成 5 伤害。', [hit(5)], { slot: 1 }),
      move('日冕衔刃斩', '甩动嵌金颈环刮伤前两格各 4 伤害。', [hit(4)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'reliclightClockSpider',
    '遗光星轮蛛',
    {
      title: '遗光机械 / 测绘八足蛛',
      color: '#d8cfba',
      attackStyle: 'patrol-pounce',
      attackType: 'spear',
      weaknesses: ['brawl', 'fire', 'wind'],
      toughness: 2,
      hp: 24,
      speed: 5,
      description:
        '背负鎏金星盘日晷的白瓷八足机蛛，黑铁节足如细针般在碎石路面疾行，擅长吐出束缚光丝拖慢对手脚步。',
    },
    [
      move(
        '鎏金星丝缚',
        '射出细密金光丝缠住正前格造成 4 伤害并附加 1 迟缓。',
        [hit(4), buff('slow', 1)],
        { slot: 0 },
      ),
      move('日晷尖足刺', '疾步攒刺中位造成 6 伤害。', [hit(6)], { slot: 1 }),
    ],
  ),
  unit(
    'reliclightAegisPawn',
    '遗光护卫棋偶',
    {
      title: '遗光机械 / 白金盾卫',
      color: '#f0ece4',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['axe', 'lightning', 'dark'],
      toughness: 3,
      hp: 46,
      speed: 2,
      tactic: { target: 'fixed' },
      description:
        '身披礼服般白金分瓣裙甲与黑色束腰的高挑机偶，持一面刻有日冕星轮的厚重圆盾护住阵脚，胸前悬着一颗缓缓明灭的灯核。',
    },
    [
      move('日冕镇盾撞', '沉稳举盾前冲，对正前格造成 6 伤害并获 4 护盾。', [hit(6)], {
        slot: 0,
        selfShield: 4,
      }),
      move('星纹横护阵', '张开白金折翼庇护阵列获 6 护盾，微震前两格各 4 伤害。', [hit(4)], {
        slots: [0, 1],
        selfShield: 6,
      }),
    ],
  ),
  unit(
    'reliclightPrismTurret',
    '遗光棱镜哨塔',
    {
      title: '遗光机械 / 固定星芒炮座',
      color: '#e2dac6',
      attackStyle: 'cinder-spark',
      attackType: 'light',
      weaknesses: ['axe', 'brawl', 'wind'],
      toughness: 3,
      hp: 30,
      speed: 2,
      description:
        '四足黑铁铆钉扎入泥土的白色棱镜塔台，顶部浮着两圈反向旋转的金星环，能将天光折射为锐利光棱。',
    },
    [
      move(
        '多面折光炮',
        '蓄能一瞬后直射中位造成 7 伤害并附加 1 致盲。',
        [hit(7), buff('blind', 1)],
        {
          slot: 1,
        },
      ),
      move('星环散射波', '向左右两侧扫出灼热金光各 5 伤害。', [hit(5)], { slots: [0, 2] }),
    ],
  ),
  unit(
    'reliclightChimeMoth',
    '遗光鸣钟蛾',
    {
      title: '遗光机械 / 振铃星蛾',
      color: '#f2ead9',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['sword', 'fire', 'light'],
      toughness: 2,
      hp: 22,
      speed: 4,
      description:
        '双翼宛如半透明象牙白绸纱的浮空机蛾，翼缘点缀碎金星纹，尾端垂着微型银钟与暖灯，振翅时会洒落扰人心神的金粉。',
    },
    [
      move('清铃星粉掠', '低空掠过中位造成 5 伤害并附加 1 虚弱。', [hit(5), buff('weak', 1)], {
        slot: 1,
      }),
      move('余辉振翼风', '震动双翅扫过左中两格各 4 伤害。', [hit(4)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'reliclightScribeAutomaton',
    '遗光书记机侍',
    {
      title: '遗光机械 / 典仪司录偶',
      color: '#eae4d5',
      attackStyle: 'cinder-spark',
      attackType: 'light',
      weaknesses: ['sword', 'brawl', 'dark'],
      toughness: 2,
      hp: 27,
      speed: 3,
      description:
        '穿着黑领白袍构装外衣的修长书吏机偶，左腕托着悬浮星象铜板，右指凝成细长金笔，像在无声记录旷野上的一切变故。',
    },
    [
      move(
        '星象刻痕',
        '凌空划出金色符痕击中前位造成 5 伤害并附加 1 易伤。',
        [hit(5), buff('vulnerable', 1)],
        { slot: 0 },
      ),
      move('典仪回光咒', '为己方全阵微幅稳固机壳（自身获 3 护盾并回复 3 生命）。', [heal(3)], {
        slot: 1,
        selfShield: 3,
      }),
    ],
  ),
  unit(
    'reliclightHalberdSentry',
    '遗光曜戟哨兵',
    {
      title: '遗光机械 / 白甲持戟兵',
      color: '#ded6c4',
      attackStyle: 'corridor-cleave',
      attackType: 'spear',
      weaknesses: ['brawl', 'lightning', 'fire'],
      toughness: 3,
      hp: 34,
      speed: 3,
      description:
        '披挂白底金边肩甲与黑色绑腿的高瘦哨兵机偶，手持一柄冠有太阳徽记的长曜戟，动作像极了受过严格典仪训练的禁卫。',
    },
    [
      move('日轮曜戟刺', '笔直突刺正前格造成 7 伤害并附加 1 流血。', [hit(7), buff('bleed', 1)], {
        slot: 0,
      }),
      move('横戟扫星芒', '挥动太阳戟头横扫前两格各 5 伤害。', [hit(5)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'reliclightCenserFloater',
    '遗光提炉浮灵',
    {
      title: '遗光机械 / 温光炉机',
      color: '#efe7d2',
      attackStyle: 'ooze-splash',
      attackType: 'fire',
      weaknesses: ['ice', 'wind', 'spear'],
      toughness: 2,
      hp: 25,
      speed: 3,
      description:
        '状似倒悬白金香炉的奇异机造体，三道黑铁锁链吊着明晃晃的金色火芯，所过之处草尖都会沾上淡淡暖香与金灰。',
    },
    [
      move(
        '金灰灼洒',
        '倾洒滚烫星灰击中前两格各 4 伤害并附加 1 易伤。',
        [hit(4), buff('vulnerable', 1)],
        { slots: [0, 1] },
      ),
      move('炉芯续燃', '鼓动金火回复自身 5 生命并获 3 护盾。', [heal(5)], {
        slot: 1,
        selfShield: 3,
      }),
    ],
  ),
  unit(
    'reliclightBladeDancer',
    '遗光双星舞偶',
    {
      title: '遗光机械 / 白礼剑舞姬',
      color: '#f4eee2',
      attackStyle: 'shadow-strike',
      attackType: 'sword',
      weaknesses: ['spear', 'wind', 'lightning'],
      toughness: 2,
      hp: 26,
      speed: 5,
      description:
        '装扮犹如白金舞裙少女的人形星偶，黑色交叉腿环与鎏金星链随舞步轻响，双手各自握着一把细窄日光刺剑。',
    },
    [
      move(
        '双星交错掠',
        '踩着轻盈舞步斜斩中位造成 6 伤害并获 1 迅捷。',
        [hit(6), selfBuff('haste', 1)],
        { slot: 1 },
      ),
      move('回旋星裙斩', '旋身劈出弧光扫过前排全部三格各 4 伤害。', [hit(4)], { slots: [0, 1, 2] }),
    ],
  ),
  unit(
    'reliclightRepairBeetle',
    '遗光修补圣甲虫',
    {
      title: '遗光机械 / 金壳工匠虫',
      color: '#e0d6bf',
      attackStyle: 'beetle-burrow',
      attackType: 'axe',
      weaknesses: ['fire', 'axe', 'dark'],
      toughness: 3,
      hp: 32,
      speed: 2,
      description:
        '背甲涂着象牙釉漆、边缘嵌满八角金星的圆滚机甲虫，前端一对细巧黄铜夹钳能随时衔起碎星砂焊补同伴甲壳。',
    },
    [
      move('星砂焊钳撞', '钳击正前格造成 6 伤害，自身获 4 护盾。', [hit(6)], {
        slot: 0,
        selfShield: 4,
      }),
      move('日冕甲壳固护', '振鸣甲壳为自身附加 1 层硬甲与 5 护盾。', [selfBuff('iron', 1)], {
        slot: 1,
        selfShield: 5,
      }),
    ],
  ),

  // ---- 4 精英 ----
  unit(
    'reliclightCoronaKnight',
    '遗光日冕骑士',
    {
      title: '精英 / 遗光日冕骑士',
      color: '#f2ece0',
      attackStyle: 'corridor-cleave',
      attackType: 'sword',
      weaknesses: ['lightning', 'dark', 'axe'],
      toughness: 4,
      hp: 62,
      speed: 4,
      elite: true,
      buffs: { iron: 1 },
      description:
        '修长白金大衣与黑皮带交织的近卫精英机兵，脑后悬着一轮灿金色太阳尖刺光环，左臂垂着古铜提灯，右腕太阳长剑流淌炽光。',
    },
    [
      move(
        '日冕耀剑裁决',
        '高举太阳长剑劈落正前格造成 11 伤害、2 易伤。',
        [hit(11), buff('vulnerable', 2)],
        { slot: 0 },
      ),
      move('提灯金芒扫荡', '甩动灯焰与剑弧横斩前两格各 8 伤害并获 6 护盾。', [hit(8)], {
        slots: [0, 1],
        selfShield: 6,
      }),
    ],
    { elite: true },
  ),
  unit(
    'reliclightAstrolabeMage',
    '遗光星仪法偶',
    {
      title: '精英 / 遗光星仪法偶',
      color: '#ede5d4',
      attackStyle: 'storm-dive',
      attackType: 'light',
      weaknesses: ['sword', 'wind', 'dark'],
      toughness: 4,
      hp: 54,
      speed: 4,
      elite: true,
      description:
        '身披星象长袍的白金构装术师，两座交错旋转的鎏金浑天仪环绕双肩，掌心悬着不断坍缩又展开的金光星核。',
    },
    [
      move(
        '浑天仪星坠',
        '召唤金光星束贯穿全前场造成 7 伤害并附加 1 致盲。',
        [hit(7), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
      move('时序逆转光轮', '转动星环打击中位 10 伤害并附加 2 迟缓。', [hit(10), buff('slow', 2)], {
        slot: 1,
      }),
    ],
    { elite: true },
  ),
  unit(
    'reliclightBastionWalker',
    '遗光重垒步战机',
    {
      title: '精英 / 遗光重垒步战机',
      color: '#dcd2bd',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['fire', 'axe', 'lightning'],
      toughness: 5,
      hp: 68,
      speed: 2,
      elite: true,
      buffs: { iron: 1 },
      tactic: { target: 'shielded' },
      description:
        '双足厚重如城垛的白黑鎏金重装机甲，宽阔胸甲正中嵌着硕大日轮炉芯，每一步踏地都会激起一圈金色防壁。',
    },
    [
      move('日轮盾墙压碎', '重踏震击全前场各 8 伤害，自身获 9 护盾。', [hit(8)], {
        slots: [0, 1, 2],
        selfShield: 9,
      }),
      move('重臂破垒拳', '猛击正前格造成 13 伤害并附加 2 虚弱。', [hit(13), buff('weak', 2)], {
        slot: 0,
      }),
    ],
    { elite: true },
  ),
  unit(
    'reliclightBellWarden',
    '遗光警钟守望者',
    {
      title: '精英 / 遗光警钟守望者',
      color: '#eae2cf',
      attackStyle: 'cinder-spark',
      attackType: 'wind',
      weaknesses: ['spear', 'bow', 'ice'],
      toughness: 4,
      hp: 58,
      speed: 3,
      elite: true,
      description:
        '如钟楼般挺立的白黑高挑机兵，右臂化作吊挂巨型鎏金提灯钟的摆架，铃声荡开时能扰乱周围人的时间节奏。',
    },
    [
      move(
        '金钟震荡余波',
        '敲响巨型星灯钟震慑前两格各 9 伤害并附加 1 迟缓。',
        [hit(9), buff('slow', 1)],
        { slots: [0, 1] },
      ),
      move(
        '余辉护钟鸣',
        '鸣钟为自身回复 8 生命并获得 8 护盾，同时打击中位 7 伤害。',
        [hit(7), heal(8)],
        { slot: 1, selfShield: 8 },
      ),
    ],
    { elite: true },
  ),
];

export const RELICLIGHT_BOSSES = [
  unit(
    'reliclightSolarValkyrie',
    '遗光炽翼女武神',
    {
      title: '首领 / 遗光机械·炽翼女武神',
      color: '#f5efe2',
      attackStyle: 'storm-dive',
      attackType: 'sword',
      weaknesses: ['dark', 'lightning', 'spear', 'axe'],
      toughness: 5,
      hp: 132,
      speed: 4,
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      tactic: { target: 'fixed' },
      description:
        '展开四片象牙白礼裙光翼的遗光首席剑偶，黑金束腰映衬着耀目日冕头饰，一柄丈长太阳星剑挥落时宛若烈日降临旷野。',
    },
    [
      move('日冕十字星斩', '连斩前两格各 11 伤害并附加 2 流血。', [hit(11), buff('bleed', 2)], {
        slots: [0, 1],
      }),
      move('星翼提灯辉光', '振翼散射光刃全前场 9 伤害，自身获 9 护盾。', [hit(9)], {
        slots: [0, 1, 2],
        selfShield: 9,
      }),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '炽日裁决剑雨',
          '展开全部白金光翼倾泻星剑全前场 13 伤害、2 易伤。',
          [hit(13), buff('vulnerable', 2)],
          { slots: [0, 1, 2] },
        ),
        move('日冕终末刺', '聚焦日轮剑锋贯穿中位 20 伤害并获 12 护盾。', [hit(20)], {
          slot: 1,
          selfShield: 12,
        }),
      ],
    },
  ),
  unit(
    'reliclightGrandOrrery',
    '遗光天球圣仪',
    {
      title: '首领 / 遗光机械·天球圣仪',
      color: '#eee6d3',
      attackStyle: 'void-collapse',
      attackType: 'light',
      weaknesses: ['brawl', 'axe', 'dark', 'fire'],
      toughness: 6,
      hp: 148,
      speed: 3,
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      buffs: { iron: 1 },
      tactic: { target: 'charged' },
      description:
        '三道同心象牙白与鎏金黄铜天球仪环护的巨型浮动圣核，中心燃着一盏永不熄灭的巨大太阳提灯，仿佛天穹钟表的失控碎片。',
    },
    [
      move(
        '三重天球聚束',
        '校对黄铜天环轰出强光全前场 10 伤害、1 致盲。',
        [hit(10), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '星轨校准压制',
        '引力重压中位 15 伤害并附加 2 迟缓，自身获 10 护盾。',
        [hit(15), buff('slow', 2)],
        { slot: 1, selfShield: 10 },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '大日浑天暴走',
          '三环齐转引爆星昼冲击全前场 14 伤害、2 虚弱、2 易伤。',
          [hit(14), buff('weak', 2), buff('vulnerable', 2)],
          { slots: [0, 1, 2] },
        ),
        move(
          '永恒灯核修复',
          '炽金提灯芯剧烈脉动，回复 18 生命并冲击中位 18 伤害。',
          [hit(18), heal(18)],
          { slot: 1 },
        ),
      ],
    },
  ),
  unit(
    'reliclightSovereignAutomaton',
    '遗光统御冠偶',
    {
      title: '首领 / 遗光机械·统御冠偶',
      color: '#ebe3cf',
      attackStyle: 'void-collapse',
      attackType: 'sword',
      weaknesses: ['lightning', 'wind', 'dark', 'ice'],
      toughness: 6,
      hp: 156,
      speed: 4,
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      buffs: { iron: 1 },
      tactic: { target: 'exposed' },
      description:
        '披挂及地白黑金丝风衣的遗光最高统御偶：左臂悬着古老黄金提灯，右手持硕大日冕星刃，肩头鎏金星象纹章在日晒下与主角如出一辙。',
    },
    [
      move(
        '统御日冕剑弧',
        '宽袍鼓动挥出星刃击中全前场 10 伤害、1 易伤。',
        [hit(10), buff('vulnerable', 1)],
        { slots: [0, 1, 2] },
      ),
      move('黄金提灯号令', '举高提灯激荡光潮打击中位 16 伤害，自身获 11 护盾。', [hit(16)], {
        slot: 1,
        selfShield: 11,
      }),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '破晓白光重演',
          '灯核与星剑共鸣斩裂全前场 15 伤害、3 流血，自身获 10 护盾。',
          [hit(15), buff('bleed', 3)],
          { slots: [0, 1, 2], selfShield: 10 },
        ),
        move('日冕终章落剑', '正面突进猛斩中位 22 伤害、2 虚弱。', [hit(22), buff('weak', 2)], {
          slot: 1,
        }),
      ],
    },
  ),
  unit(
    'reliclightClock',
    '遗光时钟',
    {
      title: '霸主 / 遗光时计塔·巨型吊钟',
      color: '#e6c36e',
      attackStyle: 'void-collapse',
      attackType: 'light',
      weaknesses: ['lightning', 'dark', 'axe', 'brawl'],
      toughness: 6,
      hp: 240,
      speed: 3,
      boss: true,
      overlord: true,
      standOnCard: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      buffs: { iron: 1 },
      tactic: { target: 'exposed' },
      description:
        '悬垂于遗光时计塔顶层巨钟圣殿中的超巨型白瓷鎏金吊钟霸主：钟体嵌满罗马时序表盘与八芒日冕金环，内部悬锤与外圈星摆交错回荡，每逢鸣钟便震彻整座高塔。',
    },
    [
      move('巨钟摆击', '钟身横摆，前场左位、中位各受 11 点伤害。', [hit(11)], {
        slots: [0, 1],
        clip: 'Normal_Attack',
      }),
      move(
        '星盘鸣响',
        '钟锤敲出环形声浪，前场三位各受 9 点伤害和 1 层虚弱。遗光时钟获得 10 点护盾。',
        [hit(9), buff('weak', 1)],
        {
          slots: [0, 1, 2],
          selfShield: 10,
          clip: 'Special_Attack',
        },
      ),
      move(
        '时序校准',
        '表盘归位，前场中位受到 8 点伤害。遗光时钟回复 12 点生命并获得 14 点护盾。',
        [hit(8), heal(12)],
        {
          slot: 1,
          slots: [1],
          selfShield: 14,
          clip: 'Special_Action',
        },
      ),
    ],
    {
      boss: true,
      overlord: true,
      standOnCard: true,
      actions: 2,
      enragedActions: 3,
      finalPhaseActions: 3,
      splitActions: true,
      overlordPhases: [0.66, 0.33],
      phaseShields: [0, 16, 22],
      overlordScaleHeight: 5.8,
      overlordFootprintX: 6.4,
      overlordFootprintZ: 5.4,
      overlordLiftY: 0.32,
      overlordAnchored: true,
      overlordImpactFractions: {
        Normal_Attack: 0.46,
        Special_Attack: 0.43,
        Special_Action: 0.58,
        Talon_Rend: 0.53,
      },
      archiveAnimationLabels: {
        Normal_Attack: '巨钟摆击 / 日冕星摆连坠',
        Special_Attack: '星盘鸣响',
        Special_Action: '时序校准 / 逆转钟律',
        Talon_Rend: '十二时辰大钟鸣',
        Charge_Up: '钟锤蓄势',
        Break_Stagger: '失衡停摆',
      },
      enragedIntents: [
        move(
          '十二时辰大钟鸣',
          '钟体高扬后敲出重鸣，前场三位各受 14 点伤害和 2 层易伤。',
          [hit(14), buff('vulnerable', 2)],
          {
            slots: [0, 1, 2],
            clip: 'Talon_Rend',
          },
        ),
        move(
          '日冕星摆连坠',
          '星摆收向中路，钟锤下坠。前场中位受到 19 点伤害和 2 层流血。',
          [hit(19), buff('bleed', 2)],
          {
            slot: 1,
            slots: [1],
            clip: 'Normal_Attack',
          },
        ),
        move(
          '逆转钟律',
          '指针逆转，声浪向两翼分开。前场左位、右位各受 12 点伤害，遗光时钟获得 18 点护盾。',
          [hit(12)],
          { slots: [0, 2], selfShield: 18, clip: 'Special_Action' },
        ),
      ],
    },
  ),
];
