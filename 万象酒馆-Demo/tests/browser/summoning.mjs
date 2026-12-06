import assert from 'node:assert/strict';
import path from 'node:path';
import { legacySession } from './legacy-session.mjs';
import { officialCharacter } from '../../src/ai/library.js';
import { characterWorldEntry } from '../../src/ai/worldbook.js';
import { tavernPresetFixture, characterDocument } from '../fixtures/ai.js';

export async function summoningChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  const errors = [];
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await legacySession(page);
    await page.goto(baseURL);
    await page.waitForFunction(() => !!window.demo);
    await page.evaluate(async () => {
      const [{ newCampaign, firstCompanion }, { defaultProtagonist }] = await Promise.all([
        import('/src/campaign.js'),
        import('/src/content/protagonist.js'),
      ]);
      const library = newCampaign(defaultProtagonist());
      library.campaign.completed = true;
      library.inventory.summonContracts = 4;
      firstCompanion(library);
      library.campaign.tutorial = 'complete';
      library.inventory.gold = 200;
      localStorage.setItem(
        'wanxiang.generation-options.v1',
        JSON.stringify({ developerMode: true, skipAiGeneration: false, allowRetreat: true }),
      );
      localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(library));
    });
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    async function openSummon() {
      const frame = page.frameLocator('#inn-frame iframe');
      await frame.locator('#status').waitFor({ state: 'detached', timeout: 60000 });
      await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('summon'));
      await frame.locator('#summon-open').waitFor({ state: 'visible' });
      const original = await frame.locator('#summon-open').boundingBox();
      await frame.locator('#summon-open').click();
      await page.locator('#summon-choice').waitFor({ state: 'visible' });
      await frame.locator('#summon-open').waitFor({ state: 'hidden' });
      const buttons = await page.locator('[data-summon-mode]').evaluateAll((elements) =>
        elements.map((element) => {
          const r = element.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        }),
      );
      for (const rect of buttons) {
        assert(Math.abs(rect.width - original.width) < 1);
        assert(Math.abs(rect.height - original.height) < 1);
      }
      assert(
        await page.locator('[data-summon-mode] b').evaluateAll((labels) =>
          labels.every((label) => {
            const text = label.getBoundingClientRect(),
              button = label.closest('button').getBoundingClientRect();
            return (
              text.x >= button.x &&
              text.right <= button.right &&
              text.y >= button.y &&
              text.bottom <= button.bottom
            );
          }),
        ),
      );
      assert(buttons[0].x + buttons[0].width < buttons[1].x);
      assert(buttons[0].y + buttons[0].height < buttons[2].y);
      await page.screenshot({ path: path.join(output, 'summon-four-methods.png') });
    }
    const handle = await page.locator('#ledger-handle').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(Math.max(10, handle.x - 140), handle.y + handle.height / 2, {
      steps: 6,
    });
    await page.mouse.up();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    assert.equal(await page.locator('#contract-count').textContent(), '3');
    assert.equal(await page.locator('#gold-count').textContent(), '200');
    const icon = await page.locator('#inn-resources img').first().boundingBox();
    assert.equal(icon.width, 24);
    assert.equal(icon.height, 24);
    const resource = await page.locator('#inn-resources > div').first().boundingBox();
    const toolbar = await page.locator('#ledger-speed-toggle').boundingBox();
    assert(resource.width * resource.height < toolbar.width * toolbar.height * 3);
    await page.screenshot({ path: path.join(output, 'inn-resources-compact.png') });
    await page.locator('#ledger-close').click();
    await page.locator('#ledger-drawer').waitFor({ state: 'hidden' });
    await page.route('**/api/ai/worldbooks/tavern-world', async (route) => {
      const response = await route.fetch();
      const result = await response.json();
      const cleanup = result.book.extensions?.wanxiang?.characterCleanup;
      if (cleanup)
        cleanup.removedIds = cleanup.removedIds.filter((id) => id !== 'official-luo-gongxu');
      result.book.entries['summon-fixture'] = characterWorldEntry(
        officialCharacter('luo-gongxu'),
        9000,
      );
      await route.fulfill({ json: result });
    });
    await openSummon();
    assert.equal(await page.locator('[data-summon-mode]').count(), 4);
    await page.locator('[data-summon-mode="official"]').click();
    await page.locator('#summon-method-notice').waitFor({ state: 'visible' });
    assert.match(await page.locator('#summon-method-notice').textContent(), /万象召唤术/);
    assert(!(await page.locator('#summon-wish').isVisible()));
    await page.locator('#summon-confirm').click();
    await page.locator('#summoned-dialog').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#summon-method-notice').isVisible(), false);
    assert.equal((await page.evaluate(() => demo.getLibrary())).characters.length, 4);
    assert.equal(await page.locator('#contract-count').textContent(), '2');
    await page.locator('#summoned-join').click();
    while (await page.locator('#companion-dialogue').isVisible())
      await page.locator('#companion-dialogue button').click();
    const stage = page.locator('#gal-stage');
    for (let index = 0; index < 60 && (await stage.isVisible()); index++) {
      if ((await stage.getAttribute('data-leaving')) === 'true')
        await page.waitForFunction(
          () => document.querySelector('#gal-stage').dataset.leaving !== 'true',
        );
      else await page.locator('.gal-page').click();
    }
    await page.route('**/api/ai/prompts/fixture', (route) =>
      route.fulfill({ json: { preset: { ...tavernPresetFixture(), id: 'fixture' } } }),
    );
    await page.route('**/api/ai/config', (route) =>
      route.fulfill({
        json: {
          character: {
            model: 'fixture',
            baseUrl: 'http://localhost:9000/v1',
            promptPresetId: 'fixture',
          },
        },
      }),
    );
    await page.route('**/api/ai/generate/character', async (route) => {
      requests.push(route.request().postDataJSON());
      if (requests.length === 1) {
        await route.fulfill({ status: 500, json: { error: '测试生成失败' } });
        return;
      }
      const entry = await page.evaluate(async (raw) => {
        const { normalizeCharacter } = await import('/src/ai/contracts.js');
        return normalizeCharacter(raw, 'character-summon-fixture');
      }, characterDocument());
      await route.fulfill({ json: { entry } });
    });
    await openSummon();
    await page.locator('[data-summon-mode="infinite"]').click();
    await page.locator('#summon-confirm').click();
    const wish = characterDocument().setting.name;
    await page.locator('#summon-wish').fill(wish);
    assert.equal(await page.locator('[data-summon-mode]:visible').count(), 0);
    assert.equal(
      await page.locator('#toast').evaluate((element) => getComputedStyle(element).visibility),
      'hidden',
    );
    await page
      .locator('#summon-choice')
      .evaluate((element) =>
        Promise.all(
          element
            .getAnimations({ subtree: true })
            .map((animation) => animation.finished.catch(() => {})),
        ),
      );
    await page.screenshot({ path: path.join(output, 'summon-methods.png') });
    await page.locator('#summon-confirm').click();
    await page.locator('#generation-diagnostics').waitFor({ state: 'visible' });
    assert.match(await page.locator('#diagnostic-issues').textContent(), /测试生成失败/);
    assert.equal(requests[0].brief, wish);
    assert.equal(
      await page.locator('#contract-count').textContent(),
      '2',
      'Failure must not spend a contract',
    );
    await page.locator('#diagnostic-close').click();
    await openSummon();
    await page.locator('[data-summon-mode="chaos"]').click();
    await page.locator('#summon-confirm').click();
    await page.evaluate(() => {
      window.savedRandom = Math.random;
      Math.random = () => 0.75;
    });
    await page.locator('#summon-confirm').click();
    await page.locator('#summoned-dialog').waitFor({ state: 'visible' });
    await page.evaluate(() => {
      Math.random = window.savedRandom;
    });
    assert.equal(requests[1].brief, wish);
    assert.equal(await page.locator('#contract-count').textContent(), '1');
    await page.locator('#summoned-join').click();
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    assert.equal(await page.locator('#contract-count').textContent(), '1');
    assert.equal((await page.evaluate(() => demo.getLibrary())).characters.length, 5);
    assert.deepEqual(errors, []);
    return {
      officialFromWorldbook: true,
      infiniteWish: true,
      chaosWish: true,
      failureKeepsContract: true,
      persisted: true,
    };
  } finally {
    await page.close();
  }
}
