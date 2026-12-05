import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { RELICLIGHT_ENEMIES, RELICLIGHT_BOSSES } from '../src/content/reliclight-adversaries.js';
import { renderVoxelEnemyPortrait } from './voxel-enemy-art.mjs';

const porcelain = '#f5eee0';
const bevel = '#d7c9af';
const enamel = '#fff9ec';
const iron = '#25252d';
const steel = '#49434b';
const brass = '#b5823f';
const gold = '#e5b75a';
const light = '#ffe4a0';
const flame = '#fff5d3';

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

  function orbit(group, center, a, b, radius, width, color) {
    const cells = new Set();
    const steps = Math.ceil((radius * 16) / width);
    for (let step = 0; step < steps; step++) {
      const angle = (2 * Math.PI * step) / steps;
      const cell = a.map((value, axis) =>
        Math.round((radius * (value * Math.cos(angle) + b[axis] * Math.sin(angle))) / width),
      );
      if (cells.has(cell.join(','))) continue;
      cells.add(cell.join(','));
      box(
        group,
        center.map((value, axis) => value + cell[axis] * width),
        [width, width, width],
        color,
      );
    }
  }

  return { blocks, box, tier, stack, link, orbit };
}

const vertical = [0, 1, 0];
const lateral = [0, 0, 1];
const forward = [1, 0, 0];
const diagonal = [0.707, 0, 0.707];
const incline = [-0.5, 0.707, 0.5];

function emblem({ box, link }, group, [x, y, z], radius) {
  box(group, [x, y, z], [0.13, radius * 0.43, radius * 0.43], gold);
  for (let point = 0; point < 8; point++) {
    const angle = (point * Math.PI) / 4;
    const reach = radius * (point % 2 ? 0.68 : 1);
    link(
      group,
      [x, y + Math.cos(angle) * radius * 0.19, z + Math.sin(angle) * radius * 0.19],
      [x, y + Math.cos(angle) * reach, z + Math.sin(angle) * reach],
      Math.max(0.07, radius * 0.14),
      point % 2 ? brass : gold,
    );
  }
}

function lantern({ box, stack }, group, [x, y, z], size) {
  stack(
    group,
    [x, y, z],
    [
      [size * 0.37, size * 0.19, size * 0.37, brass],
      [size * 0.78, size * 0.15, size * 0.78, gold],
      [size * 0.91, size * 0.11, size * 0.91, iron],
    ],
  );
  box('Light_Lantern', [x, y + size * 0.89, z], [size * 0.67, size * 0.87, size * 0.67], light);
  box('Light_Flame', [x, y + size * 0.87, z], [size * 0.7, size * 0.35, size * 0.7], flame);
  for (const sx of sides) {
    for (const sz of sides) {
      box(
        group,
        [x + sx * size * 0.36, y + size * 0.89, z + sz * size * 0.36],
        [size * 0.09, size * 0.89, size * 0.09],
        gold,
      );
    }
  }
  stack(
    group,
    [x, y + size * 1.32, z],
    [
      [size * 1.01, size * 0.13, size * 1.01, brass],
      [size * 0.76, size * 0.14, size * 0.76, gold],
      [size * 0.36, size * 0.23, size * 0.36, iron],
    ],
  );
}

function limb({ box, link }, group, root, joint, tip, width) {
  link(group, root, joint, width, bevel);
  box(group, joint, [width * 1.14, width * 0.76, width * 1.14], brass);
  link(group, joint, tip, width * 0.61, iron);
}

function mask({ box, stack }, [x, y, z], size) {
  stack(
    'Mask',
    [x, y, z],
    [
      [size * 0.77, size * 0.26, size * 0.61, bevel],
      [size, size * 0.53, size, porcelain],
      [size * 0.78, size * 0.17, size * 0.81, enamel],
    ],
  );
  box('Visor', [x + size * 0.51, y + size * 0.53, z], [0.11, size * 0.26, size * 0.83], iron);
  for (const side of sides) {
    box(
      'Light_Visor',
      [x + size * 0.58, y + size * 0.55, z + side * size * 0.24],
      [0.05, size * 0.08, size * 0.22],
      light,
    );
  }
}

function boots({ box, stack }, spread, height, size) {
  for (const side of sides) {
    const z = side * spread;
    const x = side * size * 0.31;
    stack(
      'Greaves',
      [x, 0, z],
      [
        [size * 1.44, 0.19, size, iron],
        [size * 1.2, 0.28, size * 0.91, porcelain],
        [size * 0.77, height * 0.35, size * 0.76, bevel],
        [size * 0.88, 0.13, size * 0.84, brass],
        [size * 0.73, height * 0.43, size * 0.7, iron],
      ],
    );
    box(
      'KneePlates',
      [x + size * 0.37, height * 0.58, z],
      [size * 0.29, 0.24, size * 0.58],
      enamel,
    );
  }
}

