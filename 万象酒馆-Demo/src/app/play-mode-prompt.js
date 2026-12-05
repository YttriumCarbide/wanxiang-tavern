import { normalizePlayMode } from '../generation-options.js';

const playModes = [
  [
    'node2PlayMode',
    '第 2 节点 · 旅途事件',
    '预设稳妥／常规／险招档位与既定文本，零等待、省流量',
    '调用聊天接口结合补充发言实时裁定与演出，自由度更高',
  ],
  [
    'node4PlayMode',
    '第 4 节点 · 自由探索',
    '变量 API 后台生成可点击调查点，进场直接骰点推进',
    '保留 commonState 与自由 RP，支持自由输入交涉推理',
  ],
  [
    'invitationPlayMode',
    '日常 · 约见事件',
    '固定三幕三抉择与专属回馈，点选即演零等待衔接',
    '保留三幕精简框架，每幕交谈实时调用聊天接口互动',
  ],
];

export function createPlayModePrompt(events) {
  const dialog = document.createElement('dialog');
  dialog.id = 'play-mode-setup';
  dialog.className = 'play-mode-dialog';
  dialog.setAttribute('aria-labelledby', 'play-mode-setup-title');
  dialog.innerHTML = `
    <form>
      <h2 id="play-mode-setup-title">选择游玩模式</h2>
      ${playModes
        .map(
          ([key, title, fast, free]) => `
            <fieldset>
              <legend>${title}</legend>
              <div class="play-mode-choices">
                <label><input type="radio" name="${key}" value="new" />
                  <span><strong>快速模式</strong>${fast}</span>
                </label>
                <label><input type="radio" name="${key}" value="old" />
                  <span><strong>自由模式</strong>${free}</span>
                </label>
              </div>
            </fieldset>`,
        )
        .join('')}
      <footer>
        <p>之后随时可在右上角设置面板中切换。</p>
        <button class="primary" type="submit">确认并进入序章</button>
      </footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  let resolveSelection;

  function close() {
    if (!dialog.open) return;
    const selections = Object.fromEntries(new FormData(form));
    dialog.close();
    resolveSelection(selections);
  }

  for (const [element, eventName] of [
    [form, 'submit'],
    [dialog, 'cancel'],
  ]) {
    events.on(element, eventName, (event) => {
      event.preventDefault();
      close();
    });
  }

  return {
    open(initialOptions) {
      for (const [key] of playModes) {
        form.elements.namedItem(key).value = normalizePlayMode(initialOptions[key]);
      }
      return new Promise((resolve) => {
        resolveSelection = resolve;
        dialog.showModal();
      });
    },
    close,
    dispose() {
      close();
      dialog.remove();
    },
  };
}
