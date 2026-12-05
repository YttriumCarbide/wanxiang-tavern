import assert from 'node:assert/strict';
import path from 'node:path';
import { DUNGEON_SCENE_IDS, REGIONS } from '../../src/content/regions.js';
import { BIOMES } from '../../src/content/biomes.js';
import { legacySession } from './legacy-session.mjs';

export async function dungeonArtChecks({ browser, baseURL, output }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 850 },
    reducedMotion: 'reduce',
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  const files = new Set();
  const clocktowerMaps = ['clocktower-gallery', 'clocktower-radiant'];
  const sceneIds = [...DUNGEON_SCENE_IDS, ...clocktowerMaps];
  const worlds = sceneIds.map((id) => {
    const region = REGIONS[id];
    return {
      id: 'world-' + id,
      map: id,
      name: region.name,
      background: region.description,
      landmarks: region.sites,
      enemyIds: [...region.enemies, region.boss],
      enemyDefinitions: {},
    };
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.ok()) files.add(new URL(response.url()).pathname);
  });
  try {
    await page.goto(new URL('artbook.html?scene=' + DUNGEON_SCENE_IDS[0], baseURL).href);
    await page.waitForFunction(() => window.artbook && !window.artbook.status().loading);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.evaluate(() => window.artbook.weather('clear'));
    await page.locator('.artbook-panel').evaluate((panel) => {
      panel.style.visibility = 'hidden';
    });
    for (const id of sceneIds) {
      await page.evaluate((id) => window.artbook.select(id), id);
      await page.waitForFunction(
        () => !window.artbook.status().loading && !window.artbook.status().animating,
      );
      assert.equal(await page.locator('#atlas-title').textContent(), BIOMES[id].name);
      assert(files.has('/assets/' + BIOMES[id].asset + '.glb'));
      const status = await page.evaluate(() => window.artbook.status());
      assert.equal(status.outerEnvironment?.mode, 'authored-large');
      assert.equal(status.outerEnvironment?.drawBatches, 0);
      await page.screenshot({ path: path.join(output, id + '-scene.png') });
      if (DUNGEON_SCENE_IDS.includes(id)) {
        assert(status.landmarks.includes('Six_Grounded_Foundations'));
        await page.setViewportSize({ width: 844, height: 390 });
        await page.screenshot({ path: path.join(output, id + '-scene-mobile.png') });
        await page.setViewportSize({ width: 1440, height: 850 });
      }
    }

    await page.close();
    const destination = await context.newPage();
    await legacySession(destination, { worlds });
    destination.on('pageerror', (error) => errors.push(error.message));
    destination.on('response', (response) => {
      if (response.ok()) files.add(new URL(response.url()).pathname);
    });
    await destination.goto(baseURL);
    await destination.waitForFunction(() => !!window.demo);
    const inn = destination.frameLocator('#inn-frame iframe');
    await destination.locator('#inn-frame iframe').waitFor();
    await inn.locator('#status').waitFor({ state: 'detached', timeout: 60000 });
    await inn.locator('canvas').evaluate(() => window.assetPreview.placeNow('gate'), null, {
      timeout: 15000,
    });
    await inn.locator('#enter').click();

    const dialog = destination.locator('#destination-dialog');
    const preview = destination.locator('#destination-preview');
    const clickRegion = async (id) => {
      const button = dialog.locator(`[data-region="${id}"]`);
      const next = dialog.getByRole('button', { name: '下一页地图' });
      const prev = dialog.getByRole('button', { name: '上一页地图' });
      for (let step = 0; !(await button.count()) && step < 20; step += 1) {
        if ((await prev.count()) && !(await prev.isDisabled())) await prev.click();
        else break;
      }
      for (let step = 0; !(await button.count()) && step < 20; step += 1) {
        if ((await next.count()) && !(await next.isDisabled())) await next.click();
        else break;
      }
      await button.click();
    };
    for (const { id, map, name } of worlds) {
      await clickRegion(id);
      await destination.locator(`#destination-preview[data-ready="${map}"]`).waitFor();
      assert.equal(await dialog.locator('#destination-region-name').textContent(), name);
      const asset = BIOMES[map].previewAsset || map;
      assert(files.has('/assets/preview-' + asset + '.glb'));
      assert(await preview.locator('canvas').isVisible());
      await dialog.screenshot({ path: path.join(output, map + '-preview.png') });
    }

    await destination.setViewportSize({ width: 844, height: 390 });
    for (const { id, map } of worlds) {
      await clickRegion(id);
      await destination.locator(`#destination-preview[data-ready="${map}"]`).waitFor();
      const canvas = await preview.locator('canvas').boundingBox();
      assert(canvas.x >= 0 && canvas.y >= 0);
      assert(canvas.x + canvas.width <= 844 && canvas.y + canvas.height <= 390);
      assert(canvas.width > 0 && canvas.height > 0);
      if (clocktowerMaps.includes(map))
        await dialog.screenshot({ path: path.join(output, map + '-preview-mobile.png') });
    }
    assert.deepEqual(errors, []);
    return { scenes: sceneIds, desktopScreenshots: sceneIds.length * 2, landscapeMobile: true };
  } finally {
    await context.close();
  }
}
