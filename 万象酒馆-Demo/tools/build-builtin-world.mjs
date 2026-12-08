import { readFile } from 'node:fs/promises';
import { atomicWrite } from '../server/disk-store.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newWorldEntry, normalizeWorldbook, characterWorldEntry } from '../src/ai/worldbook.js';
import { isMonsterWorldEntry, monsterNarrativeText } from '../src/ai/monster-narrative.js';
import { DEFAULT_PROTAGONIST_NAME, buildPresetProtagonist } from '../src/content/protagonist.js';
import { COMBAT_ENCYCLOPEDIA_APPEND, MILL_WORLDBOOK_ENTRIES } from '../src/content/mill-lore.js';
import { QUARRY_WORLDBOOK_ENTRIES } from '../src/content/quarry-lore.js';
import { BLACK_MARKET_WORLDBOOK_ENTRIES } from '../src/content/black-market-lore.js';
import { CITY_AND_FACTION_WORLDBOOK_ENTRIES } from '../src/content/city-and-faction-lore.js';
import { CLOCKTOWER_WORLDBOOK_ENTRIES } from '../src/content/clocktower-lore.js';
import { FIRMAMENT_WORLDBOOK_ENTRIES } from '../src/content/firmament-lore.js';
import { NEW_DUNGEON_WORLDBOOK_ENTRIES } from '../src/content/new-dungeon-lore.js';
import { WILDERNESS_WORLDBOOK_ENTRIES } from '../src/content/wilderness-lore.js';
import { MAIN_WORLD_LORE } from '../src/content/main-world-lore.js';
import { LADDER_ENEMIES, LADDER_BOSSES } from '../src/content/ladder-adversaries.js';
import {
  ALL_MONSTER_LORE,
  WILDERNESS_MONSTER_LORE,
  monsterWorldbook,
} from '../src/content/monsters.js';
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
const WILDERNESS_LORE_IDS = new Set(Object.keys(WILDERNESS_MONSTER_LORE));
const SPECIAL_STANDALONE_MONSTER_IDS = new Set([
  'moonCrown',
  'moonEye',
  'moonRoot',
  'ares',
  'aresCannonLeft',
  'aresCannonRight',
  'riftDarkDust',
]);

