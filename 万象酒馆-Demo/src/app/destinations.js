import { createRawResponse } from './raw-response.js';
import { quickTestOverlordsEnabled, generationEnabled } from '../generation-options.js';
import { quickTestOverlordMaps } from '../developer-quick-test.js';
import { needsContinuationWorld, continuationInput } from '../continuation-world.js';
import { MAINLINE_DUNGEONS, UNLOCKABLE_DUNGEONS, worldRegion, routeKey } from '../worlds.js';
import { addWorldRoute } from '../exploration.js';
import { MAP_API_ONLY_DUNGEONS, REGIONS } from '../content/regions.js';
import { FINAL_ENCOUNTER } from '../content/journey-rules.js';
import {
  explorationSpec,
  availableExplorations,
  explorationPreview,
  quickTestOverlordFrontier,
} from '../exploration.js';
import { DEFINITIONS } from '../data.js';
import { portraitUrl } from '../catalog.js';
import { html } from '../shared/html.js';
import { escapeText } from '../ui.js';
import { createDestinationPreview } from '../destination-preview.js';
import { query as $ } from './dom.js';
import { learning } from '../campaign.js';
import {
  buildOverlandPaperSvg,
  destinationMap,
  destinationTrail,
  destinationMark,
  destinationRegionTerrain,
} from '../destination-map.js';
import { canRecall } from '../recollections.js';

import { IMPERIAL_CROSSROADS, IMPERIAL_DUNGEONS } from '../content/imperial-network.js';
import { clearedCityDungeonIds } from '../city-directory.js';
import { wildernessCleared } from '../content/wilderness-encounters.js';

const SUMMARY_LIMIT = 78;

const CROSSROAD_PREREQS = Object.freeze(
  Object.fromEntries(
    [...IMPERIAL_CROSSROADS, ...IMPERIAL_DUNGEONS]
      .filter((entry) => entry.requiresCleared)
      .map((entry) => [entry.id, entry.requiresCleared]),
  ),
);

export function isDungeonClearedInLibrary(library, dungeonId) {
  if (!library || !dungeonId) return false;
  if (dungeonId === 'wilderness') return wildernessCleared(library.exploration);
  if (clearedCityDungeonIds(library).includes(dungeonId)) return true;
  const route = library.exploration?.[dungeonId];
  if (!route || typeof route !== 'object') return false;
  const cleared = Array.isArray(route.cleared) ? route.cleared : [];
  const overlord = REGIONS[dungeonId]?.nodes?.find((node) => node.overlord);
  if (overlord && cleared.some((entry) => entry?.nodeId === overlord.id)) return true;
  return (route.completed || 0) > 0;
}

export function canAccessOverlandDestination(library, id, { quickTest = false } = {}) {
  if (!id || MAP_API_ONLY_DUNGEONS.includes(id)) return false;
  if (quickTest && id !== 'clocktower-gallery') return true;
  const prerequisite = CROSSROAD_PREREQS[id];
  if (!prerequisite) return true;
  return isDungeonClearedInLibrary(library, prerequisite);
}

