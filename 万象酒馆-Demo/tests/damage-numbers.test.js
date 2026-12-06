import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAMAGE_NUMBER_MERGE_WINDOW_MS,
  buildDamageNumberKeyframes,
  classifyDamageNumber,
  computeDamageFontSize,
  computeLaunchVelocity,
  createDamageNumberController,
} from '../src/damage-numbers.js';

function createStubElement(tag = 'div') {
  const styleProps = {};
  const animations = [];
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    hidden: false,
    dataset: {},
    children: [],
    isConnected: false,
    parentNode: null,
    animations,
    style: {
      setProperty(k, v) {
        styleProps[k] = v;
      },
      getPropertyValue(k) {
        return styleProps[k] || '';
      },
    },
    setAttribute() {},
    append(...nodes) {
      for (const node of nodes) {
        node.isConnected = true;
        node.parentNode = el;
        el.children.push(node);
      }
    },
    remove() {
      el.isConnected = false;
      if (el.parentNode) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
      }
    },
    animate(frames, opts) {
      let resolveFinished;
      const finished = new Promise((resolve) => {
        resolveFinished = resolve;
      });
      const entry = {
        frames,
        opts,
        cancelled: false,
        finished,
        cancel() {
          entry.cancelled = true;
          resolveFinished();
        },
        finish() {
          resolveFinished();
        },
      };
      animations.push(entry);
      return entry;
    },
  };
  return el;
}

test('computeDamageFontSize scales logarithmically and obeys caps', () => {
  const s1 = computeDamageFontSize(1);
  const s12 = computeDamageFontSize(12);
  const s340 = computeDamageFontSize(340);
  const s9999 = computeDamageFontSize(9999);
  const sHuge = computeDamageFontSize(9999999);

  assert(s1 < s12);
  assert(s12 < s340);
  assert(s340 < s9999);
  assert.equal(sHuge, 72);

  const crit9999 = computeDamageFontSize(9999, { crit: true });
  const critHuge = computeDamageFontSize(9999999, { crit: true });
  assert(crit9999 > s9999);
  assert.equal(critHuge, 86);

  const weak340 = computeDamageFontSize(340, { weakness: true });
  assert(weak340 > s340);
  assert(computeDamageFontSize(999999, { heal: true }) <= 54);
  assert(computeDamageFontSize(999999, { compact: true }) <= 28);
});

test('classifyDamageNumber distinguishes normal, elemental, crit, weakness, heal, and DoT semantics', () => {
  const normal = classifyDamageNumber({ value: -42 });
  assert.equal(normal.variant, 'normal');
  assert.equal(normal.bottomColor, '#ffd859');
  assert.equal(normal.badge, '');

  const fire = classifyDamageNumber({ value: -85, damageType: 'fire' });
  assert.equal(fire.variant, 'element-fire');
  assert.equal(fire.bottomColor, '#ff6f3c');

  const iceWeak = classifyDamageNumber({ value: -90, damageType: 'ice', weaknessHit: true });
  assert.equal(iceWeak.variant, 'element-ice');
  assert.equal(iceWeak.isWeakness, true);
  assert.equal(iceWeak.badge, '弱点!');

  const crit = classifyDamageNumber({ value: -160, brokenTarget: true });
  assert.equal(crit.variant, 'crit');
  assert.equal(crit.isCrit, true);
  assert.equal(crit.badge, '破防!');
  assert.equal(crit.bottomColor, '#ff3b30');

  const heal = classifyDamageNumber({ value: 55 });
  assert.equal(heal.variant, 'heal');
  assert.equal(heal.isHeal, true);
  assert.equal(heal.bottomColor, '#5ef082');

  const poison = classifyDamageNumber({ value: -12, eventType: 'poison' });
  assert.equal(poison.variant, 'poison');
});

