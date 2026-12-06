import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { WILDERNESS_ENEMIES, WILDERNESS_BOSSES } from '../src/content/wilderness-adversaries.js';
import { renderVoxelEnemyPortrait } from './voxel-enemy-art.mjs';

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
  function ring(group, center, radius, width, color, axis = 'y') {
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

function grassTuftBase(g, r = 1.0) {
  g.ring('Meadow_Ring', [0, 0.06, 0], r, 0.14, '#6e944b', 'y');
}

// ============================================================
// 10 Wilderness Reskin Minions
// ============================================================

function buildGrassHound(
  g,
  scale = 1.0,
  pal = { body: '#7c6546', mane: '#6b9449', belly: '#c9bc96', eye: '#ffe07d' },
) {
  const s = (v) => v * scale;
  // Quadruped wolf/hound silhouette facing +X
  g.box('Hound_Body', [0, s(1.18), 0], [s(1.65), s(0.68), s(0.76)], pal.body);
  g.box('Hound_Belly', [0, s(0.92), 0], [s(1.38), s(0.24), s(0.58)], pal.belly);
  g.box('Hound_Mane', [s(0.42), s(1.52), 0], [s(0.86), s(0.46), s(0.86)], pal.mane);
  g.box('Hound_Head', [s(1.06), s(1.62), 0], [s(0.64), s(0.54), s(0.6)], pal.body);
  g.box('Hound_Snout', [s(1.48), s(1.52), 0], [s(0.42), s(0.32), s(0.36)], pal.belly);
  g.box('Hound_Nose', [s(1.7), s(1.58), 0], [0.12 * scale, 0.12 * scale, 0.16 * scale], '#2c241b');
  for (const side of sides) {
    g.box('Hound_Ear', [s(0.92), s(2.02), side * s(0.22)], [s(0.18), s(0.36), s(0.14)], pal.mane);
    g.box('Light_Eye', [s(1.26), s(1.72), side * s(0.26)], [s(0.14), s(0.14), s(0.1)], pal.eye);
    // Front & back legs
    g.link(
      'Hound_Leg',
      [s(0.55), s(0.95), side * s(0.32)],
      [s(0.65), s(0.15), side * s(0.32)],
      s(0.22),
      pal.body,
    );
    g.link(
      'Hound_Leg',
      [s(-0.58), s(0.95), side * s(0.32)],
      [s(-0.72), s(0.15), side * s(0.32)],
      s(0.22),
      pal.body,
    );
    g.box('Hound_Paw', [s(0.72), s(0.1), side * s(0.32)], [s(0.28), s(0.16), s(0.24)], pal.belly);
    g.box('Hound_Paw', [s(-0.68), s(0.1), side * s(0.32)], [s(0.28), s(0.16), s(0.24)], pal.belly);
  }
  g.link('Hound_Tail', [s(-0.8), s(1.32), 0], [s(-1.45), s(1.88), 0], s(0.2), pal.mane);
}

function buildGaleHawk(
  g,
  scale = 1.0,
  pal = { body: '#d8e8ee', wing: '#5b8ea8', trim: '#e6be60', beak: '#d99838', eye: '#fff099' },
) {
  const s = (v) => v * scale;
  g.box('Hawk_Body', [0, s(2.15), 0], [s(1.15), s(0.68), s(0.64)], pal.body);
  g.box('Hawk_Chest', [s(0.32), s(2.05), 0], [s(0.68), s(0.52), s(0.56)], '#f5f2e4');
  g.box('Hawk_Head', [s(0.76), s(2.58), 0], [s(0.52), s(0.46), s(0.46)], pal.body);
  g.box('Hawk_Crest', [s(0.56), s(2.86), 0], [s(0.42), s(0.22), s(0.22)], pal.trim);
  g.box('Hawk_Beak', [s(1.14), s(2.5), 0], [s(0.36), s(0.22), s(0.2)], pal.beak);
  g.box('Hawk_Tail', [s(-0.88), s(1.98), 0], [s(0.78), s(0.18), s(0.68)], pal.wing);
  g.box('Hawk_Tail_Trim', [s(-1.2), s(1.98), 0], [s(0.22), s(0.16), s(0.76)], pal.trim);
  for (const side of sides) {
    g.box('Light_Eye', [s(0.92), s(2.64), side * s(0.22)], [s(0.12), s(0.12), s(0.08)], pal.eye);
    g.link(
      'Hawk_Wing',
      [s(0.12), s(2.35), side * s(0.36)],
      [s(-0.18), s(2.96), side * s(1.48)],
      s(0.24),
      pal.wing,
    );
    g.link(
      'Hawk_Wing_Feather',
      [s(-0.14), s(2.18), side * s(0.54)],
      [s(-0.54), s(2.68), side * s(1.62)],
      s(0.18),
      pal.trim,
    );
    g.link(
      'Hawk_Talon',
      [s(0.12), s(1.75), side * s(0.2)],
      [s(0.24), s(1.18), side * s(0.22)],
      s(0.12),
      pal.beak,
    );
  }
}

function buildMeadowViper(g) {
  // Coiled wheat-gold & moss-green meadow serpent with raised hooded strike head
  g.ring('Viper_Coil_Lo', [0, 0.24, 0], 0.96, 0.34, '#8d8c42', 'y');
  g.ring('Viper_Coil_Hi', [0, 0.56, 0], 0.68, 0.3, '#b8a84e', 'y');
  const neck = [
    [0.08, 0.85, 0, 0.42, 0.42, 0.42, '#6c8744'],
    [0.24, 1.25, 0, 0.4, 0.42, 0.4, '#b8a84e'],
    [0.42, 1.66, 0, 0.42, 0.42, 0.44, '#6c8744'],
    [0.54, 2.06, 0, 0.5, 0.42, 0.62, '#c8b85a'],
  ];
  for (const [x, y, z, w, h, d, c] of neck) g.box('Viper_Body', [x, y, z], [w, h, d], c);
  g.box('Viper_Head', [0.88, 2.18, 0], [0.68, 0.42, 0.58], '#6c8744');
  g.box('Viper_Fang', [1.18, 1.96, -0.14], [0.1, 0.22, 0.1], '#f5f2e8');
  g.box('Viper_Fang', [1.18, 1.96, 0.14], [0.1, 0.22, 0.1], '#f5f2e8');
  for (const s of sides) {
    g.box('Light_Eye', [1.02, 2.28, s * 0.26], [0.14, 0.14, 0.08], '#ffe866');
    g.box('Viper_Hood', [0.46, 1.92, s * 0.44], [0.24, 0.54, 0.18], '#d4b856');
  }
}

function buildCloverSlime(g) {
  // Meadow green translucent-style bounce slime crowned with clover leaves & white wildflowers
  g.stack(
    'Slime_Body',
    [0, 0.06, 0],
    [
      [1.68, 0.34, 1.68, '#4e8c42'],
      [1.56, 0.46, 1.56, '#6fb85a'],
      [1.36, 0.44, 1.36, '#87cf6e'],
      [1.04, 0.32, 1.04, '#a6e088'],
    ],
  );
  for (const s of sides) {
    g.box('Slime_Eye', [0.76, 0.88, s * 0.28], [0.14, 0.24, 0.18], '#1f361a');
    g.box('Light_Eye_Spec', [0.82, 0.94, s * 0.26], [0.06, 0.08, 0.08], '#ffffff');
    // Clover leaves on top
    g.box('Clover_Leaf', [0.08, 1.72, s * 0.26], [0.34, 0.14, 0.34], '#4b8f3c');
  }
  g.box('Clover_Stem', [0, 1.58, 0], [0.12, 0.36, 0.12], '#3f7332');
  g.box('Clover_Leaf', [-0.26, 1.74, 0], [0.34, 0.14, 0.34], '#58a346');
  g.box('Flower_Petal', [0.32, 1.48, -0.34], [0.28, 0.14, 0.28], '#f8f5e8');
  g.box('Light_Flower', [0.32, 1.54, -0.34], [0.12, 0.1, 0.12], '#f6d466');
}

function buildPebbleBeetle(g) {
  // Smooth river-pebble shelled beetle with moss streaks and gold pincers
  g.stack(
    'Beetle_Shell',
    [0, 0.44, 0],
    [
      [1.62, 0.36, 1.34, '#7d7c72'],
      [1.46, 0.42, 1.22, '#9e9c8c'],
      [1.14, 0.3, 0.96, '#b5b2a0'],
    ],
  );
  g.box('Beetle_Moss', [-0.22, 1.44, 0.18], [0.58, 0.12, 0.42], '#6d944c');
  g.box('Beetle_Head', [0.96, 0.72, 0], [0.52, 0.44, 0.64], '#63625a');
  for (const s of sides) {
    g.box('Light_Eye', [1.14, 0.82, s * 0.24], [0.12, 0.12, 0.1], '#ffe480');
    g.link('Beetle_Horn', [1.18, 0.68, s * 0.18], [1.62, 0.92, s * 0.32], 0.14, '#c9a659');
    for (let i = 0; i < 3; i++) {
      const lx = -0.5 + i * 0.48;
      g.link('Beetle_Leg', [lx, 0.56, s * 0.64], [lx, 0.1, s * 1.05], 0.16, '#4f4e48');
    }
  }
}

function buildBreezeWasp(g) {
  // Hovering golden-amber meadow wasp with striped abdomen & translucent breeze wings
  g.box('Wasp_Thorax', [0.25, 2.05, 0], [0.68, 0.62, 0.64], '#3c3222');
  g.box('Wasp_Head', [0.76, 2.16, 0], [0.46, 0.48, 0.54], '#e0b341');
  const segs = [
    [-0.25, 1.88, 0.46, 0.52, 0.56, '#e0b341'],
    [-0.64, 1.66, 0.46, 0.5, 0.52, '#352b1c'],
    [-1.0, 1.44, 0.42, 0.42, 0.44, '#e0b341'],
    [-1.32, 1.24, 0.32, 0.26, 0.26, '#2b2216'],
  ];
  for (const [x, y, w, h, d, c] of segs) g.box('Wasp_Abdomen', [x, y, 0], [w, h, d], c);
  g.box('Wasp_Stinger', [-1.58, 1.12, 0], [0.34, 0.12, 0.12], '#f2e4b0');
  for (const s of sides) {
    g.box('Light_Eye', [0.94, 2.24, s * 0.2], [0.14, 0.22, 0.14], '#ffea80');
    g.link('Wasp_Wing_A', [0.18, 2.34, s * 0.28], [-0.45, 3.05, s * 1.35], 0.14, '#e6f5ea');
    g.link('Wasp_Wing_B', [0.05, 2.24, s * 0.32], [-0.62, 2.66, s * 1.18], 0.12, '#cbe6d5');
    g.link('Wasp_Leg', [0.32, 1.72, s * 0.26], [0.58, 1.22, s * 0.44], 0.1, '#3c3222');
  }
}

function buildSuncapShroom(g) {
  // Sunflower-gold cap meadow mushroom creature
  g.stack(
    'Shroom_Stalk',
    [0, 0.08, 0],
    [
      [0.86, 0.36, 0.86, '#dfd2b4'],
      [0.72, 0.56, 0.72, '#eee4cc'],
      [0.82, 0.28, 0.82, '#d4c39e'],
    ],
  );
  g.stack(
    'Shroom_Cap',
    [0, 1.26, 0],
    [
      [1.82, 0.32, 1.82, '#c97e2a'],
      [1.56, 0.36, 1.56, '#e5a94c'],
      [1.12, 0.28, 1.12, '#f4cf6e'],
    ],
  );
  // Radiant sunflower spots on cap
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.box(
      'Light_Spot',
      [Math.cos(a) * 0.62, 1.84, Math.sin(a) * 0.62],
      [0.22, 0.12, 0.22],
      '#fff4c2',
    );
  }
  for (const s of sides) {
    g.box('Light_Eye', [0.38, 0.88, s * 0.2], [0.12, 0.16, 0.12], '#fff0a0');
    g.box('Shroom_Arm', [0.24, 0.76, s * 0.56], [0.26, 0.22, 0.34], '#dfd2b4');
    g.box('Shroom_Foot', [0.1, 0.12, s * 0.32], [0.36, 0.22, 0.28], '#bfa982');
  }
}

