export const DAMAGE_NUMBER_MERGE_WINDOW_MS = 300;

const ELEMENTAL_PALETTES = Object.freeze({
  fire: {
    topColor: '#fff6d6',
    bottomColor: '#ff6f3c',
    shadowColor: '#561607',
    glowColor: 'rgba(255, 111, 60, 0.65)',
  },
  ice: {
    topColor: '#ffffff',
    bottomColor: '#63dcff',
    shadowColor: '#0c2e54',
    glowColor: 'rgba(99, 220, 255, 0.65)',
  },
  wind: {
    topColor: '#f3fff8',
    bottomColor: '#5be09b',
    shadowColor: '#0c3b28',
    glowColor: 'rgba(91, 224, 155, 0.62)',
  },
  lightning: {
    topColor: '#ffffff',
    bottomColor: '#ffe44d',
    shadowColor: '#4c3405',
    glowColor: 'rgba(255, 228, 77, 0.68)',
  },
  light: {
    topColor: '#ffffff',
    bottomColor: '#ffe98f',
    shadowColor: '#4a3509',
    glowColor: 'rgba(255, 233, 143, 0.65)',
  },
  dark: {
    topColor: '#f7ebff',
    bottomColor: '#b67bff',
    shadowColor: '#2c114d',
    glowColor: 'rgba(182, 123, 255, 0.65)',
  },
  'special-magic': {
    topColor: '#f3f2ff',
    bottomColor: '#948cff',
    shadowColor: '#221c5c',
    glowColor: 'rgba(148, 140, 255, 0.65)',
  },
});

const CRIT_PALETTE = Object.freeze({
  topColor: '#fff8dc',
  bottomColor: '#ff3b30',
  shadowColor: '#5a090d',
  glowColor: 'rgba(255, 68, 48, 0.82)',
});

const HEAL_PALETTE = Object.freeze({
  topColor: '#ffffff',
  bottomColor: '#5ef082',
  shadowColor: '#0e3c1c',
  glowColor: 'rgba(94, 240, 130, 0.58)',
});

const NORMAL_PALETTE = Object.freeze({
  topColor: '#ffffff',
  bottomColor: '#ffd859',
  shadowColor: '#4a230a',
  glowColor: 'rgba(255, 212, 82, 0.62)',
});

const WEAKNESS_PALETTE = Object.freeze({
  topColor: '#fff9e0',
  bottomColor: '#ff9d2e',
  shadowColor: '#4e1f08',
  glowColor: 'rgba(255, 165, 52, 0.72)',
});

const PLAGUE_PALETTE = Object.freeze({
  topColor: '#ffe4e0',
  bottomColor: '#f05669',
  shadowColor: '#400c1b',
  glowColor: 'rgba(240, 86, 105, 0.62)',
});

const POISON_PALETTE = Object.freeze({
  topColor: '#f6e8ff',
  bottomColor: '#c882ff',
  shadowColor: '#2e1047',
  glowColor: 'rgba(200, 130, 255, 0.58)',
});

const SHIELD_PALETTE = Object.freeze({
  topColor: '#ffffff',
  bottomColor: '#ffe08a',
  shadowColor: '#3f2e08',
  glowColor: 'rgba(255, 224, 138, 0.52)',
});

const MANA_PALETTE = Object.freeze({
  topColor: '#ffffff',
  bottomColor: '#7ce2ff',
  shadowColor: '#0b3248',
  glowColor: 'rgba(124, 226, 255, 0.52)',
});

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Logarithmic font-size scaling with an upper cap so big hits pop without filling the screen. */
export function computeDamageFontSize(amount, options = {}) {
  const abs = Math.max(1, Math.abs(Number(amount) || 0));
  const log = Math.log10(abs);
  if (options.compact) {
    return Math.min(28, roundTo(18 + 5.5 * log, 1));
  }
  if (options.heal) {
    return Math.min(54, roundTo(24 + 10 * log, 1));
  }
  const baseSize = 28 + 13 * log;
  if (options.crit) {
    return Math.min(86, roundTo(baseSize * 1.24, 1));
  }
  if (options.weakness) {
    return Math.min(78, roundTo(baseSize * 1.12, 1));
  }
  return Math.min(72, roundTo(baseSize, 1));
}

