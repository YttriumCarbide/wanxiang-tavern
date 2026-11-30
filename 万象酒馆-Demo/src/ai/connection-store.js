import { completionURL, validateApiKey } from './compatible.js';
import { isVertex, vertexURL } from './vertex.js';
import { readServiceAccount, serviceAccountBase } from './vertex-service-account.js';
import { routeSettings } from './anti-route.js';
import { normalizePromptOptions } from './builtin-prompt.js';
const randomUUID = () => crypto.randomUUID();

export const DEFAULT_OUTPUT_TOKENS = 32768;
export const MAX_OUTPUT_TOKENS = 131072;
export const API_KINDS = [
  'character',
  'script',
  'chat',
  'quick-chat',
  'variable',
  'map',
];
const kinds = API_KINDS;
export const connectionKind = (kind) => (kind === 'quick-chat' ? 'chat' : kind);
const publicProfile = ({ apiKey, ...profile }) => ({ ...profile, hasApiKey: !!apiKey });

function sameConnection(left, right) {
  return (
    completionURL(left.baseUrl).href === completionURL(right.baseUrl).href &&
    left.model === right.model &&
    (left.provider || 'auto') === (right.provider || 'auto') &&
    (left.vertexAuth || 'api-key') === (right.vertexAuth || 'api-key')
  );
}

function profileFrom(input, old) {
  completionURL(input.baseUrl);
  const provider = input.provider ?? old.provider ?? 'auto';
  const vertexAuth = input.vertexAuth ?? old.vertexAuth ?? 'api-key';
  if (!['auto', 'openai', 'vertex'].includes(provider)) throw Error('接口协议无效');
  if (!['api-key', 'oauth', 'service-account'].includes(vertexAuth))
    throw Error('Vertex 认证类型无效');
  if (isVertex({ ...input, provider })) vertexURL(input);
  if (typeof input.model !== 'string' || input.model.length > 200) throw Error('模型名称无效');
  const apiKey = input.clearKey
    ? ''
    : typeof input.apiKey === 'string' && input.apiKey.trim()
      ? input.apiKey.trim()
      : (old.vertexAuth || 'api-key') === vertexAuth
        ? old.apiKey
        : '';
  const serviceAccount = vertexAuth === 'service-account' && isVertex({ ...input, provider });
  const account = serviceAccount && apiKey ? readServiceAccount(apiKey) : null;
  if (!serviceAccount) validateApiKey(apiKey);
  const vertexProject = account?.project_id || input.vertexProject || old.vertexProject || '';
  const vertexLocation = input.vertexLocation || old.vertexLocation || 'global';
  if (!['max_tokens', 'max_completion_tokens', 'none'].includes(input.tokenField))
    throw Error('输出长度字段无效');
  const maxTokens = Number(input.maxTokens ?? DEFAULT_OUTPUT_TOKENS);
  if (!Number.isInteger(maxTokens) || maxTokens < 256 || maxTokens > MAX_OUTPUT_TOKENS)
    throw Error(`输出上限需要是256～${MAX_OUTPUT_TOKENS}的整数`);
  const temperature = input.temperature == null ? null : Number(input.temperature);
  if (temperature !== null && (!Number.isFinite(temperature) || temperature < 0 || temperature > 2))
    throw Error('Temperature范围是0～2');
  const promptProcessing = input.promptProcessing ?? old.promptProcessing ?? 'strict';
  if (!['strict', 'merge_tools'].includes(promptProcessing)) throw Error('提示词后处理类型无效');
  const contextSize = Number(input.contextSize ?? old.contextSize ?? 131072);
  if (!Number.isInteger(contextSize) || contextSize < 1024 || contextSize > 2000000)
    throw Error('上下文长度需要是1024～2000000的整数');
  const requestMode = input.requestMode ?? old.requestMode ?? 'local';
  if (!['local', 'browser'].includes(requestMode)) throw Error('连接方式无效');
  const stream = input.stream ?? old.stream ?? false;
  if (typeof stream !== 'boolean') throw Error('流式传输必须是开关');
  return {
    provider,
    vertexAuth,
    vertexProject,
    vertexLocation,
    requestMode,
    sessionId: old.sessionId || randomUUID(),
    contextSize,
    promptProcessing,
    stream,
    baseUrl:
      serviceAccount && vertexProject
        ? serviceAccountBase(vertexProject, vertexLocation)
        : input.baseUrl.trim(),
    model: input.model.trim(),
    apiKey,
    rememberKey: input.rememberKey !== false,
    jsonMode: input.jsonMode === true,
    strictJson: input.strictJson === true,
    temperature,
    maxTokens,
    tokenField: input.tokenField,
  };
}