function buildCairnGolem(g) {
  // Stacked roadside boundary-stone golem with golden sun rune on chest
  g.stack(
    'Cairn_Torso',
    [0, 0.88, 0],
    [
      [1.06, 0.46, 0.92, '#8d887a'],
      [1.28, 0.72, 1.06, '#b7b09d'],
      [1.02, 0.4, 0.92, '#c8c0ac'],
    ],
  );
  g.box('Light_Rune', [0.64, 1.66, 0], [0.12, 0.52, 0.32], '#f2ca6b');
  g.box('Cairn_Head', [0.06, 2.68, 0], [0.68, 0.56, 0.64], '#a29c8b');
  g.box('Cairn_Moss', [-0.04, 3.0, 0], [0.72, 0.14, 0.66], '#6b9449');
  for (const s of sides) {
    g.box('Light_Eye', [0.4, 2.72, s * 0.18], [0.1, 0.14, 0.12], '#ffe588');
    g.box('Cairn_Leg', [0, 0.44, s * 0.36], [0.46, 0.88, 0.42], '#7b7669');
    g.link('Cairn_Arm', [0, 2.02, s * 0.78], [0.34, 1.02, s * 0.96], 0.38, '#a29c8b');
    g.box('Cairn_Fist', [0.44, 0.88, s * 0.98], [0.48, 0.46, 0.46], '#c8c0ac');
  }
}