/** Classify semantic color gradient, badge, and merge bucket from already-resolved event data. */
export function classifyDamageNumber(spec = {}) {
  const value = Number(spec.value) || 0;
  const kind = spec.kind || '';
  if (kind === 'shield-number') {
    return {
      variant: 'shield',
      badge: '',
      isCrit: false,
      isWeakness: false,
      isHeal: false,
      isCompact: true,
      isNumeric: true,
      mergeBucket: 'shield',
      ...SHIELD_PALETTE,
    };
  }
  if (kind === 'mana-number') {
    return {
      variant: 'mana',
      badge: '',
      isCrit: false,
      isWeakness: false,
      isHeal: false,
      isCompact: true,
      isNumeric: true,
      mergeBucket: 'mana',
      ...MANA_PALETTE,
    };
  }
  if (value > 0 && !kind.includes('damage')) {
    return {
      variant: 'heal',
      badge: '',
      isCrit: false,
      isWeakness: false,
      isHeal: true,
      isCompact: false,
      isNumeric: true,
      mergeBucket: 'heal',
      ...HEAL_PALETTE,
    };
  }
  if (spec.eventType === 'sinkingPlague' || kind === 'apep-plague-number') {
    return {
      variant: 'apep-plague',
      badge: '',
      isCrit: false,
      isWeakness: false,
      isHeal: false,
      isCompact: false,
      isNumeric: true,
      mergeBucket: 'sinkingPlague',
      ...PLAGUE_PALETTE,
    };
  }
  if (spec.eventType === 'poison' || kind === 'poison-number') {
    return {
      variant: 'poison',
      badge: '',
      isCrit: false,
      isWeakness: false,
      isHeal: false,
      isCompact: false,
      isNumeric: true,
      mergeBucket: 'poison',
      ...POISON_PALETTE,
    };
  }
  if ((spec.brokenTarget && value < 0) || kind === 'break-amp-number') {
    return {
      variant: 'crit',
      badge: '破防!',
      isCrit: true,
      isWeakness: false,
      isHeal: false,
      isCompact: false,
      isNumeric: true,
      mergeBucket: 'damage',
      ...CRIT_PALETTE,
    };
  }

  const elemental = spec.damageType ? ELEMENTAL_PALETTES[spec.damageType] : null;
  const isWeakness = Boolean(spec.weaknessHit);
  if (elemental) {
    return {
      variant: `element-${spec.damageType}`,
      badge: isWeakness ? '弱点!' : '',
      isCrit: false,
      isWeakness,
      isHeal: false,
      isCompact: false,
      isNumeric: true,
      mergeBucket: `damage:${spec.damageType}`,
      ...elemental,
    };
  }

  return {
    variant: isWeakness ? 'weakness' : 'normal',
    badge: isWeakness ? '弱点!' : '',
    isCrit: false,
    isWeakness,
    isHeal: false,
    isCompact: false,
    isNumeric: true,
    mergeBucket: 'damage',
    ...(isWeakness ? WEAKNESS_PALETTE : NORMAL_PALETTE),
  };
}

