/** Repeatable scenery data. The central board and camera are never part of this plan. */
const COLORS = Object.freeze({
  mill: ['#4c5a46', '#72895b', '#8d7a59', '#d9d0b4'],
  ruins: ['#46504c', '#69716a', '#78836a', '#997e52'],
  forest: ['#344d3c', '#567246', '#72915c', '#b2bf87'],
  frost: ['#355363', '#668c9a', '#9cc9d6', '#d5e8eb'],
  forge: ['#383a3b', '#69554a', '#94734e', '#eaa35d'],
  tide: ['#354d57', '#587b7c', '#a7b49c', '#7ed7cd'],
  dynasty: ['#544d3e', '#738158', '#a33d31', '#c4a462'],
  xianxia: ['#425d56', '#71947a', '#92b3a2', '#b6d2bd'],
  castle: ['#454b40', '#727b68', '#a09268', '#943f3b'],
  arcane: ['#40334f', '#6a527f', '#a88ebf', '#d1bd80'],
  metropolis: ['#35424d', '#617582', '#95a8ac', '#71cfd6'],
  nexus: ['#263d4d', '#4a697b', '#8caab6', '#72dbe2'],
  wasteland: ['#68543d', '#998052', '#ad7649', '#584e42'],
  relic: ['#8c754f', '#b89a64', '#d3b77c', '#796b48'],
  'graystone-quarry': ['#4d5259', '#6d747b', '#5e4631', '#9b6bff'],
  'city-market': ['#6e737b', '#9e4b3a', '#694c33', '#f5c878'],
  wilderness: ['#637c47', '#899f58', '#967754', '#e8dfc5'],
  'black-market': ['#272a34', '#4d4446', '#6e1d28', '#5ad1a4'],
  'duel-arena': ['#8c765a', '#b69c78', '#8e3530', '#e8b460'],
  'silver-shield-exhibition': ['#d4d2c8', '#3c6e72', '#a88c4a', '#7bc4be'],
  'clocktower-gallery': ['#ded7c6', '#353a46', '#c49c48', '#ffe094'],
  'clocktower-radiant': ['#f5efe0', '#c8b99d', '#e8bf5a', '#fff3c4'],
  'firmament-cascade': ['#e4eaef', '#4c9eb8', '#d9b560', '#9ef0ff'],
  'mistgrave-town': ['#272131', '#554665', '#83728f', '#c1a4d3'],
  'dragonhusk-sanctum': ['#efe2cb', '#973b39', '#c3a366', '#f3c97c'],
  'dragonhusk-laboratory': ['#d0c0ac', '#493438', '#9c6152', '#d78c62'],
});

function woodlandGrowth(box, random, variant, colors, mill) {
  const [ground, leaves, bark, newLeaves] = colors;
  const x = (random() - 0.5) * 0.52;
  const z = (random() - 0.5) * 0.58;
  const scale = 0.78 + random() * 0.37;
  const wood = mill ? bark : '#574637';
  const darkLeaves = mill ? '#536a40' : '#395b48';
  const tall = (mill ? 1.05 : 1.45) * scale;
  if (variant === 0) {
    box(x, 0.13, z, 0.19, tall, 0.21, wood);
    box(x + 0.18, tall * 0.61, z, 0.41, 0.14, 0.13, wood);
    box(x - 0.18, tall * 0.8, z - 0.07, 0.74 * scale, 0.25, 0.58 * scale, darkLeaves);
    box(x + 0.29, tall * 0.67, z + 0.12, 0.56 * scale, 0.26, 0.5 * scale, leaves);
    box(x - 0.23, tall * 0.8 + 0.23, z - 0.11, 0.46 * scale, 0.21, 0.43 * scale, leaves);
  } else if (variant === 1) {
    box(x, 0.13, z, 0.14, tall * 1.2, 0.14, wood);
    for (let tier = 0; tier < 4; tier++) {
      const width = (0.8 - tier * 0.16) * scale;
      box(
        x - tier * 0.025,
        tall * 0.46 + tier * 0.205 * scale,
        z + tier * 0.016,
        width,
        0.23 * scale,
        width * 0.82,
        tier < 2 ? darkLeaves : leaves,
      );
    }
  } else {
    const stump = variant === 2;
    if (stump) {
      box(x - 0.26, 0.15, z, 0.26, 0.32 * scale, 0.25, wood);
      box(x - 0.26, 0.15 + 0.32 * scale, z, 0.21, 0.035, 0.2, mill ? newLeaves : '#927a56');
    }
    box(x + 0.19, 0.15, z + 0.2, 0.46 * scale, 0.25 * scale, 0.35, darkLeaves);
    box(x - 0.11, 0.17, z - 0.24, 0.42, 0.28 * scale, 0.3, leaves);
    box(x + 0.27, 0.15, z - 0.21, 0.35, 0.12, 0.28, ground);
  }
}

