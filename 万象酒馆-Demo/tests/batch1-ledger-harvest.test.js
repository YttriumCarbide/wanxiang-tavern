import test from 'node:test';
import assert from 'node:assert/strict';
import { newLibrary, officialCharacter, restoreLibrary } from '../src/ai/library.js';
import { OFFICIAL_VISITORS } from '../src/content/official-visitors.js';
import { defaultProtagonist } from '../src/content/qingyuan.js';
import { buildExpeditionHarvest, recordExpeditionHarvest } from '../src/expedition-harvest.js';
import { claimBattleRewards } from '../src/rewards.js';
import { HEROES } from '../src/data.js';
import { GEM_POOL } from '../src/content/gems.js';
import { DECORATION_POOL } from '../src/content/decorations.js';
import { EMBLEMS } from '../src/emblems.js';

test('all official characters include multiple mvpLines across creation and restore', () => {
  const library = newLibrary();
  const protagonist = defaultProtagonist(library);
  assert.ok(
    Array.isArray(protagonist.setting.mvpLines) && protagonist.setting.mvpLines.length >= 3,
  );
  for (const hero of HEROES) {
    const member = library.characters.find((item) => item.id === `official-${hero.id}`);
    assert.ok(member, `missing official-${hero.id}`);
    assert.ok(
      Array.isArray(member.setting.mvpLines) && member.setting.mvpLines.length >= 3,
      `missing mvpLines for official-${hero.id}`,
    );
  }
  for (const id of ['edith', 'pandora', ...Object.keys(OFFICIAL_VISITORS)]) {
    const member = officialCharacter(id);
    assert.ok(
      Array.isArray(member.setting.mvpLines) && member.setting.mvpLines.length >= 3,
      `missing mvpLines for ${id}`,
    );
  }
  const saved = {
    ...newLibrary(),
    characters: [
      ...newLibrary().characters.map((member) => ({
        ...member,
        setting: { name: member.setting.name, worldbook: member.setting.worldbook },
      })),
      {
        ...protagonist,
        setting: {
          name: protagonist.setting.name,
          worldbook: protagonist.setting.worldbook,
          formatVersion: 3,
        },
      },
    ],
  };
  const restored = restoreLibrary(saved);
  const restoredProtag = restored.characters.find((item) => item.id === 'character-qingyuan');
  assert.ok(restoredProtag?.setting?.mvpLines?.length >= 3);
  const restoredAegis = restored.characters.find((item) => item.id === 'official-aegis');
  assert.ok(restoredAegis?.setting?.mvpLines?.length >= 3);
});

test('expedition harvest idempotently aggregates rewards, drops, emblems, and archive loot', () => {
  const library = newLibrary();
  const expedition = { id: 'exp-harvest-1', index: 4 };
  const gemId = GEM_POOL[0].id;
  const decorationId = DECORATION_POOL[0].id;
  const emblemId = Object.keys(EMBLEMS)[0];
  const drop = {
    summonContracts: 0,
    gold: 20,
    items: { 'health-potion': 2 },
    gems: [{ gemId, instanceId: 'gem-1' }],
    decorations: [{ decorationId, instanceId: 'deco-1' }],
  };
  claimBattleRewards(library, 'claim-1', drop);
  recordExpeditionHarvest(expedition, 'claim-1', drop);
  recordExpeditionHarvest(expedition, 'claim-1', drop);
  recordExpeditionHarvest(expedition, 'emblem-1', { emblemIds: [emblemId] });
  const runId = 'run-harvest-test';
  library.archives.items.push({
    id: 'treasure-1',
    name: '古银圣杯',
    description: '铭刻星纹的遗迹圣器。',
    value: 18,
    source: { runId, encounter: 4 },
    converted: true,
  });
  const harvest = buildExpeditionHarvest(library, expedition, runId, 18);
  assert.equal(harvest.totals.gold, 20);
  assert.equal(harvest.totals.ether, 18);
  assert.equal(harvest.items[0].count, 2);
  assert.ok(harvest.items[0].description.length > 0);
  assert.equal(harvest.gems.length, 1);
  assert.ok(harvest.gems[0].description.length > 0);
  assert.equal(harvest.emblems.length, 1);
  assert.equal(harvest.treasures.length, 1);
});
