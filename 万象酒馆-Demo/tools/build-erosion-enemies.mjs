import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EROSION_ENEMIES, EROSION_BOSSES } from '../src/content/erosion-adversaries.js';
import { shade, renderVoxelEnemyPortrait } from './voxel-enemy-art.mjs';

const TIER_BOUNDS = {
  mob: [45, 80],
  elite: [105, 165],
  boss: [195, 290],
};

const obsidian = '#23202b';
const obsidianLight = '#383244';
const violetCrystal = '#7d46a8';
const violetBright = '#b574eb';
const boneSpike = '#8a8594';
const boneLight = '#aca6b8';
const glowCore = '#d79bff';
const glowEye = '#f0c8ff';

function createErosionBuilder() {
  const blocks = [];

  const add = (group, x, y, z, w, d, h, color) => {
    blocks.push({
      group,
      x: +x.toFixed(3),
      y: Math.max(0.02, +y.toFixed(3)),
      z: +z.toFixed(3),
      w: Math.max(0.08, +w.toFixed(3)),
      d: Math.max(0.08, +d.toFixed(3)),
      h: Math.max(0.08, +h.toFixed(3)),
      color,
    });
  };

  const pair = (group, x, y, z, w, d, h, color) => {
    add(group, x, y, z, w, d, h, color);
    add(group, x, y, -z, w, d, h, shade(color, 0.9));
  };

  const spikeLine = (group, a, b, thick, color, steps = 3) => {
    for (let i = 0; i < steps; i++) {
      const t = steps === 1 ? 0 : i / (steps - 1);
      const scale = 1 - t * 0.45;
      add(
        group,
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        thick * scale,
        thick * scale,
        thick * scale,
        i % 2 ? shade(color, 0.88) : color,
      );
    }
  };

  const eyes = (x, y, zSpread, size = 0.22, color = glowEye) => {
    pair('Eyes', x, y, zSpread, 0.16, size, size, color);
  };

  const latticeRibs = (group, cx, cy, cz, rx, ry, rz, count, color) => {
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      add(
        group,
        cx + Math.cos(a) * rx,
        cy + Math.sin(a * 2) * ry * 0.35,
        cz + Math.sin(a) * rz,
        0.24,
        0.24,
        0.34 + (i % 3) * 0.14,
        i % 2 ? shade(color, 1.12) : color,
      );
    }
  };

  return { blocks, add, pair, spikeLine, eyes, latticeRibs };
}

