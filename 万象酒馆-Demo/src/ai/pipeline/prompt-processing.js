import { mergeMessages } from '../../../vendor/sillytavern/merge-messages.mjs';
import { requestTokenReport } from './request-tokens.js';
import { outputToolRequest } from '../preset-output.js';
import { miaosaiyaFinalRequest, miaosaiyaPromptMessages } from '../miaosaiya-processing.js';
import { prepareRouteMessages } from '../anti-route.js';
import {
  processPresetMessages,
  prepareKeminiTransport,
  presetStopStrings,
} from './preset-processing.js';

/** Use the upstream SillyTavern implementation for both supported processing modes. */
export function processPrompt(messages, mode = 'merge_tools', names = []) {
  if (mode === 'none') return structuredClone(messages);
  if (!['strict', 'merge_tools'].includes(mode)) throw Error('提示词后处理类型无效');
  return mergeMessages(
    structuredClone(messages),
    {
      charName: names.join('、'),
      userName: '玩家',
      groupNames: names,
      startsWithGroupName: (text) => names.some((name) => text.startsWith(`${name}: `)),
    },
    { strict: mode === 'strict', placeholders: mode === 'strict', tools: mode === 'merge_tools' },
  );
}

export function finalizeRequest(prepared, profile, countTokens, names = []) {
  const sampling = { ...prepared.sampling };
  if (
    profile.antiRoute?.enabled &&
    !profile.antiRoute.safe &&
    profile.antiRoute.thinking &&
    !sampling.reasoning_effort
  )
    sampling.reasoning_effort = 'high';
  const maxOutput = profile.tokenField === 'none' ? 0 : (sampling.maxTokens ?? profile.maxTokens);
  const mode = prepared.transport?.promptProcessing || profile.promptProcessing || 'merge_tools';
  const processed = processPresetMessages(
    miaosaiyaPromptMessages(prepared.messages, prepared.transport?.presetProcessing),
    prepared.transport?.presetProcessing,
    prepared.transport?.presetVariables,
  );
  const kemini = prepareKeminiTransport(
    processPrompt(processed.messages, mode, names),
    prepared.transport?.presetProcessing,
    Boolean(prepared.transport?.outputTool),
  );
  const final = miaosaiyaFinalRequest(kemini.messages, prepared.transport?.presetProcessing);
  const { messages, entropy } = profile.antiRoute
    ? prepareRouteMessages(final.messages, profile.antiRoute, {
        kind: profile.routeKind,
        session: [profile.sessionId, profile.model, profile.routeKind].join(':'),
      })
    : { messages: final.messages, entropy: false };
  const generationBoundary = messages.findLastIndex((message) =>
    message.content.includes('【数据生成输出边界】'),
  );
  const dynamicSchema =
    generationBoundary < 0
      ? messages.findLastIndex((message) =>
          /【固定输出协议 \/ (?:CHARACTER|SCRIPT|MAP|VARIABLE) v\d+】|(?:CHARACTER|SCRIPT|MAP|VARIABLE) v\d+ JSON Schema|本次(?:动态)?JSON Schema/.test(
            message.content,
          ),
        )
      : -1;
  const finalInstruction = generationBoundary >= 0 ? generationBoundary : dynamicSchema;
  if (finalInstruction >= 0 && finalInstruction !== messages.length - 1) {
    const [instruction] = messages.splice(finalInstruction, 1);
    messages.push(instruction);
  }
  const outputTool = kemini.outputTool || prepared.transport?.outputTool;
  const tokens = requestTokenReport(
    messages,
    countTokens,
    null,
    maxOutput,
    outputToolRequest(outputTool, final.contextTool),
  );
  const contextSize = sampling.contextSize ?? profile.contextSize ?? 131072;
  if (tokens.totalBudgetEstimate > contextSize)
    throw Error(
      `请求需要约${tokens.totalBudgetEstimate} TK，超过上下文${contextSize}；请减少上下文或回复上限`,
    );
  return {
    ...prepared,
    sampling,
    messages,
    tokens,
    transport: {
      ...prepared.transport,
      promptProcessing: mode,
      routeEntropy: entropy,
      stream: sampling.stream ?? profile.stream ?? false,
      contextSize,
      ...(outputTool ? { outputTool } : {}),
      ...(final.contextTool ? { contextTool: final.contextTool } : {}),
      processingStatus: {
        ...processed.status,
        ...kemini.status,
        ...final.status,
        ...(prepared.transport?.presetProcessing?.compatibility
          ? { compatibility: prepared.transport.presetProcessing.compatibility }
          : {}),
      },
      stop: presetStopStrings(prepared.transport?.presetProcessing),
    },
  };
}