function torso({ box, stack }, base, width, armor = porcelain) {
  box('HipFrame', [0, base - 0.12, 0], [width * 0.49, 0.26, width * 0.85], steel);
  stack(
    'Cuirass',
    [0, base, 0],
    [
      [width * 0.54, width * 0.26, width * 0.69, iron],
      [width * 0.57, width * 0.11, width * 0.8, brass],
      [width * 0.66, width * 0.52, width, armor],
      [width * 0.52, width * 0.12, width * 0.83, enamel],
    ],
  );
  box('Collar', [0, base + width * 1.02, 0], [width * 0.32, 0.21, width * 0.5], steel);
}

function drapery({ box }, group, base, width, length, tail) {
  for (const side of sides) {
    for (let fold = 0; fold < 4; fold++) {
      const z = side * (width * 0.2 + fold * width * 0.13);
      const x = tail - fold * width * 0.12;
      const height = length * (0.68 + fold * 0.09);
      box(
        group,
        [x, base - height / 2, z],
        [0.28, height, width * 0.23],
        fold % 2 ? bevel : porcelain,
      );
      box(
        group,
        [x + 0.16, base - height / 2, z + side * width * 0.082],
        [0.06, height, 0.08],
        gold,
      );
      box(group, [x - 0.16, base - height / 2 + 0.04, z], [0.08, height, width * 0.18], iron);
    }
  }
}

function sunblade({ box, link }, grip, tip, reach = 1) {
  const guard = grip.map((value, i) => value + (tip[i] - value) * 0.22);
  link('SwordHilt', grip, guard, 0.22 * reach, iron);
  emblem({ box, link }, 'SwordCorona', guard, 0.47 * reach);
  for (const side of sides) {
    const edge = [guard[0], guard[1], guard[2] + side * 0.19 * reach];
    link('SwordEdge', edge, tip, 0.24 * reach, gold);
  }
  link('Light_Sword', guard, tip, 0.12 * reach, light);
}

function sparkDrone(g) {
  lantern(g, 'OctagonalCage', [0, 1.42, 0], 1.38);
  for (const side of sides) {
    g.link('WingHinge', [-0.27, 2.55, 0], [-0.41, 2.73, side * 1.18], 0.28, iron);
    for (let plate = 0; plate < 5; plate++) {
      const z = side * (0.96 + plate * 0.25);
      g.box(
        'SplitPorcelainWings',
        [-0.27 - plate * 0.14, 2.47 + plate * 0.15, z],
        [0.95 - plate * 0.12, 0.66 - plate * 0.077, 0.32],
        plate % 2 ? porcelain : enamel,
      );
      g.box('WingFerrules', [0.17 - plate * 0.19, 2.47 + plate * 0.15, z], [0.1, 0.22, 0.29], gold);
    }
  }
  g.orbit('HangingEye', [0, 1.22, 0], vertical, lateral, 0.23, 0.095, brass);
  emblem(g, 'LanternSeal', [0.42, 2.67, 0], 0.35);
}

function lanternHound(g) {
  g.stack(
    'HoundRibCage',
    [0.06, 1.37, 0],
    [
      [3.25, 0.46, 0.92, iron],
      [3.53, 0.64, 1.19, porcelain],
      [2.41, 0.23, 0.88, enamel],
    ],
  );
  for (const side of sides) {
    for (const x of [-1.07, 1.12]) {
      const paw = [x + 0.19, 0.17, side * 0.72];
      limb(g, 'HoundLegs', [x, 1.68, side * 0.47], [x - 0.38, 0.76, side * 0.66], paw, 0.46);
      g.box('Paws', paw, [0.7, 0.32, 0.43], iron);
      g.box('GoldFetlocks', [paw[0] - 0.12, 0.38, paw[2]], [0.32, 0.15, 0.34], gold);
    }
    g.link('PointedEars', [1.93, 2.73, side * 0.32], [1.69, 3.38, side * 0.43], 0.24, enamel);
    g.box('Light_Eye', [2.36, 2.59, side * 0.38], [0.27, 0.13, 0.11], flame);
  }
  g.link('CanineNeck', [1.13, 1.88, 0], [1.91, 2.57, 0], 0.85, bevel);
  g.box('BrowAndSnout', [2.11, 2.53, 0], [1.01, 0.59, 0.71], porcelain);
  g.box('Jaw', [2.56, 2.22, 0], [0.65, 0.21, 0.5], iron);
  g.link('Tail', [-1.59, 1.93, 0], [-2.66, 2.54, -0.28], 0.25, brass);
  g.link('SpineInlay', [-1.01, 2.45, 0], [1.06, 2.45, 0], 0.13, gold);
  lantern(g, 'MouthLantern', [2.64, 0.94, 0], 0.73);
}

