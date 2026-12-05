import { API_LABELS } from './first-run-rules.js';
import { skippingAi } from '../generation-options.js';
import { galRequestInput } from '../gal.js';
import { journeyContinuity, withInvitationMemories } from '../memory.js';
import { prepareFreeDcContext } from '../dc-rp.js';
/** Every paid/model request has a real AbortSignal and a visible control in its current panel. */
export function createRequestControls(
  client,
  generationOptions = () => null,
  getArcade = () => null,
  prepare = async () => {},
  received = () => {},
  library = () => null,
  simulate = () => null,
) {
  const active = new Set();
  const dock = document.createElement('div');
  dock.className = 'api-request-dock';
  const backgroundDock = document.createElement('div');
  backgroundDock.className = 'api-request-dock api-background-only';
  let backgroundHost = null;
  let stateChange = null;
  const backgroundStatuses = new Map();
  const backgroundStatusMeta = new Map();
  let requestSequence = 0;
  let recentCompletedCount = 0;
  let recentFailedCount = 0;
  function notify() {
    stateChange?.();
  }
  function placeDock(requestDock, target) {
    if (!target) return;
    if (requestDock.childElementCount && requestDock.parentElement !== target)
      target.append(requestDock);
  }
  function generationInput(kind, data, preview = false) {
    if (kind === 'variable') return data;
    const save = library();
    const archiveContext = data?.archiveContext;
    const fixedCheck =
      data?.dcContext?.choiceCheck ||
      (data?.adventure?.mode === 'event' ? data.adventure.choiceCheck : null);
    let dcContext = data?.dcContext;
    if (!preview && ['chat', 'quick-chat'].includes(kind) && !dcContext) {
      if (fixedCheck) {
        dcContext = { mode: 'fixed', choiceCheck: fixedCheck };
      } else if (data?.adventure?.mode === 'quest' || data?.dialogueContext || data?.invitation) {
        const selectedIds = new Set(Array.isArray(data.selected) ? data.selected : []);
        const actors = (save?.characters || []).filter((c) => selectedIds.has(c.id));
        const pool = actors.length ? actors : data.characters || [];
        const mapOrLevel = data?.mapOrLevel ?? data?.dialogueContext?.level ?? null;
        dcContext = {
          mode: 'free',
          forced: data?.adventure?.mode === 'quest',
          ...prepareFreeDcContext(save, pool, Math.random, mapOrLevel),
        };
      }
    }
    return galRequestInput(kind, {
      ...(['chat', 'quick-chat'].includes(kind) ? withInvitationMemories(kind, data, save) : data),
      ...(dcContext ? { dcContext } : {}),
      ...(['script', 'chat', 'quick-chat'].includes(kind)
        ? { journeyContinuity: journeyContinuity(save) }
        : {}),
      ...(['chat', 'quick-chat'].includes(kind) && save
        ? {
            questOffer:
              !preview &&
              Math.random() < 0.45 &&
              (save.tavernQuests || []).filter(({ status }) => status !== 'completed').length < 10,
          }
        : {}),
      ...(archiveContext ? { archiveContext: { ...archiveContext, npcs: [], stories: [] } } : {}),
    });
  }
  function hostFor(kind, models) {
    const visible = (id) => {
      const panel = document.getElementById(id);
      return panel && (panel.tagName === 'DIALOG' ? panel.open : !panel.hidden) ? panel : null;
    };
    if (models) return visible('ai-dialog') || document.body;
    const candidates = {
      map: ['world-construction'],
      variable: [],
      chat: ['gal-stage'],
      'quick-chat': ['gal-stage', 'rp-scene'],
      character: ['ai-dialog', 'new-game'],
      script: ['daily-setup', 'story-feed', 'party-panel', 'ai-dialog'],
    };
    return (candidates[kind] || []).map(visible).find(Boolean) || document.body;
  }
  return {
    ...client,
    async request(path, data, options = {}) {
      const match = /^(generate|models)\/(character|script|chat|quick-chat|variable|map)$/.exec(
        path,
      );
      if (!match) {
        const preview =
          path === 'prompts/preview' && data?.kind
            ? { ...data, input: generationInput(data.kind, data.input, true) }
            : data;
        return client.request(path, preview, options);
      }
      const simulated = match[1] === 'generate' && !options.background ? simulate(match[2]) : null;
      if (!simulated && match[1] === 'generate' && skippingAi(generationOptions()))
        throw Error('开发者模式已跳过AI生成，请关闭“跳过AI生成”后再使用。');
      const controller = new AbortController();
      const cancel = () => controller.abort(options.signal?.reason);
      options.signal?.addEventListener('abort', cancel, { once: true });
      if (options.signal?.aborted) cancel();
      const control = document.createElement('div');
      control.className = 'api-request-control';
      if (options.background) control.classList.add('api-background-control');
      const label = document.createElement('span');
      label.textContent = (match[1] === 'models' ? '获取模型列表' : API_LABELS[match[2]]) + '…';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '终止';
      button.dataset.requestStop = match[2];
      const waitActivity = getArcade();
      const activityId = `api-request-${++requestSequence}`;
      const requestLabel = label.textContent.slice(0, -1);
      control.append(label, button);
      const host = hostFor(match[2], match[1] === 'models');
      const ledgerOnly = Boolean(options.ledgerOnly);
      const galRequest =
        !ledgerOnly && !backgroundHost && host.id === 'gal-stage' && !options.background;
      if (galRequest) {
        control.classList.add('gal-request-control');
        label.hidden = true;
        button.title = button.textContent;
        button.setAttribute('aria-label', button.textContent);
        button.textContent = '■';
      }
      if (!ledgerOnly) {
        if (options.background) backgroundDock.append(control);
        else if (galRequest && !backgroundHost)
          host.querySelector('.gal-actionbar').append(control);
        else dock.append(control);
        if (backgroundHost) {
          placeDock(dock, backgroundHost);
          placeDock(backgroundDock, backgroundHost);
        } else if (options.background) placeDock(backgroundDock, host);
        else if (!galRequest) placeDock(dock, host);
      }
      const record = { controller, control, background: Boolean(options.background) };
      active.add(record);
      waitActivity?.begin?.(activityId, requestLabel);
      notify();
      let outcome = 'error';
      const stop = () => {
        controller.abort();
        button.disabled = true;
        label.textContent = '正在终止…';
      };
      button.addEventListener('click', stop);
      try {
        controller.signal.throwIfAborted();
        if (simulated) await simulated(controller.signal);
        if (match[1] === 'generate') await prepare(match[2]);
        controller.signal.throwIfAborted();
        const input = match[1] === 'generate' ? generationInput(match[2], data) : data;
        const result = await client.request(path, input, { ...options, signal: controller.signal });
        received(match[2], result);
        controller.signal.throwIfAborted();
        outcome = 'success';
        if (match[1] === 'generate') recentCompletedCount++;
        if (
          match[1] === 'generate' &&
          ['chat', 'quick-chat'].includes(match[2]) &&
          input?.dcContext &&
          result &&
          typeof result === 'object'
        ) {
          return { ...result, dcPreRoll: input.dcContext };
        }
        return result;
      } catch (failure) {
        if (!controller.signal.aborted) {
          recentFailedCount++;
          received(match[2], null, failure);
        }
        throw failure;
      } finally {
        if (controller.signal.aborted) outcome = 'cancel';
        if (waitActivity?.finish) waitActivity.finish(activityId, outcome);
        else waitActivity?.completed?.(requestLabel, outcome === 'success');
        options.signal?.removeEventListener('abort', cancel);
        button.removeEventListener('click', stop);
        control.remove();
        if (!dock.childElementCount) dock.remove();
        if (!backgroundDock.childElementCount) backgroundDock.remove();
        active.delete(record);
        notify();
      }
    },
    setBackgroundHost(host, onStateChange = null) {
      backgroundHost = host || null;
      stateChange = onStateChange;
      placeDock(dock, backgroundHost);
      placeDock(backgroundDock, backgroundHost);
    },
    setBackgroundStatus(id, status) {
      const previous = backgroundStatuses.get(id);
      if (!status) {
        previous?.remove();
        backgroundStatuses.delete(id);
        backgroundStatusMeta.delete(id);
        if (!backgroundDock.childElementCount) backgroundDock.remove();
        notify();
        return;
      }
      const failed = /失败/.test(status.text || '');
      const ready = !failed && Boolean(status.action || /就绪|完成/.test(status.text || ''));
      const pending = !failed && !ready;
      backgroundStatusMeta.set(id, { pending, ready, failed });
      const control = previous || document.createElement('div');
      control.className = 'api-background-status';
      control.replaceChildren();
      const label = document.createElement('span');
      label.textContent = status.text || '后台任务';
      if (status.text) label.title = status.text;
      control.append(label);
      if (status.action && status.onAction) {
        const action = document.createElement('button');
        action.type = 'button';
        action.textContent = status.action;
        action.addEventListener('click', status.onAction);
        control.append(action);
      }
      if (status.onCancel) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = status.cancelLabel || '忽略';
        cancel.addEventListener('click', status.onCancel);
        control.append(cancel);
      }
      if (!previous) {
        backgroundStatuses.set(id, control);
        backgroundDock.prepend(control);
      }
      placeDock(dock, backgroundHost);
      placeDock(backgroundDock, backgroundHost);
      if (status.text?.includes('失败')) recentFailedCount++;
      if (previous && (status.action || /就绪|完成/.test(status.text || '')))
        recentCompletedCount++;
      notify();
    },
    activeCount: () => active.size,
    requestSummary() {
      const background = [...backgroundStatusMeta.values()];
      return {
        activeCount: active.size,
        pendingBackgroundCount: background.filter((status) => status.pending).length,
        readyCount: background.filter((status) => status.ready).length,
        failedCount: background.filter((status) => status.failed).length,
        recentCompletedCount,
        recentFailedCount,
      };
    },
    clearCompletedNotice() {
      recentCompletedCount = 0;
      recentFailedCount = 0;
      notify();
    },
    foregroundCount() {
      let count = 0;
      for (const record of active) if (!record.background) count++;
      return count;
    },
    backgroundCount: () => backgroundDock.childElementCount + dock.childElementCount,
    dispose() {
      for (const { controller, control } of active) {
        controller.abort();
        control.remove();
      }
      active.clear();
      dock.remove();
      backgroundDock.remove();
      backgroundStatuses.clear();
      backgroundStatusMeta.clear();
      recentCompletedCount = 0;
      recentFailedCount = 0;
      client.dispose();
    },
  };
}
