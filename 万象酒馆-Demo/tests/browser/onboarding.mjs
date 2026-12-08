import {
  finishSettlement,
  finishGalDialogue,
  dismissAutomaticJournals,
} from './legacy-session.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { armDialogExitProbe, assertDialogExited } from './dialog-motion.mjs';
import { buildPlan } from '../planner.js';
import { abilityFor } from '../../src/catalog.js';
import { EDITH_LESSONS, PROLOGUE_THEATER } from '../../src/content/edith-guide.js';

const RELEASE_DOWNLOAD =
  /^https:\/\/github\.com\/YttriumCarbide\/wanxiang-tavern\/releases\/download\/v(\d+\.\d+(?:\.\d+)?)\/wanxiang-tavern-\1-(android\.apk|windows-x64\.zip)$/;

function releaseVersionFor(href, artifact) {
  const match = RELEASE_DOWNLOAD.exec(href ?? '');
  assert(match, `Expected an official GitHub release URL for ${artifact}, received ${href}`);
  assert.equal(match[2], artifact);
  return match[1];
}

/** Fresh save → preset protagonist → wilderness lessons → mill → first companion. */
export async function onboardingChecks({ browser, baseURL, output, firstDungeonOnly = false }) {
  const requests = [],
    errors = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  await dismissAutomaticJournals(page, { dismissTheaters: false });
  await page.addInitScript(() => {
    if (window.origin === 'null') return;
    localStorage.setItem(
      'wanxiang.generation-options.v1',
      JSON.stringify({ developerMode: true, protagonistApi: false, scriptApi: false }),
    );
  });
  page.on('pageerror', (error) => errors.push(error.stack || error.message));
  async function guideDialogueOpen() {
    return page.evaluate(() => {
      const stage = document.querySelector('#gal-stage');
      return (
        document.querySelector('#guide-dialogue').open ||
        (!stage.hidden && stage.dataset.owner === 'guide-dialogue')
      );
    });
  }
  async function innReady() {
    await page
      .frameLocator('#inn-frame iframe')
      .locator('#status')
      .waitFor({ state: 'detached', timeout: 60000 });
    return page.frames().find((frame) => frame.url().includes('tavern.html'));
  }
  async function finishDialogue() {
    for (let i = 0; i < 40; i++) {
      const state = await page.evaluate(() => {
        const stage = document.querySelector('#gal-stage');
        return {
          guideOpen: document.querySelector('#guide-dialogue').open,
          galOpen: !stage.hidden && stage.dataset.owner === 'guide-dialogue',
        };
      });
      if (state.galOpen) {
        await finishGalDialogue(page, 'guide-dialogue');
      } else if (state.guideOpen) {
        await page.locator('#dialogue-next').click();
      } else {
        break;
      }
    }
    assert.equal(await guideDialogueOpen(), false);
  }
  async function finishVisibleTheater() {
    const theater = page.locator('#chapter-theater');
    for (let index = 0; index < 6; index++) {
      const isHidden = await theater.evaluate((element) => element.hidden);
      if (isHidden) return;
      await theater.locator('#chapter-theater-continue').click();
      await page.waitForTimeout(180);
      if ((await theater.getAttribute('data-phase')) === 'closing') {
        await theater.waitFor({ state: 'hidden', timeout: 5000 });
        return;
      }
    }
    assert.equal(await theater.evaluate((element) => element.hidden), true);
  }
  async function enterActions(plan, state) {
    for (const action of plan) {
      await page.waitForFunction(() => !demo.getStatus().animating);
      await page.locator(`[data-start="${action.start}"]`).click();
      if (action.kind === 'item') {
        await page.locator('#backpack-open').click();
        await page.locator(`[data-item="${action.item}"]`).click();
        await page.locator(`[data-unit="${action.target}"]`).click();
        await finishDialogue();
        continue;
      }
      await page.locator(`[data-unit="${action.actor}"]`).click();
      await page.locator(`[data-skill="${action.skill}"]`).click();
      if (
        ['enemy', 'ally'].includes(abilityFor(state, action.actor, action.skill).target) &&
        (await page.evaluate(() => demo.getStatus().interactionStep)) === 'target'
      )
        await page
          .locator(`[data-unit="${action.target}"],[data-rear="${action.target}"]`)
          .first()
          .click();
      await finishDialogue();
    }
  }
  async function resolvePlannedRound() {
    const state = await page.evaluate(() => demo.getState());
    assert.notEqual(state.phase, 'defeat');
    const plan = buildPlan(state);
    assert(plan.length > 0, 'Tutorial must remain playable with only two characters');
    await enterActions(plan, state);
    const forecast = await page.evaluate(() => demo.getForecast());
    assert(forecast.valid, JSON.stringify(forecast.invalid));
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing, null, { timeout: 30000 });
    const after = await page.evaluate(() => demo.getState());
    for (const [id, unit] of Object.entries(forecast.final.units)) {
      assert.equal(after.units[id].hp, unit.hp);
      assert.equal(after.units[id].mp, unit.mp);
    }
    await finishDialogue();
    return after.phase === 'victory';
  }
  async function finishPrologueStage() {
    for (let round = 0; round < 24; round++) {
      if (await resolvePlannedRound()) return;
    }
    assert.fail('The prologue battle must finish with the starter party');
  }
  try {
    await page.route('**/api/ai/generate/*', (route) => {
      requests.push(route.request().url());
      if (route.request().url().endsWith('/chat'))
        return route.fulfill({
          json: {
            content: '长景月汐点头，同意一起进入下一趟副本。',
            actions: {
              affection: [{ id: 'official-aegis', delta: 2 }],
              agreeToAdventure: [],
            },
            usage: { input: 30, output: 20 },
            request: { tokens: { inputEstimate: 40, tokenizer: 'fixture' }, warnings: [] },
          },
        });
      return route.fulfill({
        status: 500,
        json: { error: 'No model API is allowed in temporary new-game tests' },
      });
    });
    await page.goto(baseURL);
    const releaseLinks = [
      ['#start-download-android', 'android.apk'],
      ['#start-download-windows', 'windows-x64.zip'],
      ['#settings-download-android', 'android.apk'],
      ['#settings-download-windows', 'windows-x64.zip'],
    ];
    const releaseVersions = await Promise.all(
      releaseLinks.map(async ([selector, artifact]) =>
        releaseVersionFor(await page.locator(selector).getAttribute('href'), artifact),
      ),
    );
    assert.equal(new Set(releaseVersions).size, 1, 'All download links use one release version');
    assert.match(
      await page.locator('#settings-download-develop').getAttribute('href'),
      /archive\/refs\/heads\/develop\.zip$/,
    );
    await page.locator('#start-journey').click();
    await page.locator('#new-game').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#creation-preset-pane').isVisible(), true);
    assert.equal(await page.locator('#creation-form').isVisible(), false);
    assert.equal(await page.locator('#creation-preset-name').inputValue(), '希尔');
    assert.equal(await page.locator('#creation-start').isEnabled(), true);
    await page.locator('#creation-preset-name-clear').click();
    assert.equal(await page.locator('#creation-preset-name').inputValue(), '');
    assert.equal(await page.locator('#creation-start').isEnabled(), false);
    await page.locator('#creation-preset-name').fill('希尔');
    assert.equal(await page.locator('#creation-start').isEnabled(), true);
    assert((await page.locator('#creation-review').textContent()).includes('希尔'));
    assert((await page.locator('#creation-review').textContent()).includes('悬灯照隙'));
    assert.equal(requests.length, 0);
    await page.screenshot({ path: path.join(output, 'new-game-protagonist.png') });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('#creation-start').scrollIntoViewIfNeeded();
    const start = await page.locator('#creation-start').boundingBox();
    assert(
      start.x >= 0 && start.x + start.width <= 844 && start.y >= 0 && start.y + start.height <= 390,
    );
    await page.screenshot({ path: path.join(output, 'new-game-landscape.png') });
    await page.setViewportSize({ width: 1440, height: 836 });
    const creation = page.locator('#new-game');
    const creationExit = await armDialogExitProbe(creation);
    await page.locator('#creation-start').click();
    await creation.waitFor({ state: 'hidden' });
    await assertDialogExited(creation, '#new-game', { animated: creationExit });
    const playModes = page.locator('#play-mode-setup');
    await playModes.waitFor({ state: 'visible' });
    for (const key of ['node2PlayMode', 'node4PlayMode', 'invitationPlayMode']) {
      await playModes.locator(`input[name="${key}"][value="new"]`).check();
    }
    await playModes.locator('button[type="submit"]').click();
    await playModes.waitFor({ state: 'hidden' });
    let library = await page.evaluate(() => demo.getLibrary());
    assert.equal(library.characters.length, 2);
    assert.equal(library.party.filter(Boolean).length, 2);
    assert.equal(library.characters[1].setting.name, '伊蒂丝');
    assert.equal(library.characters[0].setting.name, '希尔');
    await page.locator('#chapter-theater').waitFor({ state: 'visible' });
    assert(
      (await page.locator('#chapter-theater').innerText()).includes(
        PROLOGUE_THEATER.heading.split('｜')[1],
      ),
    );
    await finishVisibleTheater();
    await page.waitForFunction(() => {
      const stage = document.querySelector('#gal-stage');
      return (
        document.querySelector('#guide-dialogue').open ||
        (!stage.hidden && stage.dataset.owner === 'guide-dialogue')
      );
    });
    const arrivalText = await page.evaluate(() => {
      const stage = document.querySelector('#gal-stage');
      return stage.dataset.owner === 'guide-dialogue'
        ? stage.querySelector('.gal-text').textContent
        : document.querySelector('#dialogue-text').textContent;
    });
    assert(arrivalText.includes('白光'));
    await page.screenshot({ path: path.join(output, 'wilderness-arrival.png') });
    await finishDialogue();
    await page.waitForFunction(
      () =>
        demo.getStatus().mode === 'battle' &&
        document.querySelector('#scene-loading').hidden &&
        !document.querySelector('#battle').classList.contains('entering') &&
        (!document.querySelector('#chapter-theater').hidden ||
          !document.querySelector('#gal-stage').hidden ||
          document.querySelector('#guide-dialogue').open ||
          document.querySelector('#tutorial-guide').dataset.step === 'extra'),
      null,
      { timeout: 60000 },
    );
    await finishVisibleTheater();
    assert.equal(requests.length, 0, 'Entering the prologue must not call a model API');
    await page.waitForFunction(
      () =>
        (document.querySelector('#guide-dialogue').open ||
          (!document.querySelector('#gal-stage').hidden &&
            document.querySelector('#gal-stage').dataset.owner === 'guide-dialogue')) &&
        document.querySelector('#tutorial-guide').dataset.step === 'extra',
      null,
      { timeout: 15000 },
    );
    await finishDialogue();
    const prologueOpening = await page.evaluate(() => demo.getState());
    assert.equal(prologueOpening.phase, 'opening');
    assert.equal(prologueOpening.map, 'wilderness');
    assert.deepEqual(prologueOpening.enemyIds, ['reliclightSparkDrone']);
    await page.waitForFunction(() => !demo.getStatus().animating);
    await page.locator('#commit').click();
    assert.equal(
      (await page.evaluate(() => demo.getState())).phase,
      'opening',
      'Empty tutorial opening must be blocked',
    );
    assert.equal(await page.locator('[data-side="Friendly"]:visible').count(), 2);
    assert.equal(await page.locator('[data-rear]').count(), 0);
    await page.locator('#speed').click();
    await page.locator('[data-start="0"]').first().click();
    const guideUsesGal = await page.evaluate(() => {
      const stage = document.querySelector('#gal-stage');
      return !stage.hidden && stage.dataset.owner === 'guide-dialogue';
    });
    if (guideUsesGal) {
      await page.waitForFunction(
        (text) => document.querySelector('#gal-stage .gal-text').textContent.includes(text),
        EDITH_LESSONS['opening-action'].lines[0].text,
      );
      assert.equal(await page.locator('#gal-stage .gal-speaker > span').textContent(), '伊蒂丝');
    } else {
      const alignment = await page.locator('#guide-dialogue').evaluate((panel) => {
        const image = panel.querySelector('img').getBoundingClientRect();
        const box = panel.getBoundingClientRect();
        return {
          square: Math.abs(image.width - image.height),
          centered: Math.abs(image.y + image.height / 2 - box.y - box.height / 2),
        };
      });
      assert(alignment.square < 1 && alignment.centered < 1);
      assert(
        (await page.locator('#guide-dialogue .guide-portrait').getAttribute('src')).includes(
          'edith.png',
        ),
      );
    }
    await page.screenshot({ path: path.join(output, 'guide-dialogue-aligned.png') });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.screenshot({ path: path.join(output, 'guide-dialogue-landscape.png') });
    await page.setViewportSize({ width: 1440, height: 836 });
    await finishDialogue();
    const protagonistUnitId = (await page.evaluate(() => demo.getState())).formation[0];
    await page.locator(`[data-unit="${protagonistUnitId}"]`).click();
    assert((await page.locator('#details .skill-targetable').count()) > 0);
    await page.locator('[data-skill="attack"]').click();
    assert.equal((await page.evaluate(() => demo.getPlan()))[0].target, 'reliclightSparkDrone');
    assert.equal(
      await page.locator('#tutorial-guide').getAttribute('data-step'),
      'opening-confirm',
    );
    await finishDialogue();
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing);
    await finishDialogue();
    assert.equal(await page.locator('#tutorial-guide').getAttribute('data-step'), 'timeline');
    await page.locator('#timeline .enemy-cell').click();
    await finishDialogue();
    assert.equal(await page.locator('#tutorial-guide').getAttribute('data-step'), 'swap');
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tasks.journal, true);
    assert((await page.locator('#intent-layer .intent-path').count()) > 0);
    if (await page.locator('#story-toggle').isVisible()) {
      await page.locator('#story-toggle').click();
      assert.equal(await page.locator('#story-feed').isVisible(), true);
      await page.locator('#story-close').click();
      await page.locator('#story-feed').waitFor({ state: 'hidden' });
    }
    await page.locator('[data-start="0"]').first().click();
    const actor = await page.locator(`[data-unit="${protagonistUnitId}"]`).boundingBox();
    const target = await page.locator('[data-empty-slot="2"]').boundingBox();
    await page.mouse.move(actor.x + actor.width / 2, actor.y + actor.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 14 });
    await page.mouse.up();
    const dodge = await page.evaluate(() => demo.getForecast());
    assert(dodge.valid);
    assert.equal(dodge.final.formation[0], null);
    assert.equal(dodge.final.formation[2], protagonistUnitId);
    assert(dodge.events.some((event) => event.type === 'enemy' && !event.targets.length));
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tutorial, 'swap-confirm');
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing);
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tutorial, 'dodge-done');

    await page.screenshot({ path: path.join(output, 'tutorial-timeline.png') });
    await finishPrologueStage();
    await page.waitForFunction(
      () =>
        demo.getStatus().mode === 'battle' &&
        demo.getExpedition()?.prologueBattle?.stage === 1 &&
        document.querySelector('#scene-loading').hidden &&
        !document.querySelector('#battle').classList.contains('entering'),
      null,
      { timeout: 60000 },
    );
    await page.waitForFunction(() => {
      const stage = document.querySelector('#gal-stage');
      return (
        demo.getLibrary().campaign.tutorial === 'crossfire' &&
        (document.querySelector('#guide-dialogue').open ||
          (!stage.hidden && stage.dataset.owner === 'guide-dialogue'))
      );
    });
    await finishDialogue();
    assert.deepEqual((await page.evaluate(() => demo.getState())).enemyIds, [
      'reliclightAegisPawn',
      'reliclightChimeMoth',
    ]);
    await page
      .locator('#opening-preview .enemy-cell:visible,#timeline .enemy-cell:visible')
      .first()
      .click();
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tasks.crossfire, true);
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing);
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getState())).phase, 'plan');
    await page.locator('[data-start="0"]').first().click();
    await page.locator('#backpack-open').click();
    await page.locator('[data-item="slow-potion"]').click();
    await page.locator('[data-unit="reliclightAegisPawn"]').click();
    await finishDialogue();
    const prologueSlow = await page.evaluate(() => demo.getForecast());
    assert(prologueSlow.valid, JSON.stringify(prologueSlow.invalid));
    assert(
      prologueSlow.events.some(
        (event) => event.type === 'item' && event.after.units.reliclightAegisPawn.buffs.slow === 1,
      ),
    );
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing);
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tasks.slow, true);
    if (firstDungeonOnly) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        document.documentElement.dataset.gameLayout = 'mobile';
      });
    }
    await finishPrologueStage();
    await page.waitForFunction(() => demo.getStatus().mode === 'inn');
    if (firstDungeonOnly)
      assert.equal(
        await page.evaluate(() => document.documentElement.dataset.gameLayout),
        'mobile',
      );
    await page.setViewportSize({ width: 1440, height: 836 });
    await page.evaluate(() => {
      document.documentElement.dataset.gameLayout = 'desktop';
    });
    await finishDialogue();
    library = await page.evaluate(() => demo.getLibrary());
    assert.equal(library.campaign.tasks.prologueDone, true);
    assert.equal(library.campaign.tasks.prologueRewarded, true);
    assert.equal(library.inventory.gold, 45);
    assert.equal(library.campaign.tutorial, 'city-market');
    await page.locator('#tutorial-action').click();
    await page.locator('#void-shop[data-shop-mode="market"]').waitFor({ state: 'visible' });
    for (const id of ['bread', 'cheese']) {
      await page.locator(`[data-food-select="${id}"]`).click();
      await page.locator(`[data-food-buy="${id}"]`).click();
    }
    await page.waitForFunction(() => demo.getLibrary().campaign.tutorial === 'outing-door');
    await innReady();
    await finishDialogue();
    await page.evaluate(() => demo.flushStorage());
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    await innReady();
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tasks.prologueDone, true);
    await page.locator('#tutorial-action').click();
    const atlas = page.frameLocator('#daily-atlas-frame');
    await atlas.locator('#street-map').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await atlas.locator('[data-travel-to="mill"]').isDisabled(), false);
    await atlas.locator('[data-travel-to="mill"]').click();
    await page.locator('#destination-dialog[data-stage="route"]').waitFor({ state: 'visible' });
    assert.equal(requests.length, 0, 'Walking to the marked mill does not call a model API');
    assert.deepEqual((await page.evaluate(() => demo.getLibrary())).unlockedDungeons, ['mill']);
    await page.locator('#destination-start').click();
    const prepareDone = page.locator('#prepare-done');
    const theater = page.locator('#chapter-theater');
    const battleReady = () =>
      demo.getStatus().mode === 'battle' &&
      document.querySelector('#scene-loading').hidden &&
      !document.querySelector('#battle').classList.contains('entering');
    for (let attempt = 0; attempt < 6; attempt++) {
      if (await prepareDone.isVisible()) break;
      if (await page.evaluate(battleReady)) break;
      if (await guideDialogueOpen()) {
        await finishDialogue();
      } else if (await theater.isVisible()) {
        await finishVisibleTheater();
      } else {
        await page.waitForFunction(
          () =>
            document.querySelector('#prepare-done').getBoundingClientRect().width > 0 ||
            (demo.getStatus().mode === 'battle' &&
              document.querySelector('#scene-loading').hidden &&
              !document.querySelector('#battle').classList.contains('entering')) ||
            !document.querySelector('#chapter-theater').hidden ||
            document.querySelector('#guide-dialogue').open ||
            (!document.querySelector('#gal-stage').hidden &&
              document.querySelector('#gal-stage').dataset.owner === 'guide-dialogue'),
          null,
          { timeout: 15000 },
        );
      }
    }
    if (await prepareDone.isVisible()) {
      await prepareDone.click();
      await page.locator('#prepare-done').click();
    }
    await page.waitForFunction(battleReady, null, { timeout: 60000 });
    await finishVisibleTheater();
    await finishDialogue();
    assert.equal(await page.locator('#tutorial-guide').getAttribute('data-step'), 'mill-carryover');
    const millOpening = await page.evaluate(() => demo.getState());
    assert.equal(millOpening.phase, 'opening');
    assert.deepEqual(millOpening.enemyIds, ['millCanalFrog']);
    await page.locator('#commit').click();
    assert.equal(
      (await page.evaluate(() => demo.getState())).phase,
      'opening',
      'Empty tutorial opening must be blocked',
    );
    assert.equal(await page.locator('[data-side="Friendly"]:visible').count(), 2);
    assert.equal(await page.locator('[data-rear]').count(), 0);
    await page.locator('#speed').click();
    await page.locator('[data-start="0"]').first().click();
    const millProtagonistUnitId = (await page.evaluate(() => demo.getState())).formation[0];
    await page.locator(`[data-unit="${millProtagonistUnitId}"]`).click();
    assert((await page.locator('#details .skill-targetable').count()) > 0);
    await page.locator('[data-skill="attack"]').click();
    const openingForecast = await page.evaluate(() => demo.getForecast());
    assert(openingForecast.valid, JSON.stringify(openingForecast.invalid));
    assert.equal((await page.evaluate(() => demo.getPlan()))[0].target, 'millCanalFrog');
    await page.locator('#commit').click();
    await page.waitForFunction(() => !demo.getStatus().playing);
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getState())).phase, 'plan');
    if (firstDungeonOnly) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        document.documentElement.dataset.gameLayout = 'mobile';
      });
      for (let round = 0; round < 8; round++) {
        const state = await page.evaluate(() => demo.getState());
        if (state.phase === 'victory') break;
        assert.notEqual(state.phase, 'defeat');
        const plan = buildPlan(state);
        assert(plan.length > 0, 'The first mill fight must remain playable on mobile');
        await enterActions(plan, state);
        const forecast = await page.evaluate(() => demo.getForecast());
        assert(forecast.valid, JSON.stringify(forecast.invalid));
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing, null, { timeout: 30000 });
        await finishDialogue();
      }
      assert.equal((await page.evaluate(() => demo.getState())).phase, 'victory');
      await page.waitForFunction(() => document.querySelector('#result').open, null, {
        timeout: 30000,
      });
      await finishSettlement(page);
      assert.equal(await page.locator('#continue').isVisible(), true);
      assert.equal(
        await page.evaluate(() => document.documentElement.dataset.gameLayout),
        'mobile',
      );
      assert.deepEqual(errors, []);
      return {
        playModeSelection: true,
        wildernessPrologue: true,
        prologueTutorial: true,
        mobilePrologueExit: firstDungeonOnly,
        millArrival: true,
        firstDungeonEdithLesson: true,
        firstActionResolved: true,
        scriptApiCalls: 0,
      };
    }
    const completed = [];
    let armourReminder = false;
    for (let room = 0; room < 5; room++) {
      await finishDialogue();
      if (room === 3) {
        await page.locator('#opening-preview .enemy-cell,#timeline .enemy-cell').first().click();
        await finishDialogue();
        const inspected = await page.evaluate(() => demo.getLibrary().campaign);
        assert.equal(inspected.tutorial, 'mill-synergy');
        assert.equal(inspected.tasks.crossfire, true);
      }
      if ([1, 2].includes(room)) {
        assert.equal(
          (await page.evaluate(() => demo.getLibrary())).campaign.tutorial,
          room === 1 ? 'mill-vulnerable' : 'mill-elite',
        );
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing);
        await finishDialogue();
        if (room === 1) {
          await page.locator('[data-unit="lyria"]').click();
          await page.locator('[data-skill="attack"]').click();
          await page.locator('[data-unit="millNettle"]').click();
        } else {
          assert.equal(
            (await page.evaluate(() => demo.getLibrary())).inventory.items['slow-potion'],
            1,
          );
          const bag = await page.locator('#backpack-open').boundingBox();
          const ap = await page.locator('#ap-orb').boundingBox();
          assert(Math.abs(bag.width - ap.width) < 1 && Math.abs(bag.height - ap.height) < 1);
          assert(bag.x > ap.x + ap.width);
          await page.locator('#backpack-open').click();
          assert.equal(
            await page.locator('#backpack-dialog').evaluate((el) => el.tagName),
            'SECTION',
          );
          assert.equal(await page.locator('#backpack-items [data-item]').count(), 1);
          await page.waitForTimeout(260);
          const itemIcon = await page.locator('#backpack-items .bag-item img').boundingBox();
          const itemSlot = await page.locator('#backpack-items .bag-item').boundingBox();
          assert.equal(itemIcon.width, 36);
          assert.equal(itemIcon.height, 36);
          assert(itemSlot.width <= 80 && itemSlot.height <= 90);
          assert.equal(await page.locator('#backpack-items .bag-item small').count(), 0);
          assert(
            (await page.locator('#backpack-items .bag-item').getAttribute('data-tooltip')).includes(
              '施加1层迟缓',
            ),
          );
          await page.screenshot({ path: path.join(output, 'backpack-inline.png') });
          await page.setViewportSize({ width: 844, height: 390 });
          await page.waitForTimeout(300);
          const compactBag = await page.locator('#backpack-open').boundingBox();
          const compactAp = await page.locator('#ap-orb').boundingBox();
          const compactPanel = await page.locator('#backpack-dialog').boundingBox();
          assert(Math.abs(compactBag.width - compactAp.width) < 1);
          assert(compactPanel.x >= 0 && compactPanel.y >= 0);
          assert(
            compactPanel.x + compactPanel.width <= 844 &&
              compactPanel.y + compactPanel.height <= 390,
          );
          await page.screenshot({ path: path.join(output, 'backpack-landscape.png') });
          await page.setViewportSize({ width: 1440, height: 836 });
          await page.waitForTimeout(300);
          await page.locator('[data-item="slow-potion"]').click();
          await page.locator('[data-unit="millGiantVole"]').click();
          assert.equal(
            (await page.evaluate(() => demo.getLibrary())).inventory.items['slow-potion'],
            1,
          );
          assert.equal(
            (await page.evaluate(() => demo.getForecast())).final.items['slow-potion'],
            0,
          );
          await page.screenshot({ path: path.join(output, 'tutorial-slow-item.png') });
          assert.equal(await page.locator('.item-projectile').count(), 0);
        }
        await finishDialogue();
        const demonstration = await page.evaluate(() => demo.getForecast());
        assert(demonstration.valid, JSON.stringify(demonstration.invalid));
        if (room === 2)
          assert(
            demonstration.events.some(
              (event) => event.type === 'item' && event.after.units.millGiantVole.buffs.slow === 1,
            ),
          );
        await page.locator('#commit').click();
        if (room === 2) {
          await page.locator('.item-projectile').waitFor({ state: 'attached' });
          const projectile = await page.locator('.item-projectile').evaluate((element) => ({
            src: element.getAttribute('src'),
            frames: element.getAnimations()[0].effect.getKeyframes(),
          }));
          assert(projectile.src.endsWith('slow-potion.svg'));
          assert(projectile.frames.length > 2);
          await page.locator('.item-projectile').evaluate((element) => {
            const animation = element.getAnimations()[0];
            animation.pause();
            animation.currentTime = animation.effect.getTiming().duration * 0.55;
          });
          await page.screenshot({ path: path.join(output, 'item-throw.png') });
          await page
            .locator('.item-projectile')
            .evaluate((element) => element.getAnimations()[0].play());
        }
        await page.waitForFunction(() => !demo.getStatus().playing);
        await finishDialogue();
        assert.equal(
          (await page.evaluate(() => demo.getLibrary())).campaign.tutorial,
          room === 1 ? 'mill-vulnerable' : 'mill-elite',
        );
      }
      if (room === 4) {
        assert.equal(
          (await page.evaluate(() => demo.getLibrary())).campaign.tutorial,
          'mill-boss-mana',
        );
        const room4State = await page.evaluate(() => demo.getState());
        assert.deepEqual(room4State.enemyIds, ['millVolePup', 'millVoleAlpha', 'millCanalFrog']);
        assert(room4State.units.millVoleAlpha.maxHp >= 74);
        await page
          .locator('#gal-stage[data-owner="emblem-dialogue"]')
          .waitFor({ state: 'visible' });
        await finishGalDialogue(page, 'emblem-dialogue');
        assert.equal((await page.evaluate(() => demo.getState())).units.aegis.emblemCharge, 6);
        // Opening 1 AP: engage Tan Hongyu on protagonist and cast Balance on the Boss.
        await page.locator('[data-unit="aegis"]').click();
        await page.locator('[data-unit="aegis"]').click();
        await page.locator('[data-skill="emblem-balance"]').click();
        await page.locator('[data-unit="millVoleAlpha"]').click();
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing);
        await finishDialogue();
        // Round 1: spend MP with Edith, then let the Boss demonstrate its armour.
        await page.locator('[data-unit="lyria"]').click();
        await page.locator('[data-skill="tidal-moonlight"]').click();
        await finishDialogue();
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing);
        armourReminder = (await page.evaluate(() => demo.getLibrary())).campaign.tasks
          .millArmourLesson;
        await finishDialogue();
        await page.locator('#backpack-open').click();
        await page.locator('[data-item="mana-potion"]').click();
        await page.locator('[data-unit="lyria"]').click();
        await finishDialogue();
        const manaForecast = await page.evaluate(() => demo.getForecast());
        assert(manaForecast.valid);
        assert(
          manaForecast.events.some(
            (event) =>
              event.type === 'item' && event.logs.some((line) => /回复[1-9]\d*法力/u.test(line)),
          ),
        );
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing);
        await finishDialogue();
      }
      for (let round = 0; round < 24; round++) {
        const state = await page.evaluate(() => demo.getState());
        if (state.phase === 'victory') break;
        assert.notEqual(state.phase, 'defeat');
        const plan = buildPlan(state);
        assert(plan.length > 0, 'Tutorial must remain playable with only two characters');
        await enterActions(plan, state);
        const forecast = await page.evaluate(() => demo.getForecast());
        assert(forecast.valid, JSON.stringify(forecast.invalid));
        await page.locator('#commit').click();
        await page.waitForFunction(() => !demo.getStatus().playing, null, { timeout: 30000 });
        if ((await page.evaluate(() => demo.getLibrary())).campaign.tasks.millArmourLesson)
          armourReminder = true;
        await finishDialogue();
        const after = await page.evaluate(() => demo.getState());
        for (const [id, unit] of Object.entries(forecast.final.units)) {
          assert.equal(after.units[id].hp, unit.hp);
          assert.equal(after.units[id].mp, unit.mp);
        }
      }
      assert.equal((await page.evaluate(() => demo.getState())).phase, 'victory');
      await finishSettlement(page);
      completed.push(room);
      if (room < 4) {
        await page.locator('#continue').click();
        if (room === 2) {
          await page.locator('[data-rest="sleep"]').click();
          await page.locator('#rest-continue').click();
        }
        await page.waitForFunction(
          (currentRoom) => {
            const ready =
              demo.getStatus().mode === 'battle' &&
              demo.getState().encounter === currentRoom + 1 &&
              demo.getLibrary().campaign.tutorial ===
                ['mill-vulnerable', 'mill-elite', 'mill-synergy', 'mill-boss-mana'][currentRoom] &&
              document.querySelector('#scene-loading').hidden &&
              !document.querySelector('#battle').classList.contains('entering') &&
              (!demo.getStatus().animating ||
                document.querySelector('#guide-dialogue').open ||
                (!document.querySelector('#gal-stage').hidden &&
                  document.querySelector('#gal-stage').dataset.owner === 'guide-dialogue'));
            return ready || !document.querySelector('#chapter-theater').hidden;
          },
          room,
          { timeout: 60000 },
        );
        await finishVisibleTheater();
        await page.waitForFunction(
          (currentRoom) =>
            demo.getStatus().mode === 'battle' &&
            demo.getState().encounter === currentRoom + 1 &&
            demo.getLibrary().campaign.tutorial ===
              ['mill-vulnerable', 'mill-elite', 'mill-synergy', 'mill-boss-mana'][currentRoom] &&
            document.querySelector('#scene-loading').hidden &&
            !document.querySelector('#battle').classList.contains('entering') &&
            (!demo.getStatus().animating ||
              document.querySelector('#guide-dialogue').open ||
              (!document.querySelector('#gal-stage').hidden &&
                document.querySelector('#gal-stage').dataset.owner === 'guide-dialogue')),
          room,
          { timeout: 60000 },
        );
      }
    }
    assert(armourReminder, 'Edith comments on the actual Boss shield event');
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.completed, true);
    assert.equal((await page.evaluate(() => demo.getLibrary())).inventory.summonContracts, 1);
    assert.equal(await page.locator('.battle-rewards [aria-label="召唤契约 1"]').count(), 1);
    assert((await page.evaluate(() => demo.getLibrary())).inventory.ether > 0);
    await finishDialogue();
    await page.locator('#result-back').click();
    await finishDialogue();
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    await innReady();
    await finishDialogue();
    assert.equal((await page.evaluate(() => demo.getLibrary())).inventory.summonContracts, 1);
    await page.locator('#tutorial-action').click();
    await page
      .frameLocator('#inn-frame iframe')
      .locator('#summon-open')
      .waitFor({ state: 'visible', timeout: 15000 });
    await finishDialogue();
    await page.frameLocator('#inn-frame iframe').locator('#summon-open').click();
    await page.locator('#guide-dialogue[data-speaker="长景月汐"]').waitFor({ state: 'visible' });
    assert(
      (await page.locator('#guide-dialogue .guide-portrait').getAttribute('src')).includes(
        'changjing-yuexi.png',
      ),
    );
    await page.locator('#dialogue-next').click();
    await page.screenshot({ path: path.join(output, 'first-recruit-changjing-yuexi.png') });
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    assert.equal((await page.evaluate(() => demo.getLibrary())).inventory.summonContracts, 0);
    await finishDialogue();
    library = await page.evaluate(() => demo.getLibrary());
    assert.equal(library.characters.filter((entry) => entry.setting.name === '长景月汐').length, 1);
    assert(library.party.includes('official-aegis'));
    assert.equal(library.campaign.tutorial, 'shop');
    assert.equal(requests.length, 0, 'The first contracted companion does not call a model API');
    const bookshelfFrame = await innReady();
    await bookshelfFrame.evaluate(() => window.assetPreview.placeNow('bookshelf'));
    await bookshelfFrame.locator('#bookshelf-archives').click();
    await page.locator('#archive-dialog').waitFor({ state: 'visible' });
    await page.locator('#archive-dialog [data-archive-tab="records"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#records-text h4').length === 5);
    assert.equal(await page.locator('#records-text h4').count(), 5);
    assert((await page.locator('#records-text').textContent()).includes('战斗测试占位剧本'));
    assert(!(await page.locator('#records-text').textContent()).includes('伤害'));
    await page.locator('#archive-close').click();
    const frame = await innReady();
    await frame.evaluate(() => window.assetPreview.placeNow('table'));
    await frame.locator('#talk-open').click();
    await finishDialogue();
    assert.equal(await page.locator('#chat-send').isDisabled(), true);
    await page.locator('#chat-input').fill('开发者模式不必取得AI回复');
    await page.locator('#chat-input').press('Enter');
    await page.waitForFunction(() => demo.getLibrary().campaign.tutorial === 'shop');
    assert.equal(requests.length, 0, 'The developer shortcut never sends a chat request');
    await finishDialogue();
    await page.locator('#chat-close').click();
    assert.equal(
      await page.locator('#tutorial-text').textContent(),
      '用金币购买一瓶药水。',
      'The tutorial points directly to the potion dispenser',
    );
    await page.locator('#tutorial-action').click();
    const supplies = page.frameLocator('#inn-frame iframe');
    await page.locator('#void-shop[open][data-shop-mode="vending"]').waitFor();
    const gold = (await page.evaluate(() => demo.getLibrary())).inventory.gold;
    await page.locator('[data-shop-category=mana]').click();
    await page.locator('[data-shop-item=mana-potion]').click();
    await page.locator('[data-buy=mana-potion]').click();
    await page.locator('#shop-status').filter({ hasText: '+1' }).waitFor();
    assert.equal((await page.evaluate(() => demo.getLibrary())).inventory.gold, gold - 20);
    assert.equal(
      (await page.evaluate(() => demo.getLibrary())).campaign.tutorial,
      'equipment-exchange',
    );
    await page.screenshot({ path: path.join(output, 'void-shop.png') });
    await page.locator('#shop-close').click();
    await finishDialogue();
    assert.equal(
      await page.locator('#tutorial-text').textContent(),
      EDITH_LESSONS.equipmentExchange.lines.slice(1).join('\n'),
      'The tutorial points to the equipment exchange',
    );
    await page.locator('#tutorial-action').click();
    await supplies.locator('#equipment-exchange-open').click();
    await page.locator('#ether-forge').waitFor({ state: 'visible' });
    await finishDialogue();
    assert.equal(
      (await page.evaluate(() => demo.getLibrary())).campaign.tutorial,
      'equipment-exchange',
    );
    await page.locator('#forge-lesson').waitFor({ state: 'visible' });
    const lessonText = () => page.locator('#forge-lesson-text').textContent();
    assert.match(await lessonText(), /以太.*兑换券/);
    await page.locator('#forge-lesson-next').click();
    assert.match(await lessonText(), /宝珠.*宝石/);
    await page.locator('#forge-lesson-next').click();
    assert.match(await lessonText(), /铁匠铺.*升级.*重铸/);
    await page.locator('#forge-lesson-next').click();
    assert.equal((await page.evaluate(() => demo.getLibrary())).campaign.tutorial, 'depart-again');
    await finishDialogue();
    await page.screenshot({ path: path.join(output, 'tutorial-equipment-exchange.png') });
    await page.locator('[data-forge-close]').click();
    await finishDialogue();
    const returnedFrame = await innReady();
    await finishDialogue();
    if (await page.locator('#chat-dialog').evaluate((el) => el.open))
      await page.locator('#chat-close').click();
    await returnedFrame.evaluate(() => window.assetPreview.placeNow('gate'));
    await returnedFrame.locator('#enter').click();
    await page.locator('#destination-dialog').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#destination-regions [data-region]').count(), 1);
    await page.locator('#destination-region-confirm').click();
    assert.equal(await page.locator('[data-map-node]:not([disabled])').count(), 2);
    assert.equal(await page.locator('.destination-node.cleared').count(), 1);
    await page.locator('[data-map-node]:not(.cleared):not([disabled])').click();
    await page.locator('#destination-start').click();
    await page.locator('#prepare-done').click();
    await finishDialogue();
    await page.locator('#prepare-done').click();
    await page.waitForFunction(
      () =>
        demo.getLibrary().campaign.tutorial === 'complete' && demo.getStatus().mode === 'battle',
    );
    assert.equal(
      (await page.evaluate(() => demo.getLibrary())).relationships['official-aegis']?.gains || 0,
      0,
    );
    await page.waitForFunction(() => !document.querySelector('#story-feed').open);
    const automatic = await page.evaluate(() => window.automaticJournals);
    assert(
      automatic.length >= 5,
      'Four later fights including Boss start, and the next dungeon open automatically',
    );
    assert(
      automatic.every((entry) => !entry.resultVisible),
      'The final journal opens before settlement',
    );
    await page.evaluate(() => demo.returnInn());
    await page.evaluate(() => demo.saveSlot('slot2'));
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    await page.evaluate(() => demo.loadSlot('slot2'));
    library = await page.evaluate(() => demo.getLibrary());
    assert.equal(library.characters.length, 3);
    assert.equal(library.campaign.completed, true);
    assert(library.party.includes(library.campaign.protagonistId));
    assert.deepEqual(errors, []);
    return {
      defaultPresetProtagonistWithoutApi: true,
      characterApiCalls: 0,
      edithWithoutSummoning: true,
      scriptApiCalls: 0,
      typedProseAndDialogue: true,
      dragSwapAndItemTutorial: true,
      emptySlotDodge: true,
      vulnerableSlowAndManaLessons: true,
      bossArmourReminder: armourReminder,
      singleEnemyAutoTarget: true,
      arrivalFacingAwayFromGate: true,
      sparseParty: 2,
      guidedOpening: true,
      enemyPreview: true,
      journalRead: true,
      fiveRooms: completed,
      replayMatchesForecast: true,
      mapsUnlockAfterBoss: 5,
      saveAndReload: true,
      guaranteedContractAndFirstRecruit: true,
      multiSpeakerRecruitDialogueResumes: true,
      errors,
    };
  } catch (failure) {
    await page.screenshot({ path: path.join(output, 'onboarding-failure.png') }).catch(() => {});
    throw failure;
  } finally {
    await page.close();
  }
}
