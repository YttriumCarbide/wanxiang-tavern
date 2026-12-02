import { resourceText } from '../resource-text.js';
import { EMBLEMS, emblemVisualFor } from '../emblems.js';
import { effectiveBuff } from '../engine.js';
import { resourceBars, statusIcons, escapeText } from '../ui.js';
import { query as $ } from './dom.js';
import { portraitUrl } from '../catalog.js';
import { finalPassiveText, finalSkillText } from '../skill-text.js';
import { isUniversalSkill } from '../learnable-skills.js';
import { rulesFor, ruleAvailable } from '../triggers.js';
import { damageTypeChip, inferDamageType, resolveBasicAttackType } from '../damage-types.js';
import { EQUIPMENT_STATS, summarizeEquippedStats } from '../equipment.js';
import { DC_ATTRIBUTES } from '../dc.js';
import { compileCharacterEquipmentSkills } from '../content/equipment-skills.js';
import {
  describeEquipmentSkillLevel,
  equipmentSkillIconSvg,
  equipmentSkillDots,
} from './equipment-icons.js';

export function createDetails(context) {
  const { session } = context;
  function renderDetails(s) {
    const id = session.selection.selected;
    const d = s.heroDefinitions?.[id] || context.roster.get(id);
    const u = s.units?.[id];
    const f = session.battle.forecast?.final?.units?.[id] || u;
    const detailsEl = $('#details');
    if (!id || !d || !u || !f) {
      detailsEl.removeAttribute('data-actor-id');
      detailsEl.removeAttribute('data-mobile-detail-tab');
      detailsEl.innerHTML =
        '<div class="empty-character"><span>行动</span><p>选择角色查看技能</p></div>';
      return;
    }
    const e = (value) => escapeText(resourceText(value || ''));
    const emblem = EMBLEMS[d.emblemId];
    const combined = Boolean(u.combined || f.combined);
    const combineUsed = Boolean(u.combineSkillUsed || f.combineSkillUsed);
    const formation = session.battle.forecast?.final?.formation || s.formation;
    const disabled =
      !context.viewport.canPlan() || u.hp <= 0 || !formation.slice(0, 3).includes(id);
    const limit = d.limit + effectiveBuff(session.battle.forecast.final, id, 'haste');
    const rules = rulesFor(d);
    function badge(title, text, active, tag, attributes = '', extraClass = '', iconHtml = '') {
      return (
        '<div class="ability-card passive-card ' +
        (active ? 'effect-active' : 'effect-inactive') +
        (extraClass ? ' ' + extraClass : '') +
        '" ' +
        attributes +
        ' data-tooltip="' +
        e(text) +
        '"><div class="passive-card-head">' +
        iconHtml +
        '<strong>' +
        e(title) +
        '</strong><small>' +
        e(tag) +
        '</small></div><p>' +
        e(text) +
        '</p></div>'
      );
    }
    function skillButton(skill, combine = false) {
      const unavailable = combine && (!combined || combineUsed);
      const spent = skill.mechanic === 'soul-banquet' && Boolean(s.soulLoans?.[id]);
      const inactive = disabled || unavailable || spent;
      const selected =
        session.selection.pending?.actor === id && session.selection.pending?.skill === skill.id;
      const text =
        (skill.text || finalSkillText(skill, d.mechanicMark?.name)) +
        (combine
          ? '\n' + (!combined ? '需要结合后使用' : combineUsed ? '本次结合已使用' : '结合中可使用')
          : '');
      const dmgType = skill.id === 'attack' ? resolveBasicAttackType(d) : inferDamageType(skill, d);
      const chip = damageTypeChip(dmgType, { size: 15 });
      return (
        '<button class="ability ' +
        (selected ? 'active ' : '') +
        (inactive ? 'effect-inactive combine-disabled' : 'skill-targetable') +
        '" data-skill="' +
        escapeText(skill.id) +
        '" data-tooltip="' +
        e(
          text +
            '\n消耗 ' +
            skill.ap +
            ' AP' +
            (skill.mp ? ' · ' + skill.mp + ' sp' : '') +
            (skill.hp ? ' · ' + skill.hp + ' hp' : ''),
        ) +
        '" draggable="' +
        (!inactive && !matchMedia('(pointer: coarse) and (max-width: 1100px)').matches) +
        '"' +
        (inactive ? ' disabled' : '') +
        '>' +
        chip +
        '<span class="ability-main"><strong>' +
        e(skill.name) +
        '</strong>' +
        (skill.borrowedFrom
          ? '<span class="borrowed-skill-source">借自 ' + e(skill.borrowedFrom) + '</span>'
          : isUniversalSkill(skill)
            ? '<span class="borrowed-skill-source universal-skill-source">特技</span>'
            : '') +
        '<em class="ability-mobile-desc">' +
        e(skill.text || finalSkillText(skill, d.mechanicMark?.name)) +
        '</em></span><small>' +
        skill.ap +
        ' AP' +
        (skill.mp ? ' · ' + skill.mp + ' sp' : '') +
        (skill.hp ? ' · ' + skill.hp + ' hp' : '') +
        '</small></button>'
      );
    }
    const passives = d.skills
      .filter((skill) => skill.passive)
      .map((skill) => {
        const own = rules.filter((rule) => rule.key.startsWith('passive:' + skill.id + ':'));
        const active =
          u.hp > 0 &&
          (skill.mechanic === 'luo-counter'
            ? !u.counterDisabled
            : own.length
              ? own.some((rule) => ruleAvailable(s, id, rule))
              : true);
        return badge(
          skill.name,
          finalPassiveText(skill, d.mechanicMark?.name),
          active,
          active ? '被动 · 生效中' : '被动 · 当前不生效',
          'data-passive="' + e(skill.id) + '"',
        );
      })
      .join('');
    const entry = d.entrySkill;
    const rear = formation.slice(3).includes(id);
    const entryActive = rear && Boolean(u.entryReady) && u.hp > 0;
    const { stats: gearStats, dcBonus } = summarizeEquippedStats(d.equipment || []);
    const gearStatPills = [
      ...Object.entries(EQUIPMENT_STATS)
        .filter(([key]) => gearStats[key])
        .map(([key, label]) => `${resourceText(label)} +${gearStats[key]}`),
      ...Object.entries(dcBonus).map(
        ([attr, value]) =>
          `${DC_ATTRIBUTES.find((item) => item.key === attr)?.label || attr}判定 +${value}`,
      ),
    ];
    const compiledSkills = compileCharacterEquipmentSkills(d.equipment || [], d.level || 1);
    const equipmentStatsSummary = gearStatPills.length
      ? `<div class="details-equipment-totals"><small>装备基础属性总计</small><div class="details-equipment-pills">${gearStatPills
          .map((item) => `<span>${e(item)}</span>`)
          .join('')}</div></div>`
      : '';
    const equipmentSkillsMarkup = compiledSkills
      .map((skill) => {
        const own = rules.filter((rule) => rule.skillId === skill.skillId);
        const active = u.hp > 0 && (!own.length || own.some((rule) => ruleAvailable(s, id, rule)));
        const effectText =
          describeEquipmentSkillLevel(skill.skillId, skill.activeLevel, skill.scaleLevel) ||
          skill.summary ||
          '';
        const overflowTag = skill.overflow ? `（溢出 +${skill.overflow}）` : '';
        return (
          `<div class="ability-card passive-card details-equipment-skill-card ${active ? 'effect-active' : 'effect-inactive'}"` +
          ` data-equipment-effect="${e(skill.skillId)}" data-tooltip="${e(effectText)}">` +
          `<div class="passive-card-head">` +
          equipmentSkillIconSvg(skill.skillId, { className: 'equipment-effect-icon' }) +
          `<strong>${e(skill.name)} <em>Lv.${skill.activeLevel}/${skill.maxLevel}</em></strong>` +
          `<span class="details-equipment-skill-meta">` +
          equipmentSkillDots(skill.activeLevel, skill.maxLevel, skill.overflow) +
          `<button type="button" class="eq-skill-info-dot" data-equipment-skill-id="${e(skill.skillId)}" data-equipment-skill-level="${skill.activeLevel}" data-equipment-skill-scale="${skill.scaleLevel}" title="查看全等级效果" aria-label="查看${e(skill.name)}全等级效果">?</button>` +
          `</span>` +
          `</div>` +
          `<div class="details-equipment-skill-state"><small>${active ? '生效中' : '条件未满足或次数已用完'}${e(overflowTag)}</small></div>` +
          `<p>${e(effectText)}</p></div>`
        );
      })
      .join('');
    const equipment = equipmentStatsSummary + equipmentSkillsMarkup;
    const sectionLabel = (text) => '<h4 class="ability-section-label">' + text + '</h4>';
    const category = (title, contents) =>
      '<section class="action-category"><h3 class="action-category-title">' +
      title +
      '</h3>' +
      contents +
      '</section>';
    const characterSkills =
      sectionLabel('普攻') +
      skillButton(context.roster.ability(id, 'attack')) +
      sectionLabel('技能') +
      d.skills
        .filter((skill) => !skill.passive)
        .map((skill) => skillButton(skill))
        .join('') +
      (passives ? sectionLabel('被动技能') + passives : '') +
      sectionLabel('入场技能') +
      (entry
        ? badge(
            entry.name,
            entry.text || entry.description || '',
            entryActive,
            entryActive ? '已就绪 · 换入触发' : rear ? '蓄势中' : '换入前场时自动触发',
            '',
            '',
            damageTypeChip(inferDamageType(entry, d), { size: 15 }),
          )
        : '<div class="action-empty-note">无入场技</div>');
    const emblemVisual = emblem ? emblemVisualFor(d.emblemId) : null;
    const emblemSkills = emblem
      ? sectionLabel('结合技') +
        skillButton(emblem.skill, true) +
        sectionLabel('结合被动') +
        badge(
          emblem.emblem.name,
          emblem.emblem.text,
          combined,
          combined ? '结合中 · 生效' : '未结合',
          `data-emblem-passive style="--emblem-primary:${emblemVisual.primary};--emblem-glow:${emblemVisual.glow};--emblem-accent:${emblemVisual.accent}" aria-label="${combined ? '结合被动生效' : '未结合'}"`,
          'emblem-passive emblem-passive-' + (combined ? 'active' : 'inactive'),
        )
      : '<div class="action-empty-note">未配戴纹章士</div>';
    const activeSkillCount =
      1 + d.skills.filter((skill) => !skill.passive).length + (emblem ? 1 : 0);
    detailsEl.innerHTML =
      '<div class="hero-heading"><img src="' +
      portraitUrl(d) +
      '" alt="" /><div><h2 style="color:' +
      d.color +
      '">' +
      e(d.name) +
      '</h2>' +
      (u.hp === 0 ? '<p>濒死</p>' : '') +
      '</div><span class="battle-character-level">Lv.' +
      (d.level || 1) +
      '</span></div><div class="details-mobile-tabs" role="tablist" aria-label="行动分类"><button type="button" data-mobile-detail-tab="skills" aria-selected="true">技能<span class="details-tab-count">' +
      activeSkillCount +
      '</span></button><button type="button" data-mobile-detail-tab="passives" aria-selected="false">被动·装备<span class="details-tab-count">0</span></button></div><div class="hero-resources">' +
      resourceBars(u, f) +
      '</div><div class="detail-buffs">' +
      statusIcons(
        s,
        id,
        session.battle.forecast.final,
        session.battle.playing ? [] : session.battle.forecast.events,
      ) +
      '</div><div class="details-label">行动<span>' +
      f.used +
      '/' +
      limit +
      '</span></div><div class="details-actions-scroll">' +
      category('角色技能', characterSkills) +
      category('结合技能', emblemSkills) +
      category('装备技能', equipment || '<div class="action-empty-note">未装备</div>') +
      '</div>';
    const scrollEl = detailsEl.querySelector('.details-actions-scroll');
    const skillCount = detailsEl.querySelectorAll('.ability').length;
    const passiveCount = detailsEl.querySelectorAll('.ability-card.passive-card').length;
    if (scrollEl) {
      scrollEl.dataset.skillCount = String(skillCount);
      if (skillCount >= 5) scrollEl.dataset.skillDense = 'true';
    }
    const skillsCountEl = detailsEl.querySelector(
      '[data-mobile-detail-tab="skills"] .details-tab-count',
    );
    const passivesTabBtn = detailsEl.querySelector('[data-mobile-detail-tab="passives"]');
    const passivesCountEl = passivesTabBtn?.querySelector('.details-tab-count');
    if (skillsCountEl) skillsCountEl.textContent = String(skillCount);
    if (passivesCountEl) passivesCountEl.textContent = String(passiveCount);
    if (passivesTabBtn) passivesTabBtn.hidden = passiveCount === 0;
    if (
      detailsEl.dataset.actorId !== id ||
      passiveCount === 0 ||
      !detailsEl.dataset.mobileDetailTab
    ) {
      detailsEl.dataset.mobileDetailTab = 'skills';
    }
    detailsEl.dataset.actorId = id;
    for (const tabBtn of detailsEl.querySelectorAll('[data-mobile-detail-tab]')) {
      tabBtn.setAttribute(
        'aria-selected',
        String(tabBtn.dataset.mobileDetailTab === detailsEl.dataset.mobileDetailTab),
      );
      tabBtn.onclick = (event) => {
        event.stopPropagation();
        const nextTab = tabBtn.dataset.mobileDetailTab || 'skills';
        detailsEl.dataset.mobileDetailTab = nextTab;
        for (const btn of detailsEl.querySelectorAll('[data-mobile-detail-tab]')) {
          btn.setAttribute('aria-selected', String(btn.dataset.mobileDetailTab === nextTab));
        }
        if (scrollEl) scrollEl.scrollLeft = 0;
      };
    }
    for (const button of detailsEl.querySelectorAll('[data-skill]')) {
      button.onclick = () => context.selection.pickSkill(button.dataset.skill);
      button.ondragstart = (event) => {
        const skill = context.roster.ability(id, button.dataset.skill);
        event.dataTransfer.setData(
          'application/json',
          JSON.stringify({
            kind: 'new-skill',
            actor: id,
            skill: skill.id,
            target: ['ally', 'self'].includes(skill.target) ? id : session.selection.target,
          }),
        );
      };
    }
  }
  return { renderDetails };
}
