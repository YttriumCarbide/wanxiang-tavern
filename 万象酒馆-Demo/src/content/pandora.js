/** Authored companion; pool identity is independent from the six battle slot IDs. */
export const PANDORA = {
  id: 'pandora',
  name: '潘多拉',
  weapon: 'staff',
  attackType: 'dark',
  portrait: 'pandora.png',
  color: '#cbb3ed',
  hp: 42,
  mp: 36,
  attack: 9,
  limit: 2,
  attackName: '星芒法术',
  skills: [
    {
      id: 'crowned-doll',
      name: '王冠玩偶',
      ap: 1,
      mp: 3,
      target: 'enemy',
      damageType: 'brawl',
      text: '玩偶变大扑向敌人，造成18伤害，施加2层虚弱。',
      effects: [
        { type: 'damage', value: 18 },
        { type: 'buff', buff: 'weak', value: 2 },
      ],
    },
    {
      id: 'clock-bind',
      name: '停驻的刻度',
      ap: 1,
      mp: 18,
      target: 'enemy',
      damageType: null,
      text: '表盘跳动，禁锢目标，取消其本回合尚未执行的行动。回合结束解除。',
      effects: [{ type: 'buff', buff: 'bind', value: 1 }],
    },
  ],
  entrySkill: {
    id: 'entry-pandora',
    name: '魔偶时停扑击',
    text: '换入时自身受到5伤害，禁锢正对位敌人，取消其本回合尚未执行的行动。',
    target: 'opposite',
    damageType: null,
    selfDamage: 5,
    effects: [{ type: 'buff', buff: 'bind', value: 1 }],
  },
};

export const PANDORA_SETTING = {
  name: '潘多拉',
  gender: '女',
  age: '19',
  appearance:
    '紫色长发垂落肩背，额前有细碎刘海。皮肤白皙，容貌娇弱美丽，像一个瓷娃娃。一只眼睛闪耀金色星芒，另一只眼睛浮现精密表盘。身穿黑、白、紫相间的洛丽塔，头戴繁复的蕾丝头饰与星月吊坠，手中始终抱着一只戴王冠的玩偶。',

  personality:
    '不善交际，软弱而害羞，内心缺乏自信，总担心自己做得不够好。接到使命后虽然害怕，却也带着几分期待。对<user>绝对忠诚，称呼<user>为“主人”。善于观察细节，常能发现旁人忽略的线索，但害怕说错，不敢当众公布，只会靠近主人，偷偷告诉主人自己的发现。说话轻而迟疑，必要时会鼓起勇气保护主人。',
  history:
    '潘多拉是泛生界出身成谜的紫发少女，左眼映着金色星芒，右眼浮现宛如古代以太沙钟般的精密表盘，疑似承自创世纪遗光时计一脉的稀薄遗泽。她自幼独自抱着王冠玩偶流落星钟城外围，因长久孤身漂泊而怯生怕事、极度缺乏安全感，只能靠留意周遭微末细节保护自己。某日她眼中的表盘忽然与<user>身上纯净的星辉产生共鸣，便循着那抹微光一路走到星灯街角的万象酒馆门口，耗尽气力后倚在门边沉沉睡去。被<user>轻触唤醒的那一刻，她便将<user>认作这片大地上唯一能让自己安心依靠的归处，自此称呼<user>为“主人”，寸步不离地协助照料据点与队伍。',
  attack: {
    name: '星芒法术',
    description:
      '抬起法杖，杖端的星芒聚成一束明亮的光，飞向敌人。施法后她会下意识看向主人，确认自己没有妨碍主人的安排。',
  },
  skills: [
    {
      name: '王冠玩偶',
      description:
        '轻轻松开怀里的玩偶。玩偶自行奔向敌人，身体膨大数倍，用柔软却沉重的双臂扑击，将敌人的发力打乱。潘多拉在后方捏紧裙边，目光始终追着玩偶。',
    },
    {
      name: '停驻的刻度',
      description:
        '表盘眼中的刻度跳动一次。她凝视的敌人如同被钉在一瞬间，动作骤然停住，未能完成这一次出手。刻度的微光随这个回合的结束散去。',
    },
  ],
  entrySkill: {
    name: '魔偶时停扑击',
    description:
      '换入前场时自身受到5伤害，眼眸表盘跳动，禁锢正对位敌人，取消其本回合尚未执行的行动。',
  },
  mvpLines: [
    '那个……主人，潘多拉这次没有拖大家的后腿吧……真是太好了。',
    '表盘的刻度终于停在胜利这一格了……玩偶也出力了呢，我可以靠近主人一点吗？',
    '其实刚才好几次都在发抖，但一想到不能让主人置身险境，就鼓起勇气迎上去了。',
    '主人，地上有几处细小的战利品差点滑进缝隙里，我刚才偷偷帮您收好了……请您清点。',
  ],
};