/** Compute launch velocity along hit direction (0.7 * hitDir + 0.3 * up) or spread parabola. */
export function computeLaunchVelocity({
  source = null,
  target = null,
  isHeal = false,
  isCompact = false,
  spreadIndex = 0,
  random = Math.random,
} = {}) {
  if (isHeal || isCompact) {
    const sign = spreadIndex % 2 === 0 ? 1 : -1;
    const vx = spreadIndex > 0 ? sign * (18 + spreadIndex * 9) : (random() - 0.5) * 24;
    return { vx: roundTo(vx, 1), vy: -96, gravity: 0, tiltDeg: 0 };
  }

  const dx = source && target ? target.x - source.x : 0;
  const dy = source && target ? target.y - source.y : 0;
  const dist = Math.hypot(dx, dy);
  if (source && target && dist > 8) {
    const hitX = dx / dist;
    const hitY = dy / dist;
    const blendX = hitX * 0.7;
    const blendY = hitY * 0.7 - 0.3;
    const blendLen = Math.hypot(blendX, blendY) || 1;
    const baseAngle = Math.atan2(blendY / blendLen, blendX / blendLen);
    const fanSign = spreadIndex === 0 ? (random() < 0.5 ? -1 : 1) : spreadIndex % 2 === 0 ? 1 : -1;
    const fanOffset = fanSign * (0.08 + Math.min(2, spreadIndex) * 0.11) + (random() - 0.5) * 0.18;
    const angle = baseAngle + fanOffset;
    const speed = 280 + random() * 80;
    const vx = Math.cos(angle) * speed;
    const vy = Math.min(-220, Math.sin(angle) * speed);
    const tiltSign = Math.abs(vx) > 20 ? (vx >= 0 ? 1 : -1) : fanSign;
    const tiltDeg = roundTo(tiltSign * (8 + Math.min(6, Math.abs(vx) / 48)), 1);
    return { vx: roundTo(vx, 1), vy: roundTo(vy, 1), gravity: 760, tiltDeg };
  }

  const sign = spreadIndex > 0 ? (spreadIndex % 2 === 0 ? 1 : -1) : random() < 0.5 ? -1 : 1;
  const vx = sign * (100 + random() * 85);
  const vy = -(280 + random() * 70);
  const tiltDeg = roundTo(sign * (6 + random() * 4), 1);
  return { vx: roundTo(vx, 1), vy: roundTo(vy, 1), gravity: 820, tiltDeg };
}

/** Build Web Animations keyframes: 0.215s punchy overshoot-brake-rebound, then parabolic arc. */
export function buildDamageNumberKeyframes({
  vx = 0,
  vy = -280,
  gravity = 820,
  durationMs = 980,
  overshootScale = 1.88,
  tiltDeg = 0,
  heavy = false,
  reduced = false,
} = {}) {
  if (reduced) {
    return [
      { opacity: 0 },
      { opacity: 0.95, offset: 0.16 },
      { opacity: 0.95, offset: 0.72 },
      { opacity: 0 },
    ];
  }

  const total = Math.max(460, durationMs);
  const popEndMs = Math.min(215, total * 0.42);
  const jitterX = heavy ? 4 : 2;
  const frames = [
    {
      opacity: 0,
      translate: '0px 8px',
      scale: '0.12',
      rotate: `${roundTo(tiltDeg * 1.4, 1)}deg`,
      filter: 'brightness(2.5) saturate(0.2)',
      easing: 'cubic-bezier(0.08, 1.35, 0.25, 1)',
      offset: 0,
    },
    {
      opacity: 1,
      translate: `${-jitterX}px -4px`,
      scale: String(roundTo(overshootScale, 2)),
      rotate: `${roundTo(tiltDeg, 1)}deg`,
      filter: 'brightness(2.1) saturate(0.35)',
      easing: 'cubic-bezier(0.25, 0.85, 0.4, 1)',
      offset: roundTo((popEndMs * (55 / 215)) / total, 4),
    },
    {
      opacity: 1,
      translate: `${jitterX}px -1px`,
      scale: '0.84',
      rotate: `${roundTo(-tiltDeg * 0.35, 1)}deg`,
      filter: 'brightness(1.12) saturate(1.1)',
      easing: 'cubic-bezier(0.2, 0.9, 0.35, 1)',
      offset: roundTo((popEndMs * (105 / 215)) / total, 4),
    },
    {
      opacity: 1,
      translate: '0px -4px',
      scale: '1.08',
      rotate: `${roundTo(tiltDeg * 0.2, 1)}deg`,
      filter: 'brightness(1)',
      easing: 'ease-out',
      offset: roundTo((popEndMs * (165 / 215)) / total, 4),
    },
    {
      opacity: 1,
      translate: '0px -5px',
      scale: '1',
      rotate: `${roundTo(tiltDeg * 0.15, 1)}deg`,
      filter: 'brightness(1)',
      easing: 'linear',
      offset: roundTo(popEndMs / total, 4),
    },
  ];

  const flightSec = Math.max(0.2, (total - popEndMs) / 1000);
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const frac = i / steps;
    const t = flightSec * frac;
    const x = roundTo(vx * t, 1);
    const y = roundTo(-5 + vy * t + 0.5 * gravity * t * t, 1);
    const opacity = frac <= 0.72 ? 1 : roundTo(Math.max(0, 1 - (frac - 0.72) / 0.28), 3);
    const scale =
      frac <= 0.72 ? '1' : String(roundTo(Math.max(0.86, 1 - 0.14 * ((frac - 0.72) / 0.28)), 3));
    const offset = i === steps ? 1 : roundTo((popEndMs + (total - popEndMs) * frac) / total, 4);
    frames.push({
      opacity,
      translate: `${x}px ${y}px`,
      scale,
      rotate: `${roundTo(tiltDeg * (0.15 - 0.15 * frac), 1)}deg`,
      filter: 'brightness(1)',
      offset,
    });
  }
  return frames;
}

