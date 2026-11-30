import * as THREE from 'three';
import { createSceneLoading } from '../shared/scene-loading.js';
import { createEventScope } from '../shared/events.js';
import { createResourceScope } from '../shared/resources.js';
import { synchronizeSummonCrystals } from './animation.js';
import { deviceRenderQuality, createFrameBudget } from '../shared/render-budget.js';
import { createRingDisplay } from './ring-display.js';
import { createSceneVisitors } from './visitor-scene.js';
import { expandedHallPosition, TAVERN_HALL, TAVERN_STAIRS } from '../content/tavern-layout.js';
import { attachTavernSupplies, TAVERN_MODEL_FILES } from './hall-model.js';
import { explorationHref } from '../exploration/scenes.js';
import { configureGameLayout } from '../app/display.js';

export async function createTavernView() {
  configureGameLayout();
  if (parent !== window) {
    document.documentElement.dataset.embedded = 'true';
    document.body.classList.add('daily-parent-dock');
  }
  const loading = createSceneLoading(document.getElementById('status'), '正在打开酒馆');
  const quality = deviceRenderQuality();
  const frameBudget = createFrameBudget(quality.fps);
  let renderedFrames = 0;
  const canvas = document.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality.antialias,
    preserveDrawingBuffer: !quality.mobile,
  });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#21191a');
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.025, 60);
  camera.rotation.order = 'YXZ';
  scene.add(new THREE.HemisphereLight('#ffe9ca', '#716e87', 0.65));
  scene.add(new THREE.AmbientLight('#d3c0a8', 0.35));
  const places = {
    table: {
      name: '圆桌座位',
      button: '坐回圆桌',
      p: [0.2, 1.18, 2.6],
      focus: [1.14, 1.5, -4.5],
      anchor: [0.2, 0.95, 2.6],
    },
    bar: {
      name: '吧台座位',
      button: '坐到吧台',
      p: [-3.4, 1.4, -2.44],
      focus: [-3.4, 1.24, -3.96],
      anchor: [-3.4, 1.1, -2.44],
    },
    bar2: {
      name: '吧台另一席',
      button: '坐到吧台另一席',
      p: [-1.85, 1.4, -2.44],
      focus: [-1.85, 1.24, -3.96],
      anchor: [-1.85, 1.1, -2.44],
    },
    summon: {
      name: '召唤之门 · 迎接异界来客',
      button: '靠近召唤之门',
      p: [-3.08, 1.6, 1.24],
      focus: [-5.56, 1.48, 1.24],
      anchor: [-5.32, 1.25, 1.24],
    },
    gate: {
      name: '副本界门 · 出发讨伐',
      button: '靠近副本界门',
      p: [1.14, 1.6, -1.8],
      focus: [1.14, 1.36, -4.5],
      anchor: [1.14, 1.25, -4.25],
    },
    fate: {
      name: '命运桌 · 纹章戒指',
      button: '坐到命运桌',
      p: [4.12, 1.34, 0.7],
      focus: [4.12, 0.98, -0.45],
      anchor: [4.12, 1.1, -0.28],
    },
    table2: {
      name: '靠窗圆桌座位',
      button: '坐到靠窗圆桌',
      p: [3.84, 1.18, 3.88],
      focus: [3.84, 1.05, 1.8],
      anchor: [3.84, 0.95, 3.88],
    },
    supplies: {
      name: '补给角 · 售货机与装备兑换台',
      button: '走向补给角',
      p: [-3.65, 1.5, 1.25],
      focus: [-3.75, 1.3, 4.45],
      anchor: [-3.75, 2.65, 3.85],
    },
    bookshelf: {
      name: '书架 · 藏书与旅途',
      button: '走向书架',
      p: [3.15, 1.45, -2.6],
      focus: [5.65, 1.25, -3.05],
      // Keep the approach marker above the fate desk and in front of the shelves.
      anchor: [5.2, 2.65, -2.7],
    },
  };
  for (const place of Object.values(places)) {
    for (const key of ['p', 'focus', 'anchor']) place[key] = expandedHallPosition(place[key]);
  }
  const ringButtonAnchor = expandedHallPosition([4.12, 0.98, -0.28]);
  for (const [index, key] of ['table', 'table2'].entries()) {
    const {
      at: [x, z],
      radius,
    } = TAVERN_HALL.tables[index];
    const seat = z + radius + 0.32;
    places[key].p = [x, 1.18, seat];
    places[key].anchor = [x, 0.95, seat];
  }
  places.table2.focus = [TAVERN_HALL.tables[1].at[0], 1.05, 0.3];
  for (const key of ['p', 'focus', 'anchor']) places.fate[key][0] -= 0.8;
  places.stairs = {
    name: '室内楼梯 · 二楼客房',
    button: '走向楼梯',
    p: TAVERN_STAIRS.approach,
    focus: TAVERN_STAIRS.focus,
    anchor: TAVERN_STAIRS.anchor,
  };
  places.streetDoor = {
    name: '外出门',
    button: '走向外出门',
    p: [TAVERN_HALL.entrance[0], 1.52, 3.1],
    focus: [TAVERN_HALL.entrance[0], 1.35, TAVERN_HALL.entrance[1]],
    anchor: [TAVERN_HALL.entrance[0], 1.3, 4.4],
  };
  let current = 'table',
    yaw = -0.13,
    pitch = 0.01,
    travel = null,
    model = null,
    mixer = null,
    loaded = false,
    leaving = false;
  camera.position.fromArray(places.table.p);
  function apply() {
    camera.rotation.set(pitch, yaw, 0);
  }
  function syncAngles() {
    yaw = camera.rotation.y;
    pitch = camera.rotation.x;
  }
  function updateWhere(text) {
    const el = document.getElementById('where');
    if (el) el.textContent = text;
  }
  function cancelTravel() {
    if (travel?.stairway) return;
    if (travel) {
      travel = null;
      current = '';
      syncAngles();
      updateWhere('环视酒馆');
    }
  }
  function look(y, p = 0) {
    travel = null;
    yaw = y;
    pitch = p;
    apply();
  }
  apply();
  const spotElements = {},
    spotStates = {};
  for (const [id, place] of Object.entries(places)) {
    const b = document.createElement('button');
    b.className = 'spot';
    b.dataset.place = id;
    b.innerHTML =
      '<span class="diamond" aria-hidden="true">◇</span><span>' +
      place.button +
      '</span><span aria-hidden="true">›</span>';
    b.disabled = true;
    b.tabIndex = -1;
    b.onclick = () => moveTo(id);
    document.getElementById('spots').append(b);
    spotElements[id] = b;
    spotStates[id] = { visible: false, occluded: false, candidate: false };
  }
  function moveTo(id) {
    if (!loaded || !places[id] || leaving || travel?.stairway) return;
    const end = new THREE.Vector3(...places[id].p),
      targetCamera = camera.clone();
    targetCamera.position.copy(end);
    targetCamera.lookAt(new THREE.Vector3(...places[id].focus));
    travel = {
      id,
      start: camera.position.clone(),
      end,
      q0: camera.quaternion.clone(),
      q1: targetCamera.quaternion.clone(),
      elapsed: 0,
      duration: Math.min(2.8, 1.15 + camera.position.distanceTo(end) * 0.13),
    };
    updateWhere('前往' + places[id].name.split(' · ')[0] + '…');
  }
  function placeNow(id) {
    current = id;
    travel = null;
    camera.position.fromArray(places[id].p);
    camera.lookAt(new THREE.Vector3(...places[id].focus));
    syncAngles();
    updateWhere(places[id].name);
    // Return navigation sets the camera before the scene and its controls are initialized.
    if (loaded) updateSpots(true);
  }
  function enterCorridor() {
    if (!loaded || leaving || travel || current !== 'stairs') return;
    walkStairs(false);
  }
  function walkStairs(descending) {
    const points = descending
      ? [...TAVERN_STAIRS.route].reverse().concat([TAVERN_STAIRS.approach])
      : TAVERN_STAIRS.route;
    const route = [camera.position.clone(), ...points.map((point) => new THREE.Vector3(...point))];
    travel = {
      stairway: true,
      descending,
      curve: new THREE.CatmullRomCurve3(route, false, 'centripetal'),
      position: new THREE.Vector3(),
      lookAt: new THREE.Vector3(),
      landingDoor: new THREE.Vector3(...TAVERN_STAIRS.landingDoor),
      targetCamera: camera.clone(),
      elapsed: 0,
      duration: descending ? 2.4 : 2.6,
    };
    updateWhere(descending ? '沿楼梯返回酒馆…' : '正在上楼 · 前往二楼走廊…');
  }
  const query = new URLSearchParams(location.search);
  let dailyManaged = false;
  function enterStreet() {
    if (!loaded || leaving || current !== 'streetDoor' || travel) return;
    if (dailyManaged && parent !== window) {
      parent.postMessage({ type: 'daily-outing-door' }, location.origin);
      return;
    }
    leaving = true;
    document.body.classList.add('leaving');
    setTimeout(() => {
      location.href = explorationHref('city-center', query.get('time'));
    }, 380);
  }
  if (query.get('arrival') === '1') {
    camera.position.set(-4.35, 1.6, 1.24);
    camera.lookAt(2.5, 1.45, 1.24);
    syncAngles();
    current = '';
    updateWhere('召唤之门前 · 初到酒馆');
  } else if (query.get('return') === 'gate') {
    camera.position.set(1.14, 1.6, -3.7);
    camera.lookAt(...expandedHallPosition([4.12, 1.25, -0.28]));
    syncAngles();
    current = '';
    updateWhere('副本之门前 · 回到酒馆');
  } else if (query.get('return') === 'corridor') {
    camera.position.fromArray(TAVERN_STAIRS.route.at(-1));
    camera.lookAt(7.92, 3.7, 2.8);
    syncAngles();
    current = 'stairs';
    walkStairs(true);
    updateWhere('二楼平台 · 回到酒馆');
  } else if (query.get('return') === 'street' || query.get('return') === 'city-center') {
    placeNow('streetDoor');
    camera.lookAt(1.4, 1.4, -2);
    syncAngles();
  }
  const pulseMaterials = [],
    animatedLights = [],
    fieldMaterials = [],
    sparks = [];
  function gateMaterial(kind, origin, span) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTint: { value: new THREE.Color('#69cfad') },
        uMix: { value: 0 },
        uRipples: { value: 1 },
        uOrigin: { value: new THREE.Vector2(...origin) },
        uSpan: { value: new THREE.Vector2(...span) },
        uKind: { value: kind },
      },
      vertexShader: `varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.0);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform vec3 uTint;uniform float uMix;uniform float uRipples;uniform float uTime;uniform float uKind;uniform vec2 uOrigin;uniform vec2 uSpan;varying vec3 vWorld;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){vec2 face=uKind<.5?vWorld.xy:vec2(-vWorld.z,vWorld.y);vec2 uv=(face-uOrigin)/uSpan;vec2 cells=floor(uv*uSpan/.04);vec2 q=(cells+.5)*.04/uSpan;float t=uTime*uRipples;vec3 color;
 if(uKind<.5){vec2 d=(q-.5)*vec2(1.0,1.15);float r=length(d);float a=atan(d.y,d.x);float wave=sin(r*40.0-t*1.1+sin(a*3.0+t*.4)*.45);float shine=smoothstep(.25,.9,wave);
 color=mix(vec3(.075,.043,.12),vec3(.48,.27,.72),shine);color+=vec3(.14,.08,.2)*exp(-r*5.0);float mote=step(.989,hash(cells))*pow(max(0.0,sin(t*1.8+hash(cells)*12.0)),8.0);color+=mote*vec3(.7,.5,1.0);
 }else{float band=sin(q.y*24.0-t*1.5+sin(q.x*10.0+t*.3)*.8);color=mix(vec3(.035,.105,.12),vec3(.19,.53,.5),smoothstep(-.7,.85,band));
 float mote=step(.986,hash(cells))*pow(max(0.0,sin(t+hash(cells)*20.0)),6.0);color+=mote*vec3(.4,.8,.7);}
 if(uKind>.5){color=mix(color,uTint*(length(color)*1.4+.06),uMix);}
 gl_FragColor=vec4(color,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>}`,
    });
    fieldMaterials.push(material);
    return material;
  }
  function addSparks(x, y, z, w, h, color, kind) {
    const count = 22,
      m = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.035, 0.035, 0.035),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }),
        count,
      );
    m.frustumCulled = false;
    scene.add(m);
    const seeds = Array.from({ length: count }, (_, i) => ({
      u: (Math.sin(i * 73.1) * 437.1) % 1,
      v: i / count,
      phase: i * 1.31,
    }));
    sparks.push({ m, x, y, z, w, h, kind, seeds });
  }

  let disposed = false;
  const resources = createResourceScope();
  const events = createEventScope();
  events.on(
    document,
    'click',
    () => {
      if (parent !== window) parent.postMessage({ type: 'daily-scene-click' }, location.origin);
    },
    { capture: true },
  );
  const shelfButtons = [];
  let ringDisplay = null;
  let visitors = null;
  function dispose() {
    if (disposed) return;
    disposed = true;
    loading.dispose();
    renderer.setAnimationLoop(null);
    ringDisplay?.dispose();
    visitors?.dispose();
    events.dispose();
    shelfButtons.forEach((shelf) => shelf.button.remove());
    mixer?.stopAllAction();
    if (model) mixer?.uncacheRoot(model);
    resources.object(scene);
    resources.dispose();
    renderer.dispose();
    window.modelReady = false;
    window.assetPreview = null;
  }
  events.on(window, 'pagehide', (event) => {
    if (!event.persisted) dispose();
  });
  try {
    await loading.prepare(TAVERN_MODEL_FILES);
    if (disposed) return { dispose };
    const [gltf, machines] = await Promise.all(
      TAVERN_MODEL_FILES.map(async (file) => {
        const loaded = await loading.gltf(file);
        resources.object(loaded.scene);
        return loaded;
      }),
    );
    model = gltf.scene;
    if (disposed) return { dispose };
    attachTavernSupplies(model, machines.scene);
    const dungeonShader = gateMaterial(0, [0.48, 0.24], [1.32, 2.12]),
      summonShader = gateMaterial(1, [-1.84, 0.2], [1.2, 2.2]);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.name.startsWith('20_Summoning_Field')) {
          o.material = Array.isArray(o.material)
            ? o.material.map(() => summonShader)
            : summonShader;
          o.castShadow = false;
        } else if (o.name.startsWith('21_Dungeon_Field')) {
          o.material = Array.isArray(o.material)
            ? o.material.map(() => dungeonShader)
            : dungeonShader;
          o.castShadow = false;
        } else if (
          o.name.startsWith('20_Summoning_Arrival_Gate') ||
          o.name.startsWith('21_Dungeon_Threshold')
        ) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          o.material = mats.map((m) => {
            if (m.name === 'cyan' || m.name === 'violet') {
              const c = m.clone();
              pulseMaterials.push({
                m: c,
                base: c.emissive.clone(),
                phase: o.name.startsWith('20') ? 1 : 0,
              });
              return c;
            }
            return m;
          });
          if (!Array.isArray(mats) || mats.length === 1) o.material = o.material[0];
        }
      }
      if (o.isLight) {
        o.decay = 2;
        o.castShadow = o.name.includes('Chandelier');
        if (o.castShadow) {
          o.shadow.mapSize.set(1024, 1024);
          o.shadow.bias = -0.0005;
          o.shadow.normalBias = 0.012;
          o.shadow.camera.near = 0.08;
        }
        animatedLights.push({ l: o, base: o.intensity, phase: Math.sin(o.position.x * 3) + 1 });
      }
    });
    scene.add(model);
    visitors = await createSceneVisitors({
      scene,
      camera,
      model,
      sceneId: 'tavern',
      events,
      assets: loading.assets,
    });
    if (disposed) {
      visitors.dispose();
      return { dispose };
    }
    ringDisplay = createRingDisplay(renderer, scene, camera);
    mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach((a) => mixer.clipAction(synchronizeSummonCrystals(a)).play());
    addSparks(1.14, 0.24, -4.5, 1.32, 2.12, '#bb91ea', 0);
    addSparks(-5.44, 0.2, 1.24, 1.2, 2.2, '#7bdace', 1);
    visitors.update();
    await loading.finish(renderer, scene, camera);
    if (disposed) return { dispose };
    parent.postMessage({ type: 'scene-ready', scene: 'tavern' }, location.origin);
    loaded = true;
    window.modelReady = true;
    window.assetPreview = {
      scene,
      camera,
      renderer,
      model,
      places,
      moveTo,
      placeNow,
      look,
      enterCorridor,
      enterStreet,
      fieldMaterials,
      rings: () => ringDisplay.status(),
      visitors: () => visitors.status(),
      getState: () => ({
        rendering: {
          frames: renderedFrames,
          fps: quality.fps,
          pixelRatio: renderer.getPixelRatio(),
          shadows: renderer.shadowMap.enabled,
        },
        current,
        moving: !!travel,
        buttons: Object.entries(spotElements)
          .filter(([, b]) => !b.disabled)
          .map(([id]) => id),
        animations: gltf.animations.map((a) => a.name),
      }),
    };
  } catch (e) {
    if (disposed || e.name === 'AbortError') return { dispose };
    if (!disposed) loading.fail(e);
    dispose();
    return { dispose };
  }
  let drag = null;
  events.on(canvas, 'pointerdown', (e) => {
    if (ringDisplay?.status().active || travel?.stairway || leaving) return;
    cancelTravel();
    drag = {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      id: e.pointerId,
      moved: false,
    };
    canvas.setPointerCapture(e.pointerId);
  });
  events.on(canvas, 'pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) drag.moved = true;
    yaw -= (e.clientX - drag.x) * 0.004;
    pitch = THREE.MathUtils.clamp(pitch - (e.clientY - drag.y) * 0.003, -1.25, 1.25);
    drag.x = e.clientX;
    drag.y = e.clientY;
    apply();
  });
  events.on(canvas, 'pointerup', (event) => {
    const tap = drag && !drag.moved;
    drag = null;
    if (!tap || travel || ringDisplay?.status().active) return;
    const visitor = visitors?.pick(event.clientX, event.clientY);
    if (visitor)
      parent.postMessage(
        { type: 'tavern-talk', place: 'table', characterId: visitor.id },
        location.origin,
      );
  });
  events.on(canvas, 'pointercancel', () => (drag = null));
  events.on(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault();
      camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.025, 48, 95);
      camera.updateProjectionMatrix();
    },
    { passive: false },
  );
  events.on(window, 'keydown', (e) => {
    if (travel?.stairway || leaving) return;
    if (ringDisplay?.status().active) return;
    if (e.key === 'Escape') {
      moveTo('table');
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    cancelTravel();
    if (e.key === 'ArrowLeft') yaw += 0.1;
    if (e.key === 'ArrowRight') yaw -= 0.1;
    if (e.key === 'ArrowUp') pitch = Math.min(1.25, pitch + 0.07);
    if (e.key === 'ArrowDown') pitch = Math.max(-1.25, pitch - 0.07);
    apply();
  });
  const emblem = document.createElement('button');
  emblem.id = 'emblem-open';
  emblem.textContent = '赏鉴纹章戒指';
  emblem.hidden = true;
  document.getElementById('talk-open').before(emblem);
  emblem.onclick = () => {
    if (!emblem.hidden && !travel) ringDisplay?.open();
  };
  events.on(window, 'message', (event) => {
    if (
      event.origin === location.origin &&
      event.source === parent &&
      event.data?.type === 'tavern-emblem-collection'
    )
      ringDisplay?.setCollection(event.data.collection);
  });
  const equipmentExchange = document.createElement('button');
  equipmentExchange.id = 'equipment-exchange-open';
  equipmentExchange.className = 'supply-open';
  equipmentExchange.textContent = '装备兑换台';
  equipmentExchange.hidden = true;
  equipmentExchange.onclick = () => {
    if (!equipmentExchange.hidden && !travel)
      parent.postMessage({ type: 'tavern-equipment-exchange' }, location.origin);
  };
  document.getElementById('talk-open').before(equipmentExchange);
  const vending = document.createElement('button');
  vending.id = 'vending-open';
  vending.className = 'supply-open';
  vending.textContent = '药剂售货机';
  vending.hidden = true;
  vending.onclick = () => {
    if (!vending.hidden && !travel) parent.postMessage({ type: 'tavern-vending' }, location.origin);
  };
  equipmentExchange.after(vending);
  const talk = document.getElementById('talk-open');
  shelfButtons.push(
    ...[{ action: 'archives', label: '图鉴', height: 1.24 }].map((shelf) => {
      const button = document.createElement('button');
      button.id = 'bookshelf-' + shelf.action;
      button.className = 'talk-open bookshelf-shelf';
      button.textContent = shelf.label;
      button.dataset.shelfAction = shelf.action;
      button.hidden = true;
      events.on(button, 'click', () => {
        if (!button.hidden && !travel)
          parent.postMessage({ type: 'tavern-bookshelf', action: shelf.action }, location.origin);
      });
      talk.before(button);
      return { ...shelf, button };
    }),
  );
  talk.onclick = () => {
    if (!talk.hidden && !travel)
      parent.postMessage({ type: 'tavern-talk', place: current }, location.origin);
  };
  const dine = document.createElement('button');
  dine.className = 'talk-open dining-open';
  dine.textContent = '用餐';
  dine.hidden = true;
  talk.after(dine);
  events.on(dine, 'click', () => {
    if (!dine.hidden && !travel)
      parent.postMessage({ type: 'tavern-dining', place: current }, location.origin);
  });
  const enter = document.getElementById('enter');
  enter.onclick = () => {
    if (!enter.hidden && !enter.disabled)
      parent.postMessage({ type: 'enter-dungeon' }, location.origin);
  };
  const summon = document.getElementById('summon-open');
  summon.onclick = () => {
    if (!summon.hidden && !summon.disabled)
      parent.postMessage({ type: 'summon-character' }, location.origin);
  };
  const corridorDoor = document.getElementById('corridor-open');
  corridorDoor.onclick = () => {
    if (!corridorDoor.hidden && !corridorDoor.disabled) enterCorridor();
  };
  const streetDoor = document.getElementById('street-open');
  streetDoor.onclick = () => {
    if (!streetDoor.hidden && !streetDoor.disabled) enterStreet();
  };
  let summonSurge = 0;
  let summonMode = null;
  let choosingSummon = false;
  const summonTint = new THREE.Color('#69cfad');
  events.on(window, 'message', (e) => {
    if (e.origin === location.origin && e.source === parent && e.data?.type === 'daily-managed')
      dailyManaged = e.data.enabled === true;
    if (
      e.origin === location.origin &&
      e.source === parent &&
      e.data?.type === 'tavern-open-ring-gallery'
    )
      ringDisplay?.open();
    if (e.origin === location.origin && e.source === parent && e.data?.type === 'gal-visibility')
      document.body.classList.toggle('gal-covered', e.data.visible === true);
    if (e.origin === location.origin && e.source === parent && e.data?.type === 'summon-mode') {
      summonMode = e.data.mode;
      choosingSummon = e.data.choosing === true;
      summonTint.set(
        { official: '#73e3b5', chaos: '#ba82ef', infinite: '#7ea9ff', npc: '#f3cc70' }[
          summonMode
        ] || '#69cfad',
      );
      summonSurge = 2.5;
    }
    if (e.origin === location.origin && e.data?.type === 'summon-surge') {
      summonSurge = 2.5;
    }
  });
  try {
    document.body.classList.toggle(
      'gal-covered',
      parent.document.body.classList.contains('gal-playing'),
    );
  } catch {
    /* Standalone cross-origin previews do not use the parent application's Gal stage. */
  }
  const projected = new THREE.Vector3(),
    direction = new THREE.Vector3(),
    toward = new THREE.Vector3(),
    ray = new THREE.Raycaster(),
    dummy = new THREE.Object3D();
  let spotTimer = 0,
    summonVisible = null;
  function updateSpots(checkOcclusion = true) {
    const embedded = parent !== window;
    const minTop = embedded ? 62 : 12;
    const maxBottom = innerHeight - (embedded ? (dailyManaged ? 104 : 76) : 12);
    camera.updateMatrixWorld();
    for (const shelf of shelfButtons) {
      shelf.button.hidden = !loaded || !!travel || current !== 'bookshelf';
      if (!shelf.button.hidden) {
        projected.fromArray(expandedHallPosition([5.48, shelf.height, -3.08])).project(camera);
        shelf.button.hidden =
          projected.z < -1 ||
          projected.z > 1 ||
          Math.abs(projected.x) > 1 ||
          Math.abs(projected.y) > 1;
        const y = Math.min(
          Math.max((-projected.y * 0.5 + 0.5) * innerHeight, minTop + 20),
          maxBottom - 20,
        );
        shelf.button.style.left = (projected.x * 0.5 + 0.5) * innerWidth + 'px';
        shelf.button.style.top = y + 'px';
      }
    }
    function projectAction(button, place, anchor) {
      projected.fromArray(anchor).project(camera);
      button.hidden =
        !loaded ||
        !!travel ||
        current !== place ||
        Math.abs(projected.x) > 0.94 ||
        Math.abs(projected.y) > 0.9 ||
        projected.z < -1 ||
        projected.z > 1;
      if (!button.hidden) {
        const y = Math.min(
          Math.max((0.5 - projected.y * 0.5) * innerHeight, minTop + 20),
          maxBottom - 20,
        );
        button.style.left = `${(projected.x * 0.5 + 0.5) * innerWidth}px`;
        button.style.top = `${y}px`;
      }
    }
    projectAction(emblem, 'fate', ringButtonAnchor);
    projectAction(equipmentExchange, 'supplies', [-4.59, 1.48, 4.17]);
    projectAction(vending, 'supplies', [-2.9, 1.48, 4.17]);
    talk.hidden = !loaded || !!travel || !['bar', 'bar2', 'table', 'table2'].includes(current);
    dine.hidden = talk.hidden;
    camera.getWorldDirection(direction);
    function updatePortal(button, id) {
      projected.fromArray(places[id].anchor);
      toward.copy(projected).sub(camera.position).normalize();
      const facing = direction.dot(toward) > 0.55;
      projected.project(camera);
      const visible =
        current === id &&
        !travel &&
        facing &&
        projected.z > -1 &&
        projected.z < 1 &&
        Math.abs(projected.x) < 0.88 &&
        Math.abs(projected.y) < 0.82;
      button.hidden = !visible;
      button.disabled = !visible;
      button.tabIndex = visible ? 0 : -1;
      button.setAttribute('aria-hidden', String(!visible));
      if (visible)
        button.style.transform = `translate3d(${(projected.x * 0.5 + 0.5) * innerWidth}px,${(-projected.y * 0.5 + 0.5) * innerHeight}px,0) translate(-50%,-50%)`;
    }
    updatePortal(enter, 'gate');
    updatePortal(summon, 'summon');
    if (choosingSummon) {
      summon.hidden = true;
      summon.disabled = true;
      summon.tabIndex = -1;
      summon.setAttribute('aria-hidden', 'true');
    }
    updatePortal(corridorDoor, 'stairs');
    updatePortal(streetDoor, 'streetDoor');
    if (summonVisible !== !summon.hidden) {
      summonVisible = !summon.hidden;
      parent.postMessage(
        { type: 'tavern-portal-visibility', summon: summonVisible },
        location.origin,
      );
    }

    for (const [id, p] of Object.entries(places)) {
      const b = spotElements[id],
        state = spotStates[id];
      projected.fromArray(p.anchor);
      toward.copy(projected).sub(camera.position);
      const distance = toward.length();
      toward.normalize();
      projected.project(camera);
      const candidate =
        !travel &&
        id !== current &&
        distance > 0.45 &&
        direction.dot(toward) > (state.visible ? 0.9 : 0.93) &&
        projected.z < 1 &&
        projected.z > -1 &&
        Math.abs(projected.x) < 0.9 &&
        Math.abs(projected.y) < 0.85;
      if (candidate && model && (checkOcclusion || !state.candidate)) {
        ray.set(camera.position, toward);
        ray.far = Math.max(0.1, distance - 0.22);
        state.occluded = ray.intersectObject(model, true).length !== 0;
      }
      // Arrival navigation stays clickable above the table even if a chair intersects its anchor ray.
      const arrivalFate = query.get('return') === 'gate' && current === '' && id === 'fate';
      const visible = candidate && (!state.occluded || arrivalFate);
      state.visible = visible;
      state.candidate = candidate;
      b.classList.toggle('visible', visible);
      b.disabled = !visible;
      b.tabIndex = visible ? 0 : -1;
      b.setAttribute('aria-hidden', visible ? 'false' : 'true');
      b.style.translate = '';
      b.style.transform =
        'translate3d(' +
        (projected.x * 0.5 + 0.5) * innerWidth +
        'px,' +
        (-projected.y * 0.5 + 0.5) * innerHeight +
        'px,0) translate(-50%,-50%)';
    }
    const placed = [];
    const buttons = [
      enter,
      summon,
      corridorDoor,
      streetDoor,
      emblem,
      equipmentExchange,
      vending,
      ...Object.values(spotElements),
    ];
    for (const button of buttons) {
      button.style.translate = '';
      if (button.hidden || button.disabled) continue;
      const box = button.getBoundingClientRect();
      let top = box.top;
      for (const previous of placed) {
        if (
          box.left < previous.right + 12 &&
          box.right > previous.left - 12 &&
          top < previous.bottom + 12 &&
          top + box.height > previous.top - 12
        )
          top = previous.bottom + 12;
      }
      if (top + box.height > maxBottom) top = Math.max(minTop, box.top - box.height - 18);
      if (top < minTop) top = minTop;
      button.style.translate = `0 ${top - box.top}px`;
      placed.push({ left: box.left, right: box.right, top, bottom: top + box.height });
    }
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    updateSpots();
  }
  events.on(window, 'resize', resize);
  resize();
  const clock = new THREE.Clock();
  let elapsed = 0;
  let coveredFrame = false;
  events.on(window, 'resize', () => {
    coveredFrame = false;
  });
  renderer.setAnimationLoop((now) => {
    let covered = false;
    try {
      covered = !!parent.document.querySelector(
        'dialog[open], #generation-progress:not([hidden]),.gal-stage:not([hidden])',
      );
    } catch {
      /* Standalone cross-origin previews render independently. */
    }
    if (!covered) coveredFrame = false;
    if (document.hidden || (covered && coveredFrame)) {
      clock.getDelta();
      return;
    }
    if (!frameBudget.accepts(now)) return;
    const frameDelta = Math.min(clock.getDelta(), 0.15);
    const dt = Math.min(frameDelta, 0.05);
    if (ringDisplay?.render(dt)) {
      if (covered) coveredFrame = true;
      renderedFrames++;
      return;
    }
    elapsed += dt;
    for (const material of fieldMaterials)
      if (material.uniforms.uKind.value > 0.5) {
        material.uniforms.uTint.value.lerp(summonTint, Math.min(1, dt * 5));
        material.uniforms.uMix.value = THREE.MathUtils.damp(
          material.uniforms.uMix.value,
          summonMode ? 1 : 0,
          5,
          dt,
        );
        material.uniforms.uRipples.value = THREE.MathUtils.damp(
          material.uniforms.uRipples.value,
          summonMode === 'chaos' ? 2.5 : summonMode === 'infinite' ? 1.8 : 1,
          5,
          dt,
        );
      }
    if (travel?.stairway) {
      travel.elapsed += frameDelta;
      const progress = Math.min(1, travel.elapsed / travel.duration);
      const eased = progress * progress * (3 - 2 * progress);
      travel.curve.getPointAt(eased, travel.position);
      camera.position.copy(travel.position);
      camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.52, 4.44);
      camera.position.y += Math.sin(progress * Math.PI * 8) * Math.sin(progress * Math.PI) * 0.008;
      travel.lookAt.set(
        7.92,
        camera.position.y + (travel.descending ? -0.32 : 0.15),
        camera.position.z + (travel.descending ? -3 : 3),
      );
      if (!travel.descending)
        travel.lookAt.lerp(travel.landingDoor, THREE.MathUtils.smoothstep(progress, 0.72, 1));
      travel.targetCamera.position.copy(camera.position);
      travel.targetCamera.lookAt(travel.lookAt);
      camera.quaternion.slerp(travel.targetCamera.quaternion, 1 - Math.exp(-frameDelta * 8));
      if (progress === 1) {
        const descending = travel.descending;
        travel = null;
        current = 'stairs';
        syncAngles();
        updateWhere(places.stairs.name);
        if (!descending) {
          leaving = true;
          document.body.classList.add('leaving');
          setTimeout(() => {
            if (!disposed) location.href = './corridor.html';
          }, 380);
        }
      }
    } else if (travel) {
      travel.elapsed += frameDelta;
      const a = Math.min(1, travel.elapsed / travel.duration),
        e = a * a * a * (a * (a * 6 - 15) + 10);
      camera.position.lerpVectors(travel.start, travel.end, e);
      camera.quaternion.slerpQuaternions(travel.q0, travel.q1, e);
      if (a === 1) {
        current = travel.id;
        travel = null;
        syncAngles();
        updateWhere(places[current].name);
      }
    }
    if (mixer) mixer.update(dt);
    visitors?.update();
    if (summonSurge > 0) summonSurge = Math.max(0, summonSurge - dt);
    const surgeBoost = summonSurge > 0 ? 1 + (summonSurge / 2.5) * 3 : 1;
    fieldMaterials.forEach((m) => (m.uniforms.uTime.value = elapsed * (summonSurge > 0 ? 2 : 1)));
    pulseMaterials.forEach(({ m, base, phase }) =>
      m.emissive
        .copy(base)
        .multiplyScalar((0.9 + 0.2 * Math.sin(elapsed * 1.4 + phase)) * surgeBoost),
    );
    animatedLights.forEach(
      ({ l, base, phase }) =>
        (l.intensity =
          base *
          (0.96 +
            0.04 * Math.sin(elapsed * 3.8 + phase) +
            0.018 * Math.sin(elapsed * 8.1 + phase))),
    );
    for (const s of sparks) {
      s.seeds.forEach((seed, i) => {
        const speed = (s.kind ? 0.08 : 0.04) * (summonSurge > 0 ? 3 : 1);
        const v = (seed.v + elapsed * speed) % 1;
        if (s.kind) {
          dummy.position.set(
            s.x + 0.03 * Math.sin(seed.phase + elapsed),
            s.y + v * s.h,
            s.z - (Math.abs(seed.u) - 0.5) * s.w,
          );
        } else {
          dummy.position.set(
            s.x + Math.sin(seed.phase + elapsed * 0.35) * s.w * 0.48,
            s.y + v * s.h,
            s.z + 0.03 * Math.sin(seed.phase + elapsed),
          );
        }
        dummy.scale.setScalar(0.55 + 0.35 * Math.sin(seed.phase + elapsed) ** 2);
        dummy.updateMatrix();
        s.m.setMatrixAt(i, dummy.matrix);
      });
      s.m.instanceMatrix.needsUpdate = true;
    }
    spotTimer += dt;
    const checkOcclusion = spotTimer > 0.12;
    updateSpots(checkOcclusion);
    if (checkOcclusion) spotTimer = 0;
    renderer.render(scene, camera);
    if (covered && loaded) coveredFrame = true;
    renderedFrames++;
  });

  return { dispose };
}

await createTavernView();
