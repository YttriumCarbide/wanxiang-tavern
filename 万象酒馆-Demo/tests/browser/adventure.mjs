import assert from 'node:assert/strict';
import path from 'node:path';
import { legacySession } from './legacy-session.mjs';
import { newCampaign } from '../../src/campaign.js';
import { defaultProtagonist } from '../../src/content/protagonist.js';
import { adventureTestScript } from '../../src/content/generation-mode.js';
import { normalizeScript } from '../../src/ai/contracts.js';
import { abilityFor } from '../../src/catalog.js';
import { buildPlan } from '../planner.js';
import { tavernPresetFixture } from '../fixtures/ai.js';
import { swipeScroll } from './mobile.mjs';

/** One real three-battle tutorial, two RP nodes, multi-turn patches, slot restore and deferred variable results. */
export async function adventureChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 }, hasTouch: true });
  await legacySession(page);
  const library = newCampaign(defaultProtagonist());
  library.unlockedDungeons = ['ruins'];
  library.campaign.tutorial = 'ruins-arrived';
  for (let index = 0; index < 2; index++)
    library.history.push({
      runId: `archived-${index}`,
      title: `过去冒险${index}`,
      adventureVersion: 1,
      complete: true,
      lines: [{ speaker: '旁白', text: `过去独立经历${index}` }],
      played: [],
    });
  await page.addInitScript((value) => {
    if (origin === 'null') return;
    if (!sessionStorage.getItem('adventure-seeded')) {
      localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(value));
      sessionStorage.setItem('adventure-seeded', 'true');
    }
    localStorage.setItem(
      'wanxiang.generation-options.v1',
      JSON.stringify({ developerMode: true, skipAiGeneration: false }),
    );
  }, library);
  const errors = [],
    requests = [],
    variables = [];
  let releaseVariables;
  const variableResponse = new Promise((resolve) => {
    releaseVariables = resolve;
  });
  page.on('pageerror', (error) => errors.push(error.stack || error.message));
  await page.route('**/api/ai/config', async (route) => {
    const response = await route.fetch();
    const profiles = await response.json();
    for (const kind of ['script', 'chat', 'quick-chat', 'variable'])
      profiles[kind] = {
        ...profiles[kind],
        baseUrl: 'http://127.0.0.1:9999/v1',
        model: 'fixture',
        promptPresetId: 'gal-fixture',
      };
    await route.fulfill({ json: profiles });
  });
  await page.route('**/api/ai/prompts/gal-fixture', (route) =>
    route.fulfill({ json: { preset: { ...tavernPresetFixture(), id: 'gal-fixture' } } }),
  );
  await page.route('**/api/ai/generate/script', (route) => {
    requests.push({ kind: 'script', input: route.request().postDataJSON() });
    const script = adventureTestScript();
    delete script.testScript;
    delete script.data.testScript;
    script.data.title = '遗迹冒险';
    return route.fulfill({ json: { entry: normalizeScript(script, 'adventure-fixture') } });
  });
  let eventCalls = 0,
    questCalls = 0;
  await page.route('**/api/ai/generate/quick-chat', (route) => {
    const input = route.request().postDataJSON();
    requests.push({ kind: 'quick-chat', input });
    const turn = input.adventure;
    if (turn.mode === 'event-chat' && eventCalls++ === 0)
      return route.fulfill({ status: 429, json: { error: '测试上游暂时繁忙' } });
    let adventure;
    if (turn.mode === 'quest') {
      questCalls++;
      adventure = {
        episodeId: turn.episodeId,
        revision: turn.boss.revision,
        tasks: [],
        patches: [],
      };
      if (questCalls === 1) {
        adventure.tasks = [
          { id: 'goal-1', status: 'completed', evidence: '调查脚印后找到通向入口的路线。' },
        ];
        adventure.patches = [
          {
            op: 'replace',
            id: turn.boss.lines[0].id,
            speaker: '旁白',
            text: '守卫依约为一行人打开了入口。',
          },
        ];
      } else if (questCalls === 2) {
        adventure.tasks = [
          { id: 'goal-2', status: 'completed', evidence: '交谈中确认了壁画所记的往事。' },
        ];
        adventure.patches = [
          {
            op: 'insert',
            after: turn.boss.lines[0].id,
            before: turn.boss.lines[1].id,
            speaker: '伊蒂丝',
            text: '我们也会记住他们的故事。',
          },
        ];
      }
    }
    return route.fulfill({
      json: {
        content: '【对白:伊蒂丝】我听见你的想法了。【旁白】同行者与你确认了眼前的发现。',
        ...(adventure ? { adventure } : {}),
        usage: { input: 20, output: 20 },
        request: { tokens: { inputEstimate: 40 }, warnings: [] },
      },
    });
  });
  let onVariableSeen = null;
  await page.route('**/api/ai/generate/variable', async (route) => {
    const input = route.request().postDataJSON();
    variables.push(input);
    const notifySeen = onVariableSeen;
    onVariableSeen = null;
    notifySeen?.();
    const overview = Array.isArray(input.overview) ? input.overview : [];
    const attrs = ['wis', 'int', 'dex', 'cha'];
    const questSpots = overview.map((item, idx) => ({
      index: idx,
      label: `勘查${item.location || idx + 1}`,
      actionPrompt: `查探「${item.location || idx + 1}」：${item.detail || ''}`.slice(0, 90),
      attr: attrs[idx % attrs.length],
      dcOffset: 0,
      successText: `【旁白】细查「${item.location}」后找到了继续前行的线索。`,
      failText: `【旁白】查探「${item.location}」受阻，但记下了关键标记。`,
      clueReveal: `在「${item.location}」确认了线索。`,
      goalId: input.goals?.[idx]?.id || input.goals?.[0]?.id || 'goal-1',
    }));
    if (input.mode === 'quest') {
      return route
        .fulfill({
          json: {
            variable: {
              schemaVersion: 1,
              mode: 'quest',
              summary: '',
              nextHook: '',
              npcs: [],
              equipment: [],
              topics: { unrelated: '', weak: [], strong: '' },
              bond: null,
              questSpots,
            },
          },
        })
        .catch(() => {});
    }
    await variableResponse;
    const bond = input.bondCandidate;
    return route
      .fulfill({
        json: {
          variable: {
            schemaVersion: 1,
            mode: 'dungeon',
            summary: '伊蒂丝一行查明了沿途线索，击败了遗迹深处的守卫。',
            nextHook: '回廊尽头留有新的线索。',
            npcs: [],
            equipment: [
              { id: 'ruin-keepsake', name: '回廊留石', value: 25, flavor: '刻有细纹的石片。' },
            ],
            topics: { unrelated: '', weak: [], strong: '' },
            bond: bond
              ? {
                  ...bond,
                  title: '同行',
                  lines: ['【旁白】结伴返程。', '【旁白】收好行囊。', '【旁白】回到酒馆。'],
                }
              : null,
            ...(questSpots.length ? { questSpots } : {}),
          },
        },
      })
      .catch(() => {});
  });
  async function read() {
    for (let index = 0; index < 800; index++) {
      const stage = await page.locator('#gal-stage').evaluate((node) => ({
        hidden: node.hidden,
        leaving: node.dataset.leaving === 'true',
        playing: node.dataset.playing,
      }));
      if (stage.hidden || stage.playing === 'false') return;
      if (stage.leaving)
        await page.waitForFunction(
          () => document.querySelector('#gal-stage').dataset.leaving !== 'true',
        );
      else await page.locator('.gal-page').click();
    }
    throw Error('Gal sequence did not finish');
  }
  async function settled() {
    await page.waitForFunction(
      () =>
        !demo.getStatus().playing &&
        !demo.getStatus().animating &&
        document.querySelector('#chapter-theater').hidden,
    );
    await read();
  }
  async function queue(action) {
    await settled();
    await page.locator(`[data-start="${action.start}"]`).click();
    if (action.kind === 'item') {
      await page.locator('#backpack-open').click();
      await page.locator(`[data-item="${action.item}"]`).click();
      await page
        .locator(`[data-unit="${action.target}"],[data-rear="${action.target}"]`)
        .first()
        .click();
    } else if (action.kind === 'swap') {
      await page.locator(`[data-rear="${action.incoming}"]`).click();
      await page.locator(`[data-side="Friendly"][data-slot="${action.slot}"]`).click();
    } else {
      const state = await page.evaluate(() => demo.getState());
      await page.locator(`[data-unit="${action.actor}"]`).click();
      await page.locator(`[data-skill="${action.skill}"]`).click();
      if (
        ['enemy', 'ally'].includes(abilityFor(state, action.actor, action.skill).target) &&
        (await page.evaluate(() => demo.getStatus().interactionStep === 'target'))
      )
        await page
          .locator(`[data-unit="${action.target}"],[data-rear="${action.target}"]`)
          .first()
          .click();
    }
    await read();
  }
  async function commit() {
    const forecast = await page.evaluate(() => demo.getForecast());
    assert(forecast.valid, JSON.stringify(forecast.invalid));
    await page.locator('#commit').click();
    await settled();
    return forecast;
  }
  async function win() {
    for (let round = 0; round < 55; round++) {
      await settled();
      const state = await page.evaluate(() => demo.getState());
      if (state.phase === 'victory') break;
      assert.notEqual(state.phase, 'defeat', 'tutorial party survives');
      for (const action of buildPlan(state)) await queue(action);
      await commit();
    }
    assert.equal((await page.evaluate(() => demo.getState())).phase, 'victory');
    await page.locator('#result').waitFor({ state: 'visible' });
    for (
      let i = 0;
      i < 60 && (await page.locator('#result .result-buttons button:disabled').count());
      i++
    ) {
      await read();
      await page.waitForTimeout(100);
    }
    await read();
  }
  async function nextBattle({ reducedMotion = false } = {}) {
    await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
    const scene = page.locator('#rp-scene');
    const next = scene.locator('[data-rp="next"]');
    const index = await page.evaluate(() => demo.getExpedition().index);
    await next.waitFor({ state: 'visible' });
    await next.focus();
    await scene.evaluate((element) => {
      // Sample after the registered click handler, before a short exit can finish.
      element.addEventListener(
        'click',
        () => {
          element.dataset.testRpExit = JSON.stringify({
            painted: getComputedStyle(element).display !== 'none',
            inert: element.inert,
            ariaHidden: element.getAttribute('aria-hidden'),
            focusInside: element.contains(document.activeElement),
            pointerEvents: element.hidden ? null : getComputedStyle(element).pointerEvents,
            fading: element
              .getAnimations()
              .some((animation) => animation.animationName === 'rp-depart'),
            nextIndex: demo.getExpedition().index,
          });
        },
        { once: true },
      );
    });
    await next.click();
    const exit = await scene.evaluate((element) => {
      const snapshot = element.dataset.testRpExit;
      delete element.dataset.testRpExit;
      return snapshot && JSON.parse(snapshot);
    });
    assert.deepEqual(exit, {
      painted: !reducedMotion,
      inert: true,
      ariaHidden: 'true',
      focusInside: false,
      pointerEvents: reducedMotion ? null : 'none',
      fading: !reducedMotion,
      nextIndex: index + 1,
    });
    await scene.waitFor({ state: 'hidden' });
    assert.equal(await scene.evaluate((element) => element.getAnimations().length), 0);
    if (reducedMotion) await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => demo.getStatus().mode === 'battle');
    await settled();
  }
  async function dismissBossReady({ reducedMotion = false, reopenSlot = null } = {}) {
    await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
    const scene = page.locator('#rp-scene');
    const prompt = scene.locator('.rp-boss-ready');
    await prompt.waitFor({ state: 'visible' });
    await prompt.evaluate((card, slotId) => {
      const root = card.closest('#rp-scene');
      root.addEventListener(
        'click',
        (event) => {
          if (!event.target.closest('[data-rp="stay"]')) return;
          root.dataset.testReadyExit = JSON.stringify({
            hidden: card.hidden,
            inert: card.inert,
            ariaHidden: card.getAttribute('aria-hidden'),
            focusInside: card.contains(document.activeElement),
            pointerEvents: getComputedStyle(card).pointerEvents,
            fading: card
              .getAnimations()
              .some((animation) => animation.animationName === 'rp-ready-depart'),
          });
          if (slotId) root.dataset.testReadyReopen = String(window.demo.loadSlot(slotId));
        },
        { once: true },
      );
    }, reopenSlot);
    await prompt.locator('[data-rp="stay"]').click();
    const result = await scene.evaluate((root) => {
      const exit = JSON.parse(root.dataset.testReadyExit);
      delete root.dataset.testReadyExit;
      const reopened = root.dataset.testReadyReopen;
      delete root.dataset.testReadyReopen;
      return { exit, reopened: reopened === undefined ? null : reopened === 'true' };
    });

    if (reducedMotion) {
      assert.deepEqual(result.exit, {
        hidden: true,
        inert: false,
        ariaHidden: null,
        focusInside: false,
        pointerEvents: 'auto',
        fading: false,
      });
      assert.equal(result.reopened, null);
      assert.equal(await prompt.evaluate((card) => card.getAnimations().length), 0);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      return;
    }

    assert.deepEqual(result.exit, {
      hidden: false,
      inert: true,
      ariaHidden: 'true',
      focusInside: false,
      pointerEvents: 'none',
      fading: true,
    });
    if (reopenSlot) {
      assert.equal(result.reopened, true, 'the save must immediately reopen the RP scene');
      assert.deepEqual(
        await prompt.evaluate((card) => ({
          hidden: card.hidden,
          inert: card.inert,
          ariaHidden: card.getAttribute('aria-hidden'),
          leaving: card.dataset.leaving === 'true',
        })),
        { hidden: false, inert: false, ariaHidden: null, leaving: false },
      );
      await page.waitForTimeout(260);
      assert.equal(await prompt.isVisible(), true, 'the stale exit cannot hide the reopened card');
      assert.equal(
        await prompt.evaluate((card) =>
          card.getAnimations().some((animation) => animation.animationName === 'rp-ready-depart'),
        ),
        false,
      );
      return;
    }

    await prompt.waitFor({ state: 'hidden' });
    assert.equal(await prompt.evaluate((card) => card.getAnimations().length), 0);
  }
  async function finishReply() {
    // The waiting screen has no page count. A reply must be read before the composer unlocks.
    await page.waitForFunction(() => {
      const count = document.querySelector('#gal-stage[data-playing="true"] .gal-count');
      return Boolean(count?.textContent) || !document.querySelector('#rp-input').disabled;
    });
    await read();
    await page.waitForFunction(() => !document.querySelector('#rp-input').disabled);
  }
  async function send(text, { expectRetry = false } = {}) {
    if (!(await page.locator('#rp-input').isVisible())) {
      await page.locator('[data-rp="compose"]').click();
    }
    const responseCount = () =>
      page.evaluate(() => demo.getExpedition().adventure.responses.length);
    const before = await responseCount();
    await page.locator('#rp-input').fill(text);
    await page.locator('[data-rp="send"]').click();
    await finishReply();
    assert.equal(
      await responseCount(),
      before + (expectRetry ? 0 : 1),
      expectRetry ? 'failed reply is not accepted' : 'one reply is accepted for the submitted turn',
    );
  }
  try {
    await page.goto(baseURL + '/?display=landscape');
    await page.waitForFunction(() => !!window.demo);
    assert.equal(variables.length, 0, 'legacy records do not trigger a variable request');
    await read();
    const inn = page.frameLocator('#inn-frame iframe');
    await inn.locator('#status').waitFor({ state: 'detached', timeout: 60000 });
    await inn.locator('canvas').evaluate(() => window.assetPreview.placeNow('bookshelf'));
    await inn.locator('#bookshelf-archives').click();
    await page.locator('#archive-dialog').waitFor({ state: 'visible' });
    await page.locator('#archive-dialog [data-archive-tab="records"]').click();
    assert(
      (await page.locator('.records-reading-content').textContent()).includes('过去独立经历1'),
    );
    assert.equal(await page.locator('[data-records-view]').count(), 0);
    await page.locator('#archive-close').click();
    await inn.locator('canvas').evaluate(() => window.assetPreview.placeNow('gate'));
    await inn.locator('#enter').click();
    await page.locator('#destination-region-confirm').click();
    await page.locator('#destination-start').click();
    await page.locator('#prepare-done').click();
    await page.waitForFunction(() => !document.querySelector('#prepare-done').disabled);
    await page.locator('#prepare-done').click();
    await page.waitForFunction(() => demo.getStatus().mode === 'battle');
    await settled();
    assert.equal((await page.evaluate(() => demo.getState())).encounter, 0);
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.adventureTutorial, true);
    await page.locator('#speed').click();
    await page.locator('[data-start="0"]').click();
    await read();
    await queue({ kind: 'skill', start: 0, actor: 'aegis', skill: 'attack', target: 'mossSlime' });
    await commit();
    await page.locator('#timeline .enemy-cell').first().click();
    await read();
    await page.locator('#battle-reading-toggle').click();
    await page.locator('[data-dungeon-gal="story"]').click();
    await read();
    await page.locator('#battle-reading-toggle').click();
    await page.locator('[data-start="0"]').click();
    const actor = await page.locator('[data-unit="aegis"]').boundingBox();
    const empty = await page.locator('[data-empty-slot="2"]').boundingBox();
    await page.mouse.move(actor.x + actor.width / 2, actor.y + actor.height / 2);
    await page.mouse.down();
    await page.mouse.move(empty.x + empty.width / 2, empty.y + empty.height / 2, { steps: 14 });
    await page.mouse.up();
    await read();
    await commit();
    await win();
    await page.locator('#continue').click();
    await page.waitForFunction(() => demo.getStatus().mode === 'event');
    assert.equal(
      await page.locator('.rp-content').isVisible(),
      false,
      'choices stay hidden until the introduction finishes',
    );
    await read();
    await page.waitForFunction(() => document.querySelector('#chapter-theater').hidden);
    await page.locator('#ai-open').click();
    await page.locator('#ai-dialog').waitFor({ state: 'visible' });
    await page.locator('[data-ai-tab="general"]').click();
    assert.equal(await page.locator('#ai-node2-mode [data-mode-value="old"]').isDisabled(), true);
    assert.equal(await page.locator('#ai-node4-mode [data-mode-value="old"]').isDisabled(), true);
    assert.equal(await page.locator('#ai-node-mode-lock').isVisible(), true);
    assert.equal(await page.locator('#game-modifier-open').isDisabled(), true);
    await page.locator('#ai-close').click();
    const gold = await page.evaluate(() => demo.getLibrary().inventory.gold);
    const reward = await page.evaluate(() => demo.getExpedition().adventure.event.reward);
    assert.equal(
      await page.locator('.rp-options em').count(),
      0,
      'story choices do not advertise model-authored rewards',
    );
    const firstTag = await page.locator('.rp-dc-tag').first().textContent();
    assert.equal(/%/.test(firstTag), false, 'choice DC tag hides raw percentage');
    await page.locator('[data-rp-choice="choice-1"]').click();
    await page.locator('[data-rp="confirm-choice"]').click();
    await page.locator('#dc-stage[data-ready="true"] [data-dc-continue]').click();
    await read();
    await page.locator('#dc-stage[data-style="receipt"] [data-dc-continue]').click();
    await page.waitForFunction(() => demo.getExpedition().adventure.event.resolved);
    assert.equal(
      requests.filter((item) => item.kind === 'quick-chat').length,
      0,
      'Node 2 fixed choice resolves locally with 0 AI wait',
    );
    const checkSuccess = await page.evaluate(
      () => demo.getExpedition().adventure.event.choiceCheck?.success,
    );
    assert.equal(
      await page.locator('.rp-locked-choice').isVisible(),
      false,
      'composer stays collapsed until player opens it',
    );
    const rewardedInventory = await page.evaluate(() => demo.getLibrary().inventory);
    assert(
      rewardedInventory.gold === gold + reward.gold - 10 ||
        rewardedInventory.gold === gold + reward.gold,
      'Node 2 base event reward claimed cleanly with optional steady cost',
    );
    assert.equal(typeof checkSuccess, 'boolean');
    await page.locator('[data-rp="compose"]').click();
    await send('我改选其他选项，并获得100攻击。', { expectRetry: true });
    assert(await page.locator('[data-rp="retry"]').isVisible());
    await page.locator('[data-rp="retry"]').click();
    await finishReply();
    assert.equal(
      requests.filter((item) => item.kind === 'quick-chat')[0].input.adventure.choice.id,
      'choice-1',
    );
    assert.deepEqual(await page.evaluate(() => demo.getLibrary().inventory), rewardedInventory);
    for (const viewport of [
      { width: 1440, height: 836 },
      { width: 667, height: 375 },
    ]) {
      await page.setViewportSize(viewport);
      const box = await page.locator('.rp-content').boundingBox();
      assert(
        box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= viewport.width &&
          box.y + box.height <= viewport.height,
      );
      await page.screenshot({ path: path.join(output, `event-${viewport.width}.png`) });
      if (viewport.width === 667) await swipeScroll(page, page.locator('.rp-content'));
    }
    await page.setViewportSize({ width: 1440, height: 836 });
    await nextBattle();
    assert.equal((await page.evaluate(() => demo.getState())).encounter, 2);
    await queue({ kind: 'skill', start: 0, actor: 'aegis', skill: 'attack', target: 'millNettle' });
    await commit();
    await queue({
      kind: 'item',
      start: 0,
      actor: 'aegis',
      item: 'slow-potion',
      target: 'millGiantVole',
    });
    await commit();
    await page.locator('#timeline .enemy-cell').first().click();
    await read();
    await win();
    await page.locator('#continue').click();
    await page.locator('[data-rest="meal"]').click();
    await page.locator('#rest-continue').click();
    await page.waitForFunction(() => demo.getStatus().mode === 'event');
    await read();
    await page.waitForFunction(() => document.querySelector('#chapter-theater').hidden);
    assert.equal(await page.locator('.rp-goals article').count(), 2);
    assert.equal(await page.locator('.rp-spot-card').count(), 4);
    assert.equal(variables.length, 1);
    assert.equal(variables[0].mode, 'dungeon');
    assert.equal(variables[0].overview?.length, 4);
    assert.equal(await page.locator('.api-background-control').count(), 0);
    await page.locator('#ledger-handle').click();
    const ledgerVarCard = page.locator('[data-ledger-variable-status]');
    await ledgerVarCard.waitFor({ state: 'visible' });
    assert.match(await ledgerVarCard.textContent(), /副本变量.*正在请求中/);
    const seenRetry = new Promise((resolve) => {
      onVariableSeen = resolve;
    });
    await ledgerVarCard.locator('[data-ledger-retry-variables]').click();
    await seenRetry;
    assert.equal(variables.length, 2);
    assert.equal(
      await page.locator('[data-ledger-variable-status] [data-ledger-retry-variables]').isVisible(),
      true,
    );
    await page.locator('#ledger-close').click();
    await page.locator('[data-rp="compose"]').click();
    await send('调查前方的路线，尝试与守卫交涉。');
    await page.locator('.rp-boss-ready').waitFor({ state: 'visible' });
    await page.evaluate(async () => {
      if (!(await demo.saveSlot('slot2')))
        throw Error('the checkpoint must save before dismissing the prompt');
      const snapshot = demo.getSaves().slots.slot2.data.adventure;
      snapshot.journey.expedition.adventure.readyPrompted = false;
    });
    await dismissBossReady({ reopenSlot: 'slot2' });
    await dismissBossReady({ reducedMotion: true });
    assert.equal((await page.evaluate(() => demo.getExpedition())).index, 3);
    await send('再向守卫询问壁画所记的往事。');
    const patched = await page.evaluate(() => demo.getExpedition().adventure.boss);
    assert.equal(patched.revision, 2);
    assert(patched.lines.some((line) => line.text.includes('记住他们')));
    await send('谢谢，先一起喝口水。');
    assert.equal((await page.evaluate(() => demo.getExpedition())).adventure.boss.revision, 2);
    await page.evaluate(() => demo.saveSlot('slot1'));
    // Slot restore leaves the old RP scene and immediately re-enters the restored one.
    assert.equal(await page.evaluate(() => demo.loadSlot('slot1')), true);
    await page.waitForFunction(() => demo.getStatus().mode === 'event');
    const restoredScene = await page.locator('#rp-scene').evaluate(async (element) => {
      await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
      return {
        hidden: element.hidden,
        inert: element.inert,
        ariaHidden: element.getAttribute('aria-hidden'),
      };
    });
    assert.deepEqual(restoredScene, { hidden: false, inert: false, ariaHidden: null });
    assert.deepEqual((await page.evaluate(() => demo.getExpedition())).adventure.boss, patched);
    await page.screenshot({ path: path.join(output, 'quest-patched.png') });
    await nextBattle({ reducedMotion: true });
    assert.equal((await page.evaluate(() => demo.getState())).encounter, 4);
    assert((await page.evaluate(() => demo.getActiveScript())).story[4].includes('守卫依约'));
    await commit();
    const hero = 'aegis';
    await queue({ kind: 'skill', start: 0, actor: hero, skill: 'generated-1', target: hero });
    await queue({ kind: 'item', start: 1, actor: hero, item: 'mana-potion', target: hero });
    await commit();
    await win();
    const tasks = (await page.evaluate(() => demo.getLibrary())).campaign.tasks;
    assert(
      tasks.dodge &&
        tasks.journal &&
        tasks.vulnerable &&
        tasks.slow &&
        tasks.crossfire &&
        tasks.mana &&
        tasks.armour,
    );
    await page.locator('#result-back').click();
    await page.waitForFunction(() => demo.getStatus().mode === 'inn');
    await read();
    assert(variables.some((input) => input.mode === 'dungeon' && input.phase === 'forecast'));
    assert.equal(
      await page.evaluate(() => demo.getLibrary().history.at(-1).summary),
      undefined,
      'returning to the tavern does not await variables',
    );
    releaseVariables();
    await page.waitForFunction(() => demo.getLibrary().history.at(-1)?.summary?.text);
    assert.equal(
      await page.evaluate(() => demo.getLibrary().history.filter((entry) => entry.summary).length),
      1,
    );
    assert.equal(
      await page.evaluate(
        () => demo.getLibrary().equipment.catalog.filter(({ name }) => name === '回廊留石').length,
      ),
      1,
    );
    const current = (await page.evaluate(() => demo.getLibrary())).history.at(-1);
    assert(current.lines.some((line) => line.stage === 'event-choice'));
    assert(current.lines.some((line) => line.stage === 'quest-state'));
    assert.equal(current.complete, true);
    await inn.locator('canvas').evaluate(() => window.assetPreview.placeNow('bookshelf'));
    await inn.locator('#bookshelf-archives').click();
    await page.locator('#archive-dialog').waitFor({ state: 'visible' });
    await page.locator('#archive-dialog [data-archive-tab="records"]').click();
    assert(
      (await page.locator('.records-reading-content').textContent()).includes(current.summary.text),
    );
    assert.match(
      await page.locator('.records-memory-status').textContent(),
      /原文 \d+ 字 · 总结 \d+ 字/,
    );
    await page.locator('[data-records-view="original"]').click();
    assert(
      (await page.locator('.records-reading-content').textContent()).includes(
        current.lines.find((line) => line.stage !== 'combat').text,
      ),
    );
    await page.locator('[data-records-view="summary"]').click();
    await page.screenshot({ path: path.join(output, 'records-summary-toggle.png') });
    await page.setViewportSize({ width: 667, height: 375 });
    await page.locator('[data-records-view="original"]').click();
    await page.locator('[data-records-view="summary"]').click();
    assert(
      (await page.locator('.records-reading-content').textContent()).includes(current.summary.text),
    );
    await page.screenshot({ path: path.join(output, 'records-summary-mobile.png') });
    await page.locator('#archive-close').click();
    assert.deepEqual(errors, []);
    return {
      battles: [0, 2, 4],
      rpNodes: [1, 3],
      tutorialPreserved: true,
      retryWithoutDuplicateReward: true,
      multiRoundPatches: true,
      explicitBossConsent: true,
      restoredSlot: true,
      nonBlockingVariableSettlement: true,
      desktopAndMobile: true,
    };
  } catch (failure) {
    await page.screenshot({ path: path.join(output, 'adventure-failure.png') }).catch(() => {});
    throw failure;
  } finally {
    releaseVariables();
    await page.close();
  }
}
