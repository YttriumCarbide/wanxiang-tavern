import assert from 'node:assert/strict';
import path from 'node:path';
import { legacySession } from './legacy-session.mjs';

/** Delayed real assets prove readiness gates; reload proves persistent cache reuse. */
export async function sceneLoadingChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  let mainPage = null;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let releaseModel;
  const modelGate = new Promise((resolve) => {
    releaseModel = resolve;
  });
  let modelRequests = 0;
  await page.route('**/assets/inn.glb', async (route) => {
    modelRequests++;
    await modelGate;
    await route.continue();
  });
  try {
    await page.goto(baseURL + '/tavern.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#status [role="progressbar"]').waitFor();
    assert.equal(await page.evaluate(() => window.modelReady === true), false);
    assert(
      Number(await page.locator('#status [role="progressbar"]').getAttribute('aria-valuenow')) <
        100,
    );
    await page.screenshot({ path: path.join(output, 'tavern-loading.png') });
    releaseModel();
    await page.waitForFunction(() => window.modelReady === true, null, { timeout: 60000 });
    assert.equal(await page.locator('#status').count(), 0);
    assert.equal(modelRequests, 1);
    await page.reload();
    await page.waitForFunction(() => window.modelReady === true, null, { timeout: 60000 });
    assert.equal(modelRequests, 1, 'second entry reads the verified local model cache');
    await page.setViewportSize({ width: 667, height: 375 });
    let releaseImage;
    const imageGate = new Promise((resolve) => {
      releaseImage = resolve;
    });
    await page.route('**/assets/exploration/city-backgrounds/starbell.webp', async (route) => {
      await imageGate;
      await route.continue();
    });
    const navigation = page.goto(baseURL + '/street.html', { waitUntil: 'domcontentloaded' });
    await navigation;
    await page.locator('#street-status [role="progressbar"]').waitFor();
    assert.equal(await page.evaluate(() => window.modelReady === true), false);
    const bounds = await page.locator('.scene-loading').boundingBox();
    assert(
      bounds.x >= 0 &&
        bounds.y >= 0 &&
        bounds.x + bounds.width <= 668 &&
        bounds.y + bounds.height <= 376,
    );
    await page.screenshot({ path: path.join(output, 'street-loading-mobile.png') });
    releaseImage();
    await page.waitForFunction(() => window.modelReady && window.streetPreview, null, {
      timeout: 60000,
    });
    const loaded = await page.evaluate(() => {
      const images = [];
      window.streetPreview.model.root.traverse((mesh) => {
        if (mesh.material?.map) images.push(mesh.material.map.image);
      });
      return (
        images.length >= 1 &&
        new Set(images).size === 1 &&
        images.every((image) => image.complete && image.naturalWidth > 0)
      );
    });
    assert(loaded, 'the shared continuous painting is decoded before entering');
    await page.locator('#street-return').click();
    await page.waitForURL('**/tavern.html?return=city-center');
    await page.waitForFunction(() => window.modelReady === true, null, { timeout: 60000 });
    assert.equal(await page.locator('#status').count(), 0, 'return finishes scene loading');
    assert.equal(await page.evaluate(() => window.assetPreview.getState().current), 'streetDoor');
    await page.locator('canvas').evaluate(() => window.assetPreview.placeNow('bar'));
    await page.locator('#talk-open').waitFor({ state: 'visible' });
    assert.equal(modelRequests, 1, 'outdoor return also reuses the verified model cache');
    const transfer = await page.evaluate(async () => {
      const { createSceneLoading } = await import('/src/shared/scene-loading.js');
      let notify;
      const file = './assets/inn.glb';
      const element = document.createElement('div');
      const loading = createSceneLoading(element, 'Transfer', {
        assetStore: {
          manifest: async () => ({ files: { 'assets/inn.glb': { bytes: 100 } } }),
          image: async (_, progress) => {
            notify = progress;
            return new Image();
          },
        },
      });
      await loading.prepare([file]);
      const texture = await loading.texture(file);
      const meter = element.querySelector('[role="progressbar"]');
      const observer = new MutationObserver(() => {});
      observer.observe(meter, { attributes: true, attributeFilter: ['aria-valuenow'] });
      for (let loaded = 1; loaded <= 100; loaded++) notify({ loaded, total: 100, cached: true });
      const writesBeforeFrame = observer.takeRecords().length;
      await new Promise(requestAnimationFrame);
      const value = meter.getAttribute('aria-valuenow');
      const details = element.querySelector('.scene-loading-details small').textContent;
      notify({ loaded: 10, total: 100 });
      loading.fail(Error('test'));
      await new Promise(requestAnimationFrame);
      const phase = element.querySelector('.scene-loading-phase').textContent;
      observer.disconnect();
      texture.dispose();
      loading.dispose();
      return { writesBeforeFrame, value, details, phase };
    });
    assert.deepEqual(transfer, {
      writesBeforeFrame: 0,
      value: '88',
      details: '1/1 项 · 已复用本机缓存',
      phase: '载入失败：test',
    });
    const guards = await page.evaluate(async () => {
      const { createSceneLoading, createWorldLoadingOverlay } =
        await import('/src/shared/scene-loading.js');
      const loading = createSceneLoading(document.createElement('div'), 'Test', {
        persistent: true,
      });
      let finishCompile;
      let renders = 0;
      const compile = new Promise((resolve) => {
        finishCompile = resolve;
      });
      const finishing = loading.finish({
        compileAsync: () => compile,
        render: () => renders++,
      });
      loading.dispose();
      finishCompile();
      await finishing;
      const overlay = createWorldLoadingOverlay('Test');
      try {
        await overlay.transition('Test', {
          onCovered() {
            throw Error('transition callback');
          },
        });
      } catch (error) {
        const { worldBattleTransition } = await import('/src/app/world-battle-transition.js');
        let releaseStory;
        const storyGate = new Promise((resolve) => {
          releaseStory = resolve;
        });
        const entering = worldBattleTransition(async (ready) => {
          ready();
          await storyGate;
          return true;
        });
        await new Promise((resolve) => setTimeout(resolve, 450));
        const activeVeil = document.querySelector('.world-battle-transition');
        const completeProbe = document.createElement('div');
        completeProbe.className = 'scene-loading world-loading-scene complete';
        document.body.append(completeProbe);
        const completePointerEvents = getComputedStyle(completeProbe).pointerEvents;
        completeProbe.remove();
        const transitionLeak = {
          veilStillMounted: Boolean(activeVeil),
          completePointerEvents,
        };
        releaseStory();
        const entered = await entering;
        const result = {
          renders,
          hidden: overlay.element.hidden,
          error: error.message,
          entered,
          transitionLeak,
        };
        overlay.dispose();
        return result;
      }
    });
    assert.deepEqual(guards, {
      renders: 0,
      hidden: true,
      error: 'transition callback',
      entered: true,
      transitionLeak: {
        veilStillMounted: false,
        completePointerEvents: 'none',
      },
    });
    await page.goto(baseURL + '/artbook.html?scene=frost');
    await page.locator('#atlas-loading').waitFor({ state: 'hidden' });
    const creatureModel = '**/assets/crystal-beetle.glb';
    await page.route(creatureModel, (route) => route.fulfill({ status: 404 }));
    const failedCreature = await page.locator('canvas').evaluate(async (canvas) => {
      const addListener = canvas.addEventListener;
      let rendererStarts = 0;
      let rejections = 0;
      canvas.addEventListener = function (type, ...args) {
        if (type === 'webglcontextlost') rendererStarts++;
        return addListener.call(this, type, ...args);
      };
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            await window.artbook.select('crystal-beetle', true);
          } catch {
            rejections++;
          }
        }
      } finally {
        delete canvas.addEventListener;
      }
      return { rendererStarts, rejections };
    });
    assert.deepEqual(failedCreature, { rendererStarts: 0, rejections: 2 });
    await page.unroute(creatureModel);
    await page.evaluate(() => window.artbook.select('crystal-beetle', true));
    await page.locator('#atlas-loading').waitFor({ state: 'hidden' });

    mainPage = await browser.newPage({ viewport: { width: 1440, height: 836 } });
    mainPage.on('pageerror', (error) => errors.push(error.message));
    await legacySession(mainPage);
    await mainPage.goto(baseURL);
    await mainPage.waitForFunction(() => !!window.demo);
    await mainPage
      .frameLocator('#inn-frame iframe')
      .locator('canvas')
      .evaluate(
        () =>
          new Promise((resolve) => {
            const check = () => (window.modelReady ? resolve() : requestAnimationFrame(check));
            check();
          }),
      );
    await mainPage.waitForFunction(
      () =>
        !document.body.classList.contains('inn-scene-loading') &&
        !document.body.classList.contains('is-loading-overlay'),
    );
    const mainUiState = await mainPage.evaluate(async () => {
      const { createWorldLoadingOverlay } = await import('/src/shared/scene-loading.js');
      const notice = document.querySelector('.storage-notice');
      const corner = document.querySelector('.ledger-corner');
      const handle = document.querySelector('.ledger-edge-handle');
      const dailyHud = document.querySelector('#daily-hud');
      const isVisible = (el) =>
        Boolean(el && !el.hidden && getComputedStyle(el).visibility === 'visible');
      const initial = {
        sceneLoadingHidden: document.querySelector('#scene-loading')?.hidden === true,
        isLoadingOverlay: document.body.classList.contains('is-loading-overlay'),
        innSceneLoading: document.body.classList.contains('inn-scene-loading'),
        noticeHidden: Boolean(!notice || notice.hidden),
        noticeText: notice?.textContent || '',
        cornerVisible: isVisible(corner),
        handleVisible: isVisible(handle),
        dailyHudVisible: isVisible(dailyHud),
      };
      const overlay = createWorldLoadingOverlay('测试加载');
      overlay.show('测试加载');
      const during = {
        isLoadingOverlay: document.body.classList.contains('is-loading-overlay'),
        cornerVisibility: getComputedStyle(corner).visibility,
        handleVisibility: getComputedStyle(handle).visibility,
        dailyHudVisibility: getComputedStyle(dailyHud).visibility,
      };
      overlay.dispose();
      const after = {
        isLoadingOverlay: document.body.classList.contains('is-loading-overlay'),
        cornerVisible: isVisible(corner),
        handleVisible: isVisible(handle),
        dailyHudVisible: isVisible(dailyHud),
      };
      return { initial, during, after };
    });
    assert.deepEqual(mainUiState, {
      initial: {
        sceneLoadingHidden: true,
        isLoadingOverlay: false,
        innSceneLoading: false,
        noticeHidden: true,
        noticeText: '',
        cornerVisible: true,
        handleVisible: true,
        dailyHudVisible: true,
      },
      during: {
        isLoadingOverlay: true,
        cornerVisibility: 'hidden',
        handleVisibility: 'hidden',
        dailyHudVisibility: 'hidden',
      },
      after: {
        isLoadingOverlay: false,
        cornerVisible: true,
        handleVisible: true,
        dailyHudVisible: true,
      },
    });
    assert.deepEqual(errors, [], 'scene navigation has no initialization errors');
    return {
      modelCacheReused: true,
      measuredProgress: true,
      imageGate: true,
      mobile: true,
      outdoorReturn: true,
      artbookRecoversAfterMissingModel: true,
      mainUiOverlayGuard: true,
    };
  } finally {
    releaseModel();
    await mainPage?.close();
    await page.close();
  }
}