test('buildDamageNumberKeyframes completes overshoot-rebound in 215ms with easing and white flash', () => {
  const frames = buildDamageNumberKeyframes({
    vx: 210,
    vy: -260,
    gravity: 760,
    durationMs: 1000,
    overshootScale: 1.88,
    tiltDeg: 10,
    heavy: true,
    reduced: false,
  });

  assert.equal(frames[0].scale, '0.12');
  assert.equal(frames[0].offset, 0);
  assert(frames[0].filter.includes('brightness(2.5)'));
  assert(frames[0].easing.includes('cubic-bezier'));
  assert.equal(frames[1].scale, '1.88');
  assert.equal(frames[1].offset, 0.055);
  assert.equal(frames[1].rotate, '10deg');
  assert.equal(frames[2].scale, '0.84');
  assert.equal(frames[2].offset, 0.105);
  assert.equal(frames[3].scale, '1.08');
  assert.equal(frames[3].offset, 0.165);
  assert.equal(frames[4].scale, '1');
  assert.equal(frames[4].offset, 0.215);
  assert.equal(frames[4].translate, '0px -5px');
  assert.equal(frames[frames.length - 1].offset, 1);
  assert.equal(frames[frames.length - 1].opacity, 0);
  assert.notEqual(frames[frames.length - 1].translate, '0px -5px');

  const reducedFrames = buildDamageNumberKeyframes({ reduced: true });
  assert.equal(reducedFrames.length, 4);
  assert.equal(reducedFrames[0].scale, undefined);
});

test('computeLaunchVelocity follows hit direction when source is given and spreads when omitted', () => {
  const directed = computeLaunchVelocity({
    source: { x: 100, y: 200 },
    target: { x: 400, y: 200 },
    spreadIndex: 0,
    random: () => 0.5,
  });
  assert(directed.vx > 0, 'expected rightward flight along hit direction');
  assert(directed.vy < 0, 'expected upward blend component');
  assert(directed.gravity > 0);

  const spreadLeft = computeLaunchVelocity({ spreadIndex: 1, random: () => 0.5 });
  const spreadRight = computeLaunchVelocity({ spreadIndex: 2, random: () => 0.5 });
  assert(spreadLeft.vx < 0 && spreadRight.vx > 0);
  assert(spreadLeft.vy < 0 && spreadLeft.gravity > 0);
});

test('createDamageNumberController merges rapid hits within 300ms and shows combo counter', () => {
  const prevDocument = globalThis.document;
  globalThis.document = {
    createElement: (tag) => createStubElement(tag),
  };
  try {
    let clock = 1000;
    const layer = createStubElement('div');
    layer.isConnected = true;
    const active = new Set();
    const controller = createDamageNumberController({
      layer,
      active,
      getSpeed: () => 1,
      reduced: false,
      now: () => clock,
      random: () => 0.5,
    });

    const numberEls = () =>
      layer.children.filter((child) => child.className.includes('floating-number'));
    const shardEls = () =>
      layer.children.filter((child) => child.className.includes('damage-hit-shard'));

    const el1 = controller.spawn({
      targetId: 'enemy-1',
      sourceId: 'hero-1',
      point: { x: 300, y: 220 },
      source: { x: 120, y: 240 },
      value: -23,
      damageType: 'sword',
      eventType: 'hero',
    });
    assert.equal(numberEls().length, 1);
    assert(shardEls().length >= 3);

    clock += DAMAGE_NUMBER_MERGE_WINDOW_MS - 50;
    const el2 = controller.spawn({
      targetId: 'enemy-1',
      sourceId: 'hero-1',
      point: { x: 300, y: 220 },
      source: { x: 120, y: 240 },
      value: -27,
      damageType: 'sword',
      eventType: 'hero',
    });
    assert.equal(el2, el1);
    assert.equal(numberEls().length, 1);

    const inner = el1.children[0];
    const burstEl = inner.children[0];
    const valueEl = inner.children[2];
    const comboEl = inner.children[3];
    assert.equal(burstEl.className, 'floating-number__burst');
    assert.equal(valueEl.textContent, '-50');
    assert.equal(valueEl.dataset.text, '-50');
    assert.equal(comboEl.textContent, '×2');
    assert.equal(comboEl.hidden, false);

    clock += DAMAGE_NUMBER_MERGE_WINDOW_MS + 50;
    const el3 = controller.spawn({
      targetId: 'enemy-1',
      sourceId: 'hero-1',
      point: { x: 300, y: 220 },
      source: { x: 120, y: 240 },
      value: -15,
      damageType: 'sword',
      eventType: 'hero',
    });
    assert.notEqual(el3, el1);
    assert.equal(numberEls().length, 2);
  } finally {
    globalThis.document = prevDocument;
  }
});
