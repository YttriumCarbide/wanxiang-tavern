import { finalizeVoxelComplexity, createVoxelBuilder } from './expanded-voxel-helpers.mjs';

const GHOSTS = new Set([
  'graveLanternWisp',
  'graveBellShade',
  'graveHearthPoltergeist',
  'graveMourningBride',
  'graveDrownedCaretaker',
  'graveTombScribe',
  'gravePaleMourner',
  'graveWraithMarshal',
  'graveShroudCaller',
  'graveBellMatron',
]);
const BIRDS = new Set(['graveGallowsCrow', 'graveGraveyardMoth', 'shedRuneMoth', 'huskWingRover']);
const QUADRUPEDS = new Set([
  'graveBurialHound',
  'shedVotiveHound',
  'huskShedling',
  'huskFossilStalker',
  'huskVialSpitter',
  'huskNestWarden',
  'huskPitRunner',
  'huskSpecimenAlpha',
  'huskPaleHydra',
]);
const RESEARCHERS = new Set([
  'huskScaleDrudge',
  'huskClawTechnician',
  'huskBloodArchivist',
  'huskScaleCaptain',
  'huskWyrmHandler',
  'huskChimeraSenior',
  'huskLimbSculptor',
  'huskThroneReclaimer',
  'huskProfessor',
]);
const CONSTRUCTS = new Set([
  'shedChapelServo',
  'shedReliquaryCrab',
  'shedCandleDrone',
  'shedScriptureTurret',
  'shedAegisPawn',
  'shedCantor',
  'shedGearDeacon',
  'shedHaloSentry',
  'shedBellMechanist',
  'shedAshenSexton',
  'shedCrimsonAuditor',
  'shedReliquaryBishop',
  'shedDragonLector',
  'shedSanctumLancer',
  'shedVotiveColossus',
  'shedChoirArchon',
  'shedPrismaticCube',
  'huskToxinCenser',
  'huskRivetDevourer',
]);

function ghostShape(b, enemy) {
  const { add, pair, line, eyes, orbitingShards } = b;
  const base = b.base;
  const dark = b.dark;
  const light = b.light;
  const float = enemy.id === 'graveLanternWisp' || enemy.id === 'graveBellShade';
  for (let layer = 0; layer < 5; layer++) {
    const t = layer / 5;
    const width = 2.1 - t * 1.35;
    const depth = 1.8 - t * 1.1;
    add(
      'Shroud',
      -0.18 + t * 0.1,
      0.35 + layer * 0.58,
      0,
      width,
      depth,
      0.55,
      layer % 2 ? base : dark,
    );
  }
  add('Torso', 0.08, 2.2, 0, 1.22, 1.18, 1.5, base);
  add('Head', 0.72, 3.48, 0, 1.04, 1.08, 0.98, enemy.id === 'gravePaleMourner' ? light : dark);
  eyes(1.2, 3.72, 0.32, 0.24, enemy.color);
  pair('Sleeves', 0.16, 2.45, 1.02, 0.54, 0.48, 1.5, base);
  pair('Hands', 0.72, 1.8, 1.08, 0.35, 0.34, 0.56, light);
  if (float) {
    add('Glow', 0.15, 1.36, 0, 0.48, 0.48, 1.08, enemy.color);
    orbitingShards('Wisp_Orbit', 0.05, 2.3, 0, 1.35, 6, 0.28, enemy.color, 0.32);
  } else {
    add('Hem_Whisps', -0.25, 0.17, 0.76, 0.3, 0.24, 0.86, enemy.color);
    add('Hem_Whisps', -0.25, 0.17, -0.76, 0.3, 0.24, 0.86, enemy.color);
  }
  if (enemy.id === 'graveBellShade' || enemy.id === 'graveBellMatron') {
    add('Bell', -0.55, 4.18, 0, 0.62, 0.52, 0.72, '#a58a63');
    line('Bell_Clapper', [-0.55, 3.86, 0], [-0.45, 3.5, 0], 0.13, '#d8bd85', 3);
  }
  if (enemy.id === 'graveTombScribe') {
    add('Grimoire', 0.85, 2.05, 1.42, 0.2, 0.9, 1.0, '#5a465d');
    add('Grimoire_Sigil', 0.98, 2.12, 1.48, 0.09, 0.5, 0.55, '#b9a0cf');
    line('Quill', [0.76, 1.5, 1.3], [1.1, 3.3, 1.45], 0.12, '#c5b7a1', 6);
  }
}