function clockSpider(g) {
  g.stack(
    'SpiderAbdomen',
    [-0.69, 1.3, 0],
    [
      [1.75, 0.33, 1.38, brass],
      [2.16, 0.6, 1.91, porcelain],
      [1.51, 0.31, 1.56, bevel],
    ],
  );
  g.box('SpiderHead', [0.97, 1.39, 0], [1.21, 0.58, 1.09], steel);
  for (const side of sides) {
    for (let leg = 0; leg < 4; leg++) {
      const x = 1.13 - leg * 0.63;
      const reach = (1.5 - leg) * 0.57;
      const elbow = [x + reach, 1.64 + (leg % 2) * 0.23, side * 1.65];
      limb(
        g,
        'EightClockworkLegs',
        [x, 1.41, side * 0.6],
        elbow,
        [x + reach * 1.47, 0.13, side * (2.05 + leg * 0.1)],
        0.23,
      );
    }
    g.box('Light_Optics', [1.6, 1.44, side * 0.29], [0.13, 0.15, 0.16], flame);
  }
  g.orbit('SundialRim', [-0.69, 2.57, 0], forward, lateral, 0.81, 0.16, gold);
  g.link('Gnomon', [-1.03, 2.61, 0], [0.13, 3.24, 0], 0.18, brass);
  g.box('Light_Abdomen', [-0.81, 1.42, 0], [1.04, 0.29, 1.46], light);
}

function aegisPawn(g) {
  boots(g, 0.54, 1.95, 0.65);
  torso(g, 2.1, 1.52);
  drapery(g, 'SplitCeremonialSkirt', 2.71, 1.42, 1.94, 0.32);
  mask(g, [0.02, 3.92, 0], 0.76);
  limb(g, 'ShieldArm', [0, 3.42, 0.77], [0.38, 2.97, 1.08], [0.76, 3.11, 1.18], 0.44);
  limb(g, 'SwordArm', [0, 3.46, -0.77], [0.12, 2.96, -1.04], [0.6, 2.78, -1.28], 0.42);
  g.box('RoundShield', [0.99, 3.12, 1.21], [0.24, 1.63, 1.56], iron);
  g.box('RoundShield', [1.15, 3.12, 1.21], [0.13, 1.9, 0.91], porcelain);
  g.box('RoundShield', [1.16, 3.12, 1.21], [0.13, 1.2, 1.63], porcelain);
  g.orbit('SolarShieldRim', [1.23, 3.12, 1.21], vertical, lateral, 0.98, 0.13, brass);
  emblem(g, 'ShieldEmbossing', [1.36, 3.12, 1.21], 0.72);
  lantern(g, 'ChestReliquary', [0.61, 2.92, -0.25], 0.28);
  sunblade(g, [0.6, 2.78, -1.28], [2.16, 1.87, -1.62], 0.54);
}

function prismTurret(g) {
  for (const sx of sides) {
    for (const sz of sides) {
      const foot = [sx * 1.28, 0.17, sz * 1.31];
      g.link('Anchors', [sx * 0.39, 0.95, sz * 0.39], foot, 0.52, iron);
      g.box('Anchors', foot, [0.69, 0.34, 0.63], steel);
    }
  }
  g.stack(
    'TurretPedestal',
    [0, 0.45, 0],
    [
      [1.49, 0.36, 1.49, brass],
      [1.12, 1.14, 1.21, porcelain],
      [1.46, 0.34, 1.44, bevel],
      [1.74, 0.23, 1.74, enamel],
      [1.17, 0.28, 1.17, iron],
    ],
  );
  const center = [0.38, 3.24, 0];
  g.orbit('AzimuthRing', center, forward, lateral, 1.27, 0.14, brass);
  g.orbit('ElevationRing', center, vertical, lateral, 1.12, 0.15, gold);
  g.stack(
    'Light_Prism',
    [0.43, 2.41, 0],
    [
      [0.23, 0.29, 0.25, light],
      [0.47, 0.31, 0.43, light],
      [0.72, 0.55, 0.68, flame],
      [0.54, 0.28, 0.53, light],
      [0.28, 0.35, 0.27, flame],
    ],
  );
}