function applyVisualVars(el, classified, fontSize) {
  el.style.setProperty('--dmg-size', `${fontSize}px`);
  el.style.setProperty('--dmg-top', classified.topColor);
  el.style.setProperty('--dmg-bot', classified.bottomColor);
  el.style.setProperty('--dmg-shadow', classified.shadowColor);
  el.style.setProperty('--dmg-glow', classified.glowColor);
  el.dataset.damageVariant = classified.variant;
}

function formatNumericText(total, spec) {
  if (spec.kind === 'shield-number') return `${total > 0 ? '+' : ''}${total} 盾`;
  if (spec.kind === 'mana-number') return `${total > 0 ? '+' : ''}${total} 蓝`;
  return `${total > 0 ? '+' : ''}${total}`;
}

function startAnimation(el, frames, duration, delay, speed, onDone) {
  if (typeof el.animate !== 'function') {
    onDone?.();
    return null;
  }
  const anim = el.animate(frames, {
    duration: duration / speed,
    delay: delay / speed,
    easing: 'linear',
    fill: 'backwards',
  });
  anim?.finished?.catch?.(() => {})?.finally?.(() => onDone?.());
  return anim;
}

/** Create per-stage combat damage number controller supporting pop-bounce, shards, and 0.3s merge. */
export function createDamageNumberController({
  layer,
  active,
  getSpeed,
  reduced = false,
  now = () => performance.now(),
  random = Math.random,
}) {
  const mergeBuckets = new Map();
  const recentSpawns = new Map();

  function nextSpreadIndex(targetId, timestamp, windowMs) {
    const prev = recentSpawns.get(targetId);
    if (!prev || timestamp - prev.at > windowMs) {
      recentSpawns.set(targetId, { count: 1, at: timestamp });
      return 0;
    }
    const index = prev.count;
    recentSpawns.set(targetId, { count: prev.count + 1, at: timestamp });
    return index;
  }

  function playBurst(burstEl, speed, delay = 0, scalePeak = 1.75) {
    if (!burstEl || reduced || typeof burstEl.animate !== 'function') return;
    burstEl.animate(
      [
        { opacity: 0, scale: '0.2', rotate: '-18deg' },
        { opacity: 0.95, scale: String(scalePeak), rotate: '8deg', offset: 0.32 },
        { opacity: 0, scale: String(roundTo(scalePeak * 1.28, 2)), rotate: '24deg' },
      ],
      {
        duration: 210 / speed,
        delay: delay / speed,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'backwards',
      },
    );
  }

  function spawnShards({ point, source, color, count = 4, delay = 0, speed = 1 }) {
    if (reduced || !layer || count <= 0) return;
    const dx = source ? point.x - source.x : 0;
    const dy = source ? point.y - source.y : 0;
    const dist = Math.hypot(dx, dy);
    const hasDir = Boolean(source && dist > 8);
    const baseAngle = hasDir ? Math.atan2(dy / dist, dx / dist) : -Math.PI / 2;

    for (let i = 0; i < count; i++) {
      const shard = document.createElement('i');
      shard.className = 'damage-hit-shard';
      shard.style.left = `${roundTo(point.x, 1)}px`;
      shard.style.top = `${roundTo(point.y - 24, 1)}px`;
      shard.style.setProperty('--fx', color);

      const spread = hasDir
        ? (random() - 0.5) * 1.45
        : (i / count) * Math.PI * 2 + (random() - 0.5) * 0.4;
      const angle = baseAngle + spread;
      const travel = 52 + random() * 64;
      const tx = roundTo(Math.cos(angle) * travel, 1);
      const ty = roundTo(Math.sin(angle) * travel - 12, 1);
      const rot = roundTo((angle * 180) / Math.PI + 90, 1);
      const shardDuration = 220 + Math.round(random() * 120);

      active?.add?.(shard);
      layer.append(shard);
      startAnimation(
        shard,
        [
          {
            opacity: 1,
            translate: '0px 0px',
            rotate: `${rot}deg`,
            scale: '1.25',
          },
          {
            opacity: 0.95,
            translate: `${roundTo(tx * 0.55, 1)}px ${roundTo(ty * 0.55, 1)}px`,
            rotate: `${roundTo(rot + 20, 1)}deg`,
            scale: '0.9',
            offset: 0.45,
          },
          {
            opacity: 0,
            translate: `${tx}px ${ty}px`,
            rotate: `${roundTo(rot + 45, 1)}deg`,
            scale: '0.15',
          },
        ],
        shardDuration,
        delay,
        speed,
        () => {
          active?.delete?.(shard);
          shard.remove?.();
        },
      );
    }
  }

  function buildMarkup(el, classified, text) {
    const inner = document.createElement('span');
    inner.className = 'floating-number__inner';
    const burstEl = document.createElement('span');
    burstEl.className = 'floating-number__burst';
    burstEl.setAttribute('aria-hidden', 'true');
    if (classified.isHeal || classified.isCompact) {
      burstEl.hidden = true;
    }
    const badgeEl = document.createElement('span');
    badgeEl.className = 'floating-number__badge';
    if (classified.badge) {
      badgeEl.textContent = classified.badge;
    } else {
      badgeEl.hidden = true;
    }
    const valueEl = document.createElement('span');
    valueEl.className = 'floating-number__value';
    valueEl.textContent = text;
    valueEl.dataset.text = text;
    const comboEl = document.createElement('span');
    comboEl.className = 'floating-number__combo';
    comboEl.hidden = true;
    inner.append(burstEl, badgeEl, valueEl, comboEl);
    el.append(inner);
    return { inner, burstEl, badgeEl, valueEl, comboEl };
  }

  function spawn(spec = {}) {
    if (!layer || !spec.point) return null;
    const speed = Math.max(0.25, Number(getSpeed?.()) || 1);
    const timestamp = now();
    const classified = classifyDamageNumber(spec);
    const targetKey = spec.targetId || `${Math.round(spec.point.x)}:${Math.round(spec.point.y)}`;
    const sourceKey = spec.sourceId || spec.eventType || 'action';
    const mergeKey = `${targetKey}|${sourceKey}|${classified.mergeBucket}`;
    const mergeWindow = DAMAGE_NUMBER_MERGE_WINDOW_MS / speed;

    const existing = !classified.isCompact ? mergeBuckets.get(mergeKey) : null;
    if (existing && timestamp - existing.lastAt <= mergeWindow && existing.el.isConnected) {
      existing.total += Number(spec.value) || 0;
      existing.hits += 1;
      existing.lastAt = timestamp;
      existing.brokenTarget = existing.brokenTarget || Boolean(spec.brokenTarget);
      existing.weaknessHit = existing.weaknessHit || Boolean(spec.weaknessHit);
      existing.heavy =
        existing.heavy ||
        Boolean(spec.heavy) ||
        existing.brokenTarget ||
        existing.weaknessHit ||
        Math.abs(existing.total) >= 12;

      const mergedClass = classifyDamageNumber({
        ...spec,
        value: existing.total,
        brokenTarget: existing.brokenTarget,
        weaknessHit: existing.weaknessHit,
      });
      const fontSize = computeDamageFontSize(existing.total, {
        crit: mergedClass.isCrit,
        weakness: mergedClass.isWeakness,
        heal: mergedClass.isHeal,
        compact: mergedClass.isCompact,
      });
      const formatted = formatNumericText(existing.total, spec);
      applyVisualVars(existing.el, mergedClass, fontSize);
      existing.el.className = `floating-number is-combat-number ${spec.kind || ''} ${
        mergedClass.isCrit ? 'is-crit' : ''
      } ${mergedClass.isWeakness ? 'is-weakness' : ''}`.trim();
      existing.valueEl.textContent = formatted;
      existing.valueEl.dataset.text = formatted;
      if (mergedClass.badge) {
        existing.badgeEl.textContent = mergedClass.badge;
        existing.badgeEl.hidden = false;
      }
      if (existing.hits >= 2) {
        existing.comboEl.textContent = `×${existing.hits}`;
        existing.comboEl.hidden = false;
      }

      if (!reduced && typeof existing.inner.animate === 'function') {
        existing.inner.animate(
          [
            { scale: '1', filter: 'brightness(1)' },
            {
              scale: mergedClass.isCrit ? '1.65' : '1.55',
              filter: 'brightness(1.9)',
              offset: 0.28,
            },
            { scale: '0.86', filter: 'brightness(1.1)', offset: 0.62 },
            { scale: '1.06', filter: 'brightness(1)', offset: 0.84 },
            { scale: '1', filter: 'brightness(1)' },
          ],
          { duration: 220 / speed, easing: 'ease-out' },
        );
      }
      if (!mergedClass.isHeal && !mergedClass.isCompact) {
        playBurst(existing.burstEl, speed, 0, mergedClass.isCrit ? 2.1 : 1.75);
        spawnShards({
          point: spec.point,
          source: spec.source || null,
          color: mergedClass.bottomColor,
          count: mergedClass.isCrit ? 4 : 3,
          delay: 0,
          speed,
        });
      }

      existing.animToken += 1;
      const token = existing.animToken;
      existing.outerAnim?.cancel?.();
      const durationMs = mergedClass.isCrit ? 1180 : mergedClass.isHeal ? 900 : 1020;
      const frames = buildDamageNumberKeyframes({
        vx: existing.vx,
        vy: existing.vy,
        gravity: existing.gravity,
        durationMs,
        overshootScale: 1,
        tiltDeg: existing.tiltDeg,
        heavy: existing.heavy,
        reduced,
      });
      existing.outerAnim = startAnimation(existing.el, frames, durationMs, 0, speed, () => {
        if (existing.animToken !== token) return;
        active?.delete?.(existing.el);
        if (mergeBuckets.get(mergeKey) === existing) mergeBuckets.delete(mergeKey);
        existing.el.remove?.();
      });
      return existing.el;
    }

    const spreadIndex = nextSpreadIndex(targetKey, timestamp, 220 / speed);
    const staggerX =
      spreadIndex === 0 ? 0 : (spreadIndex % 2 === 0 ? 1 : -1) * Math.min(26, spreadIndex * 10);
    const staggerY = classified.isCompact
      ? Math.min(18, spreadIndex * 6)
      : -Math.min(18, spreadIndex * 6);

    const el = document.createElement('div');
    el.className = `floating-number is-combat-number ${spec.kind || ''} ${
      classified.isCrit ? 'is-crit' : ''
    } ${classified.isWeakness ? 'is-weakness' : ''}`.trim();
    el.style.left = `${roundTo(spec.point.x + staggerX, 1)}px`;
    el.style.top = `${roundTo(spec.point.y - 38 + staggerY, 1)}px`;

    const fontSize = computeDamageFontSize(spec.value, {
      crit: classified.isCrit,
      weakness: classified.isWeakness,
      heal: classified.isHeal,
      compact: classified.isCompact,
    });
    applyVisualVars(el, classified, fontSize);

    const text = spec.text || formatNumericText(Number(spec.value) || 0, spec);
    const { inner, burstEl, badgeEl, valueEl, comboEl } = buildMarkup(el, classified, text);

    const { vx, vy, gravity, tiltDeg } = computeLaunchVelocity({
      source: spec.source || null,
      target: spec.point,
      isHeal: classified.isHeal,
      isCompact: classified.isCompact,
      spreadIndex,
      random,
    });
    const heavy =
      Boolean(spec.heavy) ||
      classified.isCrit ||
      classified.isWeakness ||
      Math.abs(Number(spec.value) || 0) >= 12;
    const overshootScale = classified.isCrit
      ? 2.24
      : classified.isWeakness
        ? 2.08
        : classified.isCompact
          ? 1.48
          : classified.isHeal
            ? 1.72
            : 1.88;
    const durationMs = classified.isCrit
      ? 1180
      : classified.isWeakness
        ? 1060
        : classified.isHeal || classified.isCompact
          ? 900
          : 980;
    const frames = buildDamageNumberKeyframes({
      vx,
      vy,
      gravity,
      durationMs,
      overshootScale,
      tiltDeg,
      heavy,
      reduced,
    });

    active?.add?.(el);
    layer.append(el);

    if (!classified.isHeal && !classified.isCompact) {
      playBurst(burstEl, speed, spec.delay || 0, classified.isCrit ? 2.2 : 1.75);
      spawnShards({
        point: spec.point,
        source: spec.source || null,
        color: classified.bottomColor,
        count: classified.isCrit ? 6 : classified.isWeakness ? 5 : heavy ? 4 : 3,
        delay: spec.delay || 0,
        speed,
      });
    }

    const record = {
      el,
      inner,
      burstEl,
      badgeEl,
      valueEl,
      comboEl,
      total: Number(spec.value) || 0,
      hits: 1,
      lastAt: timestamp,
      brokenTarget: Boolean(spec.brokenTarget),
      weaknessHit: Boolean(spec.weaknessHit),
      heavy,
      vx,
      vy,
      gravity,
      tiltDeg,
      animToken: 1,
      outerAnim: null,
    };
    if (!classified.isCompact) {
      mergeBuckets.set(mergeKey, record);
    }

    const token = record.animToken;
    record.outerAnim = startAnimation(el, frames, durationMs, spec.delay || 0, speed, () => {
      if (record.animToken !== token) return;
      active?.delete?.(el);
      if (mergeBuckets.get(mergeKey) === record) mergeBuckets.delete(mergeKey);
      el.remove?.();
    });
    return el;
  }

  function clear() {
    mergeBuckets.clear();
    recentSpawns.clear();
  }

  return { spawn, clear };
}