const MONSTER_GROUPS = [
  {
    id: 'elemental-spirit',
    name: '元素灵体与星界微灵',
    aliases: ['元素灵体', '魔灵', '元素精', '灵体'],
    ecology: '无血肉的元素与裂隙微灵，栖于水脉、矿窟与星坛，受扰动即聚属性光流或碎石反击。',
  },
  {
    id: 'slime',
    name: '史莱姆、软泥与魔菇',
    aliases: ['史莱姆', '软泥', '黏液怪', '魔菇', '蕈类', '孢子怪'],
    ecology: '阴湿石阶与腐木间的软体与游走蕈类，受惊则弹撞、泼腐液或抖落毒孢，畏火与强光。',
  },
  {
    id: 'plant',
    name: '活体植物与荆棘',
    aliases: ['活体植物', '魔植', '荆棘'],
    ecology: '扎根湿土的异变植物，感知震动后抽打棘藤、缠绕来者并散刺粉，畏火与利刃。',
  },
  {
    id: 'beetle',
    name: '甲虫与甲壳魔物',
    aliases: ['甲虫', '蟹类', '甲壳虫'],
    ecology: '覆有矿晶或坚硬甲壳的爬虫魔物，常掘洞栖息或沿岩壁水岸伏击，遇敌多以冲撞与钳击反抗。',
  },
  {
    id: 'wasp-fly',
    name: '巨蜂与夜蛾飞虫',
    aliases: ['巨蜂', '毒蜂', '飞蛾', '飞虫'],
    ecology: '成群巡飞护巢或趋光夜行的有翼虫兽，以毒刺俯冲、振翅撒粉或酸雾袭扰，畏惧火烟驱散。',
  },
  {
    id: 'spider-worm',
    name: '蛛蝎、蠕虫与潜地虫',
    aliases: ['蜘蛛', '毒蝎', '蠕虫', '虫群', '节肢魔物'],
    ecology: '潜伏于洞窟、矿道与枯林暗角的无翼节肢与蠕虫魔物，善用蛛丝牵制、螯钳撕咬或钻地突袭。',
  },
  {
    id: 'hound-beast',
    name: '猎犬与陆行魔兽',
    aliases: ['猎犬', '魔兽', '野兽'],
    ecology: '在遗迹与荒野游猎的敏锐兽群，领地意识强，惯于成群包抄、突袭撕咬或沉肩冲撞。',
  },
  {
    id: 'serpent-drake',
    name: '巨蛇与蚀鳞爬虫',
    aliases: ['巨蛇', '毒蛇', '爬虫', '巨蜥'],
    ecology: '盘踞断崖与草坡的冷血鳞甲掠食者，善借地形偷袭，结合缠绞、毒咬与酸雾吐息进攻。',
  },
  {
    id: 'bird-aquatic',
    name: '怪鸟、蝙蝠与水生魔兽',
    aliases: ['怪鸟', '蝙蝠', '水生魔兽', '飞禽'],
    ecology: '活跃于悬崖、水瀑与浅渠的翼兽与水生魔物，机动性极高，常俯冲、尖啸或以导电尾鞭袭扰。',
  },
  {
    id: 'golem',
    name: '魔像与石构守卫',
    aliases: ['魔像', '石卫', '石构守卫'],
    ecology: '由巨石界碑与符文核拼合的古老守卫，步伐沉重但防御厚实，常叠甲壁垒并以重拳砸地。',
  },
  {
    id: 'automaton',
    name: '常规机兵与炼金构装',
    aliases: ['机兵', '构装', '炼金构装', '发条机械'],
    ecology:
      '旧矿窟、锻坊与城邦工坊残留的自律机械，机械执行巡逻与警戒指令，以火星、弩矢或铁钳迎敌。',
  },
  {
    id: 'reliclight-automaton',
    name: '遗光机械·常规型',
    aliases: ['遗光机械', '遗光机偶'],
    ecology:
      '起源成谜的古老瓷金自律造物，自蚀世纪后现身猎杀蚀鳞，饰有日冕星徽与提灯核，与希尔隐约同源。',
  },
  {
    id: 'undead-specter',
    name: '亡灵与蚀鳞异体',
    aliases: ['亡灵', '幽魂', '蚀鳞异体', '蚀鳞'],
    ecology:
      '古墓执念或裂隙暗气催生的诡异实体，自带低语或腐毒；蚀鳞仅由暗气侵蚀生成，不靠抓咬传染。',
  },
  {
    id: 'mistgrave-spirit',
    name: '暮雾亡灵与墓园幽魂',
    aliases: ['暮雾亡灵', '墓园幽魂', '墓镇游魂'],
    ecology:
      '暮雾墓镇的墓志、丧钟与未竟葬仪滋生的幽灵和尸骸，依循残存守墓命令巡游街巷与坟坡。',
  },
  {
    id: 'dragonhusk-construct',
    name: '龙蜕圣堂构装',
    aliases: ['龙蜕构装', '圣堂机械', '龙蜕圣堂机兵'],
    ecology:
      '赤曜圣堂以魔法回路和机械结构制造的龙蜕研究产物，仍执行迎礼、审阅、守卫与圣咏等旧指令。',
  },
  {
    id: 'dragonhusk-lizard',
    name: '龙蜕鳞化体',
    aliases: ['鳞化研究员', '亚龙研究员', '龙蜕试验体'],
    ecology:
      '龙蜕研究所事故中受反噬的研究员与实验体，逐渐长出亚龙鳞、角、爪或尾，仍被残存职责驱使。',
  },
  {
    id: 'goblin-bandit',
    name: '哥布林与盗贼匪众',
    aliases: ['哥布林', '盗贼', '黑市匪徒', '匪众'],
    ecology:
      '盘踞荒路、黑市与暗巷的狡黠劫匪与哥布林，惯于伏击投药或围攻，逆风时极易溃散或求饶议价。',
  },
  {
    id: 'humanoid-warrior',
    name: '近战武装、守卫与斗士',
    aliases: ['人形武装', '剑士', '城防守卫', '竞技场斗士'],
    ecology: '受训近战与守卫，讲究阵型；城邦与海选对手属非致命较量。',
  },
  {
    id: 'humanoid-caster',
    name: '术士、祭司与远程斥候',
    aliases: ['术士', '祭司', '弓手', '斥候', '施法者'],
    ecology: '依托阵地施法、降祝或齐射的远程施法者与斥候，身脆控强，宜近身压制。',
  },
];

