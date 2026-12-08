const hit = (value, damageType) => ({
  type: 'damage',
  value,
  ...(damageType ? { damageType } : {}),
});
const buff = (key, value, target = 'opponents') => ({ type: 'buff', buff: key, value, target });
const heal = (value, target = 'self') => ({ type: 'heal', value, target });

function move(name, text, effects, extra = {}) {
  return { name, text, effects, ...extra };
}

function unit(id, name, config, intents, extra = {}) {
  const slug = id.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
  return {
    id,
    name,
    faction: '蚀鳞拓展',
    color: config.color || '#5e4478',
    portrait: config.portrait || slug,
    model: config.model || `${slug}.glb`,
    attackStyle: config.attackStyle || 'claw-pounce',
    attackType: config.attackType || 'dark',
    hp: config.hp,
    mp: 0,
    speed: config.speed,
    limit: config.limit || 1,
    ...(config.title !== undefined ? { title: config.title } : {}),
    ...(config.description !== undefined ? { description: config.description } : {}),
    buffs: config.buffs || {},
    ...(config.tactic !== undefined ? { tactic: config.tactic } : {}),
    ...(config.elite !== undefined ? { elite: config.elite } : {}),
    ...(config.boss !== undefined ? { boss: config.boss } : {}),
    intents,
    ...extra,
  };
}

