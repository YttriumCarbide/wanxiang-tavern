import { createBattleIntentLayer } from './battle-intent-layer.js';
import { createEmblemAura } from './emblem-aura.js';
import { emblemRing, emblemVisualFor } from './emblems.js';
import { BIOMES } from './content/biomes.js';
import { REGIONS } from './content/regions.js';
import { createSceneAmbience } from './scene-ambience.js';
import { createWeatherSystem } from './scene-weather.js';
import { createWeatherSurfaces } from './weather-surfaces.js';
import { createScenePeriphery } from './scene-periphery.js';
import { html } from './shared/html.js';
import { createEventScope } from './shared/events.js';
import { createResourceScope } from './shared/resources.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HEROES, DEFINITIONS, encounterSpec, enemySlots } from './data.js';
import { createEffects } from './effects.js';
import { enemyBreakBar, resourceBars, statusIcons, alchemicalBombBadge } from './ui.js';
import { portraitFrame } from './portrait-frame.js';
import { portraitUrl } from './catalog.js';
import { createCardDeaths } from './card-death.js';
import { stabilizeFloorGeometry } from './floor-geometry.js';

import { combatRank } from './combat-scale.js';
import { cardModelScale, createOverlordModels, overlordAssetUrls } from './overlord-models.js';
import { deviceRenderQuality, createFrameBudget } from './shared/render-budget.js';
import { APEP_ID, APEP_RELEASE, apepAttack, apepPlague } from './apep-presentation.js';
import { isPlagueSealed } from './overlord-mechanics.js';
import { createApepPlagueFloor } from './apep-plague-floor.js';
import { overlordMechanicBadges } from './battle-overlord-badges.js';

function enemyTierBadge(definition) {
  if (definition.overlord) {
    return html`<span class="enemy-tier-badge is-overlord" title="霸主敌人" aria-label="霸主"
      ><svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 18h20v2.4H2V18zm1.2-1.8L2 6.8l5.5 4.2L12 3.2l4.5 7.8L22 6.8l-1.2 9.4H3.2zM12 10.2l-1.35 2.3L12 14.8l1.35-2.3L12 10.2z"
        /></svg
    ></span>`;
  }
  if (!definition.boss && !definition.elite) return '';
  return html`<span
    class="enemy-tier-badge ${definition.boss ? 'is-boss' : 'is-elite'}"
    title="${definition.boss ? '首领敌人' : '精英敌人'}"
    aria-label="${definition.boss ? '首领' : '精英'}"
    >${
      definition.boss
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2.5 4.2C3.9 7 5.7 8.5 7.8 9 9 8.3 10.4 7.9 12 7.9s3 .4 4.2 1.1c2.1-.5 3.9-2 5.3-4.8-.2 3.2-1 5.6-2.3 7 .25.7.4 1.4.4 2.2 0 2.2-1.1 4.1-2.8 5.3V21c0 .9-.75 1.6-1.7 1.6H8.9c-.95 0-1.7-.7-1.7-1.6v-2.3c-1.7-1.2-2.8-3.1-2.8-5.3 0-.8.15-1.5.4-2.2-1.3-1.4-2.1-3.8-2.3-7zm6.7 9.9a1.65 1.65 0 1 0 0-3.3 1.65 1.65 0 0 0 0 3.3zm5.6 0a1.65 1.65 0 1 0 0-3.3 1.65 1.65 0 0 0 0 3.3zM12 15.4l-1.2 2h2.4l-1.2-2zm-2 4.3v-1.8h1.3v1.8H10zm2.7 0v-1.8H14v1.8h-1.3z"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5C7.6 2.5 4 5.8 4 9.9c0 2.35 1.15 4.45 3 5.8V19c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2v-3.3c1.85-1.35 3-3.45 3-5.8 0-4.1-3.6-7.4-8-7.4zm-3 9.4a1.65 1.65 0 1 1 0-3.3 1.65 1.65 0 0 1 0 3.3zm6 0a1.65 1.65 0 1 1 0-3.3 1.65 1.65 0 0 1 0 3.3zM10 18.2v-2h1.3v2H10zm2.7 0v-2H14v2h-1.3z"/></svg>'
    }</span
  >`;
}