const CURATED_VARIANT_NOTES = Object.freeze({
  mossSlime: '黏苔湿砂的半透明软泥',
  sprout: '缺边菌盖的矮小魔菇',
  pebble: '灰石绕核聚合，磕碰生光',
  hound: '背生硬棘毛的瘦长猎犬',
  warden: '肩胸覆旧甲的巡逻石卫',
  hexer: '烟熏兜帽的灰烬咒术士',
  crystalBeetle: '背结霜晶的青灰甲虫',
  cinderImp: '炉砖废铁拼成的矮炉偶',
  tideJelly: '青伞悬灯的浮空水母',
  greyProwler: '嗅血追踪伤者的灰毛犬',
  facetSkitter: '晶质薄片覆背的游虫',
  hollowSentry: '坚硬空壳裹微光核石像',
  veilMender: '遮面提药匣，照看友方',
  dustHexer: '衣缀尘符的游荡术士',
  greyStinger: '薄翼细针尾甲的毒刺蜂',
  trailArbalist: '携折叠弩潜伏的斥候',
  shellGatherer: '背负多层旧壳的拾荒者',
  riftMote: '碎片绕核浮游的游隙灵',
  oathlessDuelist: '无徽记蒙甲的连斩剑客',
  livingVine: '钩枝攀附，透蓝光活藤',
  moonMoth: '灰蓝宽翅映月光的夜蛾',
  bogLeech: '分节蠕动收缩的沼蛭',
  fogSpore: '白柄蓝伞垂孢囊的魔菇',
  bogDrifter: '绿泥壳裹银蓝核的泥兽',
  moonWorker: '褐金节腹采露的工蜂',
  hiveGuard: '褐金重蜡甲护巢卫蜂',
  honeyLarva: '蠕动吞蜜膨胀的蜂幼虫',
  scaleShield: '执古城重盾的月瞳蜥卫',
  scaleWarrior: '执制式长兵的月瞳剑士',
  scaleArcher: '拖尾稳姿的月瞳弓手',
  twistedSapling: '枝臂拖行，树缝藏眼瞳',
  rootHauler: '粗根拧躯贯蓝管的根灵',
  barkAcolyte: '木面具垂铜铃的林术士',
  rootSentry: '枝根缠络的护径树卫',
  moonTendril: '攀援脉动蓝光的导藤',
  rustMiner: '沿轨切矿的旧式采矿机',
  drillWorm: '钻头口器循振潜行矿虫',
  railSpider: '检修车改制的六足巡机',
  frostBorer: '低温晶缝钻行的铁肢虫',
  crystalMiner: '霜晶供能运转的采矿机',
  clingLarva: '吸附通电导管的幼矿虫',
  oreMite: '嗜食金属粉屑的矿屑虫',
  shardSprite: '趋光聚涌的霜晶微灵',
  rogueArm: '沿旧轨抓夹闯入的吊臂',
  partsCarrier: '载杂乱零件的偏航机兵',
  lostWelder: '识别镜破损，本能焊修残件',
  cargoCrawler: '歪架履带仍循圈巡行残机',
  insaneWorker: '指令错乱暴走的失智工兵',
  scrapHound: '按旧名录逐客的废铁机犬',
  sentryDrone: '镜片嵌霜晶的红光侦察机',
  conduitWisp: '冷却管逸出的幽蓝能团',
  millMossBug: '背覆湿苔贴石爬行甲虫',
  millCanalFrog: '青斑鼓眼沾泥的水渠蛙',
  millShellBeetle: '黑厚锯齿硬壳沾粉甲虫',
  millNettle: '缠木篱狂长毒刺的荨麻',
  millVolePup: '门牙外露舔麦糠幼田鼠',
  millStrayCat: '耳缺蹲守窗棂的瘦野猫',
  millDustBat: '翼膜沾满面粉的谷仓蝠',
  millGiantVole: '半人高硬毛利牙巨田鼠',
  millMiniMoldSlime: '裹麦壳浮绿斑黏液团',
  millPaleSlug: '苍白半透的大号肥蛞蝓',
  arenaQualifierStick: '握旧木棍试手的新手斗士',
  arenaQualifierWoodShield: '架木圆盾稳守的初阶剑士',
  arenaQualifierSlinger: '甩皮兜掷砾石的投石手',
  arenaQualifierStaff: '挥白蜡长棍的学徒棍手',
  arenaQualifierKnives: '双持短刃抢攻的剑士',
  arenaQualifierPitchfork: '扛农用铁叉的壮汉斗士',
  arenaQualifierNet: '备粗绳网专伺网缚捕手',
  arenaQualifierSmith: '抡重锻锤较量的铁匠徒',
  arenaQualifierHound: '戴项圈听令扑咬的猎犬',
  arenaQualifierRam: '双角缠布冲顶的竞赛羊',
  arenaQualifierSpear: '执白蜡长矛的老练矛手',
  arenaQualifierAxes: '双持重手斧劈砍的斗士',
  arenaQualifierIronShield: '举铁沿厚盾压阵的重卫',
  arenaQualifierCrossbow: '持轻猎弩寻隙点射射手',
  arenaQualifierBoxer: '指节缠麻布连击的拳手',
  arenaQualifierPoleMaster: '窄袖短袍挥长棍的棍师',
  arenaQualifierFlail: '甩刺链锤压迫架势角斗士',
  arenaQualifierTrapper: '善使捕兽夹钩索的老手',
  arenaQualifierBoar: '披竞赛铁甲蛮冲的斗猪',
  arenaQualifierSwordsman: '全套护具的正统剑士',
  syndicateVelvetBlade: '佩鸦喙面使淬毒弯剑刺客',
  syndicateRepeatingArbalest: '紫衣配单眼镜的连弩手',
  syndicateMintChemist: '背蒸馏釜掷王水的毒师',
  syndicateVaultEnforcer: '披秘银重甲执锤的金库卫',
  syndicateBloodCroupier: '悬黄金筹码与刀牌的典仪官',
  syndicateGildedAutomaton: '白瓷鎏金鸦首，翡翠炉心机兵',
  reliclightSparkDrone: '象牙弧翼裹暖金核的灯机',
  reliclightLanternHound: '束黑革金扣衔灯的机犬',
  reliclightClockSpider: '背负鎏金星盘的八足瓷蛛',
  reliclightAegisPawn: '佩日轮圆盾的高挑棋偶',
  reliclightPrismTurret: '悬双逆转金环的折光哨塔',
  reliclightChimeMoth: '纱翼绣星芒垂铃的蛾偶',
  reliclightScribeAutomaton: '执悬浮星盘与金笔的书吏偶',
  reliclightHalberdSentry: '持八芒日冕长戟的重甲哨兵',
  reliclightCenserFloater: '三链垂金火芯的浮炉机偶',
  reliclightBladeDancer: '持双柄炽金刺剑的舞偶',
  reliclightRepairBeetle: '白釉金钉前握焊钳的甲虫',
  reliclightCoronaKnight: '头悬烈阳尖刺环的骑士偶',
  reliclightAstrolabeMage: '双浑天仪旋肩侧的术士偶',
  reliclightBastionWalker: '胸嵌硕大日轮炉的步战机',
  reliclightBellWarden: '臂悬炽亮大铜钟的守望偶',
  firmamentRippleFin: '碧蓝金边曳白沫的瀑鲤',
  firmamentCoralCrab: '白金石甲双金螯的岩蟹',
  firmamentGildedEel: '背鳍跃电弧星刺的瀑鳗',
  firmamentSkyGull: '羽尖描晴空金纹的白鸥',
  firmamentMistRay: '云纱宽翼尾缀星珠的浮鳐',
  firmamentHaloSwallow: '项悬微缩金环的疾飞青燕',
  firmamentFoamSprite: '浪花凝躯绕泡沫的水灵',
  firmamentGaleWisp: '岚风裹星晶曳气带的风灵',
  firmamentTideLancer: '金鳞披纱执三叉戟的鱼卫',
  firmamentAbyssNautilus: '负刻星环螺旋白壳的巨螺',
  firmamentTempestHeron: '白金长喙羽带雷光的翼鹭',
  firmamentCascadeGolem: '石块裹水柱嵌金核的魔像',
  basicWaterSpirit: '绕水环浮珠的清冽水灵',
  basicFireSpirit: '热芯裹金红焰冠的火灵',
  basicWindSpirit: '青碧气旋缠金羽的风灵',
  basicLightningSpirit: '菱晶核跃金弧的雷灵',
  basicLightSpirit: '浮空棱镜旋羽片的光灵',
  basicDarkSpirit: '暗紫雾纱缠曜核的暗灵',
  abundantWaterSpirit: '悬三重水环湛蓝珠高阶水灵',
  abundantFireSpirit: '双金红火轮炽烧的高阶火灵',
  abundantWindSpirit: '四翠光翼卷风潮的高阶风灵',
  abundantLightningSpirit: '六枚金蓝雷棱织网高阶雷灵',
  abundantLightSpirit: '顶悬圣环配双光翼高阶光灵',
  abundantDarkSpirit: '多重蚀月暗环绕核高阶暗灵',
  wildernessGrassHound: '披枯草绿鬃伏击的旷野犬',
  wildernessGaleHawk: '白青金翼盘旋俯冲的猛禽',
  wildernessMeadowViper: '麦草斑纹潜草突咬的巨蛇',
  wildernessCloverSlime: '嫩绿透明凝胶裹三叶草软团',
  wildernessPebbleBeetle: '灰石外壳伏路伪装的甲虫',
  wildernessBreezeWasp: '林缘振翅带微毒的金褐蜂',
  wildernessSuncapShroom: '伞盖绘日轮喷金粉的魔菇',
  wildernessCairnGolem: '倾倒太阳界碑拼合的石像',
  wildernessRoadScout: '苔绿斗篷隐身点射的弓手',
  wildernessSteppeRam: '顶螺旋重铜角暴躁直冲的公羊',
  wildernessPackAlpha: '披青灰长鬃号令狼群的头狼',
  wildernessSuncrestRoc: '竖炽金羽冠卷烈风的荒隼',
  wildernessBrambleBoar: '裹满缠结棘条泥甲的野猪',
  wildernessMilepostColossus: '太阳石拱嵌铜牌的重石卫',
  wildernessThornShaman: '戴野花冠摇风铃杖的术士',
  wildernessGaleStag: '玉角缠风带轻跃草尖的灵鹿',
  patrolHound: '硬刺毛寒齿伏廊角的暗影犬',
  corridorGuard: '斑驳石甲持盾锤的回廊卫',
  stoneBallista: '嵌固砖墙的自校准机关弩',
  viperShadow: '青绿磷光生双透明翼的飞蛇',
  raptorStorm: '钢青羽翼铭鸟印裂石的巨禽',
  shadowStalker: '融影吸盘爪独紫眼的跳行兽',
  stoneBeetle: '花岗岩硬壳双掘螯的坑道虫',
  brassSeeker: '黄铜悬浮机兵，底座激光孔',
  ruinsMudGolem: '渗水灰泥凝成滑黏液的魔像',
  tombBeetle: '石棺旁覆鎏金彩纹的圣甲虫',
  tombWarden: '戴蛇冠刻符文的守墓重魔像',
  cultistSpecter: '献祭余念凝成的墓室残幽魂',
  blackOoze: '眨动紫红复眼的深暗黑泥团',
  voidParasite: '细针多足配长吸管的虚空虫',
  drakeBadlandSlime: '汲龙气凝褐色龙晶的史莱姆',
  drakeBadlandScorpion: '异化巨螯尾芒泛金的龙化蝎',
  drakeRattlesnake: '尾环化作龙骨铃的荒地蝰蛇',
  drakeBadlandFalcon: '翅生金属龙翎俯冲的猛禽',
  ladderCarrionBat: '翼挂残骨栖暗窟的吸血飞蝠',
  ladderCliffLizard: '吸盘巨爪疾走绝壁的攀岩蜥',
  drakeCrystalBeetle: '啃晶髓满背黑白晶的厚甲虫',
  pureCreationElemental: '白龙清圣以太聚成的棱光灵',
  pureDestructionElemental: '黑龙终焉以太凝成紫裂解核',
  chaosBadlandFalcon: '羽间窜动黑白电弧的混沌鹰',
  relicHermitCrab: '背负半截起源石碑的巨螯蟹',
  bicolorScalePython: '左银白右漆黑的双色龙鳞蟒',
  overloadCreationElemental: '白光盈溢铭文狂转的过载灵',
  overloadDestructionElemental: '坍缩为黑紫日环的毁灭元素',
  ladderRockGiant: '天梯落石顺龙脉拼合的巨人',
  banditCutthroat: '蒙面短袍侧翼偷袭的劫道剑徒',
  banditPoacher: '拎倒钩猎弩埋伏放箭偷猎者',
  banditBruiser: '披铁肩甲抡铸铁锤的悍匪',
  banditAlchemist: '腰悬黑火药瓶乱抛的黑市师',
  banditExecutioner: '披狼皮拖斩首斧的疤面匪首',
  goblinScavenger: '顶破铁锅挥骨矛的哥布林兵',
  goblinSlinger: '躲同伙后甩皮绳砸石的投石兵',
  goblinShaman: '戴兽骨面摇杖调毒汤的祭司',
  goblinSapper: '扛冒火星火药桶冲锋的工兵',
  goblinWolfRider: '骑灰背座狼持矛疾袭精锐',
  erosionCrawler: '背生锯齿黑紫骨刺的蚀鳞兽',
  erosionSpitter: '颈侧毒囊翻涌酸液的喷吐怪',
  erosionHound: '无面瞎眼循以太追咬的黑鳞犬',
  erosionWing: '张紫黑骨翼盘旋袭扰的飞兽',
  erosionJuggernaut: '叠覆黑曜重鳞双臂锯刃狂兽',
});