function chimeMoth(g) {
  g.stack(
    'MothThorax',
    [0.12, 1.88, 0],
    [
      [0.58, 0.29, 0.5, brass],
      [0.87, 0.92, 0.64, porcelain],
      [0.61, 0.52, 0.53, enamel],
    ],
  );
  for (const side of sides) {
    g.link('Feeler', [0.4, 3.52, side * 0.13], [0.75, 4.12, side * 0.51], 0.11, gold);
    for (let rung = 0; rung < 7; rung++) {
      const z = side * (0.47 + rung * 0.36);
      const top = 3.28 + 0.3 * rung - 0.029 * rung ** 2;
      const span = 1.06 - 0.027 * rung ** 2;
      g.box(
        'ForewingSilk',
        [-0.38 - rung * 0.11, top - span / 2, z],
        [0.22, span, 0.39],
        rung % 2 ? porcelain : enamel,
      );
      g.box('ForewingEmbroidery', [-0.24 - rung * 0.11, top - 0.12, z], [0.11, 0.12, 0.38], gold);
      if (rung < 5) {
        g.box(
          'HindwingSilk',
          [-0.72 - rung * 0.09, 2.23 - rung * 0.08, z],
          [0.22, 0.67 - rung * 0.07, 0.4],
          bevel,
        );
      }
    }
    g.box('Light_WingEyespot', [-0.58, 3.19, side * 1.81], [0.13, 0.25, 0.4], light);
  }
  lantern(g, 'ChimeAndLamp', [0.18, 1.12, 0], 0.46);
}

function scribeAutomaton(g) {
  boots(g, 0.45, 2.28, 0.54);
  torso(g, 2.39, 1.46);
  drapery(g, 'WhiteScribeCoat', 3.01, 1.42, 2.69, -0.42);
  mask(g, [0.16, 4.16, 0], 0.68);
  g.box('ScribeCap', [0.02, 4.87, 0], [0.91, 0.16, 0.92], iron);
  limb(g, 'TabletArm', [0, 3.64, 0.72], [0.23, 3.03, 1.01], [0.92, 3.2, 1.04], 0.33);
  limb(g, 'StylusArm', [0, 3.61, -0.72], [0.12, 3.19, -0.96], [0.77, 3.63, -1.12], 0.34);
  g.box('StarTablet', [1.08, 3.33, 1.04], [0.93, 0.19, 1.12], brass);
  g.box('TabletFace', [1.08, 3.45, 1.04], [0.77, 0.09, 0.98], iron);
  g.orbit('TabletDial', [1.08, 3.52, 1.04], forward, lateral, 0.38, 0.08, gold);
  g.link('GoldStylus', [0.63, 3.4, -1.12], [1.46, 4.4, -1.31], 0.17, gold);
  g.box('Light_StylusNib', [1.49, 4.44, -1.31], [0.12, 0.16, 0.13], flame);
}

function halberdSentry(g) {
  boots(g, 0.68, 2.38, 0.78);
  torso(g, 2.52, 1.99, bevel);
  mask(g, [-0.03, 4.87, 0], 0.81);
  g.stack(
    'HelmetComb',
    [-0.14, 5.63, 0],
    [
      [0.7, 0.19, 0.31, brass],
      [0.42, 0.33, 0.21, gold],
    ],
  );
  const grip = [0.83, 3.89, 1.28];
  for (const side of sides) {
    g.box('HeavyPauldrons', [0, 4.29, side * 1.07], [0.96, 0.42, 0.82], enamel);
    limb(
      g,
      'PikeArms',
      [0.07, 4.06, side * 1.03],
      [0.45, 3.51, side * 1.09],
      side === 1 ? grip : [1.02, 3.28, 0.75],
      0.49,
    );
  }
  emblem(g, 'ChestStar', [0.69, 3.9, 0], 0.36);
  g.link('HalberdShaft', [0.02, 0.01, 1.01], [1.47, 6.48, 1.47], 0.22, iron);
  g.link('HalberdSpear', [1.29, 5.79, 1.44], [1.62, 7.03, 1.53], 0.21, gold);
  for (let edge = 0; edge < 4; edge++) {
    g.box(
      'CrescentAxeHead',
      [1.42, 5.82 + edge * 0.21, 1.69 + edge * 0.16],
      [0.28, 0.27, 0.62 - edge * 0.04],
      edge % 2 ? porcelain : gold,
    );
  }
  emblem(g, 'HalberdSun', [1.57, 6.01, 1.48], 0.39);
}

