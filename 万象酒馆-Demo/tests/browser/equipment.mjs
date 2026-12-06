import assert from 'node:assert/strict';
import path from 'node:path';
import { openCityFacility } from './city-facility.mjs';
import { travelTownScene } from './town-navigation.mjs';
import { legacySession, openShelfPanel } from './legacy-session.mjs';
import { newCampaign, firstCompanion } from '../../src/campaign.js';
import { defaultProtagonist } from '../../src/content/protagonist.js';
import { normalizeCharacter, normalizeScript } from '../../src/ai/contracts.js';
import { adventureTestScript } from '../../src/content/generation-mode.js';
import { completeExploration } from '../../src/exploration.js';
import { characterDocument, tavernPresetFixture } from '../fixtures/ai.js';
import {
  blacksmithSaleGold,
  buyEquipment,
  equip,
  grantDecoration,
  grantGem,
  instantiateEquipmentFromDescriptor,
} from '../../src/equipment.js';
import { DECORATION_POOL } from '../../src/content/decorations.js';
import { GEM_POOL } from '../../src/content/gems.js';

async function assertEquipmentVoucherIconCentered(page) {
  const icon = page.locator('#ledger-drawer #inn-resources img[src$="equipment-voucher.svg"]');
  await icon.waitFor({ state: 'visible' });
  await icon.evaluate((image) => image.decode());

  const geometry = await page.evaluate(async () => {
    const image = document.querySelector(
      '#ledger-drawer #inn-resources img[src$="equipment-voucher.svg"]',
    );
    const response = await fetch(image.currentSrc);
    if (!response.ok) throw Error(`Voucher SVG request failed: ${response.status}`);

    const source = await response.text();
    const documentSvg = new DOMParser().parseFromString(source, 'image/svg+xml');
    if (documentSvg.querySelector('parsererror')) throw Error('Voucher SVG is not valid XML');

    const svg = document.importNode(documentSvg.documentElement, true);
    const ticket = svg.querySelector('path');
    const crest = svg.querySelector('polygon');
    if (!ticket || !crest) throw Error('Voucher SVG ticket outline or crest is missing');

    svg.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
    document.body.append(svg);
    try {
      const ticketBox = ticket.getBBox();
      const crestBox = crest.getBBox();
      const iconBox = image.getBoundingClientRect();
      return {
        artworkCenterOffsetX: crestBox.x + crestBox.width / 2 - (ticketBox.x + ticketBox.width / 2),
        artworkCenterOffsetY:
          crestBox.y + crestBox.height / 2 - (ticketBox.y + ticketBox.height / 2),
        iconWidth: iconBox.width,
        iconHeight: iconBox.height,
        sourceWidth: image.naturalWidth,
        sourceHeight: image.naturalHeight,
      };
    } finally {
      svg.remove();
    }
  });

  assert.equal(geometry.artworkCenterOffsetX, 0, 'Voucher crest is horizontally centered');
  assert.equal(geometry.artworkCenterOffsetY, 0, 'Voucher crest is vertically centered');
  assert(geometry.iconWidth > 0, 'Voucher icon has a rendered width');
  assert.equal(geometry.iconWidth, geometry.iconHeight, 'Voucher icon keeps a square viewport');
  assert(geometry.sourceWidth > 0 && geometry.sourceHeight > 0, 'Voucher SVG is loaded');
  assert.equal(geometry.sourceWidth, geometry.sourceHeight, 'Voucher SVG has a square viewBox');
}

