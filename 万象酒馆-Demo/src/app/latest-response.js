import { createRawResponse } from './raw-response.js';
import { API_LABELS } from './first-run-rules.js';

/** The latest received model response belongs to this page, never saves or AI context. */
export function createLatestResponse(context) {
  const button = document.querySelector('#generation-review');
  const home = document.createComment('Latest response button');
  button.before(home);
  const viewer = createRawResponse(context.events, 'latest-api-response', '上次 API 返回');
  let latest = null;
  let latestKind = null;
  const byKind = new Map();
  button.hidden = false;
  button.disabled = false;
  button.textContent = '原始返回';
  button.title = '查看最近一次 API 回复';
  function show(preferredKind = null) {
    const activeKind =
      preferredKind && byKind.has(preferredKind) ? preferredKind : latestKind || '';
    const target = (activeKind && byKind.get(activeKind)) || latest;
    const tabItems = [...byKind.keys()].map((key) => ({
      key,
      label: API_LABELS[key] || key,
    }));
    viewer.show(
      target || {
        message: '本页尚未收到 API 回复。',
        diagnostic: { rawText: '暂无返回。调用 API 后，这里会显示最近一次收到的回复。' },
      },
      {
        tabItems,
        activeTab: activeKind,
        onSelectTab: (nextKind) => show(nextKind),
      },
    );
  }
  context.events.on(button, 'click', () => show());
  const stage = document.querySelector('#gal-stage');
  const place = () => {
    const host = stage.hidden ? home.parentNode : stage.querySelector('.gal-controls');
    if (button.parentNode !== host) {
      if (stage.hidden) home.after(button);
      else host.append(button);
    }
  };
  const observer = new MutationObserver(place);
  observer.observe(stage, { attributes: true, attributeFilter: ['hidden'] });
  return {
    show,
    record(kind, result, failure = null) {
      if (context.session.runtime.disposed) return;
      const diagnostic = (failure || result)?.diagnostic;
      const raw = diagnostic?.rawText || result?.rawText;
      const body = raw || result?.content;
      latest = {
        message: `${API_LABELS[kind] || kind} · ${failure ? '调用失败' : '已收到回复'}${raw ? '' : '（接口未提供模型原文，以下为实际返回的数据）'}${failure ? `\n${failure.message}` : ''}`,
        diagnostic: {
          rawText: body || (failure ? failure.message : JSON.stringify(result, null, 2)),
        },
      };
      latestKind = kind;
      byKind.set(kind, latest);
      button.title = `查看上次${API_LABELS[kind] || kind}返回`;
    },
    dispose() {
      observer.disconnect();
      home.after(button);
      home.remove();
      viewer.dispose();
      latest = null;
      latestKind = null;
      byKind.clear();
    },
  };
}
