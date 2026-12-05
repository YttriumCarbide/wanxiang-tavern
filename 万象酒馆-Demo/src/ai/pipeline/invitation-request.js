import { journeyContinuityMessage } from '../../memory.js';
import { galInstruction, hasGalEnsembleGuidance, hasGalReactionGuidance } from '../gal-prompt.js';
import { TOWN_SIDE_PLACES } from '../../content/town-side-places.js';
import { CITIES } from '../../city-directory.js';
import { presetSampling } from '../presets.js';
import {
  INVITATION_SCENES,
  INVITATION_PATCH_LIMIT,
  invitationActivityName,
  normalizeInvitationPlan,
} from '../../invitation.js';
import { extractGenerationEnvelope } from './output-envelope.js';
import { finalizeRequest } from './prompt-processing.js';
import { scanScenarioWorldbooks } from '../journey-memory-worldbook.js';
import { playerIntentMessages } from './player-intent.js';
import { buildSubScriptRequest } from './script-preset.js';

const sideLocations = Object.entries(TOWN_SIDE_PLACES).map(([id, { parent, environment }]) => ({
  id,
  parent,
  environment,
}));

/** City appointments use only the validated venue snapshot supplied by daily-invitation. */
function invitationCityBoundary(invite) {
  const hasBoundary = ['city', 'startScene', 'allowedScenes'].some((key) =>
    Object.hasOwn(invite || {}, key),
  );
  if (!hasBoundary) return null;
  if (!Object.hasOwn(CITIES, invite?.city)) throw Error('约见城市无效');
  const raw = invite?.allowedScenes;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('约见城区名单无效');
  const entries = Object.entries(raw);
  if (entries.length < 1 || entries.length > 256) throw Error('约见城区名单无效');
  const allowedScenes = Object.fromEntries(
    entries.map(([id, label]) => {
      if (
        !/^[a-z0-9][a-z0-9-]{0,95}$/u.test(id) ||
        typeof label !== 'string' ||
        !label.trim() ||
        label.length > 100 ||
        /[<>【】]/u.test(label) ||
        label.includes(String.fromCharCode(10)) ||
        label.includes(String.fromCharCode(13))
      )
        throw Error('约见城区名单无效');
      return [id, label.trim()];
    }),
  );
  if (typeof invite.startScene !== 'string' || !Object.hasOwn(allowedScenes, invite.startScene))
    throw Error('约见开场地点不在本次城区名单中');
  return { city: invite.city, startScene: invite.startScene, allowedScenes };
}

function invitationPlaceContext(boundary) {
  return boundary || { allowedScenes: INVITATION_SCENES, sideLocations };
}

function invitationActs() {
  return [
    { index: 0, id: 'stage-1', type: 'interaction' },
    { index: 1, id: 'stage-2', type: 'interaction' },
    { index: 2, id: 'stage-3', type: 'interaction' },
    { index: 3, id: 'finale', type: 'finale' },
  ];
}

export async function buildInvitationRequest(input, preset, profile, countTokens, options = {}) {
  const invite = input.invitation;
  const boundary = invitationCityBoundary(invite);
  if (
    !invitationActivityName(invite?.activity) ||
    !Array.isArray(input.party) ||
    input.party.length < 1 ||
    input.party.length > 2
  )
    throw Error('约见请求缺少人物或活动');
  return buildSubScriptRequest({
    input,
    requiredRule: 'script-invitation',
    preset,
    profile,
    countTokens,
    worldInfo: options.worldInfo,
    presetProcessing: options.presetProcessing,
    taskLabel: '酒馆约见剧本',
    brief: invite.topic || invitationActivityName(invite.activity),
    userPayload: {
      ...invite,
      stageCount: 3,
      activityName: invitationActivityName(invite.activity),
      acts: invitationActs(),
      ...invitationPlaceContext(boundary),
      characters: input.party,
    },
    samplingAdjust: (base) => ({
      ...base,
      maxTokens: Math.max(8000, base.maxTokens ?? profile?.maxTokens ?? 0),
    }),
  });
}

