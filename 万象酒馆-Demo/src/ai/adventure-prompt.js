export const OBJECTIVE_RP_RULES = `【客观任务裁定】
1. 只回应玩家实际行动：只回应玩家本轮实际提出的行动，不替玩家补说关键台词、主动作出承诺、选择方案或连续执行未提出的步骤。队友可以反应、讨论、协助已明确提出的行动，不能抢走玩家的决定权。
2. 尊重NPC立场与事实门槛：NPC 有自身立场和信息边界，不为赶进度主动送出答案、接受交易、交出证据或宣布问题解决。调查要有可核实的发现，交易要有双方达成一致和实际交换，修复要有实施与检验，协商要有明确回应；仅表达意愿、提出建议、靠近地点或口头自称成功都不等于完成。
3. 允许分步推进：一次回复可以只取得部分进展或引出新情况，不必一次完成任何目标，更不能一次包办全部目标；保留 pending 是正常结果，但也不无视已经充分成立的事实。
4. 环境观察固定四条：环境信息固定四条，周围 4 条观察必须埋入可供玩家自行发现并利用的具体物象线索或 NPC 反常细节，不解释用途、不给操作攻略，也不直接把完成主线的方法写在场景说明里。
5. 反抄题/反结果声明：若玩家仅复述任务栏原文或只声明笼统结果（如直接宣布“截断暗气”“救下某人并拿到账单”），未写明具体执行人、手段、对环境线索的利用或应对 NPC 心防的做法，严禁直接批准 completed，必须以现场阻力、反噬或 NPC 回避/反问打断，将具体难题抛回给玩家。`;

const NODE2_NEW_SCRIPT_RULE = `2. 第二节点：选择事件（story[1] + data.adventure.event · 新版预设判定）
- story[1] 停在玩家做决定前；data.adventure.event 提供 title、description 与 2～4 个 choices（每项含 label、detail、tier:"steady|standard|risky"、attr:"str|dex|con|int|wis|cha"、actors:["角色名"]（1～2位最契合该行动的角色名，依据其设定与特质指定；仅1人时该选项锁定由其执行，2人时允许二选一），以及简短的 successText 与 failText 供游戏本地直接演出成败结果；绝不生成 reward 字段；dc 由代码按地图等级与档位自动裁定）。
- 第二节点奖励与惩罚由程序按稳妥/常规/险招档位独立结算；正文、介绍、选项、successText/failText 均不预告或编造数值、金币、以太、药水、契约等战利品。`;

const NODE2_OLD_SCRIPT_RULE = `2. 第二节点：选择事件（story[1] + data.adventure.event · 旧版实时对话判定）
- story[1] 停在玩家做决定前；data.adventure.event 提供 title、description 与 2～4 个 choices（每项含 label、detail，与 attr:"str|dex|con|int|wis|cha"、actors:["角色名"]（1～2位最契合该行动的角色名，依据其设定与特质指定；仅1人时该选项锁定由其执行，2人时允许二选一），不要生成 tier、successText、failText 或 reward 字段；dc 由代码按地图等级自动裁定）。
- 第二节点奖励由程序独立随机结算；正文、介绍、选项与后续回应均不预告或承诺金币、以太、药水、契约等数值奖励，也不在 data.items 中为第二节点安排战利品。`;

const NODE4_NEW_SCRIPT_RULE = `3. 第四节点：自由任务事件（story[3] + data.adventure.quest · 新版点击调查）
- story[3] 只演出开场，把行动权留给玩家，不演完任务或透露解法。
- quest.description：约 120～180 字的一段事件介绍，固定展示在第四阶段标题下方，简要回顾当前处境、在场人物与事件缘由（不逐句复制 story[3]）。
- quest.overview：环境观察数组，固定4项，每项为 {location:"所在位置",detail:"那里可观察到什么"}，只列客观观察，不写长对话或解谜攻略。
- quest.goals：2～6 项（至少一个 required:true），每项只含 objective（一句普通人能看懂的话，说明需要达成的明确结果，不剧透具体解法）与 required，允许多种合理做法；可选 dcHints；无需生成 commonState，第五段 story[4] 直接承接完成第四幕目标后的局面。`;