function censerFloater(g) {
  g.stack(
    'InvertedCenser',
    [0, 3.02, 0],
    [
      [2.14, 0.2, 2.14, brass],
      [2.02, 0.42, 2.02, porcelain],
      [1.64, 0.37, 1.64, bevel],
      [1.07, 0.24, 1.07, enamel],
      [0.57, 0.36, 0.57, gold],
      [0.26, 0.28, 0.26, steel],
    ],
  );
  const anchors = [
    [0.77, 0.67],
    [0.77, -0.67],
    [-0.91, 0],
  ];
  for (const [x, z] of anchors) {
    g.link('ThreeSuspensionChains', [x, 3.04, z], [x * 0.37, 1.68, z * 0.37], 0.12, iron);
    g.box('ChainPendants', [x * 0.64, 2.31, z * 0.64], [0.17, 0.22, 0.17], brass);
  }
  g.orbit('IncenseBowlRim', [0, 1.64, 0], forward, lateral, 0.77, 0.14, gold);
  lantern(g, 'HangingEmber', [0, 1.08, 0], 0.77);
  emblem(g, 'CenserPiercing', [1.04, 3.44, 0], 0.45);
}

function bladeDancer(g) {
  limb(g, 'ForwardLeg', [0, 2.43, 0.55], [0.8, 1.38, 0.73], [1.24, 0.18, 0.86], 0.48);
  limb(g, 'TrailingLeg', [0, 2.43, -0.47], [-0.68, 1.19, -0.71], [-1.35, 0.23, -1.1], 0.44);
  g.box('PointedSabatons', [1.39, 0.14, 0.86], [0.49, 0.28, 0.39], iron);
  g.box('PointedSabatons', [-1.48, 0.15, -1.1], [0.49, 0.3, 0.39], iron);
  torso(g, 2.45, 1.32);
  drapery(g, 'DancerPleats', 2.86, 1.85, 1.29, 0.25);
  mask(g, [0.16, 4.02, 0], 0.72);
  g.link('SweptCrest', [-0.23, 4.45, 0.25], [-0.9, 4.96, 0.52], 0.22, gold);
  const rightGrip = [0.93, 3.89, 1.84];
  const leftGrip = [-0.49, 3.11, -1.71];
  limb(g, 'ReachArm', [0.09, 3.55, 0.59], [0.39, 3.42, 1.24], rightGrip, 0.35);
  limb(g, 'SweepArm', [-0.12, 3.58, -0.58], [-0.28, 3.13, -1.22], leftGrip, 0.35);
  sunblade(g, rightGrip, [2.02, 4.68, 2.8], 0.69);
  sunblade(g, leftGrip, [-1.85, 3.73, -2.57], 0.69);
}

function repairBeetle(g) {
  g.stack(
    'BeetleUnderbody',
    [-0.63, 0.67, 0],
    [
      [2.78, 0.35, 1.59, iron],
      [3.01, 0.45, 2.19, brass],
    ],
  );
  for (const side of sides) {
    for (let ridge = 0; ridge < 4; ridge++) {
      const radius = [1.17, 1, 0.75, 0.48][ridge];
      g.box(
        'SplitEnamelCarapace',
        [-0.71, 1.52 + 0.22 * ridge, side * radius * 0.54],
        [3.01 - ridge * 0.31, 0.26, radius],
        ridge % 2 ? porcelain : bevel,
      );
      g.box(
        'ShellRivets',
        [-0.49 + ridge * 0.23, 1.65 + 0.22 * ridge, side * radius * 0.8],
        [0.15, 0.09, 0.14],
        gold,
      );
    }
    for (const x of [-1.59, -0.65, 0.39]) {
      limb(
        g,
        'SixShortLegs',
        [x, 0.99, side * 0.64],
        [x - 0.1, 0.71, side * 1.28],
        [x + 0.13, 0.12, side * 1.54],
        0.25,
      );
    }
    g.link('BrassWeldingJaws', [0.99, 1.04, side * 0.51], [1.93, 0.98, side * 0.8], 0.4, brass);
    g.link('BrassWeldingJaws', [1.87, 0.98, side * 0.81], [2.35, 1.06, side * 0.28], 0.25, gold);
    g.box('Light_WeldingTips', [2.38, 1.05, side * 0.28], [0.15, 0.16, 0.15], flame);
  }
  g.box('BeetleHead', [0.99, 1.31, 0], [0.87, 0.58, 1.09], steel);
  g.box('Light_ShellSeam', [-0.57, 2.26, 0], [1.26, 0.13, 0.085], light);
}