export async function createBattleView(stage, onUnitClick, options = {}) {
  let activeBiomeKey = BIOMES[options.map] ? options.map : REGIONS[options.map]?.biome || 'ruins';
  let activeTheme = BIOMES[activeBiomeKey] || BIOMES.ruins;
  const biomeKey = activeBiomeKey;
  const theme = activeTheme;
  stage.dataset.biome = biomeKey;
  stage.style.setProperty('--scene-accent', theme.accent);
  const definitions = { ...DEFINITIONS, ...options.enemyDefinitions, ...options.heroDefinitions };
  const activeIds = new Set([
    ...HEROES.map((hero) => hero.id),
    ...(options.enemyIds || encounterSpec(0).enemyIds),
  ]);
  for (const id of activeIds) {
    const summonId = definitions[id]?.warlordCommand?.summonId;
    if (summonId && definitions[summonId]) activeIds.add(summonId);
  }
  const visibleDefinitions = Object.values(definitions).filter((definition) =>
    activeIds.has(definition.id),
  );
  const hasApep = activeIds.has(APEP_ID);
  const canvas = stage.querySelector('canvas'),
    layer = stage.querySelector('.unit-layer'),
    effects = stage.querySelector('.battle-effects');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: deviceRenderQuality().antialias,
    preserveDrawingBuffer: !deviceRenderQuality().mobile,
  });
  const quality = deviceRenderQuality();
  const frameBudget = createFrameBudget(quality.fps);
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const resources = createResourceScope(),
    events = createEventScope();
  const fail = (error) => {
    events.dispose();
    resources.object(scene);
    resources.dispose();
    renderer.dispose();
    throw error;
  };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(hasApep ? '#271b24' : theme.sky);
  const lighting = hasApep ? null : theme.battleLighting;
  const hemiLight = new THREE.HemisphereLight(
    lighting?.hemiSky || '#c3d8de',
    lighting?.hemiGround || '#364653',
    lighting?.hemisphere ?? 1.25,
  );
  const ambientLight = new THREE.AmbientLight(
    lighting?.ambientColor || '#aab9c9',
    lighting?.ambientStrength ?? 0.2,
  );
  scene.add(hemiLight, ambientLight);
  const sun = new THREE.DirectionalLight(
    lighting?.keyColor || theme.light,
    lighting?.keyStrength ?? 1.7,
  );
  sun.position.set(-5, 12, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    top: 11,
    bottom: -11,
    near: 0.1,
    far: 32,
  });
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(
    hasApep ? '#d59196' : lighting?.rimColor || theme.fill,
    0.7,
  );
  rim.position.set(3, 6, -7);
  scene.add(rim);
  const lampLights = [];
  function syncLamps(nextLighting) {
    while (lampLights.length) scene.remove(lampLights.pop());
    for (const position of nextLighting?.lamps || []) {
      const lamp = new THREE.PointLight(
        nextLighting?.lampColor || '#ffb861',
        nextLighting?.lampIntensity ?? 7.4,
        nextLighting?.lampDistance ?? 4.5,
      );
      lamp.position.set(...position);
      scene.add(lamp);
      lampLights.push(lamp);
    }
  }
  syncLamps(lighting);
  const hasOverlord = visibleDefinitions.some((def) => def.overlord);
  const minOrthoHeight = hasOverlord ? 6.25 : 5.85;
  const camera = new THREE.OrthographicCamera(-8.5, 8.5, minOrthoHeight, -minOrthoHeight, 0.1, 60);
  camera.position.set(0, 18, 10);
  camera.lookAt(0, 0, 0);
  const asset = `./assets/${theme.asset}.glb`;
  const sanctumTargetBiome =
    activeIds.has('reliclightClock') && biomeKey !== 'clocktower-radiant'
      ? 'clocktower-radiant'
      : null;
  const sanctumAsset = sanctumTargetBiome
    ? `./assets/${BIOMES[sanctumTargetBiome].asset}.glb`
    : null;
  if (options.loading)
    await options.loading
      .prepare([
        asset,
        ...(sanctumAsset ? [sanctumAsset] : []),
        ...visibleDefinitions.map(portraitUrl),
        ...overlordAssetUrls(visibleDefinitions),
      ])
      .catch(fail);
  function prepareEnvironmentModel(targetModel, collectRoots = null) {
    const stripPlaceholders = [];
    targetModel.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const own = (m) => {
          const artwork = o.name.endsWith('_Artwork');
          const c = artwork
            ? new THREE.MeshBasicMaterial({ color: '#ffffff', side: m.side, toneMapped: false })
            : m.clone();
          if (artwork) o.receiveShadow = false;
          c.userData.baseColor = c.color.clone();
          c.userData.baseEmission = c.emissive?.clone() || new THREE.Color(0);
          resources.material(c);
          return c;
        };
        o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
      }
      if (/^Placeholder_(Friendly|Enemy)_\d+$/.test(o.name)) {
        if (collectRoots) collectRoots[o.name] = o;
        else stripPlaceholders.push(o);
      }
      if (o.isLight) o.intensity *= 0.75;
    });
    for (const node of stripPlaceholders) node.removeFromParent();
  }
  const loadGltfAsset = (url) =>
    (options.loading ? options.loading.gltf(url) : new GLTFLoader().loadAsync(url)).catch(fail);
  const [gltf, sanctumGltf] = await Promise.all([
    loadGltfAsset(asset),
    sanctumAsset ? loadGltfAsset(sanctumAsset) : Promise.resolve(null),
  ]);
  const model = resources.object(gltf.scene);
  const roots = {};
  prepareEnvironmentModel(model, roots);
  const originalEnvNodes = model.children.filter(
    (child) => !/^Placeholder_(Friendly|Enemy)_\d+$/.test(child.name),
  );
  scene.add(model);
  const floorStatus = stabilizeFloorGeometry(model, resources);
  const weatherSurfaces = createWeatherSurfaces(model);
  const altEnvironments = new Map();
  if (sanctumTargetBiome && sanctumGltf) {
    const altModel = resources.object(sanctumGltf.scene);
    prepareEnvironmentModel(altModel, null);
    stabilizeFloorGeometry(altModel, resources);
    const altSurfaces = createWeatherSurfaces(altModel);
    const altPeriphery = createScenePeriphery(
      altModel,
      sanctumTargetBiome,
      resources,
      altSurfaces,
      sanctumGltf.userData?.peripheryLayout,
    );
    altModel.visible = false;
    scene.add(altModel);
    altEnvironments.set(sanctumTargetBiome, {
      model: altModel,
      outerEnvironment: altPeriphery,
    });
  }
  const projectiles = [];
  const bombOrbGeo = resources.track(new THREE.SphereGeometry(0.22, 14, 14));
  const bombHaloGeo = resources.track(new THREE.RingGeometry(0.26, 0.34, 24));
  const bombOrbMat = resources.material(
    new THREE.MeshBasicMaterial({ color: '#68f5aa', toneMapped: false }),
  );
  const bombHaloMat = resources.material(
    new THREE.MeshBasicMaterial({
      color: '#d99cff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    }),
  );
  let outerEnvironment = createScenePeriphery(
    model,
    options.map || 'ruins',
    resources,
    weatherSurfaces,
    gltf.userData?.peripheryLayout,
  );
  const loadPortraitTexture = (file) =>
    options.loading ? options.loading.texture(file) : new THREE.TextureLoader().loadAsync(file);
  const textures = Object.fromEntries(
    await Promise.all(
      visibleDefinitions.map(async (definition) => {
        let texture;
        try {
          texture = await loadPortraitTexture(portraitUrl(definition));
        } catch (error) {
          if (!definition.customPortrait) throw error;
          texture = await loadPortraitTexture(portraitUrl({ ...definition, customPortrait: null }));
        }
        resources.track(texture);
        const framed = resources.track(
          new THREE.CanvasTexture(portraitFrame(texture.image, definition.color)),
        );
        framed.colorSpace = THREE.SRGBColorSpace;
        framed.flipY = false;
        framed.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return [definition.id, framed];
      }),
    ).catch(fail),
  );
  const records = [],
    friendRecords = [],
    enemyRecords = [],
    enemies = enemySlots(options.enemyIds || encounterSpec(0).enemyIds, definitions);
  const emptySlots = Array.from({ length: 3 }, (_, slot) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'empty-slot';
    el.dataset.emptySlot = slot;
    el.setAttribute('aria-label', `前场${slot + 1}空基座，拖入角色换位`);
    el.hidden = true;
    layer.append(el);
    return el;
  });
  for (const side of ['Friendly', 'Enemy'])
    for (let i = 0; i < 3; i++) {
      const root = roots[`Placeholder_${side}_${String(i + 1).padStart(2, '0')}`],
        x = [-2.56, 0, 2.56][i] * 1.3,
        z = (side === 'Friendly' ? 1.96 : -1.96) * 1.5;
      root.traverse((o) => {
        if (o.isMesh) o.geometry.translate(-x, 0, -z);
      });
      const home = new THREE.Vector3(
        [-3.014, 0, 3.014][i],
        0.12,
        side === 'Friendly' ? 2.345 : -2.345,
      );
      root.position.copy(home);
      if (side === 'Enemy' && !enemies[i]) root.visible = false;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'unit-hit';
      el.hidden = true;
      layer.append(el);
      const r = {
        root,
        el,
        side,
        slot: i,
        id: side === 'Friendly' ? (options.formation || HEROES.map((h) => h.id))[i] : enemies[i],
        goal: home.clone(),
        motion: null,
        attack: null,
      };
      records.push(r);
      (side === 'Friendly' ? friendRecords : enemyRecords).push(r);
    }
  const floorSlots = hasApep ? friendRecords.map(({ goal }) => goal.clone()) : [];
  let assignments = new Map(friendRecords.map((r) => [r.id, r])),
    width = 0,
    height = 0,
    disposed = false,
    raf = 0,
    animationSpeed = 1,
    first = true;
  let instantNextDraw = false;
  let currentState = null;
  let hitStopUntil = 0;
  let shakeTimer = 0;
  const intentLayer = stage.querySelector('#intent-layer');
  let activeDrag = null;
  let lastDragRelease = null;
  const releasedPositions = new Map(),
    dragMaterials = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const plagueFloor = hasApep ? createApepPlagueFloor(scene, resources, floorSlots, reduced) : null;
  const emblemAura = createEmblemAura(scene, resources, reduced);
  const deaths = createCardDeaths({
    scene,
    camera,
    stage,
    getSpeed: () => animationSpeed,
    reduced,
  });
  const overlords = await createOverlordModels({
    definitions,
    activeDefinitions: visibleDefinitions,
    loading: options.loading,
    resources,
    reduced,
  });
  const ambience = createSceneAmbience(scene, model, options.map || 'ruins', resources, reduced);
  const weather = createWeatherSystem(scene, model, resources, reduced, {
    type: options.weather,
    surfaces: weatherSurfaces,
  });
  stage.dataset.weather = weather.type;
  let sanctumSwapTimer = 0;
  function switchBattleBiome(nextBiomeKey) {
    if (disposed || !nextBiomeKey || activeBiomeKey === nextBiomeKey) return false;
    const alt = altEnvironments.get(nextBiomeKey);
    const nextTheme = BIOMES[nextBiomeKey];
    if (!alt || !nextTheme) return false;
    for (const node of originalEnvNodes) node.visible = false;
    const oldOuter = model.getObjectByName('Tiled_Outer_Environment');
    if (oldOuter) oldOuter.visible = false;
    for (const [key, entry] of altEnvironments) entry.model.visible = key === nextBiomeKey;
    activeBiomeKey = nextBiomeKey;
    activeTheme = nextTheme;
    outerEnvironment = alt.outerEnvironment;
    stage.dataset.biome = nextBiomeKey;
    stage.style.setProperty('--scene-accent', nextTheme.accent);
    const nextLighting = hasApep ? null : nextTheme.battleLighting;
    scene.background.set(hasApep ? '#271b24' : nextTheme.sky);
    hemiLight.color.set(nextLighting?.hemiSky || '#c3d8de');
    hemiLight.groundColor.set(nextLighting?.hemiGround || '#364653');
    hemiLight.intensity = nextLighting?.hemisphere ?? 1.25;
    ambientLight.color.set(nextLighting?.ambientColor || '#aab9c9');
    ambientLight.intensity = nextLighting?.ambientStrength ?? 0.2;
    sun.color.set(nextLighting?.keyColor || nextTheme.light);
    sun.intensity = nextLighting?.keyStrength ?? 1.7;
    rim.color.set(hasApep ? '#d59196' : nextLighting?.rimColor || nextTheme.fill);
    syncLamps(nextLighting);
    ambience.setEnvironment(alt.model, nextBiomeKey);
    renderer.render(scene, camera);
    schedule();
    return true;
  }
  const project = (x, y, z) => new THREE.Vector3(x, y, z).project(camera);
  function beginMotion(r, goal, from = null, delay = 0) {
    if (from) r.root.position.copy(from);
    r.motion = {
      from: r.root.position.clone(),
      to: goal.clone(),
      start: performance.now() + delay,
      duration: reduced ? 1 : 560 / animationSpeed,
    };
    r.goal.copy(goal);
    schedule();
  }
  const { clearHints, renderIntent, showIntent } = createBattleIntentLayer({
    intentLayer,
    records,
    enemyRecords,
    project,
    viewport: () => ({ width, height }),
  });
  function screenToWorld(rect) {
    const bounds = stage.getBoundingClientRect(),
      mouse = new THREE.Vector2(
        ((rect.left + rect.width / 2 - bounds.left) / width) * 2 - 1,
        1 - ((rect.top + rect.height / 2 - bounds.top) / height) * 2,
      );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(mouse, camera);
    return ray.ray.intersectPlane(
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.32),
      new THREE.Vector3(),
    );
  }
  const retiredAnchors = new Map();
  function syncEnemyRecords(state, playing) {
    if (!playing) retiredAnchors.clear();
    const enemyIds = state.enemyIds || [];
    const assigned = new Set();
    for (const r of enemyRecords) {
      if (r.id && enemyIds.includes(r.id)) assigned.add(r.id);
      else {
        if (playing && r.id && state.units[r.id]?.withdrawn) {
          const rect = r.el.getBoundingClientRect();
          const bounds = stage.getBoundingClientRect();
          if (rect.width && rect.height) {
            retiredAnchors.set(r.id, {
              x: rect.left + rect.width / 2 - bounds.left,
              y: rect.top + rect.height / 2 - bounds.top,
              width: rect.width,
              height: rect.height,
            });
          }
        }
        r.id = null;
        r.root.visible = false;
        r.el.hidden = true;
        r.el.replaceChildren();
        delete r.el.dataset.unit;
      }
    }
    for (const id of enemyIds) {
      if (assigned.has(id) || !state.units[id]) continue;
      const r = enemyRecords.find((record) => !record.id);
      if (!r) continue;
      const definition = definitions[id];
      if (!definition) continue;
      const speciesId = definition.speciesId || state.units[id].speciesKey;
      textures[id] ||= textures[speciesId];
      r.id = id;
      r.previousHp = 0;
      r.motion = null;
      r.attack = null;
      assigned.add(id);
    }
  }
  function draw(
    s,
    forecast,
    selected,
    enemySelected,
    playing = false,
    origins = new Map(),
    activeDamageType = null,
  ) {
    if (disposed) return;
    currentState = s;
    Object.assign(definitions, s.enemyDefinitions);
    syncEnemyRecords(s, playing);
    plagueFloor?.sync(s, forecast, playing);
    if (!playing && s.reliclightSanctumAwakened && activeBiomeKey !== 'clocktower-radiant') {
      switchBattleBiome('clocktower-radiant');
    }
    if (!playing && s.phase === 'plan') deaths.releaseCinematic();
    if (playing) clearHints();
    const formation = playing ? s.formation : forecast.final.formation,
      frontIds = new Set(formation.slice(0, 3).filter(Boolean)),
      available = friendRecords.filter((r) => !r.id || !frontIds.has(r.id)),
      next = new Map();
    emptySlots.forEach((el, slot) => {
      el.hidden = playing || !!formation[slot];
    });
    for (let slot = 0; slot < 3; slot++) {
      const id = formation[slot];
      if (!id) continue;
      const r =
        assignments.get(id) || available.shift() || friendRecords.find((rec) => !next.has(rec.id));
      if (!r) continue;
      const goal = new THREE.Vector3([-3.014, 0, 3.014][slot], 0.12, 2.345),
        incoming = r.id !== id;
      let from = releasedPositions.get(id) || null;
      releasedPositions.delete(id);
      if (incoming && !from && origins.has(id)) {
        from = screenToWorld(origins.get(id));
        if (from) {
          from.y = 0.15;
        }
      }
      if (first) from = new THREE.Vector3(goal.x, 0.25, goal.z + 1.6);
      if (instantNextDraw) {
        r.root.position.copy(goal);
        r.goal.copy(goal);
        r.root.rotation.set(0, 0, 0);
        r.motion = null;
        r.attack = null;
      } else if (incoming || first || r.goal.distanceTo(goal) > 0.001)
        beginMotion(r, goal, from, first ? slot * 65 : 0);
      r.id = id;
      r.slot = slot;
      next.set(id, r);
    }
    assignments = next;
    for (const record of friendRecords) {
      if (!next.has(record.id)) {
        record.id = null;
        record.root.visible = false;
        record.el.hidden = true;
        delete record.el.dataset.unit;
        delete record.el.dataset.dragunit;
        delete record.el.dataset.side;
        delete record.el.dataset.apepPlague;
        delete record.el.dataset.plagueSealed;
        record.el.replaceChildren();
        record.motion = null;
      }
    }
    if (first)
      enemyRecords.forEach((r, i) =>
        beginMotion(r, r.goal, new THREE.Vector3(r.goal.x, 0.2, r.goal.z - 1.2), i * 70),
      );
    first = false;
    overlords.sync(enemyRecords, s);
    fx.syncClockDial?.(s, playing);
    const clockUnit = s?.units?.reliclightClock;
    if (clockUnit) {
      ambience.setClocktowerMechanismState?.({
        hand: clockUnit.clockHand ?? 0,
        mode: clockUnit.clockMode || 'normal',
        phase: clockUnit.bossStage || (clockUnit.enraged ? 2 : 1),
      });
    }
    const sharkUnit = s?.units?.firmamentSkyShark;
    if (sharkUnit) {
      ambience.setSharkStance?.(sharkUnit.sharkStance === 'breached' ? 'breached' : 'submerged');
    }
    const currentPlague = apepPlague(s);
    const nextPlague = playing ? null : apepPlague(forecast.final);
    for (const r of records) {
      if (!r.id) continue;
      const { id, side, slot, root, el } = r,
        u = s.units[id],
        f = forecast.final.units[id] || u,
        d = definitions[id];
      const combined =
        side === 'Friendly' && u.hp > 0 && !!(u.combined || (!playing && f.combined));
      const canAwaken =
        side === 'Friendly' &&
        u.hp > 0 &&
        selected === id &&
        !!d.emblemId &&
        (playing ? u : f).emblemCharge === 6 &&
        !combined;
      r.emblemId = d.emblemId || null;
      r.emblemActive = combined;
      r.emblemSelected = combined && selected === id;
      const emblemVis = r.emblemId ? emblemVisualFor(r.emblemId) : null;
      if (combined && emblemVis) {
        for (const key of ['primary', 'secondary', 'glow', 'accent', 'core']) {
          el.style.setProperty(`--emblem-${key}`, emblemVis[key]);
        }
      }
      el.classList.toggle('combined-unit', combined);
      el.classList.toggle('combined-selected', r.emblemSelected);
      el.classList.toggle('can-awaken', canAwaken);
      if (s?.dragonVein && !reduced) schedule();
      r.restScale = cardModelScale(d);
      if (side === 'Friendly') {
        root.visible = true;
        el.hidden = false;
      }
      if (side === 'Enemy') {
        root.visible = u.hp > 0 || (r.previousHp > 0 && !deaths.has(id)) || deaths.holding(id);
        r.previousHp = u.hp;
        el.hidden = u.hp === 0;
      }
      root.scale.setScalar(r.restScale);
      root.traverse((o) => {
        if (o.isMesh) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) =>
            m.color
              .copy(m.userData.baseColor)
              .multiplyScalar(u.hp === 0 && side === 'Friendly' ? 0.3 : 1),
          );
          if (o.name.endsWith('_Artwork') && o.material.map !== textures[id]) {
            o.material.map = textures[id];
            o.material.needsUpdate = true;
          }
        }
      });
      el.classList.toggle('selected', (side === 'Friendly' ? selected : enemySelected) === id);
      el.classList.toggle('fallen', u.hp === 0);
      el.classList.toggle('forecast-dead', f.hp === 0 && u.hp > 0);
      el.classList.toggle('is-overlord', Boolean(d.overlord));
      el.classList.toggle('is-stand-on-card', Boolean(d.overlord || d.standOnCard));
      el.classList.toggle('is-broken-state', Boolean(side === 'Enemy' && u.broken));
      el.classList.toggle(
        'is-charging-state',
        Boolean(
          side === 'Enemy' && !u.broken && (u.chargingMove || u.breakWindow?.source === 'charge'),
        ),
      );
      el.style.setProperty('--unit', d.color);
      el.dataset.unit = id;
      el.dataset.side = side;
      el.dataset.slot = slot;
      if (side === 'Friendly' && (currentPlague || nextPlague) && u.hp > 0) {
        el.dataset.apepPlague = currentPlague ? 'active' : 'preview';
        const sealedNow = Boolean(
          isPlagueSealed(s, id) || (!playing && isPlagueSealed(forecast.final, id)),
        );
        if (sealedNow) el.dataset.plagueSealed = '1';
        else delete el.dataset.plagueSealed;
      } else {
        delete el.dataset.apepPlague;
        delete el.dataset.plagueSealed;
      }
      if (side === 'Friendly') el.dataset.dragunit = id;
      el.disabled = playing;
      el.setAttribute(
        'aria-label',
        `${d.name}，${side === 'Friendly' ? '我方' : '敌方'}${['左', '中', '右'][slot]}位，生命${u.hp}，预计${f.hp}`,
      );
      const markupString = html`<svg
          class="selection-frame"
          viewBox="0 0 100 140"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect
            x="1"
            y="1"
            width="98"
            height="138"
            rx="2"
            vector-effect="non-scaling-stroke"
          /></svg
        ><span class="card-buffs"
          >${statusIcons(s, id, forecast.final, playing ? [] : forecast.events)}</span
        ><span class="attack-drop-mark" aria-hidden="true"
          ><svg viewBox="0 0 40 40">
            <g fill="#f0e3ba" stroke="#213632" stroke-width="1">
              <g transform="translate(20 20) rotate(-43)">
                <path d="M-2-16 0-19 2-16 2 7-2 7z" />
                <path d="M-6 5h12v3H2v9h-4V8h-4z" />
              </g>
              <g transform="translate(20 20) rotate(43)">
                <path d="M-2-16 0-19 2-16 2 7-2 7z" />
                <path d="M-6 5h12v3H2v9h-4V8h-4z" />
              </g>
            </g></svg></span
        >${
          canAwaken
            ? html`<span class="awaken-drop-mark" aria-hidden="true"
                ><svg viewBox="0 0 48 48">
                  <g fill="#d8f8ff" stroke="#123d54" stroke-width="1.2">
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      fill="#14394ce6"
                      stroke="#68ddff"
                      stroke-width="2.5"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="15"
                      fill="none"
                      stroke="#a4f0ff"
                      stroke-width="1.2"
                      stroke-dasharray="3 3"
                    />
                    <g transform="translate(24 24)">
                      <path d="M0-11L3-3L11 0L3 3L0 11L-3 3L-11 0L-3-3Z" fill="#bdf7ff" />
                      <circle cx="0" cy="0" r="2.5" fill="#ffffff" />
                    </g>
                  </g></svg
              ></span>`
            : ''
        }${side === 'Enemy' ? enemyTierBadge(d) : ''}${side === 'Enemy' ? html`<small class="enemy-level" title="${combatRank(u.level || 1)}">Lv.${u.level || 1}</small>` : ''}${
          side === 'Friendly' ? alchemicalBombBadge(id, s, forecast.final, playing) : ''
        }<span class="unit-info"
          ><span class="unit-name">${d.name}${u.hp === 0 ? ' ×' : ''}</span>${
            side === 'Enemy' ? overlordMechanicBadges(s, id, d) : ''
          }</span
        ><span class="unit-resources"
          >${resourceBars(u, f)}${
            side === 'Enemy' ? enemyBreakBar(d, u, playing ? u : f, activeDamageType) : ''
          }</span
        >${emblemRing(d, u, selected === id, playing ? u : f)}`;
      if (el.innerHTML !== markupString) el.innerHTML = markupString;
      el.onclick = () => onUnitClick(id, side, slot);
    }
    ambience.select(friendRecords.find((r) => r.id === selected)?.slot ?? -1);
    instantNextDraw = false;
    positions();
    renderer.render(scene, camera);
    schedule();
  }

  const lastKnownCenters = new Map();
  function projectRecordCenter(position) {
    const { x, y, z } = position;
    const point = project(x, y + 0.38, z);
    const a = project(x - 0.86, y + 0.38, z - 1.28);
    const b = project(x + 0.86, y + 0.38, z + 1.28);
    const box = {
      x: (point.x * 0.5 + 0.5) * width,
      y: (-point.y * 0.5 + 0.5) * height,
      width: (b.x - a.x) * 0.5 * width,
      height: (a.y - b.y) * 0.5 * height,
    };
    const valid = box.width > 0 && box.height > 0 && Object.values(box).every(Number.isFinite);
    return valid ? box : null;
  }
  function positions() {
    emptySlots.forEach((el, slot) => {
      const a = project([-3.014, 0, 3.014][slot] - 0.86, 0.38, 2.345 - 1.28);
      const b = project([-3.014, 0, 3.014][slot] + 0.86, 0.38, 2.345 + 1.28);
      Object.assign(el.style, {
        left: `${(a.x * 0.5 + 0.5) * width}px`,
        top: `${(-a.y * 0.5 + 0.5) * height}px`,
        width: `${(b.x - a.x) * 0.5 * width}px`,
        height: `${(a.y - b.y) * 0.5 * height}px`,
      });
    });
    for (const r of records) {
      if (!activeDrag) r.el.classList.remove('drop-target', 'drop-incoming');
      const p = activeDrag?.record === r ? r.goal : r.root.position,
        a = project(p.x - 0.86, p.y + 0.38, p.z - 1.28),
        b = project(p.x + 0.86, p.y + 0.38, p.z + 1.28);
      Object.assign(r.el.style, {
        left: `${(a.x * 0.5 + 0.5) * width}px`,
        top: `${(-a.y * 0.5 + 0.5) * height}px`,
        width: `${(b.x - a.x) * 0.5 * width}px`,
        height: `${(a.y - b.y) * 0.5 * height}px`,
      });
      if (r.id) {
        const box = projectRecordCenter(r.root.position);
        if (box) lastKnownCenters.set(r.id, box);
      }
      const base = project(p.x, 0.02, p.z + 1.54);
      r.el.style.setProperty('--field-resource-top', `${(a.y - base.y) * 0.5 * height + 2}px`);
    }
    renderIntent();
  }
  const settledWaiters = new Set();
  function unitMotionActive() {
    return !!activeDrag || records.some((record) => record.motion || record.attack);
  }
  function tick(now) {
    raf = 0;
    if (disposed) return;
    if (document.hidden) return;
    if (document.querySelector('dialog[open]') && !deaths.cinematicActive()) return;
    if (!frameBudget.accepts(now)) {
      schedule();
      return;
    }
    if (now < hitStopUntil && !reduced) {
      raf = requestAnimationFrame(tick);
      return;
    }
    let moving = ambience.update(now);
    moving = emblemAura.update(records, now, currentState) || moving;
    moving = overlords.update(now) || moving;
    moving = weather.update(now) || moving;
    moving = fx.update(now) || moving;
    moving = plagueFloor?.update(now) || moving;
    for (const r of records) {
      if (activeDrag?.record === r) continue;
      if (r.motion) {
        const m = r.motion,
          t = Math.max(0, Math.min(1, (now - m.start) / m.duration)),
          ease = t * t * t * (t * (t * 6 - 15) + 10);
        r.root.position.lerpVectors(m.from, m.to, ease);
        r.root.position.y += Math.sin(t * Math.PI) * 0.42;
        r.root.rotation.y = Math.sin(t * Math.PI) * 0.045;
        if (t === 1) {
          r.root.position.copy(m.to);
          r.root.rotation.y = 0;
          r.motion = null;
        } else moving = true;
      } else r.root.position.copy(r.goal);
      if (r.attack) {
        const a = r.attack,
          t = Math.min(1, (now - a.start) / a.duration);
        r.root.position.z += Math.sin(Math.max(0, (t - 0.22) / 0.78) * Math.PI) * a.distance;
        r.root.position.y += Math.sin(t * Math.PI) * (a.lift || 0.13);
        r.root.rotation.x = Math.sin(t * Math.PI) * (a.tilt || 0);
        if (t === 1) {
          r.attack = null;
          r.root.rotation.x = 0;
        } else moving = true;
      }
      if (r.hit) {
        const h = r.hit;
        if (now < h.start) {
          moving = true;
          continue;
        }
        const t = Math.max(0, Math.min(1, (now - h.start) / h.duration));
        const flashWhite = t < 0.28 ? Math.sin((t / 0.28) * Math.PI) : 0;
        const flashWarm = Math.sin(t * Math.PI);
        r.root.traverse((o) => {
          if (o.isMesh)
            (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
              m.emissive
                ?.copy(m.userData.baseEmission)
                .add(
                  new THREE.Color(
                    h.heavy ? 0.62 : 0.42,
                    h.heavy ? 0.18 : 0.24,
                    0.12,
                  ).multiplyScalar(flashWarm),
                )
                .add(new THREE.Color(0.92, 0.88, 0.78).multiplyScalar(flashWhite)),
            );
        });
        const squash = Math.sin(Math.min(1, t * 2.2) * Math.PI) * (1 - t * 0.45);
        r.root.scale.set(
          1 + squash * (h.heavy ? 0.19 : 0.11),
          1 - squash * (h.heavy ? 0.17 : 0.1),
          1,
        );
        if (h.heavy) {
          r.root.position.y -= Math.sin(t * Math.PI) * 0.22;
          r.root.rotation.x = Math.sin(t * Math.PI) * 0.2;
        }
        r.root.position.x += Math.sin(t * Math.PI * 5.5) * (1 - t) * (h.heavy ? 0.15 : 0.085);
        r.root.rotation.z = Math.sin(t * Math.PI * 4.5) * (1 - t) * (h.heavy ? 0.085 : 0.045);
        if (t === 1) {
          r.hit = null;
          r.root.scale.set(1, 1, 1);
          r.root.rotation.x = 0;
          r.root.rotation.z = 0;
        } else moving = true;
      }
    }
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      const u = Math.max(0, Math.min(1, (now - p.start) / p.duration));
      p.mesh.position.lerpVectors(p.from, p.to, u);
      p.mesh.position.y += Math.sin(u * Math.PI) * p.arc;
      p.mesh.rotation.y = u * Math.PI * 6;
      p.mesh.rotation.x = u * Math.PI * 3;
      moving = true;
      if (u >= 1) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }
    if (activeDrag) {
      const d = activeDrag;
      d.root.position.lerp(d.target, reduced ? 1 : 0.42);
      d.root.rotation.x += (0.14 - d.root.rotation.x) * 0.3;
      moving = true;
    }
    moving = deaths.update(now) || moving;
    positions();
    renderer.render(scene, camera);
    if (!unitMotionActive()) {
      for (const resolve of settledWaiters) resolve();
      settledWaiters.clear();
    }
    if (moving) schedule();
  }
  function schedule() {
    if (!disposed && !raf) raf = requestAnimationFrame(tick);
  }
  function resize() {
    if (disposed) return;
    width = stage.clientWidth;
    height = stage.clientHeight;
    const aspect = width / height;
    const halfHeight = Math.max(minOrthoHeight, 6.7 / aspect);
    const headroom = activeTheme.battleHeadroom || 0;
    const halfWidth = (halfHeight + headroom / 2) * aspect;
    Object.assign(camera, {
      left: -halfWidth,
      right: halfWidth,
      top: halfHeight + headroom,
      bottom: -halfHeight,
    });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(deviceRenderQuality().pixelRatio);
    positions();
    renderer.render(scene, camera);
    schedule();
  }
  function center(id, { settled = false } = {}) {
    if (!id) return null;
    const rec = records.find((r) => r.id === id);
    if (settled && rec?.motion) {
      const destination = projectRecordCenter(rec.goal);
      if (destination) return destination;
    }
    const stageRect = stage.getBoundingClientRect();
    const stageVisible = stageRect.width > 0 && stageRect.height > 0;
    for (const el of [
      layer.querySelector(`[data-unit="${id}"]`),
      document.querySelector(`[data-rear="${id}"]`),
    ]) {
      const rect = el?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      const x = rect.left + rect.width / 2 - stageRect.left;
      const y = rect.top + rect.height / 2 - stageRect.top;
      if (stageVisible && Number.isFinite(x) && Number.isFinite(y)) {
        return { x, y, width: rect.width, height: rect.height };
      }
    }
    const projected = rec && projectRecordCenter(rec.root.position);
    return projected || retiredAnchors.get(id) || lastKnownCenters.get(id) || null;
  }
  const fx = createEffects(effects, center, () => animationSpeed, {
    onPatrollerLegBreak(event, delay) {
      const brokenLegs =
        event.patrollerLegsBroken || event.after?.units?.reliclightPatroller?.patrollerLegsBroken;
      const point = overlords.breakPatrollerLeg(
        event.patrollerLegBreak.legIndex,
        brokenLegs,
        delay,
        Math.max(0.4, animationSpeed),
      );
      if (!point) return null;
      point.project(camera);
      return { x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height };
    },
    onSpawn: schedule,
    plagueFloorPoints: () =>
      [-4.6, 0, 4.6].flatMap((x) =>
        [-3.2, 0.1, 3.2].map((z) => {
          const point = project(x, 0.295, z);
          return { x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height };
        }),
      ),
    onSanctumTransform(targetBiome, delay = 0) {
      if (disposed || !targetBiome) return;
      clearTimeout(sanctumSwapTimer);
      const waitMs = reduced ? 0 : Math.max(0, delay) / Math.max(0.1, animationSpeed);
      if (waitMs <= 1) {
        switchBattleBiome(targetBiome);
        return;
      }
      sanctumSwapTimer = setTimeout(() => {
        sanctumSwapTimer = 0;
        switchBattleBiome(targetBiome);
      }, waitMs);
    },
    onImpact({ heavy, delay = 0, hitStopMs = 75 } = {}) {
      if (reduced) return;
      const waitMs = Math.max(0, delay) / Math.max(0.4, animationSpeed);
      setTimeout(() => {
        if (disposed) return;
        if (hitStopMs > 0) hitStopUntil = performance.now() + hitStopMs;
        stage.classList.remove('vfx-shake', 'vfx-shake-heavy');
        void stage.offsetWidth;
        stage.classList.add(heavy ? 'vfx-shake-heavy' : 'vfx-shake');
        clearTimeout(shakeTimer);
        shakeTimer = setTimeout(
          () => stage.classList.remove('vfx-shake', 'vfx-shake-heavy'),
          heavy ? 270 : 230,
        );
      }, waitMs);
    },
  });
  function spawnBombProjectile(bossId, targetHeroId, delayMs = 240, flyMs = 760) {
    if (reduced) return;
    const bossRec = enemyRecords.find((r) => r.id === bossId);
    const heroRec = records.find((r) => r.id === targetHeroId);
    if (!bossRec || !heroRec) return;
    const mesh = new THREE.Group();
    const orb = new THREE.Mesh(bombOrbGeo, bombOrbMat);
    const halo = new THREE.Mesh(bombHaloGeo, bombHaloMat);
    mesh.add(orb, halo);
    const from = bossRec.goal.clone().add(new THREE.Vector3(0.4, 2.0, 0.5));
    const to = heroRec.goal.clone().add(new THREE.Vector3(0, 0.65, 0));
    mesh.position.copy(from);
    scene.add(mesh);
    const speed = Math.max(0.4, animationSpeed);
    projectiles.push({
      mesh,
      from,
      to,
      arc: 2.35,
      start: performance.now() + delayMs / speed,
      duration: flyMs / speed,
    });
  }
  function playEvent(e, before) {
    if (disposed) return 0;
    const actorDef = e.actor ? definitions[e.actor] : null;
    const isOverlordCounter = e.type === 'counter' && Boolean(e.isOverlordCounter);
    const isOverlordEnemy =
      (e.type === 'enemy' || isOverlordCounter) && Boolean(actorDef?.overlord);
    const lambAttack = apepAttack(e);
    const lambPhase = e.actor === APEP_ID && e.type === 'bossPhase';
    const clipSpec = {
      type: e.type,
      clip: e.clip,
      hasDamage: Boolean(e.damageType),
      enraged: Boolean(e.enraged || e.label?.includes('第二阶段') || e.label?.includes('第三阶段')),
      actionIndex: e.actionIndex || 0,
      targets: e.targets || [],
      speed: animationSpeed,
    };
    const durationOverride = isOverlordEnemy
      ? overlords.actionDurationMs?.(e.actor, clipSpec) || 1850
      : 0;
    const patrollerLaser =
      e.type === 'enemy' &&
      e.actor === 'reliclightPatroller' &&
      (e.clip === 'Special_Attack' || e.clip === 'Special_Action');
    let sourceOverride;
    if (lambAttack || lambPhase || patrollerLaser) {
      const actor = enemyRecords.find(({ id }) => id === e.actor);
      const eye = actor?.overlordMount?.figure.getObjectByName(
        patrollerLaser ? 'Laser_Beam_FX' : 'Apep_Sternum_Eye',
      );
      if (eye) {
        const point = eye.getWorldPosition(new THREE.Vector3()).project(camera);
        sourceOverride = { x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height };
      }
    }
    const duration = fx.play(e, before, records, {
      durationOverride,
      sourceOverride,
      retiredAnchors,
    });
    retiredAnchors.clear();
    if (lambAttack?.type === 'plague' || (e.actor === APEP_ID && e.type === 'sinkingPlague')) {
      plagueFloor?.play(e, lambAttack ? duration * APEP_RELEASE : 0, animationSpeed);
    }
    if ((e.type === 'enemy' || e.type === 'bossPhase' || isOverlordCounter) && e.actor) {
      let lunge = null;
      let casterMotion = null;
      const bossRec = enemyRecords.find((r) => r.id === e.actor);
      const tRecs = (e.targets || [])
        .map((tid) => records.find((r) => r.id === tid))
        .filter(Boolean);
      const avg = tRecs.length
        ? tRecs
            .reduce((acc, rec) => acc.add(rec.goal), new THREE.Vector3())
            .divideScalar(tRecs.length)
        : null;
      if (e.actor === APEP_ID) {
        const motionStyle = lambPhase
          ? 'eclipse-ascend'
          : {
              Apep_Plague: 'plague-slam',
              Apep_Tide: 'tide-surge',
              Apep_Gaze: 'gaze-advance',
              Apep_Splash: 'splash-whip',
              Apep_Shell: 'shell-coil',
              Apep_Eclipse: 'eclipse-ascend',
            }[e.clip] || 'tide-surge';
        casterMotion = {
          style: motionStyle,
          dx: avg && bossRec ? (avg.x - bossRec.goal.x) * 0.62 : 0,
          dz: avg && bossRec ? (avg.z - bossRec.goal.z - 1.15) * 0.45 : -0.75,
          parentScale: bossRec?.restScale || 1,
          durationMs:
            Math.max(1150, durationOverride || duration || 1850) / Math.max(0.45, animationSpeed),
        };
      } else if (
        e.actor === 'firmamentSkyShark' &&
        e.damageType &&
        tRecs.length &&
        bossRec &&
        avg
      ) {
        const isSpit = e.clip === 'Special_Action';
        const xs = tRecs.map((rec) => rec.goal.x);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const spitDz = Math.max(1.2, avg.z - bossRec.goal.z);
        const baseYaw = Math.atan2(avg.x - bossRec.goal.x, spitDz);
        const sweepYawFrom =
          tRecs.length > 1 ? Math.atan2(minX - bossRec.goal.x, spitDz) - 0.12 : baseYaw - 0.24;
        const sweepYawTo =
          tRecs.length > 1 ? Math.atan2(maxX - bossRec.goal.x, spitDz) + 0.12 : baseYaw + 0.24;
        casterMotion = {
          style: isSpit ? 'shark-spit' : 'shark-breach',
          dx: avg.x - bossRec.goal.x,
          dz: avg.z - bossRec.goal.z - (isSpit ? 0 : 0.12),
          ...(isSpit ? { sweepYawFrom, sweepYawTo } : {}),
          parentScale: bossRec.restScale || 1,
          durationMs: (durationOverride || duration || 2350) / Math.max(0.4, animationSpeed),
        };
      } else if (e.actor === 'reliclightPatroller' && e.clip === 'Patroller_Stampede' && bossRec) {
        casterMotion = {
          style: 'patroller-stampede',
          dx: avg ? avg.x - bossRec.goal.x : 0,
          dz: avg ? avg.z - bossRec.goal.z + 0.35 : 5.05,
          parentScale: bossRec.restScale || 1.08,
          durationMs: (durationOverride || duration || 2500) / Math.max(0.4, animationSpeed),
        };
      } else if (
        e.actor === 'reliclightPatroller' &&
        e.clip === 'Special_Attack' &&
        bossRec &&
        avg
      ) {
        casterMotion = {
          style: 'patroller-laser-aim',
          dx: avg.x - bossRec.goal.x,
          dz: Math.max(2.5, avg.z - bossRec.goal.z),
          parentScale: bossRec.restScale || 1.08,
          durationMs: (durationOverride || duration || 2400) / Math.max(0.4, animationSpeed),
        };
      } else if (
        !lambPhase &&
        !patrollerLaser &&
        isOverlordEnemy &&
        !actorDef.overlordAnchored &&
        !e.fixedFirstSlot &&
        e.damageType &&
        tRecs.length &&
        bossRec &&
        avg
      ) {
        lunge = {
          dx: avg.x - bossRec.goal.x,
          dz: avg.z - bossRec.goal.z - (tRecs.length > 1 ? 0.65 : 1.18),
          aoe: tRecs.length > 1,
          parentScale: bossRec.restScale || 1,
          durationMs:
            Math.min(1360, (durationOverride || 1850) * 0.68) / Math.max(0.4, animationSpeed),
        };
      } else if (
        !lambPhase &&
        isOverlordEnemy &&
        tRecs.length &&
        bossRec &&
        avg &&
        Math.abs(avg.x - bossRec.goal.x) > 0.05
      ) {
        casterMotion = {
          style: 'aim-target',
          dx: avg.x - bossRec.goal.x,
          dz: Math.max(2.5, avg.z - bossRec.goal.z),
          parentScale: bossRec.restScale || 1,
          durationMs: (durationOverride || duration || 1850) / Math.max(0.4, animationSpeed),
        };
      }
      overlords.playAction?.(e.actor, {
        ...clipSpec,
        ...(lambPhase ? { clip: 'Apep_Eclipse' } : {}),
        lunge,
        casterMotion,
      });
    }
    for (const trig of e.statusTriggers || []) {
      if (trig.type === 'break' && trig.id) {
        overlords.playBreak?.(trig.id);
      }
    }
    if (e.sharkStanceChange || e.sharkStance) {
      const nextStance =
        e.sharkStanceChange ||
        e.sharkStance ||
        e.after?.units?.firmamentSkyShark?.sharkStance ||
        'submerged';
      overlords.setSharkStance?.('firmamentSkyShark', nextStance);
      ambience.setSharkStance?.(nextStance === 'breached' ? 'breached' : 'submerged');
      schedule();
    }
    if (e.clockTick || e.clockBellToll || e.clockRewind || e.type === 'bossPhase') {
      const clockUnit = e.after?.units?.reliclightClock || currentState?.units?.reliclightClock;
      if (clockUnit) {
        fx.syncClockDial?.(e.after || currentState, true);
        ambience.setClocktowerMechanismState?.({
          hand: e.clockHand ?? clockUnit.clockHand ?? 0,
          mode: e.clockMode ?? clockUnit.clockMode ?? 'normal',
          phase: e.phaseStage ?? clockUnit.bossStage ?? (clockUnit.enraged ? 2 : 1),
        });
      }
    }
    if (e.bombArmed && e.actor) {
      const bombStartMs = durationOverride ? durationOverride * 0.22 : 180;
      const bombFlyMs = durationOverride ? Math.min(460, durationOverride * 0.25) : 440;
      spawnBombProjectile(e.actor, e.bombArmed.target, bombStartMs, bombFlyMs);
    }
    schedule();
    const deathDelay = ['hero', 'enemy'].includes(e.type) ? duration * 0.7 : 0;
    for (const r of enemyRecords) {
      const unit = e.after.units[r.id];
      if (before.units[r.id]?.hp > 0 && unit?.hp === 0 && !unit.withdrawn) {
        deaths.play(r, definitions[r.id], deathDelay);
      }
    }
    schedule();
    return duration;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();
  events.on(document, 'visibilitychange', schedule);
  const modalObserver = new MutationObserver(schedule);
  modalObserver.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
  });
  events.on(canvas, 'wheel', (e) => e.preventDefault(), { passive: false });
  const dragRay = new THREE.Raycaster(),
    dragPointer = new THREE.Vector2(),
    dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8),
    dragPoint = new THREE.Vector3();
  function pointerWorld(x, y, lift = 0.8) {
    const rect = stage.getBoundingClientRect();
    dragPointer.set(((x - rect.left) / width) * 2 - 1, 1 - ((y - rect.top) / height) * 2);
    dragRay.setFromCamera(dragPointer, camera);
    dragPlane.constant = -lift;
    return dragRay.ray.intersectPlane(dragPlane, dragPoint);
  }
  function startDrag(id, x, y, rect) {
    if (activeDrag || disposed) return false;
    const record = assignments.get(id),
      root = record ? record.root : friendRecords[0].root.clone(true);
    if (!record) {
      root.visible = true;
      root.traverse((o) => {
        if (o.isMesh) {
          const own = (m) => {
            const c = m.clone();
            c.userData.baseColor =
              m.userData?.baseColor?.clone() || m.color?.clone() || new THREE.Color(0xffffff);
            c.userData.baseEmission =
              m.userData?.baseEmission?.clone() || m.emissive?.clone() || new THREE.Color(0);
            return c;
          };
          o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          dragMaterials.push(...ms);
          ms.forEach((m) => {
            if (m.userData?.baseColor) m.color.copy(m.userData.baseColor);
          });
          if (o.name.endsWith('_Artwork') && textures[id]) {
            o.material.map = textures[id];
            o.material.needsUpdate = true;
          }
        }
      });
      const start = screenToWorld(rect);
      root.position.copy(start);
      root.scale.setScalar(1);
      root.rotation.set(0, 0, 0);
      scene.add(root);
    } else {
      record.motion = null;
      record.el.classList.add('is-drag-source');
    }
    const initial = pointerWorld(x, y),
      offset = root.position.clone().sub(initial);
    offset.y = 0;
    activeDrag = { id, root, record, target: root.position.clone(), offset };
    schedule();
    return true;
  }
  function moveDrag(x, y) {
    if (!activeDrag) return;
    const p = pointerWorld(x, y);
    if (p) activeDrag.target.copy(p).add(activeDrag.offset);
    schedule();
  }
  function endDrag() {
    if (!activeDrag) return;
    const d = activeDrag;
    activeDrag = null;
    releasedPositions.set(d.id, d.root.position.clone());
    lastDragRelease = { id: d.id, position: d.root.position.toArray() };
    if (d.record) {
      d.record.el.classList.remove('is-drag-source');
      d.root.rotation.x = 0;
      beginMotion(d.record, d.record.goal);
    } else {
      scene.remove(d.root);
    }
    schedule();
  }
  function cancelReleasedDrag(id) {
    releasedPositions.delete(id);
  }
  return {
    draw,
    scene,
    camera,
    renderer,
    model,
    resize,
    playEvent,
    artStatus: () => ({ ...ambience.stats(), biome: activeBiomeKey, outerEnvironment }),
    emblemStatus: emblemAura.status,
    vfxStatus: fx.status,
    weatherStatus: weather.stats,
    deathStatus: deaths.stats,
    bossDeathRemainingMs: deaths.bossDeathRemainingMs,
    overlordStatus: overlords.status,
    floorStatus: () => ({ ...floorStatus }),
    clearHints,
    snapFormationOnNextDraw() {
      instantNextDraw = true;
      releasedPositions.clear();
      records.forEach((r) => {
        r.motion = null;
        r.attack = null;
        r.root.position.copy(r.goal);
        r.root.rotation.set(0, 0, 0);
      });
    },
    showIntent(data) {
      showIntent(data);
    },
    startDrag,
    moveDrag,
    endDrag,
    cancelReleasedDrag,
    releaseStatus: () => (lastDragRelease ? structuredClone(lastDragRelease) : null),
    motionStatus() {
      return friendRecords
        .filter((record) => record.id)
        .map((record) => ({
          id: record.id,
          visible: record.root.visible,
          position: record.root.position.toArray(),
          from: record.motion?.from.toArray() || null,
          to: record.goal.toArray(),
        }));
    },
    dragState() {
      return activeDrag
        ? {
            id: activeDrag.id,
            source: activeDrag.record ? 'front' : 'hand',
            visible: activeDrag.root.visible,
            position: activeDrag.root.position.toArray(),
            goal: activeDrag.record?.goal.toArray(),
            meshes: (() => {
              let n = 0;
              activeDrag.root.traverse((o) => {
                if (o.isMesh) n++;
              });
              return n;
            })(),
          }
        : null;
    },
    setSpeed(n) {
      animationSpeed = n;
    },
    unitScreenCenter(id) {
      const rec = records.find((item) => item.id === id);
      if (!rec) return { x: 50, y: 38 };
      const p = project(rec.root.position.x, rec.root.position.y + 1.4, rec.root.position.z);
      return {
        x: Math.max(10, Math.min(90, (p.x * 0.5 + 0.5) * 100)),
        y: Math.max(12, Math.min(82, (-p.y * 0.5 + 0.5) * 100)),
      };
    },
    playOverlordClip(id, clip, speed = animationSpeed, targetSlot = null) {
      const bossRec = enemyRecords.find((r) => r.id === id);
      let casterMotion = null;
      if (Number.isInteger(targetSlot) && targetSlot >= 0 && targetSlot <= 2 && bossRec) {
        const targetX = [-3.014, 0, 3.014][targetSlot];
        const targetZ = 2.345;
        casterMotion = {
          style:
            id === 'reliclightPatroller' && clip === 'Patroller_Stampede'
              ? 'patroller-stampede'
              : id === 'reliclightPatroller' && clip === 'Special_Attack'
                ? 'patroller-laser-aim'
                : 'aim-target',
          dx: targetX - bossRec.goal.x,
          dz: Math.max(2.5, targetZ - bossRec.goal.z),
          parentScale: bossRec.restScale || 1,
          durationMs: 2200 / Math.max(0.4, speed),
        };
      }
      const ok = overlords.playAction?.(id, { clip, hasDamage: false, speed, casterMotion });
      if (ok) schedule();
      return ok;
    },
    triggerImpact({ heavy = true, hitStopMs = 95 } = {}) {
      if (reduced) return;
      if (hitStopMs > 0) hitStopUntil = performance.now() + hitStopMs;
      stage.classList.remove('vfx-shake', 'vfx-shake-heavy');
      void stage.offsetWidth;
      stage.classList.add(heavy ? 'vfx-shake-heavy' : 'vfx-shake');
      clearTimeout(shakeTimer);
      shakeTimer = setTimeout(() => stage.classList.remove('vfx-shake', 'vfx-shake-heavy'), 270);
      schedule();
    },
    isAnimating() {
      return unitMotionActive();
    },
    whenSettled() {
      if (disposed || !unitMotionActive()) return Promise.resolve();
      return new Promise((resolve) => {
        settledWaiters.add(resolve);
        schedule();
      });
    },
    dispose() {
      for (const p of projectiles) scene.remove(p.mesh);
      projectiles.length = 0;
      endDrag();
      disposed = true;
      for (const resolve of settledWaiters) resolve();
      settledWaiters.clear();
      cancelAnimationFrame(raf);
      clearTimeout(shakeTimer);
      clearTimeout(sanctumSwapTimer);
      stage.classList.remove('vfx-shake', 'vfx-shake-heavy');
      ro.disconnect();
      modalObserver.disconnect();
      events.dispose();
      deaths.dispose();
      dragMaterials.forEach((m) => resources.material(m));
      resources.object(scene);
      resources.dispose();
      ambience.dispose();
      weather.dispose();
      fx.dispose();
      retiredAnchors.clear();
      lastKnownCenters.clear();
      renderer.dispose();
      layer.replaceChildren();
      effects.replaceChildren();
      intentLayer?.replaceChildren();
    },
  };
}