export const EROSION_ENEMIES = Object.freeze([
  // ---- 普通小怪（3 只）----
  unit(
    'erosionSapper',
    '蚀鳞掘岩甲虫',
    {
      title: '蚀鳞拓展 / 掘岩甲虫',
      color: '#5a4e68',
      portrait: 'erosion-sapper',
      model: 'erosion-sapper.glb',
      hp: 72,
      speed: 3,
      attackStyle: 'warden-fist',
      attackType: 'brawl',
      description:
        '背覆黑曜岩壳与灰岩骨刺的蚀鳞掘岩甲虫，晶颚凿击破甲重创中位，亦能凝结岩壳护盾稳固阵脚。',
    },
    [
      move(
        '晶颚凿击',
        '挥动黑曜晶颚重凿中位造成伤害并施加易伤。',
        [hit(14, 'brawl'), buff('vulnerable', 2)],
        { slot: 1, damageType: 'brawl' },
      ),
      move('岩壳蓄盾', '震击中位造成伤害，自身获得岩壳护盾。', [hit(11, 'brawl')], {
        slot: 1,
        selfShield: 12,
        damageType: 'brawl',
      }),
    ],
  ),
  unit(
    'erosionStalker',
    '蚀鳞裂影潜行者',
    {
      title: '蚀鳞拓展 / 裂影潜行者',
      color: '#6b4785',
      portrait: 'erosion-stalker',
      model: 'erosion-stalker.glb',
      hp: 66,
      speed: 6,
      tactic: { target: 'wounded' },
      attackStyle: 'shadow-strike',
      attackType: 'dark',
      description: '潜行于暗紫晶影中的蚀鳞掠食者，身披骨刺与裂隙暗鳞，专挑伤势较重的目标突袭割裂。',
    },
    [
      move(
        '暗影双剪',
        '自暗影掠袭中位造成暗影伤害并施加流血。',
        [hit(16, 'dark'), buff('bleed', 3)],
        { slot: 1, damageType: 'dark' },
      ),
      move(
        '掠翼割裂',
        '展开骨刺双翼横掠左、右两翼各造成暗影伤害并施加流血。',
        [hit(11, 'dark'), buff('bleed', 2)],
        { slots: [0, 2], damageType: 'dark' },
      ),
    ],
  ),
  unit(
    'erosionWeaver',
    '蚀鳞暗晶织咒体',
    {
      title: '蚀鳞拓展 / 暗晶织咒体',
      color: '#764996',
      portrait: 'erosion-weaver',
      model: 'erosion-weaver.glb',
      hp: 64,
      speed: 4,
      attackStyle: 'void-collapse',
      attackType: 'dark',
      description:
        '由暗紫晶簇与蚀鳞骨架共鸣凝成的织咒体，能编织蚀脉力场削弱前排攻势，亦可汲取晶脉护盾。',
    },
    [
      move(
        '暗蚀织网',
        '张开暗晶咒网席卷前排三格各造成暗影伤害并施加虚弱。',
        [hit(9, 'dark'), buff('weak', 2)],
        { slots: [0, 1, 2], damageType: 'dark' },
      ),
      move('晶脉注能', '牵引暗晶脉流冲击中位造成暗影伤害，自身获得晶脉护盾。', [hit(13, 'dark')], {
        slot: 1,
        selfShield: 10,
        damageType: 'dark',
      }),
    ],
  ),

  // ---- 精英（3 只）----
  unit(
    'erosionVanguard',
    '蚀鳞破阵先锋',
    {
      title: '精英 / 蚀鳞破阵先锋',
      color: '#5a4870',
      portrait: 'erosion-vanguard',
      model: 'erosion-vanguard.glb',
      hp: 134,
      speed: 4,
      elite: true,
      attackStyle: 'shadow-strike',
      attackType: 'sword',
      description:
        '披挂重叠黑曜鳞甲与灰岩骨刺的破阵精英，裂镰突刺直贯中位，横扫破阵可撕开整条前线。',
    },
    [
      move(
        '裂镰突刺',
        '携蚀鳞锋刃突刺中位造成伤害并施加流血。',
        [hit(23, 'sword'), buff('bleed', 4)],
        { slot: 1, damageType: 'sword' },
      ),
      move(
        '横扫破阵',
        '挥动黑曜裂刃横扫前排三格各造成伤害并施加易伤。',
        [hit(12, 'sword'), buff('vulnerable', 2)],
        { slots: [0, 1, 2], damageType: 'sword' },
      ),
    ],
    { elite: true },
  ),
  unit(
    'erosionCrystallizer',
    '蚀鳞晶核祭司',
    {
      title: '精英 / 蚀鳞晶核祭司',
      color: '#7d449e',
      portrait: 'erosion-crystallizer',
      model: 'erosion-crystallizer.glb',
      hp: 126,
      speed: 3,
      elite: true,
      buffs: { iron: 1 },
      attackStyle: 'void-collapse',
      attackType: 'dark',
      description:
        '胸腹嵌有高纯度暗紫晶核的蚀鳞祭司，开战即具铁皮减伤，擅长释放紫晶瘴爆并凝晶强化自身。',
    },
    [
      move(
        '紫晶瘴爆',
        '引爆暗紫晶瘴笼罩前排三格各造成暗影伤害，并施加中毒与虚弱。',
        [hit(11, 'dark'), buff('poison', 3), buff('weak', 1)],
        { slots: [0, 1, 2], damageType: 'dark' },
      ),
      move('凝晶护壁', '重击中位造成暗影伤害，自身获得护盾与铁皮减伤。', [hit(18, 'dark')], {
        slot: 1,
        selfShield: 18,
        selfBuff: { iron: 1 },
        damageType: 'dark',
      }),
    ],
    { elite: true },
  ),
  unit(
    'erosionRavager',
    '高阶蚀鳞噬渊兽',
    {
      title: '精英 / 高阶蚀鳞噬渊兽',
      color: '#67437c',
      portrait: 'erosion-ravager',
      model: 'erosion-ravager.glb',
      hp: 152,
      speed: 5,
      elite: true,
      tactic: { target: 'wounded' },
      attackStyle: 'claw-pounce',
      attackType: 'dark',
      description:
        '体态庞狞的高阶蚀鳞掠食兽，骨翼与黑曜甲刺交错，噬渊撕裂重创伤员，骨翼狂袭则可吞噬生机回血。',
    },
    [
      move(
        '噬渊撕裂',
        '扑击中位造成暗影伤害并施加流血与易伤。',
        [hit(24, 'dark'), buff('bleed', 4), buff('vulnerable', 2)],
        { slot: 1, damageType: 'dark' },
      ),
      move(
        '骨翼狂袭',
        '震荡骨翼袭向左、右两翼各造成暗影伤害，自身吞噬生机回复生命。',
        [hit(15, 'dark'), heal(10)],
        { slots: [0, 2], damageType: 'dark' },
      ),
    ],
    { elite: true },
  ),
]);

