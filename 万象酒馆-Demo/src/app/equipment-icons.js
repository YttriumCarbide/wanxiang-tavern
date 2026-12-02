import { DECORATION_POOL, findDecorationById } from '../content/decorations.js';
import { compileEquipmentSkillRules, findEquipmentSkill } from '../content/equipment-skills.js';
import { finalPassiveText } from '../skill-text.js';
import { escapeText } from '../ui.js';

const JEWEL_TONES = Object.freeze({
  offense: ['#ffb37a', '#d9534f'],
  defense: ['#8fd6f0', '#7ed49c'],
  arcane: ['#cfa2ff', '#9df3e1'],
});

const SKILL_FAMILIES = Object.freeze({
  shield: [
    'poison-resist',
    'bleed-ward',
    'bastion-grace',
    'recovery-up',
    'earplugs-poise',
    'provoke-ironwall',
  ],
  blades: [
    'agitator-spirit',
    'critical-boost',
    'peak-performance',
    'venom-erosion',
    'rend-harvest',
  ],
  target: ['weakness-exploit'],
  tempo: ['swift-prep', 'stance-dancer', 'wirebug-surge'],
  elixir: ['elixir-craft', 'mana-reflux'],
  dragon: ['resentment-fortitude', 'dragonheart'],
  star: ['overload-concerto'],
});

const FAMILY_TONES = Object.freeze({
  shield: ['#9df3e1', '#3c9d90'],
  blades: ['#ffd28c', '#bd583d'],
  target: ['#ffb08d', '#a93f50'],
  tempo: ['#a9d4ff', '#565ac2'],
  elixir: ['#b4f0c3', '#398b72'],
  dragon: ['#f3a78b', '#8e3f59'],
  star: ['#d0adff', '#7650bb'],
  default: ['#d8c18d', '#75613c'],
});

const SOCKET_FRAMES = Object.freeze({
  1: ['M12 4 20 12 12 20 4 12Z', 'M12 2v2'],
  2: ['m7 4 5-2 5 2 4 6-2 8-7 4-7-4-2-8Z', 'm4 8-2.2-2.6M20 8l2.2-2.6'],
  3: ['m5 6 3-3 4 2 4-2 3 3 3 7-4 6-6 3-6-3-4-6Z', 'M8 3 6 1.8M12 5V1.6M16 3l2-1.2'],
});

function resolveDecoration(value) {
  if (!value) return null;
  if (typeof value === 'string') return findDecorationById(value);
  if (value.decorationId) return findDecorationById(value.decorationId);
  return (
    DECORATION_POOL.find((item) => item.id === value.id || item.skillId === value.skillId) || null
  );
}

function jewelTone(decoration) {
  const id = decoration?.skillId || '';
  const family = SKILL_FAMILIES;
  if (family.blades.includes(id) || family.target.includes(id)) return JEWEL_TONES.offense;
  if (family.shield.includes(id) || id === 'recovery-up') return JEWEL_TONES.defense;
  return JEWEL_TONES.arcane;
}

function jewelSvg(decoration, className = '', viewBox = '0 0 24 24') {
  const [light, dark] = jewelTone(decoration);
  const crystalFrame = className.includes('equipment-socket-crystal')
    ? ' x="5" y="5" width="14" height="14"'
    : '';
  return (
    '<svg class="equipment-jewel-icon ' +
    escapeText(className) +
    '" viewBox="' +
    viewBox +
    '"' +
    crystalFrame +
    ' aria-hidden="true" focusable="false">' +
    '<path class="equipment-jewel-body" d="M12 2.7 18.3 7l3.1 7.7L12 22 2.6 14.7 5.7 7Z" fill="' +
    dark +
    '" stroke="' +
    light +
    '" stroke-width="1.35" stroke-linejoin="round"/>' +
    '<path d="m12 3 3.7 7.4L12 22 8.3 10.4Z" fill="' +
    light +
    '" opacity=".78"/><path d="m5.8 7 6.2 3.4L18.2 7M2.8 14.5l9.2-4.1 9.2 4.1" fill="none" stroke="' +
    light +
    '" stroke-width=".8" opacity=".82"/>' +
    '<path d="m8.7 6.2 2-1.5 1.4 1.4-2 1.4Z" fill="#fff8e8" opacity=".9"/></svg>'
  );
}

export function decorationIconSvg(value, { className = '', size = 24 } = {}) {
  const decoration = resolveDecoration(value);
  return (
    '<span class="equipment-decoration-mark" data-slot-size="' +
    (decoration?.slotSize || 1) +
    '" style="--jewel-size:' +
    Number(size) +
    'px">' +
    socketSlotIconSvg(decoration?.slotSize || 1, decoration, { className }) +
    '</span>'
  );
}

