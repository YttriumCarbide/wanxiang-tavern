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
    targetModel.traverse((node) => {
      if (!node.name.startsWith('Motion_')) return;
      const size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
      const axis =
        node.name === 'Motion_Mill_Core' ||
        node.name === 'Motion_Quarry_Rift_Crystal' ||
        node.name === 'Motion_Market_Weathervane' ||
        node.name === 'Motion_Wilderness_Weathervane' ||
        node.name === 'Motion_BlackMarket_Pulley' ||
        node.name === 'Motion_Clocktower_Bench_Gear' ||
        node.name === 'Motion_Belfry_Carillon_Halo'
          ? 'y'
          : node.name === 'Motion_Clocktower_Gear_B'
            ? 'x'
            : node.name === 'Motion_Quarry_Crane_Load' ||
                node.name === 'Motion_Market_Signboard' ||
                node.name === 'Motion_BlackMarket_Cage' ||
                node.name === 'Motion_Clocktower_Gear_A' ||
                node.name === 'Motion_Clocktower_Pendulum' ||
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
      mechanisms.push({ node, home: node.position.clone(), phase: mechanisms.length * 0.79, axis });
    });
  }
  bindMechanisms(model);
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
  let disposed = false;
  function update(now) {
    if (disposed || document.hidden) return false;
    const time = reduced ? 0 : now * 0.001;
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
        node.rotation.z = time * 0.42 + phase;
      } else if (node.name === 'Motion_Clocktower_Gear_B') {
        node.rotation.x = -time * 0.52 + phase;
      } else if (node.name === 'Motion_Clocktower_Pendulum') {
        node.rotation.z = Math.sin(time * 1.35 + phase) * 0.26;
      } else if (node.name === 'Motion_Clocktower_Bench_Gear') {
        node.rotation.y = time * 0.65 + phase;
      } else if (node.name === 'Motion_Belfry_Astrolabe') {
        node.rotation.z = time * 0.44 + phase;
        node.rotation.y = Math.sin(time * 0.7 + phase) * 0.16;
      } else if (node.name === 'Motion_Belfry_Great_Bell') {
        node.rotation.z = Math.sin(time * 0.95 + phase) * 0.14;
      } else if (node.name === 'Motion_Belfry_Carillon_Halo') {
        node.rotation.y = -time * 0.58 + phase;
        node.position.y = home.y + Math.sin(time * 1.65 + phase) * 0.14;
      } else if (node.name === 'Motion_Belfry_Weight_L' || node.name === 'Motion_Belfry_Weight_R') {
        const dir = node.name.endsWith('_R') ? -1 : 1;
        node.rotation.z = Math.sin(time * 1.05 + phase) * 0.085 * dir;
        node.position.y = home.y + Math.sin(time * 1.45 + phase) * 0.22 * dir;
      } else if (node.name.startsWith('Motion_Firmament_Halo_')) {
        const dir = node.name.endsWith('_R') ? -1 : 1;
        node.rotation.z = time * 0.36 * dir + phase;
        node.position.y = home.y + Math.sin(time * 1.15 + phase) * 0.05;
      } else node.rotation.y = time * (node.name.startsWith('Motion_Gear') ? 0.23 : 0.12) + phase;
    }
    water.forEach((mesh, index) => {
      const phase = (time * 0.23 + index * 0.19) % 1;
      mesh.scale.setScalar(0.1 + phase * 0.85);
      mesh.material.opacity = (1 - phase) * 0.14;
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
  }
  return {
    update,
    setEnvironment,
    select(slot) {
      selectedSlot = slot;
    },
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
      group.removeFromParent();
    },
  };
}
