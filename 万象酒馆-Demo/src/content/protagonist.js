import { OFFICIAL_DC_ATTRS, normalizeDcAttrs } from '../dc.js';

export const DEFAULT_PROTAGONIST_NAME = '希尔';

const SHARED_COMBAT = Object.freeze({
  id: 'character-xier',
  color: '#e8c474',
  weapon: 'sword',
  attackType: 'sword',
  hp: 78,
  mp: 28,
  attack: 12,
  attackName: '日芒断斩',
  limit: 2,
  buffs: {},
  mechanicMark: { name: '日冕余辉', max: 3 },
  basicAttackMark: 1,
  skills: [
    {
      id: 'generated-1',
      name: '悬灯照隙',
      text: '对全体敌人造成8点光属性伤害并施加1层致盲；自身获得8点护盾与1层日冕余辉（最多3层）。',
      ap: 1,
      mp: 4,
      target: 'allEnemies',
      damageType: 'light',
      effects: [
        { type: 'damage', value: 8 },
        { type: 'buff', buff: 'blind', value: 1 },
        { type: 'selfShield', value: 8 },
        { type: 'mark', value: 1 },
      ],
    },
    {
      id: 'generated-2',
      name: '星轨裁锋',
      text: '对一名敌人造成14点光属性伤害（每层日冕余辉额外+6伤害并消耗全部标记）并施加1层易伤；若自身日冕余辉达到2层则回复3点法力，持有护盾时自身获得1层迅捷。',
      ap: 1,
      mp: 5,
      target: 'enemy',
      damageType: 'light',
      effects: [
        { type: 'damage', value: 14, perMark: 6, consumeMark: true },
        { type: 'buff', buff: 'vulnerable', value: 1 },
        { type: 'selfMana', value: 3, when: { type: 'mark', value: 2 } },
        { type: 'buff', buff: 'haste', value: 1, target: 'self', when: { type: 'hasShield' } },
      ],
    },
  ],
  entrySkill: {
    id: 'entry-xier',
    name: '提灯奇袭',
    text: '换入前场时倾转日冕提灯强光晃目，以奇兵突袭正对位敌人造成12点伤害（固定削减1格破绽韧性），自身获得1层日冕余辉与8点护盾。',
    target: 'opposite',
    damageType: 'special-weapon',
    effects: [
      { type: 'damage', value: 12 },
      { type: 'mark', value: 1 },
      { type: 'selfShield', value: 8 },
    ],
  },
});

const SHARED_MVP_LINES = Object.freeze([
  '灯还亮着，大伙也都好好的——走吧，收完战利品回星灯街加餐，今天这顿算我请客！',
  '嘿，刚那一下配合得也太默契了吧？提灯和星剑都在发烫呢，果然把后背交给你们最踏实。',
  '虽然还是想不起自己从哪片云海摔下来的，但只要灯火暖着、身边有你们在，迷路好像也没什么好怕的。',
  '搞定收工！趁着热乎劲儿回酒馆喝杯热麦茶吧，顺便数数今天赚了多少金币。',
]);

export const PRESET_PROTAGONISTS = Object.freeze({
  male: Object.freeze({
    key: 'male',
    label: '男主角',
    title: '天穹坠光者 · 提灯星剑士',
    gender: '男',
    age: '19',
    portrait: 'protagonist-male.jpg',
    portraitSrc: './assets/portraits/protagonist-male.jpg',
    summary:
      '银发金瞳、温和克制的失忆青年。遇事冷静果决却因记忆缺失时常流露呆萌一面，左手提黄铜日冕提灯、右手持八芒星剑。',
    appearance:
      '身形挺拔修长的银白短发青年，碎发间透着冷冽星光，眼眸呈澄澈耀眼的金色。左颊、锁骨与左小臂浮现着金色星轨发光纹路，在举灯时与灯芯遥相呼应。身穿象牙白、曜石黑与鎏金星图刺绣相映的敞襟长风衣与黑金马甲，肩缀烈阳徽链，内摆绣有精密星盘暗纹，搭配白色束腿长裤、黑色双环腿带与星芒饰扣短靴。左手提着一盏燃有微缩烈阳核心的黄铜日冕提灯，右手握持一柄八芒星轮护手的白金长剑。',
  }),
  female: Object.freeze({
    key: 'female',
    label: '女主角',
    title: '天穹坠光者 · 提灯星剑士',
    gender: '女',
    age: '19',
    portrait: 'protagonist-female.jpg',
    portraitSrc: './assets/portraits/protagonist-female.jpg',
    summary:
      '银发金瞳、温和克制的失忆少女。遇事冷静果决却因记忆缺失时常流露呆萌一面，左手提黄铜日冕提灯、右手持八芒星剑。',
    appearance:
      '身姿轻盈优雅的银白长发少女，垂落腰际的发丝间流转微光，左侧发间别着一枚耀金烈阳发饰，眼眸呈澄澈耀眼的金色。左颊、锁骨与左小臂浮现着金色星轨发光纹路，在举灯时与灯芯遥相呼应。身穿象牙白与曜石黑拼色的露肩荷叶袖星轨礼裙，黑金皮质束腰勾勒利落线条，不对称长尾裙摆绣满鎏金星盘纹样，脚踏白黑金星芒饰扣短靴。左手提着一盏燃有微缩烈阳核心的黄铜日冕提灯，右手握持一柄八芒星轮护手的白金长剑。',
  }),
});