function buildRoadScout(g) {
  // Meadow-cloaked scout archer holding a curved wooden longbow
  for (const s of sides) {
    g.box('Scout_Leg', [0, 0.48, s * 0.22], [0.32, 0.96, 0.28], '#5e4933');
  }
  g.stack(
    'Scout_Body',
    [0, 0.96, 0],
    [
      [0.72, 0.56, 0.86, '#587844'],
      [0.82, 0.58, 0.98, '#6d8a55'],
    ],
  );
  g.box('Scout_Cloak', [-0.36, 1.56, 0], [0.34, 1.18, 0.94], '#4b6b3a');
  g.box('Scout_Head', [0.06, 2.42, 0], [0.58, 0.56, 0.56], '#ecd2b4');
  g.box('Scout_Hood', [-0.06, 2.66, 0], [0.68, 0.38, 0.68], '#587844');
  for (const s of sides) {
    g.box('Scout_Eye', [0.36, 2.44, s * 0.14], [0.08, 0.1, 0.1], '#24201a');
  }
  // Longbow in front hand
  g.link('Scout_Arm_L', [0.16, 1.88, 0.54], [0.84, 1.88, 0.42], 0.22, '#6d8a55');
  g.link('Scout_Arm_R', [0.16, 1.88, -0.54], [0.54, 1.88, -0.18], 0.22, '#6d8a55');
  g.link('Scout_Bow_Top', [0.92, 1.88, 0.44], [0.72, 2.86, 0.44], 0.12, '#8c6438');
  g.link('Scout_Bow_Bot', [0.92, 1.88, 0.44], [0.72, 0.94, 0.44], 0.12, '#8c6438');
  g.link('Scout_Arrow', [0.46, 1.9, 0.24], [1.34, 1.9, 0.44], 0.08, '#e8d8a8');
}