function coronaKnight(g) {
  boots(g, 0.72, 2.73, 0.81);
  torso(g, 2.86, 2.08);
  drapery(g, 'OpenKnightCoat', 3.55, 2.03, 3.1, -0.48);
  mask(g, [0.1, 5.28, 0], 0.92);
  const halo = [-0.48, 5.99, 0];
  g.orbit('KnightHalo', halo, vertical, lateral, 1.06, 0.15, gold);
  emblem(g, 'KnightHaloSpikes', halo, 1.46);
  const sword = [0.93, 3.78, 1.68];
  const lamp = [0.63, 4.68, -1.83];
  for (const side of sides) {
    g.box('Epaulettes', [0, 4.89, side * 1.11], [1.16, 0.24, 0.69], gold);
    g.box('Epaulettes', [0.04, 4.69, side * 1.16], [0.88, 0.24, 0.73], porcelain);
  }
  limb(g, 'KnightSwordArm', [0.05, 4.56, 1.08], [0.27, 3.91, 1.39], sword, 0.49);
  limb(g, 'KnightLanternArm', [0.05, 4.62, -1.08], [0.39, 4.1, -1.46], lamp, 0.44);
  emblem(g, 'KnightChestStar', [0.73, 4.48, 0.03], 0.58);
  sunblade(g, sword, [2.23, 1.23, 1.98], 0.91);
  lantern(g, 'KnightLantern', [0.63, 3.29, -1.83], 0.79);
}

function astrolabeMage(g) {
  g.stack(
    'SuspendedRobes',
    [-0.14, 0.62, 0],
    [
      [1.69, 0.18, 2.64, brass],
      [1.62, 0.45, 2.49, bevel],
      [1.57, 1.08, 1.94, porcelain],
      [1.36, 0.63, 1.68, enamel],
      [1.13, 0.53, 1.22, iron],
    ],
  );
  torso(g, 3.2, 1.51);
  drapery(g, 'AstralMantle', 3.68, 1.79, 2.5, -0.22);
  mask(g, [0.12, 4.97, 0], 0.72);
  g.stack(
    'Cowl',
    [-0.3, 5.29, 0],
    [
      [0.38, 0.55, 1.13, bevel],
      [0.69, 0.18, 1.01, enamel],
    ],
  );
  for (const side of sides) {
    const instrument = [-0.42, 4.99, side * 1.77];
    g.orbit('ShoulderAstrolabes', instrument, vertical, lateral, 0.77, 0.12, gold);
    g.orbit('InclinedArmillae', instrument, diagonal, incline, 0.65, 0.11, brass);
    g.box('Light_AstrolabePivots', instrument, [0.19, 0.24, 0.23], flame);
    limb(
      g,
      'MageArms',
      [0.04, 4.56, side * 0.75],
      [0.36, 3.96, side * 1.02],
      [1.14, 4.01, side * 0.55],
      0.34,
    );
  }
  g.stack(
    'Light_HeldStar',
    [1.28, 4.01, 0],
    [
      [0.2, 0.17, 0.21, light],
      [0.42, 0.34, 0.41, flame],
      [0.27, 0.24, 0.24, light],
    ],
  );
}

function bastionWalker(g) {
  boots(g, 1.02, 2.42, 1.31);
  g.stack(
    'FortressTorso',
    [-0.17, 2.37, 0],
    [
      [1.46, 0.35, 2.46, iron],
      [1.96, 0.52, 3.01, bevel],
      [2.38, 1.29, 3.41, porcelain],
      [2.59, 0.27, 3.64, brass],
      [2.17, 0.34, 3.31, enamel],
    ],
  );
  mask(g, [0.1, 4.96, 0], 0.83);
  for (const side of sides) {
    const z = side * 2.1;
    g.stack(
      'RampartShoulders',
      [-0.27, 4.39, z],
      [
        [1.54, 0.32, 1.13, iron],
        [1.78, 0.56, 1.42, porcelain],
        [1.58, 0.17, 1.19, gold],
      ],
    );
    for (const x of [-0.84, 0.22]) {
      g.box('Battlements', [x, 5.59, z], [0.49, 0.49, 0.87], enamel);
    }
    const x = side === 1 ? 0.83 : 0.19;
    g.box('PistonArms', [x - 0.28, 3.45, z], [0.76, 1.89, 0.77], iron);
    g.stack(
      'SiegeFists',
      [x, 2.06, z],
      [
        [1.24, 0.29, 1.04, brass],
        [1.53, 0.64, 1.15, bevel],
        [1.49, 0.26, 1.17, gold],
      ],
    );
    for (const knuckle of [-0.3, 0, 0.3]) {
      g.box('FistKnuckles', [x + 0.83, 2.64, z + knuckle], [0.19, 0.31, 0.19], steel);
    }
  }
  g.orbit('ReactorRing', [1.11, 4.05, 0], vertical, lateral, 0.81, 0.18, gold);
  g.box('Light_SiegeReactor', [1.16, 4.03, 0], [0.36, 0.89, 0.92], light);
  emblem(g, 'ReactorGrille', [1.38, 4.03, 0], 0.58);
}

