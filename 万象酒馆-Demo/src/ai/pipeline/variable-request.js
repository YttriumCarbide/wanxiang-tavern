import { checkOutputSchema } from '../schema-check.js';
import { extractGenerationEnvelope } from './output-envelope.js';
import { normalizePromptPreset, composePromptPreset, presetSampling } from '../presets.js';
import { scanWorldbooks, injectWorldbookMessages } from '../worldbook-scan.js';
import { buildTriggerIds } from '../worldbook-triggers.js';
import { presetOutputWarnings } from '../preset-output.js';
import { finalizeRequest } from './prompt-processing.js';

const textField = (maxLength, minLength = 0) => ({ type: 'string', minLength, maxLength });
const array = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems });
const object = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const pair = array(textField(100, 1), 2, 2);
const equipmentDescriptor = object(
  {
    id: textField(100, 1),
    name: textField(60, 1),
    value: { type: 'integer', minimum: 0, maximum: 10000 },
    flavor: textField(500, 1),
    category: { type: 'string', enum: ['weapon', 'armor', 'pendant'] },
  },
  ['id', 'name', 'value', 'flavor'],
);
const bond = {
  anyOf: [
    object({
      pair,
      tier: { type: 'string', enum: ['C', 'B', 'A'] },
      title: textField(80, 1),
      lines: array(textField(400, 1), 3, 24),
    }),
    { type: 'null' },
  ],
};
const questSpot = object({
  index: { type: 'integer', minimum: 0, maximum: 11 },
  label: textField(40, 1),
  actionPrompt: textField(100, 1),
  attr: { type: 'string', enum: ['str', 'dex', 'con', 'int', 'wis', 'cha'] },
  dcOffset: { type: 'integer', minimum: -2, maximum: 2 },
  successText: textField(360, 1),
  failText: textField(360, 1),
  clueReveal: textField(160, 1),
  goalId: textField(40, 0),
});
export const VARIABLE_OUTPUT_SCHEMA = object(
  {
    schemaVersion: { type: 'integer', const: 1 },
    mode: { type: 'string', enum: ['dungeon', 'invitation', 'quest'] },
    summary: textField(2400),
    nextHook: textField(800),
    npcs: array(
      object({
        name: textField(40, 1),
        appearance: textField(800, 1),
        history: textField(1200, 1),
      }),
      0,
      8,
    ),
    equipment: array(equipmentDescriptor, 0, 12),
    topics: object({
      unrelated: textField(80),
      weak: array(textField(80, 1), 0, 2),
      strong: textField(80),
    }),
    bond,
    questSpots: array(questSpot, 0, 6),
  },
  ['schemaVersion', 'mode', 'summary', 'nextHook', 'npcs', 'equipment', 'topics', 'bond'],
);

function normalizedNames(items) {
  return new Set(
    items
      .map((item) => String(typeof item === 'string' ? item : item?.name || '').trim())
      .filter(Boolean),
  );
}

function validateVariableInput(input) {
  if (!input || !['dungeon', 'invitation', 'quest'].includes(input.mode))
    throw Error('变量请求模式无效');
  if (input.mode === 'dungeon' && typeof input.markedVictory !== 'boolean')
    throw Error('副本变量请求必须明确标记通关状态');
  const wantsQuest =
    input.mode === 'quest' ||
    (input.mode === 'dungeon' && Boolean(input.overview || input.goals || input.questTitle));
  if (
    wantsQuest &&
    (!Array.isArray(input.overview) ||
      !input.overview.length ||
      !Array.isArray(input.goals) ||
      !input.goals.length)
  )
    throw Error('自由调查变量请求缺少场景观察或目标');
  const expectedPair = input.bondCandidate?.pair;
  if (
    expectedPair !== undefined &&
    (!Array.isArray(expectedPair) ||
      expectedPair.length !== 2 ||
      expectedPair.some((id) => typeof id !== 'string' || !id.trim()) ||
      expectedPair[0] === expectedPair[1])
  )
    throw Error('变量请求羁绊角色对无效');
  const placeholders = input.npcPlaceholders ?? input.npcs ?? [];
  if (
    !Array.isArray(placeholders) ||
    placeholders.length > 12 ||
    placeholders.some(
      (entry) => typeof (typeof entry === 'string' ? entry : entry?.name) !== 'string',
    )
  )
    throw Error('变量请求 NPC 名单无效');
  return { expectedPair, placeholders, wantsQuest };
}

