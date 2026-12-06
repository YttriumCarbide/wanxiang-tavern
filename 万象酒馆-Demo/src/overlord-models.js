import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shouldStandOnCard, overlordAssetUrls } from './overlord-registry.js';
import { APEP_ID } from './apep-presentation.js';

export { shouldStandOnCard, overlordAssetUrls };

export function cardModelScale(definition) {
  return definition.boss ? 1.08 : 1;
}

function countSceneTriangles(object) {
  const total = { count: 0 };
  object.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    if (node.geometry.index) {
      total.count += Math.floor(node.geometry.index.count / 3);
    } else if (node.geometry.attributes?.position) {
      total.count += Math.floor(node.geometry.attributes.position.count / 3);
    }
  });
  return total.count;
}

function trackMountMaterials(object, resources) {
  object.traverse((node) => {
    if (!node.isMesh) return;
    const transient = node.parent?.userData?.transientEffect === true;
    node.castShadow = !transient;
    node.receiveShadow = !transient;
    const cloneMat = (mat) => {
      const m = mat.clone();
      m.userData.baseColor = m.color ? m.color.clone() : new THREE.Color('#ffffff');
      m.userData.baseEmission = m.emissive ? m.emissive.clone() : new THREE.Color(0);
      return m;
    };
    node.material = Array.isArray(node.material)
      ? node.material.map(cloneMat)
      : cloneMat(node.material);
  });
  resources.object(object);
}

function createSealRing(colorHex) {
  const ringGroup = new THREE.Group();
  ringGroup.name = 'Overlord_Card_Seal';
  const color = new THREE.Color(colorHex || '#e7cf7a');
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.56, 48),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.004;
  const inner = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.35, 36),
    new THREE.MeshBasicMaterial({
      color: color.clone().lerp(new THREE.Color('#ffffff'), 0.45),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.58,
      toneMapped: false,
    }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.006;
  ringGroup.add(outer, inner);
  return ringGroup;
}

function updateSealRingStage(seal, baseColorHex, stage = 1, id = '') {
  if (!seal) return;
  const s = Math.max(1, Math.min(3, Number(stage) || 1));
  const palette =
    id === APEP_ID && s >= 2
      ? ['#ed6579', '#ffcab1']
      : s >= 3
        ? ['#ff3d6e', '#ffe47a']
        : s === 2
          ? ['#ff9442', '#6bf5a9']
          : [baseColorHex || '#e7cf7a', '#ffffff'];
  const meshes = seal.children || [];
  if (meshes[0]?.material) meshes[0].material.color.set(palette[0]);
  if (meshes[1]?.material) {
    meshes[1].material.color.set(palette[1]);
    if (s === 1 && baseColorHex) {
      meshes[1].material.color.lerp(new THREE.Color('#ffffff'), 0.45);
    }
  }
  seal.scale.setScalar(s >= 3 ? 1.24 : s === 2 ? 1.12 : 1);
}

