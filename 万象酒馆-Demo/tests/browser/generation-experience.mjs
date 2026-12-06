import assert from 'node:assert/strict';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { legacySession } from './legacy-session.mjs';
import { newLibrary } from '../../src/ai/library.js';
import { completeExploration } from '../../src/exploration.js';
import { worldFixture } from '../fixtures/multiverse.js';
import { mapResponse } from '../../src/ai/pipeline/map-request.js';
import { normalizeScript } from '../../src/ai/contracts.js';
import { dungeonMemoryText, memoryHash } from '../../src/memory.js';
import { expandedHallPosition } from '../../src/content/tavern-layout.js';
import { tavernPresetFixture } from '../fixtures/ai.js';

export async function generationExperienceChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  const errors = [],
    mapCalls = [],
    scriptCalls = [];
  let releaseChat;
  let announceChat;
  const chatStarted = new Promise((resolve) => {
    announceChat = resolve;
  });
  const library = newLibrary();
  library.inventory.ether = 100;
  for (let sequence = 0; sequence < 6; sequence++) {
    const node = library.exploration.ruins.frontier[0];
    const id = 'journey-' + sequence;
    library.scripts.push({
      id,
      schemaVersion: 4,
      title: '章节' + sequence,
      tags: [],
      story: Array.from({ length: 5 }, (_, index) => `真实正文 ${sequence}-${index}`),
      npcs: [],
      items: [],
      nextHook: { setting: '' },
      exploration: structuredClone(node),
    });
    library.history.push({
      runId: id,
      scriptId: id,
      nodeId: node.id,
      map: 'ruins',
      complete: true,
      title: '章节' + sequence,
      lines: Array.from({ length: 5 }, (_, encounter) => ({
        speaker: '旁白',
        text: `真实正文 ${sequence}-${encounter}`,
        encounter,
        stage: 'before',
      })),
    });
    const record = library.history.at(-1);
    record.summary = {
      text: '整趟副本摘要：' + record.title,
      sourceHash: memoryHash(dungeonMemoryText(record)),
    };
    completeExploration(library.exploration, node, { runId: id, title: '章节' + sequence });
  }
  await legacySession(page, { enableAi: true });
  await page.addInitScript((value) => {
    if (location.origin === 'null' || sessionStorage.getItem('experience-seeded')) return;
    localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(value));
    localStorage.setItem(
      'wanxiang.generation-options.v1',
      JSON.stringify({
        developerMode: true,
        allowRetreat: true,
        skipAiGeneration: false,
      }),
    );
    sessionStorage.setItem('experience-seeded', 'true');
  }, library);
  page.on('pageerror', (failure) => errors.push(failure.message));
  async function post(route, data) {
    const response = await page.request.post(new URL('/api/ai/' + route, baseURL).href, { data });
    const result = await response.json();
    assert(response.ok(), result.error);
    return result;
  }
  async function innReady() {
    const frame = page.frameLocator('#inn-frame iframe');
    await frame.locator('#status').waitFor({ state: 'detached', timeout: 60000 });
    return frame;
  }
  async function shelf() {
    const frame = await innReady();
    await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('bookshelf'));
    await frame.locator('#bookshelf-archives').click();
    await page.locator('#archive-dialog').waitFor({ state: 'visible' });
    await page.locator('#archive-dialog [data-archive-tab="records"]').click();
  }
  try {
    await page.route('**/api/ai/generate/chat', async (route) => {
      await new Promise((resolve) => {
        releaseChat = resolve;
        announceChat();
      });
      await route.fulfill({
        json: {
          content: '我在这里等你。',
          usage: {},
          request: { tokens: { inputEstimate: 20 }, warnings: [] },
        },
      });
    });
    await page.route('**/api/ai/generate/map', async (route) => {
      const input = route.request().postDataJSON();
      mapCalls.push(input);
      const raw = {
        ...worldFixture(),
        map: 'ruins',
        goals: ['前往北港接回失踪商队', '到山城拜访解咒学者', '进入地下水道修复星盘'],
      };
      await route.fulfill({
        json: {
          world: mapResponse(JSON.stringify(raw), input),
          request: { tokens: { inputEstimate: 100 } },
        },
      });
    });
    await page.route('**/api/ai/generate/script', async (route) => {
      const input = route.request().postDataJSON();
      scriptCalls.push(input);
      const ids = worldFixture().enemies.map((enemy) => enemy.id);
      const entry = normalizeScript(
        {
          schemaVersion: 4,
          story: Array.from(
            { length: 5 },
            (_, index) => '旅人沿着北港货单找到了第' + index + '份证据。',
          ),
          data: {
            title: '继续探索的航路',
            tags: ['港口'],
            npcs: [],
            items: [],
            nextHook: { setting: '前往山城' },
            encounters: [...Array(4).fill({ enemyIds: [ids[0]] }), { enemyIds: [ids[2]] }],
          },
        },
        'continuation-script',
      );
      await route.fulfill({
        json: {
          entry,
          diagnostic: {
            kind: 'script',
            rawText: 'fixture',
            candidateText: '{}',
            issues: [],
            repairs: [],
            request: {
              messages: [],
              warnings: [],
              tokens: {
                inputEstimate: 100,
                contentTokens: 100,
                overheadEstimate: 0,
                responseFormatTokens: 0,
                maxOutput: 8192,
                perMessage: [],
              },
            },
          },
        },
      });
    });
    await page.goto(baseURL);
    await page.waitForFunction(() => !!window.demo);
    assert.equal(
      await page
        .locator('.app-header #memory-open,.app-header #archives-open,.app-header #records-open')
        .count(),
      0,
    );
    await page.locator('#ai-open').click();
    await page.locator('#ai-provider').selectOption('vertex');
    assert.equal(await page.locator('#ai-vertexAuth').inputValue(), 'service-account');
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const account = JSON.stringify({
      type: 'service_account',
      project_id: 'tavern-fixture',
      client_email: 'test@tavern-fixture.iam.gserviceaccount.com',
      private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    });
    await page.locator('#ai-service-account').fill(account);
    await page.locator('#ai-service-validate').click();
    await page.locator('#ai-service-status').filter({ hasText: 'JSON 有效' }).waitFor();
    await page.locator('#ai-model').fill('my-manual-model');
    await page.locator('#ai-profile-save').click();
    await page.locator('#ai-status').filter({ hasText: '已保存' }).waitFor();
    const profiles = await (await page.request.get(baseURL + '/api/ai/config')).json();
    assert.equal(profiles.character.vertexProject, 'tavern-fixture');
    assert.equal(profiles.character.hasApiKey, true);
    assert(!JSON.stringify(profiles).includes('PRIVATE KEY'));
    await page.screenshot({ path: path.join(output, 'vertex-service-json.png') });
    await page.locator('#ai-close').click();

    const frame = await innReady();
    for (const from of ['table', 'fate', 'table2', 'gate']) {
      const blockers = await frame.locator('canvas').evaluate(async (_, place) => {
        const THREE = await import('/vendor/build/three.module.js');
        const view = window.assetPreview;
        view.placeNow(place);
        const anchor = new THREE.Vector3(...view.places.bookshelf.anchor);
        view.camera.lookAt(anchor);
        view.look(view.camera.rotation.y, view.camera.rotation.x);
        const direction = anchor.clone().sub(view.camera.position);
        const ray = new THREE.Raycaster(
          view.camera.position,
          direction.clone().normalize(),
          0,
          direction.length() - 0.22,
        );
        return ray.intersectObject(view.model, true).map((hit) => hit.object.name);
      }, from);
      assert.deepEqual(blockers, [], 'Bookshelf marker is visible from ' + from);
      const button = frame.locator('.spot[data-place="bookshelf"]:enabled');
      await button.waitFor({ state: 'visible' });
      if (from === 'fate')
        await page.screenshot({ path: path.join(output, 'bookshelf-approach-marker.png') });
      await button.click();
      await frame.locator('#bookshelf-archives').waitFor({ state: 'visible' });
      assert.equal(
        await frame.locator('canvas').evaluate(() => window.assetPreview.getState().current),
        'bookshelf',
      );
    }
    const bounds = await frame.locator('canvas').evaluate(async () => {
      const THREE = await import('/vendor/build/three.module.js');
      const view = window.assetPreview;
      const bookcase = view.model.getObjectByName('16_Arcane_Bookcase');
      const box = new THREE.Box3().setFromObject(bookcase);
      return { min: box.min.toArray(), max: box.max.toArray() };
    });
    const [wallMin] = expandedHallPosition([5.3, 0, 0]);
    const [wallMax] = expandedHallPosition([6.1, 0, 0]);
    assert(
      bounds.min[0] > wallMin && bounds.max[0] < wallMax,
      'Bookcase stands against the east wall',
    );
    await page.screenshot({ path: path.join(output, 'bookshelf-against-wall.png') });
    await shelf();
    assert.equal(
      await page
        .locator('#memory-open, #chat-memory-open, #memory-generate, .memory-settings')
        .count(),
      0,
    );
    assert.match(await page.locator('.records-reading-content').textContent(), /整趟副本摘要：/);
    await page.locator('#archive-close').click();

    await page.locator('#ai-worldbooks').click();
    await page.locator('#world-book-select').selectOption('tavern-summary');
    const memories = page.locator('#world-entry-list [data-world-row]');
    assert((await memories.count()) >= 6);
    await memories.first().locator('[data-world-uid]').click();
    const firstMemory = memories.first().locator('textarea[data-world-field="content"]');
    await firstMemory.fill('玩家私人的旅途总结。');
    await page.locator('#world-save').click();
    await page.waitForFunction(() =>
      Object.values(demo.getLibrary().summaryWorldbook.entries).some(
        (entry) => entry.content === '玩家私人的旅途总结。',
      ),
    );
    await page.locator('#world-close').click();
    await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('table'));
    await page.locator('[data-daily="chat"]').click();
    await page.locator('#chat-input').fill('我在这里等下一段故事。');
    await page.locator('#chat-send').click();
    await page.locator('#ledger-handle[data-request-state="pending"]').waitFor();
    await chatStarted;
    assert.equal(await page.locator('#saves-open').isDisabled(), true);
    const handleBox = await page.locator('#ledger-handle').boundingBox();
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(Math.max(10, handleBox.x - 140), handleBox.y + handleBox.height / 2, {
      steps: 6,
    });
    await page.mouse.up();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    await page.locator('[data-ledger-fg-api]').waitFor({ state: 'visible' });
    await page.locator('[data-request-stop="chat"]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#ledger-drawer #workshop-open').isDisabled(), false);
    await page.locator('#ledger-close').click();
    await page.locator('#ledger-drawer').waitFor({ state: 'hidden' });
    await page.locator('#ledger-handle[data-request-state="pending"]').waitFor();
    const workshopButton = page.locator('[data-workshop-wait]');
    assert.equal(await workshopButton.count(), 0);
    assert.equal(await page.locator('[data-request-arcade]').count(), 0);
    assert(releaseChat);
    releaseChat();
    await page.locator('[data-request-stop="chat"]').waitFor({ state: 'detached' });
    await page.locator('#ledger-handle[data-request-state="ready"]').waitFor();
    await page.locator('#gal-stage [data-gal="close"]').click();
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    assert.equal((await page.evaluate(() => demo.getLibrary())).inventory.ether, 100);
    const sharedControls = await page.evaluate(async () => {
      const { createRequestControls } = await import('/src/app/request-controls.js');
      const client = createRequestControls(
        {
          request: async () => ({}),
          dispose() {},
        },
        undefined,
        () => ({ begin() {}, finish() {}, open() {} }),
      );
      const kinds = ['character', 'script', 'chat', 'quick-chat', 'variable', 'map'];
      const requests = kinds.map((kind) => client.request('generate/' + kind, {}));
      const stops = document.querySelectorAll('[data-request-stop]').length;
      const games = document.querySelectorAll('[data-workshop-wait]').length;
      await Promise.all(requests);
      client.dispose();
      return { stops, games, remaining: document.querySelectorAll('.api-request-control').length };
    });
    assert.deepEqual(sharedControls, { stops: 6, games: 0, remaining: 0 });

    await post('config', {
      kind: 'script',
      baseUrl: 'http://127.0.0.1:9999/v1',
      model: 'continuation-fixture',
      tokenField: 'max_tokens',
      maxTokens: 8192,
    });
    const preset = await post('prompts/save', { preset: tavernPresetFixture() });
    await post('prompts/select', { kind: 'script', id: preset.preset.id });
    const nextFrame = await innReady();
    await nextFrame.locator('canvas').evaluate(() => window.assetPreview.placeNow('gate'));
    await nextFrame.locator('#enter').click();
    await page.locator('#destination-region-confirm').click();
    await page.locator('#destination-start').click();
    await page.locator('#destination-dialog').waitFor({ state: 'hidden' });
    await page.locator('#ledger-handle[data-request-state="ready"]').waitFor();
    const readyBanner = page.locator('#script-ready-banner');
    await readyBanner.waitFor({ state: 'visible' });
    const readyBannerBox = await readyBanner.boundingBox();
    const viewport = page.viewportSize();
    assert(readyBannerBox && viewport);
    assert.equal(await readyBanner.evaluate((node) => getComputedStyle(node).position), 'fixed');
    assert(readyBannerBox.x > viewport.width / 2 && readyBannerBox.y > viewport.height / 2);
    const preparedId = await page.evaluate(() => demo.getLibrary().prepared);
    await page.reload();
    await readyBanner.waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => demo.getLibrary().prepared), preparedId);
    await page.locator('#ledger-handle').click();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    const departButton = page
      .locator('.api-background-status button')
      .filter({ hasText: '进入副本' });
    await departButton.waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(output, 'continuation-world-ready.png') });
    assert.equal(mapCalls.length, 1);
    assert.equal(mapCalls[0].continuation.completedStories.length, 6);
    assert.equal(scriptCalls.length, 1);
    await departButton.click();
    await page.waitForFunction(
      () => demo.getStatus().mode === 'battle' && !demo.getStatus().animating,
      null,
      { timeout: 60000 },
    );
    assert.equal(scriptCalls.length, 1);
    assert.equal(scriptCalls[0].exploration.world.goals.length, 3);
    assert(
      (await page.evaluate(() => demo.getState())).enemyIds.every((id) =>
        id.startsWith('enemy-lantern-'),
      ),
    );
    assert.deepEqual(errors, []);
    return {
      vertexJsonValidatedAndSaved: true,
      bookcaseWallPlacement: bounds,
      bookshelfNavigation: true,
      historicalSummariesRemainReadable: true,
      retiredMinigameAndKeptAllStopButtons: true,
      sixthToEndlessWorldGate: true,
      previousSixStories: true,
      endlessEncountersFromNewWorld: true,
    };
  } catch (failure) {
    await page.screenshot({ path: path.join(output, 'failure.png') });
    await writeFile(
      path.join(output, 'failure.json'),
      JSON.stringify(
        {
          errors,
          scriptCalls: scriptCalls.length,
          state: await page.evaluate(() => ({
            status: window.demo?.getStatus(),
            api: document.querySelector('#ai-status')?.textContent,
            dialogs: [...document.querySelectorAll('dialog[open]')].map((node) => node.id),
            diagnostic: document.querySelector('#diagnostic-summary')?.textContent,
          })),
        },
        null,
        2,
      ),
    );
    throw failure;
  } finally {
    releaseChat?.();
    await page.close();
  }
}
