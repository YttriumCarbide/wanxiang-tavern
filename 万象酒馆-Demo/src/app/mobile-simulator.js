const DEVICE_PRESETS = Object.freeze([
  { id: 'island', label: '844 × 390', width: 844, height: 390 },
  { id: 'android', label: '800 × 360', width: 800, height: 360 },
  { id: 'short', label: '780 × 310', width: 780, height: 310 },
  { id: 'compact', label: '667 × 375', width: 667, height: 375 },
]);

function gameUrl(layout) {
  const url = new URL('./', location.href);
  url.searchParams.set('display', 'landscape');
  url.searchParams.set('layout', layout);
  return url.href;
}

export function mountMobileSimulator() {
  document.body.classList.add('mobile-sim-host');
  const root = document.createElement('main');
  root.id = 'mobile-simulator';
  root.innerHTML = `
    <header class="mobile-sim-toolbar">
      <div class="mobile-sim-brand">手游 UI 工作台</div>
      <div class="mobile-sim-controls" aria-label="设备与界面模拟">
        <div class="mobile-sim-presets" role="group" aria-label="手机横屏视口">
          ${DEVICE_PRESETS.map(({ id, label }) => `<button type="button" data-sim-preset="${id}">${label}</button>`).join('')}
        </div>
        <label class="mobile-sim-scene-label" for="mobile-sim-scene">跳转界面</label>
        <select id="mobile-sim-scene" aria-label="选择要预览的界面">
          <option value="inn">酒馆</option>
          <option value="prep-overview">编队总览</option>
          <option value="prep-inspect">角色详情</option>
          <option value="ai-settings">AI 设置</option>
          <option value="equipment-exchange">装备兑换台</option>
          <option value="void-shop">虚空商店</option>
          <option value="saves">存档</option>
          <option value="battle">战斗</option>
        </select>
        <button type="button" data-sim-jump>打开</button>
        <button type="button" data-sim-safe aria-pressed="false">安全区</button>
        <button type="button" data-sim-keyboard aria-pressed="false">软键盘</button>
        <button type="button" data-sim-rotate aria-pressed="false">旋转 90°</button>
        <button type="button" data-sim-touch aria-pressed="false">触摸仿真</button>
        <button type="button" data-sim-radar aria-pressed="false">热区 / 滚动雷达</button>
        <button type="button" data-sim-compare aria-pressed="false">对照 PC</button>
      </div>
      <output id="mobile-sim-status" aria-live="polite">加载手机游戏画面中…</output>
    </header>
    <section class="mobile-sim-stage" aria-label="游戏预览">
      <div class="mobile-sim-canvas" id="mobile-sim-mobile-canvas">
        <div class="mobile-sim-device-wrap" id="mobile-sim-mobile-wrap">
          <div class="mobile-sim-device" id="mobile-sim-device">
            <iframe id="mobile-sim-frame" title="手机横屏游戏画面" allow="fullscreen; autoplay"></iframe>
            <div class="mobile-sim-notch" aria-hidden="true"><i></i><i></i></div>
            <div id="mobile-sim-touch-layer" aria-hidden="true"></div>
            <div id="mobile-sim-radar-layer" aria-hidden="true"></div>
          </div>
        </div>
      </div>
      <div class="mobile-sim-canvas mobile-sim-desktop-canvas" id="mobile-sim-desktop-canvas" hidden>
        <div class="mobile-sim-device-wrap" id="mobile-sim-desktop-wrap">
          <div class="mobile-sim-device mobile-sim-desktop-device">
            <iframe id="mobile-sim-desktop-frame" title="PC 游戏画面对照"></iframe>
          </div>
        </div>
      </div>
    </section>`;
  document.body.append(root);

  const stage = root.querySelector('.mobile-sim-stage');
  const mobileCanvas = root.querySelector('#mobile-sim-mobile-canvas');
  const mobileWrap = root.querySelector('#mobile-sim-mobile-wrap');
  const device = root.querySelector('#mobile-sim-device');
  const frame = root.querySelector('#mobile-sim-frame');
  const desktopCanvas = root.querySelector('#mobile-sim-desktop-canvas');
  const desktopWrap = root.querySelector('#mobile-sim-desktop-wrap');
  const desktopDevice = root.querySelector('.mobile-sim-desktop-device');
  const desktopFrame = root.querySelector('#mobile-sim-desktop-frame');
  const radar = root.querySelector('#mobile-sim-radar-layer');
  const touchLayer = root.querySelector('#mobile-sim-touch-layer');
  const status = root.querySelector('#mobile-sim-status');
  const state = {
    width: DEVICE_PRESETS[0].width,
    height: DEVICE_PRESETS[0].height,
    safe: false,
    keyboard: false,
    rotated: false,
    touch: false,
    radar: false,
    compare: false,
  };
  let activeTouch = null;
  let desktopLoaded = false;

  const setStatus = (message) => {
    status.textContent = message;
  };

  function applyEnvironment() {
    const frameDocument = frame.contentDocument;
    if (!frameDocument) return;
    const html = frameDocument.documentElement;
    if (state.safe) {
      html.style.setProperty('--safe-left', '44px');
      html.style.setProperty('--safe-right', '44px');
      html.style.setProperty('--safe-bottom', '16px');
      device.classList.add('has-notch');
    } else {
      html.style.removeProperty('--safe-left');
      html.style.removeProperty('--safe-right');
      html.style.removeProperty('--safe-bottom');
      device.classList.remove('has-notch');
    }
    if (state.keyboard) html.dataset.mobileKeyboard = 'open';
    else delete html.dataset.mobileKeyboard;
    document.body.classList.toggle('mobile-sim-rotated', state.rotated);
  }

  function resizeOne(canvas, wrap, target, width, height) {
    const availableWidth = Math.max(1, canvas.clientWidth - 24);
    const availableHeight = Math.max(1, canvas.clientHeight - 24);
    const scale = Math.min(1, availableWidth / width, availableHeight / height);
    wrap.style.width = `${width * scale}px`;
    wrap.style.height = `${height * scale}px`;
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;
    target.style.setProperty('--sim-scale', String(scale));
  }

  function resizeStage() {
    stage.classList.toggle('is-comparing', state.compare);
    desktopCanvas.hidden = !state.compare;
    const mobileHeight = state.keyboard ? 175 : state.height;
    resizeOne(mobileCanvas, mobileWrap, device, state.width, mobileHeight);
    resizeOne(desktopCanvas, desktopWrap, desktopDevice, 1280, 720);
  }

  function applyViewport() {
    const visibleHeight = state.keyboard ? 175 : state.height;
    device.style.width = `${state.width}px`;
    device.style.height = `${visibleHeight}px`;
    frame.classList.toggle('is-rotated', state.rotated);
    frame.style.width = `${state.rotated ? visibleHeight : state.width}px`;
    frame.style.height = `${state.rotated ? state.width : visibleHeight}px`;
    resizeStage();
    applyEnvironment();
    if (state.radar) scanRadar();
  }

  function frameWindow() {
    try {
      return frame.contentWindow;
    } catch {
      return null;
    }
  }

  function visible(element) {
    const bounds = element.getBoundingClientRect();
    const style = element.ownerDocument.defaultView.getComputedStyle(element);
    return (
      bounds.width > 2 &&
      bounds.height > 2 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number(style.opacity) > 0
    );
  }

  function scanRadar() {
    radar.replaceChildren();
    if (!state.radar) return;
    const doc = frame.contentDocument;
    const win = frameWindow();
    if (!doc || !win) return;
    const frameBounds = frame.getBoundingClientRect();
    const radarBounds = radar.getBoundingClientRect();
    const scaleX = frameBounds.width / Math.max(1, win.innerWidth);
    const scaleY = frameBounds.height / Math.max(1, win.innerHeight);
    const smallTargets = [];
    const overflowRegions = [];
    const controls = doc.querySelectorAll(
      'button,a,summary,select,input:not([type="hidden"]),textarea,[role="button"],[role="tab"]',
    );
    for (const element of controls) {
      if (!visible(element)) continue;
      const bounds = element.getBoundingClientRect();
      if (bounds.width < 40 || bounds.height < 40) smallTargets.push({ element, bounds });
    }
    for (const element of doc.querySelectorAll('body *')) {
      if (!visible(element)) continue;
      const style = win.getComputedStyle(element);
      const horizontal =
        /(auto|scroll)/u.test(style.overflowX) && element.scrollWidth > element.clientWidth + 2;
      const vertical =
        /(auto|scroll)/u.test(style.overflowY) && element.scrollHeight > element.clientHeight + 16;
      if (!horizontal && !vertical) continue;
      const bounds = element.getBoundingClientRect();
      overflowRegions.push({ element, bounds });
    }
    const paint = ({ element, bounds }, kind) => {
      const box = document.createElement('i');
      box.className = `mobile-sim-radar-box is-${kind}`;
      const rotatedBounds = state.rotated
        ? {
            left: ((win.innerHeight - bounds.bottom) / win.innerHeight) * frameBounds.width,
            top: (bounds.left / win.innerWidth) * frameBounds.height,
            width: (bounds.height / win.innerHeight) * frameBounds.width,
            height: (bounds.width / win.innerWidth) * frameBounds.height,
          }
        : {
            left: bounds.left * scaleX,
            top: bounds.top * scaleY,
            width: bounds.width * scaleX,
            height: bounds.height * scaleY,
          };
      box.style.left = `${frameBounds.left + rotatedBounds.left - radarBounds.left}px`;
      box.style.top = `${frameBounds.top + rotatedBounds.top - radarBounds.top}px`;
      box.style.width = `${rotatedBounds.width}px`;
      box.style.height = `${rotatedBounds.height}px`;
      box.title =
        element.getAttribute('aria-label') ||
        element.textContent.trim().slice(0, 60) ||
        element.tagName.toLowerCase();
      radar.append(box);
    };
    smallTargets.forEach((target) => paint(target, 'small-target'));
    overflowRegions.forEach((region) => paint(region, 'overflow'));
    setStatus(
      `触控热区不足 40px：${smallTargets.length} · 可滚动 / 溢出区域：${overflowRegions.length}`,
    );
  }

  async function readyGame() {
    const win = frameWindow();
    const started = Date.now();
    while (win && !win.demo && Date.now() - started < 20000)
      await new Promise((resolve) => setTimeout(resolve, 100));
    if (!win?.demo) throw new Error('手机游戏仍在加载，稍后再试');
    return win;
  }

  function closeDialogs(win) {
    for (const dialog of win.document.querySelectorAll('dialog[open]')) dialog.close();
  }

  async function jumpToScene(scene) {
    try {
      const win = await readyGame();
      closeDialogs(win);
      if (scene !== 'battle' && win.demo.getStatus?.().mode === 'battle')
        await win.demo.returnInn?.();
      const click = (selector) => {
        const element = win.document.querySelector(selector);
        if (!element) throw new Error(`当前画面找不到 ${selector}`);
        element.click();
        return element;
      };
      if (scene === 'prep-overview' || scene === 'prep-inspect') {
        click('#party-toggle');
        if (scene === 'prep-inspect') {
          const inspect = win.document.querySelector('#party-panel [data-mobile-inspect="status"]');
          if (!inspect) throw new Error('当前队伍没有可查看的角色');
          inspect.click();
        }
      } else if (scene === 'ai-settings') click('#ai-open');
      else if (scene === 'equipment-exchange') {
        click('#party-toggle');
        click('#party-panel [data-prepare-exchange]');
      } else if (scene === 'void-shop') {
        click('#party-toggle');
        click('#party-panel [data-prepare-buy]');
      } else if (scene === 'saves') click('#saves-open');
      else if (scene === 'battle') await win.demo.startBattle();
      applyEnvironment();
      setStatus(`已打开：${root.querySelector('#mobile-sim-scene option:checked').textContent}`);
      if (state.radar) scanRadar();
    } catch (error) {
      setStatus(error.message || '界面跳转失败');
    }
  }

  function dispatchTouch(type, x, y) {
    const doc = frame.contentDocument;
    const win = frameWindow();
    if (!doc || !win) return;
    const bounds = frame.getBoundingClientRect();
    let clientX = ((x - bounds.left) / Math.max(1, bounds.width)) * win.innerWidth;
    let clientY = ((y - bounds.top) / Math.max(1, bounds.height)) * win.innerHeight;
    if (state.rotated) {
      const screenX = (x - bounds.left) / Math.max(1, bounds.width);
      const screenY = (y - bounds.top) / Math.max(1, bounds.height);
      clientX = screenY * win.innerWidth;
      clientY = (1 - screenX) * win.innerHeight;
    }
    if (type === 'touchstart') activeTouch = doc.elementFromPoint(clientX, clientY) || doc.body;
    const target = activeTouch || doc.elementFromPoint(clientX, clientY) || doc.body;
    try {
      const touch = new win.Touch({
        identifier: 1,
        target,
        clientX,
        clientY,
        screenX: clientX,
        screenY: clientY,
        pageX: clientX + win.scrollX,
        pageY: clientY + win.scrollY,
        radiusX: 1,
        radiusY: 1,
        rotationAngle: 0,
        force: type === 'touchend' ? 0 : 1,
      });
      const touches = type === 'touchend' || type === 'touchcancel' ? [] : [touch];
      target.dispatchEvent(
        new win.TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches,
          targetTouches: touches,
          changedTouches: [touch],
        }),
      );
    } catch {
      target.dispatchEvent(
        new win.PointerEvent(type.replace('touch', 'pointer'), {
          bubbles: true,
          cancelable: true,
          pointerType: 'touch',
          clientX,
          clientY,
          isPrimary: true,
          pointerId: 1,
        }),
      );
    }
    if (type === 'touchend' || type === 'touchcancel') activeTouch = null;
  }

  root.addEventListener('click', (event) => {
    const presetButton = event.target.closest('[data-sim-preset]');
    if (presetButton) {
      const preset = DEVICE_PRESETS.find(({ id }) => id === presetButton.dataset.simPreset);
      if (!preset) return;
      state.width = preset.width;
      state.height = preset.height;
      state.keyboard = false;
      root.querySelectorAll('[data-sim-preset]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button === presetButton));
      });
      root.querySelector('[data-sim-keyboard]').setAttribute('aria-pressed', 'false');
      applyViewport();
      setStatus(`视口 ${preset.width} × ${preset.height}`);
      return;
    }
    const toggle = event.target.closest(
      '[data-sim-safe], [data-sim-keyboard], [data-sim-rotate], [data-sim-touch], [data-sim-radar], [data-sim-compare]',
    );
    if (toggle) {
      const attribute = toggle.getAttributeNames().find((name) => name.startsWith('data-sim-'));
      const key = attribute?.replace('data-sim-', '');
      const stateKey = key === 'rotate' ? 'rotated' : key;
      if (!key || !(stateKey in state)) return;
      if (key === 'keyboard' && state.rotated) {
        setStatus('请先关闭 90° 旋转，再模拟软键盘');
        return;
      }
      state[stateKey] = !state[stateKey];
      toggle.setAttribute('aria-pressed', String(state[stateKey]));
      if (key === 'compare' && state.compare && !desktopLoaded) {
        desktopFrame.src = gameUrl('desktop');
        desktopLoaded = true;
      }
      if (key === 'touch') touchLayer.classList.toggle('is-active', state.touch);
      if (key === 'radar') scanRadar();
      if (key === 'compare' || key === 'keyboard') applyViewport();
      else {
        applyEnvironment();
        if (key === 'rotate') {
          applyViewport();
          setStatus(
            state.rotated
              ? '竖屏视口已旋转 90°；触摸仿真可发送手势'
              : `视口 ${state.width} × ${state.height}`,
          );
        } else if (key === 'safe')
          setStatus(state.safe ? '已模拟左右刘海与底部手势安全区' : '安全区遮罩已关闭');
        else if (key === 'touch')
          setStatus(state.touch ? '触摸仿真已开启：在画面上拖动发送触摸手势' : '触摸仿真已关闭');
      }
      return;
    }
    if (event.target.closest('[data-sim-jump]'))
      jumpToScene(root.querySelector('#mobile-sim-scene').value);
  });

  touchLayer.addEventListener('pointerdown', (event) => {
    if (!state.touch) return;
    event.preventDefault();
    activeTouch = null;
    touchLayer.setPointerCapture(event.pointerId);
    dispatchTouch('touchstart', event.clientX, event.clientY);
  });
  touchLayer.addEventListener('pointermove', (event) => {
    if (!state.touch || !touchLayer.hasPointerCapture(event.pointerId) || !activeTouch) return;
    event.preventDefault();
    dispatchTouch('touchmove', event.clientX, event.clientY);
  });
  touchLayer.addEventListener('pointerup', (event) => {
    if (!state.touch || !activeTouch) return;
    dispatchTouch('touchend', event.clientX, event.clientY);
    touchLayer.releasePointerCapture(event.pointerId);
  });
  touchLayer.addEventListener('pointercancel', (event) => {
    if (!activeTouch) return;
    dispatchTouch('touchcancel', event.clientX, event.clientY);
    activeTouch = null;
  });
  frame.addEventListener('load', () => {
    applyEnvironment();
    if (state.radar) scanRadar();
    setStatus('手机游戏画面已就绪');
  });
  desktopFrame.addEventListener('load', () => setStatus('PC 对照画面已就绪'));
  frame.src = gameUrl('mobile');
  applyViewport();
  const observer = new ResizeObserver(resizeStage);
  observer.observe(stage);
  window.addEventListener('resize', resizeStage, { passive: true });
}