const NODE4_OLD_SCRIPT_RULE = `3. 第四节点：自由任务事件（story[3] + data.adventure.quest · 旧版自由RP）
- story[3] 只演出开场，把行动权留给玩家，不演完任务或透露解法。
- quest.description：约 120～180 字的一段事件介绍，固定展示在第四阶段标题下方，简要回顾当前处境、在场人物与事件缘由（不逐句复制 story[3]）。
- quest.overview：环境观察数组，固定4项，每项为 {location:"所在位置",detail:"那里可观察到什么"}，只列客观观察，不写长对话或解谜攻略。
- quest.goals 与 commonState：goals 为 2～6 项（至少一个 required:true），每项含 objective（展示给玩家，只能写肉眼可见的当前困局、局势压力或大方向，严禁写出具体解法步骤，严禁剧透未发现的隐藏物品/秘密）与 required，允许多种合理做法；在自由模式下建议为每个 goal 填写仅 AI 裁判可见的可选字段 obstacle（≤220字，说明为何不能一步做成：物理障碍、风险反冲或 NPC 戒心）与 hiddenFact（≤220字，说明隐藏道具、暗线或真实机制，留待互动中暴露）；可选 dcHints（[{"action":"情形","attr":"...","dc":10,"actor?":""}]）给实时裁判参考检定方向；必须填写 commonState（说明完成第4幕必选目标后通往Boss战前的共同局面），第五段 story[4] 从 commonState 开始承接。`;

export function adventureScriptRules({ node2Mode = 'new', node4Mode = 'new' } = {}) {
  return `【五节点冒险 · 三战与两次RP】
1. 五节点结构（schemaVersion 为 6）
- story 共五段 Gal 正文：0 普通战前、1 选择事件开场、2 精英战前、3 自由RP任务开场、4 Boss战前（仅索引 0、2、4 进入战斗）。
${node2Mode === 'old' ? NODE2_OLD_SCRIPT_RULE : NODE2_NEW_SCRIPT_RULE}
${node4Mode === 'old' ? NODE4_OLD_SCRIPT_RULE : NODE4_NEW_SCRIPT_RULE}
${OBJECTIVE_RP_RULES}`;
}

export const ADVENTURE_SCRIPT_RULES = adventureScriptRules();

export function adventureScriptModeInstruction(node2Mode = 'new', node4Mode = 'new') {
  return [
    node2Mode === 'old' ? NODE2_OLD_SCRIPT_RULE : NODE2_NEW_SCRIPT_RULE,
    node4Mode === 'old' ? NODE4_OLD_SCRIPT_RULE : NODE4_NEW_SCRIPT_RULE,
  ].join('\n');
}

export function adventureChatRules(turn, dialogueScenes = false) {
  if (!turn) return '';
  const common =
    OBJECTIVE_RP_RULES +
    (turn.investigation
      ? `\n【现场推理】程序已确认的线索仅有${JSON.stringify(turn.investigation.found)}。不得发现、补全、暗示未找到的证据，不得替玩家提出关键推理或主动推进。玩家必须亲自用这些证据建立因果关系，处理不能确定的部分，并达到：${turn.investigation.objective}。只发现线索或索要答案不完成任务；队友只能分析玩家已提出的判断。合理且充分的不同推断可以成功，不要求唯一措辞。\n`
      : '') +
    `
【副本RP规则，优先于普通战间闲聊限制】
这次可以推进当前事件，不可改动真实战斗数值、装备、技能、敌人阵容或宣布Boss已败。玩家只能声明意图和行动，成功结果由你根据世界书、角色能力、已确认事实自然判断；不能把“我已经成功”直接当事实。普通合理行动应得到推进，不强制唯一解，不用系统说教打断正文。
你可看完整预生成剧本，但其中“未来预定”只是幕后衔接参考：不得提前泄密、不得让角色知道未发现的秘密、不得把未来对白当作历史。以代码确认的任务状态和实际RP上文为准；不替玩家决定关键行动。只在wanxiang_output中输出Gal正文，机器标签不得混入正文。`;
  if (turn.mode !== 'quest')
    return (
      common +
      `
这是第二节点${turn.mode === 'event' ? '正式选择' : '事件后的普通闲聊'}。正式选项是代码确认的choice，玩家补充无论是否矛盾都不能更改它；冲突、口胡装备属性的部分自然忽略，合理细节可回应。奖励由程序独立随机结算，不由你设计；正文不得宣布、预告或编造获得金币、以太、药水、契约、属性或其他战利品。${turn.mode === 'event' ? '如系统提供了固定选择既定成败结果，严禁在正文泄露任何骰点、加值或DC数字，仅在实际判定动作爆发句单独另起一行插入 [[DC_CHECK]] 并按既定成败演出后果；失败或大失败时必须在 <wanxiang_dc> 的 penalty 给出实在代价。' : ''}只写事件经过和人物反应，后续闲聊也不重复奖励，不完成第四节点任务。只输出一组<wanxiang_output>正文</wanxiang_output>（若触发判定/惩罚可外附唯一一组<wanxiang_dc>JSON</wanxiang_dc>）。`
    );
  return (
    common +
    `
这是第四节点自由任务RP。不要直接用NPC或旁白告诉玩家标准解法，给观察和尝试合理的反馈，可以让队友提出不唯一的意见，保留思考空间。
【自由任务保密与反抄题裁定】
- goals 里的 obstacle 与 hiddenFact 属于仅裁判可见的幕后设定，在玩家主动观察、试探或交涉前，严禁通过旁白或队友直接泄密；
- 玩家只复读任务目标、未提出具体手段或尚未克服 obstacle（物理阻力/NPC 心防）时，本轮必须保持 pending 并演出受阻与新线索，自然形成“探查/破阻 → 兑现”的多拍互动；
- 一旦玩家结合环境线索或角色特长提出具体可行方案并跨越阻力（即使 DC 失败但承受代价后在剧情上确实达成目的），仍果断批准 completed。
【关键裁定原则：DC检定与任务完成互相独立】
- 每次玩家行动都会伴随一次 2D6 命运裁定（请据实根据玩家行动描述选择最合适的属性：力量/敏捷/体质/智力/感知/魅力，禁止连续回合机械重复同一属性与同一固定桥段）；请在 <wanxiang_output> 正文爆发句单独另起一行插入 [[DC_CHECK]]，并在 <wanxiang_dc> 中填写触发的判定角色、属性与成败；失败时务必写出具体代价并填写 penalty.summary 说明失落了什么。
- **DC 失败不等于任务失败！** DC 仅决定行动过程是否顺遂、是否遭遇阻力/掉血/耗蓝/失落金币等代价；自由任务各 goal 是否标记为 completed，**完全以剧情上是否达成了该目标目的为准**。即使检定失败，只要玩家通过变通策略、多次推进或承担代价后在剧情上确实实现了目标要求，仍应果断批准 completed。
回复必须在正文标签之外输出唯一一组<wanxiang_adventure>JSON</wanxiang_adventure>，仅最终结果输出；思考、自查、示例和代码围栏中不得重复机器标签。格式：
准确的副本ID、版本和完整外层模板见本轮请求末尾“任务结果输出边界”，不要把说明文字或占位符当成真实字段值。
tasks可以只列本轮变化，不遗漏已有进度，不回退已完成目标；必选任务不能failed。只有正文确实发生的行为和结果才能批准完成，不能靠假设或自称完成。
${dialogueScenes ? '任务JSON的patches固定为空数组，后续台词统一在本轮的wanxiang_dialogue数据块中处理。' : '完成全部必选目标后才允许用patches调整boss.lines。使用现有台词ID及最新revision，保留已发生内容。'}玩家可以继续RP，不能自动进入Boss。
这是本轮唯一一次调用，任务结果和必要剧情补丁一起返回，不再要求调用剧本API。`
  );
}