export function socketSlotIconSvg(size, decoration = null, { className = '' } = {}) {
  const level = Math.min(3, Math.max(1, Math.trunc(Number(size) || 1)));
  const mounted = resolveDecoration(decoration);
  const [light, dark] = mounted ? jewelTone(mounted) : ['#b99b61', '#55472f'];
  const state = mounted ? 'filled' : 'empty';
  const [frame, pins] = SOCKET_FRAMES[level];
  const jewel = mounted
    ? jewelSvg(mounted, 'equipment-socket-crystal')
    : '<circle class="equipment-socket-void" cx="12" cy="12" r="2.1"/>';
  return (
    '<svg class="equipment-socket-icon ' +
    escapeText(className) +
    '" data-socket-level="' +
    level +
    '" data-socket-state="' +
    state +
    '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="--socket-light:' +
    light +
    ';--socket-dark:' +
    dark +
    '">' +
    '<path class="equipment-socket-frame" d="' +
    frame +
    '"/><path class="equipment-socket-pins" d="' +
    pins +
    '"/>' +
    '<g class="equipment-socket-center">' +
    jewel +
    '</g></svg>'
  );
}

function skillFamily(skillId) {
  return Object.entries(SKILL_FAMILIES).find(([, ids]) => ids.includes(skillId))?.[0] || 'default';
}

function skillMotif(family) {
  const common =
    '<circle cx="12" cy="12" r="9.5" fill="var(--skill-dark)" stroke="var(--skill-light)" stroke-width="1"/>';
  const marks = {
    shield: '<path d="m12 4 6 2v5c0 4-2.5 6.6-6 9-3.5-2.4-6-5-6-9V6Z"/><path d="m9 12 2 2 4-4"/>',
    blades: '<path d="m5 18 12-12m-9 0 9 9m-10-12 4 4m5 5 4 4"/><path d="m15 5 4 1-1 4"/>',
    target:
      '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="var(--skill-light)"/><path d="m14 10 5-5m-3 0h3v3"/>',
    tempo:
      '<path d="M8 4h8M8 20h8m-7-16c0 4 6 4 6 8s-6 4-6 8"/><path d="m10 8 2 2 2-2m-4 8 2-2 2 2"/>',
    elixir:
      '<path d="M9 3h6m-5 0v5l-4 7a4 4 0 0 0 3.5 6h5a4 4 0 0 0 3.5-6l-4-7V3"/><path d="M8 14h8m-6-2 2 2 2-2"/>',
    dragon:
      '<path d="M5 7c3 0 4 2 7 2s4-2 7-2c-1 4-3 5-7 6-4-1-6-2-7-6Z"/><path d="M7 14c1 3 3 5 5 6 2-1 4-3 5-6m-8-3-3 1m11-1 3 1"/>',
    star: '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z"/><circle cx="12" cy="12" r="2"/>',
    default: '<path d="M6 12h12m-6-6v12"/><circle cx="12" cy="12" r="7"/>',
  };
  return (
    common +
    '<g fill="none" stroke="var(--skill-light)" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">' +
    marks[family] +
    '</g>'
  );
}

export function equipmentSkillIconSvg(skillId, { className = '' } = {}) {
  const skill = findEquipmentSkill(skillId);
  const family = skillFamily(skill?.id || skillId);
  const [light, dark] = FAMILY_TONES[family] || FAMILY_TONES.default;
  return (
    '<svg class="equipment-skill-icon ' +
    escapeText(className) +
    '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="--skill-light:' +
    light +
    ';--skill-dark:' +
    dark +
    '">' +
    skillMotif(family) +
    '</svg>'
  );
}

export function equipmentSkillDots(points, maxLevel, overflow = 0) {
  const max = Math.max(1, Math.min(5, Math.trunc(Number(maxLevel) || 1)));
  const active = Math.max(0, Math.min(max, Math.trunc(Number(points) || 0)));
  const cells = Array.from(
    { length: max },
    (_, index) => '<i class="' + (index < active ? 'is-active' : '') + '" aria-hidden="true"></i>',
  ).join('');
  const extra = Math.max(0, Math.trunc(Number(overflow) || 0));
  return (
    '<span class="equipment-skill-dots" aria-label="技能等级 ' +
    active +
    ' / ' +
    max +
    '">' +
    cells +
    '<small>' +
    active +
    '/' +
    max +
    '</small>' +
    (extra ? '<b class="equipment-skill-overflow">+' + extra + ' 溢出</b>' : '') +
    '</span>'
  );
}

export function describeEquipmentSkillLevel(skillId, level = 1, scaleLevel = 1) {
  const skill = findEquipmentSkill(skillId);
  if (!skill) return '';
  const rules = compileEquipmentSkillRules(skill.id, level, scaleLevel);
  return (rules.length ? finalPassiveText({ rules }) : '') || skill.summary || '';
}