function birdShape(b, enemy) {
  const { add, pair, eyes, wingPair, tailSweep, spineRidge } = b;
  const wingColor = enemy.id === 'shedRuneMoth' ? '#e3bd77' : b.mid;
  add('Body', -0.1, 1.78, 0, 1.9, 1.7, 1.5, b.dark);
  add('Breast', 0.5, 1.92, 0, 1.38, 1.35, 1.08, b.base);
  add('Head', 0.88, 3.02, 0, 1.1, 1.06, 0.9, b.light);
  add('Beak', 1.58, 2.92, 0, 0.66, 0.32, 0.32, '#c6a266');
  eyes(1.36, 3.22, 0.34, 0.18, '#f5e5a5');
  pair('Talons', -0.12, 0.52, 0.55, 0.3, 0.28, 0.72, '#796854');
  wingPair(
    'Wings',
    -0.32,
    2.68,
    0.68,
    enemy.elite || enemy.boss ? 2.55 : 1.95,
    1.1,
    wingColor,
    b.dark,
    6,
  );
  tailSweep('Tail', -1.1, 1.45, 6, -0.44, 0.16, 0.62, 0.45, b.mid, enemy.color);
  spineRidge('Wing_Spurs', -0.62, 3.2, 0.28, 5, 0.42, enemy.color);
  if (enemy.id === 'shedRuneMoth' || enemy.id === 'graveGraveyardMoth') {
    pair('Antennae', 0.55, 3.72, 0.42, 0.13, 0.14, 0.78, enemy.color);
    pair('Wing_Eyespots', -0.22, 2.92, 1.35, 0.35, 0.28, 0.35, '#e5c37b');
  }
}

function quadrupedShape(b, enemy) {
  const { add, pair, eyes, hornPair, tailSweep, spineRidge, limbPair } = b;
  const bodyScale = enemy.boss || enemy.elite ? 1.28 : 1;
  limbPair('Legs', -0.15, 1.6, 0.76, 1.4, 0.42, b.dark, b.mid);
  add('Body', -0.2, 1.35, 0, 2.9 * bodyScale, 1.72, 1.35 * bodyScale, b.base);
  add('Shoulder', 0.48, 1.82, 0, 1.45, 1.55, 1.55, b.mid);
  add('Head', 1.42, 2.38, 0, 1.22, 1.18, 0.96, b.dark);
  add('Jaw', 1.95, 2.05, 0, 0.72, 0.74, 0.34, b.light);
  eyes(2.0, 2.77, 0.38, 0.19, enemy.color);
  hornPair('Horns', 1.08, 2.9, 0.36, 4, 0.1, 0.18, 0.16, 0.25, b.light);
  tailSweep('Tail', -1.65, 1.44, 8, -0.43, 0.1, 0.56, 0.44, b.dark, enemy.color);
  spineRidge('Dorsal_Scales', -1.22, 2.5, 0.39, 7, 0.68, enemy.color);
  if (/Hydra/.test(enemy.id)) {
    for (const side of [-1, 0, 1]) {
      add('Neck', 1.4, 2.95, side * 0.62, 0.64, 0.6, 0.8, b.base);
      add('Head', 1.84, 3.66, side * 0.68, 0.82, 0.72, 0.74, b.light);
      eyes(2.27, 3.78, 0.82, 0.14, '#c55e55');
    }
  }
  if (/BurialHound/.test(enemy.id)) {
    add('Collar', 0.48, 2.45, 0, 0.22, 1.88, 1.28, '#85758c');
    pair('GraveTags', 0.48, 1.9, 0.98, 0.2, 0.16, 0.58, '#c0ab78');
  }
}

