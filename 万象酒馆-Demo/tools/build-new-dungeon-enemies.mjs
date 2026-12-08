import { mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DRAGONHUSK_BOSSES,
  DRAGONHUSK_ENEMIES,
  GRAVE_BOSSES,
  GRAVE_ENEMIES,
  LABORATORY_BOSSES,
  LABORATORY_ENEMIES,
} from '../src/content/new-dungeon-adversaries.js';
import { buildNewDungeonVoxelBlocks } from './new-dungeon-voxel-shapes.mjs';
import { renderVoxelEnemyPortrait } from './voxel-enemy-art.mjs';

const TIER_BOUNDS = {
  mob: [48, 76],
  elite: [108, 156],
  boss: [200, 282],
};

async function main() {
  const root = new URL('../../', import.meta.url);
  const sourceDirectory = new URL('../../万象异境-体素模型/新副本怪物/', import.meta.url);
  const portraitDirectory = new URL('../assets/portraits/', import.meta.url);
  const enemies = [
    ...GRAVE_ENEMIES,
    ...GRAVE_BOSSES,
    ...DRAGONHUSK_ENEMIES,
    ...DRAGONHUSK_BOSSES,
    ...LABORATORY_ENEMIES,
    ...LABORATORY_BOSSES,
  ].filter((enemy) => !enemy.overlord);
  await mkdir(sourceDirectory, { recursive: true });
  await mkdir(portraitDirectory, { recursive: true });

  const records = [];
  for (const enemy of enemies) {
    const blocks = buildNewDungeonVoxelBlocks(enemy);
    const tier = enemy.boss ? 'boss' : enemy.elite ? 'elite' : 'mob';
    const [minimum, maximum] = TIER_BOUNDS[tier];
    const groups = new Set(blocks.map(({ group }) => group));
    const height =
      Math.max(...blocks.map(({ y, h }) => y + h)) - Math.min(...blocks.map(({ y }) => y));
    if (blocks.length < minimum || blocks.length > maximum) {
      throw new Error(`${enemy.id} has ${blocks.length} blocks outside [${minimum}, ${maximum}]`);
    }
    if (groups.size < 4 || height <= 3.2) {
      throw new Error(`${enemy.id} has an incomplete voxel anatomy`);
    }
    const record = {
      id: enemy.id,
      name: enemy.name,
      portrait: enemy.portrait,
      model: enemy.model,
      tier,
      blocks,
    };
    await writeFile(
      new URL(`${enemy.portrait}.json`, sourceDirectory),
      `${JSON.stringify(record, null, 2)}\n`,
    );
    await writeFile(
      new URL(`${enemy.portrait}.svg`, portraitDirectory),
      renderVoxelEnemyPortrait(enemy, blocks),
    );
    records.push({ id: enemy.id, portrait: enemy.portrait, model: enemy.model, tier });
  }

  await writeFile(
    new URL('new-dungeon-enemies.json', sourceDirectory),
    `${JSON.stringify(records, null, 2)}\n`,
  );
  const python = fileURLToPath(new URL('../../建模工具/.venv/Scripts/python.exe', import.meta.url));
  const exporter = fileURLToPath(
    new URL('../../建模工具/build_new_dungeon_enemies.py', import.meta.url),
  );
  const result = spawnSync(python, [exporter], {
    cwd: fileURLToPath(root),
    encoding: 'utf8',
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error(`New dungeon model export failed (${result.status})`);

  console.log(`Built ${records.length} new-dungeon voxel models and portraits`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
