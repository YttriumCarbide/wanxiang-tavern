import test from 'node:test';
import assert from 'node:assert/strict';
import { newLibrary } from '../src/ai/library.js';
import { townResidents } from '../src/town-residents.js';
import { SCENE_VISITOR_SPOTS } from '../src/content/tavern-visitors.js';
import { explorationScene } from '../src/exploration/scenes.js';

test('Plan B retires outside NPC visitors and side-place spawning while keeping tavern interiors intact', () => {
  const library = newLibrary();
  for (const outside of ['lantern-workshop', 'city-center', 'market', 'rampart', 'outskirts']) {
    assert.deepEqual(townResidents(library, outside), []);
    assert.equal(Object.hasOwn(SCENE_VISITOR_SPOTS, outside), false);
    assert.equal(explorationScene(outside).visitors, false);
  }
  for (const room of ['tavern', 'corridor', 'room-a', 'room-b', 'room-master']) {
    assert.ok(Array.isArray(SCENE_VISITOR_SPOTS[room]) && SCENE_VISITOR_SPOTS[room].length >= 1);
  }
});