export function planPeriphery(map, occupied = () => false) {
  const colors = COLORS[map] || COLORS.ruins;
  const boxes = [],
    patches = [];
  let seed = [...map].reduce((value, char) => value * 31 + char.charCodeAt(0), 719) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let skipped = 0;
  function tile(x, z) {
    const occupiedSamples = [
      [0, 0],
      [-0.55, -0.55],
      [0.55, 0.55],
      [-0.55, 0.55],
      [0.55, -0.55],
    ];
    if (occupiedSamples.some(([dx, dz]) => occupied(x + dx, z + dz))) {
      skipped++;
      return;
    }
    patches.push({ x, z });
    const variant = Math.floor(random() * 4);
    const color = (index) => colors[index];
    const box = (dx, y, dz, w, h, d, ink, glow = false, kind = 0) => {
      const px = x + dx,
        pz = z + dz;
      if (Math.abs(px) - w / 2 < 6.55 && Math.abs(pz) - d / 2 < 5.55) return;
      boxes.push({ x: px, y, z: pz, w, h, d, color: ink, glow, kind });
    };
    const rocks = (ink, height = 0.45) => {
      for (let n = 0; n < 7; n++)
        box(
          (random() - 0.5) * 1.2,
          0.06,
          (random() - 0.5) * 1.2,
          0.3 + random() * 0.45,
          0.12 + random() * height,
          0.3 + random() * 0.45,
          ink,
        );
    };
    const plant = (dx, dz, ink, height = 1.15) => {
      box(dx, 0.1, dz, 0.13, height, 0.13, color(0));
      for (let level = 0; level < 3; level++)
        box(
          dx + (level % 2 ? 0.12 : -0.08),
          0.48 + (level * height) / 3,
          dz,
          1.05 - level * 0.19,
          0.2,
          0.8 - level * 0.13,
          ink,
        );
    };
    const roof = (ink) => {
      for (let n = 0; n < 5; n++) box(0, 0.7 + n * 0.11, 0, 1.5, 0.13, 1.55 - n * 0.28, ink);
      box(0, 1.26, 0, 1.55, 0.08, 0.09, color(3));
    };
    box(0, 0.015, 0, 1.55, 0.08, 1.55, color(0));
    switch (map) {
      case 'mill':
      case 'forest':
        box(0, 0.09, 0, 1.48, 0.07, 1.48, color(1));
        woodlandGrowth(box, random, variant, colors, map === 'mill');
        rocks(color(0), 0.2);
        break;
      case 'xianxia':
        box(0, 0.09, 0, 1.48, 0.07, 1.48, color(1));
        if (variant === 0) {
          for (const dx of [-0.5, 0.5])
            for (const dz of [-0.5, 0.5]) box(dx, 0.1, dz, 0.09, 0.65, 0.09, color(2));
          roof('#355c58');
        } else {
          plant(-0.2, 0.18, color(2), 0.9);
          plant(0.46, -0.35, color(1), 0.68);
          rocks(color(0), 0.2);
        }
        break;
      case 'dynasty':
        box(0, 0.1, 0, 1.4, 0.12, 1.4, color(1));
        if (variant < 2) {
          for (const dx of [-0.52, 0.52]) box(dx, 0.12, 0, 0.1, 0.65, 0.1, color(2));
          roof('#79603e');
          box(0, 0.25, 0.3, 0.32, 0.35, 0.32, color(2));
          box(0, 0.34, 0.48, 0.22, 0.17, 0.025, color(3), true);
        } else {
          plant(0, 0, variant === 2 ? '#6f8753' : '#c4929e', 0.85);
          rocks('#a6a28a', 0.2);
        }
        break;
      case 'metropolis':
        if (variant < 3) {
          const h = 0.8 + random() * 0.8;
          box(0, 0.1, 0, 1.38, h, 1.4, color(1));
          box(0, h + 0.1, 0, 1.5, 0.08, 1.5, color(2));
          box(-0.35, h + 0.2, -0.25, 0.42, 0.2, 0.5, color(0));
          for (let n = 0; n < 4; n++) {
            box(-0.48 + n * 0.32, 0.35, 0.72, 0.21, 0.32, 0.03, color(3), true);
            box(0, h + 0.15, -0.4 + n * 0.24, 0.55, 0.035, 0.08, color(0));
          }
        } else {
          box(0, 0.12, 0, 0.9, 0.4, 1.4, color(2));
          box(0, 0.52, -0.15, 0.75, 0.24, 0.75, '#294954');
          for (const dx of [-0.5, 0.5])
            for (const dz of [-0.5, 0.5]) box(dx, 0.14, dz, 0.16, 0.28, 0.26, '#252a2f');
        }
        break;
      case 'nexus':
      case 'forge':
        for (const dx of [-0.4, 0.4]) {
          box(dx, 0.1, 0, 0.6, 0.75 + variant * 0.12, 1.35, color(1));
          for (let n = 0; n < 5; n++)
            box(
              dx,
              0.9 + variant * 0.12,
              -0.45 + n * 0.22,
              0.5,
              0.035,
              0.06,
              color(3),
              n % 2 === 0,
            );
          box(dx - 0.32, 0.15, 0, 0.08, 0.07, 1.55, color(2));
        }
        if (map === 'forge') box(0, 0.1, 0, 0.16, 0.06, 1.5, color(3), true, 2);
        break;
      case 'arcane':
      case 'frost':
        rocks(color(1), 0.45);
        for (let n = 0; n < 5; n++) {
          const dx = (random() - 0.5) * 1.1,
            dz = (random() - 0.5) * 1.1;
          const h = 0.5 + random() * 0.8;
          box(dx, 0.1, dz, 0.27, h, 0.27, color(2));
          box(dx, h + 0.1, dz, 0.14, 0.15, 0.14, color(3), true);
        }
        if (map === 'arcane' && variant === 0)
          for (let n = 0; n < 4; n++)
            box(0.4, 0.1 + n * 0.1, 0.35, 0.6, 0.08, 0.45, n % 2 ? color(3) : color(1));
        break;
      case 'wasteland':
        box(0, 0.09, 0, 1.52, 0.12, 1.5, color(1));
        rocks(color(2), 0.45);
        if (variant < 2) {
          box(0.15, 0.35, -0.15, 1.05, 0.12, 1.15, color(0));
          box(-0.4, 0.1, 0.45, 0.35, 0.7, 0.35, color(3));
          for (let n = 0; n < 4; n++) box(-0.5 + n * 0.32, 0.53, -0.15, 0.05, 0.06, 1.1, color(2));
        }
        break;
      case 'graystone-quarry':
        rocks(color(1), 0.34);
        if (variant === 0) {
          for (let tier = 0; tier < 3; tier++)
            box(
              0,
              0.1 + tier * 0.22,
              tier * 0.12 - 0.15,
              1.15 - tier * 0.25,
              0.22,
              0.9 - tier * 0.15,
              color(1),
            );
        } else if (variant === 1) {
          box(-0.38, 0.1, -0.32, 0.14, 0.85, 0.14, color(2));
          box(0.38, 0.1, -0.32, 0.14, 0.85, 0.14, color(2));
          box(0, 0.88, -0.32, 1.0, 0.12, 0.18, color(2));
        } else if (variant === 2) {
          for (let n = 0; n < 3; n++)
            box(
              -0.3 + n * 0.3,
              0.1,
              n % 2 ? 0.2 : -0.2,
              0.18,
              0.28 + n * 0.12,
              0.18,
              color(3),
              true,
            );
        } else {
          box(0, 0.1, -0.22, 0.72, 0.42, 0.54, color(2));
          box(0, 0.1, 0.35, 0.9, 0.08, 0.14, color(0));
        }
        break;
      case 'wilderness':
        rocks(color(2), 0.28);
        for (let tuft = 0; tuft < 4; tuft++)
          box(
            -0.3 + tuft * 0.2,
            0.1,
            tuft % 2 ? 0.2 : -0.2,
            0.12,
            0.25 + random() * 0.2,
            0.12,
            color(1),
            true,
          );
        break;
      case 'city-market':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          box(0, 0.17, -0.15, 1.24, 0.68, 0.96, color(2));
          box(0, 0.85, -0.15, 1.36, 0.22, 1.08, color(1));
          box(0, 1.07, -0.15, 0.92, 0.2, 0.76, color(1));
        } else if (variant === 1) {
          for (const dx of [-0.42, 0.42]) box(dx, 0.17, -0.25, 0.1, 0.72, 0.1, color(2));
          box(0, 0.84, -0.05, 1.15, 0.08, 0.82, '#3b5d8a');
          box(0, 0.17, 0.22, 0.88, 0.32, 0.44, color(2));
        } else if (variant === 2) {
          box(-0.22, 0.17, 0, 0.14, 0.82, 0.14, '#3b4047');
          box(-0.22, 0.99, 0, 0.24, 0.22, 0.24, color(3), true);
          box(0.28, 0.17, 0.12, 0.44, 0.26, 0.44, color(1));
        } else {
          box(-0.26, 0.17, -0.2, 0.36, 0.38, 0.36, color(2));
          box(0.24, 0.17, 0.22, 0.42, 0.3, 0.42, '#486b42');
          rocks(color(0), 0.18);
        }
        break;
      case 'black-market':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          box(-0.34, 0.17, -0.2, 0.48, 0.88, 0.88, color(1));
          box(0.32, 0.17, 0.15, 0.42, 0.44, 0.42, '#473426');
        } else if (variant === 1) {
          for (const dx of [-0.36, 0.36]) box(dx, 0.17, -0.2, 0.1, 0.7, 0.1, '#33251b');
          box(0, 0.82, -0.1, 1.06, 0.08, 0.86, color(2));
          box(-0.18, 0.17, 0.18, 0.38, 0.34, 0.38, '#594230');
        } else if (variant === 2) {
          box(0, 0.17, 0, 0.36, 0.36, 0.36, '#2b3038');
          box(0, 0.53, 0, 0.22, 0.24, 0.22, color(3), true);
          rocks(color(1), 0.24);
        } else {
          box(-0.2, 0.17, -0.1, 0.56, 0.4, 0.56, color(1));
          box(0.25, 0.17, 0.22, 0.46, 0.26, 0.46, '#214e54');
          rocks(color(0), 0.22);
        }
        break;
      case 'duel-arena':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0 || variant === 1) {
          for (let row = 0; row < 3; row++) {
            box(0, 0.13 + row * 0.22, -0.4 + row * 0.14, 1.38, 0.2, 0.38, color(1));
          }
          if (variant === 0) {
            box(-0.46, 0.57, -0.36, 0.12, 0.72, 0.12, '#473426');
            box(-0.46, 1.05, -0.32, 0.34, 0.44, 0.08, color(2));
          }
        } else if (variant === 2) {
          box(0, 0.17, 0, 0.34, 0.36, 0.34, '#473426');
          box(0, 0.53, 0, 0.24, 0.2, 0.24, color(3), true);
          rocks(color(1), 0.2);
        } else {
          rocks(color(0), 0.24);
          box(-0.26, 0.17, -0.1, 0.42, 0.32, 0.42, color(1));
        }
        break;
      case 'silver-shield-exhibition':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          box(-0.36, 0.17, -0.16, 0.44, 0.62, 0.44, color(0));
          box(-0.36, 0.79, -0.16, 0.32, 0.22, 0.32, color(3), true);
          box(0.28, 0.17, 0.16, 0.38, 0.38, 0.38, color(2));
        } else if (variant === 1) {
          box(0, 0.14, 0, 1.24, 0.04, 0.68, color(1));
          box(-0.34, 0.18, -0.22, 0.28, 0.56, 0.28, color(2));
        } else if (variant === 2) {
          box(0, 0.17, 0, 0.34, 0.52, 0.34, color(2));
          box(0, 0.69, 0, 0.22, 0.24, 0.22, color(3), true);
        } else {
          box(-0.22, 0.17, -0.14, 0.48, 0.42, 0.48, color(0));
          box(0.26, 0.17, 0.22, 0.42, 0.28, 0.42, color(1));
        }
        break;
      case 'clocktower-gallery':
      case 'clocktower-radiant':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(1));
        if (variant === 0) {
          box(-0.34, 0.17, -0.18, 0.42, 0.92, 0.42, color(0));
          box(-0.34, 1.09, -0.18, 0.52, 0.12, 0.52, color(2));
          box(0.28, 0.17, 0.18, 0.36, 0.36, 0.36, color(2));
        } else if (variant === 1) {
          box(0, 0.17, 0, 0.82, 0.14, 0.82, color(2));
          box(0, 0.31, 0, 0.24, 0.48, 0.24, color(0));
          box(0, 0.79, 0, 0.2, 0.22, 0.2, color(3), true);
        } else if (variant === 2) {
          for (let step = 0; step < 3; step++) {
            box(
              0,
              0.15 + step * 0.18,
              -0.35 + step * 0.24,
              1.15 - step * 0.18,
              0.18,
              0.34,
              color(0),
            );
          }
        } else {
          box(-0.26, 0.17, 0, 0.16, 0.78, 0.16, color(1));
          box(-0.26, 0.95, 0, 0.24, 0.24, 0.24, color(3), true);
          box(0.26, 0.17, 0.14, 0.44, 0.32, 0.44, color(2));
        }
        break;
      case 'firmament-cascade':
        box(0, 0.08, 0, 1.48, 0.08, 1.48, color(1));
        if (variant === 0) {
          box(0, 0.16, -0.1, 1.12, 0.18, 1.12, color(0));
          box(-0.34, 0.34, -0.16, 0.22, 0.72, 0.22, color(0));
          box(-0.34, 1.06, -0.16, 0.3, 0.1, 0.3, color(2));
          box(0.28, 0.34, 0.16, 0.26, 0.22, 0.26, color(3), true);
        } else if (variant === 1) {
          for (let step = 0; step < 3; step++) {
            box(
              0,
              0.14 + step * 0.16,
              -0.3 + step * 0.22,
              1.18 - step * 0.18,
              0.16,
              0.38,
              step % 2 ? color(0) : color(1),
            );
          }
          box(0, 0.64, 0.14, 0.24, 0.12, 0.24, color(2));
        } else if (variant === 2) {
          box(0, 0.16, 0, 0.72, 0.14, 0.72, color(0));
          box(0, 0.3, 0, 0.24, 0.52, 0.24, color(2));
          box(0, 0.82, 0, 0.22, 0.22, 0.22, color(3), true);
        } else {
          rocks(color(0), 0.28);
          box(0.24, 0.16, -0.18, 0.42, 0.18, 0.42, color(2));
        }
        break;
      case 'mistgrave-town':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          for (const side of [-1, 1]) box(side * 0.28, 0.17, -0.1, 0.12, 0.55, 0.12, color(1));
          box(0, 0.72, -0.1, 0.72, 0.12, 0.38, color(2));
        } else if (variant === 1) {
          box(0, 0.17, -0.12, 0.9, 0.22, 0.8, color(1));
          box(-0.08, 0.4, -0.12, 0.6, 0.56, 0.42, color(2));
          box(0.02, 0.99, -0.12, 0.24, 0.16, 0.24, color(3), true);
        } else if (variant === 2) {
          for (let row = 0; row < 3; row++) {
            box(
              0,
              0.17 + row * 0.14,
              -0.28 + row * 0.2,
              1.2 - row * 0.16,
              0.12,
              0.28,
              color(row % 2),
            );
          }
        } else {
          box(-0.24, 0.17, -0.1, 0.2, 0.64, 0.2, color(1));
          box(0.25, 0.17, -0.1, 0.2, 0.46, 0.2, color(2));
          box(0, 0.58, 0.18, 0.62, 0.08, 0.12, color(3), true);
        }
        break;
      case 'dragonhusk-sanctum':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          box(-0.35, 0.17, -0.12, 0.18, 0.94, 0.18, color(1));
          box(0.35, 0.17, -0.12, 0.18, 0.94, 0.18, color(1));
          box(0, 1.03, -0.12, 0.82, 0.14, 0.22, color(2), true);
        } else if (variant === 1) {
          for (let level = 0; level < 3; level++) {
            box(
              0,
              0.17 + level * 0.22,
              0,
              1.15 - level * 0.2,
              0.18,
              0.86 - level * 0.14,
              level % 2 ? color(2) : color(1),
            );
          }
          box(0, 0.89, 0, 0.28, 0.24, 0.28, color(3), true);
        } else if (variant === 2) {
          box(0, 0.17, 0, 0.78, 0.16, 0.78, color(2));
          box(0, 0.32, 0, 0.28, 0.55, 0.28, color(1));
          box(0, 0.89, 0, 0.3, 0.22, 0.3, color(3), true);
        } else {
          rocks(color(1), 0.22);
          box(0.18, 0.52, -0.12, 0.16, 0.72, 0.16, color(2));
          box(0.18, 0.98, -0.12, 0.54, 0.1, 0.54, color(3), true);
        }
        break;
      case 'dragonhusk-laboratory':
        box(0, 0.09, 0, 1.48, 0.08, 1.48, color(0));
        if (variant === 0) {
          box(0, 0.17, 0, 0.98, 0.86, 0.68, color(1));
          box(0, 0.98, 0, 1.12, 0.12, 0.8, color(2));
          box(0.22, 0.52, 0.35, 0.16, 0.48, 0.08, color(3), true);
        } else if (variant === 1) {
          box(-0.36, 0.17, -0.12, 0.16, 0.75, 0.16, color(1));
          box(0, 0.17, -0.12, 0.16, 0.55, 0.16, color(2));
          box(0.36, 0.17, -0.12, 0.16, 0.84, 0.16, color(1));
          box(0, 0.94, -0.12, 1.02, 0.13, 0.2, color(2));
        } else if (variant === 2) {
          box(-0.24, 0.17, 0, 0.38, 0.58, 0.38, color(1));
          box(-0.24, 0.77, 0, 0.45, 0.1, 0.45, color(2));
          box(0.28, 0.17, 0.18, 0.4, 0.42, 0.4, color(0));
          box(0.28, 0.6, 0.18, 0.14, 0.28, 0.14, color(3), true);
        } else {
          rocks(color(1), 0.26);
          box(-0.3, 0.45, -0.12, 0.72, 0.1, 0.18, color(2));
          box(0.26, 0.17, 0.2, 0.14, 0.76, 0.14, color(3), true);
        }
        break;
      case 'castle':
      case 'relic':
      case 'ruins':
      case 'tide':
      default:
        rocks(color(1), 0.36);
        for (let row = 0; row < 3 + variant; row++)
          box(
            (row % 2) * 0.08,
            0.1 + row * 0.17,
            -0.45,
            1.4 - row * 0.1,
            0.16,
            0.42,
            row % 2 ? color(1) : color(2),
          );
        if (variant % 2 === 0) {
          box(0.42, 0.1, 0.35, 0.45, 0.7, 0.45, color(2));
          box(0.42, 0.8, 0.35, 0.6, 0.12, 0.6, color(3));
        } else if (map === 'castle') {
          box(0.3, 0.12, 0.35, 0.5, 0.45, 0.5, '#877044');
          box(0.3, 0.57, 0.35, 0.56, 0.04, 0.56, '#ac9564');
        }
        break;
    }
  }
  for (const side of [-1, 1]) {
    for (let col = 0; col < 10; col++)
      for (let row = -10; row <= 10; row++) tile(side * (7.5 + col * 1.75), row * 1.75);
    for (let row = 0; row < 7; row++)
      for (let col = -3; col <= 3; col++) tile(col * 1.75, side * (6.6 + row * 1.75));
  }
  return { boxes, patches, skipped, bounds: { x: 24.3, z: 18.6 } };
}