function buildWorldbook(preset, displayName) {
  const nameText = displayName || '未命名旅人';
  return [
    `姓名：${nameText}`,
    `性别：${preset.gender}`,
    `年龄：${preset.age}`,
    `外貌：${preset.appearance}`,
    '性格：面对陌生的泛生界保持着温和克制的观察欲，既不轻信浮言，也愿平等善待不同种族与阵营的同行者。遇事冷静果决、尊重伙伴的独立意愿，对星盘天象、市井烟火与古老日冕遗物都有着敏锐的共鸣与好奇，因为记忆的缺失，时常表现出呆萌的一面。',
    '经历：泛生界 1463 年某夜，艾尔特拉上空的混沌云幕罕见撕开一道澄澈光缝，伴随一缕纯净阳光坠落在星钟城郊，被恰巧路过的伊蒂丝救起并带回星灯街角的万象酒馆照料。醒来后失去了过往所有身世记忆，身旁仅留下一盏灯芯永燃微缩烈阳的黄铜日冕提灯与一柄八芒星轮护手的白金长剑，左颊与左臂更生有会随提灯共鸣的金色星轨纹路，一路延展到锁骨，再向上攀升至眼睛。在星灯街角暂作落脚后，决定与伙伴们一同踏遍泛生界诸城与古迹，追寻自身来历与日冕提灯背后的真相。',
    '攻击方式｜日芒断斩：踏步前掠，右手八芒星剑划出一道清冽利落的炽金剑弧斩击目标，同时引动左臂金色星纹共鸣，为自身点亮1层「日冕余辉」（最多3层）。',
    '技能动作描写｜悬灯照隙：左手高举黄铜日冕提灯，灯芯内的微缩烈阳骤然绽放炽金光潮横扫敌阵，刺目强光令全体敌人陷入致盲，同时沿左臂星纹在身周凝起光幕护盾并积蓄1层「日冕余辉」。',
    '技能动作描写｜星轨裁锋：左颊、胸口与左臂的金色星纹齐齐炽亮，将积蓄的全部「日冕余辉」尽数灌注右手八芒星剑，以一道撕裂阵线的烈阳星芒直斩强敌并灼开易伤破绽；余辉充盈时回流法力，身披灯幕护盾时更借星辉骤然提速。',
    '入场技动作描写｜提灯奇袭：自后场切入阵前一瞬，骤然倾转左手日冕提灯以烈光晃目，借星纹瞬步从死角以奇兵角度直刺正对位敌人，固定削减敌方1格破绽韧性，同时点亮1层「日冕余辉」并凝起日冕护盾。',
  ].join('\n\n');
}

export function buildPresetProtagonist({ gender = 'male', name = '', dcAttrs = null } = {}) {
  const key = gender === 'female' || gender === '女' ? 'female' : 'male';
  const preset = PRESET_PROTAGONISTS[key];
  const cleanName = String(name || '').trim();
  const displayName = cleanName || DEFAULT_PROTAGONIST_NAME;
  const entry = {
    id: 'character-xier',
    source: 'generated',
    presetGender: key,
    archetype: 'aegis',
    dcAttrs: normalizeDcAttrs(dcAttrs || OFFICIAL_DC_ATTRS['character-xier']),
    setting: {
      name: displayName,
      worldbook: buildWorldbook(preset, displayName),
      entrySkill: {
        name: SHARED_COMBAT.entrySkill.name,
        description:
          '自后场切入阵前一瞬，骤然倾转左手日冕提灯以烈光晃目，借星纹瞬步从死角以奇兵角度直刺正对位敌人，固定削减敌方1格破绽韧性，同时点亮1层「日冕余辉」并凝起日冕护盾。',
      },
      mvpLines: [...SHARED_MVP_LINES],
      formatVersion: 3,
    },
    combat: {
      ...structuredClone(SHARED_COMBAT),
      name: displayName,
      portrait: preset.portrait,
    },
  };
  return entry;
}

export function defaultProtagonist(library, options = {}) {
  if (options?.gender || options?.name) {
    return buildPresetProtagonist(options);
  }
  const saved = library?.characters?.find(
    (entry) => entry.id === (library?.campaign?.protagonistId || 'character-xier'),
  );
  if (saved) {
    const cloned = structuredClone(saved);
    if (!cloned.presetGender && cloned.id !== 'character-xier') return cloned;
    if (!cloned.combat?.entrySkill) {
      cloned.combat.entrySkill = structuredClone(SHARED_COMBAT.entrySkill);
    }
    if (!cloned.setting?.entrySkill) {
      cloned.setting.entrySkill = {
        name: SHARED_COMBAT.entrySkill.name,
        description:
          '自后场切入阵前一瞬，骤然倾转左手日冕提灯以烈光晃目，借星纹瞬步从死角以奇兵角度直刺正对位敌人，固定削减敌方1格破绽韧性，同时点亮1层「日冕余辉」并凝起日冕护盾。',
      };
    }
    if (!cloned.setting?.mvpLines?.length) {
      cloned.setting.mvpLines = [...SHARED_MVP_LINES];
    }
    cloned.dcAttrs = normalizeDcAttrs(cloned.dcAttrs, cloned);
    return cloned;
  }
  return buildPresetProtagonist({ gender: 'male', name: DEFAULT_PROTAGONIST_NAME });
}
