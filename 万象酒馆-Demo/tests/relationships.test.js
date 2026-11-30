import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign } from '../src/campaign.js';
import { defaultProtagonist } from '../src/content/qingyuan.js';
import {
  applyRelationshipActions,
  relationship,
  relationshipBetween,
} from '../src/relationships.js';

test('pair affection is authoritative over legacy protagonist fields and replies mirror it', () => {
  const library = newCampaign(defaultProtagonist());
  const player = library.campaign.protagonistId;
  const companion = 'official-edith';
  const key = [player, companion].sort().join('::');
  library.relationships[companion] = { affection: 4, gains: 1, agreed: false };
  library.relationships.pairs ||= {};
  library.relationships.pairs[key] = { affection: 23, gains: 0 };

  assert.equal(relationshipBetween(library, player, companion).affection, 23);
  assert.equal(relationship(library, companion).affection, 23);
  applyRelationshipActions(library, { affection: [{ id: companion, delta: -2 }] });
  assert.equal(relationshipBetween(library, player, companion).affection, 21);
  assert.equal(library.relationships[companion].affection, 21);
  applyRelationshipActions(library, { affection: [{ id: companion, delta: 2 }] });
  assert.equal(relationshipBetween(library, player, companion).affection, 23);
  assert.equal(library.relationships[companion].affection, 23);
});
