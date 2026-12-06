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
    faction: config.faction || '晴风旷野',
    ...(config.category ? { category: config.category } : {}),
    ...(config.baseSpecies ? { baseSpecies: config.baseSpecies } : {}),
    color: config.color || '#7fa858',
    portrait: art,
    model: `${art}.glb`,
    attackStyle: config.attackStyle || 'claw-pounce',
    attackType: config.attackType || 'brawl',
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
 * 晴风旷野生态单位：10 荒野换皮小怪 + 6 荒野精英。
 */
export const WILDERNESS_ENEMIES = [
  // ---- 10 荒野换皮小怪 ----
  unit(
    'wildernessGrassHound',
    '草风猎犬',
    {
      category: 'beast',
      baseSpecies: '猎犬',
      title: '旷野野兽 / 青鬃草犬',
      color: '#7da356',
      attackStyle: 'claw-pounce',
      attackType: 'brawl',
      weaknesses: ['fire', 'sword', 'spear'],
      toughness: 2,
      hp: 34,
      speed: 5,
      description: '披着枯草棕与嫩绿短鬃的旷野猎犬，习惯贴着麦草缓坡成群伏击旅人。',
    },
    [
      move(
        '飞扑',
        '借风势猛扑前排左位，造成 7 点伤害并施加 2 层流血。',
        [hit(7), buff('bleed', 2)],
        { slot: 0 },
      ),
      move('急咬', '啃咬中位造成 6 点伤害并使自身获得 1 层敏捷。', [hit(6), selfBuff('haste', 1)], {
        slot: 1,
      }),
    ],
  ),
  unit(
    'wildernessGaleHawk',
    '晴风怪鸟',
    {
      category: 'beast',
      baseSpecies: '怪鸟',
      title: '旷野飞禽 / 晴空疾隼',
      color: '#9ec4d8',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['lightning', 'ice', 'spear'],
      toughness: 2,
      hp: 30,
      speed: 6,
      description: '羽翼白青相间、翼缘镶着日光金羽的旷野猛禽，常盘旋在车辙与界碑上空伺机俯冲。',
    },
    [
      move('俯冲', '高速俯冲啄击右位，造成 7 点伤害。', [hit(7)], { slot: 2 }),
      move('掠风', '贴草面疾掠左、中两格，各造成 5 点伤害。', [hit(5)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'wildernessMeadowViper',
    '麦浪巨蛇',
    {
      category: 'beast',
      baseSpecies: '巨蛇',
      title: '旷野巨蛇 / 麦色草蟒',
      color: '#b8a84e',
      attackStyle: 'viper-fang',
      attackType: 'spear',
      weaknesses: ['ice', 'sword', 'fire'],
      toughness: 2,
      hp: 36,
      speed: 4,
      description: '鳞片如熟麦与青草交织的旷野大蛇，隐藏在道旁草丛里以迅猛毒牙袭击过路者。',
    },
    [
      move(
        '毒咬',
        '猛然窜出咬击中位，造成 6 点伤害并施加 3 层中毒。',
        [hit(6), buff('poison', 3)],
        { slot: 1 },
      ),
      move('甩尾', '粗长蛇尾横扫前两格，各造成 5 点伤害。', [hit(5)], { slots: [0, 1] }),
    ],
  ),
  unit(
    'wildernessCloverSlime',
    '三叶史莱姆',
    {
      category: 'insect',
      baseSpecies: '史莱姆',
      title: '旷野软泥 / 野花草团',
      color: '#6fb85a',
      attackStyle: 'slime-bounce',
      attackType: 'brawl',
      weaknesses: ['fire', 'wind', 'sword'],
      toughness: 1,
      hp: 38,
      speed: 2,
      description: '半透明嫩绿凝胶体内浮着三叶草与小白花的温和软团，受惊后会弹性十足地砸向对手。',
    },
    [
      move('弹撞', '鼓胀弹起撞击正前格，造成 7 点伤害。', [hit(7)], { slot: 0 }),
      move('凝露', '吸收晨露为自身提供 6 点护盾并回复 4 点生命。', [heal(4, 'self')], {
        slot: 1,
        selfShield: 6,
      }),
    ],
  ),
  unit(
    'wildernessPebbleBeetle',
    '卵石甲虫',
    {
      category: 'insect',
      baseSpecies: '甲虫',
      title: '旷野甲虫 / 溪石硬甲',
      color: '#9e9c8c',
      attackStyle: 'crystal-ram',
      attackType: 'brawl',
      weaknesses: ['axe', 'brawl', 'lightning'],
      toughness: 2,
      hp: 42,
      speed: 2,
      description: '背甲酷似溪边浅灰卵石的厚壳甲虫，伏在车辙边几乎与路石融为一体。',
    },
    [
      move('顶撞', '埋首前冲顶撞中位，造成 7 点伤害并使自身获 5 点护盾。', [hit(7)], {
        slot: 1,
        selfShield: 5,
      }),
      move('震壳', '抖落石壳砾屑砸向左右两格，各造成 4 点伤害。', [hit(4)], { slots: [0, 2] }),
    ],
  ),
  unit(
    'wildernessBreezeWasp',
    '暖风巨蜂',
    {
      category: 'insect',
      baseSpecies: '巨蜂',
      title: '旷野飞虫 / 花甸金蜂',
      color: '#e0b341',
      attackStyle: 'viper-fang',
      attackType: 'wind',
      weaknesses: ['fire', 'ice', 'sword'],
      toughness: 1,
      hp: 28,
      speed: 6,
      description: '活跃在野花带与栎树林缘的大体型金褐蜂，翅振如暖风嗡鸣，尾刺带微麻花毒。',
    },
    [
      move(
        '毒针',
        '高速俯掠刺向右位，造成 6 点伤害并施加 2 层中毒。',
        [hit(6), buff('poison', 2)],
        { slot: 2 },
      ),
      move(
        '嗡风',
        '盘旋扇出花粉气流轻刮中、右两格各 4 点伤害并施加 1 层易伤。',
        [hit(4), buff('vulnerable', 1)],
        { slots: [1, 2] },
      ),
    ],
  ),
  unit(
    'wildernessSuncapShroom',
    '向阳魔菇',
    {
      category: 'insect',
      baseSpecies: '魔菇',
      title: '旷野魔菇 / 日轮草菇',
      color: '#e5a94c',
      attackStyle: 'mushroom-bonk',
      attackType: 'light',
      weaknesses: ['fire', 'axe', 'dark'],
      toughness: 2,
      hp: 36,
      speed: 3,
      description: '菌盖呈暖金色日轮花纹的草坡魔菇，沐浴日光后会朝周围喷洒致盲金粉孢子。',
    },
    [
      move('顶撞', '摇晃大菌盖砸向中位，造成 7 点伤害。', [hit(7)], { slot: 1 }),
      move(
        '撒孢',
        '向全体散播刺眼孢粉，各造成 4 点伤害并施加 1 层致盲。',
        [hit(4), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
    ],
  ),
  unit(
    'wildernessCairnGolem',
    '界碑魔像',
    {
      category: 'construct',
      baseSpecies: '魔像',
      title: '旷野构装 / 苔碑石偶',
      color: '#b7b09d',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['axe', 'brawl', 'lightning'],
      toughness: 2,
      hp: 46,
      speed: 2,
      description: '由倾倒古道界碑与溪石自然拼合而成的旷野石魔像，胸口刻着残缺太阳方位纹。',
    },
    [
      move('重击', '举起厚重石拳砸向正前格，造成 9 点伤害。', [hit(9)], { slot: 0 }),
      move(
        '石盾',
        '收拢身周碎碑为自身提供 8 点护盾。',
        [{ type: 'shield', value: 8, target: 'self' }],
        { slot: 1 },
      ),
    ],
  ),
  unit(
    'wildernessRoadScout',
    '荒路弓手',
    {
      category: 'humanoid',
      baseSpecies: '弓手',
      title: '草披斥候',
      color: '#6d8a55',
      attackStyle: 'pebble-shards',
      attackType: 'spear',
      weaknesses: ['sword', 'fire', 'wind'],
      toughness: 2,
      hp: 34,
      speed: 5,
      description: '披着苔绿斗篷游荡在东郊旧车辙上的野路游侠弓手，擅长从远坡点射破绽目标。',
    },
    [
      move(
        '狙箭',
        '拉满轻木长弓点射右位，造成 8 点伤害并施加 1 层易伤。',
        [hit(8), buff('vulnerable', 1)],
        { slot: 2 },
      ),
      move('连射', '连发羽箭压制左、右两格，各造成 5 点伤害。', [hit(5)], { slots: [0, 2] }),
    ],
  ),
  unit(
    'wildernessSteppeRam',
    '原野角羊',
    {
      category: 'beast',
      title: '旷野野兽 / 铜角牧羊',
      color: '#ded7c3',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['spear', 'fire', 'axe'],
      toughness: 2,
      hp: 40,
      speed: 4,
      description: '毛色暖白、头顶一对厚重螺旋铜色大角的旷野公羊，脾气火爆，常低头直冲撞翻路障。',
    },
    [
      move('角撞', '助跑冲撞正中站位，造成 9 点伤害。', [hit(9)], { slot: 1 }),
      move('示威', '前蹄刨地令自身获得 1 层力量与 5 点护盾。', [selfBuff('strength', 1)], {
        slot: 0,
        selfShield: 5,
      }),
    ],
  ),

  // ---- 6 荒野精英 ----
  unit(
    'wildernessPackAlpha',
    '旷野狼首',
    {
      category: 'beast',
      title: '荒野精英 / 青风狼群首领',
      color: '#5f7d49',
      attackStyle: 'claw-pounce',
      attackType: 'brawl',
      weaknesses: ['fire', 'sword', 'spear', 'light'],
      toughness: 3,
      hp: 94,
      speed: 5,
      description:
        '肩背披着浓密青灰长鬃的巨型旷野头狼，一双金眸紧盯破绽，啸声能令整个狼群狂躁突袭。',
    },
    [
      move(
        '撕风重扑',
        '跃过草坡扑咬左位，造成 14 点伤害并施加 3 层流血。',
        [hit(14), buff('bleed', 3)],
        { slot: 0 },
      ),
      move(
        '头狼号令',
        '仰首长嚎令己方全体获得 2 层力量，自身获得 8 点护盾。',
        [{ type: 'buff', buff: 'strength', value: 2, target: 'allAllies' }],
        { slot: 1, selfShield: 8 },
      ),
      move(
        '旋爪裂阵',
        '高速横掠前排左、中两格，各造成 10 点伤害并施加 2 层流血。',
        [hit(10), buff('bleed', 2)],
        { slots: [0, 1] },
      ),
    ],
    { elite: true },
  ),
  unit(
    'wildernessSuncrestRoc',
    '日冠荒隼',
    {
      category: 'beast',
      title: '荒野精英 / 鎏羽晴空大隼',
      color: '#d9b55c',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['lightning', 'ice', 'spear', 'dark'],
      toughness: 3,
      hp: 86,
      speed: 6,
      description: '头顶竖起炽金色羽冠的巨大荒野猛隼，振翼时能卷起夹带草屑的晴空烈风。',
    },
    [
      move(
        '烈阳俯掠',
        '从高空垂直俯冲撕裂中位，造成 15 点伤害并施加 1 层致盲。',
        [hit(15), buff('blind', 1)],
        { slot: 1 },
      ),
      move('晴空狂风', '双翼齐振卷出风刃扫过全排，各造成 9 点伤害。', [hit(9)], {
        slots: [0, 1, 2],
      }),
      move('乘风盘升', '借上升气流获得 2 层敏捷与 8 点护盾。', [selfBuff('haste', 2)], {
        slot: 2,
        selfShield: 8,
      }),
    ],
    { elite: true },
  ),
  unit(
    'wildernessBrambleBoar',
    '荆甲野猪',
    {
      category: 'beast',
      title: '荒野精英 / 棘壳冲锋巨彘',
      color: '#7a5a3a',
      attackStyle: 'crystal-ram',
      attackType: 'brawl',
      weaknesses: ['fire', 'spear', 'axe', 'ice'],
      toughness: 3,
      hp: 108,
      speed: 3,
      description: '常年拱翻林缘棘丛与泥石坡的庞大野猪，厚皮外裹满缠结荆条与干硬泥甲，冲势难挡。',
    },
    [
      move(
        '荆甲冲锋',
        '低垂獠牙猛撞正前格，造成 16 点伤害并施加 2 层流血。',
        [hit(16), buff('bleed', 2)],
        { slot: 0 },
      ),
      move('泥棘护躯', '翻滚裹厚荆甲，自身获得 14 点护盾并震伤左、中两格各 9 点伤害。', [hit(9)], {
        slots: [0, 1],
        selfShield: 14,
      }),
      move('狂蹄踏坡', '连踏地面掀起碎石扫向全排，各造成 8 点伤害。', [hit(8)], {
        slots: [0, 1, 2],
      }),
    ],
    { elite: true },
  ),
  unit(
    'wildernessMilepostColossus',
    '古道石卫',
    {
      category: 'construct',
      title: '荒野精英 / 遗光界碑守卫',
      color: '#cbc2ad',
      attackStyle: 'stone-slam',
      attackType: 'brawl',
      weaknesses: ['lightning', 'axe', 'brawl', 'dark'],
      toughness: 3,
      hp: 112,
      speed: 2,
      description:
        '由古代太阳石拱残块与青铜铭牌嵌合的重型石卫，至今仍忠实拦截未经许可越过旧碑的旅队。',
    },
    [
      move(
        '古碑压顶',
        '双手合抱巨石砸落中位，造成 17 点伤害并施加 1 层虚弱。',
        [hit(17), buff('weak', 1)],
        { slot: 1 },
      ),
      move(
        '铭文壁垒',
        '激发铭牌金纹为己方全体施加 10 点护盾，自身额外获 1 层铁壁。',
        [{ type: 'shield', value: 10, target: 'allAllies' }, selfBuff('iron', 1)],
        { slot: 1 },
      ),
      move('车辙震波', '重踏石路震荡全排，各造成 10 点伤害。', [hit(10)], { slots: [0, 1, 2] }),
    ],
    { elite: true },
  ),
  unit(
    'wildernessThornShaman',
    '野花术士',
    {
      category: 'humanoid',
      title: '荒野精英 / 草冠荆棘祭司',
      color: '#639457',
      attackStyle: 'spore-volley',
      attackType: 'wind',
      weaknesses: ['fire', 'sword', 'dark', 'axe'],
      toughness: 3,
      hp: 88,
      speed: 4,
      description:
        '戴着野花与枯藤编织草冠的荒野隐修术士，挥舞系着风铃的栎木法杖驱使草木与花粉护佑原野。',
    },
    [
      move(
        '荆棘缠缚',
        '唤出野棘抽击前排中、右两格，各造成 11 点伤害并施加 3 层中毒。',
        [hit(11), buff('poison', 3)],
        { slots: [1, 2] },
      ),
      move(
        '晴野甘露',
        '摇响木杖风铃，为己方全体回复 10 点生命并赋予 2 层再生。',
        [heal(10, 'allAllies'), { type: 'buff', buff: 'regen', value: 2, target: 'allAllies' }],
        { slot: 1 },
      ),
      move(
        '花粉迷阵',
        '散播漫天金白花粉，造成全排 8 点伤害并施加 1 层致盲。',
        [hit(8), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
    ],
    { elite: true, tactic: { target: 'exposed', mode: 'medic' } },
  ),
  unit(
    'wildernessGaleStag',
    '逐风灵鹿',
    {
      category: 'beast',
      title: '荒野精英 / 翠角疾风牡鹿',
      color: '#88c498',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['fire', 'ice', 'spear', 'axe'],
      toughness: 3,
      hp: 92,
      speed: 6,
      description: '修长优雅的旷野牡鹿，分叉玉角缠着青碧微风丝带，奔跃间几乎不惊动脚下草尖。',
    },
    [
      move(
        '翡翠角刺',
        '化作一阵翠影直刺左位，造成 15 点伤害并施加 1 层易伤。',
        [hit(15), buff('vulnerable', 1)],
        { slot: 0 },
      ),
      move(
        '风鹿踏野',
        '腾跃掠过全排，各造成 10 点伤害并令自身获得 1 层敏捷。',
        [hit(10), selfBuff('haste', 1)],
        { slots: [0, 1, 2] },
      ),
      move(
        '林风祝福',
        '轻点鹿角为己方全体提供 8 点护盾与 1 层敏捷。',
        [
          { type: 'shield', value: 8, target: 'allAllies' },
          { type: 'buff', buff: 'haste', value: 1, target: 'allAllies' },
        ],
        { slot: 1 },
      ),
    ],
    { elite: true },
  ),
];

/**
 * 晴风旷野 5 尊场地 Boss（以及后续接入的旷野霸主遗光巡逻者）。
 */
export const WILDERNESS_BOSSES = [
  unit(
    'wildernessWindwolfMatriarch',
    '晴风苍狼母',
    {
      category: 'beast',
      title: '荒野首领 / 苍风狼群之主',
      color: '#5b8265',
      attackStyle: 'claw-pounce',
      attackType: 'wind',
      weaknesses: ['fire', 'sword', 'spear', 'light'],
      toughness: 3,
      hp: 154,
      speed: 5,
      description: '统御东郊旷野群狼的苍毛巨狼母，颈周长毛随晴风翻涌如青色浪涛，猎杀时如狂风合围。',
    },
    [
      move(
        '苍风裂喉',
        '凌厉扑击前排左位，造成 14 点伤害并施加 3 层流血。',
        [hit(14), buff('bleed', 3)],
        { slot: 0 },
      ),
      move(
        '狼群合围',
        '卷起草风同时扑咬左、右两格，各造成 10 点伤害并施加 2 层流血。',
        [hit(10), buff('bleed', 2)],
        { slots: [0, 2] },
      ),
      move('风啸蓄力', '仰天长啸令自身获得 2 层力量与 10 点护盾。', [selfBuff('strength', 2)], {
        slot: 1,
        selfShield: 10,
      }),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '狂风群噬',
          '化作苍色风影席卷全排，各造成 11 点伤害并施加 3 层流血。',
          [hit(11), buff('bleed', 3)],
          { slots: [0, 1, 2] },
        ),
        move(
          '血月断爪',
          '爆发双爪撕裂中位，造成 18 点伤害并施加 2 层易伤。',
          [hit(18), buff('vulnerable', 2)],
          { slot: 1 },
        ),
        move(
          '猎主威压',
          '鼓动风鬃令自身获得 2 层敏捷并回复 10 点生命。',
          [selfBuff('haste', 2), heal(10, 'self')],
          { slot: 1 },
        ),
      ],
    },
  ),
  unit(
    'wildernessSkybannerGriffin',
    '晴空金羽狮鹫',
    {
      category: 'beast',
      title: '荒野首领 / 北脊晴空霸禽',
      color: '#e0b85c',
      attackStyle: 'storm-dive',
      attackType: 'wind',
      weaknesses: ['lightning', 'ice', 'spear', 'dark'],
      toughness: 3,
      hp: 162,
      speed: 5,
      description:
        '栖息在晴风旷野北侧残拱与高丘上的金羽狮鹫，狮躯雄健、鹰翼如金幡展开，俯瞰整片车辙。',
    },
    [
      move('金幡俯冲', '收翼高速俯冲砸向中位，造成 16 点伤害。', [hit(16)], { slot: 1 }),
      move(
        '晴空羽刃',
        '扇动巨翼卷出金色风刃扫过全排，各造成 9 点伤害并施加 1 层致盲。',
        [hit(9), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
      move('雄狮护翼', '收拢金羽为自身架起 14 点护盾，同时前爪拍击左位 11 点伤害。', [hit(11)], {
        slot: 0,
        selfShield: 14,
      }),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '天穹飓翼',
          '腾空回旋掀起猛烈气浪覆盖全排，各造成 12 点伤害并施加 1 层易伤。',
          [hit(12), buff('vulnerable', 1)],
          { slots: [0, 1, 2] },
        ),
        move(
          '金爪裂甲',
          '双爪贯击右位造成 19 点伤害并施加 3 层流血。',
          [hit(19), buff('bleed', 3)],
          { slot: 2 },
        ),
        move('骄阳振羽', '沐浴晴空日光获得 12 点护盾与 2 层力量。', [selfBuff('strength', 2)], {
          slot: 1,
          selfShield: 12,
        }),
      ],
    },
  ),
  unit(
    'wildernessCairnTitan',
    '界碑古岩巨像',
    {
      category: 'construct',
      title: '荒野首领 / 太阳残拱岩巨人',
      color: '#bfb59e',
      attackStyle: 'gate-crush',
      attackType: 'brawl',
      weaknesses: ['lightning', 'axe', 'brawl', 'fire'],
      toughness: 4,
      hp: 184,
      speed: 2,
      description:
        '由整段古代日轮界碑与巨型花岗岩块聚拢而成的巍峨石巨人，肩头生满青草与发光太阳符文。',
    },
    [
      move('巨碑重锤', '挥动刻满太阳纹的巨石右臂猛砸中位，造成 18 点伤害。', [hit(18)], {
        slot: 1,
      }),
      move(
        '旷野震裂',
        '双拳锤击大地引发震波，全排各受 10 点伤害并施加 1 层虚弱。',
        [hit(10), buff('weak', 1)],
        { slots: [0, 1, 2] },
      ),
      move('古岩叠甲', '吸聚碎石筑起 18 点护盾并赋予自身 1 层铁壁。', [selfBuff('iron', 1)], {
        slot: 1,
        selfShield: 18,
      }),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move('残拱崩塌', '倾泻炽热金纹岩雨轰击全排，各造成 13 点伤害。', [hit(13)], {
          slots: [0, 1, 2],
        }),
        move(
          '日轮碾压',
          '倾尽全力砸向正前格，造成 21 点伤害并施加 2 层易伤。',
          [hit(21), buff('vulnerable', 2)],
          { slot: 0 },
        ),
        move('地脉聚岩', '召起岩壁获得 16 点护盾并回复 10 点生命。', [heal(10, 'self')], {
          slot: 1,
          selfShield: 16,
        }),
      ],
    },
  ),
  unit(
    'wildernessMeadowSovereign',
    '百花茸角鹿王',
    {
      category: 'beast',
      title: '荒野首领 / 晴野繁花之主',
      color: '#7ac26b',
      attackStyle: 'spore-volley',
      attackType: 'light',
      weaknesses: ['fire', 'dark', 'axe', 'sword'],
      toughness: 3,
      hp: 168,
      speed: 4,
      buffs: { regen: 2 },
      description: '身姿高大如林冠的旷野神鹿，繁复鹿角绽满金白野花与发光翠叶，所踏之处青草疯长。',
    },
    [
      move(
        '繁花角击',
        '俯身挥动繁花巨角挑击左、中两格，各造成 12 点伤害并施加 2 层中毒。',
        [hit(12), buff('poison', 2)],
        { slots: [0, 1] },
      ),
      move(
        '原野复苏',
        '鹿角绽放暖光，为自身回复 12 点生命并施加 2 层再生与 10 点护盾。',
        [heal(12, 'self'), selfBuff('regen', 2)],
        { slot: 1, selfShield: 10 },
      ),
      move(
        '百花风潮',
        '卷起金白花瓣风暴覆盖全排，各造成 9 点伤害并施加 1 层致盲。',
        [hit(9), buff('blind', 1)],
        { slots: [0, 1, 2] },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '盛夏荆潮',
          '催生漫野棘藤席卷全排，各造成 11 点伤害并施加 3 层中毒。',
          [hit(11), buff('poison', 3)],
          { slots: [0, 1, 2] },
        ),
        move(
          '晴光贯穿',
          '自鹿角聚束晴空光柱直射中位，造成 18 点伤害并施加 1 层虚弱。',
          [hit(18), buff('weak', 1)],
          { slot: 1 },
        ),
        move('生机涌动', '引动草原地气回复 14 点生命并获得 12 点护盾。', [heal(14, 'self')], {
          slot: 1,
          selfShield: 12,
        }),
      ],
    },
  ),
  unit(
    'wildernessSunroadCenturion',
    '残道遗铠百夫长',
    {
      category: 'humanoid',
      title: '荒野首领 / 旧驿道重装游骑',
      color: '#c98a42',
      attackStyle: 'stone-slam',
      attackType: 'spear',
      weaknesses: ['lightning', 'ice', 'axe', 'dark'],
      toughness: 3,
      hp: 172,
      speed: 4,
      description:
        '身披斑驳黄铜胸甲与绯红旧披风的旷野游骑首领，手持长柄战矛与刻着星钟徽记的方盾驻守旧驿道。',
    },
    [
      move(
        '驿道贯矛',
        '架盾前冲以长矛直刺正前格，造成 16 点伤害并施加 1 层易伤。',
        [hit(16), buff('vulnerable', 1)],
        { slot: 0 },
      ),
      move(
        '铜盾横扫',
        '挥动重盾与矛杆扫过左、中两格，各造成 11 点伤害并令自身获 12 点护盾。',
        [hit(11)],
        { slots: [0, 1], selfShield: 12 },
      ),
      move(
        '百夫号令',
        '举矛高喝令自身获得 2 层力量与 1 层铁壁。',
        [selfBuff('strength', 2), selfBuff('iron', 1)],
        { slot: 1 },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      enragedIntents: [
        move(
          '烈阳破阵枪',
          '旋转战矛掀起烈风扫过全排，各造成 12 点伤害并施加 2 层流血。',
          [hit(12), buff('bleed', 2)],
          { slots: [0, 1, 2] },
        ),
        move(
          '决死冲锋',
          '孤注一掷直贯中位，造成 20 点伤害并施加 2 层易伤。',
          [hit(20), buff('vulnerable', 2)],
          { slot: 1 },
        ),
        move('残甲死守', '竖起方盾获得 16 点护盾与 2 层力量。', [selfBuff('strength', 2)], {
          slot: 1,
          selfShield: 16,
        }),
      ],
    },
  ),
  unit(
    'reliclightPatroller',
    '遗光巡逻者',
    {
      faction: '遗光遗构',
      category: 'construct',
      baseSpecies: '机兵',
      title: '旷野霸主 / 遗光多足自律巡逻构装',
      color: '#e5bd5e',
      attackStyle: 'astral-cascade',
      attackType: 'light',
      weaknesses: ['lightning', 'axe', 'brawl', 'dark'],
      toughness: 3,
      hp: 375,
      speed: 4,
      description:
        '游荡在晴风旷野旧界碑与碎石古道间的失落纪元自律霸主。低伏的白瓷重装机身由六条黑曜机械长足支撑，独眼炮塔转动锁定目标，近身则以前足践踏与横扫。',
    },
    [
      move(
        '奔袭践踏',
        '六条白瓷鎏金机械长足交替狂奔，轰然碾过中位目标一路冲出前场，再自旷野上方重返原位，造成 18 点伤害并施加 1 层虚弱。',
        [hit(18), buff('weak', 1)],
        {
          slot: 1,
          slots: [1],
          damageType: 'brawl',
          clip: 'Patroller_Stampede',
          fixedSpeed: 2,
        },
      ),
      move(
        '锁定激光',
        '六足下沉稳固机身，炮塔独眼锁定任意前排位置后射出赤金激光，造成 22 点光属性伤害并施加 1 层易伤。',
        [hit(22), buff('vulnerable', 1)],
        {
          slot: 1,
          randomSlot: true,
          damageType: 'light',
          clip: 'Special_Attack',
          fixedSpeed: 5,
        },
      ),
      move(
        '六足横扫',
        '旋身甩动前侧多节机械长足横切左、右两格，各造成 15 点伤害并使自身获得 12 点护盾。',
        [hit(15)],
        {
          slots: [0, 2],
          selfShield: 12,
          damageType: 'brawl',
          clip: 'Talon_Rend',
        },
      ),
    ],
    {
      portrait: 'reliclight-patroller',
      model: 'reliclight-patroller.glb',
      boss: true,
      overlord: true,
      standOnCard: true,
      actions: 2,
      enragedActions: 3,
      finalPhaseActions: 3,
      splitActions: true,
      overlordPhases: [0.66, 0.33],
      phaseShields: [0, 22, 30],
      overlordScaleHeight: 3.55,
      overlordFootprintX: 6.7,
      overlordFootprintZ: 6.1,
      overlordImpactFractions: {
        Patroller_Stampede: 0.38,
        Talon_Rend: 0.45,
        Special_Attack: 0.54,
        Special_Action: 0.56,
      },
      archiveAnimationLabels: {
        Talon_Rend: '六足横扫',
        Patroller_Stampede: '跨屏奔袭践踏',
        Special_Attack: '锁定激光',
        Special_Action: '日冕扫射',
        Charge_Up: '炮塔聚能',
        Break_Stagger: '六足失衡',
      },
      enragedIntents: [
        move(
          '日冕扫射',
          '独眼高能过载并横向转动炮塔，赤金激光扫过全前场三格，各造成 18 点光属性伤害并施加 2 层流血与 1 层易伤。',
          [hit(18), buff('bleed', 2), buff('vulnerable', 1)],
          {
            slots: [0, 1, 2],
            damageType: 'light',
            clip: 'Special_Action',
            fixedSpeed: 2,
          },
        ),
        move(
          '狂踏奔袭',
          '六足高速奔突横碾前排左、中两格一路冲穿战线，再从正上方轰然返场，各造成 17 点伤害并令自身获得 14 点护盾。',
          [hit(17)],
          {
            slots: [0, 1],
            selfShield: 14,
            damageType: 'brawl',
            clip: 'Patroller_Stampede',
            fixedSpeed: 2,
          },
        ),
        move(
          '定点激光',
          '炮塔红光锁死任意前排目标后瞬间齐射，造成 25 点光属性伤害并施加 1 层致盲。',
          [hit(25), buff('blind', 1)],
          {
            slot: 2,
            randomSlot: true,
            damageType: 'light',
            clip: 'Special_Attack',
            fixedSpeed: 5,
          },
        ),
      ],
    },
  ),
];