export function invitationRequest(input, preset, profile, countTokens, worldInfo) {
  const invite = input.invitation;
  if (
    !invitationActivityName(invite?.activity) ||
    !Array.isArray(input.party) ||
    input.party.length < 1 ||
    input.party.length > 2
  )
    throw Error('约见请求缺少人物或活动');
  const isOldMode = invite?.playMode === 'old';
  const boundary = invitationCityBoundary(invite);
  const placeRule = boundary
    ? `城内约见地点边界（city、startScene 与 allowedScenes 均为本次有效城区）：${JSON.stringify(boundary)}。只能在此白名单内选址，首幕必须使用 startScene；不得切换到酒馆、城外路线或其他城市。`
    : `地点白名单：${JSON.stringify(INVITATION_SCENES)}。`;
  const choiceSchemaHint = isOldMode
    ? `每幕提供 2～3 个彼此截然不同的对象选项（不要写出意思相同的客套选项！）：{"stance":"2~4字立场标签","label":"约18~24字明确做法","effectHint":"后果或收益倾向预览","attr":"cha|wis|int|dex|str|con(可选)","dc":9,"reward":{"trust":1,"gold":0,"clue":"线索短语(可选)"}}。`
    : `【新版抉择模式】每幕必须提供 2～3 个风格、立场与代价收益截然不同的选项对象（严禁生成“温和赞同A vs 温和赞同B”这类同质水选项！）：
  {"stance":"2~4字立场标签如直言试探/默契解围/冒险拆局","label":"约18~24字具体做法或台词","effectHint":"约12字收益或影响预览如信赖↑·探明隐情 / 获赠谢礼·稳妥收尾","attr":"cha|wis|int|dex|str|con(高风险选项可加判定)","dc":9,"outcome":"选此项后的150~260字专属Gal回复（含【旁白】【对白:...】，直接演完本幕回响）","outcomeFail":"若带attr/dc判定失利时的专属Gal回复（120~200字，体现尴尬或波折但仍能接下一幕）","reward":{"trust":2,"gold":15,"clue":"可揭示的短线索(可选)"}}
  不同选项之间的 reward.trust(1~4)、reward.gold(0~35)、是否揭露 clue 及人物反应语气必须真正拉开差距！`;
  const instructions = `【约见剧本创作与JSON结构要求（固定 3 幕精简结构）】
1. 整体结构：一次写完一件节奏紧凑的 Gal 事件，**固定恰好 3 幕互动（stages，共 3 次核心选择）和单独 1 幕收尾（finale）**，严禁写水或扩写到 4～5 幕。「${invitationActivityName(invite.activity)}」只是两人见面的由头，必须包含具体矛盾、误会、突发性小风波或秘密线索；topic 存在时以它为核心主题。
2. 事件优先：先想清当天出了什么具体的事、最初表象与隐藏真相、玩家在 3 个节点上的选择如何真正改变人物心态或事情结果；再用约见对象的经验、顾虑和说话口吻写出不同选项后的迥异反应。personal 为真时，第 2 幕或第 3 幕必须直击该角色内心真正挂念的事。
3. 历史避重与反套路：参考旅途记录与 invitationMemory，保持关系连贯但严禁照搬上次事件的套路与矛盾结构。
4. 标题与开场散文：
- title：格式固定为「支援断章｜XXXX」，只点氛围与悬念。
- prologue（必填，70～110 字全屏序幕散文，纯散文自然分两段用 \\n\\n 隔开，**严禁包含【旁白】等任何 Gal 标记**）：写约见即将开始前的光影声响与受邀者小动作，不剧透结局。
- premise（来意）、description（眼前事态）、hint（可留意的暗线）：各写一句约 18 字短句。
- tasks：每幕写 1 项核心目标句（大白话，供手记显示）。
5. 各幕演出与差异化选择（stages 共 3 幕）：
- intro：第一幕约 650～900 字，二、三幕各约 320～520 字，停在必须做选择的节点；换地点时无需让玩家手动跑图，直接转场抵达写起。
- choices：${choiceSchemaHint}
6. 收尾幕（finale）：包含标题、地点与约 650～950 字完整正文，回扣玩家抉择并展现事情落定后的明确变化，不设新任务。
7. 输出 JSON（stages 固定 3 项）：{"title":"支援断章｜事件标题","prologue":"序幕纯散文","premise":"来意","stages":[{"title":"幕名","scene":"合法地点ID","description":"眼前情境","hint":"留意方向","intro":"Gal正文","tasks":["本幕核心互动目标"],"choices":[...]}],"finale":{"title":"收尾幕名","scene":"合法地点ID","intro":"收尾Gal正文"}}`;
  const worldbookMessages = scanScenarioWorldbooks(
    { ...input, brief: invite.topic },
    countTokens,
    worldInfo,
  );
  const reactionInWorldbook = hasGalReactionGuidance(worldbookMessages);
  const ensembleInWorldbook = hasGalEnsembleGuidance(worldbookMessages);
  const sampling = presetSampling(preset);
  sampling.maxTokens = Math.max(8000, sampling.maxTokens ?? profile.maxTokens ?? 0);
  return finalizeRequest(
    {
      messages: [
        ...journeyContinuityMessage(input),
        {
          role: 'system',
          content: `你负责酒馆约见剧情。${placeRule}露天描写遵循timeOfDay指定的白天或夜晚；无窗室内用室内灯光。人物的invitationMemory是此人与玩家亲历的过去约见。protagonistId是玩家操控的人，不能把他写成第三个在场人物，也不能替他说话或行动。不写副本、不战斗，不凭空改变好感度。\n${galInstruction(input, 'script', { reactionInWorldbook, ensembleInWorldbook })}\n${instructions}\n只输出一组<wanxiang_output>与</wanxiang_output>标签，JSON置于标签内。`,
        },
        ...worldbookMessages,
        { role: 'user', content: JSON.stringify({ ...invite, characters: input.party }) },
        ...playerIntentMessages(input.playerIntent),
      ],
      sampling,
      warnings: [],
      transport: { format: 'tagged-json', tag: 'wanxiang_output' },
    },
    profile,
    countTokens,
    input.party.map((member) => member.name),
  );
}