function buildSteppeRam(g) {
  // Woolly meadow ram with heavy curled bronze horns
  g.box('Ram_Wool', [0, 1.24, 0], [1.56, 0.92, 1.06], '#e6e0ce');
  g.box('Ram_Ruff', [0.56, 1.38, 0], [0.64, 0.78, 0.96], '#f2ede0');
  g.box('Ram_Head', [1.08, 1.54, 0], [0.64, 0.58, 0.58], '#6e5842');
  for (const s of sides) {
    g.box('Light_Eye', [1.26, 1.62, s * 0.26], [0.12, 0.12, 0.08], '#ffe68c');
    // Curled ram horn
    g.link('Ram_Horn_1', [0.98, 1.84, s * 0.28], [0.76, 2.18, s * 0.62], 0.2, '#b88b4a');
    g.link('Ram_Horn_2', [0.76, 2.18, s * 0.62], [1.14, 1.72, s * 0.76], 0.18, '#966d34');
    // 4 hooves
    g.box('Ram_Leg', [0.52, 0.42, s * 0.36], [0.26, 0.84, 0.26], '#5c4936');
    g.box('Ram_Leg', [-0.52, 0.42, s * 0.36], [0.26, 0.84, 0.26], '#5c4936');
  }
}

// ============================================================
// 6 Wilderness Elites
// ============================================================

function buildPackAlpha(g) {
  grassTuftBase(g, 1.35);
  buildGrassHound(g, 1.32, {
    body: '#51634c',
    mane: '#72a362',
    belly: '#c6ccb8',
    eye: '#ffd452',
  });
  // Extra wind-mane shoulder spikes & glowing alpha forehead crest
  g.box('Light_Alpha_Crest', [1.55, 2.38, 0], [0.24, 0.24, 0.24], '#b8ff9e');
  for (const s of sides) {
    g.link('Alpha_Mane_Spike', [0.4, 2.1, s * 0.42], [-0.25, 2.66, s * 0.78], 0.22, '#5c8f4e');
  }
}

function buildSuncrestRoc(g) {
  grassTuftBase(g, 1.35);
  buildGaleHawk(g, 1.32, {
    body: '#f4ebd4',
    wing: '#c9973e',
    trim: '#ffe078',
    beak: '#b56e28',
    eye: '#fff4a8',
  });
  g.ring('Light_Sun_Halo', [-0.15, 3.25, 0], 0.92, 0.12, '#ffe078', 'x');
}

