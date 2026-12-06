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
    faction: '穹苍天瀑',
    color: config.color || '#78d2e4',
    portrait: art,
    model: `${art}.glb`,
    attackStyle: config.attackStyle || 'tide-ribbon',
    attackType: config.attackType || 'ice',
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
 * 15 尊「穹苍天瀑」常驻生态单位：8 小怪 + 4 精英 + 3 首领，
 * 涵盖水生生物、飞行生物与水/风/星水元素生物。
 */
export const FIRMAMENT_ENEMIES = [
  // ---- 8 小怪（水生 3 + 飞行 3 + 元素 2）----
  unit(
    'firmamentRippleFin',
    '瀑纹跃鲤',
    {
      title: '穹苍水生 / 叠水青鳞鱼',
      color: '#5ec8de',
      attackStyle: 'ooze-splash',
      attackType: 'ice',
      weaknesses: ['lightning', 'spear', 'wind'],
      toughness: 2,
      hp: 30,
      speed: 5,
      description: '游弋于天瀑浅池的青白灵鱼，背鳍镶着细金水纹，遇敌时会贴着水面连续跃起甩尾拍击。',
    },
    [
      move('甩尾', '跃出浅池拍击前排正位，造成 6 点伤害。', [hit(6)], { slot: 1 }),
      move('拍浪', '激起白浪扫向左右两格，各造成 4 点伤害。', [hit(4)], { slots: [0, 2] }),
    ],
  ),
  unit(
    'firmamentCoralCrab',
    '白石礁螯蟹',
    {
      title: '穹苍水生 / 大理石壳蟹',
      color: '#cfdce3',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['lightning', 'axe', 'fire'],
      toughness: 2,
      hp: 38,
      speed: 2,
      description: '背负白金大理石阶纹硬壳的池岸巨蟹，双螯如水堰闸板厚重，习惯横行守在跌水渠口。',
    },
    [
      move('钳击', '沉重巨螯猛夹正前格，造成 7 点伤害。', [hit(7)], { slot: 0 }),
      move('缩壳', '收拢石壳护住周身，自身获 6 点护盾并顺势震伤中位 4 点。', [hit(4)], {
        slot: 1,
        selfShield: 6,
      }),
    ],
  ),
  unit(
    'firmamentGildedEel',
    '鎏金瀑鳗',
    {
      title: '穹苍水生 / 游电水鳗',
      color: '#46a8c8',
      attackStyle: 'viper-fang',
      attackType: 'lightning',
      weaknesses: ['ice', 'sword', 'wind'],
      toughness: 2,
      hp: 29,
      speed: 6,
      description: '细长如缎的蓝金水鳗，借瀑布水幕隐匿身形，扑咬时会沿湿润石砖迸出麻痹电纹。',
    },
    [
      move(
        '电噬',
        '窜出瀑帘疾咬前排中位，造成 5 点伤害并附加 1 层迟缓。',
        [hit(5), buff('slow', 1)],
        { slot: 1 },
      ),
      move('电弧', '甩出蓝金电弧刮伤前两格各 4 点伤害。', [hit(4)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'firmamentSkyGull',
    '晴瀑白鸥',
    {
      title: '穹苍飞行 / 乘风翼鸟',
      color: '#e8f4fa',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['bow', 'lightning', 'ice'],
      toughness: 2,
      hp: 26,
      speed: 7,
      description: '盘旋在浮空拱门上方的洁白海鸥魔禽，翼尖点缀青金羽纹，常借顺风俯冲啄击落单旅人。',
    },
    [
      move('俯啄', '高速俯冲啄击右位，造成 6 点伤害。', [hit(6)], { slot: 2 }),
      move('掠风', '贴水面疾掠前排左、中两格各造成 4 点伤害。', [hit(4)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'firmamentMistRay',
    '云纱浮鳐',
    {
      title: '穹苍飞行 / 浮空水鳐',
      color: '#72d5e8',
      attackStyle: 'tide-ribbon',
      attackType: 'wind',
      weaknesses: ['lightning', 'bow', 'fire'],
      toughness: 2,
      hp: 32,
      speed: 5,
      description:
        '能在瀑布水雾中御风滑翔的半透明碧蓝浮鳐，长尾拖曳着晶亮水带，擅长以薄雾扰乱视野。',
    },
    [
      move(
        '水鞭',
        '摆尾抽出一道高压水鞭，造成 5 点伤害并附加 1 层虚弱。',
        [hit(5), buff('weak', 1)],
        { slot: 0 },
      ),
      move('滑袭', '贴空滑过前排右两格，各造成 4 点伤害并获 3 点护盾。', [hit(4)], {
        slots: [1, 2],
        selfShield: 3,
      }),
    ],
  ),
  unit(
    'firmamentHaloSwallow',
    '星环青燕',
    {
      title: '穹苍飞行 / 环光疾燕',
      color: '#88e3f0',
      attackStyle: 'shadow-strike',
      attackType: 'light',
      weaknesses: ['bow', 'dark', 'axe'],
      toughness: 2,
      hp: 25,
      speed: 8,
      description: '尾羽拖着细金环影的灵巧青燕，飞行迅疾如矢，专挑护盾薄弱处连续穿梭掠击。',
    },
    [
      move('穿刺', '化作青金流星直穿正前格，造成 6 点伤害。', [hit(6)], { slot: 1 }),
      move(
        '破风',
        '折返掠击中、右两格各造成 4 点伤害并令自身获 1 层迅捷。',
        [hit(4), selfBuff('haste', 1)],
        { slots: [1, 2] },
      ),
    ],
  ),
  unit(
    'firmamentFoamSprite',
    '沫光水灵',
    {
      title: '穹苍元素 / 凝瀑水元素',
      color: '#9cecf7',
      attackStyle: 'tide-ribbon',
      attackType: 'ice',
      weaknesses: ['lightning', 'fire', 'dark'],
      toughness: 2,
      hp: 31,
      speed: 4,
      description:
        '由天瀑白沫与清泉凝成的轻盈水元素，核心浮着一点鎏金露珠，能化散水花疗愈同伴或泼洒激流。',
    },
    [
      move('水击', '聚拢水球撞向中位，造成 6 点伤害。', [hit(6)], { slot: 1 }),
      move('滋润', '洒出清泉水雾，自身回复 6 点生命并轻溅前排左位 4 点伤害。', [hit(4), heal(6)], {
        slot: 0,
      }),
    ],
  ),
  unit(
    'firmamentGaleWisp',
    '晴岚风灵',
    {
      title: '穹苍元素 / 云涡风元素',
      color: '#c8f5f0',
      attackStyle: 'seeker-pulse',
      attackType: 'wind',
      weaknesses: ['fire', 'ice', 'bow'],
      toughness: 2,
      hp: 28,
      speed: 6,
      description: '围绕瀑布水汽诞生的涡旋风元素，通体如淡青薄云缠绕金环，能卷起锋锐气流撕裂防线。',
    },
    [
      move(
        '风刃',
        '释放回旋风刃切割前排中、右两格，各造成 4 点伤害并附加 1 层易伤。',
        [hit(4), buff('vulnerable', 1)],
        { slots: [1, 2] },
      ),
      move('聚风', '以清风冲刷正前格造成 5 点伤害，自身获 4 点护盾。', [hit(5)], {
        slot: 0,
        selfShield: 4,
      }),
    ],
  ),

  // ---- 4 精英（水生 2 + 飞行 1 + 元素 1）----
  unit(
    'firmamentTideLancer',
    '碎浪戟鱼卫',
    {
      title: '穹苍精英 / 水生甲鱼枪兵',
      color: '#3c9ec4',
      attackStyle: 'corridor-cleave',
      attackType: 'spear',
      weaknesses: ['lightning', 'axe', 'wind'],
      toughness: 3,
      hp: 68,
      speed: 5,
      description:
        '披覆白石护肩与金饰背鳍的直立深水剑鱼战士，手持凝水三叉长戟，突刺间能掀起整排跌水浪壁。',
    },
    [
      move(
        '激流贯刺',
        '踏浪挺戟突刺正中格，造成 11 点伤害并附加 1 层流血。',
        [hit(11), buff('bleed', 1)],
        { slot: 1 },
      ),
      move('横潮扫戟', '挥动水戟横劈前排三位各造成 7 点伤害，自身获 6 点护盾。', [hit(7)], {
        slots: [0, 1, 2],
        selfShield: 6,
      }),
      move(
        '瀑鳞蓄锋',
        '鳞甲映出耀眼水光，刺向左位造成 8 点伤害并自身获 1 层强攻。',
        [hit(8), selfBuff('strength', 1)],
        { slot: 0 },
      ),
    ],
    { elite: true, limit: 2 },
  ),
  unit(
    'firmamentAbyssNautilus',
    '穹螺星贝兽',
    {
      title: '穹苍精英 / 浮空螺旋水生兽',
      color: '#6bb8d9',
      attackStyle: 'astral-cascade',
      attackType: 'ice',
      weaknesses: ['lightning', 'brawl', 'fire'],
      toughness: 3,
      hp: 74,
      speed: 3,
      description:
        '身背鎏金螺旋白瓷巨壳的古老鹦鹉螺水兽，触须悬垂着清辉水珠，能喷涌高压星泉并凝出厚重水盾。',
    },
    [
      move('高压水柱', '自螺口喷射高压水柱击中前两格各造成 9 点伤害。', [hit(9)], {
        slots: [0, 1],
      }),
      move(
        '螺壳壁',
        '缩入星纹螺旋巨壳，回复 8 点生命并获得 12 点护盾，同时震伤中位 6 点。',
        [hit(6), heal(8)],
        { slot: 1, selfShield: 12 },
      ),
      move(
        '沉涡吸拽',
        '掀起旋涡拖曳全员，前排三位各受 6 点伤害并附加 1 层迟缓。',
        [hit(6), buff('slow', 1)],
        { slots: [0, 1, 2] },
      ),
    ],
    { elite: true, limit: 2 },
  ),
  unit(
    'firmamentTempestHeron',
    '苍穹翼鹭',
    {
      title: '穹苍精英 / 天瀑风翼巨禽',
      color: '#dceff7',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['bow', 'lightning', 'dark'],
      toughness: 3,
      hp: 64,
      speed: 7,
      description:
        '羽翼张开如白金云帆的修长巨鹭，长喙锋利如星银细剑，掠过瀑布时能卷动双翼狂风席卷战台。',
    },
    [
      move('长喙贯刺', '自高空笔直俯刺右位，造成 12 点伤害。', [hit(12)], { slot: 2 }),
      move(
        '烈风卷',
        '鼓动巨翼吹出狂风，前排三位各受 7 点伤害并附加 1 层虚弱。',
        [hit(7), buff('weak', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '乘云回旋',
        '振翅升空掠击左、右两格各造成 8 点伤害，自身获 1 层迅捷。',
        [hit(8), selfBuff('haste', 1)],
        { slots: [0, 2] },
      ),
    ],
    { elite: true, limit: 2 },
  ),
  unit(
    'firmamentCascadeGolem',
    '叠水星核灵',
    {
      title: '穹苍精英 / 水石复合元素',
      color: '#5cc4dd',
      attackStyle: 'stone-slam',
      attackType: 'ice',
      weaknesses: ['lightning', 'axe', 'fire'],
      toughness: 3,
      hp: 78,
      speed: 3,
      description:
        '浮空大理石块由澎湃水流与星金环轨串联而成的元素巨灵，双臂如奔泻瀑柱，挥落时激起漫天浪涛。',
    },
    [
      move('奔瀑重锤', '凝聚水石巨拳砸向正中格，造成 12 点伤害。', [hit(12)], { slot: 1 }),
      move(
        '水堰潮',
        '旋转肩部金环掀起叠浪，前排三位各受 7 点伤害并附加 1 层易伤。',
        [hit(7), buff('vulnerable', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '净泉重塑',
        '引瀑水修复碎石躯体，回复 10 点生命并获 8 点护盾，震击左位 6 点。',
        [hit(6), heal(10)],
        { slot: 0, selfShield: 8 },
      ),
    ],
    { elite: true, limit: 2 },
  ),
];

export const FIRMAMENT_BOSSES = [
  // ---- 3 区域首领（水生首领 + 飞行首领 + 元素首领）----
  unit(
    'firmamentLeviathanSerpent',
    '瀑渊沧蛟',
    {
      title: '穹苍首领 / 天瀑水生巨蛟',
      color: '#2e8eb8',
      attackStyle: 'astral-cascade',
      attackType: 'ice',
      weaknesses: ['lightning', 'spear', 'fire'],
      toughness: 3,
      hp: 155,
      speed: 6,
      description:
        '盘踞于天瀑深潭的青金鳞蛟，首生白石龙角、脊列星辉水鳍，游动间令整片水域化作翻涌漩涡。',
    },
    [
      move(
        '龙尾扫',
        '巨尾横扫前排三位，各造成 9 点伤害并附加 1 层迟缓。',
        [hit(9), buff('slow', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '瀑渊贯颚',
        '破水昂首直噬前排中位，造成 15 点伤害并附加 2 层流血。',
        [hit(15), buff('bleed', 2)],
        { slot: 1 },
      ),
      move('蛟鳞盾', '卷起环身水幕获 14 点护盾，同时甩浪击伤左右两格各 9 点。', [hit(9)], {
        slots: [0, 2],
        selfShield: 14,
      }),
    ],
    {
      boss: true,
      limit: 2,
      enragedIntents: [
        move(
          '倾渊潮',
          '唤起双层巨瀑倾泻全场，前排三位各受 12 点伤害与 1 层易伤。',
          [hit(12), buff('vulnerable', 1)],
          { slots: [0, 1, 2] },
        ),
        move(
          '碎浪咬',
          '高速冲袭前排左、中两格各造成 13 点伤害并附加 2 层流血。',
          [hit(13), buff('bleed', 2)],
          { slots: [0, 1] },
        ),
      ],
    },
  ),
  unit(
    'firmamentSkyRoc',
    '晴穹金羽鹏',
    {
      title: '穹苍首领 / 云门御风巨禽',
      color: '#eaf6fc',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['bow', 'lightning', 'ice'],
      toughness: 3,
      hp: 148,
      speed: 8,
      description:
        '栖息于高空浮岛天门的巨型白金翼鹏，翼下垂挂细金星环，振翅间可令瀑流倒卷、疾风如刃。',
    },
    [
      move('落雷爪', '高速俯冲撕袭正中格，造成 15 点伤害。', [hit(15)], { slot: 1 }),
      move(
        '卷瀑风',
        '双翼交叠掀起烈风，前排三位各受 8 点伤害并附加 1 层虚弱，自身获 1 层迅捷。',
        [hit(8), buff('weak', 1), selfBuff('haste', 1)],
        { slots: [0, 1, 2] },
      ),
      move('羽箭连雨', '抖落星金风羽射向左、右两格，各造成 11 点伤害。', [hit(11)], {
        slots: [0, 2],
      }),
    ],
    {
      boss: true,
      limit: 2,
      enragedIntents: [
        move(
          '飓风俯冲',
          '化作耀眼风柱横穿全场，前排三位各受 12 点伤害并附加 1 层易伤。',
          [hit(12), buff('vulnerable', 1)],
          { slots: [0, 1, 2] },
        ),
        move('裂云双爪', '连续两次疾掠前排中、右两格各造成 13 点伤害。', [hit(13)], {
          slots: [1, 2],
        }),
      ],
    },
  ),
  unit(
    'firmamentAetherUndine',
    '穹源潮汐圣灵',
    {
      title: '穹苍首领 / 天瀑高阶水元素',
      color: '#7ee6f5',
      attackStyle: 'astral-cascade',
      attackType: 'light',
      weaknesses: ['lightning', 'dark', 'fire'],
      toughness: 3,
      hp: 160,
      speed: 5,
      description:
        '由天瀑源泉与古星环共同孕育的圣洁水元素首领，身披流动晶水礼裙，背后悬浮三重合心金环，举手间调遣潮汐星光。',
    },
    [
      move(
        '星泉圣潮',
        '展开水光波纹冲刷前排三位，各造成 9 点伤害并附加 1 层虚弱。',
        [hit(9), buff('weak', 1)],
        { slots: [0, 1, 2] },
      ),
      move('穹光炮', '将三重金环聚焦于正中格轰出光流，造成 15 点伤害。', [hit(15)], {
        slot: 1,
      }),
      move(
        '天瀑甘霖',
        '引清瀑润泽自身回复 14 点生命并获 12 点护盾，同时水浪拍向左位 8 点。',
        [hit(8), heal(14)],
        { slot: 0, selfShield: 12 },
      ),
    ],
    {
      boss: true,
      limit: 2,
      enragedIntents: [
        move(
          '星环瀑陨',
          '三道金环齐鸣降下星泉瀑柱，前排三位各受 13 点伤害并附加 1 层易伤。',
          [hit(13), buff('vulnerable', 1)],
          { slots: [0, 1, 2] },
        ),
        move(
          '圣泉返潮',
          '回复 12 点生命并获 14 点护盾，同时卷浪冲击左、右两格各 11 点伤害。',
          [hit(11), heal(12)],
          { slots: [0, 2], selfShield: 14 },
        ),
      ],
    },
  ),
  unit(
    'firmamentSkyShark',
    '穹苍噬渊鲨',
    {
      title: '穹苍霸主 / 天瀑渊海掠食者',
      color: '#4fc7e8',
      attackStyle: 'tide-ribbon',
      attackType: 'ice',
      weaknesses: ['lightning', 'spear', 'axe', 'dark'],
      toughness: 3,
      hp: 275,
      speed: 4,
      description:
        '潜伏在穹苍天瀑深池中的超巨型渊海霸主：常态仅于浪环之中露出上半身与鎏金背鳍，一旦捕猎便破水腾跃扑向目标，噬咬后一头潜入水下并回游原位浮现。',
    },
    [
      move(
        '破浪跃噬',
        '跃出水面扑向前场中位，造成 10 点伤害并附加 1 层流血，随后潜入水下回到原位。',
        [hit(10), buff('bleed', 1)],
        {
          slot: 1,
          slots: [1],
          clip: 'Normal_Attack',
          fixedSpeed: 4,
        },
      ),
      move(
        '天瀑裂潮',
        '腾空横扫前排左、右两格，各造成 7 点伤害并附加 1 层虚弱，同时获得 8 点护盾。',
        [hit(7), buff('weak', 1)],
        {
          slots: [0, 2],
          selfShield: 8,
          clip: 'Special_Attack',
          fixedSpeed: 2,
        },
      ),
      move(
        '瀑压水吐',
        '半身仰首在巨颚中凝蓄高压水柱，自左向右横扫喷吐全前场，各造成 7 点伤害并附加 1 层易伤，同时回复 8 点生命并获得 10 点护盾。',
        [hit(7), buff('vulnerable', 1), heal(8)],
        {
          slots: [0, 1, 2],
          selfShield: 10,
          clip: 'Special_Action',
          fixedSpeed: 2,
        },
      ),
    ],
    {
      portrait: 'firmament-shark',
      model: 'firmament-shark.glb',
      boss: true,
      overlord: true,
      standOnCard: true,
      actions: 2,
      enragedActions: 3,
      finalPhaseActions: 3,
      splitActions: true,
      overlordPhases: [0.66, 0.33],
      phaseShields: [0, 14, 18],
      overlordScaleHeight: 4.5,
      overlordFootprintX: 5.4,
      overlordFootprintZ: 4.8,
      overlordLiftY: 0.04,
      overlordAnchored: true,
      overlordImpactFractions: {
        Normal_Attack: 0.45,
        Special_Attack: 0.45,
        Special_Action: 0.45,
        Talon_Rend: 0.45,
      },
      archiveAnimationLabels: {
        Normal_Attack: '破浪跃噬 / 噬渊断浪咬',
        Special_Attack: '天瀑裂潮',
        Special_Action: '瀑压水吐 / 狂澜高压水吐',
        Talon_Rend: '飞瀑俯冲',
        Charge_Up: '潜渊蓄势',
        Break_Stagger: '翻浪失衡',
      },
      enragedIntents: [
        move(
          '飞瀑俯冲',
          '整躯破水高跃并俯冲砸落前排三位，各造成 8 点伤害并附加 2 层易伤，随后潜游回位。',
          [hit(8), buff('vulnerable', 2)],
          {
            slots: [0, 1, 2],
            clip: 'Talon_Rend',
            fixedSpeed: 4,
          },
        ),
        move(
          '断浪咬',
          '张开巨颚腾跃撕咬前场中位，造成 12 点伤害并附加 2 层流血，随后扎入水底回位。',
          [hit(12), buff('bleed', 2)],
          {
            slot: 1,
            slots: [1],
            clip: 'Normal_Attack',
            fixedSpeed: 4,
          },
        ),
        move(
          '狂澜水炮',
          '大张巨颚自左向右扫射高压旋流吐息贯穿全前场，各造成 8 点伤害并附加 1 层虚弱，自身获得 12 点护盾。',
          [hit(8), buff('weak', 1)],
          {
            slots: [0, 1, 2],
            selfShield: 12,
            clip: 'Special_Action',
            fixedSpeed: 2,
          },
        ),
      ],
    },
  ),
];