function createChargeHalo(colorHex) {
  const halo = new THREE.Group();
  halo.name = 'Overlord_Charge_Halo';
  halo.visible = false;
  const primary = new THREE.Color('#ffd96b');
  const secondary = new THREE.Color(colorHex || '#6bf5a9');
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.49, 40),
    new THREE.MeshBasicMaterial({
      color: primary,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.028;
  const inner = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.29, 6),
    new THREE.MeshBasicMaterial({
      color: secondary,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.036;
  halo.add(outer, inner);
  return halo;
}

function makeEulerQuatTrack(times, eulers) {
  const values = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack('.quaternion', times, values);
}

function registerProceduralOverlordClips(mixer, clips) {
  if (!mixer) return;
  if (!clips.Charge_Up) {
    const chargeClip = new THREE.AnimationClip('Charge_Up', 1.85, [
      makeEulerQuatTrack(
        [0, 0.28, 0.65, 1.0, 1.32, 1.62, 1.85],
        [
          [0, 0, 0],
          [0.24, -0.06, 0],
          [-0.18, 0.1, 0.05],
          [-0.22, -0.1, -0.05],
          [-0.25, 0.06, 0.03],
          [-0.14, 0, 0],
          [0, 0, 0],
        ],
      ),
    ]);
    clips.Charge_Up = mixer.clipAction(chargeClip);
  }
  if (!clips.Break_Stagger) {
    const breakClip = new THREE.AnimationClip('Break_Stagger', 1.35, [
      makeEulerQuatTrack(
        [0, 0.16, 0.42, 0.72, 1.05, 1.35],
        [
          [0, 0, 0],
          [-0.36, 0.08, -0.14],
          [-0.26, -0.12, 0.16],
          [0.18, 0.06, -0.08],
          [0.12, 0, 0],
          [0, 0, 0],
        ],
      ),
    ]);
    clips.Break_Stagger = mixer.clipAction(breakClip);
  }
}

const OVERLORD_CLIP_PACE = 1.28;

function resolveClipName(entry, move = {}) {
  if (!entry) return null;
  if ((move.clip === 'Charge_Up' || move.isCharge) && entry.clips.Charge_Up) return 'Charge_Up';
  if (move.clip === 'Break_Stagger' && entry.clips.Break_Stagger) return 'Break_Stagger';
  const explicitClip = typeof move.clip === 'string' && entry.clips[move.clip] ? move.clip : null;
  const candidates = explicitClip
    ? [explicitClip]
    : !move.hasDamage
      ? ['Special_Action', 'Normal_Attack', 'Idle']
      : move.enraged || (move.actionIndex || 0) > 0 || (move.targets?.length || 0) > 1
        ? ['Special_Attack', 'Talon_Rend', 'Normal_Attack', 'Idle']
        : ['Normal_Attack', 'Special_Attack', 'Idle'];
  return candidates.find((name) => Boolean(entry.clips[name])) || null;
}

function syncPatrollerLegs(figure, brokenLegs = []) {
  if (!figure) return 0;
  const brokenSet = new Set(
    (Array.isArray(brokenLegs) ? brokenLegs : [])
      .map((idx) => Number(idx))
      .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < 6),
  );
  for (let i = 0; i < 6; i++) {
    const isBroken = brokenSet.has(i);
    const hipNode = figure.getObjectByName(`Leg_${i}_Hip`);
    if (hipNode) {
      hipNode.visible = !isBroken;
      hipNode.traverse((child) => {
        child.visible = !isBroken;
      });
    }
    for (const part of ['Knee', 'Foot']) {
      const node = figure.getObjectByName(`Leg_${i}_${part}`);
      if (!node) continue;
      if (!node.userData.__baseScale) {
        node.userData.__baseScale = node.scale.clone();
      }
      node.visible = !isBroken;
      node.scale.copy(node.userData.__baseScale);
    }
  }
  return brokenSet.size;
}

function sharkStanceTargetOffsetY(entry) {
  if (!entry || entry.id !== 'firmamentSkyShark') return 0;
  if (entry.casterMotion?.style === 'shark-breach') return 0;
  return entry.sharkStance === 'breached' ? 0.24 : -0.48;
}

function setCardArtworkTint(root, tintHex) {
  const targetColor = new THREE.Color(tintHex);
  root.traverse((node) => {
    if (!node.isMesh || !node.name.endsWith('_Artwork')) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (mat?.userData?.baseColor) {
        mat.userData.baseColor.copy(targetColor);
      }
    }
  });
}

function prepareFigureVisibility(figure, def) {
  const hasAnatomyIndex = def && def.anatomyIndex !== undefined && def.anatomyIndex !== null;
  figure.traverse((node) => {
    if (node.name && node.name.includes('Battle_Card')) {
      node.visible = false;
      return;
    }
    if (hasAnatomyIndex && node.userData?.anatomyIndex !== undefined) {
      node.visible = Number(node.userData.anatomyIndex) === Number(def.anatomyIndex);
    }
  });
}

function isBranchVisible(node, root) {
  for (let cur = node; cur; cur = cur.parent) {
    if (!cur.visible) return false;
    if (cur === root) break;
  }
  return true;
}

function isIgnoredInBounds(node, root) {
  for (let cur = node; cur; cur = cur.parent) {
    if (cur.userData?.ignoreBounds === true) return true;
    if (cur === root) break;
  }
  return false;
}

function measureVisibleBounds(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const itemBox = new THREE.Box3();
  object.traverse((node) => {
    if (
      !node.isMesh ||
      !node.geometry ||
      !isBranchVisible(node, object) ||
      isIgnoredInBounds(node, object)
    ) {
      return;
    }
    node.geometry.computeBoundingBox();
    if (!node.geometry.boundingBox) return;
    itemBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
    box.union(itemBox);
  });
  if (box.isEmpty()) box.setFromObject(object);
  return box;
}