function buildBrambleBoar(g) {
  grassTuftBase(g, 1.4);
  // Massive charging boar with thorny vine-bark backplate & upturned tusks
  g.box('Boar_Body', [-0.08, 1.32, 0], [2.15, 1.24, 1.36], '#6b4c33');
  g.box('Boar_Hump', [0.35, 1.88, 0], [1.26, 0.56, 1.18], '#4f6b36');
  g.box('Boar_Head', [1.22, 1.28, 0], [0.92, 0.92, 0.98], '#5e422b');
  g.box('Boar_Snout', [1.78, 1.06, 0], [0.38, 0.44, 0.58], '#8f6b4e');
  for (const s of sides) {
    g.box('Light_Eye', [1.46, 1.48, s * 0.44], [0.16, 0.16, 0.12], '#ff9d42');
    g.link('Boar_Tusk', [1.62, 0.96, s * 0.34], [2.08, 1.62, s * 0.56], 0.16, '#f2ead6');
    g.box('Boar_Leg', [0.68, 0.42, s * 0.48], [0.42, 0.84, 0.38], '#473220');
    g.box('Boar_Leg', [-0.72, 0.42, s * 0.48], [0.42, 0.84, 0.38], '#473220');
    // Bramble thorns on ridge
    for (let i = 0; i < 3; i++) {
      g.link(
        'Boar_Thorn',
        [-0.5 + i * 0.55, 1.98, s * 0.38],
        [-0.75 + i * 0.55, 2.52, s * 0.68],
        0.14,
        '#3d5929',
      );
    }
  }
}

function buildMilepostColossus(g) {
  grassTuftBase(g, 1.45);
  // Heavy Reliclight-inscribed boundary monolith guardian
  g.stack(
    'Colossus_Torso',
    [0, 1.08, 0],
    [
      [1.36, 0.58, 1.18, '#8a8576'],
      [1.68, 1.08, 1.38, '#cbc2ad'],
      [1.42, 0.46, 1.22, '#dcd5c3'],
    ],
  );
  g.box('Light_Sun_Tablet', [0.84, 2.18, 0], [0.14, 0.86, 0.54], '#f4cd68');
  g.box('Colossus_Head', [0.08, 3.52, 0], [0.84, 0.72, 0.82], '#b7b09d');
  g.box('Colossus_Arch_Crown', [0.02, 3.96, 0], [0.96, 0.24, 0.96], '#e5be6c');
  for (const s of sides) {
    g.box('Light_Eye', [0.52, 3.56, s * 0.22], [0.12, 0.16, 0.14], '#fff0a8');
    g.box('Colossus_Leg', [0, 0.54, s * 0.48], [0.58, 1.08, 0.54], '#787366');
    g.box('Colossus_Shoulder', [0, 2.86, s * 0.96], [0.86, 0.72, 0.72], '#dcd5c3');
    g.link('Colossus_Arm', [0, 2.52, s * 1.04], [0.46, 1.18, s * 1.22], 0.48, '#a29c8b');
    g.box('Colossus_Fist', [0.58, 0.96, s * 1.24], [0.64, 0.62, 0.62], '#e5be6c');
  }
}

function buildThornShaman(g) {
  grassTuftBase(g, 1.25);
  // Wildflower-crowned druid/shaman holding a blooming oak bell-staff
  g.stack(
    'Shaman_Robe',
    [0, 0.14, 0],
    [
      [1.18, 0.68, 1.18, '#3f6338'],
      [1.02, 0.76, 1.02, '#568049'],
      [1.14, 0.68, 1.14, '#6d995c'],
    ],
  );
  g.box('Shaman_Mantle', [0, 2.18, 0], [1.26, 0.36, 1.28], '#c9a66b');
  g.box('Shaman_Head', [0.06, 2.66, 0], [0.64, 0.62, 0.64], '#edd4b6');
  // Wildflower wreath crown
  g.ring('Shaman_Wreath', [0.06, 3.02, 0], 0.46, 0.16, '#5c8c46', 'y');
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.box(
      'Light_Flower',
      [0.06 + Math.cos(a) * 0.48, 3.12, Math.sin(a) * 0.48],
      [0.16, 0.16, 0.16],
      i % 2 === 0 ? '#fff5c2' : '#f4b952',
    );
  }
  for (const s of sides) {
    g.box('Light_Eye', [0.38, 2.68, s * 0.16], [0.08, 0.12, 0.1], '#c8ff9e');
    g.link('Shaman_Arm', [0.12, 2.02, s * 0.56], [0.76, 1.88, s * 0.78], 0.24, '#568049');
  }
  // Blooming oak bell-staff on right hand
  g.link('Shaman_Staff', [0.84, 0.12, 0.84], [0.96, 3.45, 0.84], 0.16, '#6e4e2e');
  g.ring('Light_Staff_Orb', [0.98, 3.55, 0.84], 0.34, 0.12, '#ffe484', 'x');
  g.box('Light_Staff_Core', [0.98, 3.55, 0.84], [0.22, 0.22, 0.22], '#a8ff98');
}