const EXPLICIT_MINION_GROUP = Object.freeze({
  livingVine: 'plant',
  twistedSapling: 'plant',
  moonTendril: 'plant',
  rootHauler: 'plant',
  rootSentry: 'plant',
  millNettle: 'plant',
  millPaleSlug: 'slime',
  bogDrifter: 'slime',
  bogElemental: 'slime',
  millCanalFrog: 'bird-aquatic',
  tideJelly: 'bird-aquatic',
  millDustBat: 'bird-aquatic',
  ladderCarrionBat: 'bird-aquatic',
  erosionWing: 'bird-aquatic',
  firmamentFoamSprite: 'elemental-spirit',
  firmamentGaleWisp: 'elemental-spirit',
  firmamentCoralCrab: 'beetle',
  firmamentAbyssNautilus: 'beetle',
  firmamentCascadeGolem: 'golem',
  wildernessMilepostColossus: 'golem',
  stoneBallista: 'automaton',
  arenaClockworkLion: 'automaton',
  syndicateGildedAutomaton: 'automaton',
  cultistSpecter: 'undead-specter',
  erosionCrawler: 'undead-specter',
  erosionSpitter: 'undead-specter',
  ladderCliffLizard: 'serpent-drake',
  shadowStalker: 'hound-beast',
  arenaQualifierHound: 'hound-beast',
  arenaQualifierRam: 'hound-beast',
  arenaQualifierBoar: 'hound-beast',
  wildernessBrambleBoar: 'hound-beast',
});