function buildErosionBlocks(enemy) {
  const { blocks, add, pair, spikeLine, eyes, latticeRibs } = createErosionBuilder();

  switch (enemy.id) {
    // ======================== MOBS (45..80) ========================
    case 'erosionSapper': {
      // 蚀鳞掘岩甲虫：低伏黑曜岩甲壳、灰岩骨刺、暗紫晶核与前冲凿颚
      pair('Legs', 0.85, 0.08, 1.05, 0.48, 0.42, 0.56, obsidian);
      pair('Legs', 0.0, 0.08, 1.18, 0.52, 0.44, 0.62, obsidianLight);
      pair('Legs', -0.9, 0.08, 1.02, 0.48, 0.42, 0.54, obsidian);
      add('Carapace', -0.25, 0.52, 0, 2.35, 1.78, 0.68, obsidian);
      add('Carapace', -0.1, 1.18, 0, 1.95, 1.48, 0.52, obsidianLight);
      add('Carapace', 1.15, 0.58, 0, 1.05, 1.24, 0.62, obsidian);
      for (let r = -2; r <= 2; r++) {
        add(
          'Carapace',
          -0.15 + r * 0.42,
          1.54,
          0,
          0.24,
          1.62,
          0.18,
          r % 2 ? obsidianLight : obsidian,
        );
      }
      pair('Spikes', -0.8, 1.66, 0.46, 0.26, 0.26, 1.15, boneSpike);
      pair('Spikes', -0.15, 1.68, 0.54, 0.28, 0.28, 1.52, boneLight);
      pair('Spikes', 0.52, 1.64, 0.42, 0.24, 0.24, 1.05, boneSpike);
      spikeLine('Spikes', [-0.95, 1.62, 0], [-1.75, 3.38, 0], 0.24, boneLight, 4);
      add('Crystal', 0.15, 1.66, 0, 0.42, 0.42, 1.65, violetCrystal);
      latticeRibs('Crystal', 0.05, 1.48, 0, 1.05, 0.35, 0.95, 8, violetCrystal);
      add('Core', 0.55, 1.02, 0, 0.46, 0.54, 0.46, glowCore);
      eyes(1.58, 1.04, 0.36, 0.2, glowEye);
      pair('Crystal', 1.88, 0.62, 0.42, 0.78, 0.26, 0.28, violetBright);
      spikeLine('Spikes', [1.9, 0.65, 0.52], [2.55, 0.48, 0.22], 0.2, boneSpike, 3);
      spikeLine('Spikes', [1.9, 0.65, -0.52], [2.55, 0.48, -0.22], 0.2, boneSpike, 3);
      add('Spikes', -1.55, 0.85, 0, 0.48, 0.45, 0.75, boneSpike);
      break;
    }

    case 'erosionStalker': {
      // 蚀鳞裂影潜行者：修长潜行躯干、背脊暗紫晶刺、双侧骨刺刃翼与暗影利爪
      pair('Legs', 0.78, 0.08, 0.78, 0.38, 0.36, 0.92, obsidian);
      pair('Legs', 0.84, 0.52, 0.78, 0.32, 0.32, 0.42, boneSpike);
      pair('Legs', 1.08, 0.08, 0.84, 0.24, 0.22, 0.26, boneLight);
      pair('Legs', -0.78, 0.08, 0.82, 0.4, 0.38, 0.98, obsidianLight);
      pair('Legs', -0.72, 0.56, 0.82, 0.34, 0.34, 0.44, boneSpike);
      pair('Legs', -0.52, 0.08, 0.88, 0.24, 0.22, 0.24, boneLight);
      add('Body', -0.1, 0.96, 0, 2.2, 1.12, 0.66, obsidian);
      add('Body', 0.82, 1.42, 0, 1.05, 0.94, 0.68, obsidianLight);
      add('Body', -0.95, 1.14, 0, 0.95, 0.88, 0.54, obsidianLight);
      for (let r = -3; r <= 3; r++) {
        add('Body', -0.15 + r * 0.36, 1.32, 0, 0.22, 1.26, 0.22, boneSpike);
      }
      add('Head', 1.48, 1.88, 0, 0.96, 0.78, 0.58, obsidian);
      add('Head', 1.98, 1.76, 0, 0.56, 0.52, 0.38, obsidianLight);
      eyes(1.92, 2.08, 0.28, 0.18, glowEye);
      pair('Spikes', 1.28, 2.42, 0.26, 0.22, 0.22, 0.88, boneLight);
      for (let i = 0; i < 8; i++) {
        add(
          'Crystal',
          -1.25 + i * 0.38,
          1.56 + i * 0.1,
          0,
          0.26,
          0.3,
          0.98 + (i % 2) * 0.34,
          violetCrystal,
        );
      }
      latticeRibs('Crystal', 0.12, 1.58, 0, 1.05, 0.42, 0.88, 12, violetBright);
      for (const s of [-1, 1]) {
        spikeLine('Spikes', [0.15, 1.62, s * 0.58], [-0.55, 2.55, s * 1.38], 0.22, boneSpike, 6);
        spikeLine(
          'Crystal',
          [0.05, 1.45, s * 0.55],
          [-0.35, 2.15, s * 1.18],
          0.18,
          violetBright,
          5,
        );
      }
      add('Core', 0.45, 1.52, 0, 0.38, 0.42, 0.42, glowCore);
      spikeLine('Crystal', [-1.15, 1.25, 0], [-2.15, 1.85, 0], 0.24, violetBright, 5);
      break;
    }

    case 'erosionWeaver': {
      // 蚀鳞暗晶织咒体：浮空暗晶核心、环绕紫晶棱柱、灰岩骨刺冠与蚀脉法环
      add('Crystal', 0, 0.35, 0, 0.82, 0.82, 0.45, violetCrystal);
      add('Crystal', 0, 0.72, 0, 0.58, 0.58, 0.42, violetBright);
      add('Body', 0, 1.12, 0, 1.24, 1.24, 0.88, obsidian);
      add('Body', 0, 1.54, 0, 1.02, 1.02, 0.56, obsidianLight);
      pair('Body', 0.38, 1.62, 0.68, 0.36, 0.36, 0.72, obsidian);
      add('Core', 0, 1.98, 0, 0.88, 0.88, 0.88, glowCore);
      add('Core', 0.42, 2.08, 0, 0.46, 0.52, 0.52, glowEye);
      add('Head', 0.18, 2.86, 0, 0.92, 0.92, 0.72, obsidianLight);
      add('Head', 0.34, 2.74, 0, 0.58, 0.62, 0.46, obsidian);
      eyes(0.62, 3.12, 0.32, 0.2, glowEye);
      latticeRibs('Crystal', 0, 2.05, 0, 1.25, 0.65, 1.25, 18, violetCrystal);
      latticeRibs('Core', 0, 1.15, 0, 0.95, 0.25, 0.95, 10, glowCore);
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 + 0.35;
        add(
          'Crystal',
          Math.cos(ang) * 1.18,
          1.75 + (i % 2) * 0.42,
          Math.sin(ang) * 1.18,
          0.34,
          0.34,
          1.25,
          i % 2 ? violetBright : violetCrystal,
        );
        add(
          'Spikes',
          Math.cos(ang) * 0.85,
          2.92 + (i % 2) * 0.25,
          Math.sin(ang) * 0.85,
          0.22,
          0.22,
          0.72,
          boneSpike,
        );
      }
      pair('Spikes', 0.05, 3.55, 0.38, 0.22, 0.22, 0.82, boneLight);
      pair('Spikes', -0.15, 3.58, 0.22, 0.22, 0.22, 0.92, boneSpike);
      add('Spikes', -0.15, 3.58, 0, 0.24, 0.24, 0.95, boneSpike);
      break;
    }

    // ======================== ELITES (105..165) ========================
    case 'erosionVanguard': {
      // 蚀鳞破阵先锋：高大重甲先锋、黑曜肩甲与背刺、暗紫晶核与巨型裂镰
      for (const s of [-1, 1]) {
        add('Legs', 0.15, 0.08, s * 0.62, 0.56, 0.56, 1.48, obsidian);
        add('Legs', 0.22, 0.72, s * 0.62, 0.46, 0.46, 0.52, boneSpike);
        add('Legs', 0.45, 0.08, s * 0.64, 0.34, 0.38, 0.34, obsidianLight);
        add('Armor', 0.05, 2.55, s * 1.08, 0.88, 0.64, 0.68, obsidian);
        add('Armor', 0.08, 2.98, s * 1.16, 0.76, 0.56, 0.42, obsidianLight);
        spikeLine('Spikes', [-0.05, 3.45, s * 0.42], [-0.35, 4.35, s * 0.58], 0.24, boneLight, 6);
        spikeLine(
          'Crystal',
          [0.05, 3.18, s * 1.18],
          [-0.35, 4.18, s * 1.48],
          0.24,
          violetBright,
          6,
        );
      }
      add('Armor', 0, 1.52, 0, 1.32, 1.72, 1.28, obsidianLight);
      add('Armor', 0.18, 2.15, 0, 1.18, 1.48, 0.86, obsidian);
      for (let r = -2; r <= 2; r++) {
        add('Armor', 0.56, 1.68 + r * 0.28, 0, 0.22, 1.32, 0.18, obsidianLight);
      }
      add('Core', 0.58, 2.02, 0, 0.46, 0.52, 0.52, glowCore);
      add('Core', 0.64, 2.08, 0, 0.28, 0.32, 0.32, glowEye);
      add('Head', 0.12, 2.82, 0, 1.04, 1.02, 0.82, obsidian);
      add('Head', 0.36, 2.75, 0, 0.72, 0.78, 0.48, obsidianLight);
      eyes(0.62, 3.12, 0.34, 0.22, glowEye);
      latticeRibs('Crystal', 0.05, 2.22, 0, 1.15, 0.55, 1.25, 24, violetCrystal);
      latticeRibs('Core', 0.05, 1.45, 0, 1.02, 0.35, 1.08, 12, glowCore);
      for (let i = 0; i < 8; i++) {
        spikeLine(
          'Spikes',
          [-0.45, 2.35 + (i % 3) * 0.24, (i - 3.5) * 0.32],
          [-1.15, 3.25 + (i % 2) * 0.32, (i - 3.5) * 0.42],
          0.24,
          boneSpike,
          4,
        );
      }
      spikeLine('Crystal', [0.45, 2.15, -1.05], [1.65, 2.45, -1.55], 0.28, violetCrystal, 8);
      spikeLine('Crystal', [1.65, 2.45, -1.55], [2.25, 1.25, -1.05], 0.24, violetBright, 8);
      spikeLine('Spikes', [0.48, 2.05, 1.05], [1.65, 2.35, 1.55], 0.24, boneLight, 8);
      spikeLine('Crystal', [1.65, 2.35, 1.55], [2.05, 1.35, 1.18], 0.22, violetBright, 6);
      break;
    }

    case 'erosionCrystallizer': {
      // 蚀鳞晶核祭司：浮空祭袍骸架、悬浮紫晶环簇、胸口高能晶核与骨刺冠冕
      add('Armor', -0.25, 0.42, 0, 1.48, 1.48, 0.45, obsidian);
      add('Armor', -0.1, 0.88, 0, 1.28, 1.28, 0.86, obsidianLight);
      add('Body', 0, 1.75, 0, 1.16, 1.24, 0.95, obsidian);
      add('Body', 0.12, 2.15, 0, 1.02, 1.08, 0.68, obsidianLight);
      for (let r = -2; r <= 2; r++) {
        add(
          'Armor',
          -0.15,
          0.65 + r * 0.26,
          0,
          1.42 - Math.abs(r) * 0.1,
          1.42 - Math.abs(r) * 0.1,
          0.2,
          obsidian,
        );
      }
      add('Core', 0.45, 2.08, 0, 0.64, 0.64, 0.64, glowCore);
      add('Core', 0.58, 2.12, 0, 0.38, 0.42, 0.42, glowEye);
      add('Head', 0.08, 2.75, 0, 0.98, 0.98, 0.78, obsidianLight);
      add('Head', 0.28, 2.68, 0, 0.68, 0.72, 0.48, obsidian);
      eyes(0.56, 3.02, 0.34, 0.22, glowEye);
      latticeRibs('Crystal', 0, 2.15, 0, 1.42, 0.75, 1.35, 24, violetCrystal);
      latticeRibs('Core', 0, 1.55, 0, 1.18, 0.45, 1.18, 14, glowCore);
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6;
        add(
          'Crystal',
          Math.cos(angle) * 1.45,
          2.18 + Math.sin(angle) * 0.82,
          Math.sin(angle) * 1.35,
          0.36,
          0.36,
          1.35,
          i % 2 ? violetBright : violetCrystal,
        );
        add(
          'Crystal',
          Math.cos(angle) * 1.45,
          3.18 + Math.sin(angle) * 0.62,
          Math.sin(angle) * 1.35,
          0.22,
          0.22,
          0.55,
          glowCore,
        );
      }
      for (let i = -3; i <= 3; i++) {
        spikeLine(
          'Spikes',
          [-0.05, 3.45, i * 0.28],
          [-0.25, 4.45 - Math.abs(i) * 0.14, i * 0.36],
          0.24,
          boneLight,
          5,
        );
      }
      for (const s of [-1, 1]) {
        spikeLine(
          'Crystal',
          [0.35, 2.15, s * 0.88],
          [1.25, 2.85, s * 1.25],
          0.26,
          violetCrystal,
          6,
        );
        spikeLine('Spikes', [0.25, 2.05, s * 0.88], [0.95, 1.45, s * 1.18], 0.22, boneSpike, 5);
      }
      spikeLine('Spikes', [-0.35, 1.95, 0], [-1.45, 3.05, 0], 0.24, boneSpike, 7);
      break;
    }

    case 'erosionRavager': {
      // 高阶蚀鳞噬渊兽：前倾巨兽躯壳、宽展骨翼、背脊紫晶簇与凶猛撕裂利爪
      for (const s of [-1, 1]) {
        add('Legs', 1.05, 0.08, s * 0.88, 0.54, 0.52, 1.18, obsidian);
        add('Legs', 1.15, 0.68, s * 0.88, 0.44, 0.44, 0.52, obsidianLight);
        add('Legs', 1.45, 0.08, s * 0.92, 0.32, 0.34, 0.32, boneLight);
        add('Legs', -1.05, 0.08, s * 0.92, 0.58, 0.56, 1.25, obsidianLight);
        add('Legs', -0.98, 0.72, s * 0.92, 0.46, 0.46, 0.54, boneSpike);
      }
      add('Carapace', -0.25, 1.18, 0, 2.75, 1.65, 1.05, obsidian);
      add('Carapace', 0.95, 1.68, 0, 1.45, 1.52, 1.12, obsidianLight);
      for (let r = -3; r <= 3; r++) {
        add('Carapace', -0.2 + r * 0.42, 2.08, 0, 0.24, 1.58, 0.22, boneSpike);
      }
      add('Head', 1.88, 2.15, 0, 1.22, 1.05, 0.86, obsidian);
      add('Head', 2.42, 1.98, 0, 0.78, 0.76, 0.48, obsidianLight);
      eyes(2.38, 2.42, 0.38, 0.24, glowEye);
      pair('Spikes', 1.55, 2.98, 0.44, 0.28, 0.28, 1.18, boneLight);
      latticeRibs('Crystal', 0.15, 2.15, 0, 1.38, 0.55, 1.12, 22, violetCrystal);
      for (let i = 0; i < 10; i++) {
        add(
          'Crystal',
          -1.35 + i * 0.34,
          2.22 + i * 0.1,
          (i % 2 ? 1 : -1) * 0.38,
          0.34,
          0.34,
          1.25 + (i % 3) * 0.24,
          i % 2 ? violetBright : violetCrystal,
        );
      }
      for (const s of [-1, 1]) {
        spikeLine('Spikes', [0.35, 2.35, s * 0.78], [-0.75, 3.65, s * 1.95], 0.26, boneSpike, 8);
        spikeLine('Spikes', [-0.75, 3.65, s * 1.95], [-1.45, 2.75, s * 2.25], 0.22, boneLight, 7);
        spikeLine(
          'Crystal',
          [0.25, 2.15, s * 0.72],
          [-0.65, 3.15, s * 1.68],
          0.22,
          violetBright,
          7,
        );
        spikeLine(
          'Crystal',
          [0.05, 1.95, s * 0.68],
          [-0.85, 2.55, s * 1.48],
          0.2,
          violetCrystal,
          5,
        );
      }
      spikeLine('Spikes', [-1.45, 1.65, 0], [-2.75, 2.25, 0], 0.28, boneSpike, 6);
      add('Core', 1.15, 1.82, 0, 0.54, 0.58, 0.54, glowCore);
      add('Core', 1.28, 1.88, 0, 0.34, 0.36, 0.36, glowEye);
      break;
    }

    // ======================== BOSSES (195..290) ========================
    case 'erosionAlphaHound': {
      // 蚀鳞头狼·断耳：巨型头狼身躯、右耳完整/左耳断残、背脊晶刺与獠牙重甲
      for (const s of [-1, 1]) {
        add('Legs', 1.28, 0.08, s * 0.96, 0.62, 0.58, 1.38, obsidian);
        add('Legs', 1.36, 0.78, s * 0.96, 0.52, 0.52, 0.68, obsidianLight);
        add('Legs', 1.68, 0.08, s * 0.98, 0.38, 0.4, 0.36, boneLight);
        add('Legs', -1.25, 0.08, s * 1.02, 0.66, 0.62, 1.48, obsidianLight);
        add('Legs', -1.18, 0.85, s * 1.02, 0.56, 0.56, 0.74, boneSpike);
        add('Legs', -0.92, 0.08, s * 1.04, 0.38, 0.4, 0.36, boneLight);
        spikeLine('Armor', [0.85, 1.65, s * 0.95], [1.25, 2.55, s * 1.28], 0.32, obsidianLight, 6);
        spikeLine('Crystal', [0.95, 1.95, s * 0.98], [0.45, 3.05, s * 1.38], 0.28, violetBright, 6);
      }
      add('Body', -0.45, 1.35, 0, 3.15, 1.78, 1.18, obsidian);
      add('Body', -0.55, 1.98, 0, 2.65, 1.48, 0.72, obsidianLight);
      add('Armor', 0.95, 1.65, 0, 1.78, 1.92, 1.36, obsidianLight);
      add('Armor', 1.15, 2.25, 0, 1.38, 1.68, 0.74, obsidian);
      add('Head', 2.05, 2.48, 0, 1.42, 1.18, 0.98, obsidian);
      add('Head', 2.68, 2.28, 0, 0.88, 0.86, 0.56, obsidianLight);
      add('Head', 2.75, 2.05, 0, 0.74, 0.68, 0.28, boneSpike);
      pair('Spikes', 2.92, 2.22, 0.28, 0.16, 0.16, 0.42, boneLight);
      eyes(2.48, 2.82, 0.44, 0.26, glowEye);
      // 右耳完整高耸，左耳断截
      spikeLine('Spikes', [1.75, 3.42, 0.42], [1.45, 4.58, 0.54], 0.28, boneLight, 8);
      add('Spikes', 1.68, 3.45, -0.42, 0.34, 0.34, 0.46, boneSpike);
      latticeRibs('Crystal', 0.25, 2.35, 0, 1.65, 0.65, 1.25, 34, violetCrystal);
      latticeRibs('Core', 0.25, 1.85, 0, 1.45, 0.45, 1.12, 20, glowCore);
      for (let i = 0; i < 16; i++) {
        spikeLine(
          'Crystal',
          [-1.75 + i * 0.24, 2.45 + (i % 4) * 0.08, (i % 2 ? 1 : -1) * 0.36],
          [-1.85 + i * 0.24, 3.65 + (i % 3) * 0.24, (i % 2 ? 1 : -1) * 0.48],
          0.32,
          i % 2 ? violetBright : violetCrystal,
          4,
        );
      }
      for (let r = -5; r <= 5; r++) {
        add('Armor', -0.35 + r * 0.28, 2.42, 0, 0.22, 1.88, 0.22, boneSpike);
      }
      spikeLine('Spikes', [-1.95, 1.92, 0], [-3.45, 2.95, 0.28], 0.34, boneSpike, 12);
      spikeLine('Crystal', [-2.25, 2.12, 0], [-3.35, 3.15, -0.18], 0.24, violetBright, 8);
      add('Core', 1.25, 2.02, 0, 0.62, 0.66, 0.62, glowCore);
      add('Core', 1.48, 2.08, 0, 0.38, 0.42, 0.42, glowEye);
      break;
    }

    case 'erosionBroodScorpion': {
      // 蚀鳞岩脊巨蝎：六足岩甲躯干、双巨钳、背脊灰岩骨刺与高拱毒尾晶刺
      for (let leg = -1; leg <= 1; leg++) {
        for (const s of [-1, 1]) {
          spikeLine(
            'Legs',
            [leg * 0.95, 1.15, s * 0.95],
            [leg * 1.15 + 0.35, 0.08, s * 1.95],
            0.34,
            obsidian,
            8,
          );
          add('Legs', leg * 1.15 + 0.42, 0.08, s * 2.05, 0.26, 0.26, 0.26, boneLight);
        }
      }
      add('Carapace', -0.45, 0.85, 0, 3.05, 2.15, 0.95, obsidian);
      add('Carapace', -0.25, 1.78, 0, 2.55, 1.82, 0.64, obsidianLight);
      for (let r = -4; r <= 4; r++) {
        add('Carapace', -0.3 + r * 0.32, 2.28, 0, 0.22, 1.75, 0.22, boneSpike);
      }
      add('Head', 1.35, 0.95, 0, 1.28, 1.56, 0.88, obsidian);
      add('Head', 1.78, 1.15, 0, 0.82, 1.12, 0.56, obsidianLight);
      eyes(2.02, 1.48, 0.48, 0.24, glowEye);
      latticeRibs('Crystal', -0.25, 2.15, 0, 1.55, 0.65, 1.25, 34, violetCrystal);
      latticeRibs('Core', -0.25, 1.65, 0, 1.42, 0.35, 1.18, 22, glowCore);
      for (const s of [-1, 1]) {
        spikeLine('Armor', [1.45, 1.15, s * 1.18], [2.75, 1.15, s * 1.88], 0.42, obsidianLight, 8);
        add('Armor', 3.15, 1.12, s * 1.98, 1.05, 0.82, 0.72, obsidian);
        spikeLine('Spikes', [3.65, 1.38, s * 1.78], [4.35, 1.42, s * 1.48], 0.24, boneLight, 7);
        spikeLine('Spikes', [3.65, 0.88, s * 2.15], [4.32, 0.82, s * 2.32], 0.24, boneSpike, 7);
        spikeLine('Crystal', [2.85, 1.55, s * 1.95], [3.55, 1.85, s * 2.08], 0.24, violetBright, 5);
      }
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const tx = -1.65 - Math.sin(t * Math.PI) * 1.2 + i * 0.08;
        const ty = 1.65 + Math.sin(t * 0.78) * 2.55 + i * 0.08;
        add(
          'Spikes',
          tx,
          ty,
          0,
          0.62 - i * 0.025,
          0.62 - i * 0.025,
          0.62 - i * 0.025,
          i % 2 ? boneLight : boneSpike,
        );
        if (i % 2 === 0) {
          add('Crystal', tx, ty + 0.34, 0.26, 0.22, 0.22, 0.38, violetCrystal);
          add('Crystal', tx, ty + 0.34, -0.26, 0.22, 0.22, 0.38, violetBright);
        }
      }
      spikeLine('Crystal', [-0.75, 4.12, 0], [-0.25, 5.15, 0], 0.36, violetBright, 7);
      add('Core', 0.15, 2.42, 0, 0.62, 0.68, 0.62, glowCore);
      add('Core', 0.38, 2.48, 0, 0.38, 0.42, 0.42, glowEye);
      break;
    }

    case 'erosionCrystalColossus': {
      // 暗晶蚀鳞巨像：巨型重甲柱足、黑曜胸铠、背耸暗紫晶林与灰岩骨刺巨肩
      for (const s of [-1, 1]) {
        add('Legs', 0.18, 0.08, s * 0.92, 0.86, 0.86, 1.85, obsidian);
        add('Legs', 0.25, 0.95, s * 0.92, 0.72, 0.74, 0.78, obsidianLight);
        add('Legs', 0.56, 0.08, s * 0.94, 0.52, 0.58, 0.42, boneSpike);
        add('Legs', 0.62, 0.92, s * 0.94, 0.44, 0.48, 0.46, boneLight);
        add('Armor', 0.12, 3.35, s * 1.48, 1.24, 0.92, 0.96, obsidianLight);
        add('Armor', 0.14, 3.85, s * 1.62, 0.96, 0.78, 0.58, obsidian);
        spikeLine('Spikes', [-0.15, 4.28, s * 1.55], [-0.55, 5.58, s * 1.95], 0.34, boneLight, 9);
        spikeLine('Armor', [0.35, 3.15, s * 1.58], [0.85, 1.65, s * 1.75], 0.52, obsidian, 8);
        spikeLine('Crystal', [0.85, 1.65, s * 1.75], [1.45, 1.45, s * 1.45], 0.42, violetBright, 6);
        spikeLine('Spikes', [1.25, 1.35, s * 1.52], [1.85, 1.15, s * 1.28], 0.26, boneLight, 5);
      }
      add('Armor', -0.15, 1.92, 0, 1.88, 2.38, 1.68, obsidian);
      add('Armor', 0.22, 2.35, 0, 1.42, 1.96, 1.15, obsidianLight);
      for (let r = -3; r <= 3; r++) {
        add('Armor', 0.78, 2.15 + r * 0.32, 0, 0.26, 1.85, 0.22, boneSpike);
      }
      add('Head', 0.25, 3.62, 0, 1.32, 1.32, 1.05, obsidian);
      add('Head', 0.52, 3.55, 0, 0.88, 0.94, 0.62, obsidianLight);
      eyes(0.88, 4.02, 0.42, 0.26, glowEye);
      latticeRibs('Crystal', 0.1, 3.25, 0, 1.55, 0.85, 1.45, 38, violetCrystal);
      latticeRibs('Core', 0.1, 2.45, 0, 1.42, 0.55, 1.35, 24, glowCore);
      for (let i = 0; i < 12; i++) {
        const xOff = -0.95 + (i % 6) * 0.38;
        const zOff = (i < 6 ? -1 : 1) * 0.68;
        spikeLine(
          'Crystal',
          [xOff, 3.45 + (i % 2) * 0.32, zOff],
          [xOff - 0.28, 5.15 + (i % 3) * 0.38, zOff * 1.25],
          0.38,
          i % 2 ? violetBright : violetCrystal,
          5,
        );
      }
      add('Core', 0.82, 2.85, 0, 0.72, 0.76, 0.72, glowCore);
      add('Core', 0.98, 2.92, 0, 0.46, 0.48, 0.48, glowEye);
      break;
    }

    case 'erosionAbyssHerald': {
      // 裂渊蚀鳞大祭司：悬浮蚀鳞祭袍、环绕裂隙紫晶柱、高冠骨刺与裂渊核心
      add('Armor', -0.35, 0.55, 0, 1.92, 1.92, 0.58, obsidian);
      add('Armor', -0.18, 1.15, 0, 1.65, 1.65, 1.08, obsidianLight);
      for (let r = 0; r < 6; r++) {
        add(
          'Armor',
          -0.22,
          0.65 + r * 0.24,
          0,
          1.78 - r * 0.08,
          1.78 - r * 0.08,
          0.18,
          r % 2 ? obsidian : obsidianLight,
        );
      }
      add('Body', 0, 2.22, 0, 1.42, 1.54, 1.18, obsidian);
      add('Body', 0.18, 2.68, 0, 1.18, 1.32, 0.82, obsidianLight);
      add('Core', 0.52, 2.72, 0, 0.78, 0.78, 0.78, glowCore);
      add('Core', 0.68, 2.78, 0, 0.48, 0.52, 0.52, glowEye);
      add('Head', 0.12, 3.42, 0, 1.18, 1.18, 0.92, obsidianLight);
      add('Head', 0.36, 3.35, 0, 0.78, 0.84, 0.58, obsidian);
      eyes(0.68, 3.74, 0.38, 0.24, glowEye);
      latticeRibs('Crystal', 0, 2.65, 0, 1.72, 0.95, 1.62, 36, violetCrystal);
      latticeRibs('Core', 0, 1.75, 0, 1.48, 0.55, 1.48, 24, glowCore);
      for (let i = -4; i <= 4; i++) {
        spikeLine(
          'Spikes',
          [-0.08, 4.32, i * 0.26],
          [-0.42, 5.75 - Math.abs(i) * 0.16, i * 0.38],
          0.26,
          boneLight,
          7,
        );
      }
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6 + 0.2;
        spikeLine(
          'Crystal',
          [Math.cos(angle) * 1.68, 2.15 + Math.sin(angle) * 0.65, Math.sin(angle) * 1.55],
          [Math.cos(angle) * 1.72, 3.65 + Math.sin(angle) * 0.65, Math.sin(angle) * 1.58],
          0.34,
          i % 2 ? violetBright : violetCrystal,
          5,
        );
      }
      for (const s of [-1, 1]) {
        spikeLine('Crystal', [0.48, 2.65, s * 1.35], [1.65, 3.55, s * 1.85], 0.3, violetCrystal, 8);
        spikeLine('Spikes', [0.32, 2.45, s * 1.28], [1.15, 1.65, s * 1.68], 0.26, boneSpike, 6);
      }
      break;
    }

    default:
      throw new Error(`Unknown erosion enemy id: ${enemy.id}`);
  }

  return blocks;
}

