const hit = (value) => ({ type: 'damage', value });
const debuff = (key, value, target = 'opponents') => ({
  type: 'buff',
  buff: key,
  value,
  target,
});
const selfBuff = (key, value) => debuff(key, value, 'self');
const heal = (value) => ({ type: 'heal', value, target: 'self' });
const move = (name, text, effects, extra = {}) => ({ name, text, effects, ...extra });
const slug = (id) => id.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());

const KIT_MOVES = Object.freeze({
  specter: [
    ['暗影侵袭', '幽影掠过前排，扰乱目标的感知。', (power) => [hit(power), debuff('blind', 1)], { slots: [0, 1] }],
    ['阴雾缠身', '阴雾压低前排行动，令目标迟缓。', (power) => [hit(power - 1), debuff('slow', 1)], { slots: [1, 2] }],
  ],
  beast: [
    ['扑袭', '伏低身形突进，撕咬一名对手。', (power) => [hit(power), debuff('bleed', 1)], { slot: 1 }],
    ['扫击', '横身甩尾扫过相邻位置。', (power) => [hit(power - 1)], { slots: [0, 1, 2] }],
  ],
  construct: [
    ['校准打击', '锁定前方阵列后发动精准攻击。', (power) => [hit(power)], { slot: 1 }],
    ['护壁回响', '展开构装护壁，并震击前排。', (power) => [hit(power - 1), selfBuff('iron', 1)], { slots: [0, 1, 2] }],
  ],
  caster: [
    ['聚能术式', '汇聚能量冲击整排对手。', (power) => [hit(power), debuff('weak', 1)], { slots: [0, 1, 2] }],
    ['偏折术', '散出干扰波，令前排短暂迟缓。', (power) => [hit(power - 1), debuff('slow', 1)], { slots: [0, 2] }],
  ],
  drake: [
    ['鳞爪撕扯', '以带鳞利爪扑击目标并留下伤口。', (power) => [hit(power), debuff('bleed', 1)], { slot: 1 }],
    ['龙息回卷', '喷出龙息扫过前排，压低对手攻势。', (power) => [hit(power - 1), debuff('weak', 1)], { slots: [0, 1, 2] }],
  ],
  brute: [
    ['沉重挥击', '挥动沉重躯体击打前排。', (power) => [hit(power)], { slots: [0, 1, 2] }],
    ['蓄势壁垒', '稳住重心加固自身，并震击邻位。', (power) => [hit(power - 1), selfBuff('iron', 1)], { slots: [0, 2] }],
  ],
  graveBoss: [
    ['墓土拘束', '墓土与亡魂从地面攀起，缠住整排对手。', (power) => [hit(power), debuff('slow', 1)], { slots: [0, 1, 2] }],
    ['尸铃震荡', '摇响旧镇丧钟，令全前排陷入混乱。', (power) => [hit(power - 1), debuff('weak', 1)], { slots: [0, 1, 2] }],
  ],
  sanctumBoss: [
    ['龙纹折射', '棱面交替转向，向整排折射红金光束。', (power) => [hit(power), debuff('blind', 1)], { slots: [0, 1, 2] }],
    ['圣骸展开', '展开构装棱面，同时加固核心并压制前排。', (power) => [hit(power - 1), selfBuff('iron', 1)], { slots: [0, 1, 2] }],
  ],
  professorBoss: [
    ['亚龙爪击', '以鳞化前肢挥扫整排对手。', (power) => [hit(power), debuff('bleed', 1)], { slots: [0, 1, 2] }],
    ['龙息喷涌', '失控龙息灼过前排并削弱其攻势。', (power) => [hit(power - 1), debuff('weak', 1)], { slots: [0, 1, 2] }],
  ],
});

function makeIntent(name, kit, index, power) {
  const [fallbackName, text, effects, targeting] = KIT_MOVES[kit][index];
  return move(name || fallbackName, text, effects(power), targeting);
}