function isStandaloneMonster(id, def) {
  return Boolean(
    def && (def.boss || def.overlord || def.standOnCard || SPECIAL_STANDALONE_MONSTER_IDS.has(id)),
  );
}

function classifyMinionGroup(def) {
  const { id, baseSpecies, category, name = '' } = def;
  if (EXPLICIT_MINION_GROUP[id]) return EXPLICIT_MINION_GROUP[id];
  if (/^grave/.test(id)) return 'mistgrave-spirit';
  if (/^shed/.test(id)) return 'dragonhusk-construct';
  if (/^husk/.test(id)) return 'dragonhusk-lizard';
  if (/^reliclight/.test(id)) return 'reliclight-automaton';
  if (/^(?:basic|abundant).*Spirit$/.test(id) || /Elemental$/.test(id) || baseSpecies === '魔灵') {
    return 'elemental-spirit';
  }
  if (/^goblin|^bandit|^syndicate/.test(id)) return 'goblin-bandit';
  if (/^arena/.test(id)) {
    return /弓|弩|术|法|祭|巫|祝|斥候|乐|号/.test(name) ? 'humanoid-caster' : 'humanoid-warrior';
  }
  if (/^firmament/.test(id)) return 'bird-aquatic';
  if (baseSpecies === '史莱姆') return 'slime';
  if (baseSpecies === '魔菇') return 'slime';
  if (baseSpecies === '甲虫') return 'beetle';
  if (baseSpecies === '巨蜂') return 'wasp-fly';
  if (baseSpecies === '猎犬') return 'hound-beast';
  if (baseSpecies === '巨蛇') return 'serpent-drake';
  if (baseSpecies === '怪鸟') return 'bird-aquatic';
  if (baseSpecies === '魔像') return 'golem';
  if (baseSpecies === '机兵') return 'automaton';
  if (baseSpecies === '剑士') return 'humanoid-warrior';
  if (['弓手', '术士', '祭司'].includes(baseSpecies)) return 'humanoid-caster';
  if (category === 'insect') {
    if (/甲虫|蟹|螺|壳/.test(name)) return 'beetle';
    return /蜂|蛾|蝇|蚊|蝶|飞/.test(name) ? 'wasp-fly' : 'spider-worm';
  }
  if (category === 'construct') return 'automaton';
  if (category === 'spirit') return 'elemental-spirit';
  if (category === 'humanoid') {
    return /弓|弩|术|法|祭|巫|祝|斥候|乐|号/.test(name) ? 'humanoid-caster' : 'humanoid-warrior';
  }
  if (/史莱姆|蛞蝓|泥|菇|蕈|孢/.test(name)) return 'slime';
  if (/藤|苗|荨麻|荆|树/.test(name)) return 'plant';
  if (/甲虫|蟹|螺/.test(name)) return 'beetle';
  if (/蜂|蛾|蝇|蚊|蝶/.test(name)) return 'wasp-fly';
  if (/虫|蛛|蝎|蛭|蛆/.test(name)) return 'spider-worm';
  if (/蛇|蜥|蛟|龙/.test(name)) return 'serpent-drake';
  if (/鸟|鹰|鸦|鸥|燕|鹭|蝠|蛙|鱼|鲤|鳗|鳐|水母/.test(name)) return 'bird-aquatic';
  if (/魔像|巨人|石卫|傀儡/.test(name)) return 'golem';
  if (/机|偶|炮|弩|构装/.test(name)) return 'automaton';
  if (/魂|幽|亡|蚀鳞/.test(name)) return 'undead-specter';
  if (/哥布林|贼|匪|黑市|打手|刺客|掷弹/.test(name)) return 'goblin-bandit';
  if (/弓|弩|术|法|祭|巫|祝|斥候/.test(name)) return 'humanoid-caster';
  if (/卫|兵|士|手|师|祭|徒|佣|斗/.test(name)) return 'humanoid-warrior';
  return 'hound-beast';
}