function buildGaleStag(g, scale = 1.0, crowned = false) {
  const s = (v) => v * scale;
  grassTuftBase(g, s(1.3));
  // Graceful emerald-antlered wind stag
  g.box('Stag_Body', [0, s(1.56), 0], [s(1.75), s(0.76), s(0.82)], '#b5a17a');
  g.box('Stag_Chest', [s(0.68), s(1.74), 0], [s(0.68), s(0.74), s(0.78)], '#e8e0c8');
  g.link('Stag_Neck', [s(0.76), s(1.94), 0], [s(1.02), s(2.68), 0], s(0.42), '#c9b68e');
  g.box('Stag_Head', [s(1.22), s(2.74), 0], [s(0.66), s(0.46), s(0.48)], '#b5a17a');
  for (const side of sides) {
    g.box('Light_Eye', [s(1.36), s(2.82), side * s(0.24)], [s(0.14), s(0.14), s(0.08)], '#b8ffe0');
    // Slender legs
    g.link(
      'Stag_Leg',
      [s(0.64), s(1.26), side * s(0.3)],
      [s(0.72), s(0.12), side * s(0.32)],
      s(0.2),
      '#8c7754',
    );
    g.link(
      'Stag_Leg',
      [s(-0.66), s(1.26), side * s(0.3)],
      [s(-0.74), s(0.12), side * s(0.32)],
      s(0.2),
      '#8c7754',
    );
    // Branching jade antlers
    g.link(
      'Light_Antler_1',
      [s(1.06), s(2.96), side * s(0.2)],
      [s(0.84), s(3.78), side * s(0.78)],
      s(0.14),
      '#74d69c',
    );
    g.link(
      'Light_Antler_2',
      [s(0.94), s(3.38), side * s(0.48)],
      [s(1.38), s(3.86), side * s(0.82)],
      s(0.12),
      '#b8ffd6',
    );
    if (crowned) {
      g.link(
        'Light_Antler_3',
        [s(0.84), s(3.78), side * s(0.78)],
        [s(0.42), s(4.32), side * s(1.12)],
        s(0.14),
        '#74d69c',
      );
      g.box(
        'Light_Blossom',
        [s(0.86), s(3.82), side * s(0.82)],
        [s(0.28), s(0.28), s(0.28)],
        '#fff2a6',
      );
      g.box(
        'Light_Blossom',
        [s(1.36), s(3.9), side * s(0.84)],
        [s(0.26), s(0.26), s(0.26)],
        '#f7c259',
      );
      g.box(
        'Light_Blossom',
        [s(0.42), s(4.36), side * s(1.14)],
        [s(0.3), s(0.3), s(0.3)],
        '#ffffff',
      );
    }
  }
}

// ============================================================
// 5 Wilderness Bosses
// ============================================================

function buildWindwolfMatriarch(g) {
  grassTuftBase(g, 1.75);
  buildGrassHound(g, 1.62, {
    body: '#415c50',
    mane: '#6ec49a',
    belly: '#dce8df',
    eye: '#b8ffea',
  });
  // Twin swirling wind-ribbons & crown crest
  g.ring('Light_Wind_Ring', [0.25, 2.35, 0], 1.78, 0.14, '#88f2c8', 'y');
  for (const s of sides) {
    g.link('Light_Mane_Plume', [0.65, 2.56, s * 0.55], [-0.65, 3.42, s * 1.15], 0.24, '#7ae0b5');
  }
}

function buildSkybannerGriffin(g) {
  grassTuftBase(g, 1.75);
  // Regal lion hindquarters + giant golden-winged eagle front
  g.box('Griffin_Body', [-0.12, 1.72, 0], [2.12, 1.02, 1.14], '#d6ab56');
  g.box('Griffin_Chest', [0.82, 2.02, 0], [1.02, 1.06, 1.18], '#f5ecd4');
  g.box('Griffin_Head', [1.46, 2.76, 0], [0.84, 0.76, 0.78], '#f8f2e2');
  g.box('Griffin_Beak', [2.04, 2.66, 0], [0.56, 0.36, 0.34], '#d99832');
  g.box('Griffin_Crest', [1.14, 3.22, 0], [0.66, 0.34, 0.34], '#ffe078');
  for (const s of sides) {
    g.box('Light_Eye', [1.68, 2.86, s * 0.36], [0.16, 0.16, 0.1], '#fff4a8');
    // Lion hind legs & eagle fore-talons
    g.link('Griffin_Foreleg', [0.76, 1.38, s * 0.46], [0.96, 0.16, s * 0.48], 0.28, '#d99832');
    g.link('Griffin_Hindleg', [-0.82, 1.38, s * 0.46], [-0.98, 0.16, s * 0.48], 0.3, '#b88b3d');
    // Grand sweeping golden wings
    g.link('Griffin_Wing_1', [0.35, 2.38, s * 0.56], [-0.35, 3.88, s * 2.18], 0.34, '#e6be60');
    g.link('Griffin_Wing_2', [-0.08, 2.18, s * 0.68], [-0.95, 3.36, s * 2.32], 0.28, '#f8e6a2');
    g.link('Griffin_Wing_3', [-0.36, 1.96, s * 0.72], [-1.25, 2.62, s * 1.96], 0.24, '#c48d33');
  }
  g.link('Griffin_Tail', [-1.18, 1.76, 0], [-2.02, 2.42, 0], 0.2, '#b88b3d');
  g.box('Griffin_Tail_Tuft', [-2.12, 2.52, 0], [0.38, 0.38, 0.38], '#ffe078');
}

