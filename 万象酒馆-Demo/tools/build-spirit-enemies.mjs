import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ELEMENTAL_SPIRIT_ENEMIES } from '../src/content/elemental-spirits.js';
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
  function ring(group, center, radius, width, color, axis = 'y', tilt = 0) {
    const steps = Math.max(14, Math.ceil((radius * 20) / width));
    const seen = new Set();
    for (let step = 0; step < steps; step++) {
      const a = (2 * Math.PI * step) / steps;
      const ca = Math.cos(a) * radius;
      const sa = Math.sin(a) * radius;
      const u = Math.round(ca / width);
      const v = Math.round(sa / width);
      const key = `${u},${v}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let pos;
      if (axis === 'y') {
        pos = [center[0] + u * width, center[1] + Math.sin(a) * tilt, center[2] + v * width];
      } else if (axis === 'x') {
        pos = [center[0] + Math.sin(a) * tilt, center[1] + u * width, center[2] + v * width];
      } else {
        pos = [center[0] + u * width, center[1] + v * width, center[2] + Math.sin(a) * tilt];
      }
      box(group, pos, [width, width, width], color);
    }
  }
  function diamond(group, center, rx, ry, rz, color, coreColor = null) {
    const [cx, cy, cz] = center;
    box(group, [cx, cy, cz], [rx * 2, ry * 0.72, rz * 2], color);
    box(group, [cx, cy + ry * 0.55, cz], [rx * 1.25, ry * 0.55, rz * 1.25], coreColor || color);
    box(group, [cx, cy - ry * 0.55, cz], [rx * 1.25, ry * 0.55, rz * 1.25], color);
    box(group, [cx, cy + ry * 0.96, cz], [rx * 0.55, ry * 0.36, rz * 0.55], coreColor || color);
    box(group, [cx, cy - ry * 0.96, cz], [rx * 0.55, ry * 0.36, rz * 0.55], color);
  }
  function spiritTail(group, baseY, color, glowColor, radius = 0.55) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const y = baseY - t * 1.25;
      const angle = i * 1.1;
      const r = radius * (1 - t * 0.55);
      const w = 0.28 * (1 - t * 0.45);
      box(
        group,
        [Math.cos(angle) * r, y, Math.sin(angle) * r],
        [w, 0.22, w],
        i % 2 === 0 ? color : glowColor,
      );
    }
  }
  return { blocks, box, tier, stack, link, ring, diamond, spiritTail };
}

// ============================================================
// 1) 6 Reset Legacy Spirits
// ============================================================

function buildPebble(g) {
  // Floating runic earthen-amber spirit core orbited by 5 jagged basalt shards
  g.ring('Light_Runic_Base', [0, 0.28, 0], 0.92, 0.11, '#f4cf7a', 'y');
  g.diamond('Light_Core', [0, 2.05, 0], 0.48, 0.78, 0.48, '#f0b654', '#fff2be');
  g.box('Light_Eye', [0.46, 2.12, -0.18], [0.12, 0.16, 0.14], '#ffffff');
  g.box('Light_Eye', [0.46, 2.12, 0.18], [0.12, 0.16, 0.14], '#ffffff');
  // Orbiting rune-etched granite shards
  const shards = [
    [0.95, 2.35, 0.55, 0.48, 0.72, 0.42, '#7c7b78'],
    [-0.92, 2.25, 0.62, 0.54, 0.68, 0.44, '#666664'],
    [0.12, 2.55, -0.96, 0.52, 0.76, 0.42, '#8b8882'],
    [-0.65, 1.48, -0.78, 0.46, 0.62, 0.44, '#5a5957'],
    [0.72, 1.38, -0.58, 0.42, 0.56, 0.42, '#767470'],
  ];
  for (const [x, y, z, w, h, d, c] of shards) {
    g.box('Stone_Shard', [x, y, z], [w, h, d], c);
    g.box('Light_Rune', [x * 0.92, y + 0.04, z * 0.92], [w * 0.42, h * 0.26, d * 0.42], '#f6c86e');
  }
  // Floating stone crown ring
  g.ring('Stone_Halo', [0, 3.05, 0], 0.68, 0.16, '#8b8882', 'y', 0.12);
  g.spiritTail('Light_Wisps', 1.25, '#c99748', '#ffe399', 0.44);
}

function buildRiftMote(g) {
  // Ethereal astral-silver rift wisp with intersecting tilted gyro-rings & trailing star ribbons
  g.ring('Light_Rift_Pool', [0, 0.24, 0], 0.95, 0.1, '#8fb8ff', 'y');
  g.diamond('Light_Core', [0, 2.25, 0], 0.42, 0.76, 0.42, '#8ea9e8', '#eef6ff');
  g.ring('Light_Ring_A', [0, 2.25, 0], 0.98, 0.12, '#a7c6f8', 'y', 0.34);
  g.ring('Light_Ring_B', [0, 2.25, 0], 0.86, 0.11, '#d8e8ff', 'x', 0.28);
  for (const s of sides) {
    g.link('Rift_Ribbon', [0, 2.2, s * 0.48], [-0.45, 1.55, s * 1.15], 0.14, '#7d92c9');
    g.link('Rift_Ribbon', [-0.45, 1.55, s * 1.15], [-0.95, 0.82, s * 0.72], 0.12, '#a5bef2');
    g.box('Light_Eye', [0.38, 2.34, s * 0.17], [0.1, 0.16, 0.12], '#ffffff');
    g.diamond('Rift_Shard', [0.22, 2.95, s * 0.62], 0.16, 0.34, 0.16, '#9cb6ea', '#e6f1ff');
  }
  g.spiritTail('Light_Trail', 1.38, '#7288be', '#c7deff', 0.38);
}

function buildRiftDarkDust(g) {
  // Distinct violet-obsidian void dust cloud spirit with jagged eclipse crescent & swirling embers
  g.ring('Dust_Vortex', [0, 0.22, 0], 1.05, 0.14, '#36214d', 'y');
  g.ring('Light_Vortex', [0, 0.32, 0], 0.68, 0.1, '#a96bff', 'y');
  // Swirling dark core cloud
  g.box('Void_Core', [0, 2.05, 0], [0.92, 0.98, 0.88], '#231636');
  g.box('Light_Rift_Slit', [0.44, 2.1, 0], [0.14, 0.46, 0.52], '#b67cff');
  g.box('Light_Eye', [0.5, 2.14, -0.16], [0.1, 0.14, 0.12], '#f6e4ff');
  g.box('Light_Eye', [0.5, 2.14, 0.16], [0.1, 0.14, 0.12], '#f6e4ff');
  // Jagged obsidian dust cloak and eclipse horns
  for (const s of sides) {
    g.link('Void_Horn', [0.05, 2.52, s * 0.34], [-0.28, 3.25, s * 0.72], 0.18, '#3a2257');
    g.box('Light_Horn_Tip', [-0.32, 3.36, s * 0.76], [0.16, 0.24, 0.16], '#c48aff');
    g.link('Dust_Cloak', [0, 1.75, s * 0.46], [-0.35, 0.78, s * 0.92], 0.22, '#2d1b45');
    g.box('Light_Mote', [0.52, 1.5 + s * 0.2, s * 0.82], [0.18, 0.18, 0.18], '#c994ff');
  }
  // Rear void eclipse crescent
  g.ring('Void_Crescent', [-0.36, 2.35, 0], 0.92, 0.14, '#5a328a', 'x', 0.15);
  g.spiritTail('Dust_Trail', 1.35, '#2b1942', '#9d5cf6', 0.52);
}

function buildShardSprite(g) {
  // Frost-mine crystalline cluster spirit: translucent cyan crystal prism + lotus frost petals
  g.ring('Light_Frost_Seal', [0, 0.2, 0], 0.96, 0.11, '#8be6f7', 'y');
  g.diamond('Light_Prism_Core', [0, 2.15, 0], 0.5, 1.02, 0.5, '#6cd5ee', '#e6fdff');
  // 4 floating frost-crystal petals arranged like a hovering lotus
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const x = Math.cos(a) * 0.88;
    const z = Math.sin(a) * 0.88;
    g.diamond('Crystal_Petal', [x, 1.98, z], 0.26, 0.76, 0.26, '#3f9ec4', '#bdf5ff');
    g.box('Light_Facet', [x * 0.86, 2.32, z * 0.86], [0.14, 0.28, 0.14], '#ffffff');
  }
  // Floating upper crystal crown
  g.diamond('Crystal_Crown', [0, 3.32, 0], 0.22, 0.44, 0.22, '#9eeeff', '#ffffff');
  for (const s of sides) {
    g.box('Light_Eye', [0.48, 2.18, s * 0.18], [0.1, 0.18, 0.12], '#ffffff');
  }
  g.spiritTail('Frost_Spikes', 1.18, '#3c8eb5', '#9ceeff', 0.4);
}

function buildConduitWisp(g) {
  // High-voltage conduit plasma spirit: glowing amber-cyan plasma orb inside brass coil arcs
  g.ring('Light_Arc_Base', [0, 0.24, 0], 0.92, 0.11, '#68f0ff', 'y');
  // Brass containment collar floating around plasma spirit
  g.ring('Conduit_Brass', [0, 2.1, 0], 0.78, 0.16, '#b88b45', 'y');
  g.ring('Conduit_Steel', [0, 2.1, 0], 0.96, 0.12, '#4c6578', 'x');
  // Inner electric-teal plasma spirit body
  g.box('Light_Plasma_Core', [0, 2.12, 0], [0.68, 0.86, 0.68], '#46d4e6');
  g.box('Light_Plasma_Hot', [0, 2.15, 0], [0.42, 0.56, 0.42], '#e8ffff');
  // Twin vertical brass discharge rods + arcing sparks
  for (const s of sides) {
    g.stack(
      'Conduit_Coil',
      [0, 1.25, s * 0.88],
      [
        [0.24, 0.28, 0.24, '#51697c'],
        [0.3, 0.2, 0.3, '#cfa154'],
        [0.22, 0.75, 0.22, '#627c90'],
        [0.32, 0.2, 0.32, '#cfa154'],
        [0.2, 0.34, 0.2, '#6ef7ff'],
      ],
    );
    g.link('Light_Arc', [0, 2.95, s * 0.88], [0, 3.35, s * 0.25], 0.1, '#a8ffff');
    g.box('Light_Eye', [0.36, 2.22, s * 0.16], [0.1, 0.14, 0.12], '#fff4a8');
  }
  g.spiritTail('Light_Discharge', 1.32, '#349fb8', '#8cfaff', 0.45);
}

function buildCultistSpecter(g) {
  // Haunted tomb-acolyte wraith: hooded violet-indigo shroud, ghostly lantern halo, floating talisman strips
  g.ring('Light_Hex_Seal', [0, 0.18, 0], 1.05, 0.11, '#a96ae0', 'y');
  // Tapered spectral robe floating above the floor
  g.stack(
    'Specter_Robe',
    [0, 0.68, 0],
    [
      [0.95, 0.42, 0.88, '#2b1e3f'],
      [0.86, 0.52, 0.8, '#3b2859'],
      [0.98, 0.58, 0.9, '#4c3273'],
      [1.06, 0.44, 0.96, '#5c3c8a'],
    ],
  );
  // Deep pointed hood & glowing hollow eyes
  g.box('Specter_Hood', [-0.04, 2.95, 0], [0.84, 0.76, 0.84], '#362352');
  g.box('Specter_Hood_Peak', [-0.26, 3.44, 0], [0.64, 0.34, 0.62], '#4b3070');
  g.box('Specter_Face_Void', [0.34, 2.86, 0], [0.22, 0.48, 0.52], '#140c21');
  for (const s of sides) {
    g.box('Light_Eye', [0.44, 2.92, s * 0.15], [0.1, 0.14, 0.12], '#d699ff');
    // Spectral draped sleeves & spirit talons
    g.link('Specter_Arm', [0.18, 2.38, s * 0.54], [0.76, 2.02, s * 0.86], 0.24, '#4c3273');
    g.box('Light_Hand', [0.92, 1.98, s * 0.88], [0.22, 0.2, 0.22], '#c388ff');
    // Floating golden-purple curse talismans
    g.box('Talisman', [-0.15, 1.65, s * 1.08], [0.12, 0.68, 0.22], '#d8c390');
    g.box('Light_Sigil', [-0.08, 1.68, s * 1.08], [0.06, 0.42, 0.1], '#c980ff');
  }
  // Floating broken altar halo behind hood
  g.ring('Light_Altar_Halo', [-0.36, 3.05, 0], 0.78, 0.11, '#b876f2', 'x');
  g.spiritTail('Specter_Wisps', 0.72, '#3a2459', '#b574f2', 0.55);
}

// ============================================================
// 2) 6 Basic Elemental Spirits + 6 Abundant Elemental Spirits
// ============================================================

const ELEMENT_PALETTES = {
  Water: {
    deep: '#1b5f94',
    mid: '#3996d4',
    bright: '#74d2f5',
    glow: '#ccf8ff',
    trim: '#e2c574',
  },
  Fire: {
    deep: '#8c2314',
    mid: '#de5222',
    bright: '#ff9638',
    glow: '#fff0ad',
    trim: '#f2c14e',
  },
  Wind: {
    deep: '#236e5b',
    mid: '#44b58f',
    bright: '#8ce8c4',
    glow: '#e4fff4',
    trim: '#e6d68a',
  },
  Lightning: {
    deep: '#33427a',
    mid: '#d4a11e',
    bright: '#ffe04d',
    glow: '#fffbd1',
    trim: '#72d8ff',
  },
  Light: {
    deep: '#9e7c38',
    mid: '#e6c365',
    bright: '#fff0a8',
    glow: '#ffffff',
    trim: '#f5f2e6',
  },
  Dark: {
    deep: '#24143b',
    mid: '#5a2e94',
    bright: '#9a5cf2',
    glow: '#e5ccff',
    trim: '#c9a455',
  },
};

function buildBasicElementalSpirit(g, elementKey) {
  const p = ELEMENT_PALETTES[elementKey];
  g.ring('Light_Element_Seal', [0, 0.2, 0], 0.9, 0.1, p.bright, 'y');
  // Core silhouette customized per element so none look identical
  if (elementKey === 'Water') {
    // Teardrop ocean spirit with orbiting aqua pearl ring
    g.diamond('Spirit_Body', [0, 2.02, 0], 0.54, 0.88, 0.54, p.mid, p.bright);
    g.box('Light_Core', [0, 1.98, 0], [0.42, 0.52, 0.42], p.glow);
    g.ring('Water_Ring', [0, 1.88, 0], 0.94, 0.14, p.bright, 'y', 0.22);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.box(
        'Light_Pearl',
        [Math.cos(a) * 0.96, 1.92 + (i % 2) * 0.18, Math.sin(a) * 0.96],
        [0.22, 0.22, 0.22],
        p.glow,
      );
    }
    g.spiritTail('Water_Tail', 1.15, p.deep, p.bright, 0.42);
  } else if (elementKey === 'Fire') {
    // Blazing flame-crown spirit with sweeping flame crest and embers
    g.stack(
      'Flame_Body',
      [0, 1.15, 0],
      [
        [0.62, 0.36, 0.62, p.deep],
        [0.88, 0.54, 0.88, p.mid],
        [0.74, 0.52, 0.74, p.bright],
        [0.44, 0.48, 0.44, p.glow],
        [0.24, 0.38, 0.24, p.bright],
      ],
    );
    for (const s of sides) {
      g.link('Flame_Wing', [0.05, 1.95, s * 0.46], [-0.32, 2.78, s * 0.95], 0.22, p.mid);
      g.box('Light_Flame_Tip', [-0.36, 2.98, s * 0.98], [0.18, 0.34, 0.18], p.glow);
    }
    g.ring('Light_Ember_Ring', [0, 1.65, 0], 0.96, 0.11, p.bright, 'y', -0.18);
  } else if (elementKey === 'Wind') {
    // Sleek emerald-breeze vortex spirit with twin swept aero-wings
    g.diamond('Wind_Core', [0, 2.15, 0], 0.44, 0.82, 0.44, p.mid, p.glow);
    g.ring('Wind_Swirl_Lo', [0, 1.18, 0], 0.78, 0.13, p.bright, 'y', 0.16);
    g.ring('Wind_Swirl_Hi', [0, 2.38, 0], 0.94, 0.12, p.mid, 'y', -0.2);
    for (const s of sides) {
      g.link('Wind_Wing', [0.1, 2.22, s * 0.44], [-0.55, 2.74, s * 1.18], 0.18, p.bright);
      g.link('Wind_Wing_Trim', [-0.15, 2.02, s * 0.56], [-0.72, 2.35, s * 1.12], 0.14, p.glow);
    }
    g.spiritTail('Wind_Vortex', 1.25, p.deep, p.bright, 0.52);
  } else if (elementKey === 'Lightning') {
    // Sharp angular thunder-prism spirit with zigzag lightning fins
    g.diamond('Light_Volt_Core', [0, 2.12, 0], 0.48, 0.94, 0.48, p.mid, p.glow);
    for (const s of sides) {
      g.link('Volt_Blade_A', [0.08, 2.25, s * 0.54], [0.46, 2.68, s * 0.96], 0.16, p.bright);
      g.link('Volt_Blade_B', [0.46, 2.68, s * 0.96], [-0.18, 3.12, s * 1.12], 0.14, p.glow);
      g.link('Volt_Blade_C', [0.05, 1.85, s * 0.54], [-0.34, 1.28, s * 0.94], 0.15, p.trim);
    }
    g.ring('Volt_Ring', [0, 2.12, 0], 0.92, 0.11, p.trim, 'x', 0.25);
  } else if (elementKey === 'Light') {
    // Radiant seraph-prism spirit with vertical solar halo & folded light vanes
    g.diamond('Light_Radiant_Core', [0, 2.18, 0], 0.46, 0.9, 0.46, p.bright, p.glow);
    g.ring('Light_Solar_Halo', [-0.26, 2.45, 0], 0.92, 0.13, p.mid, 'x');
    for (const s of sides) {
      g.box('Light_Vane_Hi', [-0.08, 2.48, s * 0.86], [0.16, 0.72, 0.32], p.glow);
      g.box('Light_Vane_Lo', [-0.12, 1.72, s * 0.74], [0.14, 0.54, 0.24], p.bright);
    }
    g.box('Light_Crown', [0, 3.28, 0], [0.22, 0.42, 0.22], p.glow);
    g.spiritTail('Light_Dust', 1.25, p.mid, p.glow, 0.34);
  } else {
    // Dark: nocturnal lunar-veil spirit with crescent eclipse & shadowed mantle
    g.diamond('Dark_Core', [0, 2.08, 0], 0.52, 0.84, 0.52, p.deep, p.mid);
    g.box('Light_Core_Slit', [0.36, 2.12, 0], [0.24, 0.48, 0.48], p.bright);
    g.ring('Dark_Eclipse', [-0.28, 2.48, 0], 0.94, 0.14, p.mid, 'x', 0.18);
    for (const s of sides) {
      g.link('Dark_Veil', [0, 2.02, s * 0.48], [-0.42, 1.05, s * 0.98], 0.2, p.deep);
      g.box('Light_Dark_Spore', [0.15, 2.86, s * 0.66], [0.18, 0.36, 0.18], p.bright);
    }
    g.spiritTail('Dark_Wisps', 1.22, p.deep, p.bright, 0.48);
  }
  // Expressive glowing spirit eyes facing +X
  for (const s of sides) {
    g.box('Light_Eye', [0.48, 2.16, s * 0.16], [0.11, 0.16, 0.11], p.glow);
  }
}

function buildAbundantElementalSpirit(g, elementKey) {
  const p = ELEMENT_PALETTES[elementKey];
  // Grand abundant elite silhouette: layered pedestal aura, majestic crowned core,
  // 4-6 orbiting abundance satellites, double gilded energy rings, lush elemental wings/petals
  g.ring('Light_Abundant_Base_Outer', [0, 0.18, 0], 1.48, 0.14, p.mid, 'y');
  g.ring('Light_Abundant_Base_Inner', [0, 0.28, 0], 0.98, 0.12, p.glow, 'y');

  // Rich lower swirling vortex
  g.spiritTail('Abundant_Vortex', 1.42, p.deep, p.bright, 0.72);

  // Regal layered crystalline spirit torso
  g.diamond('Abundant_Body', [0, 2.42, 0], 0.72, 1.24, 0.72, p.mid, p.bright);
  g.diamond('Light_Abundant_Heart', [0.12, 2.45, 0], 0.46, 0.74, 0.46, p.bright, p.glow);

  // Gilded abundance crown & double intersecting orbital rings
  g.ring('Abundant_Gold_Ring', [0, 2.38, 0], 1.32, 0.15, p.trim, 'y', 0.34);
  g.ring('Light_Abundant_Halo', [-0.34, 2.78, 0], 1.36, 0.15, p.bright, 'x', 0.16);
  g.ring('Abundant_Crown', [0, 3.74, 0], 0.56, 0.14, p.trim, 'y');
  g.diamond('Light_Crown_Gem', [0, 4.18, 0], 0.24, 0.46, 0.24, p.bright, p.glow);

  // 6 orbiting elemental abundance prisms / pearls
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ox = Math.cos(a) * 1.42;
    const oz = Math.sin(a) * 1.42;
    const oy = 2.32 + Math.sin(a * 2) * 0.42;
    g.diamond('Light_Orbital_Crystal', [ox, oy, oz], 0.2, 0.42, 0.2, p.bright, p.glow);
    g.box('Abundant_Collar', [ox, oy, oz], [0.28, 0.12, 0.28], p.trim);
  }

  // Element-specific grand wings / crest flourishing for abundant variants
  for (const s of sides) {
    if (elementKey === 'Water') {
      g.link('Water_Tide_Wing', [0, 2.45, s * 0.72], [-0.45, 3.42, s * 1.56], 0.26, p.mid);
      g.link('Water_Tide_Foam', [-0.1, 2.02, s * 0.76], [-0.62, 2.68, s * 1.62], 0.22, p.glow);
      g.link('Water_Cascade', [-0.45, 3.42, s * 1.56], [-0.68, 1.35, s * 1.42], 0.18, p.bright);
    } else if (elementKey === 'Fire') {
      g.link('Fire_Solar_Wing', [0.05, 2.52, s * 0.68], [-0.32, 3.82, s * 1.48], 0.28, p.mid);
      g.link('Fire_Solar_Plume', [-0.08, 2.15, s * 0.72], [-0.48, 3.12, s * 1.62], 0.24, p.bright);
      g.box('Light_Solar_Tip', [-0.34, 4.02, s * 1.52], [0.24, 0.42, 0.24], p.glow);
    } else if (elementKey === 'Wind') {
      g.link('Wind_Upper_Wing', [0.1, 2.75, s * 0.66], [-0.68, 3.85, s * 1.72], 0.22, p.bright);
      g.link('Wind_Mid_Wing', [0, 2.32, s * 0.72], [-0.82, 2.92, s * 1.68], 0.2, p.mid);
      g.link('Wind_Lower_Wing', [-0.08, 1.88, s * 0.68], [-0.72, 1.85, s * 1.45], 0.18, p.glow);
    } else if (elementKey === 'Lightning') {
      g.link('Thunder_Arc_A', [0.12, 2.58, s * 0.68], [0.68, 3.22, s * 1.28], 0.22, p.bright);
      g.link('Thunder_Arc_B', [0.68, 3.22, s * 1.28], [-0.28, 3.92, s * 1.62], 0.2, p.glow);
      g.link('Thunder_Arc_C', [0.08, 2.02, s * 0.68], [-0.52, 1.32, s * 1.38], 0.2, p.trim);
    } else if (elementKey === 'Light') {
      g.box('Light_Seraph_Wing_1', [-0.18, 3.15, s * 1.18], [0.22, 1.32, 0.48], p.glow);
      g.box('Light_Seraph_Wing_2', [-0.26, 2.35, s * 1.46], [0.2, 1.12, 0.42], p.bright);
      g.box('Light_Seraph_Trim', [-0.14, 3.15, s * 1.18], [0.26, 0.22, 0.52], p.trim);
    } else {
      g.link('Dark_Abyss_Wing_1', [0, 2.68, s * 0.72], [-0.54, 3.72, s * 1.58], 0.26, p.deep);
      g.link('Dark_Abyss_Wing_2', [-0.1, 2.12, s * 0.74], [-0.72, 2.52, s * 1.64], 0.22, p.mid);
      g.box('Light_Abyss_Rune', [-0.54, 3.76, s * 1.6], [0.24, 0.38, 0.24], p.bright);
    }
    g.box('Light_Eye', [0.68, 2.58, s * 0.22], [0.12, 0.2, 0.14], p.glow);
  }
}

const LEGACY_SPIRITS = [
  {
    id: 'pebble',
    name: '碎石魔灵',
    color: '#c9a66b',
    portrait: 'pebble',
    model: 'pebble.glb',
    build: buildPebble,
  },
  {
    id: 'riftMote',
    name: '游隙魔灵',
    color: '#8ea9e8',
    portrait: 'rift-mote',
    model: 'rift-mote.glb',
    build: buildRiftMote,
  },
  {
    id: 'riftDarkDust',
    name: '游离暗尘',
    color: '#9b5cf6',
    portrait: 'rift-dark-dust',
    model: 'rift-dark-dust.glb',
    build: buildRiftDarkDust,
  },
  {
    id: 'shardSprite',
    name: '晶簇魔灵',
    color: '#6cd5ee',
    portrait: 'shard-sprite',
    model: 'shard-sprite.glb',
    build: buildShardSprite,
  },
  {
    id: 'conduitWisp',
    name: '导管魔灵',
    color: '#46d4e6',
    portrait: 'conduit-wisp',
    model: 'conduit-wisp.glb',
    build: buildConduitWisp,
  },
  {
    id: 'cultistSpecter',
    name: '祭魂魔灵',
    color: '#9a61b3',
    portrait: 'cultist-specter',
    model: 'cultist-specter.glb',
    build: buildCultistSpecter,
  },
];

const ALL_SPIRITS = [
  ...LEGACY_SPIRITS,
  ...ELEMENTAL_SPIRIT_ENEMIES.map((enemy) => {
    const isAbundant = enemy.id.startsWith('abundant');
    const elementKey = enemy.id.replace(/^(basic|abundant)/, '').replace(/Spirit$/, '');
    return {
      ...enemy,
      build: (g) =>
        isAbundant
          ? buildAbundantElementalSpirit(g, elementKey)
          : buildBasicElementalSpirit(g, elementKey),
    };
  }),
];

async function main() {
  const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
  const modelDir = fileURLToPath(new URL('../../万象异境-体素模型/元素灵体/', import.meta.url));
  const portraitDir = fileURLToPath(new URL('../assets/portraits/', import.meta.url));
  await mkdir(modelDir, { recursive: true });
  await mkdir(portraitDir, { recursive: true });

  for (const spirit of ALL_SPIRITS) {
    const g = geometry();
    spirit.build(g);
    const payload = {
      id: spirit.id,
      name: spirit.name,
      color: spirit.color,
      portrait: spirit.portrait,
      model: spirit.model,
      blocks: g.blocks,
    };
    await writeFile(
      `${modelDir}${spirit.portrait}.json`,
      JSON.stringify(payload, null, 2) + '\n',
      'utf8',
    );
    await writeFile(
      `${portraitDir}${spirit.portrait}.svg`,
      renderVoxelEnemyPortrait(spirit, g.blocks),
      'utf8',
    );
  }

  const pyExe = `${repoRoot}建模工具/.venv/Scripts/python.exe`;
  const pyScript = `${repoRoot}建模工具/build_spirit_enemies.py`;
  const result = spawnSync(pyExe, [pyScript], { stdio: 'inherit' });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
  console.log(`Generated ${ALL_SPIRITS.length} spirit enemies (6 reset + 12 elemental/abundant).`);
}

main();
