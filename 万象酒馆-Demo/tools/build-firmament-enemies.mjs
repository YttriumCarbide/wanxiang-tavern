import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { FIRMAMENT_ENEMIES, FIRMAMENT_BOSSES } from '../src/content/firmament-adversaries.js';
import { renderVoxelEnemyPortrait } from './voxel-enemy-art.mjs';

const marble = '#eef5f8';
const stone = '#c7d8e0';
const deepBlue = '#1d5d7e';
const midBlue = '#3693b8';
const aqua = '#67cde2';
const foam = '#d8f7ff';
const ice = '#a8eef7';
const gold = '#e5be63';
const brass = '#b7893e';
const glow = '#c8ffff';
const sunGlow = '#ffe99d';

const sides = [-1, 1];

function geometry() {
  const blocks = [];
  function box(group, [x, y, z], [w, h, d], color) {
    blocks.push({ group, x, y: y - h / 2, z, w, d, h, color });
  }
  function tier(group, [x, y, z], [w, h, d], color) {
    box(group, [x, y + h / 2, z], [w, h, d], color);
  }
  function stack(group, [x, base, z], layers) {
    let y = base;
    for (const [w, h, d, color] of layers) {
      tier(group, [x, y, z], [w, h, d], color);
      y += h;
    }
  }
  function link(group, start, end, width, color) {
    const delta = end.map((value, axis) => value - start[axis]);
    const stride = Math.max(...delta.map(Math.abs));
    const axis = delta.findIndex((value) => Math.abs(value) === stride);
    const steps = Math.max(1, Math.ceil(stride / width));
    const size = [width, width, width];
    size[axis] = Math.max(width / 2, stride / steps);
    for (let step = 0; step < steps; step++) {
      const position = start.map((value, index) => value + (delta[index] * (step + 0.5)) / steps);
      box(group, position, size, color);
    }
  }
  function ring(group, center, radius, width, color, axis = 'x') {
    const steps = Math.max(12, Math.ceil((radius * 18) / width));
    const seen = new Set();
    for (let step = 0; step < steps; step++) {
      const a = (2 * Math.PI * step) / steps;
      const u = Math.round((Math.cos(a) * radius) / width);
      const v = Math.round((Math.sin(a) * radius) / width);
      const key = `${u},${v}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const pos =
        axis === 'x'
          ? [center[0], center[1] + u * width, center[2] + v * width]
          : axis === 'y'
            ? [center[0] + u * width, center[1], center[2] + v * width]
            : [center[0] + u * width, center[1] + v * width, center[2]];
      box(group, pos, [width, width, width], color);
    }
  }
  return { blocks, box, tier, stack, link, ring };
}

function waterRipple(g, radius = 1.15, y = 0.08) {
  g.ring('Ripple_Base', [0, y, 0], radius, 0.14, aqua, 'y');
  g.ring('Ripple_Foam', [0, y + 0.05, 0], radius * 0.68, 0.11, foam, 'y');
}

function rippleFin(g) {
  waterRipple(g, 1.0, 0.08);
  // Arched leaping carp body
  const spine = [
    [0.95, 1.65, 0, 0.72, 0.72, 0.68, midBlue],
    [0.45, 2.05, 0, 0.85, 0.92, 0.78, aqua],
    [-0.15, 2.12, 0, 0.82, 0.88, 0.72, midBlue],
    [-0.72, 1.82, 0, 0.66, 0.68, 0.56, deepBlue],
    [-1.18, 1.38, 0, 0.48, 0.52, 0.4, aqua],
  ];
  for (const [x, y, z, w, h, d, c] of spine) g.box('Carp_Body', [x, y, z], [w, h, d], c);
  g.box('Carp_Belly', [0.35, 1.68, 0], [1.1, 0.28, 0.62], foam);
  g.box('Carp_Snout', [1.34, 1.48, 0], [0.44, 0.42, 0.46], marble);
  for (const s of sides) {
    g.box('Light_Eye', [1.12, 1.72, s * 0.34], [0.16, 0.16, 0.09], sunGlow);
    g.link('Carp_Whisker', [1.32, 1.42, s * 0.24], [1.62, 1.05, s * 0.55], 0.09, gold);
    g.box('Carp_Pectoral', [0.42, 1.52, s * 0.56], [0.56, 0.18, 0.46], ice);
  }
  // Dorsal fin with gold spine
  g.box('Carp_Dorsal', [0.05, 2.72, 0], [1.12, 0.46, 0.14], foam);
  g.box('Carp_Dorsal_Trim', [0.08, 2.94, 0], [0.95, 0.14, 0.18], gold);
  // Forked tail fin
  g.box('Carp_Tail', [-1.52, 1.56, 0], [0.58, 0.44, 0.16], ice);
  g.box('Carp_Tail', [-1.54, 0.96, 0], [0.54, 0.42, 0.16], aqua);
}

function coralCrab(g) {
  waterRipple(g, 1.25, 0.07);
  // Stepped marble carapace
  g.stack(
    'Crab_Shell',
    [0, 0.55, 0],
    [
      [1.62, 0.32, 1.88, stone],
      [1.46, 0.38, 1.68, marble],
      [1.12, 0.28, 1.32, aqua],
      [0.72, 0.18, 0.88, gold],
    ],
  );
  // Gold crest & eyes
  for (const s of sides) {
    g.box('Crab_EyeStalk', [0.82, 1.24, s * 0.38], [0.18, 0.36, 0.18], marble);
    g.box('Light_Eye', [0.92, 1.42, s * 0.38], [0.16, 0.16, 0.16], sunGlow);
    // 3 legs per side
    for (let i = 0; i < 3; i++) {
      const z = s * (0.85 + i * 0.12);
      const x = -0.58 + i * 0.48;
      g.link('Crab_Leg', [x, 0.72, s * 0.85], [x - 0.08, 0.46, z + s * 0.46], 0.18, deepBlue);
      g.link(
        'Crab_Leg',
        [x - 0.08, 0.46, z + s * 0.46],
        [x - 0.1, 0.08, z + s * 0.58],
        0.16,
        stone,
      );
    }
    // Heavy marble weir pincers
    g.link('Crab_Arm', [0.68, 0.78, s * 0.76], [1.18, 0.96, s * 1.02], 0.24, midBlue);
    g.box('Crab_Claw', [1.46, 1.08, s * 0.96], [0.64, 0.46, 0.52], marble);
    g.box('Crab_Claw_Trim', [1.52, 1.32, s * 0.96], [0.56, 0.12, 0.44], gold);
    g.box('Crab_Claw_Jaw', [1.56, 0.78, s * 0.86], [0.46, 0.2, 0.28], deepBlue);
  }
}

function gildedEel(g) {
  waterRipple(g, 1.15, 0.08);
  const segs = [
    [-0.95, 0.45, -0.55, 0.48],
    [-0.78, 0.92, -0.32, 0.54],
    [-0.45, 1.42, 0.18, 0.58],
    [-0.08, 1.92, 0.42, 0.6],
    [0.32, 2.38, 0.16, 0.62],
    [0.72, 2.66, -0.04, 0.58],
    [1.14, 2.52, 0.0, 0.52],
  ];
  segs.forEach(([x, y, z, s], i) => {
    g.box('Eel_Body', [x, y, z], [s * 1.15, s, s], i % 2 ? midBlue : deepBlue);
    g.box('Eel_Stripe', [x, y + s * 0.48, z], [s * 0.7, 0.12, s * 0.35], i % 2 ? gold : glow);
  });
  g.box('Eel_Jaw', [1.38, 2.26, 0], [0.46, 0.22, 0.38], marble);
  for (const s of sides) {
    g.box('Light_Eye', [1.18, 2.66, s * 0.26], [0.16, 0.16, 0.1], sunGlow);
    g.box('Eel_Fin', [0.58, 2.74, s * 0.46], [0.44, 0.36, 0.12], ice);
  }
  g.ring('Light_Arc', [0.35, 1.85, 0], 0.88, 0.1, glow, 'y');
}

function skyGull(g) {
  // Hovering white gull with aqua-gold wingtips
  g.box('Gull_Torso', [0.12, 2.12, 0], [1.18, 0.54, 0.62], marble);
  g.box('Gull_Breast', [0.58, 2.02, 0], [0.54, 0.46, 0.52], foam);
  g.box('Gull_Head', [0.88, 2.52, 0], [0.54, 0.48, 0.46], marble);
  g.box('Gull_Beak', [1.32, 2.46, 0], [0.52, 0.18, 0.18], gold);
  g.box('Gull_Tail', [-0.76, 2.18, 0], [0.78, 0.14, 0.58], stone);
  g.box('Gull_Tail_Tip', [-1.14, 2.22, 0], [0.24, 0.12, 0.64], midBlue);
  for (const s of sides) {
    g.box('Light_Eye', [0.98, 2.58, s * 0.24], [0.14, 0.14, 0.08], deepBlue);
    g.link('Gull_Wing_Inner', [0.15, 2.34, s * 0.34], [0.02, 2.74, s * 1.18], 0.24, marble);
    g.link('Gull_Wing_Outer', [0.02, 2.74, s * 1.18], [-0.24, 2.44, s * 1.86], 0.2, aqua);
    g.box('Gull_Wing_Gold', [-0.26, 2.44, s * 1.94], [0.32, 0.12, 0.26], gold);
    g.box('Gull_Foot', [-0.08, 1.66, s * 0.22], [0.28, 0.24, 0.14], brass);
  }
}

function mistRay(g) {
  waterRipple(g, 1.05, 0.12);
  // Wide translucent manta gliding in mist
  g.box('Ray_Core', [0.18, 1.88, 0], [1.28, 0.38, 0.92], aqua);
  g.box('Ray_Ridge', [0.12, 2.12, 0], [1.14, 0.18, 0.36], marble);
  g.box('Ray_GoldSpine', [0.08, 2.24, 0], [0.92, 0.1, 0.16], gold);
  for (const s of sides) {
    g.box('Ray_Wing_Mid', [0.04, 1.92, s * 0.88], [1.06, 0.22, 0.88], ice);
    g.box('Ray_Wing_Tip', [-0.18, 2.04, s * 1.58], [0.76, 0.14, 0.62], foam);
    g.box('Ray_Horn', [0.96, 1.94, s * 0.34], [0.42, 0.16, 0.16], midBlue);
    g.box('Light_Eye', [0.76, 2.02, s * 0.42], [0.14, 0.12, 0.1], sunGlow);
  }
  g.link('Ray_Tail', [-0.46, 1.82, 0], [-1.72, 1.24, 0], 0.14, midBlue);
  g.box('Light_TailOrb', [-1.76, 1.22, 0], [0.24, 0.24, 0.24], glow);
}

function haloSwallow(g) {
  // Sleek cyan swallow framed by golden ring
  g.ring('Light_Halo', [-0.18, 2.18, 0], 0.96, 0.11, gold, 'x');
  g.box('Swallow_Body', [0.18, 2.16, 0], [1.06, 0.42, 0.46], midBlue);
  g.box('Swallow_Belly', [0.26, 1.94, 0], [0.84, 0.16, 0.38], foam);
  g.box('Swallow_Head', [0.82, 2.34, 0], [0.42, 0.38, 0.38], aqua);
  g.box('Swallow_Beak', [1.16, 2.32, 0], [0.34, 0.12, 0.12], gold);
  for (const s of sides) {
    g.box('Light_Eye', [0.88, 2.38, s * 0.2], [0.12, 0.12, 0.08], sunGlow);
    g.link('Swallow_Wing', [0.18, 2.26, s * 0.24], [-0.36, 2.86, s * 1.56], 0.2, aqua);
    g.link('Swallow_TailFork', [-0.34, 2.08, s * 0.14], [-1.36, 1.72, s * 0.56], 0.13, deepBlue);
  }
}

function foamSprite(g) {
  waterRipple(g, 1.0, 0.08);
  // Water droplet elemental with golden dew core
  g.stack(
    'Sprite_Body',
    [0, 0.68, 0],
    [
      [0.64, 0.28, 0.64, aqua],
      [1.04, 0.44, 1.04, ice],
      [1.24, 0.58, 1.24, aqua],
      [0.98, 0.42, 0.98, foam],
      [0.54, 0.34, 0.54, ice],
      [0.24, 0.26, 0.24, foam],
    ],
  );
  g.box('Light_DewCore', [0.46, 1.68, 0], [0.36, 0.42, 0.42], sunGlow);
  g.ring('Sprite_Collar', [0, 1.72, 0], 0.88, 0.11, gold, 'y');
  for (const s of sides) {
    g.box('Sprite_Droplet', [0.18, 1.58, s * 0.96], [0.32, 0.44, 0.32], foam);
    g.box('Light_Eye', [0.64, 2.08, s * 0.24], [0.14, 0.18, 0.14], deepBlue);
  }
}

function galeWisp(g) {
  // Swirl cloud-wind elemental with tilted gold bands
  const tiers = [
    [0, 0.42, 0, 0.38, 0.24, foam],
    [0.12, 0.78, 0.08, 0.62, 0.28, ice],
    [-0.08, 1.22, -0.06, 0.94, 0.34, aqua],
    [0.06, 1.72, 0.04, 1.18, 0.42, foam],
    [0, 2.28, 0, 0.96, 0.44, marble],
    [0, 2.74, 0, 0.56, 0.28, ice],
  ];
  for (const [x, y, z, w, h, c] of tiers) g.box('Wisp_Swirl', [x, y, z], [w, h, w], c);
  g.ring('Light_GaleRing', [0, 1.64, 0], 0.98, 0.11, gold, 'y');
  g.ring('Light_GaleRingTop', [0, 2.38, 0], 0.74, 0.1, glow, 'y');
  for (const s of sides) {
    g.box('Light_Eye', [0.54, 2.28, s * 0.24], [0.14, 0.2, 0.14], sunGlow);
    g.link('Wisp_Ribbon', [0, 1.9, s * 0.62], [-0.45, 2.65, s * 1.12], 0.14, aqua);
  }
}

function tideLancer(g) {
  waterRipple(g, 1.35, 0.08);
  // Upright swordfish-armored warrior with water trident
  for (const s of sides) {
    g.stack(
      'Lancer_Leg',
      [0, 0.18, s * 0.42],
      [
        [0.44, 0.28, 0.44, deepBlue],
        [0.36, 0.72, 0.36, stone],
        [0.42, 0.58, 0.42, midBlue],
      ],
    );
  }
  g.stack(
    'Lancer_Torso',
    [0, 1.74, 0],
    [
      [0.86, 0.44, 1.06, deepBlue],
      [1.04, 0.96, 1.26, marble],
      [0.92, 0.32, 1.14, gold],
    ],
  );
  // Swordfish helm & crest
  g.box('Lancer_Head', [0.12, 3.74, 0], [0.76, 0.68, 0.72], midBlue);
  g.box('Lancer_Rostrum', [0.88, 3.84, 0], [0.96, 0.2, 0.2], marble);
  g.box('Lancer_Crest', [-0.28, 4.18, 0], [0.64, 0.58, 0.16], aqua);
  g.box('Lancer_CrestTrim', [-0.24, 4.44, 0], [0.54, 0.14, 0.18], gold);
  for (const s of sides) {
    g.box('Light_Eye', [0.48, 3.76, s * 0.32], [0.16, 0.14, 0.1], sunGlow);
    g.box('Lancer_Pauldron', [0.04, 3.22, s * 0.86], [0.68, 0.46, 0.56], marble);
    g.box('Lancer_PauldronTrim', [0.04, 3.46, s * 0.86], [0.62, 0.12, 0.48], gold);
    g.link('Lancer_Arm', [0.06, 2.96, s * 0.86], [0.56, 2.38, s * 0.92], 0.26, midBlue);
  }
  // Water trident held on right side
  g.link('Lancer_Halberd', [0.64, 0.42, 1.06], [0.64, 4.46, 1.06], 0.16, brass);
  g.box('Light_TridentCross', [0.64, 4.18, 1.06], [0.22, 0.18, 0.96], gold);
  g.box('Light_TridentTip', [0.64, 4.78, 1.06], [0.2, 0.86, 0.2], glow);
  for (const s of sides) {
    g.box('Light_TridentProng', [0.64, 4.56, 1.06 + s * 0.42], [0.16, 0.64, 0.16], ice);
  }
}

function abyssNautilus(g) {
  waterRipple(g, 1.4, 0.08);
  // Spiral porcelain-gold floating nautilus shell
  g.ring('Nautilus_ShellOuter', [-0.24, 2.48, 0], 1.18, 0.42, marble, 'x');
  g.ring('Nautilus_ShellMid', [-0.14, 2.52, 0], 0.72, 0.34, stone, 'x');
  g.ring('Nautilus_GoldSpiral', [-0.16, 2.5, 0], 1.02, 0.14, gold, 'x');
  g.box('Nautilus_Core', [-0.12, 2.52, 0], [0.54, 0.64, 0.96], midBlue);
  // Head hood emerging forward
  g.box('Nautilus_Hood', [0.84, 2.38, 0], [0.86, 0.72, 0.88], deepBlue);
  g.box('Nautilus_Cap', [0.86, 2.8, 0], [0.94, 0.22, 0.94], marble);
  for (const s of sides) {
    g.box('Light_Eye', [1.18, 2.42, s * 0.38], [0.18, 0.2, 0.14], sunGlow);
  }
  // Six dangling water-pearl tentacles
  for (let i = 0; i < 6; i++) {
    const z = (i - 2.5) * 0.32;
    const x = 0.88 + (i % 2) * 0.22;
    g.link(
      'Nautilus_Tentacle',
      [x, 1.98, z],
      [x + 0.16, 0.68 + (i % 2) * 0.22, z * 1.15],
      0.16,
      aqua,
    );
    g.box('Light_Pearl', [x + 0.16, 0.56 + (i % 2) * 0.22, z * 1.15], [0.22, 0.22, 0.22], glow);
  }
}

function tempestHeron(g) {
  waterRipple(g, 1.3, 0.08);
  // Tall noble heron with huge cloud-sail wings
  for (const s of sides) {
    g.link('Heron_Leg', [-0.08, 0.16, s * 0.34], [0.06, 1.62, s * 0.3], 0.16, brass);
    g.box('Heron_Claw', [0.14, 0.12, s * 0.34], [0.48, 0.12, 0.26], gold);
  }
  g.box('Heron_Body', [0.06, 2.08, 0], [1.24, 0.78, 0.82], marble);
  g.box('Heron_Breast', [0.58, 2.02, 0], [0.56, 0.68, 0.68], foam);
  g.link('Heron_Neck', [0.46, 2.44, 0], [0.86, 3.68, 0], 0.26, marble);
  g.box('Heron_Head', [0.96, 3.86, 0], [0.58, 0.44, 0.44], marble);
  g.box('Heron_Plume', [0.52, 4.02, 0], [0.68, 0.18, 0.16], aqua);
  g.box('Heron_Beak', [1.66, 3.82, 0], [0.98, 0.16, 0.16], gold);
  for (const s of sides) {
    g.box('Light_Eye', [1.08, 3.92, s * 0.22], [0.14, 0.14, 0.08], sunGlow);
    g.link('Heron_WingMain', [0.04, 2.38, s * 0.44], [-0.24, 3.48, s * 1.88], 0.3, marble);
    g.link('Heron_WingFeather', [-0.24, 3.48, s * 1.88], [-0.56, 2.52, s * 2.34], 0.24, aqua);
    g.box('Heron_WingTrim', [-0.26, 3.58, s * 1.88], [0.24, 0.14, 0.86], gold);
  }
}

function cascadeGolem(g) {
  waterRipple(g, 1.5, 0.08);
  // Floating marble slabs bound by waterfall torso & gold rings
  g.box('Golem_WaterCore', [0, 2.08, 0], [0.92, 2.68, 0.92], aqua);
  g.box('Light_CoreHeart', [0.36, 2.52, 0], [0.48, 0.56, 0.56], glow);
  g.ring('Golem_Halo', [0, 2.52, 0], 1.18, 0.14, gold, 'y');
  g.box('Golem_Chest', [0.04, 2.86, 0], [1.28, 0.76, 1.46], marble);
  g.box('Golem_Head', [0.18, 3.74, 0], [0.76, 0.62, 0.78], marble);
  g.box('Golem_Crown', [0.18, 4.12, 0], [0.64, 0.18, 0.64], gold);
  for (const s of sides) {
    g.box('Light_Eye', [0.58, 3.76, s * 0.22], [0.12, 0.16, 0.16], sunGlow);
    // Floating shoulder blocks & waterfall fists
    g.box('Golem_Shoulder', [0.02, 3.12, s * 1.24], [0.74, 0.64, 0.72], stone);
    g.box('Golem_ArmStream', [0.18, 2.28, s * 1.38], [0.46, 1.12, 0.46], ice);
    g.box('Golem_Fist', [0.34, 1.42, s * 1.38], [0.78, 0.74, 0.74], marble);
    g.box('Golem_FistTrim', [0.34, 1.82, s * 1.38], [0.66, 0.12, 0.66], gold);
  }
}

function leviathanSerpent(g) {
  waterRipple(g, 1.85, 0.08);
  // Coiled rising azure-gold waterfall dragon-serpent
  const coils = [
    [-1.18, 0.52, -0.78, 0.76],
    [-0.42, 0.62, -1.12, 0.82],
    [0.54, 0.72, -0.82, 0.86],
    [1.02, 0.96, 0.12, 0.88],
    [0.52, 1.48, 0.88, 0.86],
    [-0.36, 2.08, 0.76, 0.84],
    [-0.64, 2.74, 0.08, 0.82],
    [-0.18, 3.44, -0.14, 0.84],
    [0.46, 4.02, 0.0, 0.88],
  ];
  coils.forEach(([x, y, z, s], i) => {
    g.box('Serpent_Body', [x, y, z], [s * 1.15, s, s], i % 2 ? midBlue : deepBlue);
    g.box('Serpent_Fin', [x - 0.12, y + s * 0.56, z], [s * 0.56, 0.28, 0.18], i % 2 ? foam : gold);
  });
  // Noble serpent head & marble horns
  g.box('Serpent_Head', [1.14, 4.24, 0], [1.12, 0.72, 0.86], midBlue);
  g.box('Serpent_Snout', [1.78, 4.08, 0], [0.58, 0.38, 0.58], marble);
  g.box('Serpent_Jaw', [1.56, 3.74, 0], [0.78, 0.22, 0.52], stone);
  for (const s of sides) {
    g.box('Light_Eye', [1.44, 4.38, s * 0.42], [0.22, 0.2, 0.12], sunGlow);
    g.link('Serpent_Horn', [0.88, 4.58, s * 0.34], [0.24, 5.26, s * 0.78], 0.18, marble);
    g.link('Serpent_Whisker', [1.72, 3.98, s * 0.32], [2.12, 3.32, s * 0.86], 0.11, gold);
  }
  g.ring('Light_Halo', [0.22, 3.68, 0], 1.42, 0.14, gold, 'x');
}

function skyRoc(g) {
  // Colossal white-gold roc hovering above golden halo
  g.ring('Light_Halo', [-0.24, 3.24, 0], 1.56, 0.16, gold, 'x');
  g.box('Roc_Torso', [0.14, 2.74, 0], [1.58, 1.08, 1.14], marble);
  g.box('Roc_Breast', [0.82, 2.68, 0], [0.72, 0.92, 0.94], foam);
  g.box('Roc_BreastGold', [1.14, 2.76, 0], [0.22, 0.62, 0.64], gold);
  g.box('Roc_Head', [1.12, 3.72, 0], [0.84, 0.72, 0.68], marble);
  g.box('Roc_Crown', [0.88, 4.18, 0], [0.76, 0.28, 0.22], gold);
  g.box('Roc_Beak', [1.76, 3.58, 0], [0.68, 0.32, 0.26], gold);
  g.box('Roc_Tail', [-1.18, 2.54, 0], [1.28, 0.22, 1.24], aqua);
  g.box('Roc_TailTrim', [-1.74, 2.52, 0], [0.28, 0.18, 1.38], gold);
  for (const s of sides) {
    g.box('Light_Eye', [1.34, 3.82, s * 0.34], [0.2, 0.18, 0.12], sunGlow);
    g.link('Roc_WingInner', [0.14, 3.12, s * 0.56], [-0.18, 4.24, s * 1.98], 0.42, marble);
    g.link('Roc_WingOuter', [-0.18, 4.24, s * 1.98], [-0.54, 3.38, s * 2.86], 0.34, aqua);
    g.link('Roc_WingTrim', [0.12, 3.34, s * 0.62], [-0.2, 4.44, s * 2.02], 0.18, gold);
    g.link('Roc_Talon', [0.22, 2.18, s * 0.42], [0.36, 1.28, s * 0.46], 0.24, brass);
    g.box('Roc_Claw', [0.56, 1.18, s * 0.46], [0.52, 0.18, 0.34], gold);
  }
}

function aetherUndine(g) {
  waterRipple(g, 1.72, 0.08);
  // Flowing crystalline water gown + triple concentric halos
  g.stack(
    'Undine_Gown',
    [0, 0.24, 0],
    [
      [1.64, 0.48, 1.72, midBlue],
      [1.36, 0.64, 1.44, aqua],
      [1.04, 0.72, 1.12, ice],
      [0.78, 0.66, 0.86, foam],
      [0.86, 0.72, 0.94, marble],
    ],
  );
  g.box('Undine_Head', [0.12, 3.88, 0], [0.68, 0.68, 0.68], foam);
  g.box('Undine_Tiara', [0.18, 4.32, 0], [0.58, 0.24, 0.72], gold);
  g.box('Undine_Veil', [-0.36, 3.44, 0], [0.36, 1.48, 0.96], ice);
  // Triple concentric golden halos behind
  g.ring('Light_HaloOuter', [-0.56, 3.42, 0], 1.68, 0.14, gold, 'x');
  g.ring('Light_HaloMid', [-0.5, 3.42, 0], 1.18, 0.12, glow, 'x');
  g.ring('Light_HaloInner', [-0.44, 3.42, 0], 0.72, 0.1, sunGlow, 'x');
  for (const s of sides) {
    g.box('Light_Eye', [0.48, 3.92, s * 0.2], [0.12, 0.16, 0.12], deepBlue);
    g.link('Undine_Arm', [0.12, 3.24, s * 0.56], [0.68, 2.74, s * 1.18], 0.22, ice);
    g.box('Light_WaterOrb', [0.76, 2.94, s * 1.32], [0.36, 0.36, 0.36], glow);
    g.box('Undine_Ribbon', [0.08, 2.12, s * 1.12], [0.22, 1.24, 0.18], gold);
  }
}

const builders = {
  firmamentRippleFin: rippleFin,
  firmamentCoralCrab: coralCrab,
  firmamentGildedEel: gildedEel,
  firmamentSkyGull: skyGull,
  firmamentMistRay: mistRay,
  firmamentHaloSwallow: haloSwallow,
  firmamentFoamSprite: foamSprite,
  firmamentGaleWisp: galeWisp,
  firmamentTideLancer: tideLancer,
  firmamentAbyssNautilus: abyssNautilus,
  firmamentTempestHeron: tempestHeron,
  firmamentCascadeGolem: cascadeGolem,
  firmamentLeviathanSerpent: leviathanSerpent,
  firmamentSkyRoc: skyRoc,
  firmamentAetherUndine: aetherUndine,
};

export function firmamentEnemyBlocks(enemy) {
  const model = geometry();
  const build = builders[enemy.id];
  if (!build) throw new Error(`穹苍天瀑缺少模型 ${enemy.id}`);
  build(model);
  return model.blocks;
}

export async function buildFirmamentEnemies({ exportModels = true } = {}) {
  const source = new URL('../../万象异境-体素模型/穹苍天瀑/', import.meta.url);
  await mkdir(source, { recursive: true });
  const enemies = [...FIRMAMENT_ENEMIES, ...FIRMAMENT_BOSSES];
  for (const [index, enemy] of enemies.entries()) {
    const blocks = firmamentEnemyBlocks(enemy);
    const stem = `${String(index + 1).padStart(2, '0')}-${enemy.portrait}`;
    await writeFile(
      new URL(`${stem}.json`, source),
      JSON.stringify(
        { id: enemy.id, name: enemy.name, model: enemy.model, portrait: enemy.portrait, blocks },
        null,
        2,
      ) + '\n',
    );
    await writeFile(
      new URL(`../assets/portraits/${enemy.portrait}.svg`, import.meta.url),
      renderVoxelEnemyPortrait(enemy, blocks),
    );
  }
  if (exportModels) {
    const python =
      process.env.PYTHON_EXECUTABLE ||
      fileURLToPath(new URL('../../建模工具/.venv/Scripts/python.exe', import.meta.url));
    const result = spawnSync(
      python,
      [fileURLToPath(new URL('../../建模工具/build_firmament_enemies.py', import.meta.url))],
      { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
    );
    if (result.status !== 0)
      throw Error(result.error?.message || result.stderr || '穹苍天瀑生态模型导出失败');
    console.log(result.stdout.trim());
  }
  return enemies.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  console.log(`Built ${await buildFirmamentEnemies()} firmament enemies`);