export function buildVariableRequest(
  input,
  profile,
  countTokens,
  worldInfo,
  sourcePreset = null,
  presetProcessing = null,
) {
  const { expectedPair, placeholders } = validateVariableInput(input);
  const safe = structuredClone(input);
  delete safe.characterSettings;
  const inputText = JSON.stringify({
    ...safe,
    npcPlaceholders: placeholders.map((entry) => (typeof entry === 'string' ? entry : entry.name)),
    bondCandidate: expectedPair ? safe.bondCandidate : null,
  });
  const { preset, warnings: presetWarnings } = normalizePromptPreset(
    sourcePreset,
    sourcePreset?.id || 'variable-default',
  );
  const party = Array.isArray(input.party) ? input.party : [];
  const partyNames = party
    .map((entry) => (typeof entry === 'string' ? entry : entry?.name))
    .filter((name) => typeof name === 'string' && name.trim());
  const names = [
    ...partyNames,
    ...placeholders.map((entry) => (typeof entry === 'string' ? entry : entry?.name)),
  ].filter((name) => typeof name === 'string' && name.trim());
  const scan = scanWorldbooks({
    books: worldInfo?.books || [],
    settings: worldInfo?.settings || {},
    state: worldInfo?.state || {},
    countTokens: countTokens || ((text) => text.length),
    context: {
      kind: 'variable',
      triggerIds: buildTriggerIds('variable', input),
      trigger: 'normal',
      outputSchema: JSON.stringify(VARIABLE_OUTPUT_SCHEMA),
      messages: [{ role: 'user', content: inputText }],
      names,
      characterIds: party
        .map((entry) => (typeof entry === 'string' ? entry : entry?.id))
        .filter(Boolean),
      characters: partyNames.join('、'),
      personalities: '',
      scenario: inputText,
      persona: worldInfo?.settings?.persona || '玩家',
      tags: [...new Set(party.flatMap((entry) => (Array.isArray(entry?.tags) ? entry.tags : [])))],
    },
  });
  const wiBefore = scan.entries
    .filter((entry) => entry.position === 0)
    .map((entry) => entry.content)
    .join('\n\n');
  const wiAfter = scan.entries
    .filter((entry) => entry.position === 1)
    .map((entry) => entry.content)
    .join('\n\n');
  const enabled = preset.prompt_order[0].order
    .filter((item) => item.enabled)
    .map((item) => preset.prompts.find((entry) => entry.identifier === item.identifier))
    .filter(Boolean);
  const hasMacro = (macro) =>
    enabled.some((entry) => new RegExp(`{{\\s*${macro}\\s*}}`, 'i').test(entry.content));
  const markerEntries = enabled.filter((entry) => entry.marker).map((entry) => entry.identifier);
  const ownedBefore = markerEntries.includes('worldInfoBefore') || hasMacro('wiBefore');
  const ownedAfter = markerEntries.includes('worldInfoAfter') || hasMacro('wiAfter');
  const variables = {
    input: inputText,
    brief:
      input.mode === 'dungeon'
        ? '副本变量记录'
        : input.mode === 'quest'
          ? '节点4自由调查生成'
          : '约见变量记录',
    task: '变量 API',
    user: '玩家',
    char: partyNames.join('、'),
    description: partyNames.join('、'),
    personality: '',
    characters: partyNames.join('、'),
    worldbook: scan.entries
      .filter((entry) => !entry.extensions?.wanxiang?.generationRule?.endsWith('-output'))
      .map((entry) => entry.content)
      .join('\n\n'),
    outputschema: JSON.stringify(VARIABLE_OUTPUT_SCHEMA),
    scenario: inputText,
    persona: worldInfo?.settings?.persona || '玩家',
    history: '',
    wibefore: wiBefore,
    wiafter: wiAfter,
    mesexamples: '',
    original: '',
    lastmessage: inputText,
    lastusermessage: inputText,
    lastchatmessage: inputText,
    lastcharmessage: '',
    firstmessage: '',
    instruct: '',
    system: '',
  };
  for (const entry of scan.entries.filter((item) => item.position === 7)) {
    const key = `outlet::${entry.outletName.toLowerCase()}`;
    variables[key] = (variables[key] ? variables[key] + '\n\n' : '') + entry.content;
  }
  const userMessage = { role: 'user', content: inputText };
  const message = (content) => (content ? [{ role: 'system', content }] : []);
  const messages = composePromptPreset(preset, variables, {
    taskContext: [userMessage],
    chatHistory: [userMessage],
    worldInfoBefore: markerEntries.includes('worldInfoBefore') ? message(wiBefore) : [],
    worldInfoAfter: markerEntries.includes('worldInfoAfter') ? message(wiAfter) : [],
    charDescription: [],
    charPersonality: [],
    scenario: [],
    personaDescription: [],
    dialogueExamples: [],
  }).filter((entry, index, list) => entry !== userMessage || list.indexOf(entry) === index);
  const systemRules = [
    '你是万象酒馆的后台变量处理器，只整理输入中已发生的事实或生成对应模式的结构化结果，不改写角色原设或玩家未确认的决定。',
    '严格遵循 VARIABLE v1 输出结构，唯一一份完整 JSON 仅包裹在 <wanxiang_output> 与 </wanxiang_output> 中，不输出说明或代码围栏。',
    'dungeon 模式：summary 为本趟通关回忆，nextHook 为下一趟伏笔；npcs 只能补全输入给出的占位名；equipment 只能给装备外壳 name/value/flavor，可选 category，不得输出数值、技能、规则或孔位；topics 必须为空；bond 只为输入指定的角色对生成一段完全脱离当前副本/关卡/敌人进度的纯粹日常向羁绊剧情（如酒馆大厅、壁炉边、露台、工坊、午茶、保养装备、散步闲聊，不得写正在进行的副本战斗或当下事件，任何时候翻看都自然成立），对话与旁白总计至少 500 字（建议 550～800 字、8～16 句，使用【旁白】... 与【对白：角色名】... 交替演出）；若输入附带了第4节点 overview 与 goals，则必须在同一次回复的 questSpots 中同时为每处观察点生成可点击调查行动（0..N-1），未附带时 questSpots 留空。',
    'invitation 模式：summary 总结已完成约见，topics 提供 unrelated、两个 weak、strong 后续话题；nextHook、npcs、equipment 必须为空；bond 只为输入指定的角色对生成一段完全脱离当前约见事件进度的纯粹日常向羁绊剧情（如酒馆大厅、壁炉边、露台、工坊、午茶、保养装备、散步闲聊，任何时候翻看都自然成立），对话与旁白总计至少 500 字（建议 550～800 字、8～16 句，使用【旁白】... 与【对白：角色名】... 交替演出）；不得输出 questSpots。',
    'quest 模式：为输入第4节点 overview 中的每处观察点（0..N-1）在 questSpots 中生成对应可点击调查行动，含 index、label（简短标题）、actionPrompt（行动按钮文字）、attr（六维之一）、dcOffset（-2~2，按难易或轻重拉开层次）、successText（80~200字成功Gal正文）、failText（80~200字受挫但留出线索的Gal正文）、clueReveal（一句话线索揭露）及对应 goalId；summary/nextHook/npcs/equipment/topics 必须为空，bond 必须为 null。',
    'dungeon 模式 markedVictory=false 时，summary、nextHook、equipment 必须为空；NPC档案与明确请求的羁绊对话仍可生成。',
    '所有闲置字段按结构填空；dungeon 的 NPC 姓名必须与输入名单完全一致，bond.pair 必须原样返回输入的两个角色 ID。',
  ].join('\n');
  messages.unshift({ role: 'system', content: systemRules });
  const injectedEntries = hasMacro('worldbook')
    ? scan.entries.filter(
        (entry) =>
          entry.position === 7 || entry.extensions?.wanxiang?.generationRule?.endsWith('-output'),
      )
    : scan.entries.filter(
        (entry) => !(entry.position === 0 && ownedBefore) && !(entry.position === 1 && ownedAfter),
      );
  const composed = injectWorldbookMessages(
    messages,
    injectedEntries,
    worldInfo?.settings?.authorNote || '',
  );
  const sampling = {
    ...presetSampling(preset),
    maxTokens: Math.min(profile?.maxTokens || 8192, 12000),
  };
  return finalizeRequest(
    {
      messages: composed,
      sampling,
      transport: {
        format: 'tagged-json',
        tag: 'wanxiang_output',
        presetProcessing,
        presetVariables: { user: '玩家', char: partyNames.join('、') },
      },
      warnings: [
        ...new Set([...presetWarnings, ...presetOutputWarnings(preset), ...scan.warnings]),
      ],
      worldInfo: {
        report: scan.report,
        warnings: scan.warnings,
        usedTokens: scan.usedTokens,
        budget: scan.budget,
        scanDepth: scan.scanDepth,
      },
      ...(input?.mode === 'quest' ? {} : { nextWorldState: scan.nextState }),
    },
    profile,
    countTokens,
    names,
  );
}
export function readVariableResponse(raw, input) {
  const expectedMode = typeof input === 'string' ? input : input?.mode;
  const value = JSON.parse(extractGenerationEnvelope('variable', raw).candidateText);
  checkOutputSchema(value, VARIABLE_OUTPUT_SCHEMA, 'variable');
  if (value.mode !== expectedMode) throw Error('变量返回模式与请求不一致');
  const request = typeof input === 'object' ? input : {};
  const { expectedPair, placeholders, wantsQuest } = validateVariableInput(request);
  if (value.mode === 'quest') {
    if (
      !Array.isArray(value.questSpots) ||
      !value.questSpots.length ||
      value.summary ||
      value.nextHook ||
      value.npcs.length ||
      value.equipment.length ||
      value.topics.unrelated ||
      value.topics.weak.length ||
      value.topics.strong
    ) {
      throw Error('调查变量结果缺少调查项或包含不适用字段');
    }
  } else if (value.mode === 'dungeon') {
    if (wantsQuest) {
      if (!Array.isArray(value.questSpots) || !value.questSpots.length) {
        throw Error('副本变量结果缺少节点4调查内容');
      }
    } else if (value.questSpots?.length) {
      throw Error('副本变量结果不得包含节点4调查项');
    }
    const allowedNames = normalizedNames(placeholders);
    const returnedNames = value.npcs.map((npc) => npc.name.trim());
    if (
      new Set(returnedNames).size !== returnedNames.length ||
      returnedNames.some((name) => !allowedNames.has(name))
    )
      throw Error('变量返回包含输入名单以外或重复的 NPC');
    if (!request.markedVictory && (value.summary || value.nextHook || value.equipment.length))
      throw Error('战败变量结果不得写入通关总结、伏笔或装备');
    if (value.topics.unrelated || value.topics.weak.length || value.topics.strong)
      throw Error('副本变量结果不得包含约见话题');
  } else if (
    value.questSpots?.length ||
    value.nextHook ||
    value.npcs.length ||
    value.equipment.length ||
    !value.topics.unrelated ||
    value.topics.weak.length !== 2 ||
    !value.topics.strong
  ) {
    throw Error('约见变量结果缺少后续话题或包含不适用字段');
  }
  if (expectedPair) {
    if (
      !value.bond ||
      value.bond.pair[0] === value.bond.pair[1] ||
      !expectedPair.every((id) => value.bond.pair.includes(id))
    )
      throw Error('变量返回羁绊角色对与请求不一致');
    value.bond.pair = [...expectedPair];
    if (value.bond.tier !== request.bondCandidate.tier) throw Error('变量返回羁绊等级与请求不一致');
  } else if (value.bond !== null) {
    throw Error('变量返回了请求名单以外的羁绊角色对');
  }
  return value;
}
