import { BUFFS } from './data.js';
import { html } from './shared/html.js';
import { escapeText, icon } from './ui.js';
import { reliclightClockRoman } from './battle-overlord-mechanics.js';

function hiddenWeaponBadge(state, id, definition) {
  const weapon = state.activeHiddenWeapons?.[id];
  if (!weapon) return '';
  const stacksPerHit = definition.hiddenWeaponMechanic?.stacksPerHit || 1;
  const buffName = BUFFS[weapon.buff]?.name ?? '';
  const accentStyle =
    typeof weapon.color === 'string' &&
    /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(weapon.color)
      ? ` style="--weapon-accent:${escapeText(weapon.color)}"`
      : '';
  return html`<span
    class="overlord-weapon-pill"
    data-weapon="${escapeText(weapon.id)}"
    title="${escapeText(`${weapon.name} · ${buffName}+${stacksPerHit}`)}"
    ${accentStyle}
  >
    <span class="overlord-weapon-pill-icon">${icon(weapon.buff)}</span>
    <span class="overlord-weapon-pill-name">${escapeText(weapon.name)}</span>
    <span class="overlord-weapon-pill-tag"
      >${escapeText(buffName)}+${escapeText(String(stacksPerHit))}</span
    >
  </span>`;
}

function darkscaleBadge(unit, definition) {
  const iron = unit.buffs?.iron || 0;
  const max = definition.eclipsescaleConfig?.maxIronStacks || 4;
  const shattered = unit.broken ? ' is-shattered' : '';
  let pips = '';
  for (let index = 0; index < max; index++) {
    const lit = index < iron ? ' is-lit' : '';
    pips += `<span class="overlord-darkscale-pip${lit}${shattered}" aria-hidden="true"></span>`;
  }
  const ironName = BUFFS.iron?.name ?? '';
  return html`<span
    class="overlord-darkscale-badge"
    data-iron="${escapeText(String(iron))}"
    aria-label="${escapeText(`${ironName}${iron}/${max}`)}"
  >
    <span class="overlord-darkscale-pips">${pips}</span>
    <span>${escapeText(ironName)}${escapeText(String(iron))}/${escapeText(String(max))}</span>
  </span>`;
}

function buildPatrollerSvg(crippled = false) {
  const stateCls = crippled ? ' is-crippled' : '';
  const crackOverlay = crippled
    ? `<path class="patroller-svg-crack" d="M8 7L12 12L9 17M16 7L12 12L15 17M12 4V20" />`
    : `<circle class="patroller-svg-core" cx="12" cy="12" r="2.2" />`;
  return `<svg class="overlord-badge-svg overlord-patroller-svg${stateCls}" viewBox="0 0 24 24" aria-hidden="true">
    <path class="patroller-svg-leg" d="M8 9L3 5L2 9M8 12L2 12L1 15M8 15L3 19L2 22" />
    <path class="patroller-svg-leg" d="M16 9L21 5L22 9M16 12L22 12L23 15M16 15L21 19L22 22" />
    <ellipse class="patroller-svg-body" cx="12" cy="12" rx="4.4" ry="5.6" />
    <circle class="patroller-svg-eye" cx="10.2" cy="7.6" r="1.1" />
    <circle class="patroller-svg-eye" cx="13.8" cy="7.6" r="1.1" />
    ${crackOverlay}
  </svg>`;
}

function buildSharkStanceSvg(breached = false) {
  if (breached) {
    return `<svg class="overlord-badge-svg overlord-shark-svg is-breached" viewBox="0 0 24 24" aria-hidden="true">
      <path class="shark-svg-fin" d="M11 3L17 13L11 11.5L7 15L11 3Z" />
      <path class="shark-svg-wave" d="M2 17L6.5 14L11 17.5L16 13.5L22 17.5" />
      <path class="shark-svg-crest" d="M4 20.5L9 18L14 21L20 18" />
    </svg>`;
  }
  return `<svg class="overlord-badge-svg overlord-shark-svg is-submerged" viewBox="0 0 24 24" aria-hidden="true">
    <path class="shark-svg-wave" d="M2 11.5C5 9 8 14 12 11.5C16 9 19 14 22 11.5" />
    <path class="shark-svg-fin" d="M10.5 11.5L13 6.8L15.2 12" />
    <path class="shark-svg-wave" d="M2 16.5C5.5 14 8.5 19 12.5 16.5C16.5 14 19 18.5 22 16.5" />
  </svg>`;
}