function bellWarden(g) {
  boots(g, 0.62, 2.77, 0.78);
  torso(g, 2.87, 1.48, bevel);
  drapery(g, 'WardenVestments', 3.44, 1.76, 2.69, -0.33);
  mask(g, [0.04, 4.53, 0], 0.72);
  g.stack(
    'SteepleCrown',
    [-0.07, 5.15, 0],
    [
      [0.87, 0.28, 0.78, brass],
      [0.63, 0.58, 0.61, porcelain],
      [0.33, 0.3, 0.34, enamel],
      [0.19, 0.38, 0.19, gold],
    ],
  );
  limb(
    g,
    'CounterweightArm',
    [0.05, 4.04, -0.71],
    [-0.46, 3.45, -1.07],
    [-0.22, 2.83, -1.02],
    0.42,
  );
  g.link('BellYoke', [0, 4.12, 0.69], [0.28, 5.81, 1.28], 0.39, iron);
  g.link('BellYoke', [0.28, 5.81, 1.28], [0.77, 5.28, 2.53], 0.32, gold);
  g.link('BellClasp', [0.77, 5.28, 2.53], [0.83, 4.61, 2.53], 0.19, brass);
  g.stack(
    'GreatBell',
    [0.83, 2.72, 2.53],
    [
      [1.92, 0.2, 1.8, gold],
      [1.65, 0.28, 1.56, brass],
      [1.36, 0.5, 1.34, gold],
      [1.15, 0.52, 1.13, brass],
      [0.87, 0.19, 0.84, gold],
      [0.41, 0.28, 0.42, iron],
    ],
  );
  g.box('Light_BellClapper', [0.86, 2.58, 2.53], [0.44, 0.49, 0.44], light);
  emblem(g, 'BellEmbossing', [1.55, 3.56, 2.53], 0.46);
}

function solarValkyrie(g) {
  limb(g, 'ValkyrieLeadLeg', [0.12, 2.94, 0.53], [0.68, 1.42, 0.69], [1.02, 0.23, 0.75], 0.64);
  limb(
    g,
    'ValkyrieRearLeg',
    [-0.14, 2.94, -0.46],
    [-0.69, 1.47, -0.74],
    [-1.19, 0.37, -0.87],
    0.57,
  );
  g.box('PointedHeels', [1.14, 0.17, 0.75], [0.72, 0.34, 0.51], gold);
  torso(g, 2.96, 1.89);
  drapery(g, 'ValkyrieHipPlates', 3.43, 2.05, 1.42, 0.28);
  mask(g, [0.16, 5.1, 0], 0.87);
  emblem(g, 'CrestSun', [0.28, 5.84, 0.55], 0.62);
  for (const side of sides) {
    g.link('WingsSpar', [-0.54, 4.63, 0], [-0.95, 5.13, side * 1.57], 0.37, brass);
    for (let feather = 0; feather < 8; feather++) {
      const z = side * (0.91 + feather * 0.39);
      const top = 5.14 + feather * 0.36;
      const length = 1.46 - feather * 0.1;
      g.box(
        'UpperFeatherWings',
        [-0.9 - feather * 0.16, top - length / 2, z],
        [0.36, length, 0.44],
        feather % 2 ? porcelain : enamel,
      );
      g.box('UpperFeatherGold', [-0.68 - feather * 0.16, top - 0.14, z], [0.13, 0.26, 0.38], gold);
      if (feather < 6) {
        g.box(
          'LowerFeatherWings',
          [-1.28 - feather * 0.13, 3.69 - feather * 0.16, z],
          [0.29, 1.13 - feather * 0.11, 0.45],
          feather % 2 ? bevel : porcelain,
        );
      }
    }
  }
  const grip = [1.05, 4.58, 1.67];
  limb(g, 'SwordArm', [0.12, 4.51, 0.94], [0.44, 4.16, 1.35], grip, 0.44);
  limb(g, 'CounterpoiseArm', [0.02, 4.51, -0.94], [0.45, 4.01, -1.37], [0.37, 3.4, -1.88], 0.38);
  sunblade(g, grip, [2.9, 7.04, 2.33], 1.36);
}