export const EROSION_BOSSES = Object.freeze([
  // ---- 首领（4 只）----
  unit(
    'erosionAlphaHound',
    '蚀鳞头狼·断耳',
    {
      title: 'Boss / 蚀鳞头狼·断耳',
      color: '#6b4785',
      portrait: 'erosion-alpha-hound',
      model: 'erosion-alpha-hound.glb',
      hp: 228,
      speed: 5,
      boss: true,
      tactic: { target: 'wounded' },
      attackStyle: 'patrol-pounce',
      attackType: 'dark',
      description:
        '左耳残断却凶性更盛的蚀鳞狼群头领，常驻阶段以断耳扑咬与领群嚎袭压制全阵，生命跌破半数后进入狂暴连撕。',
    },
    [
      move(
        '断耳扑咬',
        '利爪与蚀鳞利齿扑咬中位造成暗影伤害并施加流血。',
        [hit(18, 'dark'), buff('bleed', 4)],
        { slot: 1, damageType: 'dark' },
      ),
      move(
        '领群嚎袭',
        '发出蚀鳞长嚎震击前排三格各造成暗影伤害，自身获得护盾。',
        [hit(10, 'dark')],
        { slots: [0, 1, 2], selfShield: 12, damageType: 'dark' },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 2,
      splitActions: true,
      phaseMode: 'threshold',
      phaseThreshold: 0.5,
      enragedIntents: [
        move(
          '狂犬连撕',
          '狂暴状态下扑向左、右两翼各造成暗影伤害并施加流血。',
          [hit(14, 'dark'), buff('bleed', 4)],
          { slots: [0, 2], enraged: true, damageType: 'dark' },
        ),
        move(
          '暗爪贯杀',
          '凝聚全部蚀鳞暗劲贯杀中位造成暗影伤害并施加易伤。',
          [hit(26, 'dark'), buff('vulnerable', 2)],
          { slot: 1, enraged: true, damageType: 'dark' },
        ),
      ],
    },
  ),
  unit(
    'erosionBroodScorpion',
    '蚀鳞岩脊巨蝎',
    {
      title: 'Boss / 蚀鳞岩脊巨蝎',
      color: '#5b526a',
      portrait: 'erosion-brood-scorpion',
      model: 'erosion-brood-scorpion.glb',
      hp: 238,
      speed: 4,
      boss: true,
      buffs: { iron: 1 },
      attackStyle: 'claw-pounce',
      attackType: 'brawl',
      description:
        '背脊隆起灰岩骨刺与黑曜甲层的蚀鳞巨蝎，晶螯钳制禁锢敌阵，毒尾横扫散布剧毒，半血暴走后进一步强化护甲与酸蚀。',
    },
    [
      move(
        '晶螯夹碎',
        '双螯重钳夹击中位造成伤害并施加禁锢。',
        [hit(19, 'brawl'), buff('bind', 1)],
        { slot: 1, damageType: 'brawl' },
      ),
      move(
        '毒尾横扫',
        '甩动蚀鳞毒尾横扫前排三格各造成伤害并施加中毒。',
        [hit(10, 'brawl'), buff('poison', 4)],
        { slots: [0, 1, 2], damageType: 'brawl' },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 2,
      splitActions: true,
      phaseMode: 'threshold',
      phaseThreshold: 0.5,
      enragedIntents: [
        move(
          '酸蚀尾刺',
          '暴走尾刺穿击中位造成伤害并施加中毒与易伤。',
          [hit(24, 'brawl'), buff('poison', 5), buff('vulnerable', 2)],
          { slot: 1, enraged: true, damageType: 'brawl' },
        ),
        move(
          '沉甲震地',
          '重踏岩脊震击左、右两翼各造成伤害，自身获得护盾与铁皮减伤。',
          [hit(15, 'brawl')],
          {
            slots: [0, 2],
            selfShield: 16,
            selfBuff: { iron: 1 },
            enraged: true,
            damageType: 'brawl',
          },
        ),
      ],
    },
  ),
  unit(
    'erosionCrystalColossus',
    '暗晶蚀鳞巨像',
    {
      title: 'Boss / 暗晶蚀鳞巨像',
      color: '#53456b',
      portrait: 'erosion-crystal-colossus',
      model: 'erosion-crystal-colossus.glb',
      hp: 296,
      speed: 2,
      boss: true,
      buffs: { iron: 1 },
      attackStyle: 'warden-fist',
      attackType: 'dark',
      description:
        '由巨量黑曜岩块、灰岩骨脊与暗紫晶柱拼铸的蚀鳞巨像，动作沉稳却拥有极高生命与护盾，半血暴走后崩砸全阵。',
    },
    [
      move(
        '暗晶重压',
        '巨像双臂镇压中位造成暗影伤害并施加禁锢。',
        [hit(22, 'dark'), buff('bind', 1)],
        { slot: 1, damageType: 'dark' },
      ),
      move(
        '晶壁共振',
        '暗紫晶柱共鸣震击前排三格各造成暗影伤害，自身获得护盾与铁皮减伤。',
        [hit(12, 'dark')],
        { slots: [0, 1, 2], selfShield: 22, selfBuff: { iron: 1 }, damageType: 'dark' },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 2,
      splitActions: true,
      phaseMode: 'threshold',
      phaseThreshold: 0.5,
      enragedIntents: [
        move(
          '裂渊崩砸',
          '撼动裂渊重砸前排三格各造成暗影伤害并施加易伤。',
          [hit(17, 'dark'), buff('vulnerable', 2)],
          { slots: [0, 1, 2], enraged: true, damageType: 'dark' },
        ),
        move('黑曜绝壁击', '倾尽黑曜晶力轰击中位造成暗影伤害，自身获得护盾。', [hit(34, 'dark')], {
          slot: 1,
          selfShield: 18,
          enraged: true,
          damageType: 'dark',
        }),
      ],
    },
  ),
  unit(
    'erosionAbyssHerald',
    '裂渊蚀鳞大祭司',
    {
      title: 'Boss / 裂渊蚀鳞大祭司',
      color: '#7d3fa6',
      portrait: 'erosion-abyss-herald',
      model: 'erosion-abyss-herald.glb',
      hp: 288,
      speed: 4,
      boss: true,
      attackStyle: 'void-collapse',
      attackType: 'dark',
      description:
        '统御裂渊蚀鳞异变的深渊祭司，周身环绕暗紫晶刺与骨冠，兼通瘴毒诅咒、力量增益与虹吸回生。',
    },
    [
      move(
        '深渊瘴潮',
        '涌动深渊蚀瘴席卷前排三格各造成暗影伤害，并施加中毒与虚弱。',
        [hit(13, 'dark'), buff('poison', 3), buff('weak', 1)],
        { slots: [0, 1, 2], damageType: 'dark' },
      ),
      move(
        '暗核贯注',
        '灌注暗核之力轰击中位造成暗影伤害，自身获得力量强化与护盾。',
        [hit(21, 'dark')],
        { slot: 1, selfBuff: { strength: 1 }, selfShield: 14, damageType: 'dark' },
      ),
    ],
    {
      boss: true,
      actions: 2,
      enragedActions: 2,
      splitActions: true,
      phaseMode: 'threshold',
      phaseThreshold: 0.5,
      enragedIntents: [
        move(
          '裂界蚀咒',
          '撕裂界隙施放重咒打击前排三格各造成暗影伤害，并施加虚弱与易伤。',
          [hit(17, 'dark'), buff('weak', 2), buff('vulnerable', 2)],
          { slots: [0, 1, 2], enraged: true, damageType: 'dark' },
        ),
        move(
          '噬灵虹吸',
          '抽取蚀鳞裂隙生机重击中位造成暗影伤害，自身回复生命。',
          [hit(31, 'dark'), heal(20)],
          { slot: 1, enraged: true, damageType: 'dark' },
        ),
      ],
    },
  ),
]);
