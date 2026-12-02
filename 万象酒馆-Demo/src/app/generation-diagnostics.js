import { query as $ } from './dom.js';
import { formatRequestPreview, tokenSummary } from './request-preview.js';

/** Raw responses live only in this page session, outside saved worldbooks and AI context. */
export function createGenerationDiagnostics({ session, events, api, accept, toast, onRetry }) {
  const current = () => session.ai.diagnostics[session.ai.diagnosticKind];
  const labels = { character: '角色', script: '剧本', variable: '变量', 'quick-chat': '事件RP' };
  const selector = document.createElement('select');
  selector.id = 'diagnostic-kind';
  selector.setAttribute('aria-label', '选择原始返回');
  $('#diagnostic-title').after(selector);
  function preferredKind() {
    const rp = session.ai.diagnostics['quick-chat']?.input?.adventure;
    return session.runtime.mode === 'event' &&
      rp?.episodeId === session.journey.expedition?.id &&
      rp?.node === session.journey.expedition?.index
      ? 'quick-chat'
      : 'script';
  }
  function refreshButtons() {
    document.querySelectorAll('[data-generation-review="character"]').forEach((button) => {
      button.hidden = !session.ai.diagnostics.character;
    });
  }
  function render() {
    const record = current();
    refreshButtons();
    if (!record) return;
    $('#diagnostic-title').textContent = `${labels[record.kind] || '生成'}原始返回`;
    selector.replaceChildren(
      ...Object.entries(labels)
        .filter(([kind]) => session.ai.diagnostics[kind])
        .map(([kind, label]) => new Option(label, kind)),
    );
    selector.value = record.kind;
    selector.hidden = selector.options.length < 2;
    $('#diagnostic-request').hidden = !record.request;
    $('#diagnostic-token-summary').textContent = record.request
      ? tokenSummary(record.request.tokens)
      : '';
    $('#diagnostic-messages').textContent = record.request
      ? formatRequestPreview(record.request)
      : '';
    $('#diagnostic-summary').textContent = record.issues.length
      ? `未通过校验，共${record.issues.length}处问题。原文已保留，尚未保存生成结果。`
      : record.repairs.length
        ? '已通过完整校验，下方列出自动修复的格式问题。'
        : '格式与规则校验通过。';
    if (record.stage === 'upstream-quota')
      $('#diagnostic-summary').textContent =
        '上游额度或请求限额不足，本次生成失败。下方保留上游错误及已收到的内容，未自动重试。';
    else if (record.stage === 'transport')
      $('#diagnostic-summary').textContent =
        '接口返回失败，尚未得到可接收的完整结果。下方保留实际收到的内容；反代完成日志不代表正文已经交回游戏。';
    if (record.prose)
      $('#diagnostic-summary').textContent +=
        ` 整章正文${record.prose.characters}字（${record.prose.unit}）。`;
    const describeIssues = (issues) =>
      issues
        .map(
          (issue) =>
            `${issue.path}${issue.line ? ` · 第${issue.line}行${issue.column}列（校验文本）` : ''}\n${issue.message}`,
        )
        .join('\n\n');
    $('#diagnostic-issues').textContent =
      describeIssues(record.issues) ||
      (record.resolvedIssues?.length
        ? '已修正的问题：\n' + describeIssues(record.resolvedIssues)
        : '没有发现格式或规则问题。');
    if (record.delivery)
      $('#diagnostic-issues').textContent +=
        `\n\n游戏收包：${record.delivery.receivedBytes}字节，${record.delivery.eventCount}条数据帧，已提取正文${record.delivery.textCharacters}字；${record.delivery.doneMarker ? '收到' : '未收到'}流式结束标记。` +
        `\n模型结束原因：${record.delivery.finishReason || '未收到'}；收包用时：${((record.delivery.elapsedMs || 0) / 1000).toFixed(1)}秒。`;
    if (record.warnings?.length)
      $('#diagnostic-issues').textContent +=
        '\n\n参考信息（不影响接收）：\n' + describeIssues(record.warnings);
    $('#diagnostic-repairs').textContent =
      record.repairs
        .map(
          (repair) =>
            `• ${repair.message}${repair.line ? `（第${repair.line}行${repair.column}列，移除前文本）` : ''}`,
        )
        .join('\n') || '未自动修改内容。';
    const canLocalValidate =
      !record.accepted &&
      !record.readOnly &&
      !record.disableLocalValidate &&
      ['script', 'character'].includes(record.kind);
    $('#diagnostic-raw').value = record.rawText;
    $('#diagnostic-edit').value = record.candidateText;
    $('#diagnostic-edit').readOnly = !canLocalValidate;
    $('#diagnostic-validate').hidden = !canLocalValidate;
    const retryBtn = $('#diagnostic-retry');
    if (retryBtn) {
      const canRetry =
        typeof record.onRetry === 'function' ||
        Boolean(
          onRetry &&
          !record.accepted &&
          !record.readOnly &&
          ['script', 'character'].includes(record.kind),
        );
      retryBtn.hidden = !canRetry;
      retryBtn.textContent = record.retryLabel || '重新生成 · 重试';
    }
    $('#diagnostic-note').textContent = record.readOnly
      ? '仅查看本次RP原始返回；不会重新请求或更改进度。原文只保留到刷新页面，不进入存档或后续提示词。'
      : record.accepted
        ? '此结果已通过校验；本窗口仅供查看。原文只保留到刷新页面，不进入世界书或后续提示词。'
        : record.kind === 'variable' || record.disableLocalValidate
          ? '可核对上方原始返回并点击右侧按钮立即重试；原文只保留到刷新页面，不进入存档或后续提示词。'
          : '可修改右侧文本并本地重新校验；不会调用模型。只修复格式，不补写设定、猜数值或绕过规则校验。';
  }
  function show(kind = preferredKind(), fallback) {
    session.ai.diagnosticKind = kind;
    render();
    if (!current()) {
      if (fallback) fallback();
      else toast('本页尚未收到这次API的原始返回；原文不会跨刷新保存。');
      return;
    }
    const panel = $('#generation-diagnostics');
    if (panel.open) panel.close();
    panel.showModal();
  }
  events.on(selector, 'change', () => show(selector.value));
  function record(diagnostic, input, accepted = false) {
    const kind = diagnostic.kind;
    session.ai.diagnosticKind = kind;
    const { onRetry: retryFn, retryLabel, disableLocalValidate, ...serializable } = diagnostic;
    session.ai.diagnostics[kind] = {
      ...serializable,
      input: structuredClone(input ?? null),
      accepted,
      ...(typeof retryFn === 'function' ? { onRetry: retryFn } : {}),
      ...(retryLabel ? { retryLabel } : {}),
      ...(disableLocalValidate ? { disableLocalValidate: true } : {}),
    };
    render();
  }
  for (const button of document.querySelectorAll('[data-generation-review="character"]'))
    events.on(button, 'click', () => {
      if (button.hidden || button.disabled) return;
      show(
        button.dataset.generationReview === 'character' || session.runtime.mode === 'inn'
          ? 'character'
          : 'script',
      );
    });
  events.on($('#diagnostic-close'), 'click', () => $('#generation-diagnostics').close());
  events.on($('#diagnostic-copy'), 'click', async () => {
    try {
      await navigator.clipboard.writeText(current().rawText);
      $('#diagnostic-note').textContent = '已复制原始返回。';
    } catch {
      $('#diagnostic-raw').select();
      $('#diagnostic-note').textContent = '已选中原文，可手动复制。';
    }
  });
  events.on($('#diagnostic-download'), 'click', () => {
    const url = URL.createObjectURL(
      new Blob([current().rawText], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${current().kind}-原始返回.txt`;
    link.click();
    URL.revokeObjectURL(url);
  });
  events.on($('#diagnostic-validate'), 'click', async () => {
    const record = current();
    if (!record || record.accepted || session.runtime.mode !== 'inn') return;
    if (
      record.kind === 'script' &&
      (record.input.exploration
        ? record.input.exploration.id !== session.journey.selectedNode?.id ||
          record.input.chapter !==
            session.ai.library.exploration[record.input.exploration.map]?.completed + 1
        : record.input.boss !== session.journey.bossChoice ||
          record.input.chapter !== session.ai.library.chapter)
    ) {
      $('#diagnostic-note').textContent = '副本或章节已改变，请重新生成对应的剧本。';
      return;
    }
    $('#diagnostic-validate').disabled = true;
    const content = $('#diagnostic-edit').value;
    try {
      const result = await api(`validate/${record.kind}`, {
        content,
        input: record.input,
        requestId: record.request?.id,
      });
      if (session.runtime.disposed) return;
      session.ai.diagnostics[record.kind] = {
        ...record,
        ...result.diagnostic,
        rawText: record.rawText,
        accepted: true,
        resolvedIssues: [...(record.resolvedIssues || []), ...record.issues],
        repairs: [
          ...record.repairs,
          { message: '用户编辑校验文本后通过本地校验；原始返回保留供对照' },
          ...result.diagnostic.repairs,
        ],
      };
      render();
      $('#generation-diagnostics').close();
      await accept(record.kind, result.entry, record.input);
      toast('本地校验通过，已接收；没有重新调用模型。');
    } catch (failure) {
      if (session.runtime.disposed) return;
      if (failure.diagnostic) {
        session.ai.diagnostics[record.kind] = {
          ...record,
          ...failure.diagnostic,
          rawText: record.rawText,
          accepted: false,
          resolvedIssues: [...(record.resolvedIssues || []), ...record.issues],
          repairs: [...record.repairs, ...failure.diagnostic.repairs],
        };
        render();
      }
      $('#diagnostic-note').textContent = failure.message;
    } finally {
      $('#diagnostic-validate').disabled = false;
    }
  });
  const retryBtn = $('#diagnostic-retry');
  if (retryBtn) {
    events.on(retryBtn, 'click', () => {
      const record = current();
      if (!record || record.accepted) return;
      if (typeof record.onRetry === 'function') {
        if ($('#generation-diagnostics').open) $('#generation-diagnostics').close();
        void record.onRetry();
        return;
      }
      if (!onRetry) return;
      if ($('#generation-diagnostics').open) $('#generation-diagnostics').close();
      void onRetry(record.kind, record.input);
    });
  }
  return { record, show, refreshButtons, latest: (kind) => session.ai.diagnostics[kind] };
}