function compactVariantSummary(def) {
  const suffix = def.elite ? '（精英）' : '';
  const fallback = def.nonlethal
    ? '阵营常规守卫'
    : def.elite
      ? '区域高阶精锐变体'
      : '区域常见魔物变体';
  if (CURATED_VARIANT_NOTES[def.id]) {
    const curated = `${CURATED_VARIANT_NOTES[def.id]}${suffix}`;
    if (monsterNarrativeText(`- ${def.name}：${curated}`).includes(`- ${def.name}：`)) {
      return curated;
    }
  }
  const raw = monsterNarrativeText(ALL_MONSTER_LORE[def.id]?.appearance || def.description || '');
  const sentences = raw
    .split(/[。！？；\n]/u)
    .map((part) => part.trim())
    .filter(Boolean);
  let selected = '';
  for (const part of sentences) {
    if (part.length <= 24) {
      selected = part;
      break;
    }
    const clauses = part
      .split(/[，、]/u)
      .map((item) => item.trim())
      .filter(Boolean);
    let combined = '';
    for (const clause of clauses) {
      const next = combined ? `${combined}，${clause}` : clause;
      if (next.length > 24 && combined) break;
      combined = next;
    }
    if (combined && combined.length <= 28) {
      selected = combined;
      break;
    }
  }
  const candidate = selected ? `${selected}${suffix}` : `${fallback}`;
  if (monsterNarrativeText(`- ${def.name}：${candidate}`).includes(`- ${def.name}：`)) {
    return candidate;
  }
  return fallback;
}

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
1. 紧扣主线冲突与当地局势，严禁凑“鸡毛蒜皮琐事”：第 2 幕必须围绕本章 \`taskHooks\` 的核心矛盾、对手阴谋或当前场景的真实风险展开——既可以是「盘外暗算」「阵营通牒」「截获密信」，也可以是「机关破解」「险恶路线」「遗物处置」「环境危机」「队友分歧」。
   - **NPC 出场克制**：废弃建筑内部、遗迹深处、魔兽巢穴与荒野，**默认不塞外部路人/NPC**，直接围绕环境线索、怪物生态与主角团互动展开抉择。
   - **严禁编写与主线割裂的生活琐事**：禁止再写“捡到发光硬币/买点心/路边小贩扯皮/同伴无故拌嘴/捡块奇怪石头”这类对主线与世界观零推进的水戏。
   - **同地图多关强制避重**：参考 \`previousStories\` 与已推进关卡进度，同一张地图连打几关时必须错开事件切口（例如第 1 关写立威与资格争夺、第 2 关写暗巷眼线与幕后赌盘、第 3 关写阵营拉拢与盘外狙击），绝对不准连着写同一款套路。
2. 在玩家拍板之前刹住车：开场只把真实的局势分歧、诱惑或两难摆到台面，停在需要玩家做决定的前一拍；2～4 个选项必须代表**截然不同的立场、手段或代价取向**，不能是毫无差别的敷衍选项。
3. 五节点副本选择数据（\`story[1]\` + \`data.adventure.event\`）：填写 \`{ "title": "事件标题", "description": "当前局势与分歧说明", "choices": [{ "label": "短选项名", "detail": "具体做法与潜在得失", "attr": "str|dex|con|int|wis|cha", "dc": 9, "actor": "可选执行人提示" }] }\`（2～4 项；每项可附 \`attr\`/\`dc\` 标注属性与 5～18 难度）。第 2 节点奖励由程序随机发，正文和选项绝不许写 \`reward\` 字段，不许预告或承诺金币、以太、药水、契约或战利品。`;
    } else if (rule === 'adventure-nodes') {
      entry.content = `【自由任务幕写法模块（用于 \`quest\` 幕，如副本第 4 节点 \`story[3]\` + \`data.adventure.quest\`）】
这一幕是**最终 Boss 战前夕的「临门掀底牌 / 核心矛盾破局」**，要让玩家亲自调查、破解、交涉或抢夺先机，绝不在开场把事演完或剧透标准答案。
1. **必须直连主线、严禁重复杂活**：第 4 幕必须承接前 3 幕埋下的疑点、本关 Boss 设下的阻挠或当前势力的关键角力（例如当场拆穿篡改名册/私藏赃物、破除核心结界或机关封锁、溯源异变源头或压服敌方副手）。
   - **严禁泛泛跑腿凑数**：禁止在同地图多关反复写“修好坏锁/找回遗失钥匙/搬开碎石/收集通用草药”这类千篇一律的机械杂活；每一关第 4 幕的场景锚点与戏剧张力都要各具特色。
   - **无人场景默认 0 外部 NPC**：仅当场景合理或请求强制要求时才安排在场 NPC；废弃建筑、遗迹深处、魔兽巢穴与荒野默认 **0 外部 NPC**，靠环境线索、怪物生态与主角团互动推进，严禁硬塞路人。
2. 开场正文（约 150～350 字）：写出抵达核心阻挠点时眼前的紧迫局面、环境异象或阻挠（仅在场景合理时才写及在场 NPC），留足可介入空间。
3. \`quest.description\`（约 120～180 字）：显示在界面标题下、任务列表上方，用来交代当下处境、核心阻挠与矛盾缘由（确有在场人物时再顺带交代，无外部 NPC 时切勿硬凑）；不复制开场正文，不剧透解法或结局。
4. \`quest.overview\`（固定 4 项观察）：每项写 \`{ "location": "具体位置", "detail": "那里看得到/听得到什么具体事物" }\`。只列与破局相关的客观现象与痕迹，不直接解释“这东西拿来干嘛”。
5. \`quest.goals\`（2～6 项，至少一项 \`required: true\`）：每项只填 \`objective\` 与 \`required\`。用大白话说清“要达成什么局势结果”，不写谜语标题，不锁死唯一做法。
6. \`quest.dcHints\`（可选）：可附 1～3 条 \`{"action":"险阻或交涉情形","attr":"str|dex|con|int|wis|cha","dc":8~14}\`。
7. \`quest.commonState\`（仅旧版自由 RP 需要）：写明搞定所有必选目标后众人站到的新局面，后续 Boss 战从此局面接起，不假定玩家用了哪一种偏门手段。

【客观任务裁定】
1. 只回应玩家实际行动：只回应玩家本轮实际提出的行动，不替玩家补说关键台词、主动承诺或抢决定权。
2. 尊重 NPC 立场与事实门槛：若确有在场 NPC，NPC 有自身算计与防线，不主动白送答案或认怂；调查需有可核实发现，交涉需有等价筹码或明确回音，只靠靠近或口头宣称成功不算完成。
3. 允许分步推进：一次回复只取得部分进展属正常，不一次性包办所有目标。
4. 环境观察固定四条：每条客观简洁，不直接把攻略写在场景说明里。`;
    } else if (rule === 'script-plot') {
      entry.content = String(entry.content || '')
        .replace(
          '通过与本地向导交谈或现场观察，确立本章眼下的切入目标',
          '通过现场观察、环境异象或（仅在合理场合）与本地向导交谈，确立本章眼下的切入目标',
        )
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
    } else if (rule === 'variable-output') {
      entry.content = `只输出一组 <wanxiang_output> 标签内的 JSON。按 mode 分副本(dungeon)、约见(invitation)与节点4点击调查(quest)：副本的完整 NPC 档案只补传入名单，装备只给描述外壳；约见按无关、弱承接两项、强承接的话题分类；quest 为输入 overview 生成可点击调查点 questSpots（含属性、dcOffset、successText、failText、clueReveal、goalId）。不改角色原设。羁绊（bond）只写输入指定的角色对与等级，必须完全脱离当前副本/关卡/敌人或本次约见事件进度，写成任何时候翻看都自然成立的纯粹日常向剧情（如酒馆大厅、壁炉边、露台、工坊、午茶、保养装备、散步闲聊），对话与旁白总计至少 500 字（建议 550～800 字、8～16 句，上限 24 句，使用【旁白】... 与【对白：角色名】... 交替演出）。实际胜负由游戏裁定。\n{{outputSchema}}`;
    } else if (rule === 'character-output' || entry.comment === '角色：生成规范与JSON输出格式 @D') {
      entry.content = String(entry.content || '').replace(
        /`setting\.protagonistBond` 是与传入主角的 C 级[^\n]*/u,
        '`setting.protagonistBond` 是与传入主角的 C 级纯日常向羁绊剧情（完全脱离副本与当前事件进度，如酒馆大厅、壁炉边、露台、工坊、午茶或保养装备，任何时候翻看都自然成立；含 `title` 与总计至少 500 字的 `lines`，建议 550～800 字、8～16 句、上限 24 句，角色对白 `speaker` 仅用 `self` 或 `player`）。无同行主角时该字段填 null。',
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
  let addedGalRestraint = false;
  for (const entry of Object.values(raw.entries || {})) {
    const keys = Array.isArray(entry.key) ? entry.key : [];
    const text = String(entry.content || '');
    if (keys.includes('script:gal')) {
      let updated = text
        .replace(/\n*【NPC 出场克制】[^\n]*/gu, '')
        .replace(
          '- `【对白:npc:姓名|立绘编号】非队伍 NPC 的台词`：例如 `【对白:npc:城门女卫兵|guardWoman】`。',
          '- `【对白:npc:姓名|立绘编号】非队伍 NPC 的台词`：其中“姓名”必须采用「短身份·真实人名」（例如 `【对白:npc:女守卫·玛莎|guardWoman】`、`【对白:npc:老学者·温特|scholar】`），以配合通用立绘区分不同路人；严禁只写「女性守卫」「城门女卫兵」「商贩」「路人」等无名代号。',
        )
        .replace(
          '- `【登场:角色ID】`、`【登场:npc:姓名|立绘编号】`：角色中途入场时使用；',
          '- `【登场:角色ID】`、`【登场:npc:姓名|立绘编号】`（同样采用「短身份·真实人名」）：角色中途入场时使用；',
        );
      if (!addedGalRestraint) {
        updated +=
          '\n\n【NPC 出场克制】未要求 request.npcInteraction.required 时，NPC 池仅作可选参考；废弃建筑内部、遗迹深处与荒野默认 0 外部 NPC，严禁硬塞路人。';
        addedGalRestraint = true;
      }
      entry.content = updated;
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
  const nextUidRef = {
    current: Math.max(-1, ...Object.keys(raw.entries || {}).map(Number)) + 1,
  };
  upsertEntry(
    raw,
    (entry) =>
      entry.extensions?.wanxiang?.characterId === 'character-xier' &&
      (entry.extensions?.wanxiang?.characterCategory === 'protagonist' ||
        /^主角设定[：:]/u.test(entry.comment || '')),
    (uid) =>
      characterWorldEntry(
        buildPresetProtagonist({ gender: 'male', name: DEFAULT_PROTAGONIST_NAME }),
        uid,
        'character-xier',
      ),
    nextUidRef,
  );
  const allEnemyDefs = Object.values(DEFINITIONS).filter((def) => def && def.speed);
  const groupedMembers = new Map(MONSTER_GROUPS.map((group) => [group.id, []]));
  const absorbedMinionIds = new Set();
  for (const def of allEnemyDefs) {
    if (isStandaloneMonster(def.id, def)) continue;
    const groupId = classifyMinionGroup(def);
    groupedMembers.get(groupId).push(def);
    absorbedMinionIds.add(def.id);
  }
  const validGroupIds = new Set(MONSTER_GROUPS.map((group) => group.id));
  for (const [uid, entry] of Object.entries(raw.entries || {})) {
    const mid = entry.extensions?.wanxiang?.monsterId;
    const mgid = entry.extensions?.wanxiang?.monsterGroupId;
    if ((mid && absorbedMinionIds.has(mid)) || (mgid && !validGroupIds.has(mgid))) {
      delete raw.entries[uid];
    }
  }
  for (const group of MONSTER_GROUPS) {
    const members = groupedMembers.get(group.id) || [];
    if (!members.length) continue;
    const keys = [group.name, ...group.aliases];
    for (const def of members) {
      keys.push(def.id, def.name);
      const legacy = ENEMY_LEGACY_DISPLAY_NAME_OVERRIDES[def.id];
      if (legacy) keys.push(legacy);
    }
    const lines = [
      `种类：${group.name}`,
      group.ecology,
      '常见变体：',
      ...members.map((def) => `- ${def.name}：${compactVariantSummary(def)}`),
    ];
    upsertEntry(
      raw,
      (entry) => entry.extensions?.wanxiang?.monsterGroupId === group.id,
      (uid) => ({
        ...newWorldEntry(uid),
        comment: `怪物种类：${group.name}`,
        key: [...new Set(keys.filter(Boolean))],
        content: monsterNarrativeText(lines.join('\n')),
        constant: false,
        selective: true,
        order: 210,
        position: 1,
        matchScenario: true,
        excludeRecursion: true,
        preventRecursion: true,
        apiTargets: ['script', 'chat', 'map'],
        extensions: {
          wanxiang: {
            monsterGroupId: group.id,
            monsterIds: members.map((def) => def.id),
            apiTargets: ['script', 'chat', 'map'],
          },
        },
      }),
      nextUidRef,
    );
  }
  const existingStandaloneIds = new Set(
    Object.values(raw.entries || {})
      .map((entry) => entry.extensions?.wanxiang?.monsterId)
      .filter(Boolean),
  );
  for (const id of Object.keys(ALL_MONSTER_LORE)) {
    const def = DEFINITIONS[id];
    if (!def || !isStandaloneMonster(id, def)) continue;
    if (
      existingStandaloneIds.has(id) &&
      !LADDER_MONSTER_IDS.has(id) &&
      !WILDERNESS_LORE_IDS.has(id)
    )
      continue;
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
        order: 210,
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
    [FIRMAMENT_WORLDBOOK_ENTRIES, 'firmamentLore'],
    [NEW_DUNGEON_WORLDBOOK_ENTRIES, 'newDungeonLore'],
    [WILDERNESS_WORLDBOOK_ENTRIES, 'wildernessLore'],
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