/** Environment browsing and a persistent, pannable tree of complete journeys. */
export function createDestinations(context) {
  const { session, events } = context;
  const isAnyQuickTest = () => quickTestOverlordsEnabled(session.ai.generationOptions);
  const unlockedBaseWorlds = () => {
    const unlocked = Array.isArray(session.ai.library.unlockedDungeons)
      ? session.ai.library.unlockedDungeons
      : [];
    const effective = new Set(unlocked);
    for (const id of UNLOCKABLE_DUNGEONS) {
      if ((session.ai.library.exploration?.[id]?.completed || 0) > 0) effective.add(id);
    }
    if (isAnyQuickTest()) {
      for (const map of UNLOCKABLE_DUNGEONS) effective.add(map);
      for (const map of quickTestOverlordMaps()) effective.add(map);
    }
    const availableMaps = isAnyQuickTest()
      ? [...new Set([...UNLOCKABLE_DUNGEONS, ...quickTestOverlordMaps()])]
      : UNLOCKABLE_DUNGEONS;
    return availableMaps.filter(
      (id) =>
        effective.has(id) &&
        canAccessOverlandDestination(session.ai.library, id, { quickTest: isAnyQuickTest() }),
    );
  };
  const isStarterTutorialMap = (mapId) =>
    mapId === 'mill' || (mapId === 'ruins' && !unlockedBaseWorlds().includes('mill'));
  const maps = () =>
    (learning(session.ai.library) || session.ai.library.campaign?.tutorial === 'depart-again') &&
    !isAnyQuickTest()
      ? unlockedBaseWorlds().includes('mill')
        ? ['mill']
        : unlockedBaseWorlds().includes('ruins')
          ? ['ruins']
          : ['singularity']
      : [
          ...unlockedBaseWorlds(),
          ...(session.ai.library.worlds || [])
            .filter(
              (world) =>
                !UNLOCKABLE_DUNGEONS.includes(world.id) &&
                !session.ai.library.atlasDiscoveries?.some(({ id }) => id === world.id),
            )
            .map((world) => world.id),
          'singularity',
        ];
  const nodesFor = (map) =>
    map === 'singularity'
      ? []
      : isAnyQuickTest() && quickTestOverlordMaps().includes(map)
        ? quickTestOverlordFrontier(
            session.ai.library.exploration[map],
            map,
            session.ai.generationOptions,
          )
        : learning(session.ai.library) && map === 'mill'
          ? (session.ai.library.exploration.mill?.frontier || []).slice(0, 1)
          : availableExplorations(session.ai.library.exploration[map] || { frontier: [] });
  const regionFor = (id) =>
    id === 'singularity'
      ? {
          name: '多元奇点',
          description:
            '前往尚未记录的世界，或在世界地图踏足有标识的遗迹以纳入副本之门。写下目的地与愿望，让奇点构筑新的道路。',
          sites: [],
        }
      : worldRegion(session.ai.library, id);
  const dialog = $('#destination-dialog');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let preview = null;
  let touch = null;
  let catalogueTap = null;
  let drag = null;
  let suppressClick = false;
  let suppressPreviewClick = false;
  let closingDiscovery = false;
  const rawResponse = createRawResponse(events, 'map-raw-response', '地图 API 原始回复');
  let stage = 'region';
  let request = null;
  const expand = $('#destination-expand');
  const detailsButton = $('#destination-details');
  const waypoints = $('#destination-waypoints');
  const form = document.createElement('dialog');
  form.id = 'world-construction';
  form.innerHTML =
    '<header><h2 id="world-title">构筑前往的世界</h2><button data-world-close aria-label="关闭">×</button></header><div class="world-blackhole" aria-hidden="true"><i></i></div><textarea id="world-brief" maxlength="10000" rows="6" placeholder="希望前往怎样的世界？可以补充时代、建筑、势力、人物与希望经历的故事…" aria-label="世界构筑要求"></textarea><p id="world-status" role="status"></p><footer><button data-world-config>配置地图 API</button><button data-world-submit class="primary">构筑世界</button></footer>';
  form.setAttribute('aria-labelledby', 'world-title');
  document.body.append(form);
  const lore = document.createElement('dialog');
  lore.id = 'destination-lore';
  lore.setAttribute('aria-labelledby', 'destination-lore-title');
  lore.innerHTML =
    '<header><h2 id="destination-lore-title"></h2><button aria-label="关闭世界背景">×</button></header><article></article>';
  document.body.append(lore);
  const more = document.createElement('button');
  more.id = 'destination-description';
  more.type = 'button';
  more.hidden = true;
  more.setAttribute('aria-haspopup', 'dialog');
  more.setAttribute('aria-controls', lore.id);
  more.textContent = '世界背景';
  expand.before(more);
  const details = document.createElement('dialog');
  details.id = 'destination-intel';
  details.setAttribute('aria-labelledby', 'destination-intel-title');
  details.innerHTML = html`<header>
      <h2 id="destination-intel-title"></h2>
      <button aria-label="关闭地点详情">×</button>
    </header>
    <article></article>
    <footer><button type="button" data-destination-lore>世界背景</button></footer>`;
  document.body.append(details);
  detailsButton.setAttribute('aria-controls', details.id);
  const castPicker = document.createElement('fieldset');
  castPicker.id = 'destination-story-cast';
  castPicker.className = 'destination-story-cast';
  castPicker.hidden = true;
  details.querySelector('footer').before(castPicker);
  let castDraft = null;
  const usesReservation = (node) =>
    Boolean(
      node &&
      !node.replay &&
      !node.quickTestBoss &&
      (!session.ai.library.campaign || session.ai.library.campaign.tutorial === 'complete'),
    );
  function renderStoryCast() {
    const node = session.journey.selectedNode;
    const { characters, party, storyParty, scripts } = session.ai.library;
    const reservation = session.ai.backgroundScriptReservation;
    const pending = reservation?.status === 'pending' && reservation.node.id === node?.id;
    const prepared = context.generation.preparedFor(node);
    if (!usesReservation(node) || !characters.length) {
      castPicker.hidden = true;
      detailsButton.textContent = '详情';
      detailsButton.removeAttribute('aria-label');
      return;
    }
    const last = scripts.findLast((entry) => entry.party?.length)?.party.map(({ id }) => id);
    const selected = (
      pending
        ? reservation.partyIds
        : prepared?.party?.map(({ id }) => id) ||
          castDraft ||
          session.ai.storyCastIds ||
          (storyParty?.length ? storyParty : null) ||
          last ||
          party
    )
      .filter((id) => characters.some((entry) => entry.id === id))
      .slice(0, 6);
    castPicker.hidden = false;
    castPicker.disabled = Boolean(pending || prepared);
    detailsButton.textContent = '详情';
    detailsButton.setAttribute('aria-label', `详情，剧情主角团 ${selected.length} 人`);
    castPicker.innerHTML =
      '<legend>' +
      (castPicker.disabled ? '剧情主角团 · 已锁定' : '剧情主角团 · 选择 1～6 人') +
      '</legend><div>' +
      characters
        .map(
          (member) =>
            '<label><input type="checkbox" data-story-cast="' +
            escapeText(member.id) +
            '"' +
            (selected.includes(member.id) ? ' checked' : '') +
            (!selected.includes(member.id) && selected.length >= 6 ? ' disabled' : '') +
            '><span>' +
            escapeText(member.setting.name) +
            '</span></label>',
        )
        .join('') +
      '</div><small>' +
      selected.length +
      '/6</small>';
  }
  events.on(castPicker, 'change', (event) => {
    if (!event.target.matches('[data-story-cast]')) return;
    castDraft = [...castPicker.querySelectorAll('[data-story-cast]:checked')]
      .map((input) => input.dataset.storyCast)
      .slice(0, 6);
    session.ai.library.storyParty = [...castDraft];
    session.ai.storyCastIds = [...castDraft];
    context.generation.save();
    const memberId = event.target.dataset.storyCast;
    renderStoryCast();
    [...castPicker.querySelectorAll('input')]
      .find((input) => input.dataset.storyCast === memberId)
      ?.focus({ preventScroll: true });
  });
  events.on(lore.querySelector('button'), 'click', () => lore.close());
  function openLore() {
    const region = regionFor(session.journey.regionMap);
    lore.querySelector('h2').textContent = region.name;
    lore.querySelector('article').textContent = region.description;
    context.audio.play('destination-paper');
    lore.showModal();
  }
  events.on(more, 'click', openLore);
  events.on(details.querySelector('[data-destination-lore]'), 'click', openLore);
  events.on(details.querySelector('header button'), 'click', () => details.close());
  events.on(detailsButton, 'click', () => {
    context.audio.play('destination-paper');
    details.showModal();
  });
  const hole = document.createElement('div');
  hole.className = 'singularity-art';
  hole.setAttribute('aria-hidden', 'true');
  hole.innerHTML =
    '<i class="singularity-stars"></i><i class="singularity-halo"></i><i class="singularity-disc"></i><i class="singularity-core"></i>';
  $('#destination-preview').append(hole);
  let expanding = null;
  let continuation = false;
  function openWorld(extension = false, prepareContinuation = false) {
    if (form.open) return;
    context.audio.play('destination-gate');
    continuation = prepareContinuation;
    const id = session.journey.regionMap;
    const region = regionFor(id);
    expanding = extension
      ? session.ai.library.worlds?.find((world) => world.id === id) || {
          id,
          map: id,
          name: region.name,
          background: region.description + '\n' + region.atmosphere,
          landmarks: [...region.sites],
          enemyIds: [...region.enemies, region.boss],
          enemyDefinitions: {},
        }
      : null;
    form.querySelector('h2').textContent = prepareContinuation
      ? '构筑继续探索'
      : extension
        ? '扩充世界观'
        : '构筑前往的世界';
    form.querySelector('#world-brief').value = extension
      ? prepareContinuation
        ? '承接前六关的故事，为接下来的旅途引入至少三个不同的新目标、新敌人和新Boss。'
        : '沿着已有故事增加新的重要地点、事件、伏笔和敌人，保留原有世界。'
      : '';
    form.querySelector('#world-status').textContent = '';
    form.showModal();
    form.querySelector('#world-brief').focus();
  }
  events.on(expand, 'click', () => openWorld(true));
  events.on(form.querySelector('[data-world-close]'), 'click', () => {
    request?.abort();
    form.close();
  });
  events.on(form, 'cancel', () => request?.abort());
  events.on(form.querySelector('[data-world-config]'), 'click', () => {
    form.close();
    dialog.close();
    void context.generation.open('', 'map');
  });
  events.on(form.querySelector('[data-world-submit]'), 'click', async () => {
    if (request) return;
    request = new AbortController();
    const original = session.ai.library;
    const button = form.querySelector('[data-world-submit]');
    const status = form.querySelector('#world-status');
    button.disabled = true;
    form.dataset.busy = 'true';
    status.textContent = '正在构筑世界…';
    try {
      const result = await context.apiClient.request(
        'generate/map',
        {
          brief: form.querySelector('#world-brief').value,
          existing: expanding,
          knownEnemies: Object.assign(
            {},
            ...(original.worlds || []).map((world) => world.enemyDefinitions),
          ),
          ...(continuation ? { continuation: continuationInput(original, expanding.id) } : {}),
        },
        { signal: request.signal },
      );
      if (session.runtime.disposed || original !== session.ai.library) return;
      const world = result.world;
      const others = (original.worlds || []).filter((entry) => entry.id !== expanding?.id);
      if (
        others.some(
          (entry) =>
            entry.id === world.id ||
            Object.keys(world.enemyDefinitions).some(
              (id) =>
                entry.enemyDefinitions[id] &&
                JSON.stringify(entry.enemyDefinitions[id]) !==
                  JSON.stringify(world.enemyDefinitions[id]),
            ),
        )
      )
        throw Error('世界或敌人ID与已有世界冲突，未覆盖资料');
      original.worlds = [...others, world];
      addWorldRoute(original.exploration, world);
      context.generation.save();
      context.audio.play('generation-ready');
      session.journey.regionMap = world.id;
      session.journey.selectedNode = structuredClone(recommended(world.id));
      form.close();
      setStage(continuation ? 'route' : 'region');
      context.shell.toast(`世界已保存 · 输入约 ${result.request?.tokens?.inputEstimate || 0} TK`);
    } catch (failure) {
      status.textContent = failure.name === 'AbortError' ? '已取消，未保存世界。' : failure.message;
      rawResponse.show(failure);
    } finally {
      request = null;
      button.disabled = false;
      form.dataset.busy = 'false';
    }
  });
  async function expandContinuationBackground(node, signal) {
    const original = session.ai.library;
    if (!needsContinuationWorld(original, node)) return false;
    const region = regionFor(node.map);
    const existing = original.worlds?.find((world) => world.id === node.map) || {
      id: node.map,
      map: node.map,
      name: region.name,
      background: region.description + '\n' + region.atmosphere,
      landmarks: [...region.sites],
      enemyIds: [...region.enemies, region.boss],
      enemyDefinitions: {},
    };
    const result = await context.apiClient.request(
      'generate/map',
      {
        brief:
          '承接前六关实际发生的故事，为后续旅途开拓至少三个可行动的新目标，并新增敌人和一位全新Boss。',
        existing,
        knownEnemies: Object.assign(
          {},
          ...(original.worlds || []).map((world) => world.enemyDefinitions),
        ),
        continuation: continuationInput(original, node.map),
      },
      { signal, background: true },
    );
    if (signal.aborted || session.runtime.disposed || original !== session.ai.library)
      throw Error('预约已取消，未应用地域结果');
    const world = result.world;
    if (world.id !== node.map) throw Error('继续探索地域标识与当前路线不一致');
    const others = (original.worlds || []).filter((entry) => entry.id !== existing.id);
    const hasConflictingEnemy = others.some(
      (entry) =>
        entry.id === world.id ||
        Object.keys(world.enemyDefinitions).some(
          (id) =>
            entry.enemyDefinitions[id] &&
            JSON.stringify(entry.enemyDefinitions[id]) !==
              JSON.stringify(world.enemyDefinitions[id]),
        ),
    );
    if (hasConflictingEnemy) throw Error('世界或敌人ID与已有世界冲突，未覆盖资料');
    const priorWorlds = original.worlds;
    const priorExploration = structuredClone(original.exploration);
    const priorNodeWorld = node.world === undefined ? undefined : structuredClone(node.world);
    original.worlds = [...others, world];
    addWorldRoute(original.exploration, world);
    node.world = structuredClone(world);
    if (!context.generation.save()) {
      original.worlds = priorWorlds;
      original.exploration = priorExploration;
      if (priorNodeWorld === undefined) delete node.world;
      else node.world = priorNodeWorld;
      throw Error('地域未能保存，请整理存档空间后重试。');
    }
    return true;
  }
  function recommended(map) {
    const nodes = nodesFor(map);
    return (
      nodes.find((node) => node.quickTestBoss) ||
      [...nodes]
        .sort(
          (a, b) =>
            Number(!!b.continuation) - Number(!!a.continuation) ||
            Number(!!a.branch) - Number(!!b.branch) ||
            (a.step ?? a.sequence ?? 0) - (b.step ?? b.sequence ?? 0),
        )
        .find((node) => node.continuation) ||
      nodes.find((node) => !node.branch) ||
      nodes[0]
    );
  }
  function animate(element, direction) {
    element.getAnimations().forEach((animation) => animation.cancel());
    if (reduced.matches) return;
    element.animate(
      [
        { opacity: 0, transform: `translateX(${direction * 14}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: 300, easing: 'cubic-bezier(.16,1,.3,1)' },
    );
  }
  function flash() {
    if (reduced.matches) return;
    const light = dialog.querySelector('.destination-transition');
    light.getAnimations().forEach((animation) => animation.cancel());
    light.animate([{ opacity: 0 }, { opacity: 0.7, offset: 0.2 }, { opacity: 0 }], {
      duration: 400,
      easing: 'ease-out',
    });
  }
  function renderWaypoints() {
    const map = session.journey.regionMap;
    const previous = document.activeElement?.dataset.waypoint;
    const saved = session.ai.library.exploration[map]?.cleared || [];
    const replayable = saved.filter((entry) => canRecall(session.ai.library, entry));
    const nodes = [...nodesFor(map), ...replayable];
    waypoints.hidden = !nodes.length;
    waypoints.innerHTML = nodes
      .map((node) => {
        const replay = replayable.includes(node);
        const selected = node.id === session.journey.selectedNode?.id;
        const spec = explorationSpec(node, node.quickTestBoss ? FINAL_ENCOUNTER : 0);
        const mapButton = [...$('#destination-map').querySelectorAll('[data-map-node]')].find(
          (button) => button.dataset.mapNode === node.id,
        );
        const name = mapButton?.querySelector('strong').textContent || spec.name;
        return html`<button data-waypoint="${escapeText(node.id)}" aria-pressed="${selected}">
          <span aria-hidden="true"
            >${escapeText(node.label || String((node.sequence || 0) + 1))}</span
          >
          <strong>${escapeText(name)}</strong>
          ${replay ? '<small>回忆</small>' : ''}
        </button>`;
      })
      .join('');
    if (previous)
      [...waypoints.querySelectorAll('button')]
        .find((button) => button.dataset.waypoint === previous)
        ?.focus({ preventScroll: true });
    waypoints.querySelector('[aria-pressed="true"]')?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  }
  function renderSite() {
    const node = session.journey.selectedNode;
    const region = regionFor(session.journey.regionMap);
    renderWaypoints();
    details.querySelector('[data-destination-lore]').hidden = !region.description;
    if (!node) {
      $('#destination-sites').innerHTML =
        '<article class="destination-site"><h3>本图已完成</h3><p>当前路线已全部通关。可以返回选择其他地图。</p></article>';
      $('#destination-start').disabled = true;
      $('#destination-start').textContent = '本图已完成';
      detailsButton.hidden = !region.description;
      detailsButton.textContent = '世界背景';
      detailsButton.removeAttribute('aria-label');
      details.querySelector('h2').textContent = region.name;
      details.querySelector('article').textContent = region.description;
      details.querySelector('[data-destination-lore]').hidden = true;
      castPicker.hidden = true;
      return;
    }
    const spec = explorationSpec(node, node.quickTestBoss ? FINAL_ENCOUNTER : 0);
    const mapKey = routeKey(node);
    const discovered = session.ai.library.atlasDiscoveries?.some(({ id }) => id === mapKey);
    const label = node.label || String((node.sequence || 0) + 1);
    const isMainline = MAINLINE_DUNGEONS.includes(node.map) && !node.world;
    const ordinalText = node.branch
      ? `支线 ${label}`
      : isMainline && !node.endless
        ? `主线第 ${label} 处`
        : `第 ${label} 处`;
    const bossId = node.boss || spec.boss;
    const bossDef = bossId ? spec.enemyDefinitions?.[bossId] || DEFINITIONS[bossId] : null;
    const siteName = discovered ? regionFor(mapKey).name : spec.name;
    const state = node.replay ? '回忆' : node.continuation ? '承接伏笔' : '可探索';
    $('#destination-sites').innerHTML = html`<article
      class="destination-site"
      data-destination="${escapeText(node.id)}"
    >
      <h3>${escapeText(siteName)}</h3>
      <p>${escapeText(ordinalText)} · Lv.${spec.level} · ${state}</p>
    </article>`;
    detailsButton.hidden = false;
    details.querySelector('h2').textContent = siteName;
    details.querySelector('article').innerHTML = html`<p>
        ${escapeText(ordinalText)} · Lv.${spec.level} · ${state} ·
        ${node.quickTestBoss ? '直接开战' : '完整五场'}
      </p>
      ${
        bossDef
          ? `<p>${bossDef.overlord || node.overlord ? '♛ 霸主' : '⚔ 首领'} · ${escapeText(bossDef.name)}</p>`
          : ''
      }
      ${node.continuation ? `<p>${escapeText(node.continuation)}</p>` : ''}
      <div class="destination-enemies" aria-label="可能遭遇">
        ${spec.enemyIds
          .slice(0, 5)
          .map(
            (id) =>
              html`<img
                src="${portraitUrl(spec.enemyDefinitions?.[id] || DEFINITIONS[id])}"
                alt="${escapeText((spec.enemyDefinitions?.[id] || DEFINITIONS[id]).name)}"
                title="${escapeText((spec.enemyDefinitions?.[id] || DEFINITIONS[id]).name)}"
              />`,
          )
          .join('')}<small>可能遭遇</small>
      </div>`;
    $('#destination-start').disabled =
      !canRecall(session.ai.library, node) && !nodesFor(mapKey).some((item) => item.id === node.id);
    $('#destination-start').textContent = node.replay
      ? '回忆 →'
      : !node.quickTestBoss &&
          generationEnabled(session.ai.generationOptions) &&
          needsContinuationWorld(session.ai.library, node)
        ? '构筑继续探索 →'
        : node.world || node.endless
          ? '继续探索 →'
          : node.branch
            ? `启程 · 支线 ${label} →`
            : `启程 · 第 ${label} 处 →`;
    renderStoryCast();
    if (!node.replay && context.generation.preparedFor(node)) {
      $('#destination-start').disabled = false;
      $('#destination-start').textContent = '进入已就绪的副本 →';
    } else if (usesReservation(node)) {
      const reservation = session.ai.backgroundScriptReservation;
      const pending = reservation?.status === 'pending' && reservation.node.id === node.id;
      $('#destination-start').textContent = pending
        ? '查看筹备进度 →'
        : node.world || node.endless
          ? '预约继续探索 →'
          : '预约这趟旅程 →';
    }
    $('#destination-map')
      .querySelectorAll('[data-map-node]')
      .forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.mapNode === node.id));
      });
    const route = session.ai.library.exploration[mapKey];
    const entries = route ? explorationPreview(route, mapKey, session.ai.generationOptions) : [];
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const ancestorIds = new Set();
    let cursor = byId.get(node.id) || node;
    while (cursor) {
      ancestorIds.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : null;
    }
    $('#destination-map')
      .querySelectorAll('[data-trail-to]')
      .forEach((path) => {
        path.classList.toggle('selected-trail', ancestorIds.has(path.dataset.trailTo));
      });
  }
  function center(origin = false, smooth = false) {
    const viewport = $('#destination-map');
    const selected =
      (!origin && viewport.querySelector('[data-map-node][aria-pressed="true"]')) ||
      viewport.querySelector('[data-map-node]');
    if (!selected) return;
    const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    let left = selected.offsetLeft - viewport.clientWidth / 2 + selected.offsetWidth / 2;
    let top = selected.offsetTop - viewport.clientHeight / 2 + selected.offsetHeight / 2;
    if (maxLeft > 0) {
      const minSlackX = Math.min(96, maxLeft * 0.35);
      const maxSlackX = Math.max(maxLeft - 96, maxLeft * 0.65);
      left = Math.max(minSlackX, Math.min(maxSlackX, left));
    } else {
      left = 0;
    }
    if (maxTop > 0) {
      const minSlackY = Math.min(56, maxTop * 0.35);
      const maxSlackY = Math.max(maxTop - 56, maxTop * 0.65);
      top = Math.max(minSlackY, Math.min(maxSlackY, top));
    } else {
      top = 0;
    }
    viewport.scrollTo({ left, top, behavior: smooth && !reduced.matches ? 'smooth' : 'instant' });
  }
  function renderMap() {
    const viewport = $('#destination-map');
    const mapId = session.journey.regionMap;
    const route = session.ai.library.exploration[mapId] || { frontier: [], cleared: [] };
    const entries = explorationPreview(route, mapId, session.ai.generationOptions);
    const available = new Set(nodesFor(mapId).map((entry) => entry.id));
    const cleared = new Set((route.cleared || []).map((entry) => entry.id));
    const { positions, width, height } = destinationMap(entries);
    const canvasWidth = Math.max(width, (viewport.clientWidth || 0) + 360);
    const canvasHeight = Math.max(height, (viewport.clientHeight || 0) + 180);
    const terrain = destinationRegionTerrain(mapId, canvasWidth, canvasHeight, positions);
    const backdropPaper = buildOverlandPaperSvg({
      prefix: 'dest-bg',
      id: mapId,
      width: '100%',
      height: '100%',
    });
    const paths = entries
      .filter((entry) => positions.has(entry.parentId))
      .map((entry) => {
        const a = positions.get(entry.parentId);
        const b = positions.get(entry.id);
        const stateClass = cleared.has(entry.id)
          ? 'charted'
          : available.has(entry.id)
            ? 'discovered'
            : 'locked-trail';
        return `<path class="destination-trail ${stateClass}${entry.branch ? ' branch-trail' : ''}" data-trail-to="${escapeText(entry.id)}" d="${destinationTrail(a, b, entry.seed, { branch: entry.branch })}"/>`;
      })
      .join('');
    viewport.innerHTML = html`<div
      class="destination-map-canvas"
      style="width:${canvasWidth}px;height:${canvasHeight}px"
    >
      <svg class="destination-paper-backdrop" width="100%" height="100%" aria-hidden="true">
        ${backdropPaper.defs}${backdropPaper.layers}
      </svg>
      <svg width="${canvasWidth}" height="${canvasHeight}" aria-hidden="true">
        ${terrain}${paths}
      </svg>
      ${entries
        .map((entry) => {
          const point = positions.get(entry.id);
          const done = cleared.has(entry.id);
          const unlocked = done || available.has(entry.id);
          const spec = explorationSpec(entry);
          const label = entry.label || String((entry.sequence || 0) + 1);
          const bossId = entry.boss || spec.boss;
          const bossDef = bossId ? spec.enemyDefinitions?.[bossId] || DEFINITIONS[bossId] : null;
          const isOverlord = Boolean(entry.overlord || bossDef?.overlord);
          const isBoss = Boolean(bossDef);
          const authoredName = entry.quickTestBoss
            ? REGIONS[entry.map]?.nodes?.find((node) => node.id === entry.nodeId)?.name
            : null;
          const siteTitle =
            authoredName || (!entry.world && REGIONS[entry.map]?.sites?.[entry.site]) || spec.name;
          const displayTitle = unlocked ? siteTitle : '？？？';
          const displayMeta = unlocked
            ? `Lv.${spec.level}${isOverlord ? ' · ♛ 霸主' : isBoss ? ' · ⚔ 首领' : ''}`
            : 'Lv.??';
          return html`<button
            class="destination-node ${done ? 'cleared' : !available.has(entry.id) ? 'locked' : ''} ${entry.branch ? 'is-branch' : ''} ${isOverlord ? 'is-overlord' : isBoss ? 'is-boss' : ''}"
            data-map-node="${entry.id}"
            style="left:${point.x - 70}px;top:${point.y - 24}px"
            aria-pressed="${entry.id === session.journey.selectedNode?.id}"
            aria-label="${escapeText(displayTitle)} · ${unlocked ? `Lv.${spec.level}` : 'Lv.??'} · ${done ? '已通关' : unlocked ? '可探索' : '未解锁'}"
            title="${done && canRecall(session.ai.library, entry) ? '回忆：重玩此关，不请求API' : done ? '已通关' : available.has(entry.id) ? '点击选择此副本，再点击启程' : '按前置路线通关后解锁'}"
            ${!canRecall(session.ai.library, entry) && (done || !available.has(entry.id)) ? 'disabled' : ''}
          >
            <span class="destination-selection-label" aria-hidden="true"
              >${entry.branch ? '当前支线' : '当前选择'}</span
            >
            <span class="destination-node-mark"
              >${destinationMark(entry.seed, done, {
                overlord: isOverlord,
                boss: isBoss,
                branch: entry.branch,
                current: available.has(entry.id),
              })}<em>${escapeText(label)}</em></span
            ><strong>${escapeText(displayTitle)}</strong>
            <small class="destination-node-meta">${displayMeta}</small>
          </button>`;
        })
        .join('')}
    </div>`;
    center();
  }
  function render(direction = 0) {
    const map = session.journey.regionMap;
    const region = regionFor(map);
    const availableMaps = maps();
    const index = availableMaps.indexOf(map);
    const route = session.ai.library.exploration[map] || {
      completed: 0,
      frontier: [],
      cleared: [],
    };
    const isMainlineMap = MAINLINE_DUNGEONS.includes(map) && !region.id;
    const endlessReady = isMainlineMap
      ? (route?.cleared || []).some((entry) => entry.authored && entry.step >= 3 && !entry.branch)
      : Boolean(route?.completed >= 6 || region.id);
    dialog.dataset.region = map;
    $('#destination-region-name').textContent = region.name;
    const singularity = map === 'singularity';
    $('#destination-region-confirm').textContent = singularity ? '构筑世界 →' : '查看路线 →';
    $('#destination-region-confirm').setAttribute(
      'aria-label',
      singularity ? '构筑世界' : `查看${region.name}的路线`,
    );
    $('#destination-region-confirm').dataset.requiresAi = String(singularity);
    expand.dataset.requiresAi = 'true';
    $('#destination-region-count').textContent =
      `${String(index + 1).padStart(2, '0')} / ${String(availableMaps.length).padStart(2, '0')}`;
    for (const id of ['destination-region-prev', 'destination-region-next'])
      $('#' + id).disabled = availableMaps.length === 1;
    const description = region.description;
    $('#destination-summary').textContent =
      description.length > SUMMARY_LIMIT ? description.slice(0, SUMMARY_LIMIT) + '…' : description;
    more.hidden = description.length <= SUMMARY_LIMIT;
    $('#destination-status').textContent = singularity
      ? ''
      : isMainlineMap
        ? `已探索 ${route.completed} 处${endlessReady ? ' · 主线贯通 / 无限延伸' : ' · 主线4关含支线'}`
        : `已探索 ${route.completed} 处${route.completed >= 1 ? ' · 深入延伸' : ''}`;
    expand.hidden = singularity || !(endlessReady || (route?.completed >= 1 && region.id));
    const catalogue = $('#destination-regions');
    const activeRegion = document.activeElement?.dataset.region;
    const entries = availableMaps.map((id) => ({ id, name: regionFor(id).name }));
    if (
      catalogue.children.length !== entries.length ||
      entries.some(
        ({ id, name }, index) =>
          catalogue.children[index].dataset.region !== id ||
          catalogue.children[index].lastElementChild.textContent !== name,
      )
    ) {
      catalogue.innerHTML = entries
        .map(
          ({ id, name }) =>
            html`<button data-region="${escapeText(id)}">
              <i aria-hidden="true">${id === 'singularity' ? '✦' : '◇'}</i>
              <span>${escapeText(name)}</span>
            </button>`,
        )
        .join('');
    }
    for (const button of catalogue.children) {
      button.setAttribute('aria-pressed', String(button.dataset.region === map));
    }
    const selected = catalogue.querySelector('[aria-pressed="true"]');
    if (activeRegion) selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (direction) animate($('#destination-region-copy'), direction);
    try {
      preview ||= createDestinationPreview($('#destination-preview'));
      $('#destination-preview').classList.toggle('singularity', singularity);
      $('#destination-preview').tabIndex = singularity ? 0 : -1;
      $('#destination-preview').setAttribute('role', singularity ? 'button' : 'group');
      $('#destination-preview').setAttribute(
        'aria-label',
        singularity ? '多元奇点，点击构筑新世界' : '场景预览',
      );
      if (singularity) preview.pause();
      else void preview.show(region.biome || region.map || map, direction);
    } catch {
      $('#destination-preview').dataset.error = 'true';
    }
  }
  function setStage(next, { animateStage = true } = {}) {
    stage = next;
    dialog.dataset.stage = next;
    const route = next === 'route';
    const region = regionFor(session.journey.regionMap);
    const discovery = dialog.dataset.discovery === 'true';
    $('#destination-origin').hidden = discovery;
    $('#destination-world-screen').hidden = route;
    $('#destination-route-screen').hidden = !route;
    $('#destination-back').hidden =
      !route || discovery || !maps().includes(session.journey.regionMap);
    $('#destination-title').textContent = route ? region.name : '副本之门';
    dialog.dataset.region = session.journey.regionMap;
    if (animateStage) {
      flash();
      animate(
        dialog.querySelector(route ? '.destination-route-panel' : '.destination-showcase'),
        route ? 1 : -1,
      );
    }
    if (route) {
      preview?.pause();
      renderMap();
      renderSite();
      $('#destination-map').focus({ preventScroll: true });
    } else {
      render();
      $('#destination-region-confirm').focus({ preventScroll: true });
    }
  }
  function changeRegion(map, direction) {
    if (stage !== 'region') return;
    const availableMaps = maps();
    const index = availableMaps.indexOf(map);
    if (index < 0) return;
    if (map === session.journey.regionMap) return;
    context.audio.play('destination-index');
    session.journey.regionMap = map;
    session.journey.selectedNode = structuredClone(recommended(map) || null);
    render(direction);
  }
  function pageRegion(direction) {
    const availableMaps = maps();
    const index = availableMaps.indexOf(session.journey.regionMap);
    changeRegion(
      availableMaps[(index + direction + availableMaps.length) % availableMaps.length],
      direction,
    );
  }
  function open({ retry } = {}) {
    if (session.runtime.mode !== 'inn' || dialog.open) return;
    if (session.runtime.needsStart) return context.onboarding.open();
    if (context.daily && !context.daily.allowDungeon()) return;
    if (context.onboarding && !context.onboarding.allowPortal('script')) return;
    const retryMap = retry ? routeKey(retry.node) : null;
    if (MAP_API_ONLY_DUNGEONS.includes(retryMap)) retry = null;
    const availableMaps = maps();
    const tutorialMap = availableMaps.includes('mill') ? 'mill' : availableMaps[0];
    if (
      (learning(session.ai.library) && availableMaps.includes(tutorialMap)) ||
      !availableMaps.includes(session.journey.regionMap)
    ) {
      session.journey.regionMap = tutorialMap;
    }
    session.journey.selectedNode =
      session.journey.regionMap === 'singularity'
        ? null
        : structuredClone(recommended(session.journey.regionMap) || null);
    if (
      learning(session.ai.library) &&
      isStarterTutorialMap(session.journey.regionMap) &&
      session.journey.selectedNode &&
      !session.journey.selectedNode.quickTestBoss
    )
      session.journey.selectedNode.tutorial = true;
    castDraft = retry ? [...retry.partyIds] : null;
    if (retry) {
      session.journey.regionMap = retryMap;
      session.journey.selectedNode = structuredClone(retry.node);
    }
    dialog.showModal();
    context.audio.play('destination-gate');
    setStage(retry ? 'route' : 'region');
  }
  function openDiscovery(id) {
    if (MAP_API_ONLY_DUNGEONS.includes(id)) return;
    const library = session.ai.library;
    if (!canAccessOverlandDestination(library, id, { quickTest: isAnyQuickTest() })) return;
    const canOpen =
      library.atlasDiscoveries.some((entry) => entry.id === id) ||
      library.unlockedDungeons?.includes(id) ||
      (isAnyQuickTest() &&
        (UNLOCKABLE_DUNGEONS.includes(id) || quickTestOverlordMaps().includes(id)));
    if (dialog.open || session.runtime.mode !== 'inn' || !canOpen) return;
    castDraft = null;
    session.journey.regionMap = id;
    session.journey.selectedNode = structuredClone(recommended(id) || null);
    if (
      learning(library) &&
      isStarterTutorialMap(id) &&
      session.journey.selectedNode &&
      !session.journey.selectedNode.quickTestBoss
    )
      session.journey.selectedNode.tutorial = true;
    dialog.dataset.discovery = 'true';
    dialog.showModal();
    setStage('route', { animateStage: false });
    context.audio.play('destination-paper');
  }
  const catalogue = $('#destination-regions');
  function chooseRegion(map) {
    changeRegion(map, maps().indexOf(map) > maps().indexOf(session.journey.regionMap) ? 1 : -1);
  }
  events.on(catalogue, 'click', (event) => {
    const button = event.target.closest('button[data-region]');
    if (button) chooseRegion(button.dataset.region);
  });
  events.on(catalogue, 'pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const button = event.target.closest('button[data-region]');
    catalogueTap = button && {
      id: event.pointerId,
      button,
      x: event.clientX,
      y: event.clientY,
    };
  });
  events.on(catalogue, 'pointerup', (event) => {
    if (event.pointerId !== catalogueTap?.id) return;
    const { button, x, y } = catalogueTap;
    catalogueTap = null;
    // Chromium can suppress a compatibility click after scrolling a touch catalogue.
    if (Math.hypot(event.clientX - x, event.clientY - y) <= 8) chooseRegion(button.dataset.region);
  });
  events.on(catalogue, 'pointercancel', (event) => {
    if (event.pointerId === catalogueTap?.id) catalogueTap = null;
  });
  events.on($('#destination-region-prev'), 'click', () => pageRegion(-1));
  events.on($('#destination-region-next'), 'click', () => pageRegion(1));
  events.on($('#destination-region-confirm'), 'click', () => {
    if (session.journey.regionMap === 'singularity') return openWorld();
    context.audio.play('destination-paper');
    setStage('route');
  });
  function backToCatalogue() {
    context.audio.play('destination-return');
    setStage('region');
  }
  events.on($('#destination-back'), 'click', backToCatalogue);
  events.on($('#destination-origin'), 'click', () => {
    context.audio.play('destination-pin');
    center(true, true);
  });
  events.on($('#destination-center'), 'click', () => {
    context.audio.play('destination-pin');
    center(false, true);
  });
  events.on(window, 'resize', () => {
    if (dialog.open && stage === 'route') center();
  });
  events.on($('#destination-map'), 'keydown', () => {
    suppressClick = false;
  });
  function chooseSite(id, navigate = false) {
    const map = session.journey.regionMap;
    const route = session.ai.library.exploration[map];
    const recalled = (route?.cleared || []).filter((entry) => canRecall(session.ai.library, entry));
    const node = [...nodesFor(map), ...recalled].find((entry) => entry.id === id);
    if (!node) return;
    if (node.id === session.journey.selectedNode?.id) {
      if (navigate) {
        context.audio.play('destination-pin');
        center(false, true);
      }
      return;
    }
    session.journey.selectedNode = structuredClone(node);
    if (!node.quickTestBoss && canRecall(session.ai.library, node))
      session.journey.selectedNode.replay = true;
    if (
      learning(session.ai.library) &&
      isStarterTutorialMap(session.journey.regionMap) &&
      !node.quickTestBoss
    )
      session.journey.selectedNode.tutorial = true;
    context.audio.play(
      node.replay || recalled.includes(node) ? 'destination-return' : 'destination-pin',
    );
    renderSite();
    animate($('#destination-sites'), 1);
    if (navigate) center(false, true);
  }
  events.on($('#destination-map'), 'click', (event) => {
    if (!suppressClick) chooseSite(event.target.closest('[data-map-node]')?.dataset.mapNode);
  });
  events.on(waypoints, 'click', (event) => {
    const button = event.target.closest('[data-waypoint]');
    if (button) chooseSite(button.dataset.waypoint, true);
  });
  events.on($('#destination-map'), 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: event.currentTarget.scrollLeft,
      top: event.currentTarget.scrollTop,
    };
  });
  events.on($('#destination-map'), 'pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!suppressClick) {
      if (Math.hypot(dx, dy) <= 6) return;
      suppressClick = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.classList.add('dragging');
    }
    event.currentTarget.scrollTo({ left: drag.left - dx, top: drag.top - dy, behavior: 'instant' });
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    events.on($('#destination-map'), name, (event) => {
      if (event.pointerId !== drag?.id) return;
      // A touch starts on a child of the map. Ignore its capture release when the map takes over.
      if (name === 'lostpointercapture' && event.target !== event.currentTarget) return;
      drag = null;
      event.currentTarget.classList.remove('dragging');
    });
  }
  events.on(dialog, 'keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    if (stage === 'route') {
      const viewport = $('#destination-map');
      if (!viewport.contains(event.target)) return;
      const deltaX = event.key === 'ArrowLeft' ? -120 : event.key === 'ArrowRight' ? 120 : 0;
      const deltaY = event.key === 'ArrowUp' ? -120 : event.key === 'ArrowDown' ? 120 : 0;
      if (deltaX || deltaY) {
        event.preventDefault();
        viewport.scrollBy({ left: deltaX, top: deltaY });
      }
      return;
    }
    if (stage !== 'region' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    pageRegion(step);
  });
  events.on($('#destination-preview'), 'click', () => {
    if (!suppressPreviewClick && session.journey.regionMap === 'singularity') openWorld();
  });
  events.on($('#destination-preview'), 'keydown', (event) => {
    if (session.journey.regionMap === 'singularity' && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      openWorld();
    }
  });
  events.on($('#destination-preview'), 'pointerdown', (event) => {
    suppressPreviewClick = false;
    if (!event.isPrimary || event.pointerType === 'mouse') return;
    touch = { x: event.clientX, y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  });
  events.on($('#destination-preview'), 'pointerup', (event) => {
    if (!touch || touch.id !== event.pointerId) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressPreviewClick = true;
      pageRegion(dx < 0 ? 1 : -1);
    }
  });
  events.on($('#destination-preview'), 'pointercancel', () => {
    touch = null;
  });
  function requestClose() {
    if (!dialog.open || closingDiscovery) return;
    context.audio.play('destination-return');
    if (dialog.dataset.discovery === 'true' && context.daily?.closeDiscoveryWithTransition) {
      closingDiscovery = true;
      void context.daily
        .closeDiscoveryWithTransition(() => {
          if (dialog.open) dialog.close();
        })
        .finally(() => {
          closingDiscovery = false;
        });
      return;
    }
    dialog.close();
  }
  events.on(dialog, 'cancel', (event) => {
    event.preventDefault();
    if (stage === 'route' && !$('#destination-back').hidden) backToCatalogue();
    else requestClose();
  });
  events.on(dialog, 'close', () => {
    closingDiscovery = false;
    if (dialog.dataset.discovery) context.daily?.leaveDiscovery();
    delete dialog.dataset.discovery;
    touch = null;
    catalogueTap = null;
    drag = null;
    suppressClick = false;
    suppressPreviewClick = false;
    preview?.pause();
    $('#destination-map').classList.remove('dragging');
    if (details.open) details.close();
    if (lore.open) lore.close();
  });
  events.on($('#destination-close'), 'click', requestClose);
  events.on($('#destination-start'), 'click', async () => {
    if (stage !== 'route' || !session.journey.selectedNode) return;
    if (session.journey.selectedNode.replay) {
      context.audio.play('destination-depart');
      void context.journey.startBattle();
      return;
    }
    if (
      castPicker.hidden &&
      !session.journey.selectedNode.quickTestBoss &&
      generationEnabled(session.ai.generationOptions) &&
      needsContinuationWorld(session.ai.library, session.journey.selectedNode)
    ) {
      if (context.onboarding && !context.onboarding.allowPortal('script', { entering: true }))
        return;
      openWorld(true, true);
      return;
    }
    const node = session.journey.selectedNode;
    if (context.generation.preparedFor(node)) {
      context.audio.play('destination-depart');
      context.generation.departPrepared();
      return;
    }
    if (context.generation.noticePendingReservation(node)) {
      context.audio.play('destination-paper');
      dialog.close();
      return;
    }
    if (!castPicker.hidden) {
      if (context.onboarding?.recruitPreparationPending?.()) {
        const priorCast = session.ai.library.storyParty;
        if (!(await context.departure.choose())) return;
        if (session.ai.library.storyParty !== priorCast) castDraft = null;
        renderStoryCast();
      }
      const chosen = [...castPicker.querySelectorAll('[data-story-cast]:checked')].map(
        (input) => input.dataset.storyCast,
      );
      if (!chosen.length || chosen.length > 6) {
        context.audio.play('error');
        details.showModal();
        context.shell.toast('剧情主角团需要选择 1～6 位角色。');
        return;
      }
      const { backgroundScriptReservation, library } = session.ai;
      const otherInvitation = context.daily?.invitationReservation?.();
      const replacing =
        library.prepared ||
        (backgroundScriptReservation &&
          (backgroundScriptReservation.status !== 'failed' ||
            backgroundScriptReservation.node.id !== node.id));
      if (
        (replacing || otherInvitation) &&
        !globalThis.confirm('已有副本或约见预约。确定取消并改为这次副本吗？')
      )
        return;
      if (otherInvitation && !context.daily.cancelInvitationReservation()) return;
      if (
        (library.prepared || backgroundScriptReservation) &&
        !context.generation.cancelReservation({ clearPrepared: true })
      )
        return;
      context.audio.play('destination-depart');
      dialog.close();
      void context.generation.reserveScript(node, chosen);
      return;
    }
    context.audio.play('destination-depart');
    void context.generation.portal('script');
  });
  return {
    open,
    openDiscovery,
    refreshQuickTest() {
      const quickMaps = [...new Set([...UNLOCKABLE_DUNGEONS, ...quickTestOverlordMaps()])];
      if (
        quickMaps.includes(session.journey.regionMap) &&
        (dialog.open || quickMaps.includes(session.journey.selectedNode?.map))
      ) {
        session.journey.selectedNode = structuredClone(
          recommended(session.journey.regionMap) || null,
        );
      }
      if (!dialog.open) return;
      if (stage === 'route') {
        renderMap();
        renderSite();
      } else {
        render();
      }
    },
    render: () => {
      if (!dialog.open) return;
      if (stage === 'route') renderSite();
      else render();
    },
    expandContinuationBackground,
    refreshReservation() {
      if (dialog.open && stage === 'route') renderSite();
    },
    prepareContinuation() {
      if (!dialog.open) dialog.showModal();
      setStage('route');
      openWorld(true, true);
    },
    dispose() {
      request?.abort();
      form.remove();
      lore.remove();
      details.remove();
      rawResponse.dispose();
      preview?.dispose();
    },
  };
}