/** Platform-owned storage holds settings; this store has no network or filesystem dependency. */
export function createConnectionStore({ snapshot = {}, initial = {}, save = async () => {} } = {}) {
  const defaults = {
    provider: 'auto',
    vertexAuth: 'api-key',
    baseUrl: 'https://api.openai.com/v1',
    model: '',
    apiKey: '',
    rememberKey: true,
    jsonMode: false,
    strictJson: false,
    temperature: null,
    maxTokens: DEFAULT_OUTPUT_TOKENS,
    tokenField: 'max_tokens',
    promptProcessing: 'strict',
    contextSize: 131072,
    stream: false,
    requestMode: 'local',
    ...initial,
  };
  const profiles = Object.fromEntries(
    kinds.map((kind) => [
      kind,
      {
        ...defaults,
        sessionId: randomUUID(),
        promptPresetId: `${kind}-default`,
        apiPresetId: null,
      },
    ]),
  );
  let presets = Array.isArray(snapshot.apiPresets) ? structuredClone(snapshot.apiPresets) : [];
  let writes = Promise.resolve();
  let antiRoute = routeSettings(snapshot.antiRoute);
  let promptOptions = normalizePromptOptions(snapshot.promptOptions);
  const legacyVariable = snapshot.profiles?.creation || snapshot.creation;
  const configuredVariable = snapshot.profiles?.variable || snapshot.variable;
  if (legacyVariable && !configuredVariable) {
    profiles.variable = {
      ...profiles.variable,
      ...legacyVariable,
      promptPresetId: String(legacyVariable.promptPresetId || '').startsWith('creation-')
        ? 'variable-default'
        : legacyVariable.promptPresetId || 'variable-default',
    };
  }  for (const kind of kinds) {
    const value = snapshot.profiles?.[kind] || snapshot[kind];
    if (value)
      profiles[kind] = {
        ...profiles[kind],
        ...value,
        promptPresetId: value.promptPresetId || `${kind}-default`,
        apiKey: value.apiKey || defaults.apiKey,
        ...((snapshot.version || 0) < 4 ? { rememberKey: true } : {}),
      };
  }
  if ((snapshot.version || 0) < 5) {
    const legacyChat = snapshot.profiles?.chat || snapshot.chat;
    const legacyQuick = snapshot.profiles?.['quick-chat'] || snapshot['quick-chat'];
    if (!legacyChat?.model && legacyQuick?.model)
      profiles.chat = { ...profiles['quick-chat'], promptPresetId: profiles.chat.promptPresetId };
  }
  const effective = (kind) => ({
    ...profiles[connectionKind(kind)],
    promptPresetId: profiles[kind].promptPresetId,
  });
  for (const kind of ['map', 'variable'])
    if (!profiles[kind].promptPresetId)
      profiles[kind].promptPresetId = profiles.chat.promptPresetId || `${kind}-default`;
  function persist() {
    const stored = (profile) => ({ ...profile, apiKey: profile.rememberKey ? profile.apiKey : '' });
    const value = {
      version: 6,
      antiRoute,
      promptOptions,
      profiles: Object.fromEntries(
        kinds.map((kind) => [
          kind,
          kind === 'quick-chat'
            ? { promptPresetId: profiles[kind].promptPresetId }
            : stored(profiles[kind]),
        ]),
      ),
      apiPresets: presets.map(stored),
    };
    writes = writes.catch(() => {}).then(() => save(value));
    return writes;
  }
  const checkKind = (kind) => {
    if (!kinds.includes(kind)) throw Error('接口类型无效');
  };
  const visible = () =>
    Object.fromEntries(kinds.map((kind) => [kind, publicProfile(effective(kind))]));
  return {
    visible,
    promptOptions: () => ({ ...promptOptions }),
    async savePromptOptions(input) {
      const previous = promptOptions;
      const next = normalizePromptOptions(input);
      promptOptions = next;
      try {
        await persist();
      } catch (failure) {
        if (promptOptions === next) promptOptions = previous;
        throw failure;
      }
      return { ...next };
    },
    routeSettings: () => ({ ...antiRoute }),
    async saveRouteSettings(input) {
      const previous = antiRoute;
      const next = routeSettings(input);
      antiRoute = next;
      try {
        await persist();
      } catch (failure) {
        if (antiRoute === next) antiRoute = previous;
        throw failure;
      }
      return { ...antiRoute };
    },
    get(kind) {
      checkKind(kind);
      return effective(kind);
    },
    listPresets: () => presets.map(publicProfile),
    async saveProfile(input) {
      checkKind(input.kind);
      input = { ...input, kind: connectionKind(input.kind) };
      const old = profiles[input.kind];
      const next = {
        ...profileFrom(input, old),
        promptPresetId: old.promptPresetId,
        apiPresetId: old.apiPresetId,
      };
      profiles[input.kind] = next;
      const presetIndex = presets.findIndex((entry) => entry.id === next.apiPresetId);
      const oldPreset = presets[presetIndex];
      const repairedPreset =
        oldPreset &&
        (!oldPreset.apiKey || oldPreset.rememberKey === false) &&
        next.apiKey &&
        next.rememberKey &&
        sameConnection(oldPreset, next)
          ? { ...oldPreset, apiKey: next.apiKey, rememberKey: true }
          : oldPreset;
      if (repairedPreset !== oldPreset) presets[presetIndex] = repairedPreset;
      try {
        await persist();
      } catch (failure) {
        if (profiles[input.kind] === next) profiles[input.kind] = old;
        if (presets[presetIndex] === repairedPreset && oldPreset) presets[presetIndex] = oldPreset;
        throw Error('连接未能写入此设备，尚未保存。请检查浏览器存储权限或剩余空间。', {
          cause: failure,
        });
      }
      return visible();
    },
    async selectPrompt(kind, id) {
      checkKind(kind);
      profiles[kind].promptPresetId = id;
      await persist();
      return visible();
    },
    async preset(input) {
      checkKind(input.kind);
      input = { ...input, kind: connectionKind(input.kind) };
      if (input.action === 'save') {
        const name = typeof input.name === 'string' ? input.name.trim() : '';
        if (!name || name.length > 60) throw Error('API预设名称需要1～60字');
        const index = presets.findIndex((entry) => entry.id === input.id);
        if (input.id && index < 0) throw Error('API预设不存在');
        if (index < 0 && presets.length >= 100) throw Error('API预设最多100个');
        const current = profiles[input.kind];
        const connection = input.profile ? profileFrom(input.profile, current) : current;
        const {
          promptPresetId: _prompt,
          apiPresetId: _selected,
          ...profile
        } = { ...current, ...connection };
        // Saving a named connection explicitly includes its credential on this machine.
        // The ordinary profile checkbox still controls profiles saved without a preset.
        const entry = {
          ...profile,
          rememberKey: profile.requestMode !== 'browser' || input.profile?.rememberKey !== false,
          id: input.id || `api-${randomUUID()}`,
          name,
        };
        if (index < 0) presets.push(entry);
        else presets[index] = entry;
        profiles[input.kind] = { ...current, ...connection };
        profiles[input.kind].apiPresetId = entry.id;
        profiles[input.kind].rememberKey = entry.rememberKey;
      } else {
        const entry = presets.find((item) => item.id === input.id);
        if (!entry) throw Error('API预设不存在');
        if (input.action === 'apply') {
          const { id, name: _name, ...profile } = entry;
          const current = profiles[input.kind];
          // A redacted copy of the selected preset must not erase its already saved credential.
          const keepKey =
            !profile.apiKey &&
            current.apiKey &&
            current.apiPresetId === id &&
            sameConnection(current, profile);
          profiles[input.kind] = {
            ...profile,
            ...(keepKey ? { apiKey: current.apiKey, rememberKey: current.rememberKey } : {}),
            promptPresetId: profiles[input.kind].promptPresetId,
            apiPresetId: id,
          };
        } else if (input.action === 'delete') {
          presets = presets.filter((item) => item.id !== input.id);
          for (const kind of kinds)
            if (profiles[kind].apiPresetId === input.id) profiles[kind].apiPresetId = null;
        } else throw Error('API预设操作无效');
      }
      await persist();
      return { profiles: visible(), presets: presets.map(publicProfile) };
    },
  };
}