export function invitationResponse(raw, invite) {
  const value = JSON.parse(extractGenerationEnvelope('script', raw).candidateText);
  const boundary = invitationCityBoundary(invite);
  return normalizeInvitationPlan(value, {
    requireChoices: true,
    ...(boundary ? { allowedScenes: boundary.allowedScenes, startScene: boundary.startScene } : {}),
  });
}

export function invitationChatInstruction(turn) {
  if (!turn) return '';
  const next = turn.nextScene;
  const destination = next?.name || (next && INVITATION_SCENES[next.scene]);
  const travel =
    destination && destination !== turn.scene
      ? `下一幕在「${destination}」。若本轮完成本幕剩余任务，或已达到本幕最后一轮，在对白中自然提出要去那里，以及为什么；此轮的正文仍留在当前地点，下一幕开幕时会顺畅转场抵达。`
      : '';
  const editing = next?.id
    ? `如本轮确实发生了值得后续接住的事，可以用patches微调下一幕（最后一次互动时是收尾）。nextSceneId与revision照抄下一幕的id和revision，每轮最多${INVITATION_PATCH_LIMIT}条。替换一句用{"op":"replace","id":"已有台词ID","speaker":"该句原说话人","text":"新台词"}；插入一句用{"op":"insert","after":"前一句ID","before":"紧邻后一句ID","speaker":"现有角色ID或旁白","text":"新台词"}。text只写可演出的纯文本。cue是舞台指令，跳过它，不修改它或跨过它插入。只用下面的真实ID，不改幕名、地点、任务或其他幕，不代替玩家发言，不把未发生的事写成结果。不需要修改时patches填[]。本轮评分块外层形状：${JSON.stringify({ stageId: turn.stageId, score: 3, completed: [], note: '', nextSceneId: next.id, revision: next.revision, patches: [] })}。`
    : '本轮没有可编辑的后续场景，patches填[]。';
  return `本轮是约见事件互动。正文通常写180～320字，用角色台词、具体动作和自然反应推进眼前事件。能给出具体线索或后果时就直接演出来，少复述玩家的话或退回无关闲聊。任务达成时在对白和动作里写出实际结果；还有可尝试的事时给玩家留出回应空间。protagonistId是玩家操控的人，不作为第三个人发言，不代替他行动或承诺。${travel}角色不朗读任务、正确做法或分数。正文在唯一一组wanxiang_output标签内，随后输出<wanxiang_invitation>JSON</wanxiang_invitation>：stageId原样照抄；score是0～5的整数（正常2～3）；completed是本轮正文实际达成的任务ID数组（未达成用[]）；note用1句客观概述玩家做了什么、角色如何回应，只记录已发生事实。
${editing}
当前事件：${JSON.stringify(turn)}`;
}

export function invitationTurnContext(turn) {
  if (!turn) return '';
  const next = turn.nextScene;
  const destination = next?.name || (next && INVITATION_SCENES[next.scene]);
  const template = next?.id
    ? {
        stageId: turn.stageId,
        score: 3,
        completed: [],
        note: '',
        nextSceneId: next.id,
        revision: next.revision,
        patches: [],
      }
    : { stageId: turn.stageId, score: 3, completed: [], note: '', patches: [] };
  return `【本轮约见数据】${JSON.stringify({
    ...(destination && destination !== turn.scene ? { nextDestination: destination } : {}),
    patchLimit: next?.id ? INVITATION_PATCH_LIMIT : 0,
    template,
    turn,
  })}`;
}