async function main() {
  const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
  const jsonDir = new URL('../../万象异境-体素模型/蚀鳞拓展/', import.meta.url);
  const portraitDir = new URL('../assets/portraits/', import.meta.url);
  await mkdir(jsonDir, { recursive: true });
  await mkdir(portraitDir, { recursive: true });

  const all = [...EROSION_ENEMIES, ...EROSION_BOSSES];
  const stats = [];

  for (const enemy of all) {
    const blocks = buildErosionBlocks(enemy);
    const tier = enemy.boss ? 'boss' : enemy.elite ? 'elite' : 'mob';
    const [minBoxes, maxBoxes] = TIER_BOUNDS[tier];
    const groups = new Set(blocks.map((b) => b.group));
    const minY = Math.min(...blocks.map((b) => b.y));
    const maxY = Math.max(...blocks.map((b) => b.y + b.h));
    const height = +(maxY - minY).toFixed(2);

    if (blocks.length < minBoxes || blocks.length > maxBoxes) {
      throw new Error(
        `Tier box count out of bounds for ${enemy.id} (${tier}): ${blocks.length} not in [${minBoxes}, ${maxBoxes}]`,
      );
    }
    if (groups.size < 4) {
      throw new Error(`Expected >= 4 voxel groups for ${enemy.id}, got ${groups.size}`);
    }
    if (height <= 3.2) {
      throw new Error(`Height too small for ${enemy.id}: ${height}`);
    }

    await writeFile(
      new URL(`${enemy.portrait}.json`, jsonDir),
      JSON.stringify(
        {
          id: enemy.id,
          name: enemy.name,
          portrait: enemy.portrait,
          model: enemy.model,
          tier,
          blocks,
        },
        null,
        2,
      ) + '\n',
      'utf8',
    );
    await writeFile(
      new URL(`${enemy.portrait}.svg`, portraitDir),
      renderVoxelEnemyPortrait(enemy, blocks),
      'utf8',
    );
    stats.push({ id: enemy.id, tier, boxes: blocks.length, groups: groups.size, height });
  }

  console.log(`Built ${stats.length} erosion voxel definitions & SVGs:`);
  for (const tier of ['mob', 'elite', 'boss']) {
    const subset = stats.filter((s) => s.tier === tier);
    const counts = subset.map((s) => s.boxes);
    console.log(
      `  ${tier}: count=${subset.length}, boxes=[${Math.min(...counts)}..${Math.max(...counts)}], minHeight=${Math.min(...subset.map((s) => s.height))}`,
    );
  }

  const py = fileURLToPath(new URL('../../建模工具/.venv/Scripts/python.exe', import.meta.url));
  const script = fileURLToPath(new URL('../../建模工具/build_erosion_enemies.py', import.meta.url));
  const result = spawnSync(py, [script], { cwd: repoRoot, encoding: 'utf8', stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`Python exporter failed with exit code ${result.status}`);
  }
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