function unit(record, faction, kit, extra = {}) {
  const [first, second] = record.moves;
  const definition = {
    id: record.id,
    name: record.name,
    faction,
    color: record.color,
    portrait: slug(record.id),
    model: `${slug(record.id)}.glb`,
    attackStyle: record.attackStyle,
    attackType: record.attackType,
    weaknesses: record.weaknesses,
    toughness: record.toughness || (record.elite ? 4 : 2),
    hp: record.hp,
    mp: 0,
    speed: record.speed,
    limit: 1,
    title: record.title,
    description: record.description,
    category: record.category,
    baseSpecies: record.baseSpecies,
    tactic: record.tactic || { target: record.elite ? 'exposed' : 'fixed' },
    intents: [makeIntent(first, kit, 0, record.power), makeIntent(second, kit, 1, record.power)],
    ...(record.elite ? { elite: true } : {}),
    ...extra,
  };
  return definition;
}

function elite(record, faction, kit) {
  return unit(
    {
      ...record,
      elite: true,
      title: `精英 / ${faction}·${record.name}`,
      power: record.power || 10,
    },
    faction,
    kit,
    { elite: true },
  );
}

function boss(record, faction, kit, overlord = false) {
  const taxonomy =
    kit === 'graveBoss'
      ? { category: 'spirit', baseSpecies: '魔灵' }
      : kit === 'sanctumBoss'
        ? { category: 'construct', baseSpecies: '机兵' }
        : { category: 'beast', baseSpecies: '巨蜥' };
  const animationLabels = record.archiveAnimationLabels || {};
  const enragedIntent = (name, index) => {
    const intent = makeIntent(name, kit, index, (record.power || 15) + 5);
    const clip = Object.entries(animationLabels).find(([, label]) => label === intent.name)?.[0];
    return clip ? { ...intent, clip } : intent;
  };
  const core = unit(
    {
      ...record,
      ...taxonomy,
      title: `${overlord ? '霸主' : '首领'} / ${faction}·${record.name}`,
      power: record.power || 15,
      toughness: record.toughness || 6,
      tactic: { target: 'exposed' },
    },
    faction,
    kit,
    {
      boss: true,
      ...(overlord ? { overlord: true } : {}),
      actions: 2,
      enragedActions: 3,
      splitActions: true,
      phaseMode: 'threshold',
      phaseThreshold: 0.5,
      enragedIntents: [
        enragedIntent(record.enragedMoves?.[0], 0),
        enragedIntent(record.enragedMoves?.[1], 1),
      ],
      ...(record.buffs ? { buffs: record.buffs } : {}),
      ...(record.archiveAnimationLabels
        ? { archiveAnimationLabels: record.archiveAnimationLabels }
        : {}),
    },
  );
  return core;
}

