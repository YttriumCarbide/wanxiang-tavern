import { BUFFS } from './data.js';
import { createStatusEffects, triggeredStatusVisuals } from './status-effects.js';
import { createCombatDetails } from './combat-details.js';
import { attackStyle, ATTACK_TIMING } from './combat-art.js';
import { abilityFor, definition } from './catalog.js';
import { emblemVisualFor } from './emblems.js';
import { createPixelFxStage } from './pixelfx-stage.js';
import {
  DIRECTIONAL_PIXELFX,
  inferDamageType,
  resolveBasicAttackType,
  resolveDamagePixelFx,
  skillDealsDamage,
} from './damage-types.js';
import { roundBanner } from './motion.js';
import { createApepEffects } from './apep-effects.js';
import { createOverlordEffects } from './overlord-effects.js';
import { APEP_ID, APEP_PALETTE, APEP_RELEASE, apepAttack } from './apep-presentation.js';
import { createDamageNumberController } from './damage-numbers.js';
import { reliclightClockRoman } from './battle-overlord-mechanics.js';

const CLOCK_ROMAN_NUMERALS = [
  'XII',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
];

function buildClockDialSvg(handValue = 0, mode = 'normal', phase = 1) {
  const clamped = Math.max(0, Math.min(12, Number(handValue) || 0));
  const minuteDeg = (clamped / 12) * 360;
  const hourDeg = ((clamped % 12) / 12) * 360;
  const numerals = CLOCK_ROMAN_NUMERALS.map((label, idx) => {
    const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
    const x = 50 + Math.cos(angleRad) * 36;
    const y = 50 + Math.sin(angleRad) * 36;
    const active = Math.round(clamped) % 12 === idx;
    return `<text x="${x.toFixed(1)}" y="${(y + 2.6).toFixed(1)}" class="clock-dial-numeral${active ? ' is-active' : ''}">${label}</text>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle class="clock-dial-ring-outer" cx="50" cy="50" r="46" />
    <circle class="clock-dial-ring-inner" cx="50" cy="50" r="29" />
    ${numerals}
    <g class="clock-dial-hour" style="transform: rotate(${hourDeg.toFixed(2)}deg); transform-origin: 50px 50px;">
      <line x1="50" y1="53" x2="50" y2="27" />
    </g>
    <g class="clock-dial-minute" style="transform: rotate(${minuteDeg.toFixed(2)}deg); transform-origin: 50px 50px;">
      <line x1="50" y1="55" x2="50" y2="15" />
    </g>
    <circle class="clock-dial-hub" cx="50" cy="50" r="4.2" data-mode="${mode}" data-phase="${phase}" />
  </svg>`;
}

function buildFullscreenClockSvg(handDeg = 0) {
  const ticks = Array.from({ length: 12 }, (_, idx) => {
    const deg = idx * 30;
    const label = CLOCK_ROMAN_NUMERALS[idx];
    return `<g transform="rotate(${deg} 150 150)">
      <line x1="150" y1="12" x2="150" y2="${idx % 3 === 0 ? 34 : 26}" class="clock-manifest-tick" />
      <text x="150" y="48" class="clock-manifest-roman">${label}</text>
    </g>`;
  }).join('');
  const gearTeeth = Array.from({ length: 24 }, (_, idx) => {
    const deg = idx * 15;
    return `<line x1="150" y1="92" x2="150" y2="100" transform="rotate(${deg} 150 150)" class="clock-manifest-gear-tooth" />`;
  }).join('');
  return `<svg viewBox="0 0 300 300" aria-hidden="true">
    <defs>
      <radialGradient id="clockManifestCoreGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92" />
        <stop offset="32%" stop-color="#ffe38a" stop-opacity="0.62" />
        <stop offset="68%" stop-color="#f2b841" stop-opacity="0.22" />
        <stop offset="100%" stop-color="#f2b841" stop-opacity="0" />
      </radialGradient>
    </defs>
    <circle cx="150" cy="150" r="112" fill="url(#clockManifestCoreGlow)" class="clock-manifest-core" />
    <g class="clock-manifest-ring-cw">
      <circle cx="150" cy="150" r="138" class="clock-manifest-orbit" />
      <circle cx="150" cy="150" r="122" class="clock-manifest-orbit clock-manifest-orbit--dashed" />
    </g>
    <g class="clock-manifest-ring-ccw">
      <circle cx="150" cy="150" r="104" class="clock-manifest-orbit clock-manifest-orbit--inner" />
      ${gearTeeth}
      ${ticks}
    </g>
    <g class="clock-manifest-fractures">
      <path d="M150 12L144 68L156 106L146 150L158 214L150 288" />
      <path d="M24 92L86 116L122 134" />
      <path d="M276 196L212 172L174 158" />
    </g>
    <g class="clock-manifest-hand" style="transform: rotate(${Number(handDeg) || 0}deg); transform-origin: 150px 150px;">
      <line x1="150" y1="166" x2="150" y2="44" />
      <polygon points="150,30 142,54 158,54" />
    </g>
    <circle cx="150" cy="150" r="9.5" class="clock-manifest-pivot" />
  </svg>`;
}

export function createEffects(layer, center, getSpeed, options = {}) {
  const active = new Set();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pixelFx = createPixelFxStage(layer, getSpeed);
  const damageNumbers = createDamageNumberController({ layer, active, getSpeed, reduced });
  let clockHudEl = null;

  function clearClockHud() {
    if (clockHudEl) {
      clockHudEl.remove();
      clockHudEl = null;
    }
  }

  function syncClockDial(state, playing = false) {
    const unit = state?.units?.reliclightClock;
    const isEnded = !state || ['victory', 'defeat'].includes(state.phase);
    if (!unit || isEnded) {
      clearClockHud();
      return;
    }
    const hand = Math.max(0, Math.min(12, Number(unit.clockHand) || 0));
    const mode = unit.clockMode || 'normal';
    const phase = unit.bossStage || (unit.enraged ? 2 : 1);
    const roman = reliclightClockRoman(hand);
    const dialTitle =
      mode === 'halted'
        ? `遗光十二刻星轨表盘 ${roman}/XII · 刻律停摆 · 破盾易伤`
        : phase >= 3
          ? `遗光十二刻星轨表盘 ${roman}/XII · 钟鸣双响 · 满 XII 必杀`
          : `遗光十二刻星轨表盘 ${roman}/XII · 满 XII 钟鸣`;
    if (!clockHudEl) {
      clockHudEl = document.createElement('aside');
      clockHudEl.className = 'clock-overlord-dial';
      clockHudEl.setAttribute('aria-label', '遗光十二刻星轨表盘');
      layer.appendChild(clockHudEl);
    }
    clockHudEl.setAttribute('title', dialTitle);
    clockHudEl.dataset.urgency = hand >= 10 && mode !== 'halted' ? 'high' : 'normal';
    clockHudEl.dataset.halted = mode === 'halted' ? 'true' : 'false';
    clockHudEl.dataset.phase = String(phase);
    clockHudEl.dataset.playing = playing ? 'true' : 'false';
    clockHudEl.innerHTML = `${buildClockDialSvg(hand, mode, phase)}<span class="clock-dial-readout">${roman} / XII</span>`;
  }

  function triggerClockManifest(kind, payload = {}) {
    if (!layer) return;
    const w = layer.clientWidth || 1280;
    const h = layer.clientHeight || 720;
    const origin = center('reliclightClock') || { x: w * 0.5, y: h * 0.36 };
    const manifest = document.createElement('div');
    manifest.className = 'clock-fullscreen-manifest';
    manifest.dataset.clockKind = kind;
    manifest.setAttribute('aria-hidden', 'true');
    const fromDeg = ((Number(payload.from) || 0) / 12) * 360;
    const toDeg =
      kind === 'twelve' || kind === 'sanctum'
        ? 360
        : (Number(payload.to ?? payload.from ?? 0) / 12) * 360;
    manifest.innerHTML = buildFullscreenClockSvg(toDeg);
    const handNode = manifest.querySelector('.clock-manifest-hand');
    if (kind === 'tick') {
      manifest.classList.add('is-tick');
      animate(
        manifest,
        [
          { opacity: 0, transform: 'scale(0.92)' },
          { opacity: 0.9, transform: 'scale(1)', offset: 0.24 },
          { opacity: 0.55, transform: 'scale(1.02)', offset: 0.65 },
          { opacity: 0, transform: 'scale(1.05)' },
        ],
        680,
        0,
      );
      if (handNode && !reduced) {
        handNode.animate(
          [{ transform: `rotate(${fromDeg}deg)` }, { transform: `rotate(${toDeg}deg)` }],
          {
            duration: 420 / Math.max(0.25, getSpeed()),
            easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
            fill: 'forwards',
          },
        );
      }
    } else if (kind === 'six' || kind === 'twelve' || kind === 'sanctum') {
      const isMinorBell = kind === 'six';
      const peakOpacity = isMinorBell ? 0.96 : 1.0;
      const totalMs = isMinorBell ? 1200 : 1750;
      manifest.classList.add('is-bell', `is-bell-${kind}`, kind);
      const ripple = document.createElement('div');
      ripple.className = 'clock-manifest-ripple';
      ripple.style.left = `${origin.x}px`;
      ripple.style.top = `${origin.y}px`;
      animate(
        ripple,
        [
          { opacity: 1, transform: 'translate(-50%, -50%) scale(0.15)' },
          { opacity: 0.72, transform: 'translate(-50%, -50%) scale(0.95)', offset: 0.45 },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(1.65)' },
        ],
        isMinorBell ? 1050 : 1550,
        0,
      );
      const outerRipple = document.createElement('div');
      outerRipple.className = 'clock-manifest-ripple clock-manifest-ripple--outer';
      outerRipple.style.left = `${origin.x}px`;
      outerRipple.style.top = `${origin.y}px`;
      animate(
        outerRipple,
        [
          { opacity: 0.92, transform: 'translate(-50%, -50%) scale(0.2)' },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(1.85)' },
        ],
        isMinorBell ? 1150 : 1700,
        120,
      );
      animate(
        manifest,
        [
          { opacity: 0, transform: 'scale(0.82)' },
          { opacity: peakOpacity, transform: 'scale(1.02)', offset: 0.2 },
          {
            opacity: isMinorBell ? 0.68 : 0.88,
            transform: 'scale(1.05)',
            offset: 0.68,
          },
          { opacity: 0, transform: 'scale(1.12)' },
        ],
        totalMs,
        0,
      );
      if (handNode && !reduced) {
        handNode.animate(
          [{ transform: `rotate(${fromDeg}deg)` }, { transform: `rotate(${toDeg + 360}deg)` }],
          {
            duration: (isMinorBell ? 780 : 1180) / Math.max(0.25, getSpeed()),
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          },
        );
      }
      if (kind === 'twelve' || kind === 'sanctum') {
        options.onImpact?.({ heavy: true, delay: 40, hitStopMs: 120 });
      }
    } else if (kind === 'rewind') {
      manifest.classList.add('is-rewind');
      const rewindRipple = document.createElement('div');
      rewindRipple.className = 'clock-manifest-ripple clock-manifest-ripple--rewind';
      rewindRipple.style.left = `${origin.x}px`;
      rewindRipple.style.top = `${origin.y}px`;
      animate(
        rewindRipple,
        [
          { opacity: 0.95, transform: 'translate(-50%, -50%) scale(1.25)' },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(0.2)' },
        ],
        1150,
        0,
      );
      animate(
        manifest,
        [
          { opacity: 0, transform: 'scale(1.08)' },
          { opacity: 1.0, transform: 'scale(1.01)', offset: 0.22 },
          { opacity: 0.82, transform: 'scale(0.98)', offset: 0.72 },
          { opacity: 0, transform: 'scale(0.94)' },
        ],
        1450,
        0,
      );
      if (handNode && !reduced) {
        handNode.animate(
          [
            { transform: `rotate(${fromDeg}deg)` },
            { transform: `rotate(${fromDeg - 420}deg)`, offset: 0.68 },
            { transform: `rotate(${toDeg}deg)` },
          ],
          {
            duration: 1050 / Math.max(0.25, getSpeed()),
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          },
        );
      }
      options.onImpact?.({ heavy: true, delay: 30, hitStopMs: 95 });
    }
    options.onSpawn?.();
  }
  function animate(el, frames, duration = 650, delay = 0) {
    active.add(el);
    layer.append(el);
    const patrollerCue =
      el.classList.contains('patroller-sightline') ||
      el.classList.contains('patroller-laser') ||
      el.classList.contains('patroller-muzzle-halo');
    el.animate(
      reduced && !el.classList.contains('overlord-mechanic-fx')
        ? patrollerCue
          ? [
              { opacity: 0 },
              { opacity: 0.92, offset: 0.16 },
              { opacity: 0.92, offset: 0.72 },
              { opacity: 0 },
            ]
          : [{ opacity: 0 }, { opacity: 0.65, offset: 0.2 }, { opacity: 0 }]
        : frames,
      {
        duration: duration / getSpeed(),
        delay: delay / getSpeed(),
        easing: 'ease-out',
        fill: 'backwards',
      },
    )
      .finished.catch(() => {})
      .finally(() => {
        active.delete(el);
        el.remove();
      });
  }
  function ring(point, color, type = 'impact-ring', delay = 0) {
    const el = document.createElement('div');
    el.className = type;
    el.style.cssText = `left:${point.x}px;top:${point.y}px;--fx:${color}`;
    animate(
      el,
      [
        { opacity: 0, scale: '.25' },
        { opacity: 1, scale: '.9', offset: 0.2 },
        { opacity: 0, scale: '1.65' },
      ],
      480,
      delay,
    );
  }
  function patrollerMuzzleHalo(origin, duration, delay) {
    const halo = document.createElement('div');
    halo.className = 'patroller-muzzle-halo';
    halo.style.left = `${origin.x}px`;
    halo.style.top = `${origin.y}px`;
    animate(
      halo,
      [
        { opacity: 0, scale: '.28' },
        { opacity: 1, scale: '1.08', offset: 0.16 },
        { opacity: 0.92, scale: '.94', offset: 0.58 },
        { opacity: 0, scale: '1.48' },
      ],
      duration,
      delay,
    );
  }
  function patrollerBeam(origin, target, duration, delay, aiming = false) {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const el = document.createElement('div');
    el.className = aiming ? 'patroller-sightline' : 'patroller-laser';
    el.style.left = `${origin.x}px`;
    el.style.top = `${origin.y}px`;
    el.style.width = `${Math.hypot(dx, dy)}px`;
    el.style.rotate = `${Math.atan2(dy, dx)}rad`;
    animate(
      el,
      aiming
        ? [
            { opacity: 0 },
            { opacity: 0.65, offset: 0.16 },
            { opacity: 1, offset: 0.92 },
            { opacity: 0 },
          ]
        : [
            { opacity: 0, scale: '1 .34' },
            { opacity: 1, scale: '1 1.48', offset: 0.09 },
            { opacity: 1, scale: '1 1.06', offset: 0.76 },
            { opacity: 0, scale: '1 .18' },
          ],
      duration,
      delay,
    );
  }
  function sparks(point, color, count = 7, delay = 0) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2,
        el = document.createElement('i');
      el.className = 'effect-spark';
      el.style.cssText = `left:${point.x}px;top:${point.y}px;--fx:${color}`;
      animate(
        el,
        [
          { opacity: 1, translate: '0 0', scale: '1.2' },
          {
            opacity: 0,
            translate: `${Math.cos(angle) * 48}px ${Math.sin(angle) * 48 - 18}px`,
            scale: '.3',
          },
        ],
        400,
        delay,
      );
    }
  }
  function floating(p, text, kind, delay = 0) {
    const el = document.createElement('div');
    el.className = `floating-number ${kind || ''}`;
    el.textContent = text;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y - 38}px`;
    const equipment = kind === 'equipment-proc-number';
    animate(
      el,
      [
        { opacity: 0, translate: '0 5px' },
        { opacity: 1, translate: '0 -12px', offset: 0.2 },
        ...(equipment
          ? [
              { opacity: 1, translate: '0 -18px', offset: 0.75 },
              { opacity: 0, translate: '0 -36px' },
            ]
          : [{ opacity: 0, translate: '0 -75px' }]),
      ],
      equipment ? 2800 * getSpeed() : 850,
      delay,
    );
  }
  const statuses = createStatusEffects({ animate, ring, sparks });
  const details = createCombatDetails({ animate });
  const apep = createApepEffects({ pixelFx, animate, ring, sparks, reduced });
  const overlord = createOverlordEffects({ center, animate, pixelFx, reduced });
  const COMBINE_SKILLS = new Set([
    'emblem-balance',
    'emblem-overload',
    'emblem-dragon-vein',
    'emblem-deceit-sacrifice',
    'emblem-moon-eye',
  ]);

  function emblemCombineCutIn(visual) {
    const cutIn = document.createElement('div');
    cutIn.className = 'emblem-combine-cutin';
    cutIn.dataset.emblem = visual.id;
    cutIn.setAttribute('aria-hidden', 'true');
    cutIn.style.setProperty('--emblem-primary', visual.primary);
    cutIn.style.setProperty('--emblem-secondary', visual.secondary);
    cutIn.style.setProperty('--emblem-glow', visual.glow);
    cutIn.style.setProperty('--emblem-accent', visual.accent);
    cutIn.style.setProperty('--emblem-core', visual.core);
    cutIn.style.setProperty('--emblem-deep', visual.deep);
    cutIn.innerHTML =
      '<span class="emblem-combine-cutin__beam"></span>' +
      '<span class="emblem-combine-cutin__runes"></span>' +
      '<span class="emblem-combine-cutin__seal"></span>' +
      '<span class="emblem-combine-cutin__mark">✧</span>' +
      '<span class="emblem-combine-cutin__band"></span>';
    const frames = reduced
      ? [
          { opacity: 0 },
          { opacity: 0.9, offset: 0.15 },
          { opacity: 0.9, offset: 0.75 },
          { opacity: 0 },
        ]
      : [
          { opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { opacity: 1, offset: 0.76 },
          { opacity: 0 },
        ];
    animate(cutIn, frames, 920, 60);
    return 980;
  }
  const DRAGON_PALETTE = ['#0a3d33', '#1c806a', '#38e89e', '#9dffda', '#ffffff'];
  const ALCHEMICAL_PALETTE = [
    '#12081f',
    '#2d1846',
    '#6b3fa0',
    '#9f6ef5',
    '#58e6a9',
    '#f2cf78',
    '#fff3c4',
    '#ffffff',
  ];
  const BRASS_SHARD_PALETTE = ['#2b1e10', '#634822', '#9e7634', '#d8b058', '#fff2b0', '#ffffff'];
  const SANCTUM_GOLD_PALETTE = ['#3a2408', '#8d5d14', '#d8a33a', '#f7d978', '#fff6d6', '#ffffff'];

  function skillPixelFxConfig(e, d, skillDef, targetCount) {
    if (skillDef?.vfx && skillDef.vfx !== 'divine-shield') {
      return {
        id: skillDef.vfx,
        palette: skillDef.vfxPalette || null,
        directional: DIRECTIONAL_PIXELFX.has(skillDef.vfx),
      };
    }
    const targetKind = skillDef?.target || '';
    if (
      !e.damageType &&
      skillDef &&
      (targetKind === 'self' ||
        targetKind.includes('Ally') ||
        targetKind === 'allAllies' ||
        !skillDealsDamage(skillDef))
    ) {
      if (skillDef.effects?.some((ef) => ef.type === 'heal' || ef.type === 'selfHeal')) {
        return {
          id: targetCount > 1 || targetKind === 'allAllies' ? 'heal-aoe' : 'heal',
          palette: null,
          directional: false,
        };
      }
      if (skillDef.effects?.some((ef) => ef.type === 'shield' || ef.type === 'selfShield'))
        return null;
      return { id: 'blessing', palette: null, directional: false };
    }
    const isBasic = e.skill === 'attack' || !skillDef;
    const damageType =
      e.damageType ||
      (isBasic
        ? resolveBasicAttackType(d)
        : inferDamageType(skillDef, d) || resolveBasicAttackType(d));
    const aoe = targetCount > 1 || targetKind === 'allEnemies';
    return resolveDamagePixelFx(damageType, { aoe, basic: isBasic });
  }

  function spawnPixelFx(e, before, d, source, impactDelay, totalDuration = 0) {
    const state = e.after || before;
    const targetPoints = (e.targets || [])
      .map((id) => ({ id, p: center(id) }))
      .filter((item) => item.p);
    let spawned = false;

    const lambAttack = apepAttack(e);
    if (lambAttack) {
      apep.attack(
        lambAttack,
        source,
        targetPoints.map(({ p }) => p),
        options.plagueFloorPoints?.() || [],
        impactDelay,
      );
      spawned = true;
    } else if (e.actor === APEP_ID && e.type === 'sinkingPlague') {
      apep.tick(
        options.plagueFloorPoints?.() || [],
        targetPoints.map(({ p }) => p),
      );
      spawned = true;
    } else if (e.actor === APEP_ID && e.type === 'bossPhase') {
      apep.phase(source);
      spawned = true;
    } else if (e.type === 'bossPhase' && source) {
      if (e.overlord) {
        pixelFx.spawn('mana-burst', {
          x: source.x,
          y: source.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.85,
        });
        pixelFx.spawn('heavy-landing', {
          x: source.x,
          y: source.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.9,
          delay: 70,
        });
        pixelFx.spawn('crit-hit', {
          x: source.x,
          y: source.y,
          palette: BRASS_SHARD_PALETTE,
          scale: 1.65,
          delay: 130,
        });
        options.onImpact?.({ heavy: true, delay: 90, hitStopMs: 105 });
      } else {
        pixelFx.spawn('dark-explosion', {
          x: source.x,
          y: source.y,
          scale: 1.9,
        });
        options.onImpact?.({ heavy: true, delay: 80 });
      }
      spawned = true;
    } else if (e.type === 'bombDetonate') {
      const point = targetPoints[0]?.p || null;
      if (point) {
        pixelFx.spawn('crit-hit', {
          x: point.x,
          y: point.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.65,
        });
        pixelFx.spawn('dark-explosion', {
          x: point.x,
          y: point.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.85,
          delay: 30,
        });
        pixelFx.spawn('mana-burst', {
          x: point.x,
          y: point.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.6,
          delay: 70,
        });
        pixelFx.spawn('acid-splash', {
          x: point.x,
          y: point.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.7,
          delay: 120,
        });
        options.onImpact?.({ heavy: true, delay: 40, hitStopMs: 110 });
        spawned = true;
      }
    } else if (e.type === 'bombDefuse') {
      const point = targetPoints[0]?.p || source;
      if (point) {
        pixelFx.spawn('halo', { x: point.x, y: point.y, scale: 1.55 });
        pixelFx.spawn('parry', { x: point.x, y: point.y, scale: 1.45, delay: 70 });
        spawned = true;
      }
    } else if (e.patrollerLegBreak) {
      const targetPt = center('reliclightPatroller') || source;
      if (targetPt) {
        const sparkCount = reduced ? 6 : 18;
        ring(targetPt, '#ffe484', 'impact-ring', impactDelay);
        sparks(targetPt, '#fff6c7', sparkCount, impactDelay);
        sparks(targetPt, '#ffd15c', Math.max(4, Math.floor(sparkCount * 0.65)), impactDelay + 45);
        pixelFx.spawn('spark-arc', {
          x: targetPt.x,
          y: targetPt.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 1.65,
          delay: impactDelay,
        });
        pixelFx.spawn('crit-hit', {
          x: targetPt.x,
          y: targetPt.y,
          palette: BRASS_SHARD_PALETTE,
          scale: 1.45,
          delay: impactDelay + 50,
        });
        spawned = true;
      }
    } else if (e.sharkStanceChange) {
      const targetPt = center('firmamentSkyShark') || source;
      if (targetPt) {
        const isBreached = e.sharkStanceChange === 'breached';
        const sparkColor = isBreached ? '#a8f2ff' : '#4ec3e8';
        ring(targetPt, isBreached ? '#aef0ff' : '#35a7d6', 'impact-ring', impactDelay);
        sparks(targetPt, sparkColor, reduced ? 5 : 14, impactDelay);
        pixelFx.spawn(isBreached ? 'geyser' : 'ripples', {
          x: targetPt.x,
          y: targetPt.y,
          palette: [
            '#0c2b42',
            '#144b72',
            '#1e77a8',
            '#35a7d6',
            '#69d6f4',
            '#aef0ff',
            '#e3fbff',
            '#ffffff',
          ],
          scale: isBreached ? 1.85 : 1.5,
          delay: impactDelay,
        });
        spawned = true;
      }
    } else if (e.bombArmed) {
      if (targetPoints[0]?.p) {
        const tp = targetPoints[0].p;
        pixelFx.spawn('magic-circle-cast', {
          x: tp.x,
          y: tp.y,
          anchorToOrigin: true,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.45,
          delay: Math.max(320, impactDelay * 0.65),
        });
        pixelFx.spawn('time-stop', {
          x: tp.x,
          y: tp.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.45,
          delay: Math.max(420, impactDelay * 0.78),
        });
        pixelFx.spawn('crit-hit', {
          x: tp.x,
          y: tp.y,
          palette: BRASS_SHARD_PALETTE,
          scale: 1.25,
          delay: Math.max(460, impactDelay * 0.85),
        });
        pixelFx.spawn('acid-splash', {
          x: tp.x,
          y: tp.y,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.25,
          delay: Math.max(480, impactDelay * 0.88),
        });
      }
      spawned = true;
    } else if (e.type === 'engage') {
      const visual = emblemVisualFor(d?.emblemId);
      let cutInMs = 0;
      if (visual.id && d?.emblemId) cutInMs = emblemCombineCutIn(visual);
      const point = source || targetPoints[0]?.p;
      if (point) {
        ring(point, visual.primary, 'impact-ring', cutInMs * 0.32);
        sparks(point, visual.glow, reduced ? 4 : 12, cutInMs * 0.38);
        pixelFx.spawn(visual.engageFx, {
          x: point.x,
          y: point.y,
          palette: visual.pixelfxPalette,
          scale: 1.9,
          delay: cutInMs * 0.42,
          maxDuration: 1200,
        });
        options.onImpact?.({ heavy: true, delay: cutInMs + 90 });
        spawned = true;
      }
    } else if (e.skill && COMBINE_SKILLS.has(e.skill)) {
      const visual = emblemVisualFor(d?.emblemId);
      const usesSource = ['emblem-overload', 'emblem-dragon-vein'].includes(e.skill);
      const pts = targetPoints.length
        ? targetPoints.slice(0, 3)
        : usesSource && source
          ? [{ p: source }]
          : [];
      for (const item of pts) {
        pixelFx.spawn(visual.skillFx, {
          x: item.p.x,
          y: item.p.y,
          palette: visual.pixelfxPalette,
          delay: impactDelay * 0.55,
          scale: 1.85,
        });
      }
      if (source && e.skill === 'emblem-overload') {
        pixelFx.spawn('spark-arc', {
          x: source.x,
          y: source.y,
          palette: visual.pixelfxPalette,
          scale: 1.5,
        });
      } else if (source && e.skill === 'emblem-balance') {
        pixelFx.spawn('halo', {
          x: source.x,
          y: source.y,
          palette: visual.pixelfxPalette,
          scale: 1.55,
        });
      } else if (e.skill === 'emblem-dragon-vein') {
        const frontSlots = (state?.formation || []).slice(0, 3).filter(Boolean);
        for (const fid of frontSlots) {
          const fp = center(fid);
          if (fp) {
            pixelFx.spawn('ripples', {
              x: fp.x,
              y: fp.y,
              palette: DRAGON_PALETTE,
              delay: impactDelay * 0.65,
              scale: 1.5,
            });
          }
        }
      }
      options.onImpact?.({ heavy: true, delay: impactDelay });
      spawned = true;
    } else if (e.type === 'counter' || e.type === 'emblem') {
      const visual = emblemVisualFor(d?.emblemId);
      const point = targetPoints[0]?.p || (e.type === 'emblem' ? source : null);
      if (point) {
        const directional = DIRECTIONAL_PIXELFX.has(visual.passiveFx);
        const side = before?.units?.[e.actor]?.side || 'hero';
        pixelFx.spawn(visual.passiveFx, {
          x: point.x,
          y: point.y,
          palette: visual.pixelfxPalette,
          delay: impactDelay * 0.6,
          scale: directional ? 1.44 : 1.5,
          ...(directional ? { rotateDeg: side === 'enemy' ? 90 : -90 } : {}),
        });
        spawned = true;
      }
    } else if (e.type === 'enemy' && e.actor === 'reliclightPatroller') {
      const isLaser = e.clip === 'Special_Attack' || e.clip === 'Special_Action';
      const totalMs = totalDuration || 2150;
      const PATROLLER_LASER_PALETTE = [
        '#2a1d0c',
        '#6d4b18',
        '#b8842c',
        '#e6b64c',
        '#ffd978',
        '#ffefb0',
        '#dffaff',
        '#ffffff',
      ];
      if (isLaser) {
        const sweep = e.clip === 'Special_Action';
        const windup = totalMs * 0.02;
        if (source) {
          patrollerMuzzleHalo(source, totalMs * (sweep ? 0.44 : 0.4), totalMs * 0.48);
          pixelFx.spawn('sunburst', {
            x: source.x,
            y: source.y,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.55,
            speedRate: 2.0,
            delay: totalMs * 0.52,
          });
        }
        const orderedTargets = [...targetPoints].sort((a, b) => a.p.x - b.p.x);
        const span = Math.max(1, orderedTargets.length - 1);
        for (let idx = 0; idx < orderedTargets.length; idx++) {
          const { p } = orderedTargets[idx];
          const fire = totalMs * (sweep ? 0.5 + (idx / span) * 0.2 : 0.54);
          if (source) {
            patrollerBeam(source, p, fire - windup, windup, true);
            patrollerBeam(source, p, totalMs * (sweep ? 0.26 : 0.38), fire);
          }
          ring(p, '#ffe699', 'impact-ring', fire);
          sparks(p, '#fff8d6', reduced ? 5 : 12, fire);
          pixelFx.spawn('dark-explosion', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.65,
            speedRate: 2.1,
            delay: fire,
          });
          pixelFx.spawn('mana-burst', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.25,
            speedRate: 2.2,
            delay: fire + 25,
          });
        }
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.54), hitStopMs: 95 });
      } else if (e.clip === 'Patroller_Stampede') {
        const homePoint = e.actor ? center(e.actor, { settled: true }) || source : source;
        const h = layer.clientHeight || 720;
        const avgTarget = targetPoints.length
          ? {
              x: targetPoints.reduce((acc, item) => acc + item.p.x, 0) / targetPoints.length,
              y: targetPoints.reduce((acc, item) => acc + item.p.y, 0) / targetPoints.length,
            }
          : null;
        if (homePoint && avgTarget) {
          for (let step = 1; step <= 4; step++) {
            const f = step * 0.38;
            pixelFx.spawn('quake', {
              x: homePoint.x + (avgTarget.x - homePoint.x) * Math.min(1.25, f),
              y: homePoint.y + (avgTarget.y - homePoint.y) * f,
              anchorToOrigin: true,
              palette: PATROLLER_LASER_PALETTE,
              scale: 1.45 + step * 0.16,
              speedRate: 2.3,
              delay: Math.round(totalMs * (0.14 + step * 0.085)),
            });
          }
          pixelFx.spawn('heavy-landing', {
            x: avgTarget.x,
            y: Math.min(h - 14, avgTarget.y + h * 0.2),
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.1,
            speedRate: 2.2,
            delay: Math.round(totalMs * 0.52),
          });
        }
        for (const { p } of targetPoints) {
          ring(p, '#ffe394', 'shockwave', Math.round(totalMs * 0.38));
          sparks(p, '#fff3c4', reduced ? 5 : 14, Math.round(totalMs * 0.38));
          pixelFx.spawn('ground-slam', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.35,
            speedRate: 2.0,
            delay: Math.round(totalMs * 0.36),
          });
          pixelFx.spawn('heavy-landing', {
            x: p.x,
            y: p.y + 10,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.05,
            speedRate: 2.0,
            delay: Math.round(totalMs * 0.4),
          });
        }
        if (homePoint) {
          ring(homePoint, '#ffe699', 'shockwave', Math.round(totalMs * 0.89));
          pixelFx.spawn('heavy-landing', {
            x: homePoint.x,
            y: homePoint.y + 12,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 2.25,
            speedRate: 2.0,
            delay: Math.round(totalMs * 0.88),
          });
        }
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.38), hitStopMs: 95 });
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.89), hitStopMs: 65 });
      } else {
        // Mechanical leg heavy slam / wide sweep shockwaves
        const isSweep = e.clip === 'Talon_Rend';
        for (const { p } of targetPoints) {
          pixelFx.spawn(isSweep ? 'heavy-cleave' : 'ground-slam', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: isSweep ? 2.05 : 2.2,
            speedRate: 1.9,
            delay: Math.round(totalMs * 0.44),
          });
          pixelFx.spawn('heavy-landing', {
            x: p.x,
            y: p.y + 8,
            anchorToOrigin: true,
            palette: PATROLLER_LASER_PALETTE,
            scale: 1.85,
            speedRate: 2.0,
            delay: Math.round(totalMs * 0.48),
          });
        }
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.46), hitStopMs: 75 });
      }
      spawned = true;
    } else if (e.type === 'enemy' && e.actor === 'firmamentSkyShark') {
      const isSpit = e.clip === 'Special_Action';
      const totalMs = Math.max(900, totalDuration || 2250);
      const SHARK_WATER_PALETTE = [
        '#0c2b42',
        '#144b72',
        '#1e77a8',
        '#35a7d6',
        '#69d6f4',
        '#aef0ff',
        '#e3fbff',
        '#ffffff',
      ];
      if (isSpit) {
        if (source) {
          pixelFx.spawn('arcane-orb', {
            x: source.x,
            y: source.y,
            palette: SHARK_WATER_PALETTE,
            scale: 1.45,
            delay: Math.round(totalMs * 0.18),
          });
        }
        const orderedTargets = [...targetPoints].sort((a, b) => a.p.x - b.p.x);
        const spanCount = Math.max(1, orderedTargets.length - 1);
        for (let idx = 0; idx < orderedTargets.length; idx++) {
          const { p } = orderedTargets[idx];
          const sweepFrac = orderedTargets.length > 1 ? idx / spanCount : 0.5;
          const hitFrac = 0.38 + sweepFrac * 0.32;
          if (source) {
            const dx = p.x - source.x;
            const dy = p.y - source.y;
            for (let step = 1; step <= 3; step++) {
              const f = step / 4;
              pixelFx.spawn('acid-splash', {
                x: source.x + dx * f,
                y: source.y + dy * f,
                anchorToOrigin: true,
                palette: SHARK_WATER_PALETTE,
                scale: 1.05 + f * 0.35,
                speedRate: 2.3,
                delay: Math.round(totalMs * (hitFrac - 0.04 + f * 0.05)),
              });
            }
          }
          pixelFx.spawn('geyser', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.0,
            speedRate: 2.8,
            delay: Math.round(totalMs * Math.max(0.22, hitFrac - 0.14)),
          });
          pixelFx.spawn('ripples', {
            x: p.x,
            y: p.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.05,
            speedRate: 1.8,
            delay: Math.round(totalMs * hitFrac),
          });
        }
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.45), hitStopMs: 70 });
      } else {
        // Breach-plunge sequence:
        // 1) Plunge-into-water splash AT PLAYER TARGETS right when shark dives nose-first into our side
        const plungePoint = targetPoints.length
          ? {
              x: targetPoints.reduce((acc, item) => acc + item.p.x, 0) / targetPoints.length,
              y: targetPoints.reduce((acc, item) => acc + item.p.y, 0) / targetPoints.length,
            }
          : null;
        if (plungePoint) {
          pixelFx.spawn('geyser', {
            x: plungePoint.x,
            y: plungePoint.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.6,
            speedRate: 2.8,
            delay: Math.round(totalMs * 0.28),
          });
          pixelFx.spawn('wave-crash', {
            x: plungePoint.x,
            y: plungePoint.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.35,
            speedRate: 2.6,
            delay: Math.round(totalMs * 0.3),
          });
          pixelFx.spawn('ripples', {
            x: plungePoint.x,
            y: plungePoint.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.45,
            speedRate: 1.8,
            delay: Math.round(totalMs * 0.45),
          });
        }
        for (const { p } of targetPoints) {
          if (targetPoints.length > 1) {
            pixelFx.spawn('wave-crash', {
              x: p.x,
              y: p.y,
              anchorToOrigin: true,
              palette: SHARK_WATER_PALETTE,
              scale: 1.85,
              speedRate: 2.6,
              delay: Math.round(totalMs * 0.31),
            });
          }
        }
        // 2) Emergence water burst AT ENEMY HOME CARD right as the shark pops back out!
        if (source) {
          pixelFx.spawn('geyser', {
            x: source.x,
            y: source.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.25,
            speedRate: 2.8,
            delay: Math.round(totalMs * 0.62),
          });
          pixelFx.spawn('ripples', {
            x: source.x,
            y: source.y,
            anchorToOrigin: true,
            palette: SHARK_WATER_PALETTE,
            scale: 2.3,
            speedRate: 1.8,
            delay: Math.round(totalMs * 0.77),
          });
        }
        options.onImpact?.({ heavy: true, delay: Math.round(totalMs * 0.45), hitStopMs: 95 });
      }
      spawned = true;
    } else if (e.type === 'enemy' && e.actor === 'reliclightClock') {
      if (e.sanctumTransform) {
        const w = layer.clientWidth || 1280;
        const h = layer.clientHeight || 720;
        const origin = source || { x: w * 0.5, y: h * 0.34 };
        const fieldCenter = { x: w * 0.5, y: h * 0.48 };
        // Fullscreen radiant golden-white flash peaking right at the scene swap instant
        const flash = document.createElement('div');
        flash.className = 'clock-sanctum-flash';
        flash.dataset.sanctumTransform = e.sanctumTransform;
        flash.setAttribute('aria-hidden', 'true');
        animate(
          flash,
          [
            { opacity: 0 },
            { opacity: 0.96, offset: 0.14 },
            { opacity: 0.72, offset: 0.42 },
            { opacity: 0 },
          ],
          1550,
          impactDelay,
        );
        // Primary & secondary fullscreen shockwave rings expanding from the great clock
        const wave = document.createElement('div');
        wave.className = 'clock-sanctum-shockwave';
        wave.style.left = `${origin.x}px`;
        wave.style.top = `${origin.y}px`;
        animate(
          wave,
          [
            { opacity: 1, transform: 'translate(-50%,-50%) scale(0.02)' },
            { opacity: 0.92, offset: 0.25 },
            { opacity: 0.42, offset: 0.65 },
            { opacity: 0, transform: 'translate(-50%,-50%) scale(1.18)' },
          ],
          1280,
          impactDelay,
        );
        const outerWave = document.createElement('div');
        outerWave.className = 'clock-sanctum-shockwave clock-sanctum-shockwave--secondary';
        outerWave.style.left = `${origin.x}px`;
        outerWave.style.top = `${origin.y}px`;
        animate(
          outerWave,
          [
            { opacity: 0.9, transform: 'translate(-50%,-50%) scale(0.04)' },
            { opacity: 0.7, offset: 0.35 },
            { opacity: 0, transform: 'translate(-50%,-50%) scale(1.32)' },
          ],
          1520,
          impactDelay + 110,
        );
        const rays = document.createElement('div');
        rays.className = 'clock-sanctum-rays';
        rays.style.left = `${origin.x}px`;
        rays.style.top = `${origin.y}px`;
        animate(
          rays,
          [
            { opacity: 0, transform: 'translate(-50%,-50%) scale(0.18) rotate(0deg)' },
            {
              opacity: 0.92,
              transform: 'translate(-50%,-50%) scale(0.92) rotate(14deg)',
              offset: 0.2,
            },
            { opacity: 0, transform: 'translate(-50%,-50%) scale(1.38) rotate(32deg)' },
          ],
          1420,
          impactDelay + 20,
        );
        // Dense multi-layered pixel VFX bursts across the bell, center hall, flanks and targets
        pixelFx.spawn('impact-frame', {
          x: origin.x,
          y: origin.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.35,
          delay: impactDelay,
        });
        pixelFx.spawn('sunburst', {
          x: origin.x,
          y: origin.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.5,
          delay: impactDelay + 15,
        });
        pixelFx.spawn('time-stop', {
          x: origin.x,
          y: origin.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.35,
          delay: impactDelay + 40,
        });
        pixelFx.spawn('halo', {
          x: fieldCenter.x,
          y: fieldCenter.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.4,
          delay: impactDelay + 60,
        });
        pixelFx.spawn('mana-burst', {
          x: fieldCenter.x,
          y: fieldCenter.y,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.25,
          delay: impactDelay + 90,
        });
        pixelFx.spawn('heavy-landing', {
          x: fieldCenter.x,
          y: fieldCenter.y + h * 0.08,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.2,
          delay: impactDelay + 55,
        });
        const pillarAnchors = [
          { x: w * 0.16, y: h * 0.44, delay: 75, scale: 1.95 },
          { x: w * 0.34, y: h * 0.52, delay: 115, scale: 2.05 },
          { x: w * 0.5, y: h * 0.46, delay: 50, scale: 2.2 },
          { x: w * 0.66, y: h * 0.52, delay: 125, scale: 2.05 },
          { x: w * 0.84, y: h * 0.44, delay: 85, scale: 1.95 },
        ];
        for (const anchor of pillarAnchors) {
          pixelFx.spawn('holy-pillar', {
            x: anchor.x,
            y: anchor.y,
            palette: SANCTUM_GOLD_PALETTE,
            scale: anchor.scale,
            delay: impactDelay + anchor.delay,
          });
        }
        pixelFx.spawn('star-fall', {
          x: w * 0.28,
          y: h * 0.42,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 1.9,
          delay: impactDelay + 150,
        });
        pixelFx.spawn('star-fall', {
          x: w * 0.72,
          y: h * 0.42,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 1.9,
          delay: impactDelay + 185,
        });
        pixelFx.spawn('feather-burst', {
          x: origin.x,
          y: origin.y + 18,
          palette: SANCTUM_GOLD_PALETTE,
          scale: 2.1,
          delay: impactDelay + 140,
        });
        ring(origin, '#fff4bf', 'boss-phase-ring', impactDelay + 20);
        sparks(origin, '#fff5cc', reduced ? 8 : 26, impactDelay + 15);
        sparks(fieldCenter, '#f6cd63', reduced ? 6 : 20, impactDelay + 90);
        for (const { p } of targetPoints) {
          pixelFx.spawn('smite', {
            x: p.x,
            y: p.y,
            palette: SANCTUM_GOLD_PALETTE,
            scale: 1.85,
            delay: impactDelay + 55,
          });
          sparks(p, '#ffe699', reduced ? 4 : 12, impactDelay + 35);
          sparks(p, '#ffffff', reduced ? 3 : 8, impactDelay + 95);
        }
        options.onSanctumTransform?.(e.sanctumTransform, impactDelay);
        triggerClockManifest('sanctum', { from: e.clockHand ?? 0, to: 12 });
        options.onImpact?.({ heavy: true, delay: impactDelay + 16, hitStopMs: 135 });
        spawned = true;
      } else {
        for (const { p } of targetPoints) {
          sparks(p, '#dfa460', reduced ? 3 : 8, impactDelay);
          sparks(p, '#a86637', reduced ? 2 : 5, impactDelay + 45);
        }
        spawned = targetPoints.length > 0;
      }
    } else if (['hero', 'enemy', 'entrySkill'].includes(e.type)) {
      const skillDef =
        e.skill && e.skill !== 'attack'
          ? abilityFor(state, e.actor, e.skill) || abilityFor(before, e.actor, e.skill)
          : null;
      const isSelfOrSupport =
        !e.damageType &&
        skillDef &&
        (skillDef.target === 'self' ||
          skillDef.target?.includes('Ally') ||
          skillDef.target === 'allAllies' ||
          !skillDealsDamage(skillDef));
      const pts = targetPoints.length
        ? targetPoints.slice(0, 3)
        : isSelfOrSupport && source
          ? [{ p: source }]
          : [];
      const fxConfig = skillPixelFxConfig(e, d, skillDef, pts.length);
      const attackerSide =
        before?.units?.[e.actor]?.side || (e.type === 'enemy' ? 'enemy' : 'hero');
      const rotateDeg = fxConfig?.directional ? (attackerSide === 'enemy' ? 90 : -90) : 0;
      for (const item of pts) {
        if (fxConfig) {
          pixelFx.spawn(fxConfig.id, {
            x: item.p.x,
            y: item.p.y,
            ...(fxConfig.palette ? { palette: fxConfig.palette } : {}),
            delay: impactDelay * (skillDef?.vfx ? 0.52 : 0.68),
            scale: fxConfig.directional
              ? skillDef?.vfx
                ? 1.48
                : 1.38
              : skillDef?.vfx
                ? 1.62
                : 1.44,
            ...(rotateDeg ? { rotateDeg } : {}),
          });
          spawned = true;
        }
        if (e.type === 'enemy' && d?.overlord && e.damageType) {
          pixelFx.spawn(pts.length > 1 ? 'heavy-landing' : 'hammer-smash', {
            x: item.p.x,
            y: item.p.y,
            palette: ALCHEMICAL_PALETTE,
            delay: impactDelay * 0.85,
            scale: pts.length > 1 ? 1.85 : 1.65,
          });
          pixelFx.spawn('crit-hit', {
            x: item.p.x,
            y: item.p.y,
            palette: BRASS_SHARD_PALETTE,
            delay: impactDelay * 0.92,
            scale: 1.5,
          });
          spawned = true;
        }
      }
    }

    const isActionEvent = ['hero', 'enemy', 'entrySkill', 'counter'].includes(e.type);
    const anyDamage = Object.values(e.after?.units || {}).some(
      (u) => (before?.units?.[u.id]?.hp ?? u.hp) - u.hp > 0,
    );
    const anyWeaknessOrBreak = Object.values(e.after?.units || {}).some((u) => {
      const old = before?.units?.[u.id];
      if (!old || old.hp - u.hp <= 0) return false;
      return (
        old.broken ||
        (old.breakWindow?.active && ((u.toughness ?? 0) < (old.toughness ?? 0) || u.broken))
      );
    });
    const heavyHit =
      (e.type === 'enemy' && d?.overlord && Boolean(e.damageType)) ||
      anyWeaknessOrBreak ||
      Object.values(e.after?.units || {}).some(
        (u) => (before?.units?.[u.id]?.hp ?? u.hp) - u.hp >= 12,
      );
    if (
      e.type !== 'bombDetonate' &&
      !(e.type === 'bossPhase' && e.overlord) &&
      !e.sanctumTransform
    ) {
      if (heavyHit) {
        options.onImpact?.({
          heavy: true,
          delay: impactDelay * 0.94,
          hitStopMs: d?.overlord ? 115 : 80,
        });
      } else if (isActionEvent && (anyDamage || e.damageType)) {
        options.onImpact?.({
          heavy: false,
          delay: impactDelay * 0.94,
          hitStopMs: 28,
        });
      }
    }
    if (spawned) options.onSpawn?.();
  }

  function play(e, before, records, playOpts = {}) {
    const lambAttack = apepAttack(e);
    const lambPhase = e.actor === APEP_ID && e.type === 'bossPhase';
    const d = definition(e.after, e.actor),
      source = playOpts.sourceOverride || (e.actor ? center(e.actor) : null),
      attack = records.find((r) => r.id === e.actor),
      style = attackStyle(e) || d?.weapon || 'sword',
      isAction = ['hero', 'enemy', 'entrySkill', 'counter'].includes(e.type),
      duration = playOpts.durationOverride || (isAction ? ATTACK_TIMING[style] || 640 : 0),
      impactFraction = lambAttack
        ? APEP_RELEASE
        : e.type === 'enemy' && d?.overlord
          ? (d.overlordImpactFractions?.[e.clip] ?? 0.21)
          : 0.7,
      impactDelay = isAction ? duration * impactFraction : 0;
    const mechanicEnd = overlord.play(e, impactDelay, playOpts.retiredAnchors);
    spawnPixelFx(e, before, d, source, impactDelay, duration);
    if (e.type === 'bossPhase' && source && !lambPhase) {
      if (e.overlord) {
        ring(source, '#ffd978', 'boss-phase-ring');
        sparks(source, '#6bf5a9', reduced ? 6 : 22);
      } else {
        roundBanner(`${d.name} · 第二阶段`);
        ring(source, d.color || '#d78ffe', 'boss-phase-ring');
        sparks(source, '#d9a1ff', reduced ? 4 : 16);
      }
      const flash = document.createElement('div');
      flash.className = 'boss-phase-flash';
      flash.setAttribute('aria-label', 'Boss阶段转换');
      animate(flash, [{ opacity: 0 }, { opacity: 0.85, offset: 0.18 }, { opacity: 0 }], 1400);
      const shock = document.createElement('div');
      shock.className = 'boss-phase-shockwave';
      shock.style.left = `${source.x}px`;
      shock.style.top = `${source.y}px`;
      animate(
        shock,
        [
          { opacity: 0.95, transform: 'translate(-50%,-50%) scale(0.01)' },
          { opacity: 0.65, offset: 0.4 },
          { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' },
        ],
        1800,
      );
    } else if (e.type === 'bombDetonate') {
      for (const tid of e.targets || []) {
        const tp = center(tid);
        if (!tp) continue;
        ring(tp, '#ff687c', 'boss-phase-ring', 40);
        sparks(tp, '#f5c768', reduced ? 4 : 16, 40);
        floating({ x: tp.x, y: tp.y - 46 }, '💥 超时引爆', 'break-number', 60);
        const rec = records.find((item) => item.id === tid);
        if (rec)
          rec.hit = { start: performance.now() + 40, duration: 360 / getSpeed(), heavy: true };
      }
    } else if (e.type === 'bombDefuse') {
      for (const tid of e.targets || []) {
        const tp = center(tid);
        if (!tp) continue;
        ring(tp, '#73f0ac', 'shield-ring', 40);
        floating({ x: tp.x, y: tp.y - 42 }, '✦ 拆弹成功', 'shield-number', 60);
      }
    } else if (e.bombArmed) {
      const bombLandDelay = duration
        ? Math.round(duration * 0.22 + Math.min(460, duration * 0.25))
        : 620;
      const tp = center(e.bombArmed.target);
      if (tp) {
        ring(tp, '#6bf5a9', 'cast-rune', bombLandDelay);
        floating(
          { x: tp.x, y: tp.y - 48 },
          `⏱ 炼金炸弹 · ${e.bombArmed.durationSec}s`,
          'equipment-proc-number',
          bombLandDelay + 20,
        );
      }
    }
    for (const proc of e.procs || []) {
      if (!proc.equipment) continue;
      const point = center(proc.owner);
      const label = proc.skillName
        ? `✧ ${proc.skillName} Lv.${proc.skillLevel || 1} · 技能触发`
        : `✧ ${proc.name} · 技能触发`;
      if (point)
        floating({ x: point.x, y: point.y - 48 }, label, 'equipment-proc-number', impactDelay);
    }
    if (e.chargeStarted && source) {
      if (e.actor === APEP_ID) {
        pixelFx.spawn('eclipse', {
          x: source.x,
          y: source.y,
          anchorToOrigin: true,
          palette: APEP_PALETTE,
          light: 0.45,
          scale: 1.5,
          delay: 100,
        });
        pixelFx.spawn('shadow-flames', {
          x: source.x,
          y: source.y,
          anchorToOrigin: true,
          palette: APEP_PALETTE,
          light: 0.46,
          scale: 1.18,
          delay: 150,
        });
        sparks(source, '#c73c64', reduced ? 4 : 16, 120);
        floating({ x: source.x, y: source.y - 54 }, '◉ 晦暗凝蓄', 'apep-plague-number', 140);
      } else {
        pixelFx.spawn('magic-circle-cast', {
          x: source.x,
          y: source.y,
          anchorToOrigin: true,
          palette: ALCHEMICAL_PALETTE,
          scale: 1.55,
          delay: 100,
        });
        sparks(source, '#ffd96b', reduced ? 4 : 16, 120);
        floating({ x: source.x, y: source.y - 54 }, '⚡ 蓄力聚能', 'equipment-proc-number', 140);
      }
      options.onSpawn?.();
    }
    if (isAction && source) details.thread(layer, source, d?.color, duration);
    const signals = triggeredStatusVisuals(e, before);
    for (const signal of signals) {
      const sp = center(signal.id);
      if (!sp) continue;
      if (signal.type === 'breakSkip') {
        floating({ x: sp.x, y: sp.y - 34 }, '✦ 破防打断', 'break-number', 60);
        continue;
      }
      const lambStatus = lambAttack && ['poison', 'weak'].includes(signal.type);
      const statusDelay = lambStatus ? impactDelay : signal.type === 'bleed' ? duration * 0.8 : 0;
      statuses.trigger(signal, sp, statusDelay, lambStatus ? '#ee9297' : null);
      if (signal.type === 'artifactBlock') {
        floating({ x: sp.x, y: sp.y - 44 }, '⚙ 人工制品抵消', 'shield-number', impactDelay * 0.5);
      }
      if (signal.type === 'break') {
        options.onImpact?.({ heavy: true, delay: impactDelay * 0.78, hitStopMs: 125 });
        ring(sp, '#ffd86b', 'boss-phase-ring', impactDelay * 0.7);
        pixelFx.spawn('crit-hit', {
          x: sp.x,
          y: sp.y,
          palette: BRASS_SHARD_PALETTE,
          scale: 1.75,
          delay: impactDelay * 0.65,
        });
        pixelFx.spawn('mana-burst', {
          x: sp.x,
          y: sp.y - 18,
          palette: BRASS_SHARD_PALETTE,
          scale: 1.55,
          delay: impactDelay * 0.82,
        });
        floating({ x: sp.x, y: sp.y - 56 }, '✦ BREAK · 破防失衡', 'break-number', impactDelay);
        options.onSpawn?.();
      }
    }
    if (e.patrollerLegBreak) {
      const legPt = center('reliclightPatroller') || source;
      if (legPt) {
        const legIdx = Number(e.patrollerLegBreak.legIndex);
        const brokenCount = Number(e.patrollerLegBreak.brokenCount) || 1;
        const remaining = Math.max(0, 6 - brokenCount);
        const legText =
          e.patrollerLegBreak.crippled || brokenCount >= 6
            ? '六足尽断 · 瘫痪'
            : `断足 #${Number.isInteger(legIdx) && legIdx >= 0 ? legIdx + 1 : brokenCount}（剩余 ${remaining}/6）`;
        floating({ x: legPt.x, y: legPt.y - 46 }, legText, 'break-number', impactDelay + 30);
      }
    }
    if (e.sharkStanceChange) {
      const sharkPt = center('firmamentSkyShark') || source;
      if (sharkPt) {
        const stanceText =
          e.sharkStanceChange === 'breached' ? '破水露身 · 弱点暴露' : '潜入深渊 · 减伤开启';
        floating(
          { x: sharkPt.x, y: sharkPt.y - 44 },
          stanceText,
          e.sharkStanceChange === 'breached' ? 'break-number' : 'shield-number',
          impactDelay + 30,
        );
      }
    }
    if (
      attack &&
      isAction &&
      !lambAttack &&
      !d?.overlordAnchored &&
      e.clip !== 'Patroller_Stampede'
    ) {
      const overlordLeap = Boolean(
        d?.overlord &&
        (e.type === 'enemy' || (e.type === 'counter' && e.isOverlordCounter)) &&
        e.damageType,
      );
      attack.attack = overlordLeap
        ? {
            start: performance.now(),
            duration: Math.min(340, duration * 0.22) / getSpeed(),
            distance: -0.12,
            lift: 0.04,
            tilt: -0.02,
          }
        : {
            start: performance.now(),
            duration: duration / getSpeed(),
            distance:
              (e.type === 'enemy' ? 1 : -1) * (style === 'staff' || style === 'bow' ? 0.12 : 0.55),
            lift: style === 'slime-bounce' ? 0.5 : style === 'mushroom-bonk' ? 0.32 : 0.12,
            tilt: style === 'staff' ? 0.035 : 0.09,
          };
    }
    for (const id of e.targets) {
      const p = center(id),
        u = e.after.units[id],
        old = before.units[id];
      if (!p || !u || !old) continue;
      const friendly = !e.confusionTarget && before.units[e.actor]?.side === u.side;
      if (isAction && friendly) {
        ring(p, u.hp > old.hp ? '#b7e9a1' : '#c7d9ad', 'healing-ring', impactDelay);
        sparks(p, '#b2e0a1', 5, impactDelay);
      } else if (isAction) {
        const r = records.find((r) => r.id === id);
        if (r) {
          const hpLoss = (old.hp ?? 0) - (u.hp ?? 0);
          const weaknessOrBreak =
            hpLoss > 0 &&
            (old.broken ||
              (old.breakWindow?.active && ((u.toughness ?? 0) < (old.toughness ?? 0) || u.broken)));
          const isHeavyTarget = Boolean(d?.overlord) || weaknessOrBreak || hpLoss >= 12;
          r.hit = {
            start: performance.now() + impactDelay / getSpeed(),
            duration: (isHeavyTarget ? 320 : 230) / getSpeed(),
            heavy: isHeavyTarget,
          };
        }
        if (!lambAttack && e.actor !== 'reliclightClock') details.trace(p, style, impactDelay);
        if (old.block > u.block)
          statuses.shield(p, u.block === 0 ? 'break' : 'absorb', impactDelay);
        if (e.type === 'hero' && ['delay', 'hourglass', 'stillness'].includes(e.skill))
          ring(p, '#88e8dd', 'clock-effect', impactDelay);
      }
    }
    for (const [id, u] of Object.entries(e.after.units)) {
      const old = before.units[id],
        p = center(id);
      if (!old || !p || u.withdrawn) continue;
      const hp = u.hp - old.hp,
        shield = u.block - old.block,
        mp = u.mp - old.mp;
      if (hp) {
        const brokenTarget = Boolean(old.broken && hp < 0);
        const weaknessHit = Boolean(
          hp < 0 &&
          old.breakWindow?.active &&
          ((u.toughness ?? 0) < (old.toughness ?? 0) || u.broken),
        );
        const isHostileHit =
          isAction &&
          e.actor &&
          e.actor !== id &&
          (e.confusionTarget || before.units[e.actor]?.side !== u.side);
        damageNumbers.spawn({
          targetId: id,
          sourceId: e.actor || e.type,
          point: p,
          source: isHostileHit ? source : null,
          value: hp,
          text: `${hp > 0 ? '+' : ''}${hp}`,
          kind:
            hp > 0
              ? 'heal'
              : e.type === 'sinkingPlague'
                ? 'apep-plague-number'
                : e.type === 'poison'
                  ? 'poison-number'
                  : brokenTarget
                    ? 'break-amp-number'
                    : '',
          damageType: e.damageType || null,
          brokenTarget,
          weaknessHit,
          heavy: brokenTarget || weaknessHit || Math.abs(hp) >= 12,
          eventType: e.type,
          delay: impactDelay,
        });
      }
      if (shield > 0) {
        const shieldCenter = center(id, { settled: true }) || p;
        damageNumbers.spawn({
          targetId: id,
          sourceId: e.actor || e.type,
          point: shieldCenter,
          source: null,
          value: shield,
          text: `+${shield} 盾`,
          kind: 'shield-number',
          compact: true,
          delay: impactDelay,
        });
        statuses.shield(shieldCenter, 'gain', impactDelay);
      }
      if (mp) {
        damageNumbers.spawn({
          targetId: id,
          sourceId: e.actor || e.type,
          point: { x: p.x + 28, y: p.y + 30 },
          source: null,
          value: mp,
          text: `${mp > 0 ? '+' : ''}${mp} 蓝`,
          kind: 'mana-number',
          compact: true,
          delay: impactDelay * 0.35,
        });
      }
      if (e.type === 'item') {
        const added = Object.keys(u.buffs).filter(
          (key) => (u.buffs[key] || 0) > (old.buffs[key] || 0),
        );
        if (added.length) {
          ring(p, u.side === 'hero' ? '#e9d692' : '#bc89dd', 'potion-status-ring', impactDelay);
          sparks(p, u.side === 'hero' ? '#f1dc8b' : '#c982df', 10, impactDelay);
          floating(
            { x: p.x, y: p.y - 28 },
            added.map((key) => BUFFS[key]?.name || key).join(' · '),
            'potion-status-number',
            impactDelay,
          );
        }
      }
      if (mp > 0 && e.type === 'item') ring(p, '#79c5e0', 'healing-ring');
      if (hp > 0 && e.type === 'regen') ring(p, '#b9e7a8', 'healing-ring');
      if (hp < 0 && e.type === 'poison') sparks(p, '#b08bd7', 4);
      if (old.hp > 0 && u.hp === 0 && u.side === 'hero') {
        ring(p, '#ba8194', 'death-ring', impactDelay);
        sparks(p, '#aca399', 9, impactDelay);
      }
    }
    if (e.clockRewind) {
      triggerClockManifest('rewind', e.clockRewind);
    } else if (e.clockBellToll?.kind) {
      triggerClockManifest(e.clockBellToll.kind, {
        from: e.clockTick?.from ?? e.clockHand ?? 0,
        to: e.clockBellToll.kind === 'twelve' ? 12 : 6,
      });
    } else if (e.clockTick && Number(e.clockTick.delta) !== 0) {
      triggerClockManifest('tick', e.clockTick);
    }
    return Math.max(
      duration,
      mechanicEnd,
      signals.length || ['bossPhase', 'bombDetonate', 'bombDefuse'].includes(e.type) || e.bombArmed
        ? 850
        : 0,
    );
  }
  return {
    play,
    syncClockDial,
    triggerClockManifest,
    clearClockHud,
    update: pixelFx.update,
    status: pixelFx.status,
    dispose() {
      clearClockHud();
      pixelFx.dispose();
      damageNumbers.clear();
      for (const el of active) {
        el.getAnimations().forEach((a) => a.cancel());
        el.remove();
      }
      active.clear();
    },
  };
}