export function equipmentSkillBadge(
  skillOrId,
  points = null,
  { className = '', overflow = 0, scaleLevel = 1 } = {},
) {
  const skill =
    typeof skillOrId === 'object' && skillOrId ? skillOrId : findEquipmentSkill(skillOrId);
  if (!skill) return '';
  const id = skill.id || skill.skillId;
  const resolvedScale = Math.max(1, Math.trunc(Number(scaleLevel || skill.scaleLevel || 1)));
  const active = points === null ? (skill.activeLevel ?? skill.points ?? 1) : points;
  const maxLevel = skill.maxLevel || 1;
  const extra =
    overflow || skill.overflow || Math.max(0, Math.trunc(Number(active) || 0) - maxLevel);
  return (
    '<span class="equipment-skill-badge ' +
    escapeText(className) +
    '" role="button" tabindex="0" data-skill-family="' +
    skillFamily(id) +
    '" data-equipment-skill-id="' +
    escapeText(id) +
    '" data-equipment-skill-level="' +
    escapeText(String(active)) +
    '" data-equipment-skill-scale="' +
    escapeText(String(resolvedScale)) +
    '" title="点击查看「' +
    escapeText(skill.name) +
    '」各等级详细效果" aria-label="' +
    escapeText(skill.name + ' ' + active + '/' + maxLevel) +
    '">' +
    equipmentSkillIconSvg(id) +
    '<strong>' +
    escapeText(skill.name) +
    '</strong>' +
    equipmentSkillDots(active, maxLevel, extra) +
    '<em class="eq-skill-info-dot" aria-hidden="true">?</em>' +
    '</span>'
  );
}

export function openEquipmentSkillDetail(skillId, activeLevel = 1, scaleLevel = 1) {
  if (typeof document === 'undefined') return;
  const skill = findEquipmentSkill(skillId);
  if (!skill) return;
  const resolvedScale = Math.max(1, Math.trunc(Number(scaleLevel) || 1));
  const maxLevel = Math.max(1, skill.maxLevel || 1);
  const clampedActive = Math.max(0, Math.min(maxLevel, Math.trunc(Number(activeLevel) || 0)));

  let dialog = document.getElementById('equipment-skill-detail-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'equipment-skill-detail-dialog';
    dialog.className = 'eq-skill-detail-dialog';
    dialog.setAttribute('aria-label', '装备技能详情');
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog || event.target.closest('[data-eq-skill-close]')) {
        dialog.close();
      }
    });
    document.body.append(dialog);
  } else if (dialog.parentElement !== document.body) {
    document.body.append(dialog);
  }

  const ladderRows = Array.from({ length: maxLevel }, (_, index) => {
    const lv = index + 1;
    const isCurrent = clampedActive > 0 && lv === clampedActive;
    const text = describeEquipmentSkillLevel(skill.id, lv, resolvedScale);
    return (
      '<li class="eq-skill-level-row' +
      (isCurrent ? ' is-current' : '') +
      '">' +
      '<div class="eq-skill-level-badge"><span>Lv.' +
      lv +
      '</span>' +
      (isCurrent ? '<b>当前生效</b>' : '') +
      '</div><p>' +
      escapeText(text) +
      '</p></li>'
    );
  }).join('');

  dialog.innerHTML =
    '<div class="eq-skill-detail-card" data-skill-family="' +
    skillFamily(skill.id) +
    '">' +
    '<header class="eq-skill-detail-head">' +
    '<div class="eq-skill-detail-title">' +
    equipmentSkillIconSvg(skill.id) +
    '<div><div class="eq-skill-detail-name-row"><h3>' +
    escapeText(skill.name) +
    '</h3><span class="eq-skill-slot-tag">' +
    (skill.slotSize || 1) +
    '级孔</span></div>' +
    equipmentSkillDots(clampedActive, maxLevel, Math.max(0, Number(activeLevel) - maxLevel)) +
    '</div></div>' +
    '<button type="button" class="eq-skill-detail-close" data-eq-skill-close aria-label="关闭技能详情">×</button>' +
    '</header>' +
    '<p class="eq-skill-detail-summary">' +
    escapeText(skill.summary || '') +
    '</p>' +
    '<ul class="eq-skill-level-list">' +
    ladderRows +
    '</ul>' +
    '<footer class="eq-skill-detail-foot">基准强化等级 Lv.' +
    resolvedScale +
    '（实际数值随穿戴装备等级成长 · 点空白处或 × 关闭）</footer>' +
    '</div>';

  if (dialog.open) dialog.close();
  dialog.showModal();
}

export function installEquipmentSkillDetailModal() {
  if (typeof document === 'undefined') return;
  if (document.documentElement.dataset.eqSkillModalBound === 'true') return;
  document.documentElement.dataset.eqSkillModalBound = 'true';

  const handleActivate = (event) => {
    const badge = event.target?.closest?.('[data-equipment-skill-id]');
    if (!badge) return;
    event.preventDefault();
    event.stopPropagation();
    openEquipmentSkillDetail(
      badge.dataset.equipmentSkillId,
      Number(badge.dataset.equipmentSkillLevel || 1),
      Number(badge.dataset.equipmentSkillScale || 1),
    );
  };

  document.addEventListener('click', handleActivate, true);
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      handleActivate(event);
    },
    true,
  );
}

if (typeof document !== 'undefined') installEquipmentSkillDetailModal();