function buildCairnTitan(g) {
  grassTuftBase(g, 1.9);
  // Towering Reliclight sun-arch megalith titan with mossy shoulders & glowing keystone core
  g.stack(
    'Titan_Torso',
    [0, 1.35, 0],
    [
      [1.82, 0.72, 1.48, '#7d786b'],
      [2.28, 1.42, 1.78, '#b7b09d'],
      [1.92, 0.64, 1.56, '#d6cebc'],
    ],
  );
  g.box('Light_Titan_Core', [1.12, 2.86, 0], [0.22, 1.12, 0.72], '#ffe078');
  g.ring('Light_Titan_Seal', [1.24, 2.86, 0], 0.62, 0.12, '#f4c658', 'x');
  g.box('Titan_Head', [0.12, 4.42, 0], [1.06, 0.88, 1.02], '#c8c0ac');
  g.box('Titan_Moss_Cap', [0.06, 4.92, 0], [1.14, 0.24, 1.08], '#639448');
  // Floating sun-arch halo behind shoulders
  g.ring('Titan_Sun_Arch', [-0.56, 3.85, 0], 1.68, 0.26, '#d6cebc', 'x');
  g.box('Light_Arch_Keystone', [-0.56, 5.56, 0], [0.36, 0.44, 0.42], '#fff0a8');
  for (const s of sides) {
    g.box('Light_Eye', [0.66, 4.48, s * 0.26], [0.14, 0.18, 0.16], '#fff4b0');
    g.box('Titan_Leg', [0, 0.68, s * 0.64], [0.76, 1.36, 0.72], '#6d695e');
    g.box('Titan_Shoulder', [0, 3.72, s * 1.28], [1.14, 0.96, 0.96], '#c8c0ac');
    g.box('Titan_Shoulder_Moss', [0, 4.24, s * 1.28], [1.04, 0.2, 0.9], '#6d994e');
    g.link('Titan_Arm', [0, 3.24, s * 1.38], [0.68, 1.32, s * 1.62], 0.62, '#a29c8b');
    g.box('Titan_Fist', [0.84, 1.08, s * 1.66], [0.86, 0.84, 0.84], '#e5be6c');
  }
}

function buildMeadowSovereign(g) {
  buildGaleStag(g, 1.48, true);
  // Blooming floral aura ring & radiant meadow canopy
  g.ring('Light_Meadow_Aura', [0, 2.15, 0], 1.85, 0.14, '#a6f28a', 'y');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.box(
      'Light_Petal_Orb',
      [Math.cos(a) * 1.88, 2.25 + (i % 2) * 0.35, Math.sin(a) * 1.88],
      [0.24, 0.24, 0.24],
      i % 2 === 0 ? '#fff6c2' : '#96f2a2',
    );
  }
}

