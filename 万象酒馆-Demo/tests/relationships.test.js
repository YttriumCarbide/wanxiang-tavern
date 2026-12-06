import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign } from '../src/campaign.js';
import { defaultProtagonist } from '../src/content/protagonist.js';
import {
  addPairAffection,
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

test('daily invitation affection updates the authoritative pair and legacy mirror', () => {
  const library = newCampaign(defaultProtagonist());
  const protagonist = library.campaign.protagonistId;
  const companion = 'official-edith';
  const key = [protagonist, companion].sort().join('::');
  library.relationships[companion] = { affection: 4, gains: 1, agreed: false };
  library.relationships.pairs = { [key]: { affection: 23, gains: 0 } };

  const change = addPairAffection(library, protagonist, companion, 7);

  assert.equal(change.affection, 30);
  assert.equal(change.delta, 7);
  assert.equal(library.relationships.pairs[key].affection, 30);
  assert.equal(library.relationships[companion].affection, 30);
});
