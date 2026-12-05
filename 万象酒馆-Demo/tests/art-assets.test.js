import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { BIOMES } from '../src/content/biomes.js';
import { DUNGEON_SCENE_IDS, REGIONS } from '../src/content/regions.js';
import { ENEMIES, BOSSES } from '../src/data.js';
import { newBattle, preview, advance, makeAction } from '../src/engine.js';
import { triggeredStatusVisuals } from '../src/status-effects.js';
import { generationInput } from '../server/prompts.mjs';
import { newLibrary } from '../src/ai/library.js';
import { settingOnly } from '../src/ai/contracts.js';

test('equipment voucher emblem remains centered in the ticket face', async () => {
  const svg = await readFile(
    new URL('../assets/icons/equipment-voucher.svg', import.meta.url),
    'utf8',
  );
  const viewBox = svg
    .match(/\bviewBox="([^"]+)"/)?.[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [crest, inlay] = svg.matchAll(/<polygon\b[^>]*\bpoints="([^"]+)"/g);
  assert.equal(viewBox?.length, 4, 'The voucher SVG must declare a four-value viewBox');
  assert(crest && inlay, 'The voucher must include the crest and its inlay');

  const [left, top, width, height] = viewBox;
  for (const [, points] of [crest, inlay]) {
    const coordinates = points
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const xs = coordinates.filter((_, index) => index % 2 === 0);
    const ys = coordinates.filter((_, index) => index % 2 === 1);
    assert.deepEqual(
      [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
      [left + width / 2, top + height / 2],
      'The crest and inlay must each be centered within the SVG viewBox',
    );
  }
});

test('dungeon battle models keep the six card anchors and miniatures have their own plinths', async () => {
  const anchors = /^Placeholder_(Friendly|Enemy)_\d+$/;
  const landmarks = ['Champion_Gate', 'Silver_Shield'];
  for (const [index, id] of DUNGEON_SCENE_IDS.entries()) {
    for (const miniature of [false, true]) {
      const filename = (miniature ? 'preview-' : '') + id + '.glb';
      const file = await readFile(new URL('../assets/' + filename, import.meta.url));
      const source = await readFile(
        new URL('../../万象异境-体素模型/' + filename, import.meta.url),
      );
      assert(file.equals(source));
      assert.equal(file.readUInt32LE(0), 0x46546c67);
      assert.equal(file.readUInt32LE(8), file.length);
      const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
      const names = gltf.nodes.map(({ name }) => name);
      assert.equal(gltf.extras.biome, id);
      assert.equal(names.filter((name) => anchors.test(name)).length, miniature ? 0 : 6);
      assert.equal(names.includes('Miniature_Plinth'), miniature);
      assert.equal(gltf.extras.components.Six_Grounded_Foundations ?? 0, miniature ? 0 : 12);
      assert(names.includes(landmarks[index]));
    }
  }
  const library = newLibrary();
  const script = generationInput('script', {
    party: library.characters.map(settingOnly),
    boss: 'bossGate',
    brief: '场景参考',
  });
  assert.deepEqual(
    script.request.optionalLocationReferences.map(({ id, name }) => [id, name]),
    DUNGEON_SCENE_IDS.map((id) => [id, REGIONS[id].name]),
  );
});

test('three authored arenas retain six full-size cards, moving machinery and valid packed geometry', async () => {
  for (const id of ['frost', 'forge', 'tide']) {
    const file = await readFile(new URL(`../assets/${id}.glb`, import.meta.url));
    assert.equal(file.readUInt32LE(0), 0x46546c67);
    assert.equal(file.readUInt32LE(8), file.length);
    const length = file.readUInt32LE(12);
    const gltf = JSON.parse(file.subarray(20, 20 + length).toString());
    assert(gltf.extras.voxelBoxes >= 1800);
    assert.equal(
      gltf.nodes.filter((node) => /^Placeholder_(Friendly|Enemy)_\d+$/.test(node.name)).length,
      6,
    );
    const names = gltf.nodes.map((node) => node.name);
    assert(names.includes('Six_Grounded_Foundations'));
    if (id === 'frost')
      assert.equal(names.filter((name) => name.startsWith('Motion_Minecart')).length, 4);
    if (id === 'forge') assert(names.some((name) => name.startsWith('Motion_Piston')));
    if (id === 'tide') assert(names.some((name) => name.startsWith('Motion_Orbit')));
    for (const view of gltf.bufferViews)
      assert((view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength);
    for (const mesh of gltf.meshes)
      for (const primitive of mesh.primitives) {
        assert(gltf.materials[primitive.material]);
        for (const index of Object.values(primitive.attributes)) assert(gltf.accessors[index]);
      }
    assert.equal(BIOMES[id].asset, id);
  }
});

test('eight additional theme arenas keep six card roots, packed geometry and preview dioramas', async () => {
  const originalFile = await readFile(new URL('../assets/battle.glb', import.meta.url));
  const originalLength = originalFile.readUInt32LE(12);
  const original = JSON.parse(originalFile.subarray(20, 20 + originalLength).toString());
  const floorNames = original.scenes[original.scene || 0].nodes
    .map((index) => original.nodes[index].name)
    .filter((name) =>
      /^(01_Continuous_Stone_Floor|24_Continuous_Outer_Floor_|24_Outer_Floor_Mortar|Decorated_Halves_With_Six_Grounded_Stone_Bases)/.test(
        name,
      ),
    );
  assert(floorNames.length >= 5);
  function accessorBytes(file, document, jsonLength, index) {
    const accessor = document.accessors[index];
    const view = document.bufferViews[accessor.bufferView];
    const start = 28 + jsonLength + (view.byteOffset || 0);
    return file.subarray(start, start + view.byteLength);
  }
  const landmarks = {
    dynasty: 'Landscape_Palace_Gallery_Roof',
    xianxia: 'Landscape_Immortal_Pavilion_Roof',
    castle: 'Landscape_Fortress_Masonry',
    arcane: 'Landscape_Observatory_Astrolabe',
    metropolis: 'Landscape_City_Block',
    nexus: 'Landscape_Reactor_Containment_Rings',
    wasteland: 'Landscape_Collapsed_Overpass',
    relic: 'Landscape_Stepped_Pyramid',
  };
  for (const [id, landmark] of Object.entries(landmarks)) {
    const file = await readFile(new URL(`../assets/${id}.glb`, import.meta.url));
    assert.equal(file.readUInt32LE(0), 0x46546c67);
    assert.equal(file.readUInt32LE(8), file.length);
    const length = file.readUInt32LE(12);
    const gltf = JSON.parse(file.subarray(20, 20 + length).toString());
    assert(Number.isInteger(gltf.extras.voxelBoxes) && gltf.extras.voxelBoxes > 0);
    assert.equal(
      gltf.nodes.filter((node) => /^Placeholder_(Friendly|Enemy)_\d+$/.test(node.name)).length,
      6,
    );
    assert(
      gltf.nodes.some((node) => node.name === landmark),
      `${id} must retain its own landmark`,
    );
    assert.equal(gltf.extras.peripheryLayout.mode, 'authored-large');
    assert(gltf.extras.peripheryLayout.uniqueSpan[0] >= 7.9);
    assert(gltf.extras.peripheryLayout.uniqueSpan[1] >= 19.1);
    assert(gltf.extras.peripheryLayout.zones.length >= 5);
    assert(gltf.nodes.some((node) => node.scale?.[0] === -1));
    assert.equal(BIOMES[id].view, undefined, 'All maps use the original battle camera');
    for (const name of floorNames) {
      const sourceNode = original.nodes.find((node) => node.name === name);
      const node = gltf.nodes.find((node) => node.name === name);
      assert(node, `${id} must reuse the original ${name}`);
      const sourcePrimitive = original.meshes[sourceNode.mesh].primitives[0];
      const primitive = gltf.meshes[node.mesh].primitives[0];
      for (const [attribute, sourceIndex] of Object.entries(sourcePrimitive.attributes))
        assert.deepEqual(
          accessorBytes(file, gltf, length, primitive.attributes[attribute]),
          accessorBytes(originalFile, original, originalLength, sourceIndex),
          `${id}: original floor ${attribute} must remain byte-for-byte identical`,
        );
      assert.deepEqual(
        accessorBytes(file, gltf, length, primitive.indices),
        accessorBytes(originalFile, original, originalLength, sourcePrimitive.indices),
      );
    }
    for (const view of gltf.bufferViews)
      assert((view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength);
    for (const mesh of gltf.meshes)
      for (const primitive of mesh.primitives) {
        assert(gltf.materials[primitive.material]);
        assert(gltf.accessors[primitive.attributes.POSITION].count > 0);
        for (const index of Object.values(primitive.attributes)) assert(gltf.accessors[index]);
      }
    for (const node of gltf.nodes.filter((node) =>
      Object.hasOwn(gltf.extras.components, node.name),
    )) {
      const primitive = gltf.meshes[node.mesh].primitives[0];
      const vertices = accessorBytes(file, gltf, length, primitive.attributes.POSITION);
      for (let start = 0; start < vertices.length; start += 24 * 12) {
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (let vertex = 0; vertex < 24; vertex++)
          for (let axis = 0; axis < 3; axis++) {
            const value = vertices.readFloatLE(start + vertex * 12 + axis * 4);
            min[axis] = Math.min(min[axis], value);
            max[axis] = Math.max(max[axis], value);
          }
        assert(
          max[1] <= 0.041 ||
            max[0] <= -6.449 ||
            min[0] >= 6.449 ||
            max[2] <= -5.449 ||
            min[2] >= 5.449,
          `${id}: ${node.name} cannot intrude into the original central board`,
        );
      }
    }
    assert.equal(BIOMES[id].asset, id);
    const preview = await readFile(new URL(`../assets/preview-${id}.glb`, import.meta.url));
    assert.equal(preview.readUInt32LE(0), 0x46546c67);
    assert.equal(preview.readUInt32LE(8), preview.length);
  }
});

test('graystone quarry arena and miniature preview keep six cards, asymmetric non-intruding scenery and motion nodes', async () => {
  const readGlb = async (filename) => {
    const file = await readFile(new URL(`../assets/${filename}`, import.meta.url));
    assert.equal(file.readUInt32LE(0), 0x46546c67, `${filename}: invalid GLB magic`);
    assert.equal(file.readUInt32LE(8), file.length, `${filename}: length mismatch`);
    const jsonLen = file.readUInt32LE(12);
    const gltf = JSON.parse(file.subarray(20, 20 + jsonLen).toString('utf8'));
    for (const view of gltf.bufferViews)
      assert((view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength);
    for (const mesh of gltf.meshes)
      for (const primitive of mesh.primitives) {
        assert(gltf.materials[primitive.material]);
        assert(gltf.accessors[primitive.attributes.POSITION].count > 0);
        for (const index of Object.values(primitive.attributes)) assert(gltf.accessors[index]);
      }
    return { file, jsonLen, gltf };
  };

  const { file, jsonLen, gltf } = await readGlb('graystone-quarry.glb');
  assert(gltf.extras.voxelBoxes >= 1500);
  assert.equal(
    gltf.nodes.filter((node) => /^Placeholder_(Friendly|Enemy)_\d+$/.test(node.name)).length,
    6,
  );
  const names = gltf.nodes.map((node) => node.name);
  assert(names.includes('Six_Grounded_Foundations'));
  assert(names.includes('Landmark_Quarry_Mine_Rift'));
  assert(names.includes('Motion_Quarry_Rift_Crystal'));
  assert(names.includes('Motion_Quarry_Crane_Load'));
  assert.equal(gltf.extras.peripheryLayout.mode, 'authored-large');
  assert.equal(gltf.extras.peripheryLayout.mirroredRight, false);
  assert(gltf.extras.peripheryLayout.zones.length >= 5);
  assert(gltf.extras.peripheryLayout.bounds.x >= 20);
  assert(gltf.extras.peripheryLayout.bounds.z >= 15);

  const centralPrefixes = new Set([
    '00_Deep_Quarry_Bedrock',
    '01_Quarry_Floor_Base',
    '02_Central_Quarry_Slabs',
    '03_Enemy_Blast_Slate',
    '04_Center_Track_And_Ring',
    'Six_Grounded_Foundations',
    'Revealed_Dais_Engraving',
    'Dais_Corner_Inlay',
    'Edge_Curb',
  ]);
  for (const node of gltf.nodes.filter(
    (entry) =>
      Object.hasOwn(gltf.extras.components, entry.name) && !centralPrefixes.has(entry.name),
  )) {
    const primitive = gltf.meshes[node.mesh].primitives[0];
    const accessor = gltf.accessors[primitive.attributes.POSITION];
    const view = gltf.bufferViews[accessor.bufferView];
    const start = 28 + jsonLen + (view.byteOffset || 0);
    const vertices = file.subarray(start, start + view.byteLength);
    const tx = node.translation || [0, 0, 0];
    for (let offset = 0; offset < vertices.length; offset += 24 * 12) {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let vertex = 0; vertex < 24; vertex++) {
        for (let axis = 0; axis < 3; axis++) {
          const value = vertices.readFloatLE(offset + vertex * 12 + axis * 4) + tx[axis];
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
      }
      assert(
        max[1] <= 0.12 || max[0] <= -6.45 || min[0] >= 6.45 || max[2] <= -5.45 || min[2] >= 5.45,
        `graystone-quarry: ${node.name} intruded into central battle zone`,
      );
    }
  }

  const { gltf: previewGltf } = await readGlb('preview-graystone-quarry.glb');
  assert(previewGltf.extras.voxelBoxes >= 600);
  const previewNames = previewGltf.nodes.map((node) => node.name);
  assert(previewNames.includes('Minecart'));
  assert(previewNames.includes('Flame'));
  assert.equal(BIOMES['graystone-quarry'].asset, 'graystone-quarry');
  assert.equal(REGIONS['graystone-quarry'].biome, 'graystone-quarry');
});

test('city market and black market arenas and miniature previews keep six cards, asymmetric non-intruding scenery and motion nodes', async () => {
  const readGlb = async (filename) => {
    const file = await readFile(new URL(`../assets/${filename}`, import.meta.url));
    assert.equal(file.readUInt32LE(0), 0x46546c67, `${filename}: invalid GLB magic`);
    assert.equal(file.readUInt32LE(8), file.length, `${filename}: length mismatch`);
    const jsonLen = file.readUInt32LE(12);
    const gltf = JSON.parse(file.subarray(20, 20 + jsonLen).toString('utf8'));
    for (const view of gltf.bufferViews)
      assert((view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength);
    for (const mesh of gltf.meshes)
      for (const primitive of mesh.primitives) {
        assert(gltf.materials[primitive.material]);
        assert(gltf.accessors[primitive.attributes.POSITION].count > 0);
        for (const index of Object.values(primitive.attributes)) assert(gltf.accessors[index]);
      }
    return { file, jsonLen, gltf };
  };

  const specs = [
    {
      id: 'city-market',
      landmark: 'Landmark_Market_Archway',
      motions: ['Motion_Market_Signboard', 'Motion_Market_Weathervane'],
      centralGroups: new Set([
        '00_Deep_City_Bedrock',
        '01_City_Street_Base',
        '02_Central_Market_Cobbles',
        '03_Enemy_Shaded_Cobbles',
        '04_Center_Crosswalk_Inlay',
        'Six_Grounded_Foundations',
        'Revealed_Dais_Engraving',
        'Dais_Corner_Inlay',
        'Edge_Curb',
      ]),
    },
    {
      id: 'black-market',
      landmark: 'Landmark_BlackMarket_Auction',
      motions: ['Motion_BlackMarket_Cage', 'Motion_BlackMarket_Pulley'],
      centralGroups: new Set([
        '00_Harbor_Basin_Bedrock',
        '01_Harbor_Basin_Water',
        '02_Central_Wharf_Deck',
        '03_Enemy_Cargo_Wharf',
        '04_Tidal_Slip_Water',
        '05_Wharf_Crossings',
        'Six_Grounded_Foundations',
        'Revealed_Dais_Engraving',
        'Dais_Corner_Inlay',
        'Edge_Curb',
      ]),
    },
    {
      id: 'wilderness',
      landmark: 'Landmark_Wilderness_Crossroads',
      motions: ['Motion_Wilderness_Banner', 'Motion_Wilderness_Weathervane'],
      centralGroups: new Set([
        '00_Deep_Earth_Bedrock',
        '01_Outer_Meadow_Floor',
        '01_Grassy_Turf_Floor',
        '02_Winding_Dirt_Road_Floor',
        '03_Road_Verge_Floor',
        '04_Road_Pebbles_Floor',
        '05_Meadow_Tufts_Floor',
        '05_Meadow_Blossoms_Floor',
        '06_Sun_Compass_Medallion',
        '06_Sun_Compass_Rays',
        '06_Sun_Compass_Core',
        'Six_Grounded_Foundations',
        'Revealed_Dais_Engraving',
        'Dais_Corner_Inlay',
        'Board_Border_Curb',
        'Outer_Road_Curb',
      ]),
    },
  ];

  const cardAnchors = (gltf) =>
    gltf.nodes.filter(({ name }) => /^Placeholder_(Friendly|Enemy)_\d+$/.test(name));

  for (const spec of specs) {
    const blackMarket = spec.id === 'black-market';
    const filename = `${spec.id}.glb`;
    const { file, jsonLen, gltf } = await readGlb(filename);
    assert(gltf.extras.voxelBoxes >= 1500, `${spec.id}: expected >= 1500 voxel boxes`);
    assert.equal(cardAnchors(gltf).length, 6);
    const names = gltf.nodes.map((node) => node.name);
    assert(
      names.includes('Six_Grounded_Foundations'),
      `${spec.id}: missing Six_Grounded_Foundations`,
    );
    assert(names.includes(spec.landmark), `${spec.id}: missing ${spec.landmark}`);
    for (const motion of spec.motions)
      assert(names.includes(motion), `${spec.id}: missing ${motion}`);
    if (blackMarket) {
      assert.equal(gltf.extras.biome, 'black-market');
      assert.deepEqual(gltf.extras.motionNodes, spec.motions);
      assert(gltf.extras.peripheryLayout.zones.includes('south-timber-wharf'));
      assert(gltf.extras.peripheryLayout.zones.includes('tidal-cargo-berth'));
      for (const group of [
        'Landmark_BlackMarket_Harbor',
        'Landmark_BlackMarket_Harbor_Skiff',
        'South_Timber_Quay',
        'East_Tidal_Inlet_Water',
      ])
        assert(names.includes(group), `black-market: missing ${group}`);
      assert(!names.some((name) => /quarry|minecart/i.test(name)));

      function bounds(name) {
        const node = gltf.nodes.find((entry) => entry.name === name);
        assert(node && Number.isInteger(node.mesh), `black-market: missing mesh ${name}`);
        const index = gltf.meshes[node.mesh].primitives[0].attributes.POSITION;
        return gltf.accessors[index];
      }
      const tidalSlip = bounds('04_Tidal_Slip_Water');
      const friendlyDeck = bounds('02_Central_Wharf_Deck');
      const enemyDeck = bounds('03_Enemy_Cargo_Wharf');
      assert(
        friendlyDeck.min[2] >= 0.5 && enemyDeck.max[2] <= -0.5,
        'Opposing wharves leave a channel',
      );
      assert(tidalSlip.min[2] < -0.5 && tidalSlip.max[2] > 0.5, 'Water fills the channel');
      assert(tidalSlip.max[1] < 0, 'The water stays below the battle decks');

      const quarry = await readGlb('graystone-quarry.glb');
      const quarryTrackNode = quarry.gltf.nodes.find(
        ({ name }) => name === '04_Center_Track_And_Ring',
      );
      assert(quarryTrackNode, 'graystone-quarry: missing center track geometry');
      const quarryTrack =
        quarry.gltf.accessors[
          quarry.gltf.meshes[quarryTrackNode.mesh].primitives[0].attributes.POSITION
        ];
      assert(
        quarryTrack.min[2] < 0 &&
          quarryTrack.max[2] > 0 &&
          tidalSlip.max[1] < quarryTrack.min[1] - 0.12,
        'Black Market has a recessed channel; Graystone Quarry has raised center rails',
      );

      const { gltf: template } = await readGlb('battle.glb');
      const transforms = (model) =>
        cardAnchors(model).map(({ name, translation, rotation, scale }) => ({
          name,
          translation,
          rotation,
          scale,
        }));
      assert.deepEqual(transforms(gltf), transforms(template), 'Card transforms must not move');
    }
    assert.equal(gltf.extras.peripheryLayout.mode, 'authored-large');
    assert.equal(gltf.extras.peripheryLayout.mirroredRight, false);
    assert(gltf.extras.peripheryLayout.zones.length >= 5);
    assert(gltf.extras.peripheryLayout.bounds.x >= 20);
    assert(gltf.extras.peripheryLayout.bounds.z >= 15);

    for (const node of gltf.nodes.filter(
      (entry) =>
        Object.hasOwn(gltf.extras.components, entry.name) && !spec.centralGroups.has(entry.name),
    )) {
      const primitive = gltf.meshes[node.mesh].primitives[0];
      const accessor = gltf.accessors[primitive.attributes.POSITION];
      const view = gltf.bufferViews[accessor.bufferView];
      const start = 28 + jsonLen + (view.byteOffset || 0);
      const vertices = file.subarray(start, start + view.byteLength);
      const tx = node.translation || [0, 0, 0];
      for (let offset = 0; offset < vertices.length; offset += 24 * 12) {
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (let vertex = 0; vertex < 24; vertex++) {
          for (let axis = 0; axis < 3; axis++) {
            const value = vertices.readFloatLE(offset + vertex * 12 + axis * 4) + tx[axis];
            min[axis] = Math.min(min[axis], value);
            max[axis] = Math.max(max[axis], value);
          }
        }
        assert(
          max[1] <= 0.12 || max[0] <= -6.45 || min[0] >= 6.45 || max[2] <= -5.45 || min[2] >= 5.45,
          `${spec.id}: ${node.name} intruded into central battle zone`,
        );
      }
    }

    const previewFilename = `preview-${filename}`;
    const { file: previewFile, gltf: previewGltf } = await readGlb(previewFilename);
    assert(previewGltf.extras.voxelBoxes >= 600, `${previewFilename}: expected >= 600 voxel boxes`);
    const previewNames = previewGltf.nodes.map((node) => node.name);
    if (blackMarket) {
      for (const group of ['Preview_Harbor_Water', 'Preview_Harbor_Skiff', 'Preview_Harbor_Pier'])
        assert(previewNames.includes(group), `${previewFilename}: missing ${group}`);
      assert(!previewNames.some((name) => /quarry|minecart/i.test(name)));
      assert.equal(cardAnchors(previewGltf).length, 0);

      const catalog = JSON.parse(
        await readFile(new URL('../assets/asset-catalog.json', import.meta.url), 'utf8'),
      );
      for (const [asset, bytes] of [
        [filename, file],
        [previewFilename, previewFile],
      ]) {
        const source = await readFile(new URL(`../../万象异境-体素模型/${asset}`, import.meta.url));
        assert(bytes.equals(source), `${asset}: source and runtime copies differ`);
        assert.deepEqual(catalog.files[`assets/${asset}`], {
          bytes: bytes.length,
          hash: createHash('sha256').update(bytes).digest('hex'),
        });
      }
    } else if (spec.id === 'wilderness') {
      for (const group of [
        'Preview_Relic_Arch',
        'Preview_Sun_Seal',
        'Preview_Brook',
        'Preview_Footbridge',
      ])
        assert(previewNames.includes(group), `${previewFilename}: missing ${group}`);
      assert.equal(cardAnchors(previewGltf).length, 0);
    } else {
      assert(previewNames.includes('Minecart'), `${previewFilename}: missing Minecart`);
    }
    assert(previewNames.includes('Flame'), `preview-${spec.id}: missing Flame`);
    assert.equal(BIOMES[spec.id].asset, spec.id);
    assert.equal(REGIONS[spec.id].biome ?? spec.id, spec.id);
  }
});

test('new enemies have original voxel studies, portraits, lore-ready IDs and a usable third boss route', async () => {
  for (const id of ['crystalBeetle', 'cinderImp', 'tideJelly', 'bossTide']) {
    const enemy = [...ENEMIES, ...BOSSES].find((entry) => entry.id === id);
    assert(enemy);
    const portrait = await readFile(
      new URL(`../assets/portraits/${enemy.portrait}.svg`, import.meta.url),
      'utf8',
    );
    assert.match(portrait, /width="600" height="900"/);
    if (id === 'crystalBeetle') assert((portrait.match(/<polygon/g) || []).length >= 60);
    else {
      assert.match(portrait, /data-art-style="isometric-voxel-v3"/);
      assert(portrait.includes(`data-enemy-model="${id}"`));
      assert.match(portrait, /transform="translate\([^"]+\) scale\([0-9.]+\)"/);
      assert.match(portrait, /<polygon points="/);
    }
    const model = await readFile(new URL(`../assets/${enemy.portrait}.glb`, import.meta.url));
    assert.equal(model.readUInt32LE(0), 0x46546c67);
  }
  const context = generationInput('script', {
    brief: '沿矿轨与潮灯探索',
    boss: 'bossTide',
    party: newLibrary().characters.map(settingOnly),
  });
  assert.equal(context.encounters[4].map, 'tide');
  assert(context.encounters[4].enemies.some((enemy) => enemy.id === 'bossTide'));
});

test('early enemy cards and models resolve to their voxel sources and catalog entries', async () => {
  const newModels = new Set([
    'mossSlime',
    'sprout',
    'pebble',
    'hound',
    'warden',
    'hexer',
    'bossGate',
    'bossBloom',
  ]);
  const ids = [...newModels, 'crystalBeetle', 'cinderImp', 'tideJelly', 'bossTide'];
  const definitions = new Map([...ENEMIES, ...BOSSES].map((enemy) => [enemy.id, enemy]));
  const catalog = JSON.parse(
    await readFile(new URL('../assets/asset-catalog.json', import.meta.url), 'utf8'),
  );

  for (const id of ids) {
    const enemy = definitions.get(id);
    assert(enemy, `Missing formal enemy definition: ${id}`);
    assert.match(enemy.model || '', /\.glb$/u, `Missing GLB binding: ${id}`);
    const modelBytes = await readFile(new URL(`../assets/${enemy.model}`, import.meta.url));
    assert.equal(modelBytes.readUInt32LE(0), 0x46546c67, `Invalid GLB: ${enemy.model}`);
    assert.equal(modelBytes.readUInt32LE(4), 2);
    assert.equal(modelBytes.readUInt32LE(8), modelBytes.length);
    const jsonLength = modelBytes.readUInt32LE(12);
    const gltf = JSON.parse(modelBytes.subarray(20, 20 + jsonLength).toString('utf8'));
    assert(gltf.extras.voxelBoxes > 0, `Empty voxel model: ${enemy.model}`);
    for (const view of gltf.bufferViews)
      assert((view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength);
    assert.deepEqual(catalog.files[`assets/${enemy.model}`], {
      bytes: modelBytes.length,
      hash: createHash('sha256').update(modelBytes).digest('hex'),
    });

    const portrait = await readFile(
      new URL(`../assets/portraits/${enemy.portrait}.svg`, import.meta.url),
      'utf8',
    );
    assert.match(portrait, /<svg\b/u);
    assert.match(portrait, /<polygon points=/u);
    assert.deepEqual(catalog.files[`assets/portraits/${enemy.portrait}.svg`], {
      bytes: Buffer.byteLength(portrait),
      hash: createHash('sha256').update(portrait).digest('hex'),
    });

    if (newModels.has(id)) {
      assert.equal(gltf.extras.enemyId, id);
      const slug = enemy.model.replace(/\.glb$/u, '');
      const sourceModel = await readFile(
        new URL(`../../万象异境-体素模型/早期敌人/${enemy.model}`, import.meta.url),
      );
      assert(modelBytes.equals(sourceModel), `Source/runtime GLBs differ: ${enemy.model}`);
      const source = JSON.parse(
        await readFile(
          new URL(`../../万象异境-体素模型/早期敌人/${slug}.json`, import.meta.url),
          'utf8',
        ),
      );
      assert.equal(source.id, id);
      assert(source.blocks.length >= 12, `Voxel source is too sparse: ${id}`);
      assert.match(portrait, /data-art-style="isometric-voxel-v3"/u);
      assert(portrait.includes(`data-enemy-model="${id}"`));
    }
  }
});

test('bleeding, poison and regeneration visuals are driven by actual ordered resolution events', () => {
  const state = advance(preview(newBattle(['pebble']), []));
  state.units.lyria.buffs.bleed = 2;
  state.units.aegis.buffs.poison = 3;
  state.units.morrow.buffs.regen = 2;
  state.units.morrow.hp -= 4;
  const result = preview(state, [makeAction(state, 'lyria', 'attack', 'pebble', 0)]);
  assert(result.valid);
  let before = state;
  const seen = [];
  for (const event of result.events) {
    seen.push(...triggeredStatusVisuals(event, before));
    before = event.after;
  }
  assert.equal(seen.filter((item) => item.id === 'lyria' && item.type === 'bleed').length, 1);
  assert.equal(seen.filter((item) => item.id === 'aegis' && item.type === 'poison').length, 1);
  assert(seen.some((item) => item.id === 'morrow' && item.type === 'regen'));
  assert(
    seen.findIndex((item) => item.type === 'regen') <
      seen.findIndex((item) => item.type === 'poison'),
  );
  assert.equal(state.units.lyria.hp, 36, 'presentation annotations must not mutate the input');
});