export async function equipmentChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  const errors = [];
  const calls = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await legacySession(page);
  await page.addInitScript(() => {
    if (location.origin === 'null') return;
    const key = 'wanxiang.generation-options.v1';
    const options = JSON.parse(localStorage.getItem(key) || '{}');
    localStorage.setItem(key, JSON.stringify({ ...options, allowRetreat: false }));
  });
  async function readGal(wait = false) {
    const stage = page.locator('#gal-stage');
    if (wait) await stage.waitFor({ state: 'visible' });
    for (let index = 0; index < 160 && (await stage.isVisible()); index++) {
      if ((await stage.getAttribute('data-leaving')) === 'true')
        await page.waitForFunction(
          () => document.querySelector('#gal-stage').dataset.leaving !== 'true',
        );
      else await page.locator('.gal-page').click();
    }
  }
  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!window.demo);
    const library = newCampaign(defaultProtagonist());
    library.campaign.completed = true;
    library.inventory.summonContracts = 5;
    firstCompanion(library);
    library.campaign.tutorial = 'complete';
    library.unlockedDungeons = ['ruins', 'forest', 'mill'];
    for (const id of ['mill-1-canal', 'mill-2-hall']) {
      const node = library.exploration.mill.frontier.find(({ nodeId }) => nodeId === id);
      assert(completeExploration(library.exploration, node));
    }
    // Mark the mainline route complete using the persisted field checked by gameplay.
    library.exploration.ruins.completed = 6;
    library.inventory.ether = 40;
    library.inventory.equipmentVouchers = 1;
    library.inventory.items['health-potion'] = 2;
    library.archives.items.push({
      id: 'item-test',
      name: '回廊晶片',
      category: 'pendant',
      description: '微光晶片',
      value: 10,
      map: 'ruins',
      converted: true,
      source: {
        scriptId: 'test-script',
        runId: 'test-run',
        title: '回廊往事',
        encounter: 0,
        map: 'ruins',
      },
    });
    library.archives.npcs.push({
      id: 'npc-test',
      name: '时砂',
      content: '穿着旧斗篷的时术师。',
      sources: [
        {
          scriptId: 'test-script',
          runId: 'test-run',
          title: '回廊往事',
          encounter: 0,
          map: 'ruins',
        },
      ],
    });
    library.scripts.push({
      id: 'test-script',
      schemaVersion: 4,
      title: '回廊往事',
      tags: [],
      story: Array(5).fill('在回廊中遇见时砂，拾起微光晶片。'),
      npcs: [],
      items: [],
      nextHook: { setting: '' },
      party: [],
      boss: 'bossGate',
      chapter: 1,
    });
    await page.evaluate((library) => {
      localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(library));
      localStorage.setItem(
        'wanxiang.generation-options.v1',
        JSON.stringify({ developerMode: true, skipAiGeneration: false }),
      );
    }, library);
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    await openShelfPanel(page, 'archives');
    assert.equal(await page.locator('#archive-text input').first().getAttribute('readonly'), '');
    assert.equal(
      await page.locator('#archive-text button').filter({ hasText: '调整设定' }).isVisible(),
      false,
    );
    await page.locator('#archive-close').click();
    const header = await page.locator('.app-header nav > button').allTextContents();
    assert(!header.includes('总结') && !header.includes('图鉴'));
    assert.equal(
      await page.frameLocator('#inn-frame iframe').locator('[data-shelf-action]').count(),
      1,
    );
    await page.route('**/api/ai/generate/*', (route) => {
      calls.push(new URL(route.request().url()).pathname.split('/').at(-1));
      return route.fulfill({ status: 400, json: { error: 'Unexpected generation request' } });
    });
    async function innMessage(type) {
      const frame = page.frameLocator('#inn-frame iframe');
      await frame.locator('#status').waitFor({ state: 'detached', timeout: 60000 });
      await frame
        .locator('canvas')
        .evaluate((_, type) => parent.postMessage({ type }, location.origin), type);
    }
    async function setAiSkipping(enabled) {
      await page.locator('#ai-open').click();
      await page.locator('[data-ai-tab="game"]').click();
      const toggle = page.locator('[data-generation-option="skipAiGeneration"]');
      if (enabled) await toggle.check();
      else await toggle.uncheck();
      await page.locator('#ai-close').click();
    }
    await innMessage('tavern-equipment-exchange');
    const forge = page.locator('#ether-forge');
    await forge.waitFor({ state: 'visible' });
    assert.equal(await forge.locator('#forge-refine, #forge-config').count(), 0);
    const archived = await page.evaluate(() => {
      const { equipment, archives } = demo.getLibrary();
      return equipment.catalog.find(({ id }) => id === archives.items[0].refinedTemplateId);
    });
    assert.equal(archived.name, '回廊晶片');
    assert(archived.skillGrants.length > 0);
    await forge.locator(`[data-forge-select="${archived.id}"]`).click();
    await forge.locator(`[data-forge-favorite="${archived.id}"]`).click();
    await page.waitForFunction(
      (id) => demo.getLibrary().equipment.favorites.includes(id),
      archived.id,
    );
    await forge.locator('#forge-redeem').click();
    await forge.locator('#forge-status').filter({ hasText: '已兑换' }).waitFor();
    const pendantId = await page.evaluate((id) => {
      const { inventory, equipment } = demo.getLibrary();
      return {
        ether: inventory.ether,
        owned: equipment.owned.find((item) => item.templateId === id)?.id,
      };
    }, archived.id);
    assert.equal(pendantId.ether, 30);
    assert(pendantId.owned);
    await forge.locator('#forge-voucher-btn').click();
    await forge.locator('#forge-status').filter({ hasText: '已兑换并获得' }).waitFor();
    const voucherResult = await page.evaluate(() => {
      const { inventory, equipment } = demo.getLibrary();
      return { inventory, gear: equipment.owned.find((entry) => entry.id.startsWith('voucher-')) };
    });
    assert.equal(voucherResult.inventory.equipmentVouchers, 0);
    assert.equal(voucherResult.inventory.ether, 30);
    assert(voucherResult.gear.skillGrants.length > 0);
    assert.deepEqual(calls, []);
    await page.screenshot({ path: path.join(output, 'equipment-exchange.png') });
    await page.locator('[data-forge-close]').click();
    const handle = await page.locator('#ledger-handle').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(Math.max(10, handle.x - 140), handle.y + handle.height / 2, {
      steps: 6,
    });
    await page.mouse.up();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    await page.locator('#party-toggle').click();
    await page.locator('[data-prepare-slot="0"]').click();
    const select = page.locator('[data-equipment-slot="2"]');
    await select.selectOption(pendantId.owned);
    assert.equal(
      (await page.evaluate(() => demo.getLibrary())).characters[0].equipment[2],
      pendantId.owned,
    );
    await page.screenshot({ path: path.join(output, 'preparation-equipment.png') });
    await page.locator('#prepare-done').click();
    await page.locator('#ledger-drawer-host.is-open #ledger-close').click();
    await page.locator('#ledger-drawer-host').waitFor({ state: 'hidden' });
    await page.route('**/api/ai/config', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const profiles = await response.json();
      for (const kind of ['character', 'script'])
        profiles[kind] = {
          ...profiles[kind],
          baseUrl: 'http://127.0.0.1:9999/v1',
          model: 'fixture',
          promptPresetId: 'equipment-fixture',
        };
      await route.fulfill({ json: profiles });
    });
    await page.route('**/api/ai/prompts/equipment-fixture', (route) =>
      route.fulfill({ json: { preset: { ...tavernPresetFixture(), id: 'equipment-fixture' } } }),
    );
    const entry = normalizeCharacter(characterDocument(), 'character-known-npc');
    await page.route('**/api/ai/generate/character', async (route) => {
      const input = route.request().postDataJSON();
      assert.equal(input.purpose, 'npc');
      assert.equal(input.npc.id, 'npc-test');
      calls.push('npc');
      await route.fulfill({
        json: {
          entry,
          arrivalDialogue: [
            { speaker: 'character', text: '还记得回廊里的那盏灯吗？' },
            { speaker: 'player', text: '欢迎来到酒馆。' },
          ],
        },
      });
    });
    await setAiSkipping(false);
    await innMessage('tavern-summon');
    if (!(await page.locator('#summon-choice').isVisible())) {
      const ledger = page.locator('#ledger-drawer-host.is-open');
      if (await ledger.isVisible()) {
        await ledger.locator('.ledger-backdrop').click({
          position: { x: 8, y: Math.round((page.viewportSize()?.height || 836) / 2) },
        });
        await page.locator('#ledger-drawer-host').waitFor({ state: 'hidden' });
      }
      const frame = page.frameLocator('#inn-frame iframe');
      await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('summon'));
      await frame.locator('#summon-open').click();
    }
    await page.locator('[data-summon-mode="npc"]').click();
    await page.locator('#summon-confirm').click();
    await page.locator('#summoned-dialog').waitFor({ state: 'visible' });
    const recruited = await page.evaluate(() => demo.getLibrary());
    assert.equal(recruited.archives.npcs.length, 0);
    assert.equal(recruited.inventory.summonContracts, 3);
    assert(recruited.refinedNpcs.includes('时砂'));
    await page.locator('#summoned-join').click();
    await readGal(true);
    await setAiSkipping(false);
    assert(
      !(await page.evaluate(() => demo.getLibrary())).tavernChat.some((message) =>
        message.content.includes('还记得回廊'),
      ),
    );
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**/api/ai/generate/script', async (route) => {
      calls.push('script');
      await pending;
      await route.fulfill({
        json: { entry: normalizeScript(adventureTestScript('forest'), 'equipment-reservation') },
      });
    });
    const before = (await page.evaluate(() => demo.getLibrary())).party.filter(Boolean).sort();
    const frame = page.frameLocator('#inn-frame iframe');
    await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('gate'));
    await frame.locator('#enter').click();
    await page.locator('#destination-regions button[data-region="forest"]').click();
    await page.locator('#destination-region-confirm').click();
    await page.locator('#destination-start').click();
    await page.locator('#ledger-handle[data-request-state="pending"]').waitFor();
    await page.locator('#ledger-handle').click();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    const backgroundStatus = page.locator('.api-background-status');
    await backgroundStatus.getByText(/下章筹备中/).waitFor();
    assert.equal((await page.evaluate(() => demo.getLibrary())).prepared, null);
    assert.deepEqual(
      (await page.evaluate(() => demo.getLibrary())).party.filter(Boolean).sort(),
      before,
    );
    await page.screenshot({ path: path.join(output, 'script-reservation-pending.png') });
    release();
    const enterPrepared = backgroundStatus.getByRole('button', { name: '进入副本', exact: true });
    await enterPrepared.waitFor({ state: 'visible' });
    const preparedCast = await page.evaluate(() =>
      demo
        .getLibrary()
        .scripts.at(-1)
        .party.map(({ id }) => id)
        .sort(),
    );
    assert.deepEqual(preparedCast, before);
    await enterPrepared.click();
    await page.waitForFunction(() => demo.getStatus().mode === 'battle');
    await page.evaluate(() => {
      const library = demo.getLibrary();
      library.progression = {
        settlements: ['one', 'two'],
        pandoraJoined: false,
        swapLesson: 'none',
      };
      localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(library));
      localStorage.setItem(
        'wanxiang.generation-options.v1',
        JSON.stringify({
          developerMode: true,
          allowRetreat: false,
          protagonistApi: false,
          scriptApi: false,
        }),
      );
    });
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    await page.locator('#gal-stage').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(output, 'pandora-second-return.png') });
    await readGal();
    await page.waitForFunction(() => demo.getLibrary().progression.pandoraJoined);
    await readGal();
    await innMessage('enter-dungeon');
    await page.locator('#destination-regions button[data-region="mill"]').click();
    await page.locator('#destination-region-confirm').click();
    const loft = await page.evaluate(
      () =>
        demo.getLibrary().exploration.mill.frontier.find(({ nodeId }) => nodeId === 'mill-3-loft')
          .id,
    );
    await page.locator(`#destination-map [data-map-node="${loft}"]`).click();
    await page.locator('#destination-start').click();
    await page.locator('#ledger-handle[data-request-state="ready"]').waitFor();
    await page.locator('#ledger-handle').click();
    await page.locator('#ledger-drawer-host.is-open').waitFor();
    const preparedJourney = page
      .locator('.api-background-status')
      .getByRole('button', { name: '进入副本', exact: true });
    await preparedJourney.waitFor({ state: 'visible' });
    await preparedJourney.click();
    await page
      .waitForFunction(() => demo.getStatus().mode === 'battle', null, { timeout: 60000 })
      .catch(async (error) => {
        await page.screenshot({ path: path.join(output, 'equipment-departure-failure.png') });
        const state = await page.evaluate(() => ({
          status: demo.getStatus(),
          options: localStorage.getItem('wanxiang.generation-options.v1'),
          scene: document.querySelector('#scene-loading').textContent,
          toast: document.querySelector('#toast').textContent,
          dialogs: [...document.querySelectorAll('dialog[open]')].map((node) => node.id),
        }));
        throw Error(error.message + '\n' + JSON.stringify(state));
      });
    await page.locator('#formation-lesson:not([hidden])').waitFor({ state: 'attached' });
    await readGal();
    await page.locator('#formation-lesson').waitFor();
    await page.waitForFunction(() => !demo.getStatus().animating);
    assert.equal(await page.locator('#back-inn').isVisible(), false);
    await page.evaluate(() => demo.returnInn());
    assert.equal(await page.evaluate(() => demo.getStatus().mode), 'battle');
    const state = await page.evaluate(() => demo.getState());
    const pandora = state.formation
      .slice(3)
      .find((id) => state.heroDefinitions[id]?.name === '潘多拉');
    assert.equal(state.phase, 'opening');
    assert(state.units[pandora].entryReady);
    const beetle = 'millShellBeetle';
    assert.deepEqual(state.enemyIds, ['millDustBat', beetle]);
    await page.locator('#commit').click();
    await page.waitForFunction(() => demo.getState().round === 1 && !demo.getStatus().playing);
    await page.locator('#formation-lesson').filter({ hasText: '大壳甲虫正对' }).waitFor();
    const front = state.formation[2];
    await page.locator(`[data-rear="${pandora}"]`).click();
    await page.locator(front ? `[data-unit="${front}"]` : '[data-empty-slot="2"]').click();
    const { events } = await page.evaluate(() => demo.getForecast());
    assert(events.some(({ type, actor }) => type === 'entrySkill' && actor === pandora));
    assert(
      events.some(
        ({ type, actor, blockedBy }) => type === 'skip' && actor === beetle && blockedBy === 'bind',
      ),
    );
    await page.locator('#commit').click();
    await page.waitForFunction(() => demo.getLibrary().progression.entryLesson === 'done');
    await page.locator('#formation-lesson').waitFor({ state: 'hidden' });
    await page.screenshot({ path: path.join(output, 'mill-loft-entry-lesson.png') });
    assert.deepEqual(errors, []);
    assert.deepEqual(calls, ['npc', 'script']);
    return {
      legacyArchiveExchange: true,
      localVoucher: true,
      exactPrice: true,
      equipmentSlots: true,
      knownNpc: true,
      ephemeralDialogue: true,
      frozenDeparture: true,
      archiveGuard: true,
      pandoraEvent: true,
      realSwapLesson: true,
      retreatGuard: true,
      actualEntrySkillLesson: true,
      ...(await forgeWorkspaceChecks({ browser, baseURL, output })),
    };
  } finally {
    await page.close();
  }
}