function constructShape(b, enemy) {
  const { add, pair, eyes, line, limbPair, orbitingShards } = b;
  const holy = enemy.id.startsWith('shed');
  const trim = holy ? '#cba766' : '#b88b62';
  const ring = (group, x, y, z, radius, color, width) => {
    for (let step = 0; step < 32; step++) {
      const angle = (step / 32) * Math.PI * 2;
      add(
        group,
        x + Math.cos(angle) * radius,
        y,
        z + Math.sin(angle) * radius,
        width,
        width,
        width,
        color,
      );
    }
  };
  if (enemy.id === 'shedPrismaticCube') {
    add('Cube_Core', 0.04, 2.15, 0, 2.65, 2.65, 2.65, '#c74c43');
    for (const side of [-1, 1]) {
      add('Cube_Face', 0.13, 2.18, side * 1.36, 2.4, 0.12, 2.4, side > 0 ? '#eee4d4' : '#c4473e');
      add(
        'Cube_Face',
        0.13,
        2.18 + side * 1.36,
        0,
        2.4,
        2.4,
        0.12,
        side > 0 ? '#d8bb7c' : '#f2e6cf',
      );
      add(
        'Cube_Face',
        0.13 + side * 1.36,
        2.18,
        0,
        0.12,
        2.4,
        2.4,
        side > 0 ? '#b8433d' : '#e6d5bb',
      );
    }
    ring('Dragonhusk_Orbit', -0.15, 2.2, 0, 2.05, trim, 0.12);
    orbitingShards('Loose_Facets', 0, 2.4, 0, 2.35, 10, 0.35, '#e1bd77', 0.42);
    add('Core_Light', 1.22, 2.18, 0.08, 0.3, 0.3, 0.3, '#ffcf76');
    return;
  }
  if (enemy.id === 'shedReliquaryCrab') {
    add('Reliquary', -0.2, 1.76, 0, 1.75, 2.4, 1.6, '#cbb18a');
    add('Lid', -0.16, 2.7, 0, 1.95, 2.55, 0.35, trim);
    pair('Claws', 0.62, 1.25, 1.28, 0.75, 0.55, 0.72, b.base);
    for (const x of [-1.0, 0.8]) limbPair('Crab_Legs', x, 1.5, 1.55, 1.2, 0.24, b.dark, b.mid);
    eyes(0.98, 2.0, 0.5, 0.18, '#ffca76');
    return;
  }
  if (enemy.id === 'shedScriptureTurret') {
    add('Turret_Base', -0.2, 0.48, 0, 1.6, 1.7, 0.72, b.dark);
    add('Turret_Rotor', 0.1, 1.1, 0, 1.45, 1.45, 0.46, trim);
    add('Turret_Body', 0.16, 2.03, 0, 1.28, 1.22, 1.42, b.base);
    add('Barrel', 1.02, 2.02, 0, 1.2, 0.42, 0.42, trim);
    add('Lens', 1.62, 2.03, 0, 0.22, 0.56, 0.56, '#f3bc70');
    ring('Scripture_Halo', -0.2, 2.4, 0, 1.35, b.light, 0.1);
    add('Top_Sigil', -0.2, 3.22, 0, 0.42, 0.42, 0.84, '#f0c878');
    return;
  }
  if (enemy.id === 'shedCandleDrone') {
    add('Wick_Stem', -0.08, 0.35, 0, 0.28, 0.28, 0.74, trim);
    add('Lantern', -0.08, 1.34, 0, 1.12, 1.12, 1.18, '#e9d9bf');
    add('Flame', 0.04, 2.35, 0, 0.38, 0.38, 0.72, '#f2b75f');
    add('Candle_Crest', -0.08, 3.22, 0, 0.56, 0.56, 0.46, trim);
    ring('Candle_Rotor', -0.08, 1.48, 0, 1.5, trim, 0.1);
    orbitingShards('Censer_Ornaments', 0, 2.1, 0, 1.2, 6, 0.2, '#f2cc7c', 0.24);
    return;
  }
  if (enemy.id === 'shedVotiveColossus') {
    add('Altar_Base', -0.15, 0.6, 0, 2.25, 2.15, 1.0, '#b54b41');
    add('Altar_Tier', -0.08, 1.3, 0, 1.95, 1.85, 0.72, '#eadcc5');
    add('Furnace', 0.42, 2.15, 0, 1.42, 1.35, 1.65, '#a8433e');
    add('Furnace_Glass', 1.16, 2.24, 0, 0.12, 0.76, 0.92, '#f0b363');
    pair('Censer_Arms', 0.08, 2.15, 1.34, 0.42, 0.52, 1.55, '#e7d6b8');
    eyes(1.16, 3.14, 0.4, 0.17, '#ffcf7b');
    add('Votive_Crown', 0.2, 3.55, 0, 0.92, 0.82, 0.52, trim);
    return;
  }
  if (enemy.id === 'shedChoirArchon') {
    add('Choral_Robe', -0.12, 0.28, 0, 1.32, 1.24, 0.82, '#d7c7ad');
    add('Choir_Hull', -0.12, 1.5, 0, 1.7, 1.55, 2.05, b.dark);
    add('Mask', 0.62, 3.2, 0, 1.05, 1.08, 0.86, '#a74a42');
    eyes(1.18, 3.45, 0.33, 0.16, '#f4cd76');
    for (let i = 0; i < 5; i++) {
      add(
        'Pipe_Organ',
        -0.1 - i * 0.15,
        2.25 + i * 0.22,
        1.0 + i * 0.3,
        0.16,
        0.2,
        1.2 - i * 0.12,
        trim,
      );
    }
    ring('Choir_Halo', -0.1, 4.18, 0, 1.18, '#e2be77', 0.12);
    pair('Sleeves', 0.08, 2.32, 1.25, 0.42, 0.46, 1.22, '#d7c7ad');
    return;
  }
  if (enemy.id === 'huskToxinCenser') {
    add('Censer_Vat', -0.15, 1.84, 0, 1.35, 1.48, 1.35, '#594b43');
    add('Toxin_Glass', 0.42, 2.08, 0, 0.16, 0.84, 0.82, '#87935c');
    add('Hood', -0.18, 3.0, 0, 1.16, 1.02, 0.7, b.base);
    eyes(0.43, 3.18, 0.28, 0.14, '#d0b86e');
    pair('Vent_Arms', -0.12, 1.8, 0.95, 0.42, 0.44, 1.14, '#88735c');
    ring('Vapor_Ring', -0.1, 2.12, 0, 1.28, '#9da46b', 0.1);
    add('Smoke_Column', -0.18, 3.72, 0, 0.2, 0.2, 0.96, '#a4a175');
    return;
  }
  if (enemy.id === 'huskRivetDevourer') {
    add('Shell', -0.2, 1.12, 0, 2.25, 1.9, 1.18, b.dark);
    add('Jaw', 1.04, 1.18, 0, 1.04, 1.22, 0.72, b.mid);
    pair('Fangs', 1.56, 0.86, 0.43, 0.2, 0.24, 0.52, '#d3c1a1');
    for (const x of [-1.0, 0.5]) limbPair('Rivet_Legs', x, 1.18, 1.14, 0.9, 0.22, b.dark, b.mid);
    eyes(1.08, 1.75, 0.35, 0.14, '#d38b64');
    for (let index = 0; index < 6; index++) {
      add(
        'Rivet_Spines',
        -0.9 + index * 0.36,
        2.55 + (index % 2) * 0.12,
        0,
        0.22,
        0.2,
        1.14 - (index % 3) * 0.12,
        index % 2 ? '#b6a185' : '#a17f67',
      );
    }
    return;
  }
  const scale = enemy.elite || enemy.boss ? 1.14 : 1;
  limbPair(
    'Mechanical_Legs',
    -0.12,
    1.72 * scale,
    0.64 * scale,
    1.6 * scale,
    0.45 * scale,
    b.dark,
    b.mid,
  );
  add('Chassis', 0.05, 1.62 * scale, 0, 1.56 * scale, 1.5 * scale, 1.72 * scale, b.base);
  add(
    'Breastplate',
    0.52,
    1.9 * scale,
    0,
    0.42,
    1.18 * scale,
    1.24 * scale,
    holy ? '#e4d6c0' : b.mid,
  );
  add('Dragonhusk_Core', 0.8, 2.0 * scale, 0, 0.16, 0.58, 0.62, holy ? '#e35a49' : '#c97652');
  add(
    'Head',
    0.22,
    3.14 * scale,
    0,
    1.1 * scale,
    1.08 * scale,
    0.92 * scale,
    holy ? '#d9c9ad' : b.dark,
  );
  eyes(0.82 * scale, 3.36 * scale, 0.3 * scale, 0.16, '#f4cf7a');
  pair(
    'Shoulders',
    0.02,
    2.86 * scale,
    0.96 * scale,
    0.86 * scale,
    0.72,
    0.68,
    holy ? '#c4473d' : b.mid,
  );
  pair('Arms', 0.2, 1.95 * scale, 1.04 * scale, 0.42, 0.44, 1.2 * scale, b.dark);
  pair('Hands', 0.78, 1.22 * scale, 1.04 * scale, 0.3, 0.3, 0.46, trim);
  for (let side of [-1, 1]) {
    line('Votive_Spear', [0.68, 1.1, side * 1.2], [1.08, 3.72, side * 1.22], 0.12, trim, 7);
  }
  if (enemy.id === 'shedHaloSentry' || enemy.id === 'shedAegisPawn') {
    ring('Halo_Rotor', 0.05, 3.7, 0, 1.32, trim, 0.12);
  }
  if (enemy.id === 'shedAegisPawn') {
    add('Shield', 0.82, 1.82, 1.38, 0.18, 1.32, 1.84, '#e2d4bd');
    add('Shield_Seal', 0.94, 1.98, 1.52, 0.12, 0.65, 0.72, '#b8443b');
  }
  if (enemy.id === 'shedBellMechanist') {
    add('Bell_Mallet', 1.16, 2.2, 1.4, 0.28, 0.28, 1.45, '#977d5d');
    add('Bell_Head', 1.18, 2.95, 1.4, 0.65, 0.58, 0.46, '#c1a16c');
  }
}