function buildClockBadgeSvg(mode = 'normal', stage = 1) {
  const halted = mode === 'halted';
  const twinStar =
    !halted && stage >= 3
      ? `<g class="clock-badge-twin">
        <circle cx="19.5" cy="4.8" r="2.1" />
        <circle cx="22.2" cy="8.2" r="1.5" />
      </g>`
      : '';
  const cracks = halted
    ? `<path class="clock-badge-fracture" d="M12 3L10.5 9.5L13.5 13.5L11 21M6 7L10.5 10.5M18 14L13.5 13.5" />`
    : '';
  return `<svg class="overlord-badge-svg overlord-clock-svg${halted ? ' is-halted' : ''}" viewBox="0 0 24 24" aria-hidden="true">
    <circle class="clock-badge-ring" cx="12" cy="12" r="8.5" />
    <path class="clock-badge-hand" d="M12 12V7.2M12 12L15.6 14.2" />
    <circle class="clock-badge-hub" cx="12" cy="12" r="1.6" />
    ${cracks}
    ${twinStar}
  </svg>`;
}

function patrollerBadge(unit) {
  const broken = Array.isArray(unit.patrollerLegsBroken)
    ? Math.max(0, Math.min(6, unit.patrollerLegsBroken.length))
    : Math.max(0, Math.min(6, Number(unit.patrollerBrokenLegs) || 0));
  const intact = 6 - broken;
  const crippled = broken >= 6;
  const title = crippled
    ? '六足尽断 · 瘫痪易伤+25% · 无法生成护盾'
    : `六足完好 ${intact}/6 · 断足减速破甲，全断易伤+25%`;
  let pips = '';
  for (let idx = 0; idx < 6; idx++) {
    const isBrokenPip = idx >= intact;
    pips += `<span class="overlord-patroller-pip${isBrokenPip ? ' is-broken' : ' is-intact'}" aria-hidden="true"></span>`;
  }
  return html`<span
    class="overlord-weapon-pill overlord-patroller-pill${crippled ? ' is-crippled' : ''}"
    data-patroller-legs="${escapeText(String(broken))}"
    title="${escapeText(title)}"
    >${buildPatrollerSvg(crippled)}<span class="overlord-patroller-pips">${pips}</span></span
  >`;
}

function sharkStanceBadge(unit) {
  const breached = unit.sharkStance === 'breached';
  const stat = breached ? '+30%' : '-35%';
  const title = breached
    ? '破水露身 · 承伤+30% · 弱点破防额外+1'
    : '深潜隐匿 · 承伤-35% · 破防或特定时机破水';
  return html`<span
    class="overlord-weapon-pill overlord-shark-pill"
    data-shark-stance="${escapeText(breached ? 'breached' : 'submerged')}"
    title="${escapeText(title)}"
    ><span class="overlord-weapon-pill-icon">${buildSharkStanceSvg(breached)}</span
    ><span class="overlord-shark-stat">${escapeText(stat)}</span></span
  >`;
}

function reliclightClockBadge(unit) {
  const hand = Math.max(0, Math.min(12, Math.floor(Number(unit.clockHand) || 0)));
  const roman = reliclightClockRoman(hand);
  const mode =
    unit.clockMode === 'halted'
      ? 'halted'
      : unit.clockMode === 'accelerated' || (unit.bossStage || 1) >= 2
        ? 'accelerated'
        : 'normal';
  const stage = unit.bossStage || (unit.enraged ? 2 : 1);
  const suffix = mode === 'halted' ? ' · 刻律停摆 · 破盾易伤' : stage >= 3 ? ' · VI/XII 双鸣' : '';
  const title = `星轨表盘 ${roman}/XII${suffix}`;
  const twinMarker =
    mode !== 'halted' && stage >= 3
      ? `<span class="overlord-clock-twin" aria-hidden="true">✦✦</span>`
      : '';
  return html`<span
    class="overlord-weapon-pill overlord-clock-pill"
    data-clock-hand="${escapeText(String(hand))}"
    data-clock-mode="${escapeText(mode)}"
    title="${escapeText(title)}"
    >${buildClockBadgeSvg(mode, stage)}<span class="overlord-clock-roman"
      >${escapeText(`${roman} / XII`)}</span
    >${twinMarker}</span
  >`;
}

export function overlordMechanicBadges(state, id, definition) {
  const unit = state.units?.[id];
  if (!unit || unit.hp <= 0) return '';
  let out = '';
  out += hiddenWeaponBadge(state, id, definition);
  if (definition.overlordTraits?.includes('eclipsescaleOverlord')) {
    out += darkscaleBadge(unit, definition);
  }
  if (id === 'reliclightPatroller') {
    out += patrollerBadge(unit);
  }
  if (id === 'firmamentSkyShark') {
    out += sharkStanceBadge(unit);
  }
  if (id === 'reliclightClock') {
    out += reliclightClockBadge(unit);
  }
  return out;
}