async function forgeWorkspaceChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await legacySession(page);
  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!window.demo);
    const library = newCampaign(defaultProtagonist());
    firstCompanion(library);
    library.campaign.completed = true;
    library.campaign.tutorial = 'complete';
    library.inventory.ether = 500;
    library.inventory.gold = 1000;
    library.inventory.equipmentVouchers = 1;
    library.characters[0].growth.level = 25;
    const templates = ['weapon', 'armor', 'pendant'].map(
      (category) =>
        instantiateEquipmentFromDescriptor({
          id: `ui-eq-${category}`,
          name: `UI · ${category}`,
          flavor: '',
          value: 10,
          level: 1,
          quality: 'rare',
          category,
          seed: 12,
        }).template,
    );
    library.equipment.catalog = templates;
    for (const template of templates)
      buyEquipment(library, template.id, `ui-owned-${template.category}`, { seed: 12 });
    const member = library.characters[0].id;
    equip(library, member, 0, 'ui-owned-weapon');
    equip(library, member, 1, 'ui-owned-armor');
    const jewel = DECORATION_POOL.find((entry) => entry.slotSize === 1);
    grantDecoration(library, jewel.id, 'ui-jewel');
    grantGem(library, GEM_POOL[0].id, 'ui-gem');

    await page.evaluate((library) => {
      localStorage.setItem('wanxiang.worldbooks.v1', JSON.stringify(library));
    }, library);
    await page.reload();
    await page.waitForFunction(() => !!window.demo);
    const item = (category) =>
      page.evaluate(
        (id) => demo.getLibrary().equipment.owned.find((entry) => entry.id === id),
        `ui-owned-${category}`,
      );
    const gold = () => page.evaluate(() => demo.getLibrary().inventory.gold);
    const confirm = page.locator('.equipment-feedback-dialog[open]');
    const accept = () => confirm.locator('.equipment-feedback-confirm').click();
    const cancel = () => confirm.locator('.equipment-feedback-cancel').click();
    const openParty = async () => {
      await page.locator('#ledger-handle').press('Enter');
      await page.locator('#ledger-drawer-host.is-open').waitFor();
      await assertEquipmentVoucherIconCentered(page);
      await page.locator('#party-toggle').click();
      await page.locator('[data-prepare-slot="0"]').click();
    };
    const closeParty = async () => {
      await page.locator('#prepare-done').click();
      await page.locator('#ledger-drawer-host.is-open #ledger-close').click();
      await page.locator('#ledger-drawer-host').waitFor({ state: 'hidden' });
    };
    const socket = (category) =>
      page.locator(`[data-equipment-id="ui-owned-${category}"][data-decoration-slot="0"]`);
    const socketDialog = page.locator('#decoration-socket-dialog[open]');
    const mount = async (category) => {
      const row = socket(category);
      await row.locator('[data-decoration-picker]').click();
      await socketDialog.waitFor();
      await socketDialog
        .locator('.prepare-decoration-choice[data-decoration-choice="ui-jewel"]')
        .click();
      await socketDialog.locator('[data-decoration-insert]').click();
    };
    const waitForJewel = (category, mounted) =>
      page.waitForFunction(
        ({ id, mounted }) => {
          const gear = demo.getLibrary().equipment.owned.find((entry) => entry.id === id);
          return (gear?.socketedDecorationIds[0] === 'ui-jewel') === mounted;
        },
        { id: `ui-owned-${category}`, mounted },
      );
    await openParty();
    await mount('weapon');
    const closingLayout = await page
      .locator('#decoration-socket-dialog')
      .evaluate((dialog) => getComputedStyle(dialog).flexDirection);
    assert.equal(closingLayout, 'column', 'closing socket dialog preserves column flex layout');
    await waitForJewel('weapon', true);
    await mount('armor');
    assert.match(await confirm.innerText(), /转移.*珠/s);
    await cancel();
    if (await socketDialog.isVisible()) {
      await socketDialog.locator('[data-decoration-picker-close]').first().click();
    }
    assert.equal((await item('weapon')).socketedDecorationIds[0], 'ui-jewel');
    assert.equal((await item('armor')).socketedDecorationIds[0], null);
    await mount('armor');
    await accept();
    await waitForJewel('armor', true);
    assert.equal((await item('weapon')).socketedDecorationIds[0], null);
    await socket('armor').locator('[data-decoration-picker]').click();
    await socketDialog.waitFor();
    await socketDialog.locator('[data-decoration-remove]').click();
    assert.match(await confirm.innerText(), /摘下.*珠/s);
    await accept();
    await waitForJewel('armor', false);
    await mount('weapon');
    const reMountClosingLayout = await page
      .locator('#decoration-socket-dialog')
      .evaluate((dialog) => getComputedStyle(dialog).flexDirection);
    assert.equal(
      reMountClosingLayout,
      'column',
      'closing socket dialog preserves column flex layout',
    );
    await waitForJewel('weapon', true);
    await closeParty();

    await openCityFacility(page, 'blacksmith');
    const smith = page.locator('#city-blacksmith[open]');
    await smith.locator('[data-smith-pick="ui-owned-weapon"]').click();
    assert.deepEqual(
      await smith
        .locator('[data-smith-service]')
        .evaluateAll((buttons) => buttons.map((button) => button.dataset.smithService)),
      ['temper', 'reforge', 'sell'],
    );
    assert(await smith.locator('[data-smith-service="sell"]').isDisabled());
    const service = async (name) => {
      await smith.locator(`[data-smith-service="${name}"]`).click();
      assert.match(await confirm.locator('.equipment-feedback-cost').innerText(), /金币/);
    };
    const original = await item('weapon');
    await service('temper');
    await accept();
    const strike = smith.locator('.forge-operation-feedback[data-kind="temper"]');
    await strike.waitFor();
    assert.equal(
      await strike.evaluate((node) => getComputedStyle(node, '::before').animationName),
      'blacksmith-strike',
    );
    const upgraded = await item('weapon');
    assert.equal(upgraded.level, 2);
    for (const field of ['skillGrants', 'sockets', 'socketedDecorationIds'])
      assert.deepEqual(upgraded[field], original[field], field);

    const preview = smith.locator('.blacksmith-reforge-preview');
    const beforeReforge = await gold();
    await service('reforge');
    await cancel();
    assert.equal(await gold(), beforeReforge, 'cancelling the fee confirmation does not charge');
    await service('reforge');
    await accept();
    await preview.waitFor();
    assert.equal(await preview.locator('.blacksmith-reforge-card').count(), 2);
    const changedRows = await preview.locator('.blacksmith-change-summary li').count();
    assert(changedRows > 0, 'the comparison lists actual differences from the current equipment');
    assert.match(await preview.locator('header').first().innerText(), /重铸预览.*锻造变化对照/s);
    assert.match(await preview.innerText(), /原装备.*新候选/s);
    if ((await item('weapon')).socketedDecorationIds.some(Boolean))
      assert.match(await preview.innerText(), /已镶嵌的.*无损退回/s);
    const paid = await gold();
    assert(paid < beforeReforge);
    assert.deepEqual(await item('weapon'), upgraded);
    await preview.locator('[data-reforge-choice="keep"]').click();
    await preview.waitFor({ state: 'hidden' });
    assert.deepEqual(await item('weapon'), upgraded);
    assert.equal(await gold(), paid);
    await service('reforge');
    await accept();
    await preview.waitFor();
    await smith.screenshot({ path: path.join(output, 'blacksmith-reforge.png') });
    await preview.locator('[data-reforge-choice="replace"]').click();
    await preview.waitFor({ state: 'hidden' });
    const reforged = await item('weapon');
    assert.deepEqual(reforged.socketedDecorationIds, Array(reforged.sockets.length).fill(null));
    assert.equal(
      await page.evaluate(
        () => demo.getLibrary().equipment.decorations.filter(({ id }) => id === 'ui-jewel').length,
      ),
      1,
    );

    await smith.locator('[data-smith-pick="ui-gem"]').click();
    assert.equal(await smith.locator('[data-smith-service]').count(), 0);
    assert.match(await smith.innerText(), /探索.*DC/);
    await smith.locator('[data-smith-pick="ui-owned-pendant"]').click();
    const beforeSale = await gold();
    await service('sell');
    await accept();
    await smith.locator('[role="status"]').filter({ hasText: '已出售' }).waitFor();
    assert.equal(await item('pendant'), undefined);
    assert.equal(await gold(), beforeSale + blacksmithSaleGold(templates[2]));
    await smith.getByRole('button', { name: '离开铁匠铺' }).click();
    await smith.waitFor({ state: 'hidden' });
    await travelTownScene(page, 'tavern');
    const frame = page.frameLocator('#inn-frame iframe');
    await frame.locator('canvas').evaluate(() => window.assetPreview.placeNow('supplies'));
    await frame.locator('#equipment-exchange-open').click();
    await page.setViewportSize({ width: 844, height: 390 });
    const panel = page.locator('#ether-forge');
    await panel.locator('[data-forge-category="gem"]').click();
    assert(await panel.locator('#forge-redeem').isHidden(), 'exploration gems cannot be bought');
    await panel.locator('[data-forge-category="weapon"]').click();
    assert.match(await panel.locator('header h2').innerText(), /ETHER FORGE.*以太锻炉/s);
    await panel.locator('[data-forge-drawer="list"]').click();
    assert(await panel.locator('#forge-list').isVisible());
    await panel.locator('[data-forge-select]').first().click();
    assert(await panel.locator('#forge-catalog-content').isVisible());
    assert(await panel.locator('.forge-casting-actions').isVisible());
    assert(await panel.locator('#forge-redeem').isVisible());
    assert(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    await panel.screenshot({ path: path.join(output, 'equipment-exchange-844.png') });
    assert.deepEqual(errors, []);
    return {
      socketConfirmation: true,
      blacksmithGoldServices: true,
      reforgeComparison: true,
      explorationGemIsolation: true,
      voucherIconCentered: true,
      responsiveExchange: true,
    };
  } finally {
    await page.close();
  }
}