function researcherShape(b, enemy) {
  const { add, pair, eyes, limbPair, hornPair, tailSweep, spineRidge, wingPair } = b;
  if (enemy.id === 'huskThroneReclaimer') {
    add('Reclaimer_Frame', -0.22, 0.72, 0, 2.05, 1.95, 1.36, '#59463f');
    add('Seat_Back', -0.7, 1.7, 0, 0.3, 1.68, 2.62, '#8d6252');
    add('Labcoat_Torso', 0.28, 2.0, 0, 1.52, 1.34, 1.82, b.base);
    add('Scale_Collar', 0.75, 2.9, 0, 0.24, 1.18, 1.15, '#b97858');
    pair('Reclaimer_Cables', -0.46, 2.04, 0.78, 0.18, 0.18, 1.75, '#c49a6f');
  } else {
    limbPair('Digitigrade_Legs', -0.05, 1.7, 0.64, 1.65, 0.46, '#44383a', b.mid);
    add(
      'Labcoat_Torso',
      0.08,
      1.78,
      0,
      1.38,
      1.55,
      1.92,
      enemy.elite || enemy.boss ? '#ded2bf' : b.base,
    );
    add(
      'Crossed_Coat_Panel',
      0.52,
      1.6,
      0,
      0.18,
      1.24,
      1.52,
      enemy.elite || enemy.boss ? '#f0e4d2' : b.light,
    );
    add('Research_Belt', 0.26, 1.2, 0, 0.16, 1.56, 0.18, '#b58a64');
    add('Scale_Chest', 0.79, 2.12, 0, 0.18, 0.9, 1.16, b.base);
    add('Head', 0.46, 3.42, 0, 1.02, 1.05, 0.86, b.mid);
    add('Snout', 0.98, 3.24, 0, 0.78, 0.74, 0.42, b.light);
    eyes(1.0, 3.62, 0.32, 0.16, '#d38d69');
    hornPair('Short_Horns', 0.28, 3.9, 0.35, 4, -0.12, 0.16, 0.16, 0.24, '#cbb693');
    pair('Scaled_Arms', 0.16, 2.0, 1.16, 0.44, 0.42, 1.28, b.dark);
    pair('Claws', 0.72, 1.22, 1.22, 0.34, 0.3, 0.4, '#d2b99b');
    tailSweep('Lab_Tail', -0.82, 1.18, 9, -0.42, 0.12, 0.5, 0.48, b.dark, enemy.color);
    spineRidge('Back_Scales', -0.62, 2.8, 0.26, 6, 0.56, enemy.color);
  }
  if (enemy.id === 'huskWingRover' || enemy.id === 'huskWyrmHandler') {
    wingPair('Membrane_Wings', -0.32, 2.7, 0.96, 2.2, 1.05, '#775752', '#c59b75', 5);
  }
  if (enemy.id === 'huskBloodArchivist' || enemy.id === 'huskProfessor') {
    add('Research_Ledger', 1.0, 2.0, 1.55, 0.18, 0.72, 0.96, '#6e413c');
    add('Ledger_Emblem', 1.11, 2.16, 1.66, 0.08, 0.38, 0.48, '#d6bc81');
  }
  if (enemy.id === 'huskLimbSculptor') {
    pair('Extra_Limbs', 0.4, 2.25, 1.75, 0.25, 0.25, 1.95, '#885847');
    pair('Extra_Claws', 0.78, 1.28, 1.75, 0.24, 0.24, 0.48, '#d1b6a0');
  }
}

