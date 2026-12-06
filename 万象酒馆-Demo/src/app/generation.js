import { createGenerationSettingsView } from './generation-settings-view.js';
import { explorationSpec } from '../exploration.js';
import { isQuestRecruit } from '../summoning.js';
import { needsContinuationWorld } from '../continuation-world.js';
import {
  validateServiceAccount,
  readServiceAccount,
  serviceAccountBase,
} from '../ai/vertex-service-account.js';
import { DEFINITIONS } from '../data.js';
import { routeKey } from '../worlds.js';
import { resolveNodeActs } from '../adventure/definition.js';
import { nextArcPhase } from '../story-arc.js';
import { adventureTestScript } from '../content/generation-mode.js';
import {
  RETIRED_OFFICIAL_DRAFT_IDS,
  cleanLibraryCharacters,
  isRetiredCampaignCharacter,
} from '../ai/character-cleanup.js';
import { relevantArchives } from '../archives.js';
import {
  GENERATION_OPTIONS_KEY,
  restoreGenerationOptions,
  generationEnabled,
  isInvitationModeLocked,
  isNodeModeLocked,
  node2PlayMode,
  node4PlayMode,
  normalizePlayMode,
  quickTestOverlordsEnabled,
} from '../generation-options.js';
import { defaultProtagonist } from '../content/qingyuan.js';
import { storeBondStory } from '../bond-stories.js';

import { newBattle, preview } from '../engine.js';
import { compileRoster, purgeLegacyRuinsProgress, restoreLibrary } from '../ai/library.js';
import {
  normalizeCharacter,
  normalizeScript,
  settingOnly,
  characterWorldbook,
} from '../ai/contracts.js';

import { html } from '../shared/html.js';
import { escapeText } from '../ui.js';
import { query as $ } from './dom.js';
import { createStoryFeed } from './story.js';
import { recollectionScript } from '../recollections.js';
import { currentEncounterSpec } from '../expedition.js';
import { ENCOUNTER_COUNT } from '../content/journey-rules.js';
import { createModelPicker } from './model-picker.js';
import { createAiPresetEditor } from './ai-presets.js';
import { createGenerationDiagnostics } from './generation-diagnostics.js';
import { createWorldbookEditor } from './worldbook-editor.js';
import { syncSummaryWorldbook, syncArchivedNpcEntries } from '../ai/journey-memory-worldbook.js';
import { characterEntryCategory, syncCharacterWorldEntries } from '../ai/worldbook.js';
import { characterSheet } from './character-sheet.js';
import { scriptRepetitionWarnings } from '../ai/script-prose.js';
import { applyGeneratedReset, restoreGeneratedRecovery } from './generated-reset.js';
import { completeExploration } from '../exploration.js';
import { REGIONS } from '../content/regions.js';
import { assignParty, firstCompanion, learning } from '../campaign.js';
import {
  archiveTavernPrelude,
  gameTime,
  isTestScriptRecord,
  memoryHistory,
  tavernPrelude,
} from '../memory.js';
import { prepareEntryLesson } from '../companion-events.js';
import { rearUnlocked } from '../formation-access.js';
import { npcSummonStatus } from '../summoning.js';
import { setGenerationLoadingVisible } from '../shared/scene-loading.js';
import { GAME_LIBRARY_KEY as libraryKey } from '../storage/checkpoint.js';
import { GROWTH_REVISION, restoreGrowth } from '../growth.js';