/** Preload and mount 3D sculpted Overlords onto their enemy battle cards. */
export async function createOverlordModels({
  definitions,
  activeDefinitions,
  loading,
  resources,
  reduced,
}) {
  const templates = new Map();
  const uniqueDefs = [];
  const seenModels = new Set();
  for (const def of Object.values(activeDefinitions || definitions || {})) {
    if (!shouldStandOnCard(def) || seenModels.has(def.model)) continue;
    seenModels.add(def.model);
    uniqueDefs.push(def);
  }

  await Promise.all(
    uniqueDefs.map(async (def) => {
      const url = `./assets/${def.model}`;
      try {
        const gltf = loading ? await loading.gltf(url) : await new GLTFLoader().loadAsync(url);
        resources.object(gltf.scene);
        const hasProceduralNode = Boolean(
          gltf.scene?.children?.some(
            (child) =>
              child.userData?.nonVoxel ||
              child.userData?.modelType === 'Articulated procedural creature',
          ),
        );
        templates.set(def.model, {
          scene: gltf.scene,
          animations: Array.isArray(gltf.animations) ? gltf.animations : [],
          triangles: gltf.userData?.triangles || countSceneTriangles(gltf.scene),
          nonVoxel: Boolean(gltf.userData?.nonVoxel || hasProceduralNode),
          battleAssembly: gltf.userData?.battleAssembly,
        });
      } catch {
        // Fallback gracefully if a non-active asset is absent in an isolated partial test fixture.
      }
    }),
  );

  const mounted = new Map();
  let lastNow = 0;

  function unmount(record) {
    const prev = mounted.get(record);
    if (!prev) return;
    if (prev.mixer && prev.onFinished) {
      prev.mixer.removeEventListener('finished', prev.onFinished);
    }
    prev.mixer?.stopAllAction();
    record.root.remove(prev.mount);
    setCardArtworkTint(record.root, '#ffffff');
    mounted.delete(record);
    record.overlordMount = null;
  }

  function sync(enemyRecords, state = null) {
    for (const record of enemyRecords) {
      const def = record.id ? definitions[record.id] : null;
      const tpl = def && shouldStandOnCard(def) ? templates.get(def.model) : null;
      if (!tpl) {
        unmount(record);
        continue;
      }
      const unit = state?.units?.[record.id];
      const unitStage =
        record.id === APEP_ID && unit?.enraged ? 2 : unit?.bossStage || (unit?.enraged ? 2 : 1);
      const isCharging = Boolean(unit?.chargingMove || unit?.breakWindow?.source === 'charge');
      const isBroken = Boolean(unit?.broken);
      const patrollerLegsBroken = Array.isArray(unit?.patrollerLegsBroken)
        ? [...unit.patrollerLegsBroken]
        : [];
      const sharkStance = unit?.sharkStance === 'breached' ? 'breached' : 'submerged';
      const current = mounted.get(record);
      if (current?.id === record.id) {
        if (current.stage !== unitStage) {
          current.stage = unitStage;
          updateSealRingStage(current.seal, current.colorHex, unitStage, record.id);
        }
        current.charging = isCharging;
        current.broken = isBroken;
        current.patrollerLegsBroken = patrollerLegsBroken;
        current.brokenLegCount = syncPatrollerLegs(current.figure, patrollerLegsBroken);
        current.sharkStance = sharkStance;
        continue;
      }
      unmount(record);

      const mount = new THREE.Group();
      mount.name = `Overlord_Mount_${record.id}`;
      // Battle card top surface sits at local y = 0.32 inside Placeholder_Enemy_XX.
      mount.position.set(0, 0.326, 0);

      const figure = tpl.scene.clone(true);
      figure.name = `Overlord_Figure_${record.id}`;
      prepareFigureVisibility(figure, def);
      const assembly = tpl.battleAssembly;
      const assembled =
        assembly &&
        new Set(
          enemyRecords
            .map(({ id }) => definitions[id])
            .filter((part) => part?.model === def.model)
            .map((part) => part.anatomyIndex),
        ).size === assembly.parts;
      if (assembled && def.anatomyIndex !== 0) {
        const halo = figure.getObjectByName('Resonance_Halo');
        if (halo) halo.visible = false;
      }
      const bounds = measureVisibleBounds(figure);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());

      const targetHeight = Number(def.overlordScaleHeight) || (def.overlord ? 3.9 : 2.25);
      const maxFootprintX = Number(def.overlordFootprintX) || (def.overlord ? 4.5 : 2.3);
      const maxFootprintZ = Number(def.overlordFootprintZ) || (def.overlord ? 3.4 : 2.0);
      const scale = assembled
        ? assembly.scale
        : Math.min(
            targetHeight / Math.max(0.01, size.y),
            maxFootprintX / Math.max(0.01, size.x),
            maxFootprintZ / Math.max(0.01, size.z),
          );
      // Each selectable card carries one anatomical part in the same model coordinates.
      const liftY = Number(def.overlordLiftY) || 0;
      const baseY = assembled ? 0.008 : -bounds.min.y * scale + 0.008 + liftY;
      figure.scale.setScalar(scale);
      const baseX = assembled ? -record.goal.x / cardModelScale(def) : -center.x * scale;
      const baseZ = assembled ? 0 : -center.z * scale;
      figure.position.set(baseX, baseY, baseZ);

      const seal = createSealRing(def.color);
      const chargeHalo = createChargeHalo(def.color);
      mount.add(seal, chargeHalo, figure);
      trackMountMaterials(mount, resources);

      const mixer = tpl.animations.length || def.overlord ? new THREE.AnimationMixer(figure) : null;
      const clips = {};
      if (mixer) {
        for (const clip of tpl.animations) {
          clips[clip.name] = mixer.clipAction(clip);
        }
        registerProceduralOverlordClips(mixer, clips);
      }
      const idleAction = clips.Idle || (tpl.animations[0] ? clips[tpl.animations[0].name] : null);
      if (idleAction) {
        idleAction.setLoop(THREE.LoopRepeat, Infinity);
        idleAction.play();
      }

      record.root.add(mount);
      setCardArtworkTint(record.root, '#36444b');

      const brokenLegCount = syncPatrollerLegs(figure, patrollerLegsBroken);
      const initialSharkOffsetY =
        record.id === 'firmamentSkyShark' ? (sharkStance === 'breached' ? 0.24 : -0.48) : 0;
      const entry = {
        id: record.id,
        model: def.model,
        colorHex: def.color,
        stage: unitStage,
        charging: isCharging,
        broken: isBroken,
        patrollerLegsBroken,
        brokenLegCount,
        sharkStance,
        sharkOffsetY: initialSharkOffsetY,
        overlord: Boolean(def.overlord),
        standOnCard: true,
        assembled,
        triangles: tpl.triangles,
        nonVoxel: tpl.nonVoxel,
        height: Number((size.y * scale).toFixed(3)),
        baseScale: scale,
        baseX,
        baseY,
        baseZ,
        mount,
        figure,
        seal,
        chargeHalo,
        mixer,
        clips,
        idleAction,
        activeAction: idleAction,
        playingClip: idleAction ? idleAction.getClip().name : null,
        onFinished: null,
        lunge: null,
        casterMotion: null,
        floating:
          record.id.includes('Cannon') || record.id === 'radiantWyvern' || record.id === APEP_ID,
      };
      updateSealRingStage(seal, def.color, unitStage, record.id);
      if (mixer && idleAction) {
        entry.onFinished = (event) => {
          if (event.action === idleAction) return;
          idleAction.reset();
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.play();
          event.action.crossFadeTo(idleAction, 0.16, true);
          entry.activeAction = idleAction;
          entry.playingClip = idleAction.getClip().name;
        };
        mixer.addEventListener('finished', entry.onFinished);
      }
      mounted.set(record, entry);
      record.overlordMount = entry;
    }
  }

  function actionDurationMs(id, move = {}) {
    const entry = [...mounted.values()].find((item) => item.id === id);
    if (!entry?.mixer) return 0;
    const clipName = resolveClipName(entry, move);
    const action = clipName ? entry.clips[clipName] : entry.idleAction;
    if (!action) return 0;
    const sec = action.getClip()?.duration || 2.2;
    return Math.max(900, Math.round((sec / OVERLORD_CLIP_PACE) * 1000));
  }

  function playAction(id, move = {}) {
    const entry = [...mounted.values()].find((item) => item.id === id);
    if (!entry?.mixer) return 0;
    const clipName = resolveClipName(entry, move);
    const action = clipName ? entry.clips[clipName] : entry.idleAction;
    if (!action) return 0;
    if (move.lunge && !reduced && !entry.assembled) {
      const parentScale = Math.max(0.5, Number(move.lunge.parentScale) || 1);
      entry.lunge = {
        start: performance.now(),
        duration: Math.max(400, Number(move.lunge.durationMs) || 1800),
        dx: (Number(move.lunge.dx) || 0) / parentScale,
        dz: (Number(move.lunge.dz) || 0) / parentScale,
        aoe: Boolean(move.lunge.aoe),
      };
    }
    if (move.casterMotion && !reduced && !entry.assembled) {
      const parentScale = Math.max(0.5, Number(move.casterMotion.parentScale) || 1);
      entry.casterMotion = {
        style: move.casterMotion.style || 'tide-surge',
        start: performance.now(),
        duration: Math.max(600, Number(move.casterMotion.durationMs) || 1600),
        dx: (Number(move.casterMotion.dx) || 0) / parentScale,
        dz: (Number(move.casterMotion.dz) || 0) / parentScale,
        sweepYawFrom: Number.isFinite(move.casterMotion.sweepYawFrom)
          ? Number(move.casterMotion.sweepYawFrom)
          : null,
        sweepYawTo: Number.isFinite(move.casterMotion.sweepYawTo)
          ? Number(move.casterMotion.sweepYawTo)
          : null,
        clipAction: action !== entry.idleAction ? action : null,
      };
    }
    if (action === entry.idleAction) {
      action.reset();
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      entry.activeAction = action;
      entry.playingClip = action.getClip().name;
      return Math.round((action.getClip().duration || 1.6) * 1000);
    }
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = Math.max(0.35, (Number(move.speed) || 1) * OVERLORD_CLIP_PACE);
    action.play();
    if (entry.activeAction && entry.activeAction !== action) {
      entry.activeAction.crossFadeTo(action, 0.09, true);
    }
    entry.activeAction = action;
    entry.playingClip = action.getClip().name;
    return Math.max(
      900,
      Math.round(((action.getClip()?.duration || 2.2) / OVERLORD_CLIP_PACE) * 1000),
    );
  }

  function update(now) {
    if (!mounted.size) {
      lastNow = now;
      return false;
    }
    const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 1 / 60;
    lastNow = now;
    if (reduced) return false;
    const t = now * 0.001;
    let index = 0;
    let hasAnimation = false;
    for (const [record, entry] of mounted.entries()) {
      if (!record.root.visible) continue;
      if (entry.mixer) {
        entry.mixer.update(dt);
        hasAnimation = true;
      }
      for (const piece of entry.fallingLegs || []) {
        const progress = Math.max(0, (now - piece.start) / piece.duration);
        if (progress >= 1) {
          piece.mesh.removeFromParent();
          entry.fallingLegs.delete(piece);
          continue;
        }
        hasAnimation = true;
        piece.mesh.position.copy(piece.origin).addScaledVector(piece.outward, progress * 0.72);
        piece.mesh.position.y += 0.28 * Math.sin(progress * Math.PI) - 0.8 * progress ** 2;
        piece.mesh.rotation.z = piece.startRoll - piece.outward.x * progress * 1.3;
        piece.mesh.scale.copy(piece.scale).multiplyScalar(Math.min(1, (1 - progress) * 3));
      }
      const hover =
        !entry.mixer && entry.floating ? 0.055 + Math.sin(t * 2.1 + index * 1.15) * 0.032 : 0;
      const casterHover =
        entry.id === APEP_ID && !reduced
          ? entry.broken
            ? -0.18
            : (entry.stage >= 3 ? 0.34 : entry.stage === 2 ? 0.2 : 0.08) +
              Math.sin(t * 2.35) * 0.065
          : 0;
      const breathe = entry.mixer ? 1 : 1 + Math.sin(t * 1.8 + index * 1.15) * 0.014;
      entry.figure.scale.set(entry.baseScale, entry.baseScale * breathe, entry.baseScale);
      let lungeX = 0;
      let lungeY = 0;
      let lungeZ = 0;
      let rotX = 0;
      let rotY = 0;
      let rotZ = 0;
      if (entry.lunge) {
        const L = entry.lunge;
        const u = Math.min(1, (now - L.start) / L.duration);
        hasAnimation = true;
        if (u >= 1) {
          entry.lunge = null;
        } else {
          let travel;
          let lift;
          if (u < 0.13) {
            const p = u / 0.13;
            travel = -0.12 * Math.sin(p * Math.PI * 0.5);
            lift = 0.06 * p;
          } else if (u < 0.29) {
            const p = (u - 0.13) / 0.16;
            const accel = p * p * p;
            travel = -0.12 * (1 - accel) + accel;
            lift = Math.sin(p * Math.PI) * (L.aoe ? 1.18 : 0.46) + (1 - p) * 0.06;
          } else if (u < 0.48) {
            travel = 1;
            lift = 0;
          } else {
            const p = (u - 0.48) / 0.52;
            travel = Math.pow(1 - p, 2.3);
            lift = Math.sin(p * Math.PI) * 0.38;
          }
          lungeX = L.dx * travel;
          lungeY = lift;
          lungeZ = L.dz * travel;
          if (!L.aoe && Math.abs(L.dx) > 0.05) {
            const aimWeight =
              u < 0.13
                ? Math.sin((u / 0.13) * Math.PI * 0.5)
                : u < 0.62
                  ? 1
                  : Math.cos(((u - 0.62) / 0.38) * Math.PI * 0.5);
            rotY += Math.atan2(L.dx, Math.max(2.2, L.dz + 1.18)) * 0.72 * aimWeight;
          }
        }
      }
      if (entry.casterMotion) {
        const C = entry.casterMotion;
        const clipSynced =
          C.style === 'shark-breach' ||
          C.style === 'shark-spit' ||
          C.style === 'patroller-stampede' ||
          C.style === 'patroller-laser-aim' ||
          C.style === 'aim-target';
        let u;
        if (clipSynced && C.clipAction) {
          const clipDur = Math.max(0.001, C.clipAction.getClip()?.duration || 1);
          u =
            entry.activeAction !== C.clipAction
              ? 1
              : Math.min(1, Math.max(0, C.clipAction.time / clipDur));
        } else {
          u = Math.min(1, (now - C.start) / C.duration);
        }
        hasAnimation = true;
        if (u >= 1) {
          entry.casterMotion = null;
        } else if (C.style === 'plague-slam' || C.style === 'eclipse-ascend') {
          const peak = C.style === 'eclipse-ascend' ? 1.12 : 0.86;
          if (u < 0.38) {
            const p = u / 0.38;
            const rise = Math.sin(p * Math.PI * 0.5);
            lungeY += peak * rise;
            lungeZ -= 0.18 * rise;
            rotX = -0.15 * rise;
          } else if (u < 0.54) {
            const p = (u - 0.38) / 0.16;
            const snap = p * p;
            lungeY += peak * (1 - snap) - 0.12 * snap;
            lungeX += C.dx * 0.24 * snap;
            lungeZ += C.dz * 0.35 * snap;
            rotX = -0.15 * (1 - snap) + 0.19 * snap;
          } else {
            const p = (u - 0.54) / 0.46;
            const settle = Math.pow(1 - p, 1.8);
            lungeY -= 0.12 * settle;
            lungeX += C.dx * 0.24 * settle;
            lungeZ += C.dz * 0.35 * settle;
            rotX = 0.19 * settle;
          }
        } else if (C.style === 'gaze-advance') {
          const forward =
            u < 0.28
              ? Math.sin((u / 0.28) * Math.PI * 0.5)
              : u < 0.68
                ? 1
                : Math.pow(1 - (u - 0.68) / 0.32, 2);
          lungeX += C.dx * 0.72 * forward;
          lungeY += 0.34 * forward;
          lungeZ += C.dz * 0.85 * forward;
          rotX = 0.16 * forward;
          if (Math.abs(C.dx) > 0.05) {
            rotY = Math.atan2(C.dx, Math.max(2.2, C.dz + 1.6)) * 0.55 * forward;
          }
        } else if (C.style === 'shark-breach') {
          const yaw = Math.atan2(C.dx, C.dz);
          let travel = 0;
          let lift = 0;
          let aim;
          if (u < 0.13) {
            const p = u / 0.13;
            aim = Math.sin(p * Math.PI * 0.5);
          } else if (u < 0.45) {
            const p = (u - 0.13) / 0.32;
            const ease = p * p * (3 - 2 * p);
            travel = ease;
            lift = Math.sin(p * Math.PI) * 1.25;
            aim = 1;
          } else if (u < 0.72) {
            // Stay right on our hero card through the entire plunge splash (0.43..0.66) and submerge;
            // Shark_Root stays flush at floor height while Shark_Body_Pivot dives nose-first into ground.
            const p = (u - 0.45) / 0.27;
            travel = 1 + 0.04 * Math.sin(p * Math.PI * 0.5);
            lift = 0;
            aim = 1;
          } else {
            // Body is completely hidden (scale ~ 0) between 0.67..0.76 -> snap straight back to home card
            // so the shark re-emerges cleanly out of its own card slot!
            travel = 0;
            lift = 0;
            aim = 0;
          }
          lungeX += C.dx * travel;
          lungeY += lift;
          lungeZ += C.dz * travel;
          rotY = yaw * aim;
        } else if (C.style === 'shark-spit') {
          const yawMid = Math.atan2(C.dx, C.dz);
          const yawFrom = C.sweepYawFrom ?? yawMid - 0.55;
          const yawTo = C.sweepYawTo ?? yawMid + 0.55;
          if (u < 0.34) {
            const p = u / 0.34;
            const ease = p * p * (3 - 2 * p);
            rotY = yawFrom * ease;
          } else if (u < 0.78) {
            const p = (u - 0.34) / 0.44;
            const ease = p * p * (3 - 2 * p);
            rotY = yawFrom + (yawTo - yawFrom) * ease;
          } else {
            const p = (u - 0.78) / 0.22;
            const ease = p * p * (3 - 2 * p);
            rotY = yawTo * (1 - ease);
          }
          const kick = u > 0.34 && u < 0.78 ? Math.sin(((u - 0.34) / 0.44) * Math.PI) : 0;
          lungeZ -= 0.22 * kick;
        } else if (C.style === 'patroller-stampede') {
          const parentScale = Math.max(0.5, Number(record.restScale) || 1.08);
          const bottomExitZ = 18.8 / parentScale;
          const topSpawnZ = -13.6 / parentScale;
          const topSpawnY = 5.4 / parentScale;
          const yaw = Math.atan2(C.dx, Math.max(2.5, C.dz));
          if (u < 0.13) {
            // Rear back slightly with front legs raised before charging down-screen
            const p = u / 0.13;
            const ease = Math.sin(p * Math.PI * 0.5);
            lungeZ -= (0.65 / parentScale) * ease;
            lungeY += (0.14 / parentScale) * ease;
            rotY = yaw * ease;
          } else if (u < 0.38) {
            // Charge straight into our hero target card while keeping feet grounded
            const p = (u - 0.13) / 0.25;
            const accel = p * p * (2.2 - 1.2 * p);
            lungeX += C.dx * accel;
            lungeZ += -(0.65 / parentScale) * (1 - accel) + C.dz * accel;
            lungeY += (0.06 / parentScale) * Math.abs(Math.sin(p * Math.PI * 4));
            rotY = yaw;
          } else if (u < 0.62) {
            // Keep trampling right past our front line all the way off the bottom edge of the screen
            const p = (u - 0.38) / 0.24;
            const rush = p * (1.35 - 0.35 * p);
            lungeX += C.dx * (1 + 0.32 * rush);
            lungeZ += C.dz + (bottomExitZ - C.dz) * rush;
            lungeY += (0.06 / parentScale) * Math.abs(Math.sin(p * Math.PI * 4));
            rotY = yaw * (1 - 0.35 * p);
          } else if (u < 0.65) {
            // Off-screen wrap from bottom exit to straight above top center
            lungeX = 0;
            lungeY = topSpawnY + 3.6;
            lungeZ = topSpawnZ - 3.0;
          } else if (u < 0.89) {
            // Scuttle back into view straight from the top center onto its home card
            const p = (u - 0.65) / 0.24;
            const ease = 1 - Math.pow(1 - p, 2.25);
            lungeX = 0;
            lungeZ += topSpawnZ * (1 - ease);
            lungeY += topSpawnY * Math.pow(1 - p, 2.4);
            rotX = 0.08 * (1 - ease);
          }
        } else if (C.style === 'patroller-laser-aim' || C.style === 'aim-target') {
          const aimYaw =
            Math.atan2(C.dx, Math.max(2.5, C.dz)) *
            (C.style === 'patroller-laser-aim' ? 0.72 : 0.62);
          const weight =
            u < 0.14
              ? Math.sin((u / 0.14) * Math.PI * 0.5)
              : u < 0.86
                ? 1
                : Math.cos(((u - 0.86) / 0.14) * Math.PI * 0.5);
          rotY = aimYaw * weight;
        } else if (C.style === 'shell-coil') {
          const arc = Math.sin(u * Math.PI);
          lungeY += 0.36 * arc;
          rotY = Math.sin(u * Math.PI * 2) * 0.14;
        } else {
          const arc = Math.sin(u * Math.PI);
          const sweep = Math.sin(u * Math.PI * 2);
          lungeX += sweep * 0.34 + C.dx * 0.38 * arc;
          lungeY += 0.48 * arc;
          lungeZ += C.dz * 0.46 * arc;
          rotZ = -sweep * 0.1;
          rotX = 0.08 * arc;
        }
      }
      const vibe = entry.broken
        ? 0.032
        : entry.charging
          ? 0.018
          : entry.overlord && entry.stage >= 3
            ? 0.025
            : 0;
      const staggerY = entry.broken ? -0.16 : 0;
      if (vibe) lungeX += Math.sin(t * 37) * vibe;
      if (entry.overlord && (entry.stage >= 2 || entry.charging || entry.broken)) {
        const pulseRate = entry.charging ? 9 : entry.stage >= 3 ? 7 : 4;
        const pulseAmp = entry.broken
          ? 0.08
          : entry.charging
            ? 0.42
            : entry.stage >= 3
              ? 0.34
              : 0.16;
        const pulse = (0.5 + 0.5 * Math.sin(t * pulseRate)) * pulseAmp;
        const tintHex =
          entry.id === APEP_ID
            ? 0xff4975
            : entry.broken
              ? 0xff5442
              : entry.charging
                ? 0xffd25a
                : entry.stage >= 3
                  ? 0xff4568
                  : 0xe89c3c;
        entry.figure.traverse((node) => {
          if (!node.isMesh || node.name.includes('Battle_Card')) return;
          for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
            if (mat?.emissive && mat.userData?.baseEmission) {
              mat.emissive
                .copy(mat.userData.baseEmission)
                .add(new THREE.Color(tintHex).multiplyScalar(pulse));
            }
          }
        });
      }
      if (entry.chargeHalo) {
        const haloActive = Boolean(entry.charging && !entry.broken);
        entry.chargeHalo.visible = haloActive;
        if (haloActive) {
          hasAnimation = true;
          const haloPulse = 1 + Math.sin(t * 8) * 0.09;
          entry.chargeHalo.scale.setScalar(haloPulse);
          entry.chargeHalo.rotation.y = -t * 2.6;
        }
      }
      const legDropY = entry.id === 'reliclightPatroller' ? -0.12 * (entry.brokenLegCount || 0) : 0;
      if (entry.id === 'firmamentSkyShark') {
        const targetSharkOffsetY = sharkStanceTargetOffsetY(entry);
        const blend = Math.min(1, dt * 7.5);
        entry.sharkOffsetY += (targetSharkOffsetY - entry.sharkOffsetY) * blend;
        if (Math.abs(targetSharkOffsetY - entry.sharkOffsetY) > 0.002) {
          hasAnimation = true;
        } else {
          entry.sharkOffsetY = targetSharkOffsetY;
        }
      } else {
        entry.sharkOffsetY = 0;
      }
      entry.figure.position.set(
        entry.baseX + lungeX,
        entry.baseY + hover + casterHover + lungeY + staggerY + legDropY + entry.sharkOffsetY,
        entry.baseZ + lungeZ,
      );
      if (entry.casterMotion || entry.lunge || entry.id === APEP_ID) {
        entry.figure.rotation.set(
          rotX,
          (!entry.mixer ? Math.sin(t * 0.9 + index * 1.15) * 0.06 : 0) + rotY,
          rotZ,
        );
      } else if (!entry.mixer) {
        entry.figure.rotation.set(0, Math.sin(t * 0.9 + index * 1.15) * 0.06, 0);
      } else {
        entry.figure.rotation.set(0, 0, 0);
      }
      const sealRate = entry.broken
        ? 0.2
        : entry.charging
          ? 4.8
          : entry.stage >= 3
            ? 4.0
            : entry.stage === 2
              ? 2.4
              : 1.0;
      entry.seal.rotation.y = t * 0.45 * sealRate * (index % 2 ? -1 : 1);
      index++;
    }
    return hasAnimation;
  }

  function playBreak(id) {
    const entry = [...mounted.values()].find((item) => item.id === id);
    if (!entry) return 0;
    entry.broken = true;
    entry.charging = false;
    if (entry.chargeHalo) entry.chargeHalo.visible = false;
    return playAction(id, { clip: 'Break_Stagger', hasDamage: false });
  }

  function breakPatrollerLeg(legIndex, brokenLegs, delay, speed) {
    const entry = [...mounted.values()].find((item) => item.id === 'reliclightPatroller');
    if (!entry) return null;
    const hip = entry.figure.getObjectByName(`Leg_${legIndex}_Hip`);
    const joint = hip?.getObjectByName(`Leg_${legIndex}_Knee`) || hip;
    const point = joint?.getWorldPosition(new THREE.Vector3());
    if (hip && !reduced) {
      // Share the original geometry and materials, while the snapshot falls independently of the rig.
      const mesh = hip.clone(true);
      mesh.name = `Patroller_Falling_Leg_${legIndex}`;
      mesh.traverse((node) => {
        node.visible = true;
      });
      hip.parent.add(mesh);
      entry.mount.attach(mesh);
      const outward = new THREE.Vector3(mesh.position.x, 0, mesh.position.z).normalize();
      entry.fallingLegs ||= new Set();
      entry.fallingLegs.add({
        mesh,
        origin: mesh.position.clone(),
        scale: mesh.scale.clone(),
        outward,
        startRoll: mesh.rotation.z,
        start: performance.now() + delay / speed,
        duration: 520 / speed,
      });
    }
    syncPatrollerLegsById('reliclightPatroller', brokenLegs);
    return point;
  }

  function syncPatrollerLegsById(id, brokenLegs = []) {
    const entry = [...mounted.values()].find((item) => item.id === id);
    if (!entry) return 0;
    entry.patrollerLegsBroken = Array.isArray(brokenLegs) ? [...brokenLegs] : [];
    entry.brokenLegCount = syncPatrollerLegs(entry.figure, entry.patrollerLegsBroken);
    return entry.brokenLegCount;
  }

  function setSharkStance(id, stance) {
    const entry = [...mounted.values()].find((item) => item.id === id);
    if (!entry) return null;
    entry.sharkStance = stance === 'breached' ? 'breached' : 'submerged';
    return entry.sharkStance;
  }

  function status() {
    const tmp = new THREE.Vector3();
    return {
      loadedModels: [...templates.keys()],
      mounted: [...mounted.entries()].map(([record, entry]) => {
        record.root.updateMatrixWorld(true);
        entry.figure.getWorldPosition(tmp);
        return {
          id: entry.id,
          model: entry.model,
          overlord: entry.overlord,
          standOnCard: entry.standOnCard,
          nonVoxel: entry.nonVoxel,
          triangles: entry.triangles,
          height: entry.height,
          animations: Object.keys(entry.clips || {}),
          playingClip: entry.playingClip,
          visible: record.root.visible,
          cardY: Number(record.root.position.y.toFixed(3)),
          mountLocalY: Number(entry.mount.position.y.toFixed(3)),
          worldY: Number(tmp.y.toFixed(3)),
        };
      }),
    };
  }

  return {
    sync,
    actionDurationMs,
    playAction,
    playBreak,
    breakPatrollerLeg,
    syncPatrollerLegs: syncPatrollerLegsById,
    setSharkStance,
    update,
    status,
  };
}