export const GRAVE_ENEMIES = [
  unit({ id: 'graveLanternWisp', name: '墓灯魔灵', color: '#b4a0cc', hp: 24, speed: 4, power: 5, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'fire'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 游荡墓灯', description: '青紫微光裹着残破灯罩，在墓道间无声引路。', moves: ['引魂灯闪', '墓径迷光'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'graveBellShade', name: '丧钟魔灵', color: '#66517d', hp: 29, speed: 3, power: 6, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'spear'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 钟楼残影', description: '被旧钟声牵引的影子沿墙游走，钟音响起时便扑向活人。', moves: ['钟影切割', '余音侵袭'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'graveCoffinCrawler', name: '棺匣魔灵', color: '#807584', hp: 34, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'axe'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 棺匣尸骸', description: '碎裂棺板拖着不肯安息的尸骸，在墓园低处爬行。', moves: ['棺板撞击', '枯手缠绕'] }, '暮雾亡灵', 'brute'),
  unit({ id: 'graveGallowsCrow', name: '墓园怪鸟', color: '#302638', hp: 22, speed: 4, power: 5, attackStyle: 'storm-dive', attackType: 'wind', weaknesses: ['fire', 'ice'], category: 'beast', baseSpecies: '怪鸟', title: '暮雾墓镇 / 墓园飞禽', description: '黑羽沾着紫雾，在镇屋与旧绞架之间盘旋觅食。', moves: ['掠影啄击', '雾中扑翼'] }, '暮雾亡灵', 'beast'),
  unit({ id: 'graveHearthPoltergeist', name: '空屋魔灵', color: '#9c7fba', hp: 25, speed: 3, power: 5, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'fire'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 居屋游魂', description: '盘踞在熄火壁炉旁的游魂，会将旧家具拖入雾中袭击来客。', moves: ['碎物投掷', '炉灰迷雾'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'graveBurialHound', name: '守墓猎犬', color: '#493c50', hp: 30, speed: 4, power: 6, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['fire', 'wind'], category: 'beast', baseSpecies: '猎犬', title: '暮雾墓镇 / 墓园兽群', description: '瘦长的黑犬循着新鲜泥土气味守在墓穴入口。', moves: ['坟边扑咬', '紫雾追踪'] }, '暮雾亡灵', 'beast'),
  unit({ id: 'graveMourningBride', name: '送葬魔灵', color: '#c7b9d2', hp: 27, speed: 3, power: 5, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'sword'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 送葬残魂', description: '褪色婚衣浸透墓雾，哀歌会将听者引向错乱的墓道。', moves: ['哀歌牵引', '袖影扫掠'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'graveDrownedCaretaker', name: '溺井魔灵', color: '#68727c', hp: 32, speed: 2, power: 6, attackStyle: 'tide-crash', attackType: 'water', weaknesses: ['lightning', 'fire'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 井底残魂', description: '浑身挂着井苔与水草，仍固执地把守废弃水井。', moves: ['井水涌击', '湿索缠缚'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'graveTombScribe', name: '墓铭魔灵', color: '#9b8da9', hp: 28, speed: 3, power: 5, attackStyle: 'cinder-spark', attackType: 'dark', weaknesses: ['lightning', 'light'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 墓铭残影', description: '手持缺页碑册在墓碑间游荡，抄录从未出现过的姓名。', moves: ['碑文刻痕', '墨影封路'] }, '暮雾亡灵', 'caster'),
  unit({ id: 'graveGraveyardMoth', name: '碑文飞蛾', color: '#77648d', hp: 23, speed: 4, power: 5, attackStyle: 'storm-dive', attackType: 'wind', weaknesses: ['fire', 'light'], category: 'insect', baseSpecies: '飞蛾', title: '暮雾墓镇 / 墓碑飞虫', description: '翅面带有碑文般的灰斑，受惊时扬起使人昏沉的鳞粉。', moves: ['墓粉振翅', '碑间俯冲'] }, '暮雾亡灵', 'specter'),
  unit({ id: 'gravePaleMourner', name: '苍白魔灵', color: '#bab0c4', hp: 36, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'dark', weaknesses: ['fire', 'sword'], category: 'spirit', baseSpecies: '魔灵', title: '幽葬灵群 / 无名送葬者', description: '苍白面孔藏在长罩袍下，沿旧镇道路拖行空棺。', moves: ['空棺拖行', '送葬杖击'] }, '暮雾亡灵', 'brute'),
  elite({ id: 'graveGhoulPatriarch', name: '墓穴食尸长', color: '#6b556e', hp: 54, speed: 3, power: 10, attackStyle: 'claw-pounce', attackType: 'dark', weaknesses: ['fire', 'light'], category: 'spirit', baseSpecies: '魔灵', title: '', description: '胸腔嵌着墓钉的食尸鬼头目，驱赶尸群堵住旧街出口。', moves: ['墓钉爪击', '尸群号令'] }, '暮雾亡灵', 'brute'),
  elite({ id: 'graveWraithMarshal', name: '无名墓园幽魂统领', color: '#8871a0', hp: 58, speed: 4, power: 10, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'lightning'], category: 'spirit', baseSpecies: '魔灵', title: '', description: '披着残缺礼甲的幽魂统领，以无声手势调动墓碑间的亡灵。', moves: ['幽甲突袭', '墓阵驱使'] }, '暮雾亡灵', 'specter'),
  elite({ id: 'graveCryptBehemoth', name: '墓穴石棺巨尸', color: '#766b78', hp: 64, speed: 2, power: 11, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['axe', 'fire'], category: 'spirit', baseSpecies: '魔灵', title: '', description: '半身嵌在巨棺中的尸骸，以石棺拖行碾过墓道。', moves: ['巨棺碾压', '墓砖震落'] }, '暮雾亡灵', 'brute'),
  elite({ id: 'graveShroudCaller', name: '引幡招魂师', color: '#a28bb5', hp: 51, speed: 3, power: 9, attackStyle: 'cinder-spark', attackType: 'dark', weaknesses: ['light', 'spear'], category: 'spirit', baseSpecies: '魔灵', title: '', description: '手持染雾招魂幡，令散落的幽影重新聚成一列。', moves: ['招魂幡刃', '雾幡回旋'] }, '暮雾亡灵', 'caster'),
];

export const GRAVE_BOSSES = [
  boss({ id: 'graveUndertakerAbomination', name: '异化抬棺者', color: '#806c83', hp: 126, speed: 3, power: 14, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'axe'], description: '多具尸身被棺钉与黑纱缝成一体，仍沿着旧仪式抬送空棺。', moves: ['合尸冲撞', '棺钉横扫'], enragedMoves: ['尸潮压境', '腐雾裂棺'] }, '暮雾亡灵', 'graveBoss'),
  boss({ id: 'graveWhiteCoffin', name: '白棺尸王', color: '#d0c8d5', hp: 142, speed: 3, power: 15, attackStyle: 'stone-slam', attackType: 'dark', weaknesses: ['fire', 'light'], description: '苍白棺盖在雾中自行立起，棺内尸王能隔着墓土驱使周遭尸骸。', moves: ['白棺震开', '群尸爬出'], enragedMoves: ['棺阵合围', '墓土翻涌'] }, '暮雾亡灵', 'graveBoss'),
  boss({ id: 'graveBellMatron', name: '守钟寡妇', color: '#705c7e', hp: 150, speed: 4, power: 15, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'sword'], description: '守着废钟楼的哀恸幽魂，长袖缠绕铜钟与无数褪色的送葬幡。', moves: ['哀钟回荡', '幡影裂袭'], enragedMoves: ['无声葬礼', '钟楼共鸣'] }, '暮雾亡灵', 'graveBoss'),
  boss({ id: 'graveCorruptedKeeper', name: '腐化守墓人', color: '#594365', hp: 184, speed: 3, power: 17, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['light', 'fire', 'axe'], description: '守墓人被腐化怨气吞没，仍戴着旧徽章，以墓铲、尸骸与亡魂守住钟楼。', moves: ['守墓铲斩', '亡魂役使'], enragedMoves: ['乱坟翻涌', '百鬼送葬'], buffs: { iron: 1 }, archiveAnimationLabels: { Talon_Rend: '百鬼送葬' } }, '暮雾亡灵', 'graveBoss', true),
];

export const DRAGONHUSK_ENEMIES = [
  unit({ id: 'shedChapelServo', name: '迎礼机兵', color: '#e6d9c7', hp: 26, speed: 3, power: 5, attackStyle: 'cinder-spark', attackType: 'light', weaknesses: ['dark', 'lightning'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 迎礼伺仪机', description: '白石外壳嵌入朱红符轨，沿圣堂门廊重复迎礼动作。', moves: ['礼仪杖击', '朱印脉冲'] }, '龙蜕圣堂构装', 'construct'),
  unit({ id: 'shedRuneMoth', name: '符纹飞蛾', color: '#d6b77b', hp: 22, speed: 4, power: 5, attackStyle: 'storm-dive', attackType: 'wind', weaknesses: ['fire', 'dark'], category: 'insect', baseSpecies: '飞蛾', title: '龙蜕构装 / 浮游符蛾', description: '金红薄翼刻满微型符纹，掠过时洒落灼热的金属粉末。', moves: ['符粉散落', '弧光俯冲'] }, '龙蜕圣堂构装', 'caster'),
  unit({ id: 'shedReliquaryCrab', name: '圣匣机兵', color: '#a86d52', hp: 34, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['axe', 'lightning'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 圣匣搬运机', description: '背负封存匣巡游侧殿，双钳会将闯入者推离仪轨。', moves: ['圣匣钳击', '托盘震荡'] }, '龙蜕圣堂构装', 'brute'),
  unit({ id: 'shedVotiveHound', name: '祈烛机兵', color: '#e4d1b3', hp: 29, speed: 4, power: 6, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['water', 'lightning'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 祈烛巡猎机', description: '四肢包裹圣白甲片，背部烛芯持续燃着红金色火焰。', moves: ['祈烛扑袭', '火芯横扫'] }, '龙蜕圣堂构装', 'construct'),
  unit({ id: 'shedCandleDrone', name: '烛芯机兵', color: '#f0dfc3', hp: 24, speed: 3, power: 5, attackStyle: 'cinder-spark', attackType: 'fire', weaknesses: ['water', 'wind'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 漂浮烛芯机', description: '悬浮烛台绕着经文轨道巡行，灯焰随接近者的影子偏转。', moves: ['烛火偏射', '灯芯爆鸣'] }, '龙蜕圣堂构装', 'caster'),
  unit({ id: 'shedScriptureTurret', name: '经文机兵', color: '#b98862', hp: 31, speed: 2, power: 7, attackStyle: 'cinder-spark', attackType: 'light', weaknesses: ['brawl', 'dark'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 朱文炮台', description: '炮身由折叠经页与棱镜拼接，按仪式次序投射红白光束。', moves: ['朱文定向束', '经页散射'] }, '龙蜕圣堂构装', 'caster'),
  unit({ id: 'shedAegisPawn', name: '龙纹机兵', color: '#e4d5c1', hp: 43, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['axe', 'lightning'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 圣堂盾卫', description: '胸前龙纹灯核透出朱红光，厚重白金盾面护住后方同伴。', moves: ['盾缘冲撞', '龙纹壁垒'] }, '龙蜕圣堂构装', 'construct'),
  unit({ id: 'shedCantor', name: '圣咏机兵', color: '#d1ac76', hp: 27, speed: 3, power: 6, attackStyle: 'void-collapse', attackType: 'light', weaknesses: ['dark', 'spear'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 圣咏偶', description: '胸腔机簧与小型音管共鸣，机械圣歌会同步邻近守卫的步调。', moves: ['圣咏音刃', '共鸣回响'] }, '龙蜕圣堂构装', 'caster'),
  unit({ id: 'shedGearDeacon', name: '齿轮机兵', color: '#bd8c59', hp: 38, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'spear', weaknesses: ['lightning', 'fire'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 侧殿执事机', description: '裙甲下露出环咬齿轮，依照旧礼仪把折叠长柄挥向来客。', moves: ['长柄礼杖', '齿轮回扫'] }, '龙蜕圣堂构装', 'construct'),
  unit({ id: 'shedHaloSentry', name: '圣环机兵', color: '#ead5a3', hp: 32, speed: 3, power: 6, attackStyle: 'cinder-spark', attackType: 'light', weaknesses: ['dark', 'wind'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 浮环警戒机', description: '几枚朱金环刃围绕白石核心旋转，始终将入口保持在视线中。', moves: ['环刃投射', '圣环压迫'] }, '龙蜕圣堂构装', 'caster'),
  unit({ id: 'shedBellMechanist', name: '圣钟机兵', color: '#93775b', hp: 35, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'lightning'], category: 'construct', baseSpecies: '机兵', title: '龙蜕构装 / 圣钟维修机', description: '肩背挂满铜制扳手与配重，听见异响便敲击钟架排查故障。', moves: ['铜锤检修', '钟架震波'] }, '龙蜕圣堂构装', 'brute'),
  elite({ id: 'shedAshenSexton', name: '灰烬机兵', color: '#9b7058', hp: 52, speed: 3, power: 10, attackStyle: 'cinder-spark', attackType: 'fire', weaknesses: ['water', 'wind'], category: 'construct', baseSpecies: '机兵', title: '', description: '灰烬色执礼机拖着熄灭的香炉，仍按旧仪式封锁朱门。', moves: ['香炉甩击', '灰烬圣印'] }, '龙蜕圣堂构装', 'caster'),
  elite({ id: 'shedCrimsonAuditor', name: '朱印机兵', color: '#a64f45', hp: 56, speed: 3, power: 10, attackStyle: 'cinder-spark', attackType: 'light', weaknesses: ['dark', 'brawl'], category: 'construct', baseSpecies: '机兵', title: '', description: '以浮动朱印逐格标记目标，按经文指令修正圣堂守卫的阵列。', moves: ['朱印裁束', '逐格审阅'] }, '龙蜕圣堂构装', 'caster'),
  elite({ id: 'shedReliquaryBishop', name: '圣匣机兵', color: '#e0c28c', hp: 61, speed: 2, power: 11, attackStyle: 'void-collapse', attackType: 'light', weaknesses: ['dark', 'axe'], category: 'construct', baseSpecies: '机兵', title: '', description: '头戴层叠金冠、胸藏龙蜕样本匣，能以圣堂回路护住同伴。', moves: ['圣匣裁定', '冠环护佑'] }, '龙蜕圣堂构装', 'construct'),
  elite({ id: 'shedDragonLector', name: '龙纹机兵', color: '#9e5548', hp: 54, speed: 3, power: 10, attackStyle: 'cinder-spark', attackType: 'fire', weaknesses: ['water', 'dark'], category: 'construct', baseSpecies: '机兵', title: '', description: '鳞形铜片覆盖讲经机的肩背，发声时龙纹导轨随音节亮起。', moves: ['龙纹诵读', '赤曜回响'] }, '龙蜕圣堂构装', 'caster'),
];

export const DRAGONHUSK_BOSSES = [
  boss({ id: 'shedSanctumLancer', name: '圣堂龙枪执礼者', color: '#bd775a', hp: 130, speed: 3, power: 14, attackStyle: 'spear-thrust', attackType: 'spear', weaknesses: ['dark', 'lightning'], description: '以圣白甲片与朱金长枪构成的礼仪机，胸腔灯核映出不完整的龙形。', moves: ['龙枪列仪', '朱环突刺'], enragedMoves: ['赤曜贯礼', '圣堂横断'] }, '龙蜕圣堂构装', 'sanctumBoss'),
  boss({ id: 'shedVotiveColossus', name: '祈烛巨像', color: '#c29162', hp: 148, speed: 3, power: 15, attackStyle: 'stone-slam', attackType: 'fire', weaknesses: ['water', 'brawl'], description: '由数层祭台与烛芯炉拼成的巨型机像，红色火光沿内部龙纹回路反复奔涌。', moves: ['祭台倾覆', '烛芯爆燃'], enragedMoves: ['炉心共鸣', '龙息烛潮'] }, '龙蜕圣堂构装', 'sanctumBoss'),
  boss({ id: 'shedChoirArchon', name: '圣咏执政机', color: '#d0a464', hp: 156, speed: 4, power: 16, attackStyle: 'void-collapse', attackType: 'light', weaknesses: ['dark', 'wind'], description: '掌管圣堂圣咏矩阵的高阶构装，面甲展开时能同时显露多重机械声腔。', moves: ['矩阵共鸣', '执政光环'], enragedMoves: ['全堂齐鸣', '红曜裁断'] }, '龙蜕圣堂构装', 'sanctumBoss'),
  boss({ id: 'shedPrismaticCube', name: '龙蜕·棱方圣骸', color: '#d79b5d', hp: 190, speed: 3, power: 18, attackStyle: 'void-collapse', attackType: 'light', weaknesses: ['dark', 'lightning', 'brawl'], description: '巨型多面立方体悬浮在祭坛上方，红白金棱面不断折叠重组，核心留有龙蜕研究的封印。', moves: ['棱面压境', '赤金折射'], enragedMoves: ['圣骸变相', '龙蜕共鸣'], buffs: { iron: 1 }, archiveAnimationLabels: { Special_Action: '圣骸变相', Talon_Rend: '龙蜕共鸣' } }, '龙蜕圣堂构装', 'sanctumBoss', true),
];

export const LABORATORY_ENEMIES = [
  unit({ id: 'huskShedling', name: '灰鳞巨蜥', color: '#8b655d', hp: 23, speed: 4, power: 5, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['fire', 'ice'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 幼体', description: '尚未长成的鳞化幼体蜷在破裂样本罐旁，受惊便以短爪扑击。', moves: ['幼爪扑击', '碎鳞扫尾'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskScaleDrudge', name: '勤务巨蜥', color: '#88705f', hp: 31, speed: 2, power: 6, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'spear'], category: 'humanoid', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 研究所勤务员', description: '旧制服被灰褐鳞片顶裂，仍抱着工具箱在走廊间往返。', moves: ['工具箱砸击', '鳞尾横扫'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskClawTechnician', name: '爪化巨蜥', color: '#9d6757', hp: 29, speed: 4, power: 6, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['fire', 'axe'], category: 'humanoid', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 实验技师', description: '指骨延长成钩爪，仍试图用破损护目镜观察来者。', moves: ['钩爪试切', '碎步突袭'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskVialSpitter', name: '喷液巨蜥', color: '#a87a56', hp: 25, speed: 3, power: 6, attackStyle: 'cinder-spark', attackType: 'dark', weaknesses: ['fire', 'wind'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 试验体', description: '颈侧鼓囊储着腐蚀液，伏地时会从裂开的鳞片间渗出泡沫。', moves: ['腐液喷射', '颈囊鼓鸣'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskWingRover', name: '翼膜巨蜥', color: '#735c59', hp: 27, speed: 4, power: 5, attackStyle: 'storm-dive', attackType: 'wind', weaknesses: ['lightning', 'fire'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 高廊巡游者', description: '前肢间长出破损翼膜，沿廊柱上方盘旋并俯冲袭击。', moves: ['翼膜俯冲', '爪风扫掠'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskFossilStalker', name: '骨甲巨蜥', color: '#bbb09c', hp: 33, speed: 3, power: 7, attackStyle: 'claw-pounce', attackType: 'dark', weaknesses: ['brawl', 'fire'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 骨甲潜伏者', description: '骨质背甲与石灰色墙面近乎融为一体，常从碎裂设备后窜出。', moves: ['骨爪突袭', '硬甲撞击'] }, '龙蜕鳞化体', 'drake'),
  unit({ id: 'huskToxinCenser', name: '毒雾机兵', color: '#7d6650', hp: 35, speed: 2, power: 7, attackStyle: 'cinder-spark', attackType: 'dark', weaknesses: ['wind', 'fire'], category: 'construct', baseSpecies: '机兵', title: '龙蜕鳞化体 / 药炉载体', description: '药炉与鳞化躯干嵌合，泄出的旧实验烟雾在体表凝成暗斑。', moves: ['药雾喷涌', '炉盖撞击'] }, '龙蜕鳞化体', 'caster'),
  unit({ id: 'huskRivetDevourer', name: '吞钉巨蜥', color: '#796c5b', hp: 37, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['axe', 'fire'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 设备啃食者', description: '吞食金属铆钉与导管碎片维持生长，背甲间嵌着扭曲铁片。', moves: ['铁颚啃咬', '铆钉喷散'] }, '龙蜕鳞化体', 'brute'),
  unit({ id: 'huskBloodArchivist', name: '血档巨蜥', color: '#8b514a', hp: 30, speed: 3, power: 6, attackStyle: 'cinder-spark', attackType: 'dark', weaknesses: ['light', 'spear'], category: 'humanoid', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 记录室研究员', description: '爪尖沾着褪色墨迹与凝固血痕，仍在残页上划写实验编号。', moves: ['档页飞切', '血墨封目'] }, '龙蜕鳞化体', 'caster'),
  unit({ id: 'huskNestWarden', name: '巢区巨蜥', color: '#86634c', hp: 40, speed: 2, power: 7, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'ice'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 饲育区守卫', description: '肩背隆起骨棘，伏在废弃孵育槽旁拦截接近的生物。', moves: ['骨棘冲撞', '守巢横扫'] }, '龙蜕鳞化体', 'brute'),
  unit({ id: 'huskPitRunner', name: '疾行巨蜥', color: '#745b4f', hp: 26, speed: 4, power: 6, attackStyle: 'claw-pounce', attackType: 'wind', weaknesses: ['ice', 'lightning'], category: 'beast', baseSpecies: '巨蜥', title: '龙蜕鳞化体 / 坑道疾行体', description: '尾部支撑着低伏身体，在狭窄试验坑道中急速折返。', moves: ['坑道突袭', '尾鞭回转'] }, '龙蜕鳞化体', 'drake'),
  elite({ id: 'huskSpecimenAlpha', name: '初号巨蜥', color: '#a67961', hp: 55, speed: 3, power: 10, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['fire', 'ice'], category: 'beast', baseSpecies: '巨蜥', title: '', description: '早期样本躯干缠着断裂束带，保留着冲向隔离门的本能。', moves: ['样本冲撞', '鳞爪撕裂'] }, '龙蜕鳞化体', 'drake'),
  elite({ id: 'huskScaleCaptain', name: '鳞化巨蜥', color: '#8e5d4c', hp: 60, speed: 3, power: 10, attackStyle: 'spear-thrust', attackType: 'spear', weaknesses: ['fire', 'lightning'], category: 'humanoid', baseSpecies: '巨蜥', title: '', description: '残甲与亚龙鳞片覆盖全身，仍按旧队列手势指挥失控样本。', moves: ['断矛突刺', '队列扫击'] }, '龙蜕鳞化体', 'drake'),
  elite({ id: 'huskWyrmHandler', name: '驭蜥巨蜥', color: '#92644e', hp: 53, speed: 4, power: 9, attackStyle: 'claw-pounce', attackType: 'dark', weaknesses: ['fire', 'wind'], category: 'humanoid', baseSpecies: '巨蜥', title: '', description: '颈部生出短角与鳞冠，仍试图驱赶饲育槽中的实验体。', moves: ['短角撞击', '驭蜥号令'] }, '龙蜕鳞化体', 'drake'),
  elite({ id: 'huskChimeraSenior', name: '嵌合巨蜥', color: '#78564f', hp: 63, speed: 2, power: 11, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'spear'], category: 'humanoid', baseSpecies: '巨蜥', title: '', description: '多种鳞甲组织与实验护具错位融合，动作仍带着研究员的熟练习惯。', moves: ['嵌合重击', '异肢横扫'] }, '龙蜕鳞化体', 'drake'),
];

const standardAnimationLabels = Object.freeze({
  Idle: '龙息脉动',
  Charge_Up: '聚拢力量',
  Normal_Attack: '近身主攻',
  Special_Attack: '范围爆发',
  Special_Action: '特殊机制',
  Talon_Rend: '高阶重击',
  Break_Stagger: '失衡破绽',
});

export const LABORATORY_BOSSES = [
  boss({ id: 'huskLimbSculptor', name: '肢变监理官', color: '#895848', hp: 132, speed: 3, power: 14, attackStyle: 'claw-pounce', attackType: 'sword', weaknesses: ['fire', 'lightning'], description: '曾负责观察肢体变化的研究员，如今多余的爪肢从实验服下扭曲伸出。', moves: ['监理爪击', '异肢缠扫'], enragedMoves: ['失控展肢', '试验台横卷'] }, '龙蜕鳞化体', 'professorBoss'),
  boss({ id: 'huskPaleHydra', name: '苍白多首蜕化体', color: '#c3b7a1', hp: 148, speed: 3, power: 15, attackStyle: 'void-collapse', attackType: 'dark', weaknesses: ['fire', 'wind'], description: '颈部生出数个苍白头颅，在破损导流中轴间争抢同一具躯干。', moves: ['多首啃咬', '颈影交错'], enragedMoves: ['群首齐噬', '蜕甲翻涌'] }, '龙蜕鳞化体', 'professorBoss'),
  boss({ id: 'huskThroneReclaimer', name: '回收座驾守卫', color: '#8d6252', hp: 156, speed: 3, power: 16, attackStyle: 'stone-slam', attackType: 'brawl', weaknesses: ['fire', 'axe'], description: '守在回收装置旁的重装鳞化研究员，身上缠着多节龙蜕导管。', moves: ['座驾冲阵', '导管横扫'], enragedMoves: ['回收链压下', '全身龙化'] }, '龙蜕鳞化体', 'professorBoss'),
  boss({ id: 'huskProfessor', name: '首席研究员·龙蜕', color: '#a55d48', hp: 192, speed: 3, power: 18, attackStyle: 'claw-pounce', attackType: 'dark', weaknesses: ['fire', 'ice', 'spear'], description: '首席研究员在反噬中化为高大的亚龙形体，残破白袍覆着鳞甲、短角、利爪与长尾，仍紧握烧蚀的研究记录。', moves: ['亚龙爪刃', '长尾扫击'], enragedMoves: ['龙息失控', '首席蜕变'], buffs: { iron: 1 }, archiveAnimationLabels: { ...standardAnimationLabels, Special_Action: '首席蜕变', Talon_Rend: '龙息失控' } }, '龙蜕鳞化体', 'professorBoss', true),
];
