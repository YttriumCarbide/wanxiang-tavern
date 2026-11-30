import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayback, nearDeathClaimKey } from '../src/app/playback.js';
import { newBattle, preview, advance, makeAction } from '../src/engine.js';
import { playbackBeats, PLAYBACK_BEAT_MS } from '../src/playback-timing.js';

test('near-death claims distinguish overland leg and wave while remaining stable within a battle', () => {
  const expedition = {
    id: 'journey',
    index: 3,
    overlandBattle: { overland: { run: 'route', leg: 'north' } },
  };
  const key = nearDeathClaimKey(expedition, 0, 'aegis');
  assert.equal(nearDeathClaimKey(expedition, 0, 'aegis'), key);
  assert.notEqual(nearDeathClaimKey({ ...expedition, index: 4 }, 0, 'aegis'), key);
  assert.notEqual(
    nearDeathClaimKey(
      { ...expedition, overlandBattle: { overland: { run: 'route', leg: 'south' } } },
      0,
      'aegis',
    ),
    key,
  );
  assert.notEqual(nearDeathClaimKey(expedition, 0, 'lyria'), key);
});

test('2 AP occupied slots retain their beat and end-of-round effects share one beat', () => {
  const result = {
    slots: [null, null, 'enemy'],
    events: [{ at: 0 }, { at: 2 }, { at: 3, type: 'regen' }, { at: 3, type: 'poison' }],
  };
  const beats = playbackBeats(result);
  assert.equal(beats.length, 4);
  assert.deepEqual(
    beats.map((beat) => beat.events.length),
    [1, 0, 1, 2],
  );
});

test('repeated casts occupy separate visual beats in the same timeline slot', () => {
  const events = [
    { at: 0, type: 'hero', actionId: 'one', repeatCount: 2, repeatIndex: 1 },
    { at: 0, type: 'hero', actionId: 'one', repeatCount: 2, repeatIndex: 2 },
    { at: 1, type: 'enemy' },
  ];
  const beats = playbackBeats({ slots: [null, 'enemy'], events });
  assert.deepEqual(
    beats.map((beat) => beat.at),
    [0, 0, 1],
  );
  assert.deepEqual(
    beats.map((beat) => beat.events),
    events.map((event) => [event]),
  );
});

test('hidden weapon lock plays in its own beat before the first attack', () => {
  const state = advance(preview(newBattle(['banditSyndicateKing']), []));
  const result = preview(state, []);
  const lock = result.events.find((event) => event.type === 'hiddenWeaponLock');
  assert.ok(lock, 'engine emits the lock event');
  assert.equal(lock.at, 0, 'round-start event belongs to a playable slot');
  const beats = playbackBeats(result);
  const lockBeat = beats.findIndex((beat) => beat.events.includes(lock));
  const attackBeat = beats.findIndex((beat) => beat.events.some((event) => event.type === 'enemy'));
  assert.ok(lockBeat >= 0 && lockBeat < attackBeat);
  assert.deepEqual(beats[lockBeat].events, [lock]);
});

test('actual playback uses identical beat durations when an attack kills, ignoring corpse lifetime', async (t) => {
  const previousDocument = globalThis.document;
  const element = {
    hidden: true,
    textContent: '',
    getAnimations: () => [],
    querySelector() {
      return this;
    },
    animate: () => ({ finished: Promise.resolve() }),
  };
  globalThis.document = { querySelector: () => element, querySelectorAll: () => [] };
  const waits = [];
  let interruptOnWait = null;
  t.mock.method(globalThis, 'setTimeout', (callback, duration) => {
    waits.push(duration);
    interruptOnWait?.();
    interruptOnWait = null;
    queueMicrotask(callback);
    return 0;
  });
  async function play(kill, interrupt = false) {
    let state = advance(preview(newBattle(['mossSlime', 'sprout']), []));
    if (kill) state.units.mossSlime.hp = 1;
    const plan = [makeAction(state, 'aegis', 'attack', 'mossSlime', 0)];
    const session = {
      ai: { library: { inventory: {}, characters: [], party: [] } },
      journey: { expedition: { id: 'playback-test', partyIds: [], levelUps: [] } },
      battle: {
        state,
        plan,
        forecast: preview(state, plan),
        speed: 2,
        history: [],
        playing: false,
      },
      runtime: {
        mode: 'battle',
        disposed: false,
        view: { snapFormationOnNextDraw() {}, playEvent: () => (kill ? 999999 : 640) },
      },
    };
    let recordedRounds = 0;
    const context = {
      session,
      selection: { clearSelection() {} },
      renderer: { render() {} },
      audio: { play() {}, combat() {} },
      generation: {
        recordRound() {
          recordedRounds++;
        },
        save() {},
      },
      planning: {
        recompute() {
          session.battle.forecast = preview(session.battle.state, session.battle.plan);
        },
      },
    };
    const from = waits.length;
    if (interrupt) {
      interruptOnWait = () => {
        session.runtime.token++;
        session.runtime.mode = 'inn';
        session.battle.playing = false;
      };
    }
    await createPlayback(context).commit();
    return { waits: waits.slice(from), session, recordedRounds };
  }
  try {
    const alive = await play(false);
    const killed = await play(true);
    assert.deepEqual(killed.waits, alive.waits);
    assert(alive.waits.every((duration) => duration === PLAYBACK_BEAT_MS / 2));
    assert.equal(alive.waits.length, 6);
    const interrupted = await play(false, true);
    assert.equal(interrupted.session.battle.playing, false);
    assert.equal(interrupted.recordedRounds, 0);
    assert.equal(interrupted.session.runtime.mode, 'inn');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('consecutive active actions within the same timeline slot split into sequential beats', () => {
  const events = [
    { at: 0, type: 'swap', actor: 'aegis' },
    { at: 0, type: 'entrySkill', actor: 'aegis' },
    { at: 1, type: 'engage', actor: 'lyra' },
    { at: 1, type: 'hero', actor: 'lyra' },
  ];
  const beats = playbackBeats({ slots: [null, null], events });
  assert.deepEqual(
    beats.map((beat) => ({ at: beat.at, types: beat.events.map((event) => event.type) })),
    [
      { at: 0, types: ['swap'] },
      { at: 0, types: ['entrySkill'] },
      { at: 1, types: ['engage'] },
      { at: 1, types: ['hero'] },
    ],
  );
});