export function createGeneration(context) {
  const storage = context.storage || localStorage;
  const { session, events, departure } = context;
  const requests = new Map();
  let equipmentPreparation = null,
    profiles = null,
    pendingPortal = null,
    pendingSummon = null,
    summoned = null,
    editedLore = null;
  try {
    if (!storage.getItem(libraryKey)) storage.setItem('wanxiang.creation-pending.v1', 'true');
    session.runtime.needsStart = storage.getItem('wanxiang.creation-pending.v1') === 'true';
    if (!context.apiClient.staticMode) applyGeneratedReset(storage);
    const rawSaved = JSON.parse(storage.getItem(libraryKey));
    session.ai.library = restoreLibrary(rawSaved);
    const strippedRetired =
      Boolean(rawSaved?.campaign) &&
      Array.isArray(rawSaved?.characters) &&
      rawSaved.characters.length !== session.ai.library.characters.length;
    const migratedGrowth =
      Array.isArray(rawSaved?.characters) &&
      rawSaved.characters.some((entry) => entry?.growth?.revision !== GROWTH_REVISION);
    if (purgeLegacyRuinsProgress(session.ai.library) || strippedRetired || migratedGrowth)
      storage.setItem(libraryKey, JSON.stringify(session.ai.library));
  } catch {
    /* Retain the seeded official pool. */
  }
  const library = () => session.ai.library;
  const {
    renderDeveloperOptions,
    render,
    changeLayoutPreference,
    setTab,
    renderTransport,
    renderCredentialRetention,
    renderProvider,
  } = createGenerationSettingsView({
    context,
    library,
    storage,
    getPendingPortal: () => pendingPortal,
    getGenerationBusy: () => [...requests.keys()].some((key) => key !== 'background-script'),
  });

  renderDeveloperOptions();
  function setOption(key, value) {
    const optionKey = ['quickTest', 'quickTestApep'].includes(key) ? 'quickTestOverlords' : key;
    const isNodeMode = ['node2PlayMode', 'node4PlayMode', 'invitationPlayMode'].includes(optionKey);
    const isLocked =
      optionKey === 'invitationPlayMode'
        ? isInvitationModeLocked(session)
        : isNodeMode && isNodeModeLocked(session);
    if (isLocked) {
      renderDeveloperOptions();
      status('当前已有剧本正在生成、已筹备或进行中，进入剧本后不可更换节点游玩方式。');
      return false;
    }
    const next = restoreGenerationOptions({
      ...session.ai.generationOptions,
      [optionKey]: isNodeMode ? normalizePlayMode(value) : Boolean(value),
    });
    try {
      storage.setItem(GENERATION_OPTIONS_KEY, JSON.stringify(next));
    } catch {
      renderDeveloperOptions();
      status('浏览器无法保存选项，请检查本地存储空间。');
      return false;
    }
    session.ai.generationOptions = next;
    renderDeveloperOptions();
    context.onboarding?.generationModeChanged();
    context.onboarding?.refresh();
    context.shell.syncInnVisitors();
    status(isNodeMode ? '节点游玩方式已保存。' : '游戏选项已保存。');
    return true;
  }
  for (const checkbox of document.querySelectorAll('[data-generation-option]')) {
    const key = checkbox.dataset.generationOption;
    checkbox.checked = session.ai.generationOptions[key];
    events.on(checkbox, 'change', () => {
      if (!setOption(key, checkbox.checked)) {
        checkbox.checked = session.ai.generationOptions[key];
      }
    });
  }
  for (const control of document.querySelectorAll('[data-node-play-mode]')) {
    const key = control.dataset.nodePlayMode;
    events.on(control, 'click', (event) => {
      const btn = event.target.closest('[data-mode-value]');
      if (!btn || btn.disabled) return;
      const nextMode = btn.dataset.modeValue;
      if (normalizePlayMode(session.ai.generationOptions[key]) === nextMode) return;
      setOption(key, nextMode);
    });
  }
  const party = () =>
    library()
      .party.filter(Boolean)
      .map((id) => library().characters.find((entry) => entry.id === id));
  function status(text) {
    $('#ai-status').textContent = text;
  }
  /** @param {{ refresh?: boolean }} [options] */
  function save(options) {
    if (options?.refresh !== false) {
      context.summoning?.refresh();
      context.shell.syncInnVisitors();
    }
    try {
      syncSummaryWorldbook(library());
      if (context.checkpoint) context.checkpoint.saveLibrary();
      else storage.setItem(libraryKey, JSON.stringify(library()));
      context.saves?.autoSave?.('游戏进度保存');
      return true;
    } catch {
      status('浏览器存储空间不足，请导出世界书后整理');
      return false;
    }
  }
  const story = createStoryFeed(session, save, context.gal, context.chapterTheater);
  function installRoster() {
    session.battle.state = newBattle(undefined, compileRoster(library()));
    session.battle.forecast = preview(session.battle.state, []);
  }
  installRoster();
  const api = (path, data, signal, options = {}) =>
    context.apiClient.request(path, data, { ...options, signal });
  let worldbookQueue = Promise.resolve();
  function queueWorldbookTask(task, owner = library()) {
    const isCurrent = () => !session.runtime.disposed && library() === owner;
    const result = worldbookQueue.then(() => (isCurrent() ? task(isCurrent) : undefined));
    // Advance the queue even when the caller must report a failed request.
    worldbookQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  function syncWorldbookCharacters() {
    const owner = library();
    return queueWorldbookTask(async (isCurrent) => {
      const response = await api('worldbooks/tavern-world');
      if (!isCurrent() || !response?.book?.entries) return;
      const book = response.book;
      const retired = new Set(book.extensions?.wanxiang?.characterCleanup?.removedIds || []);
      let campaignPurged = false;
      if (owner.campaign) {
        const dropped = new Set(
          owner.characters
            .filter((char) => isRetiredCampaignCharacter(char, owner.campaign.protagonistId))
            .map((char) => char.id),
        );
        if (dropped.size) {
          owner.characters = owner.characters.filter((char) => !dropped.has(char.id));
          owner.party = owner.party.map((id) => (dropped.has(id) ? null : id));
          for (const id of dropped) delete owner.relationships[id];
          owner.prepared = null;
          campaignPurged = true;
        }
      }
      if (cleanLibraryCharacters(owner, retired) || campaignPurged) {
        save();
        if (session.runtime.mode === 'inn') {
          installRoster();
          context.shell?.renderParty();
          render();
        }
      }
      let dirty = false;
      const draftSet = new Set(RETIRED_OFFICIAL_DRAFT_IDS);
      if (owner.campaign) {
        for (const [uid, entry] of Object.entries(book.entries)) {
          const cid = entry?.extensions?.wanxiang?.characterId;
          if (cid && draftSet.has(cid)) {
            delete book.entries[uid];
            dirty = true;
          }
        }
        const existingRemoved = book.extensions?.wanxiang?.characterCleanup?.removedIds || [];
        if (RETIRED_OFFICIAL_DRAFT_IDS.some((id) => !existingRemoved.includes(id))) {
          book.extensions = {
            ...book.extensions,
            wanxiang: {
              ...book.extensions?.wanxiang,
              characterCleanup: {
                ...book.extensions?.wanxiang?.characterCleanup,
                removedIds: [...new Set([...existingRemoved, ...RETIRED_OFFICIAL_DRAFT_IDS])],
              },
            },
          };
          dirty = true;
        }
      }
      const synced = syncCharacterWorldEntries(book, owner, { retiredIds: retired });
      if (synced.dirty) dirty = true;
      if (synced.libraryDirty) save();
      if (syncArchivedNpcEntries(book, owner.archives?.npcs)) {
        dirty = true;
      }
      if (dirty) {
        await api('worldbooks/save', { id: 'tavern-world', book });
      }
    }, owner).catch((failure) => {
      if (!session.runtime.disposed && library() === owner) status(failure.message);
    });
  }
  void syncWorldbookCharacters();

  function showBook(value) {
    if (!value) return;
    $('#ai-lore-editor').hidden = !value.combat;
    $('#ai-preview').hidden = !!value.combat;
    if (value.combat) {
      editedLore = value.id;
      $('#ai-preview').textContent = characterWorldbook(value);
      $('#ai-lore-text').value = characterWorldbook(value);
      $('#ai-lore-tags').value = JSON.stringify(value.setting.tags || []);
    } else {
      const records = library().history.filter((item) => item.title === value.title);
      $('#ai-preview').textContent = [
        value.title,
        value.setting,
        ...records.flatMap((record) => record.lines.map((line) => `${line.speaker}：${line.text}`)),
      ].join('\n\n');
    }
  }

  events.on($('#ai-rememberKey'), 'change', renderCredentialRetention);
  events.on($('#ai-requestMode'), 'change', renderCredentialRetention);
  events.on($('#ai-requestMode'), 'change', renderTransport);

  events.on($('#ai-provider'), 'change', () => {
    if (
      $('#ai-provider').value === 'vertex' &&
      $('#ai-baseUrl').value === 'https://api.openai.com/v1'
    )
      $('#ai-baseUrl').value = 'https://aiplatform.googleapis.com/v1';
    if ($('#ai-provider').value === 'vertex') $('#ai-vertexAuth').value = 'service-account';
    renderProvider();
  });
  events.on($('#ai-baseUrl'), 'input', renderProvider);
  events.on($('#ai-vertexAuth'), 'change', renderProvider);
  events.on($('#ai-service-import'), 'click', () => $('#ai-service-file').click());
  events.on($('#ai-service-file'), 'change', async () => {
    const file = $('#ai-service-file').files[0];
    if (!file) return;
    if (file.size > 20000) {
      $('#ai-service-status').textContent = 'JSON 文件过大';
      return;
    }
    $('#ai-service-account').value = await file.text();
    $('#ai-service-file').value = '';
    $('#ai-service-validate').click();
  });
  events.on($('#ai-service-validate'), 'click', async () => {
    try {
      const account = await validateServiceAccount($('#ai-service-account').value);
      $('#ai-baseUrl').value = serviceAccountBase(
        account.project,
        $('#ai-vertexLocation').value.trim() || 'global',
      );
      $('#ai-service-status').textContent = `JSON 有效 · 项目 ${account.project} · 保存连接后生效`;
    } catch (failure) {
      $('#ai-service-status').textContent = failure.message;
    }
  });
  function fillProfile() {
    const profile = profiles?.[$('#ai-kind').value];
    if (!profile) return;
    for (const key of [
      'baseUrl',
      'provider',
      'vertexAuth',
      'model',
      'maxTokens',
      'contextSize',
      'tokenField',
      'promptProcessing',
      'requestMode',
    ])
      $(`#ai-${key}`).value = String(profile[key] ?? (key === 'requestMode' ? 'local' : ''));
    renderTransport();
    renderProvider();
    modelPicker.clear();
    for (const key of ['jsonMode', 'rememberKey']) $(`#ai-${key}`).checked = profile[key];
    renderCredentialRetention();
    $('#ai-jsonMode').disabled = false;
    $('#ai-key').value = '';
    $('#ai-service-account').value = '';
    $('#ai-service-account').placeholder = profile.hasApiKey
      ? '已配置服务账号；留空保持，不回显私钥'
      : '粘贴完整服务账号 JSON';
    $('#ai-vertexLocation').value = profile.vertexLocation || 'global';
    $('#ai-service-status').textContent = profile.vertexProject
      ? `项目 ${profile.vertexProject}`
      : '';
    $('#ai-key').placeholder =
      profile.requestMode === 'browser'
        ? context.apiClient.hasCredential($('#ai-kind').value, profile)
          ? context.apiClient.staticMode && profile.rememberKey
            ? '已在此设备记住；留空保持'
            : '本页已输入，留空保持；刷新后清除'
          : '请重新输入直连密钥；不会读取本机保存的Key'
        : profile.hasApiKey
          ? '已配置，留空保持；不回显密钥'
          : '本地免密模型可留空';
    $('#ai-clear-key').checked = false;
    $('#ai-strictJson').checked = profile.strictJson === true;
    $('#ai-strictJson').disabled = false;
    presetEditor.syncProfile();
  }
  async function open(notice = '', kind) {
    if (!['inn', 'event', 'battle'].includes(session.runtime.mode)) return;
    if ($('#destination-dialog')?.open) $('#destination-dialog').close();
    render();
    setTab('settings');
    context.gal?.suspendForModal($('#ai-dialog'));
    if (!$('#ai-dialog').open) $('#ai-dialog').showModal();
    const controls = [
      ...document.querySelectorAll(
        '[data-ai-page="settings"] input, [data-ai-page="settings"] select, [data-ai-page="settings"] button',
      ),
    ].map((element) => ({ element, disabled: element.disabled }));
    for (const { element } of controls) element.disabled = true;
    status('正在读取连接设置…');
    try {
      profiles = await api('config');
      if (kind) $('#ai-kind').value = kind === 'quick-chat' ? 'chat' : kind;
      await presetEditor.refresh();
      fillProfile();
      status(typeof notice === 'string' ? notice : '');
    } catch (failure) {
      status(failure.message);
    } finally {
      for (const { element, disabled } of controls) element.disabled = disabled;
      renderTransport();
    }
  }
  function captureProfile() {
    const data = {
      kind: $('#ai-kind').value,
      apiKey: $('#ai-key').value,
      clearKey: $('#ai-clear-key').checked,
    };
    for (const key of [
      'baseUrl',
      'model',
      'tokenField',
      'promptProcessing',
      'requestMode',
      'provider',
      'vertexAuth',
    ])
      data[key] = $(`#ai-${key}`).value;
    data.maxTokens = Number($('#ai-maxTokens').value);
    data.contextSize = Number($('#ai-contextSize').value);
    data.temperature = profiles?.[data.kind]?.temperature ?? null;
    for (const key of ['jsonMode', 'rememberKey', 'strictJson'])
      data[key] = $(`#ai-${key}`).checked;
    if (data.vertexAuth === 'service-account' && !$('#ai-service-account-fields').hidden) {
      data.apiKey = $('#ai-service-account').value.trim();
      data.vertexLocation = $('#ai-vertexLocation').value.trim() || 'global';
      data.vertexProject = data.apiKey
        ? readServiceAccount(data.apiKey).project_id
        : profiles?.[data.kind]?.vertexProject || '';
      if (data.vertexProject)
        data.baseUrl = serviceAccountBase(data.vertexProject, data.vertexLocation);
    }
    if (data.requestMode === 'browser' && !context.apiClient.staticMode) {
      if (data.clearKey || data.apiKey.trim())
        context.apiClient.setCredential(data.kind, data, data.clearKey ? '' : data.apiKey.trim());
      data.apiKey = '';
      data.rememberKey = false;
    }
    return data;
  }
  async function saveProfile() {
    const pendingName = $('#api-preset-name').value;
    profiles = await api('config', captureProfile());
    fillProfile();
    $('#api-preset-name').value = pendingName;
    status(
      profiles[$('#ai-kind').value].requestMode === 'browser' &&
        !profiles[$('#ai-kind').value].rememberKey
        ? '当前连接仅本次有效，密钥没有写入设备。点击“长期保存此连接”可在重启后继续使用。'
        : '当前连接已保存到此设备，更新或正常重启后可继续使用；普通备份不包含密钥。',
    );
  }
  function ready(profile, kind) {
    if (!profile?.model?.trim()) return false;
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(profile.baseUrl).hostname);
    return (
      local ||
      (profile.requestMode === 'browser'
        ? context.apiClient.hasCredential(kind, profile)
        : profile.hasApiKey)
    );
  }
  function scriptInput({
    node: selectedNode = session.journey.selectedNode,
    partyIds = null,
  } = {}) {
    const node = selectedNode;
    const route = node ? library().exploration[routeKey(node)] : null;
    return {
      tavernPrelude: tavernPrelude(library()),
      journeyContinuationIds: (route?.history || [])
        .slice(-3)
        .map(({ runId }) => `dungeon:${runId}`),
      visitId: crypto.randomUUID(),
      storyArc: {
        phase: nextArcPhase(
          library()
            .history.filter((record) => record.complete && (!node || record.map === routeKey(node)))
            .at(-1)?.nextHook,
        ),
      },
      archiveContext: relevantArchives(
        library(),
        [
          $('#ai-script-brief').value,
          session.ai.scriptGuidance,
          node?.continuation,
          ...library()
            .tavernChat.slice(-6)
            .map((item) => item.content),
        ]
          .filter(Boolean)
          .join('\n'),
        node ? routeKey(node) : 'ruins',
      ),
      previousStories: library()
        .scripts.filter(
          (book) => !node || (book.exploration && routeKey(book.exploration) === routeKey(node)),
        )
        .slice(-3)
        .map((book) => ({ title: book.title })),
      brief:
        $('#ai-script-brief').value.trim() ||
        '让故事随旅程逐渐推进，并留下伏笔。文风、视角、节奏与描写方式沿用当前预设。',
      playerIntent: session.ai.scriptGuidance,
      boss: node
        ? explorationSpec(node, 4).enemyIds.find(
            (id) => (node.world?.enemyDefinitions[id] || DEFINITIONS[id])?.boss,
          ) || REGIONS[node.map].boss
        : session.journey.bossChoice,
      ...(node && node.kind === 'story' ? { storyNode: true } : {}),
      ...(node && (node.kind === 'story' || Array.isArray(node.acts))
        ? { acts: resolveNodeActs(node) }
        : {}),
      ...(node
        ? {
            enemyPool: (
              node.world?.enemyIds || [...REGIONS[node.map].enemies, REGIONS[node.map].boss]
            ).map((id) => node.world?.enemyDefinitions[id] || DEFINITIONS[id]),
          }
        : {}),
      chapter: route ? route.completed + 1 : library().chapter,
      adventureVersion: 1,
      node2Mode: node2PlayMode(session.ai.generationOptions),
      node4Mode: node4PlayMode(session.ai.generationOptions),
      ownedEmblems: [...(library().emblems || [])],
      party: (
        partyIds ||
        session.ai.storyCastIds ||
        (library().storyParty?.length ? library().storyParty : null) ||
        party().map(({ id }) => id)
      )
        .map((id) => library().characters.find((member) => member.id === id))
        .filter(Boolean)
        .slice(0, 6)
        .map(settingOnly),
      protagonistId: library().campaign?.protagonistId || null,
      ...(node ? { exploration: structuredClone(node) } : {}),
      history: memoryHistory(
        library(),
        (route?.history || []).map((record) =>
          library().history.some((entry) => entry.runId === record.runId && entry.complete)
            ? { ...record, runId: null, confirmedEvents: [] }
            : record,
        ),
      ),
    };
  }
  function inputFor(kind) {
    if (['chat', 'quick-chat'].includes(kind)) return context.chat.input(kind, '你好。');
    if (kind === 'map') return { brief: '预览一座漂浮在云海裂隙间的旧时钟塔世界。' };
    return kind === 'character'
      ? {
          brief:
            $('#ai-character-brief').value.trim() ||
            '召唤一位有鲜明身份与性格的异界冒险者，按设定集文体输出，普攻、技能动作和机械效果互相对应，不生成奥义。',
          rollId: (session.ai.characterRollId ||= crypto.randomUUID()),
          existing: library().characters.map((entry) => ({
            name: entry.setting.name,
          })),
          protagonist: (() => {
            const protagonist = library().characters.find(
              (entry) => entry.id === library().campaign?.protagonistId,
            );
            return protagonist ? settingOnly(protagonist) : null;
          })(),
        }
      : scriptInput();
  }
  const diagnostics = createGenerationDiagnostics({
    session,
    events,
    api,
    accept,
    toast: (message) => context.shell.toast(message),
    onRetry: retryGeneration,
  });
  const worldEditor = createWorldbookEditor({
    session,
    events,
    api(path, data) {
      return path.startsWith('worldbooks/')
        ? queueWorldbookTask(() => api(path, data))
        : api(path, data);
    },
    inputFor,
    savePrivate: save,
    onSaved(book) {
      let updated = false;
      const activeProtagonistId = library().campaign?.protagonistId || null;
      for (const entry of Object.values(book?.entries || {})) {
        const category = characterEntryCategory(entry);
        if (!category) continue;
        if (category === 'protagonist' && entry.disable) continue;
        const name = entry.comment.replace(/^[^：:]*[：:]/u, '').trim();
        const member = library().characters.find((c) => {
          if (category === 'protagonist' && activeProtagonistId && c.id !== activeProtagonistId) {
            return false;
          }
          return c.setting?.name === name || entry.extensions?.wanxiang?.characterId === c.id;
        });
        if (member && entry.content && member.setting.worldbook !== entry.content) {
          member.setting.worldbook = entry.content;
          member.setting.edited = true;
          updated = true;
        }
      }
      if (updated) {
        library().prepared = null;
        save();
        render();
      }
    },
  });
  async function accept(kind, generated, input, arrivalDialogue, background = false) {
    const entry =
      kind === 'character'
        ? normalizeCharacter(
            {
              schemaVersion: 2,
              setting: generated.setting,
              ...(generated.dcAttrs ? { dcAttrs: generated.dcAttrs } : {}),
              ...(generated.levelUpLines ? { levelUpLines: generated.levelUpLines } : {}),
              data: { ...generated.combat, archetype: generated.archetype },
            },
            generated.id,
          )
        : {
            ...normalizeScript(
              generated,
              generated.id,
              input.party.map((item) => item.id),
              {
                map: input.exploration?.map ?? null,
                acts: input.storyNode || Array.isArray(input.acts) ? resolveNodeActs(input) : null,
                storyNode: Boolean(input.storyNode || input.exploration?.kind === 'story'),
              },
            ),
            nodeModes: {
              node2: input.node2Mode === 'old' ? 'old' : 'new',
              node4: input.node4Mode === 'old' ? 'old' : 'new',
            },
            generationInput: structuredClone(input),
            party: input.party,
            ...(generated.reservationSteps ? { reservationSteps: generated.reservationSteps } : {}),
            boss: input.boss,
            chapter: input.chapter,
            ...(input.exploration ? { exploration: structuredClone(input.exploration) } : {}),
          };
    if (generated.growth) entry.growth = structuredClone(generated.growth);
    if (kind === 'character') {
      entry.growth = restoreGrowth(entry.growth, entry.id, entry.combat);
    }
    if (generated.display) entry.display = generated.display;
    if (kind === 'character' && input.purpose === 'protagonist') {
      entry.combat.limit = 2;
      context.onboarding.review(entry);
      return;
    }
    if (kind === 'character') {
      const npc =
        input.purpose === 'npc'
          ? library().archives.npcs.find((npc) => npc.id === input.npc?.id)
          : null;
      if (input.purpose === 'npc' && (!npc || npc.name !== entry.setting.name))
        throw Error('该NPC归档已变化，未消耗契约');
      await recruit(entry, arrivalDialogue, npc?.id);
      session.ai.characterRollId = null;
    } else {
      const priorLength = library().scripts.length;
      const priorPrepared = library().prepared;
      library().scripts.push(entry);
      library().prepared = entry.id;
      if (!save()) {
        library().scripts.length = priorLength;
        library().prepared = priorPrepared;
        throw Error('主剧本未保存，请整理浏览器存储空间后重试。');
      }
      if (background) {
        context.shell.toast('主剧本已就绪 · 可随时出发。');
        return entry;
      }
      const equipment = equipmentPreparation || departure.equip();
      equipmentPreparation = null;
      equipment.ready();
      if ((await equipment.completion) && !session.runtime.disposed)
        await context.journey.startBattle();
    }
  }
  async function recruit(entry, arrivalDialogue, npcId) {
    const testingOfficial =
      entry.source === 'official' && session.ai.generationOptions.developerMode;
    if (!testingOfficial && isQuestRecruit(library(), entry.setting.name))
      throw Error('此角色通过任务招募');
    if (library().characters.length >= 100) throw Error('角色池已满（100名）');
    if (library().characters.some((member) => member.id === entry.id))
      throw Error('这个角色已经加入酒馆');
    if (!(library().inventory.summonContracts > 0)) throw Error('需要一份召唤契约');
    const prior = {
      contracts: library().inventory.summonContracts,
      npcs: library().archives.npcs,
      refined: [...library().refinedNpcs],
      bondStories: structuredClone(library().bondStories || []),
    };
    library().inventory.summonContracts--;
    library().characters.push(entry);
    const protagonistId = library().campaign?.protagonistId;
    const authoredBond = entry.setting.protagonistBond;
    if (protagonistId && authoredBond) {
      storeBondStory(library(), {
        pair: [protagonistId, entry.id],
        tier: 'C',
        title: authoredBond.title,
        lines: authoredBond.lines.map(
          ({ speaker, text }) => `【对白：${speaker === 'player' ? 'user' : entry.id}】${text}`,
        ),
      });
    }
    if (npcId) library().archives.npcs = library().archives.npcs.filter((npc) => npc.id !== npcId);
    if (npcId) library().refinedNpcs.push(entry.setting.name);
    if (!save()) {
      library().inventory.summonContracts = prior.contracts;
      library().characters.pop();
      library().archives.npcs = prior.npcs;
      library().refinedNpcs = prior.refined;
      library().bondStories = prior.bondStories;
      throw Error('角色未保存，已保留契约与NPC归档。请先整理浏览器存储空间。');
    }
    summoned = entry;
    context.shell?.renderParty?.();
    context.ledger?.sync?.();
    $('#summoned-name').textContent = `${entry.setting.name} · 来客档案`;
    $('#summoned-lore').innerHTML = characterSheet(entry);
    $('#summoned-dialog').showModal();
    const greet = () => context.companionEvents?.arrival(entry, arrivalDialogue);
    $('#summoned-dialog').addEventListener('close', greet, { once: true });
    await syncWorldbookCharacters();
  }
  async function job(kind, override, { signal } = {}) {
    const background = Boolean(signal);
    const requestKey = background ? 'background-script' : kind;
    if (requests.has(requestKey)) throw Error('同类生成任务正在进行');
    context.ledger?.sync();
    const controller = new AbortController();
    requests.set(requestKey, controller);
    const abort = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    if (!background) {
      $('#generation-title').textContent =
        kind === 'character' ? '正在召唤异界来客' : '正在编织本章故事';
      $('#generation-description').textContent =
        kind === 'character'
          ? '青色门扉泛起涟漪，一段新的来历正在浮现…'
          : '同行者跨越界门前，旅程的第一章正在展开…';
      setGenerationLoadingVisible($('#generation-progress'), false);
      render();
    }
    const input = override || inputFor(kind);
    try {
      const result = await api(`generate/${kind}`, input, controller.signal, { background });
      if (session.runtime.disposed) throw Error('页面已关闭');
      if (kind === 'script' && result.diagnostic) {
        result.diagnostic.warnings = [
          ...(result.diagnostic.warnings || []),
          ...scriptRepetitionWarnings(result.entry, library().scripts),
        ];
      }
      if (result.diagnostic) diagnostics.record(result.diagnostic, input, true);
      return { entry: result.entry, input, arrivalDialogue: result.arrivalDialogue };
    } catch (failure) {
      if (!session.runtime.disposed && failure.diagnostic)
        diagnostics.record(failure.diagnostic, input);
      throw failure;
    } finally {
      if (!background) session.ai.departureParty = null;
      signal?.removeEventListener('abort', abort);
      if (requests.get(requestKey) === controller) requests.delete(requestKey);
      if (!background && !session.runtime.disposed) {
        setGenerationLoadingVisible($('#generation-progress'), false);
        render();
        context.ledger?.sync();
      }
    }
  }
  function updateParty(index, id) {
    try {
      if (session.ai.formationLocked) throw Error('本场编队已确认，整备只能调整装备');
      if (session.ai.departureParty && (!id || !session.ai.departureParty.includes(id)))
        throw Error('剧本生成期间只能交换出发角色的站位');
      assignParty(library(), index, id || null);
    } catch (failure) {
      context.shell.toast(failure.message);
      return;
    }
    save();
    installRoster();
    context.shell.renderParty();
    render();
  }
  async function portal(kind, summonInput = null) {
    if (session.runtime.mode !== 'inn' || session.runtime.disposed) return;
    if (session.runtime.needsStart) return context.onboarding.open();
    if (kind === 'script') {
      const selected = session.journey.selectedNode;
      if (preparedFor(selected)) return departPrepared();
      if (noticePendingReservation(selected)) return;
    }
    if (context.onboarding && !context.onboarding.allowPortal(kind, { entering: true })) return;
    const quickBattle =
      kind === 'script' &&
      session.journey.selectedNode?.quickTestBoss &&
      quickTestOverlordsEnabled(session.ai.generationOptions);

    try {
      if (kind === 'character' && summonInput?.npc) {
        const npc = library().archives.npcs.find((entry) => entry.id === summonInput.npc.id);
        if (!npc) throw Error('此NPC已不在归档中，请重新选择。');
        const status = npcSummonStatus(library(), npc);
        if (!status.allowed) throw Error(status.reason + '，此次未消耗契约。');
      }
      if (kind === 'character' && context.onboarding?.summonCompanion()) return;
      if (kind === 'character' && !summonInput) return context.summoning.open();
      if (kind === 'character' && !generationEnabled(session.ai.generationOptions))
        throw Error('已跳过AI生成；官设召唤仍可使用，AI角色召唤暂不可用。');
      if (kind === 'character' && !library().inventory.summonContracts)
        throw Error('召唤需要一份契约，完成副本后可获得。');
      if (kind === 'character') pendingSummon = summonInput;
      if (kind === 'script' && !quickTestOverlordsEnabled(session.ai.generationOptions))
        prepareEntryLesson(library(), session.journey.selectedNode);
      if (kind === 'script' && !(await departure.choose())) return;
      if (
        kind === 'script' &&
        (quickBattle || !generationEnabled(session.ai.generationOptions, 'scriptApi'))
      ) {
        pendingPortal = null;
        $('#ai-dialog').close();
        const input = scriptInput();
        await accept(
          'script',
          {
            ...adventureTestScript(input.exploration?.map, {
              acts: input.storyNode || Array.isArray(input.acts) ? resolveNodeActs(input) : null,
              storyNode: Boolean(input.storyNode),
            }),
            testScript: true,
            id: 'script-' + crypto.randomUUID(),
          },
          input,
        );
        return;
      }
      profiles = await api('config');
      if (session.runtime.mode !== 'inn' || session.runtime.disposed) return;
      if (!ready(profiles[kind], kind)) {
        pendingPortal = kind;
        await open(
          `请先配置${kind === 'character' ? '角色生成' : '剧本'}API，再保存并继续。`,
          kind,
        );
        return;
      }
      if (kind === 'character' && library().characters.length >= 100)
        throw Error('角色池已满（100名）');
      pendingPortal = null;
      $('#ai-dialog').close();
      diagnostics.refreshButtons();
      const generationInput =
        kind === 'character'
          ? { ...inputFor(kind), ...(summonInput?.brief ? { brief: summonInput.brief } : {}) }
          : undefined;
      pendingSummon = null;
      if (summonInput?.npc)
        Object.assign(generationInput, { purpose: 'npc', npc: summonInput.npc });
      const { entry, input, arrivalDialogue } = await job(kind, generationInput);
      diagnostics.refreshButtons();
      await accept(kind, entry, input, arrivalDialogue);
      if (kind === 'script') context.audio.play('shield');
      if (
        diagnostics.latest(kind)?.warnings?.some((warning) => warning.path === 'output.repetition')
      )
        context.shell.toast('本次剧本正文与旧篇相同，可点“查看原始回复”核对模型返回。未自动重试。');
    } catch (failure) {
      if (session.runtime.disposed) return;
      session.runtime.mode = 'inn';
      const message =
        failure.name === 'AbortError' ? '已取消，尚未进入剧本或保存新角色。' : failure.message;
      context.shell.toast(message);
      diagnostics.refreshButtons();
      if (failure.diagnostic) {
        if ($('#destination-dialog')?.open) $('#destination-dialog').close();
        diagnostics.show(kind);
      } else if (failure.name !== 'AbortError') {
        diagnostics.record(
          {
            kind,
            stage: 'transport',
            issues: [{ path: kind, message }],
            repairs: [],
            rawText: '',
            candidateText: '',
          },
          kind === 'script' ? scriptInput() : inputFor(kind),
          false,
        );
        if ($('#destination-dialog')?.open) $('#destination-dialog').close();
        diagnostics.show(kind);
      }
    }
  }
  async function retryGeneration(kind, savedInput) {
    if (session.runtime.mode !== 'inn' || session.runtime.disposed) return;
    if (!['script', 'character'].includes(kind)) return;
    try {
      diagnostics.refreshButtons();
      const { entry, input, arrivalDialogue } = await job(kind, savedInput);
      session.runtime.mode = 'inn';
      diagnostics.refreshButtons();
      await accept(kind, entry, input, arrivalDialogue);
      if (kind === 'script') context.audio.play('shield');
    } catch (failure) {
      if (session.runtime.disposed) return;
      session.runtime.mode = 'inn';
      const message =
        failure.name === 'AbortError' ? '已取消，尚未进入剧本或保存新角色。' : failure.message;
      context.shell.toast(message);
      diagnostics.refreshButtons();
      if (failure.diagnostic) {
        diagnostics.show(kind);
      } else if (failure.name !== 'AbortError') {
        diagnostics.record(
          {
            kind,
            stage: 'transport',
            issues: [{ path: kind, message }],
            repairs: [],
            rawText: '',
            candidateText: '',
          },
          savedInput || (kind === 'script' ? scriptInput() : inputFor(kind)),
          false,
        );
        diagnostics.show(kind);
      }
    }
  }
  const presetEditor = createAiPresetEditor({
    events,
    api,
    status,
    getProfiles: () => profiles,
    setProfiles: (value) => {
      profiles = value;
    },
    captureProfile,
    fillProfile,
    inputFor,
  });
  const guard = (action) => async () => {
    try {
      await action();
    } catch (failure) {
      status(failure.message);
    }
  };
  events.on($('#ai-open'), 'click', () => {
    pendingPortal = null;
    void open();
  });
  events.on($('#generation-reset-undo'), 'click', () => {
    if (session.runtime.mode === 'inn' && restoreGeneratedRecovery(storage)) location.reload();
  });
  events.on($('#ai-close'), 'click', () => {
    pendingPortal = null;
    $('#ai-dialog').close();
  });
  events.on($('#ai-dialog'), 'cancel', () => {
    pendingPortal = null;
  });
  events.on($('#ai-kind'), 'change', fillProfile);
  events.on($('#ai-layout-preference'), 'change', changeLayoutPreference);
  events.on(
    $('#ai-profile-save'),
    'click',
    guard(async () => {
      await saveProfile();
      if (pendingPortal && pendingPortal === $('#ai-kind').value)
        await portal(pendingPortal, pendingSummon);
    }),
  );
  events.on(
    $('#ai-remember-and-save'),
    'click',
    guard(async () => {
      $('#ai-rememberKey').checked = true;
      renderCredentialRetention();
      await saveProfile();
      if (pendingPortal && pendingPortal === $('#ai-kind').value)
        await portal(pendingPortal, pendingSummon);
    }),
  );
  const modelPicker = createModelPicker({ events, api, saveProfile, status });
  const reservationId = 'script-reservation';
  const setReservationStatus = (status) =>
    context.apiClient.setBackgroundStatus(reservationId, status);
  const preparedBook = () => library().scripts.find(({ id }) => id === library().prepared);
  const preparedFor = (node) => {
    const book = preparedBook();
    return (
      book &&
      (node
        ? book.exploration?.id === node.id
        : !book.exploration && book.boss === session.journey.bossChoice)
    );
  };

  function departPrepared() {
    const book = preparedBook();
    if (!book || session.runtime.mode !== 'inn' || session.runtime.disposed) return false;
    if (context.daily && !context.daily.allowDungeon()) {
      context.shell.toast('先结束当前行动，再从界门出发。');
      return false;
    }
    if (context.onboarding && !context.onboarding.allowPortal('script', { entering: true }))
      return false;
    session.journey.selectedNode = book.exploration ? structuredClone(book.exploration) : null;
    session.journey.bossChoice = book.boss;
    context.ledger?.close?.();
    void context.journey.startBattle();
    return true;
  }

  const readyBanner = document.createElement('aside');
  readyBanner.id = 'script-ready-banner';
  readyBanner.className = 'script-ready-banner';
  readyBanner.setAttribute('role', 'status');
  readyBanner.setAttribute('aria-live', 'polite');
  readyBanner.hidden = true;
  document.body.append(readyBanner);
  let dismissedBookId = null;
  let renderedReadyBannerKey = '';

  function syncReadyBanner() {
    const book = preparedBook();
    const visible = Boolean(
      book &&
      !session.runtime.disposed &&
      session.runtime.mode === 'inn' &&
      !session.runtime.needsStart &&
      book.id !== dismissedBookId &&
      !context.ledger?.isOpen?.() &&
      !document.body.classList.contains('gal-playing') &&
      !document.body.classList.contains('ring-cabinet-open') &&
      !document.body.classList.contains('street-atlas-open'),
    );
    readyBanner.hidden = !visible;
    if (!visible) return;
    const title = String(book.title || '').trim();
    const key = `${book.id}:${title}`;
    if (renderedReadyBannerKey === key) return;
    renderedReadyBannerKey = key;
    const message = title ? `剧本已生成，可进入：《${title}》` : '剧本已生成，可进入冒险';
    readyBanner.innerHTML = html`<span class="script-ready-dot" aria-hidden="true"></span
      ><span class="script-ready-copy" title="${escapeText(message)}">${escapeText(message)}</span
      ><button type="button" class="script-ready-start" data-script-ready-start>开始</button
      ><button
        type="button"
        class="script-ready-dismiss"
        data-script-ready-dismiss
        aria-label="关闭提示"
        title="关闭提示"
      >
        ×
      </button>`;
  }

  events.on(readyBanner, 'click', (event) => {
    if (event.target.closest('[data-script-ready-start]')) {
      departPrepared();
      return;
    }
    if (event.target.closest('[data-script-ready-dismiss]')) {
      const book = preparedBook();
      if (book) dismissedBookId = book.id;
      syncReadyBanner();
    }
  });

  function showPreparedReservation(book, steps = book.reservationSteps || 1) {
    setReservationStatus({
      text: '下章筹备 ' + steps + '/' + steps + '（已就绪）',
      action: '进入副本',
      onAction: departPrepared,
      cancelLabel: '取消预约',
      onCancel: () => cancelReservation({ clearPrepared: true }),
    });
    syncReadyBanner();
  }

  function noticePendingReservation(node) {
    const reservation = session.ai.backgroundScriptReservation;
    if (reservation?.status !== 'pending' || reservation.node.id !== node?.id) return false;
    context.shell.toast(reservation.progress || '下章筹备中，请留意角落进度。');
    return true;
  }

  function reportApiFailure(
    kind,
    failure,
    {
      input = {},
      onRetry = null,
      retryLabel = '',
      disableLocalValidate = false,
      silent = false,
    } = {},
  ) {
    if (session.runtime.disposed || failure?.name === 'AbortError') return;
    const message = failure?.message || '请求失败';
    if (!silent)
      context.shell.toast(`${kind === 'variable' ? '变量' : '剧本'} API 失败：${message}`);
    const baseDiagnostic = failure?.diagnostic
      ? { ...failure.diagnostic, kind }
      : {
          kind,
          stage: 'transport',
          issues: [{ path: kind, message }],
          repairs: [],
          rawText: failure?.rawText || '',
          candidateText: failure?.rawText || '',
        };
    diagnostics.record(
      {
        ...baseDiagnostic,
        ...(typeof onRetry === 'function' ? { onRetry } : {}),
        ...(retryLabel ? { retryLabel } : {}),
        ...(disableLocalValidate ? { disableLocalValidate: true } : {}),
      },
      input,
      false,
    );
    if (!silent) diagnostics.show(kind);
  }

  async function reserveScript(node, partyIds) {
    const owner = library();
    const controller = new AbortController();
    const reservation = {
      node: structuredClone(node),
      partyIds: [...partyIds],
      controller,
      status: 'pending',
    };
    session.ai.backgroundScriptReservation = reservation;
    const current = () =>
      !controller.signal.aborted &&
      !session.runtime.disposed &&
      owner === library() &&
      session.ai.backgroundScriptReservation === reservation;
    const cancel = () => cancelReservation();
    const progress = (text) => {
      reservation.progress = text;
      setReservationStatus({ text, cancelLabel: '取消预约', onCancel: cancel });
    };
    let input;
    try {
      progress('下章筹备中 · 等待战后见闻收录');
      await context.journeyVariables?.pendingSettlement();
      if (!current()) return;
      const chosen = reservation.node;
      const frontier = owner.exploration[routeKey(chosen)]?.frontier.find(
        ({ id }) => id === chosen.id,
      );
      if (frontier?.continuation) chosen.continuation = frontier.continuation;
      const useModel = generationEnabled(session.ai.generationOptions, 'scriptApi');
      const needsMap = useModel && needsContinuationWorld(owner, chosen);
      const steps = needsMap ? 2 : 1;
      progress(needsMap ? '下章筹备中 0/2（正在开拓新地域）' : '下章筹备中 0/1（正在撰写剧本）');
      if (useModel) {
        const config = await api('config');
        if (!current()) return;
        if (!ready(config.script, 'script')) throw Error('请先在设置中配置剧本 API。');
      }
      if (needsMap) {
        await context.destinations.expandContinuationBackground(chosen, controller.signal);
        if (!current()) return;
        progress('下章筹备中 1/2（地域就绪，正在撰写剧本）');
      }
      input = scriptInput({ node: chosen, partyIds: reservation.partyIds });
      if (!input.party.length) throw Error('剧情主角团中已没有可用角色。');
      const generated = useModel
        ? (await job('script', input, { signal: controller.signal })).entry
        : {
            ...adventureTestScript(chosen.map, {
              acts: input.storyNode || Array.isArray(input.acts) ? resolveNodeActs(input) : null,
              storyNode: Boolean(input.storyNode),
            }),
            testScript: true,
            id: 'script-' + crypto.randomUUID(),
          };
      if (!current()) return;
      const book = await accept(
        'script',
        { ...generated, reservationSteps: steps },
        input,
        null,
        true,
      );
      if (!current()) return;
      session.ai.backgroundScriptReservation = null;
      session.ai.storyCastIds = reservation.partyIds;
      showPreparedReservation(book);
      context.audio.play('shield');
    } catch (failure) {
      if (!current()) return;
      reservation.status = 'failed';
      setReservationStatus({
        text: '筹备失败 · ' + failure.message,
        action: '调整剧组并重试',
        onAction: () => context.destinations.open({ retry: reservation }),
        cancelLabel: '取消预约',
        onCancel: cancel,
      });
      reportApiFailure('script', failure, {
        input: input || { node: reservation.node, partyIds: reservation.partyIds },
        retryLabel: '重试生成剧本',
        onRetry: () => void reserveScript(reservation.node, reservation.partyIds),
      });
    } finally {
      renderDeveloperOptions();
      context.destinations?.refreshReservation?.();
    }
  }

  const abortRequests = () => {
    for (const [key, controller] of requests) if (key !== 'background-script') controller.abort();
  };
  function cancelReservation({ clearPrepared = false } = {}) {
    const priorPrepared = library().prepared;
    if (clearPrepared) library().prepared = null;
    if (clearPrepared && priorPrepared && !save()) {
      library().prepared = priorPrepared;
      context.shell.toast('取消未能保存，原预约仍保留。');
      return false;
    }
    session.ai.backgroundScriptReservation?.controller.abort();
    session.ai.backgroundScriptReservation = null;
    requests.delete('background-script');
    dismissedBookId = null;
    setReservationStatus(null);
    syncReadyBanner();
    renderDeveloperOptions();
    context.destinations?.refreshReservation?.();
    return true;
  }
  const restoredReservation = preparedBook();
  if (restoredReservation?.reservationSteps) showPreparedReservation(restoredReservation);
  else syncReadyBanner();
  events.on($('#ai-cancel'), 'click', abortRequests);
  events.on($('#generation-progress-cancel'), 'click', abortRequests);
  events.on($('#prepare-cancel-generation'), 'click', abortRequests);
  events.on($('#prepare-open-workshop'), 'click', () => void context.workshop?.open?.());
  events.on($('#summoned-close'), 'click', () => $('#summoned-dialog').close());
  events.on($('#summoned-join'), 'click', () => {
    if (!summoned) return;
    if (!library().characters.some((entry) => entry.id === summoned.id))
      library().characters.push(summoned);
    if (library().campaign) {
      if (!library().party.includes(summoned.id)) {
        const index = library()
          .party.slice(0, rearUnlocked(library()) ? 6 : 3)
          .indexOf(null);
        if (index >= 0) library().party[index] = summoned.id;
      }
      installRoster();
    }
    save();
    render();
    $('#summoned-dialog').close();
    void syncWorldbookCharacters();
    context.shell.renderParty();
    context.onboarding?.refresh();
    context.shell.toast('来客已加入酒馆角色池，可在“准备”中安排出战。');
  });
  events.on($('#ai-dialog'), 'click', (event) => {
    const tab = event.target.closest('[data-ai-tab]');
    if (tab) setTab(tab.dataset.aiTab);
    const lore = event.target.closest('[data-lore]');
    if (lore) showBook(library().characters.find((entry) => entry.id === lore.dataset.lore));
    const book = event.target.closest('[data-book]');
    if (book) showBook(library().scripts.find((entry) => entry.id === book.dataset.book));
  });
  events.on($('#ai-party'), 'change', (event) =>
    updateParty(Number(event.target.dataset.partySlot), event.target.value),
  );
  events.on($('#ai-lore-save'), 'click', () => {
    const member = library().characters.find((entry) => entry.id === editedLore);
    const text = $('#ai-lore-text').value.trim();
    if (!member || !text || text.length > 24000) {
      status('人物正文需要1～24000字');
      return;
    }
    let tags;
    try {
      tags = JSON.parse($('#ai-lore-tags').value || '[]');
      if (
        !Array.isArray(tags) ||
        tags.length > 30 ||
        tags.some((tag) => typeof tag !== 'string' || tag.length > 60)
      )
        throw Error('标签需要最多30项的文字数组，每项最多60字');
    } catch (failure) {
      status(failure.message);
      return;
    }
    const owner = library();
    void queueWorldbookTask(async (isCurrent) => {
      const prior = {
        worldbook: member.setting.worldbook,
        tags: member.setting.tags,
        edited: member.setting.edited,
      };
      const prepared = owner.prepared;
      Object.assign(member.setting, { worldbook: text, tags, edited: true });
      owner.prepared = null;
      if (!save()) {
        Object.assign(member.setting, prior);
        owner.prepared = prepared;
        return;
      }
      if (editedLore === member.id) $('#ai-preview').textContent = text;
      const response = await api('worldbooks/tavern-world');
      if (!isCurrent()) return;
      if (response?.book?.entries) {
        const book = response.book;
        const entry = Object.values(book.entries).find(
          (item) =>
            item.comment === `人物详情：${member.setting.name}` ||
            item.extensions?.wanxiang?.characterId === member.id,
        );
        if (entry) {
          entry.content = text;
          await api('worldbooks/save', { id: 'tavern-world', book });
        }
      }
      if (isCurrent()) status('人物世界书已保存，之后生成剧本立即使用；战斗数据保持原样。');
    }, owner).catch((failure) => {
      if (!session.runtime.disposed && library() === owner) status(failure.message);
    });
  });
  async function applyQuickConnection(kinds, draft) {
    if (!profiles) profiles = await api('config');
    const requestMode = context.apiClient.staticMode ? 'browser' : 'local';
    for (const kind of kinds) {
      const existing = profiles?.[kind] || {};
      const payload = {
        kind,
        baseUrl: String(draft.baseUrl || '').trim(),
        model: String(draft.model || '').trim(),
        provider: draft.provider || existing.provider || 'auto',
        vertexAuth: existing.vertexAuth || 'service-account',
        tokenField: existing.tokenField || 'max_tokens',
        maxTokens: existing.maxTokens || 32768,
        promptProcessing: existing.promptProcessing || 'merge_tools',
        requestMode,
        jsonMode: existing.jsonMode ?? false,
        strictJson: existing.strictJson ?? false,
        rememberKey: true,
        clearKey: false,
        apiKey: String(draft.apiKey || '').trim(),
        temperature: existing.temperature ?? null,
      };
      profiles = await api('config', payload);
    }
    fillProfile();
    return profiles;
  }
  async function fetchModelsForDraft(kind, draft) {
    const baseUrl = String(draft?.baseUrl || '').trim();
    if (!baseUrl) throw Error('请先填写 Base URL');
    await applyQuickConnection([kind], {
      ...draft,
      baseUrl,
      model: String(draft?.model || '').trim() || profiles?.[kind]?.model || 'model-probe',
    });
    const result = await api(`models/${kind}`, {});
    return [...new Set(result.models || [])].sort((a, b) => a.localeCompare(b));
  }
  return {
    open,
    setOption,
    cancelReservation,
    reserveScript,
    preparedFor,
    departPrepared,
    noticePendingReservation,
    saveConnection: saveProfile,
    applyQuickConnection,
    fetchModelsForDraft,
    async setupStatus() {
      profiles = await api('config');
      return Object.fromEntries(
        Object.entries(profiles).map(([kind, profile]) => [
          kind,
          {
            connection: ready(profile, kind),
          },
        ]),
      );
    },
    save,
    syncCharacters: syncWorldbookCharacters,
    async reserveFirstDungeon() {
      const owner = library();
      if (
        session.runtime.disposed ||
        session.runtime.needsStart ||
        owner.prepared ||
        session.ai.backgroundScriptReservation
      )
        return;
      const firstRawNode = owner.exploration?.mill?.frontier?.[0];
      if (!firstRawNode) return;
      const partyIds = (owner.party || []).filter(Boolean);
      if (!partyIds.length) return;
      const node = structuredClone(firstRawNode);
      if (learning(owner) && !node.quickTestBoss) node.tutorial = true;
      await syncWorldbookCharacters();
      if (session.runtime.disposed || library() !== owner || owner.prepared) return;
      if (generationEnabled(session.ai.generationOptions, 'scriptApi')) {
        try {
          const config = await api('config');
          if (!ready(config?.script, 'script')) return;
        } catch {
          return;
        }
      }
      if (session.runtime.disposed || library() !== owner || owner.prepared) return;
      void reserveScript(node, partyIds);
    },
    refreshStory: story.render,
    scriptInput,
    cancel: abortRequests,
    async ensureReady(kind) {
      profiles = await api('config');
      if (session.runtime.disposed) return false;
      if (!ready(profiles[kind], kind)) {
        await open(`开始前请先配置${kind === 'character' ? '角色生成' : '剧本'}API。`, kind);
        return false;
      }
      return true;
    },
    async generateProtagonist(brief, dcAttrs) {
      if (!generationEnabled(session.ai.generationOptions, 'protagonistApi')) {
        const fallback = defaultProtagonist(library());
        if (dcAttrs) fallback.dcAttrs = { ...dcAttrs };
        return fallback;
      }
      const input = {
        purpose: 'protagonist',
        brief,
        ...(dcAttrs ? { dcAttrs: { ...dcAttrs } } : {}),
        existing: [],
        rollId: crypto.randomUUID(),
      };
      try {
        const result = await job('character', input);
        if (dcAttrs && result.entry) result.entry.dcAttrs = { ...dcAttrs };
        return result.entry;
      } catch (failure) {
        if (failure.diagnostic) diagnostics.show('character');
        throw failure;
      }
    },
    defaultProtagonist: () => defaultProtagonist(library()),
    recruitFirstCompanion() {
      const entry = firstCompanion(library());
      if (!entry) return null;
      installRoster();
      save();
      render();
      context.shell.renderParty();
      void syncWorldbookCharacters();
      return entry;
    },
    replaceLibrary(value) {
      if (session.ai.backgroundScriptReservation || preparedBook()?.reservationSteps)
        cancelReservation();
      session.ai.library = value;
      dismissedBookId = null;
      const restored = preparedBook();
      if (restored?.reservationSteps) showPreparedReservation(restored);
      else syncReadyBanner();
      context.chat?.leave();
      context.chat?.resetSelection();
      session.ai.activeScript = null;
      session.journey.expedition = null;
      session.battle.plan = [];
      session.battle.history = [];
      session.selection.selected = null;
      session.selection.pending = null;
      session.selection.selectedCell = -1;
      installRoster();
      story.reset();
      save();
      context.shell.renderParty();
      void syncWorldbookCharacters();
    },
    portal,
    recruitOfficial: recruit,
    setPartySlot: updateParty,
    explorationWon(node, { ether = 0 } = {}) {
      const book = session.ai.activeScript;
      const record = book ? library().history.find((item) => item.runId === book.runId) : null;
      const next = completeExploration(library().exploration, node, {
        runId: book?.runId,
        scriptId: book?.id,
        ether,
        encounters: Array.from({ length: ENCOUNTER_COUNT }, (_, index) =>
          currentEncounterSpec(session.journey.expedition, index),
        ),
        tags: book?.tags,
        title: book?.title,
        nextHook: book?.nextHook,
        lines: record?.lines || [],
      });
      save();
      return next;
    },
    refreshReview: diagnostics.refreshButtons,
    openReview: () => diagnostics.show(undefined, context.latestResponse?.show),
    recordReview: diagnostics.record,
    reportApiFailure,
    setSummonVisible(visible) {
      session.runtime.summonVisible = visible;
      diagnostics.refreshButtons();
      context.onboarding?.summonVisible(visible);
    },
    ...story,
    async prepare() {
      if (session.journey.selectedNode?.replay) {
        session.ai.activeScript = recollectionScript(library(), session.journey.selectedNode);
        story.reset();
        return compileRoster(library());
      }
      prepareEntryLesson(library(), session.journey.selectedNode);
      if (!generationEnabled(session.ai.generationOptions, 'scriptApi') && !library().prepared) {
        const input = scriptInput();
        const book = {
          ...normalizeScript(
            adventureTestScript(input.exploration?.map, {
              acts: input.storyNode || Array.isArray(input.acts) ? resolveNodeActs(input) : null,
              storyNode: Boolean(input.storyNode),
            }),
            'script-' + crypto.randomUUID(),
            input.party.map((item) => item.id),
            {
              map: input.exploration?.map ?? null,
              acts: input.storyNode || Array.isArray(input.acts) ? resolveNodeActs(input) : null,
              storyNode: Boolean(input.storyNode),
            },
          ),
          testScript: true,
          generationInput: structuredClone(input),
          party: input.party,
          boss: input.boss,
          chapter: input.chapter,
          ...(input.exploration ? { exploration: input.exploration } : {}),
        };
        library().scripts.push(book);
        library().prepared = book.id;
      }
      const book = library().scripts.find(
        (entry) =>
          entry.id === library().prepared &&
          (session.journey.selectedNode
            ? entry.exploration?.id === session.journey.selectedNode.id
            : entry.boss === session.journey.bossChoice),
      );
      session.ai.activeScript = book
        ? { ...structuredClone(book), runId: crypto.randomUUID() }
        : null;
      if (book) {
        library().prepared = null;
        dismissedBookId = null;
        if (book.reservationSteps) setReservationStatus(null);
        syncReadyBanner();
        if (isTestScriptRecord(book)) {
          library().scripts = library().scripts.filter((entry) => entry.id !== book.id);
        } else {
          const prelude = archiveTavernPrelude(
            library(),
            book.generationInput?.tavernPrelude,
            false,
          );
          library().history.push({
            runId: session.ai.activeScript.runId,
            scriptId: book.id,
            title: book.title,
            tags: [...(book.tags || [])],
            gameTime: gameTime(library().daily),
            setting: book.setting,
            lines: prelude,
            place: book.exploration ? explorationSpec(book.exploration).name : REGIONS.ruins.name,
            people: (book.party || [])
              .filter((member) => member.id !== library().campaign?.protagonistId)
              .map((member) => member.name),
            played: [],
            complete: false,
            nextHook: null,
            ...(book.exploration
              ? { map: routeKey(book.exploration), nodeId: book.exploration.id }
              : {}),
          });
        }
        save();
      }
      story.reset();
      return compileRoster(library());
    },
    syncReadyBanner,
    dispose() {
      worldEditor.dispose();
      abortRequests();
      session.ai.backgroundScriptReservation?.controller.abort();
      readyBanner.remove();
      story.dispose();
    },
  };
}