function buildSunroadCenturion(g) {
  grassTuftBase(g, 1.65);
  // Heavily armored bronze-gold ancient highway centurion with crested helm, tower shield & sun-halberd
  for (const s of sides) {
    g.box('Centurion_Leg', [0, 0.68, s * 0.38], [0.52, 1.36, 0.46], '#5c4b3a');
    g.box('Centurion_Greave', [0.06, 0.54, s * 0.38], [0.56, 0.72, 0.5], '#c99742');
  }
  g.stack(
    'Centurion_Armor',
    [0, 1.36, 0],
    [
      [1.16, 0.62, 1.28, '#8a3228'],
      [1.26, 0.96, 1.42, '#c99742'],
      [1.12, 0.36, 1.28, '#e6c26e'],
    ],
  );
  g.box('Centurion_Cape', [-0.62, 1.78, 0], [0.36, 1.88, 1.36], '#9e2e24');
  // Crested Roman/Starbell centurion helmet
  g.box('Centurion_Helm', [0.08, 3.68, 0], [0.84, 0.84, 0.84], '#d6ab56');
  g.box('Centurion_Visor', [0.5, 3.64, 0], [0.16, 0.26, 0.62], '#1d1c1b');
  g.box('Light_Eye', [0.54, 3.66, -0.16], [0.08, 0.12, 0.14], '#ffe888');
  g.box('Light_Eye', [0.54, 3.66, 0.16], [0.08, 0.12, 0.14], '#ffe888');
  g.box('Centurion_Plume', [0.02, 4.38, 0], [1.18, 0.56, 0.24], '#b83227');
  for (const s of sides) {
    g.box('Centurion_Pauldron', [0, 3.02, s * 0.96], [0.76, 0.62, 0.62], '#e6c26e');
  }
  // Left arm tower shield with sun emblem
  g.link('Centurion_Arm_L', [0.12, 2.66, -0.96], [0.82, 2.22, -1.04], 0.34, '#b8893c');
  g.box('Centurion_Shield', [1.14, 1.98, -1.06], [0.26, 1.92, 1.18], '#c99742');
  g.box('Light_Shield_Crest', [1.28, 2.02, -1.06], [0.1, 0.68, 0.48], '#fff0a8');
  // Right arm long gilded spear
  g.link('Centurion_Arm_R', [0.12, 2.66, 0.96], [0.86, 2.38, 1.02], 0.34, '#b8893c');
  g.link('Centurion_Spear_Shaft', [0.46, 0.42, 1.06], [1.68, 4.38, 1.06], 0.16, '#6e4e2e');
  g.box('Light_Spear_Blade', [1.82, 4.78, 1.06], [0.34, 0.88, 0.16], '#ffe888');
}

const BUILDERS = {
  wildernessGrassHound: (g) => buildGrassHound(g, 1.0),
  wildernessGaleHawk: (g) => buildGaleHawk(g, 1.0),
  wildernessMeadowViper: buildMeadowViper,
  wildernessCloverSlime: buildCloverSlime,
  wildernessPebbleBeetle: buildPebbleBeetle,
  wildernessBreezeWasp: buildBreezeWasp,
  wildernessSuncapShroom: buildSuncapShroom,
  wildernessCairnGolem: buildCairnGolem,
  wildernessRoadScout: buildRoadScout,
  wildernessSteppeRam: buildSteppeRam,
  wildernessPackAlpha: buildPackAlpha,
  wildernessSuncrestRoc: buildSuncrestRoc,
  wildernessBrambleBoar: buildBrambleBoar,
  wildernessMilepostColossus: buildMilepostColossus,
  wildernessThornShaman: buildThornShaman,
  wildernessGaleStag: (g) => buildGaleStag(g, 1.18, false),
  wildernessWindwolfMatriarch: buildWindwolfMatriarch,
  wildernessSkybannerGriffin: buildSkybannerGriffin,
  wildernessCairnTitan: buildCairnTitan,
  wildernessMeadowSovereign: buildMeadowSovereign,
  wildernessSunroadCenturion: buildSunroadCenturion,
};

async function main() {
  const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
  const modelDir = fileURLToPath(new URL('../../万象异境-体素模型/晴风旷野/', import.meta.url));
  const portraitDir = fileURLToPath(new URL('../assets/portraits/', import.meta.url));
  await mkdir(modelDir, { recursive: true });
  await mkdir(portraitDir, { recursive: true });

  const units = [...WILDERNESS_ENEMIES, ...WILDERNESS_BOSSES].filter((u) => BUILDERS[u.id]);
  for (const unit of units) {
    const g = geometry();
    BUILDERS[unit.id](g);
    const payload = {
      id: unit.id,
      name: unit.name,
      color: unit.color,
      portrait: unit.portrait,
      model: unit.model,
      blocks: g.blocks,
    };
    await writeFile(
      `${modelDir}${unit.portrait}.json`,
      JSON.stringify(payload, null, 2) + '\n',
      'utf8',
    );
    await writeFile(
      `${portraitDir}${unit.portrait}.svg`,
      renderVoxelEnemyPortrait(unit, g.blocks),
      'utf8',
    );
  }

  const pyExe = `${repoRoot}建模工具/.venv/Scripts/python.exe`;
  const pyScript = `${repoRoot}建模工具/build_wilderness_enemies.py`;
  const result = spawnSync(pyExe, [pyScript], { stdio: 'inherit' });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
  console.log(`Generated ${units.length} wilderness enemies (10 minions + 6 elites + 5 bosses).`);
}

main();
