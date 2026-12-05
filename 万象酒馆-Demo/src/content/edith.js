/** Authored adult guest. Appearance changes are lore, not an extra automatic combat ability. */
export const EDITH = {
  id: 'edith',
  name: '伊蒂丝',
  weapon: 'sword',
  attackType: 'sword',
  portrait: 'edith.png',
  color: '#a8d9f0',
  hp: 48,
  mp: 22,
  attack: 8,
  limit: 1,
  attackName: '银月斩',
  buffs: { iron: 1 },
  skills: [
    {
      id: 'tidal-moonlight',
      name: '汐月凝辉',
      ap: 1,
      mp: 5,
      target: 'allEnemies',
      damageType: 'lightning',
      text: '消耗5法力，回复自身7生命，对所有敌人造成9点伤害。',
      effects: [
        { type: 'selfHeal', value: 7 },
        { type: 'damage', value: 9 },
      ],
    },
    {
      id: 'cinnabar-eclipse',
      name: '辰砂晦明',
      ap: 1,
      mp: 0,
      hp: 6,
      target: 'enemy',
      damageType: 'special-magic',
      text: '消耗6生命，回复自身4法力，对一名敌人造成17伤害。',
      effects: [
        { type: 'selfMana', value: 4 },
        { type: 'damage', value: 17 },
      ],
    },
  ],
  entrySkill: {
    id: 'gravity-singularity',
    name: '引力奇点',
    text: '上场时对所有敌方单位造成5点伤害并附加1层虚弱。',
    target: 'allEnemies',
    damageType: 'special-magic',
    effects: [
      { type: 'damage', value: 5 },
      { type: 'buff', buff: 'weak', value: 1 },
    ],
  },
};

export const EDITH_SETTING = {
  name: '伊蒂丝',
  gender: '女',
  age: '未公开（成年）',
  appearance:
    '正常形态身高148cm，外貌娇小。天蓝色长发自然垂至腰间，五官柔和可爱，皮肤白皙，眼眸淡金色。深蓝色围巾点缀银色星辰，身穿白色风衣与长裙，衣上有黑色线条和金色纹路。坍缩过载形态身高178cm，体态成熟饱满；原本宽松的衣服变得贴身，风衣内的衬衫露出腰腹，长裙因体型变化显得像短裙。两种形态都是同一位成年女性。',

  personality:
    '本质正义善良，性格温和，说话温柔，认为自己是浪漫而随风而动的诗人。普通形态带着活泼可爱的风格，对<user>绝对忠诚，愿意与<user>一起行动。坍缩过载形态更成熟稳重，但在非严肃情境里依然保留活泼可爱的说话风格。她缺乏主动进入世界执行任务的积极性，更适合陪伴与引导。',
  history:
    '她原本是星钟城星灯街角这间旧酒馆的年轻女店主，自幼熟悉艾尔德兰南部的城镇风土与星灯习俗。生性懒散爱写诗的她极度怕麻烦，早就懒得一个人操持整间铺子的繁琐生计。1463 年某夜混沌云幕罕见撕开一道澄澈光缝时，她在星钟城外救下了伴随无害白光坠落、失去过往记忆的<user>，并将人带回酒馆照料。察觉<user>身怀非同寻常的纯净星辉与古戒共鸣后，伊蒂丝干脆把酒馆腾作旅团的共同据点，自己轻松卸下琐事退居向导与前排剑士。从此她对<user>全心信赖，乐于一路作伴、照看行止并共赴艾尔特拉各地。',
  attack: {
    name: '银月斩',
    description:
      '握住银色单刃剑，以稳固的步伐迎向敌人，剑锋凝聚月色星芒，沿利落的弧线斩出。娇小的身形并不妨碍她在前排站稳。',
  },
  skills: [
    {
      name: '汐月凝辉',
      description:
        '将法力化为潮汐般的星辉，先让流光覆过自身伤口，再将星月光潮推向敌人。她的声音温柔，脚步却牢牢守在前排。',
    },
    {
      name: '辰砂晦明',
      description:
        '将辰砂般的暗红微光收束为法力；银色单刃剑随之划出犀利斩击，明暗交错的星月光痕掠向敌人。',
    },
  ],
  entrySkill: {
    name: '引力奇点',
    description:
      '踏入前场时引动周身微缩重力场，引力波骤然扩散形成奇点，对所有敌方单位造成冲击并使其发力迟滞。',
  },
  mvpLines: [
    '呼……总算可以收剑了。虽然我比较懒散，不过答应过你的事，我可一点没偷工减料哦。',
    '银月下的胜负就写到这里吧——接下来的风，适合回去喝杯热茶偷会懒啦。',
    '前排的位置比想象中累一点呢……还好有你在旁边看着，我才没半路想翘班。',
    '这算不算一场不错的冒险诗行？下一段旅程开启前，先借你的肩膀靠一会也不算过分吧？',
  ],
};