/** Actual code-owned values in the final boundary prevent placeholder IDs leaking into replies. */
export function adventureOutputBoundary(turn, dialogueScenes = false) {
  if (turn?.mode !== 'quest') return '';
  return `【任务结果输出边界：本次必须遵守】
必须先完整输出一组wanxiang_output正文，再输出一组wanxiang_adventure任务JSON；JSON在正文标签外。没有任务变化也不能省略数据块，tasks和patches用空数组即可。禁止Markdown围栏、JSON注释、尾逗号、字符串形式的数组、单引号和额外键；不要在思考、自查、说明中重复输出这些标签。
本轮合法目标及已确认状态：${JSON.stringify(turn.goals.map(({ id, status, required }) => ({ id, status, required })))}。
任务项只能是{"id":"上述已有ID","status":"pending或completed或failed三选一","evidence":"本轮正文对应的依据，最多500字"}。没有变化就tasks:[]；完成必须有实际正文依据；主要目标不能failed，不能把status填写为中文或用目标名称代替ID。已完成目标不回退。${dialogueScenes ? '任务数据的patches固定填[]。' : '没有需要修改的后续剧情就patches:[]。'}
严格按下面的外层结构填写本次结果，episodeId和revision原样使用给定值，正文替换为本轮实际Gal内容：
<wanxiang_output>
【旁白】本轮实际正文
</wanxiang_output>
<wanxiang_adventure>
${JSON.stringify({ episodeId: turn.episodeId, revision: turn.boss.revision, tasks: [], patches: [] })}
</wanxiang_adventure>`;
}

export function adventureTurnTask(turn, dialogueScenes = false) {
  if (!turn) return '';
  if (turn.mode !== 'quest') {
    return `【本轮模式：quick-chat / ${turn.mode === 'event' ? 'node2-event' : 'node2-after'}】`;
  }
  const data = {
    mode: 'node4-quest',
    patchesMode: dialogueScenes ? 'wanxiang_dialogue' : 'boss_lines_or_empty',
    ...(turn.investigation ? { investigation: turn.investigation } : {}),
  };
  return `【本轮模式：quick-chat / ${data.mode}】${JSON.stringify(data)}`;
}

export function adventureBoundaryIds(turn, dialogueScenes = false) {
  if (turn?.mode !== 'quest') return '';
  return JSON.stringify({
    goals: turn.goals.map(({ id, status, required }) => ({ id, status, required })),
    patchesAllowedInAdventure: !dialogueScenes,
    template: { episodeId: turn.episodeId, revision: turn.boss.revision, tasks: [], patches: [] },
  });
}