function grandOrrery(g) {
  const center = [0, 4.23, 0];
  g.orbit('OuterIvoryMeridian', center, vertical, lateral, 3.05, 0.29, porcelain);
  g.orbit('BrassArmillary', center, diagonal, incline, 2.52, 0.24, brass);
  g.orbit('InnerGoldenEquator', center, forward, lateral, 1.89, 0.2, gold);
  lantern(g, 'SuspendedSanctum', [0, 2.87, 0], 1.64);
  for (const side of sides) {
    const z = side * 3.05;
    g.box('MeridianPivots', [0.03, 4.23, z], [0.67, 0.66, 0.62], brass);
    emblem(g, 'PoleMarkers', [0.38, 4.23, z], 0.54);
    g.stack(
      'Counterweights',
      [0, 4.23 + side * 3.13 - 0.22, 0],
      [
        [0.45, 0.2, 0.45, iron],
        [0.62, 0.32, 0.62, gold],
        [0.38, 0.19, 0.38, enamel],
      ],
    );
  }
  emblem(g, 'SanctumSeal', [0.67, 4.41, 0], 0.52);
}

function sovereignAutomaton(g) {
  boots(g, 0.9, 3.23, 0.98);
  torso(g, 3.33, 2.55);
  drapery(g, 'FloorLengthSovereignCoat', 4.31, 2.68, 4.39, -0.78);
  for (const side of sides) {
    g.link('BrocadeLapels', [0.64, 5.62, side * 0.95], [0.91, 4.17, side * 0.27], 0.24, gold);
    g.stack(
      'GildedEpaulettes',
      [0, 5.45, side * 1.36],
      [
        [1.04, 0.31, 0.76, bevel],
        [1.24, 0.2, 0.9, brass],
        [1.07, 0.11, 0.83, enamel],
      ],
    );
  }
  mask(g, [0.16, 6.36, 0], 1.06);
  g.stack(
    'RegalCrown',
    [-0.05, 7.26, 0],
    [
      [1.11, 0.19, 1.2, brass],
      [0.86, 0.17, 0.95, iron],
    ],
  );
  for (const z of [-0.52, 0, 0.52]) {
    g.link('CrownProngs', [0.18, 7.42, z], [0.26, z === 0 ? 8.02 : 7.8, z * 1.25], 0.2, gold);
  }
  const lamp = [1.02, 6.58, -2.36];
  const blade = [1.36, 4.0, 2.2];
  limb(g, 'SovereignLampArm', [0.16, 5.54, -1.23], [0.56, 5.33, -1.8], lamp, 0.62);
  limb(g, 'SovereignBladeArm', [0.18, 5.48, 1.26], [0.62, 4.51, 1.8], blade, 0.65);
  lantern(g, 'SovereignGreatLantern', [1.04, 4.13, -2.36], 1.35);
  g.orbit('GreatLanternBail', [1.04, 6.18, -2.36], vertical, lateral, 0.45, 0.11, brass);
  sunblade(g, blade, [3.6, 1.13, 2.64], 1.56);
  emblem(g, 'SovereignBreastSeal', [0.92, 5.27, 0], 0.62);
}

const builders = {
  reliclightSparkDrone: sparkDrone,
  reliclightLanternHound: lanternHound,
  reliclightClockSpider: clockSpider,
  reliclightAegisPawn: aegisPawn,
  reliclightPrismTurret: prismTurret,
  reliclightChimeMoth: chimeMoth,
  reliclightScribeAutomaton: scribeAutomaton,
  reliclightHalberdSentry: halberdSentry,
  reliclightCenserFloater: censerFloater,
  reliclightBladeDancer: bladeDancer,
  reliclightRepairBeetle: repairBeetle,
  reliclightCoronaKnight: coronaKnight,
  reliclightAstrolabeMage: astrolabeMage,
  reliclightBastionWalker: bastionWalker,
  reliclightBellWarden: bellWarden,
  reliclightSolarValkyrie: solarValkyrie,
  reliclightGrandOrrery: grandOrrery,
  reliclightSovereignAutomaton: sovereignAutomaton,
};

export function reliclightEnemyBlocks(enemy) {
  const model = geometry();
  const build = builders[enemy.id];
  if (!build) throw new Error(`遗光机械缺少模型 ${enemy.id}`);
  build(model);
  return model.blocks;
}

export async function buildReliclightEnemies({ exportModels = true } = {}) {
  const source = new URL('../../万象异境-体素模型/遗光机械/', import.meta.url);
  await mkdir(source, { recursive: true });
  const enemies = [...RELICLIGHT_ENEMIES, ...RELICLIGHT_BOSSES];
  for (const [index, enemy] of enemies.entries()) {
    const blocks = reliclightEnemyBlocks(enemy);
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
      [fileURLToPath(new URL('../../建模工具/build_reliclight_enemies.py', import.meta.url))],
      { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
    );
    if (result.status !== 0)
      throw Error(result.error?.message || result.stderr || '遗光机械模型导出失败');
    console.log(result.stdout.trim());
  }
  return enemies.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  console.log(`Built ${await buildReliclightEnemies()} reliclight enemies`);
