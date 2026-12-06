import * as THREE from 'three';
import { BIOMES } from './content/biomes.js';
import { REGIONS } from './content/regions.js';

/** Decorative motion owns no battle state, damage, timers or extra animation loop. */
export function createSceneAmbience(scene, initialModel, initialMap, resources, reduced) {
  let model = initialModel;
  let map = initialMap;
  let biomeKey = BIOMES[map] ? map : REGIONS[map]?.biome || 'ruins';
  let theme = BIOMES[biomeKey] || BIOMES.ruins;
  const group = new THREE.Group();
  group.name = 'Living_Environment';
  scene.add(group);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const insectBody = new THREE.MeshStandardMaterial({
    color: biomeKey === 'frost' ? '#557e8a' : '#6c795c',
    roughness: 0.8,
  });
  const insectLeg = new THREE.MeshStandardMaterial({ color: '#283d40' });
  const eye = new THREE.MeshBasicMaterial({ color: theme.accent });
  const insects = [];
  function piece(parent, material, position, size) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    parent.add(mesh);
    return mesh;
  }
  const bugCount = ['mill', 'ruins', 'forest', 'frost', 'forge', 'tide'].includes(biomeKey) ? 8 : 0;
  for (let i = 0; i < bugCount; i++) {
    const bug = new THREE.Group();
    bug.name = `Border_Beetle_${i}`;
    piece(bug, insectBody, [0, 0.065, 0], [0.15, 0.09, 0.21]);
    piece(bug, insectBody, [0, 0.045, 0.14], [0.1, 0.07, 0.09]);
    for (const x of [-0.035, 0.035]) piece(bug, eye, [x, 0.075, 0.183], [0.025, 0.018, 0.02]);
    const legs = [];
    for (const side of [-1, 1])
      for (const z of [-0.07, 0, 0.07])
        legs.push(piece(bug, insectLeg, [side * 0.11, 0.025, z], [0.11, 0.035, 0.03]));
    group.add(bug);
    insects.push({ bug, legs, side: i % 2 ? 1 : -1, phase: i * 1.37 });
  }
  const dust = new THREE.InstancedMesh(
    cube,
    new THREE.MeshBasicMaterial({
      color: theme.mote,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    84,
  );
  dust.name = 'Atmospheric_Voxel_Motes';
  dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dust.frustumCulled = false;
  group.add(dust);
  const dummy = new THREE.Object3D();
  const mechanisms = [];
  if (map === 'xianxia') {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: '#bad5d4',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      roughness: 1,
    });
    for (let i = 0; i < 16; i++) {
      const cloud = new THREE.Mesh(geometry, material);
      cloud.name = 'Peripheral_Cloud_' + i;
      cloud.position.set(
        (i % 2 ? 1 : -1) * (8.8 + (i % 3) * 0.7),
        -1.15 - (i % 4) * 0.12,
        -7 + Math.floor(i / 2) * 1.9,
      );
      cloud.scale.set(2.3, 0.32, 1.4);
      group.add(cloud);
    }
  }
  function bindMechanisms(targetModel) {
    mechanisms.length = 0;
    const phaseByName = new Map();
    targetModel.traverse((node) => {
      if (!node.name.startsWith('Motion_')) return;
      const size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
      const axis =
        node.name === 'Motion_Mill_Core' ||
        node.name === 'Motion_Quarry_Rift_Crystal' ||
        node.name === 'Motion_Market_Weathervane' ||
        node.name === 'Motion_Wilderness_Weathervane' ||
        node.name === 'Motion_BlackMarket_Pulley' ||
        node.name === 'Motion_Clocktower_Gear_A' ||
        node.name === 'Motion_Clocktower_Gear_B' ||
        node.name === 'Motion_Clocktower_Pendulum' ||
        node.name === 'Motion_Clocktower_Bench_Gear' ||
        node.name === 'Motion_Clocktower_Bench_Gear_B' ||
        node.name === 'Motion_Clocktower_West_Halo' ||
        node.name === 'Motion_Belfry_Carillon_Halo' ||
        node.name === 'Motion_Dial_Minute_Hand' ||
        node.name === 'Motion_Dial_Hour_Hand' ||
        node.name.startsWith('Motion_Carillon_Pipe_')
          ? 'y'
          : node.name === 'Motion_Quarry_Crane_Load' ||
              node.name === 'Motion_Market_Signboard' ||
              node.name === 'Motion_BlackMarket_Cage' ||
              node.name === 'Motion_Belfry_Astrolabe' ||
              node.name === 'Motion_Belfry_Great_Bell' ||
              node.name === 'Motion_Belfry_Weight_L' ||
              node.name === 'Motion_Belfry_Weight_R' ||
              node.name === 'Motion_Firmament_Halo_C' ||
              node.name === 'Motion_Firmament_Halo_L' ||
              node.name === 'Motion_Firmament_Halo_R'
            ? 'z'
            : size.x <= size.y && size.x <= size.z
              ? 'x'
              : size.z <= size.y && size.z <= size.x
                ? 'z'
                : 'y';
      if (!phaseByName.has(node.name)) phaseByName.set(node.name, phaseByName.size * 0.79);
      mechanisms.push({
        node,
        home: node.position.clone(),
        phase: phaseByName.get(node.name),
        axis,
      });
    });
  }
  bindMechanisms(model);
  const clocktowerFx = (() => {
    const fxGroup = new THREE.Group();
    fxGroup.name = 'Clocktower_Light_FX';
    group.add(fxGroup);

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 64;
    glowCanvas.height = 64;
    const ctx = glowCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255, 240, 175, 0.72)');
      grad.addColorStop(0.42, 'rgba(255, 218, 118, 0.24)');
      grad.addColorStop(1, 'rgba(255, 210, 100, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    const glowGeo = new THREE.PlaneGeometry(1, 1);
    const glowDefs = [
      { pos: [0, 0.132, 0], size: 2.9, base: 0.18, radiant: 0.34, radiantOnly: false },
      { pos: [-9.5, 0.54, -0.45], size: 4.2, base: 0.16, radiant: 0.34, radiantOnly: false },
      { pos: [8.8, 0.67, 2.55], size: 3.8, base: 0.0, radiant: 0.36, radiantOnly: true },
    ];
    const glows = glowDefs.map((def, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffe494',
        transparent: true,
        opacity: def.base,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(glowGeo, mat);
      mesh.position.set(...def.pos);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(def.size, def.size, 1);
      fxGroup.add(mesh);
      return { mesh, mat, def, phase: idx * 2.1 };
    });

    const pulseGeo = new THREE.RingGeometry(0.94, 1.0, 48);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#f5d272',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dialPulse = new THREE.Mesh(pulseGeo, pulseMat);
    dialPulse.position.set(0, 0.136, 0);
    dialPulse.rotation.x = -Math.PI / 2;
    fxGroup.add(dialPulse);

    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffefad',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparks = new THREE.InstancedMesh(cube, sparkMat, 48);
    sparks.name = 'Clocktower_Golden_Sparks';
    sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sparks.frustumCulled = false;
    fxGroup.add(sparks);

    const lightDefs = [
      { pos: [0, 1.9, 0], base: 0.9, radiant: 2.2, dist: 5.5 },
      { pos: [-9.5, 2.2, -0.45], base: 0.9, radiant: 2.4, dist: 5.8 },
      { pos: [8.9, 2.5, 1.8], base: 0.6, radiant: 2.6, dist: 6.2 },
    ];
    const lights = lightDefs.map((def, idx) => {
      const light = new THREE.PointLight('#ffd97a', def.base, def.dist, 1.7);
      light.position.set(...def.pos);
      fxGroup.add(light);
      return { light, def, phase: idx * 1.9 };
    });

    let active = false;
    let radiant = false;
    function syncBiome(nextKey) {
      active = nextKey === 'clocktower-gallery' || nextKey === 'clocktower-radiant';
      radiant = nextKey === 'clocktower-radiant';
      fxGroup.visible = active;
      if (!active) return;
      const glowColor = radiant ? '#ffea9c' : '#d2bd84';
      const sparkColor = radiant ? '#fff2b0' : '#e6cf90';
      const lightColor = radiant ? '#ffdc78' : '#d4b878';
      for (const g of glows) {
        g.mat.color.set(glowColor);
        g.mesh.visible = !g.def.radiantOnly || radiant;
      }
      pulseMat.color.set(radiant ? '#ffe38a' : '#ccb476');
      sparkMat.color.set(sparkColor);
      sparkMat.opacity = radiant ? 0.78 : 0.42;
      for (const l of lights) l.light.color.set(lightColor);
    }
    syncBiome(biomeKey);

    function updateFx(time) {
      if (!active) return;
      for (const { mesh, mat, def, phase } of glows) {
        if (!mesh.visible) continue;
        const target = radiant ? def.radiant : def.base;
        const breathe = 0.8 + Math.sin(time * 1.45 + phase) * 0.2;
        mat.opacity = target * breathe;
        const s = def.size * (0.96 + Math.sin(time * 1.2 + phase) * 0.04);
        mesh.scale.set(s, s, 1);
      }
      const cycle = (time * (radiant ? 0.32 : 0.18)) % 1;
      dialPulse.scale.setScalar(0.42 + cycle * 0.92);
      pulseMat.opacity = Math.sin(cycle * Math.PI) * (radiant ? 0.24 : 0.11);

      const anchors = [
        [-9.5, 0.75, -0.45, 1.75],
        [8.8, 0.85, 2.45, 1.85],
        [9.35, 1.15, -0.59, 1.45],
        [0, 0.22, 0, 1.15],
      ];
      for (let i = 0; i < sparks.count; i++) {
        const [ax, ay, az, spread] = anchors[i % anchors.length];
        const p = i * 1.61803;
        const rise = (((time * (radiant ? 0.44 : 0.24) + i * 0.13) % 1) + 1) % 1;
        const angle = p + time * (radiant ? 0.65 : 0.32);
        const rad = (0.3 + ((i * 0.37) % 1) * spread) * (1 - rise * 0.22);
        dummy.position.set(
          ax + Math.cos(angle) * rad,
          ay + rise * (radiant ? 2.8 : 1.9),
          az + Math.sin(angle) * rad,
        );
        const twinkle = Math.sin(rise * Math.PI) * (0.65 + 0.35 * Math.sin(time * 5.0 + p));
        const s = (radiant ? 0.052 : 0.036) * twinkle;
        dummy.scale.set(s, s * 1.5, s);
        dummy.rotation.set(time * 1.1 + p, time * 0.85, p);
        dummy.updateMatrix();
        sparks.setMatrixAt(i, dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
      for (const { light, def, phase } of lights) {
        const base = radiant ? def.radiant : def.base;
        light.intensity = base * (0.82 + Math.sin(time * 1.75 + phase) * 0.18);
      }
    }
    return {
      syncBiome,
      update: updateFx,
      dispose() {
        glowTex.dispose();
        glowGeo.dispose();
        pulseGeo.dispose();
      },
    };
  })();
  const water = [];
  if (map === 'tide' || map === 'firmament-cascade') {
    const geometry = new THREE.RingGeometry(0.85, 1, 40);
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: '#a2e2d5',
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(i % 2 ? 8.3 : -8.3, 0.045, -6 + Math.floor(i / 2) * 2.4);
      group.add(mesh);
      water.push(mesh);
    }
  }
  const sigils = [];
  const ring = new THREE.RingGeometry(0.75, 0.78, 36);
  for (let slot = 0; slot < 3; slot++) {
    const mesh = new THREE.Mesh(
      ring,
      new THREE.MeshBasicMaterial({
        color: '#b7ead9',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    mesh.position.set([-3.014, 0, 3.014][slot], 0.285, 2.345);
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);
    sigils.push(mesh);
  }
  let selectedSlot = -1;
  let sharkStance = 'submerged';
  let disposed = false;
  let lastUpdateNow = null;
  let mechanismPhase = 0;
  let clocktowerSpeed = 1;
  let clocktowerTargetSpeed = 1;
  let clocktowerRewindTimer = 0;
  let clocktowerDialHand = null;
  let clocktowerDialCurrentHand = null;

  function isClocktowerMechanism(name) {
    return (
      name.startsWith('Motion_Clocktower_') ||
      name.startsWith('Motion_Belfry_') ||
      name.startsWith('Motion_Carillon_') ||
      name === 'Motion_Dial_Minute_Hand' ||
      name === 'Motion_Dial_Hour_Hand'
    );
  }

  function setClocktowerMechanismState({ hand, mode, phase } = {}) {
    if (typeof hand === 'number' && Number.isFinite(hand)) {
      clocktowerDialHand = Math.max(0, Math.min(12, hand));
      if (clocktowerDialCurrentHand === null) clocktowerDialCurrentHand = clocktowerDialHand;
    }
    const stageNum = Math.max(
      1,
      Math.min(3, Number(phase) || (biomeKey === 'clocktower-radiant' ? 2 : 1)),
    );
    if (mode === 'halted') {
      clocktowerRewindTimer = 0.45;
      clocktowerSpeed = -1.2;
      clocktowerTargetSpeed = 0;
    } else {
      clocktowerRewindTimer = 0;
      clocktowerTargetSpeed = stageNum >= 3 ? 2.3 : stageNum === 2 ? 1.5 : 1.0;
      if (clocktowerSpeed <= 0) clocktowerSpeed = clocktowerTargetSpeed;
    }
  }

  function update(now) {
    if (disposed || document.hidden) return false;
    const rawDt =
      lastUpdateNow === null ? 1 / 60 : Math.max(0, Math.min(0.1, (now - lastUpdateNow) * 0.001));
    lastUpdateNow = now;
    const dt = reduced ? 0 : rawDt;
    const time = reduced ? 0 : now * 0.001;
    if (clocktowerRewindTimer > 0 && dt > 0) {
      clocktowerRewindTimer = Math.max(0, clocktowerRewindTimer - dt);
      clocktowerSpeed = -1.2;
    } else if (dt > 0) {
      clocktowerSpeed += (clocktowerTargetSpeed - clocktowerSpeed) * Math.min(1, dt * 8);
    }
    mechanismPhase += dt * clocktowerSpeed;
    if (clocktowerDialHand !== null) {
      if (clocktowerDialCurrentHand === null) clocktowerDialCurrentHand = clocktowerDialHand;
      const blend = reduced ? 1 : Math.min(1, rawDt * 10);
      clocktowerDialCurrentHand += (clocktowerDialHand - clocktowerDialCurrentHand) * blend;
    }
    for (let i = 0; i < dust.count; i++) {
      const side = i % 2 ? 1 : -1;
      const phase = i * 2.39996;
      const x = side * (6.65 + (i % 9) * 0.31) + Math.sin(time * 0.25 + phase) * 0.24;
      const fall = theme.mood === 'snow';
      const y = 0.22 + ((((i * 0.173 + time * (fall ? -0.24 : 0.13)) % 2.3) + 2.3) % 2.3);
      dummy.position.set(x, y, -7 + ((i * 0.73) % 14) + Math.sin(time * 0.2 + phase) * 0.2);
      const size = (theme.mood === 'ember' ? 0.025 : 0.018) + (i % 4) * 0.009;
      dummy.scale.set(size, theme.mood === 'snow' ? size * 0.5 : size, size);
      dummy.rotation.set(time * 0.15 + phase, 0, phase);
      dummy.updateMatrix();
      dust.setMatrixAt(i, dummy.matrix);
    }
    dust.instanceMatrix.needsUpdate = true;
    for (const { bug, legs, side, phase } of insects) {
      const t = time * 0.11 + phase;
      bug.position.set(side * (6.9 + Math.sin(t * 0.6) * 0.34), 0.12, Math.sin(t) * 6.7);
      bug.rotation.y =
        Math.cos(t) > 0 ? Math.sin(t * 0.6) * 0.12 : Math.PI + Math.sin(t * 0.6) * 0.12;
      legs.forEach((leg, index) => {
        leg.rotation.y = Math.sin(time * 16 + phase + index * 2) * 0.5;
      });
    }
    for (const { node, home, phase, axis } of mechanisms) {
      const mTime = isClocktowerMechanism(node.name) ? mechanismPhase : time;
      if (node.name.startsWith('Motion_Minecart'))
        node.position.z = home.z + Math.sin(time * 0.2 + phase) * 1.7;
      else if (node.name.startsWith('Motion_Piston'))
        node.position.y = home.y + Math.pow((Math.sin(time * 1.8 + phase) + 1) * 0.5, 2) * 0.33;
      else if (node.name === 'Motion_Mill_Waterwheel') node.rotation[axis] = time * 0.28 + phase;
      else if (node.name === 'Motion_Mill_Gear_A' || node.name === 'Motion_Mill_Gear_B') {
        const dir = node.name.endsWith('_B') ? -1 : 1;
        node.rotation[axis] = time * 0.42 * dir + phase;
      } else if (node.name === 'Motion_Mill_Core') {
        node.rotation.y = time * 0.48 + phase;
        node.position.y = home.y + Math.sin(time * 1.6 + phase) * 0.08;
      } else if (node.name === 'Motion_Quarry_Rift_Crystal') {
        node.rotation.y = time * 0.42 + phase;
        node.position.y = home.y + Math.sin(time * 1.5 + phase) * 0.09;
      } else if (node.name === 'Motion_Quarry_Crane_Load') {
        node.rotation.z = Math.sin(time * 0.75 + phase) * 0.055;
      } else if (node.name === 'Motion_Market_Weathervane') {
        node.rotation.y = time * 0.35 + phase;
      } else if (node.name === 'Motion_Market_Signboard') {
        node.rotation.z = Math.sin(time * 1.1 + phase) * 0.08;
        node.rotation.y = Math.sin(time * 0.85 + phase) * 0.05;
      } else if (node.name === 'Motion_BlackMarket_Cage') {
        node.rotation.z = Math.sin(time * 0.95 + phase) * 0.07;
        node.position.y = home.y + Math.sin(time * 1.3 + phase) * 0.04;
      } else if (node.name === 'Motion_BlackMarket_Pulley') {
        node.rotation.y = time * 0.32 + phase;
      } else if (node.name === 'Motion_Wilderness_Weathervane') {
        node.rotation.y = Math.sin(time * 0.65 + phase) * 0.72 + time * 0.14;
      } else if (node.name === 'Motion_Wilderness_Banner') {
        node.rotation.y = Math.sin(time * 2.1 + phase) * 0.24;
        node.rotation.z = Math.sin(time * 1.45 + phase) * 0.05;
      } else if (node.name === 'Motion_Clocktower_Gear_A') {
        node.rotation.y = mTime * 0.56;
      } else if (node.name === 'Motion_Clocktower_Gear_B') {
        node.rotation.y = mTime * 0.56;
      } else if (node.name === 'Motion_Clocktower_Pendulum') {
        node.rotation.y = -mTime * ((0.56 * 16) / 12) + Math.PI / 12;
      } else if (node.name === 'Motion_Clocktower_Bench_Gear') {
        node.rotation.y = mTime * 0.72;
      } else if (node.name === 'Motion_Clocktower_Bench_Gear_B') {
        node.rotation.y = -mTime * 0.72 + Math.PI / 12;
      } else if (node.name === 'Motion_Clocktower_West_Halo') {
        node.rotation.y = mTime * 0.62 + phase;
        node.position.y = home.y + Math.sin(mTime * 1.55 + phase) * 0.14;
      } else if (node.name === 'Motion_Belfry_Astrolabe') {
        node.rotation.z = mTime * (biomeKey === 'clocktower-radiant' ? 0.68 : 0.44) + phase;
        node.rotation.y = Math.sin(mTime * 0.8 + phase) * 0.18;
        if (biomeKey === 'clocktower-radiant') {
          node.position.y = home.y + Math.sin(mTime * 1.4 + phase) * 0.08;
        }
      } else if (node.name === 'Motion_Belfry_Great_Bell') {
        node.rotation.z = Math.sin(mTime * 1.25 + phase) * 0.38;
      } else if (node.name === 'Motion_Belfry_Carillon_Halo') {
        node.rotation.y = -mTime * 0.68 + phase;
        node.position.y = home.y + Math.sin(mTime * 1.7 + phase) * 0.16;
      } else if (node.name.startsWith('Motion_Carillon_Pipe_')) {
        const idx = Number(node.name.slice('Motion_Carillon_Pipe_'.length)) || 0;
        const wave = Math.sin(mTime * 2.35 - idx * 0.65);
        node.position.y = home.y + (wave * 0.5 + 0.5) * 0.46;
        node.rotation.y = Math.sin(mTime * 1.15 + idx * 0.55) * 0.06;
      } else if (node.name === 'Motion_Dial_Minute_Hand') {
        node.rotation.y =
          clocktowerDialCurrentHand !== null
            ? -(clocktowerDialCurrentHand / 12) * Math.PI * 2
            : -mTime * (biomeKey === 'clocktower-radiant' ? 0.46 : 0.22);
      } else if (node.name === 'Motion_Dial_Hour_Hand') {
        node.rotation.y =
          clocktowerDialCurrentHand !== null
            ? -((clocktowerDialCurrentHand % 12) / 12) * Math.PI * 2
            : -mTime * (biomeKey === 'clocktower-radiant' ? 0.08 : 0.035);
      } else if (node.name === 'Motion_Belfry_Weight_L' || node.name === 'Motion_Belfry_Weight_R') {
        const dir = node.name.endsWith('_R') ? -1 : 1;
        node.rotation.z = Math.sin(mTime * 1.15 + phase) * 0.13 * dir;
        node.position.y = home.y + Math.sin(mTime * 1.55 + phase) * 0.28 * dir;
      } else if (node.name.startsWith('Motion_Firmament_Halo_')) {
        const dir = node.name.endsWith('_R') ? -1 : 1;
        node.rotation.z = time * 0.36 * dir + phase;
        node.position.y = home.y + Math.sin(time * 1.15 + phase) * 0.05;
      } else node.rotation.y = time * (node.name.startsWith('Motion_Gear') ? 0.23 : 0.12) + phase;
    }
    clocktowerFx.update(time);
    water.forEach((mesh, index) => {
      const breached = sharkStance === 'breached';
      const rippleSpeed = breached ? 0.42 : 0.23;
      const baseScale = breached ? 0.14 : 0.1;
      const spanScale = breached ? 1.15 : 0.85;
      const peakOpacity = breached ? 0.22 : 0.14;
      const phase = (time * rippleSpeed + index * 0.19) % 1;
      mesh.scale.setScalar(baseScale + phase * spanScale);
      mesh.material.opacity = (1 - phase) * peakOpacity;
    });
    sigils.forEach((mesh, slot) => {
      mesh.material.opacity = slot === selectedSlot ? 0.27 + Math.sin(time * 2.4) * 0.08 : 0;
    });
    return !reduced;
  }
  resources.object(group);
  function setEnvironment(nextModel, nextMap) {
    model = nextModel;
    map = nextMap;
    biomeKey = BIOMES[map] ? map : REGIONS[map]?.biome || 'ruins';
    theme = BIOMES[biomeKey] || BIOMES.ruins;
    dust.material.color.set(theme.mote);
    eye.color.set(theme.accent);
    bindMechanisms(model);
    clocktowerFx.syncBiome(biomeKey);
  }
  return {
    update,
    setEnvironment,
    select(slot) {
      selectedSlot = slot;
    },
    setSharkStance(stance) {
      sharkStance = stance === 'breached' ? 'breached' : 'submerged';
    },
    setClocktowerMechanismState,
    stats: () => ({
      landmarks: model.children
        .filter((node) => !node.name.startsWith('Placeholder_'))
        .map((node) => node.name),
      map,
      insects: insects.length,
      motes: dust.count,
      mechanisms: mechanisms.map((item) => item.node.name),
      mechanismPoses: mechanisms.map(({ node }) => ({
        name: node.name,
        position: node.position.toArray(),
        rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
      })),
      ripples: water.length,
      reduced,
    }),
    dispose() {
      disposed = true;
      clocktowerFx.dispose();
      group.removeFromParent();
    },
  };
}