export function buildNewDungeonVoxelBlocks(enemy) {
  const b = createVoxelBuilder(enemy);
  if (GHOSTS.has(enemy.id)) ghostShape(b, enemy);
  else if (BIRDS.has(enemy.id)) birdShape(b, enemy);
  else if (QUADRUPEDS.has(enemy.id)) quadrupedShape(b, enemy);
  else if (CONSTRUCTS.has(enemy.id)) constructShape(b, enemy);
  else if (RESEARCHERS.has(enemy.id)) researcherShape(b, enemy);
  else if (enemy.id.startsWith('grave')) {
    ghostShape(b, enemy);
    if (enemy.id === 'graveCoffinCrawler' || enemy.id === 'graveCryptBehemoth') {
      b.add('Coffin', -0.25, 0.9, 0, 2.65, 1.78, 2.12, '#726a77');
      b.add('Coffin_Lid', 0.12, 2.76, 0, 2.82, 1.88, 0.35, '#aa9aaa');
      b.line('Coffin_Runes', [-0.96, 2.95, 0], [1.0, 2.95, 0], 0.1, enemy.color, 7);
    } else if (enemy.id === 'graveUndertakerAbomination') {
      for (const side of [-1, 1]) {
        b.add('Coffin_Bearer', -0.25, 2.55, side * 1.34, 0.34, 0.3, 2.0, '#544855');
        b.add('Coffin_Crossbar', -0.25, 3.56, side * 1.34, 0.5, 0.36, 0.38, '#94859a');
      }
    }
  } else {
    throw new Error(`No voxel anatomy for ${enemy.id}`);
  }

  const limits = enemy.boss ? [200, 282] : enemy.elite ? [108, 156] : [48, 76];
  return finalizeVoxelComplexity(b, enemy, limits[0], limits[1]);
}
