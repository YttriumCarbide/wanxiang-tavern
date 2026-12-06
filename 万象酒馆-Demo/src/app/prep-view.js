import { html } from '../shared/html.js';
import { escapeText } from '../ui.js';
import { portraitUrl } from '../portraits.js';
import { compileCharacterCombat } from '../growth.js';
import { ability } from '../data.js';
import { battleResourceLimits } from '../engine.js';
import { equippedDefinitions } from '../equipment.js';
import {
  affectionLabel,
  affectionRank,
  affectionThreshold,
  bondTier,
  relationship,
  relationshipBetween,
} from '../relationships.js';
import { hasUnreadBondStories, unlockedBondStories } from '../bond-stories.js';
import {
  preparationEquipment,
  preparationEquipmentSkills,
  preparationLoadoutSummary,
} from './equipment.js';
import { finalPassiveText, finalSkillText } from '../skill-text.js';
import { EMBLEMS } from '../emblems.js';
import {
  LEARNABLE_SKILLS,
  LEARNABLE_SKILL_MAP,
  isUniversalSkill,
  restoreEquippedSkills,
  restoreLearnedSkills,
} from '../learnable-skills.js';
import {
  DAMAGE_TYPES,
  SUPPORT_TYPE,
  damageTypeIcon,
  damageTypeMeta,
  inferDamageType,
  resolveBasicAttackType,
} from '../damage-types.js';
import { DC_ATTRIBUTES, dcSuccessProbability, effectiveDcAttrs, formatMod } from '../dc.js';
import {
  SERVICE_ROLES,
  serviceAutoChance,
  serviceProficiency,
  serviceWaitBonus,
} from '../service-progression.js';

const TABS = Object.freeze([
  ['status', '能力 · 装备'],
  ['skill', '技能'],
  ['job', '营业'],
  ['lore', '背景故事'],
  ['bond', '羁绊'],
]);

function positionLabel(party, id) {
  const index = party.indexOf(id);
  if (index < 0) return '待命席';
  const row = index < 3 ? '前场' : '后场';
  const col = ['左', '中', '右'][index % 3] || '';
  return `${row} · ${col}`;
}

function radarSvg(attrs) {
  const radius = 84;
  const cx = 140;
  const cy = 136;
  const point = (r, index) => {
    const angle = ((index * 60 - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };
  const ring = (fraction) =>
    DC_ATTRIBUTES.map((_, i) => point(radius * fraction, i).join(',')).join(' ');
  const points = DC_ATTRIBUTES.map((attr, i) =>
    point(radius * Math.min(1, (attrs?.[attr.key] || 10) / 20), i),
  );
  const polygon = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return `<svg class="prepare-radar" viewBox="0 0 280 272" role="img" aria-label="六维属性雷达图">
    ${[0.25, 0.5, 0.75, 1]
      .map(
        (f) =>
          `<polygon points="${ring(f)}" fill="${f === 1 ? 'rgba(0,0,0,0.28)' : 'none'}" stroke="rgba(226,192,120,0.3)" stroke-width="${f === 1 ? 1.5 : 1}" />`,
      )
      .join('')}
    ${DC_ATTRIBUTES.map((_, i) => {
      const [x, y] = point(radius, i);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(226,192,120,0.2)" />`;
    }).join('')}
    <polygon points="${polygon}" fill="rgba(231, 194, 120, 0.34)" stroke="#fff1c4" stroke-width="2" stroke-linejoin="round" />
    ${points
      .map(
        ([x, y]) =>
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="#fff" stroke="#e2c078" stroke-width="1.8" />`,
      )
      .join('')}
    ${DC_ATTRIBUTES.map((attr, i) => {
      const [x, y] = point(radius + 25, i);
      const val = attrs[attr.key] ?? 10;
      return `<text x="${x.toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle">
        <tspan font-size="13" fill="#e2c078">${attr.label}</tspan>
        <tspan x="${x.toFixed(1)}" dy="15" font-size="13" font-weight="700" fill="#fff">${val}</tspan>
      </text>`;
    }).join('')}
  </svg>`;
}

const SKILL_PALETTE = Object.freeze({
  普攻: ['#d6d2e2', '#6a6f90', '⚔'],
  入场: ['#9fe0a8', '#3f8a5a', '⚑'],
  主动: ['#8fb8ff', '#3f5fd0', '✦'],
  特技: ['#6cecd6', '#218a7b', '✧'],
  被动: ['#fff1c4', '#c99b4a', '◈'],
  纹章主动: ['#ffb08a', '#d0503a', '⚡'],
  纹章被动: ['#ffd9a8', '#b87630', '♛'],
});

function skillColor(kind) {
  if (kind.startsWith('纹章主动')) return SKILL_PALETTE.纹章主动;
  if (kind.startsWith('纹章被动')) return SKILL_PALETTE.纹章被动;
  if (kind.startsWith('被动')) return SKILL_PALETTE.被动;
  if (kind.startsWith('主动')) return SKILL_PALETTE.主动;
  return SKILL_PALETTE[kind] || SKILL_PALETTE.主动;
}

function skillsMarkup(stats, member, library, skillSubtab = 'native') {
  const learnedIds = restoreLearnedSkills(library?.learnedSkills);
  const learnedSet = new Set(learnedIds);
  const equippedSlots = restoreEquippedSkills(member.equippedSkills, learnedSet);
  const markName = stats.mechanicMark?.name || '标记';
  const combatId = stats.id || member.id;
  const attack = ability(combatId, 'attack', { [combatId]: stats });
  const level = stats.level || 1;
  const emblem = member.emblemId ? EMBLEMS[member.emblemId] : null;

  const baseCards = [];
  baseCards.push({
    kind: '普攻',
    name: member.setting?.attack?.name || '基础攻击',
    cost: '1 AP',
    damageType: resolveBasicAttackType(stats),
    text: finalSkillText(attack, markName),
  });
  if (stats.entrySkill) {
    baseCards.push({
      kind: '入场',
      name: stats.entrySkill.name || member.setting?.entrySkill?.name || '入场技',
      cost: '换入前场',
      damageType: inferDamageType(stats.entrySkill, stats) || SUPPORT_TYPE,
      text: stats.entrySkill.text || finalSkillText(stats.entrySkill, markName),
    });
  }

  const nativeCards = [];
  (stats.skills || []).forEach((skill, idx) => {
    if (isUniversalSkill(skill)) return;
    const isPassive = Boolean(skill.passive);
    nativeCards.push({
      kind: isPassive ? `被动 · 固有${idx + 1}` : `主动 · 固有${idx + 1}`,
      name: skill.name || member.setting?.skills?.[idx]?.name || `技能 ${idx + 1}`,
      cost: isPassive
        ? '常驻/触发'
        : `${skill.ap || 1} AP${skill.mp ? ` · ${skill.mp} SP` : ''}${skill.hp ? ` · ${skill.hp} HP` : ''}`,
      damageType: isPassive ? SUPPORT_TYPE : inferDamageType(skill, stats) || SUPPORT_TYPE,
      text: isPassive
        ? skill.text || finalPassiveText(skill)
        : skill.text || finalSkillText(skill, markName),
    });
  });

  // Future progression slots preview (UI-first placeholders matching FE-style kit layout)
  const unlockPreviews = [
    { reqLv: 20, label: 'Lv.20 精锐觉醒', hint: '升阶解锁 · 固有技强化 / 额外技能位（敬请期待）' },
    { reqLv: 40, label: 'Lv.40 超凡奥义', hint: '升阶解锁 · 角色本体进阶技（敬请期待）' },
  ];

  const emblemCards = [];
  if (emblem?.emblem) {
    emblemCards.push({
      kind: '纹章被动',
      name: `${emblem.emblem.title} · ${emblem.emblem.name}`,
      cost: '纹章戒指',
      damageType: SUPPORT_TYPE,
      text: emblem.emblem.text || '',
    });
  }
  if (emblem?.skill) {
    emblemCards.push({
      kind: '纹章主动',
      name: emblem.skill.name || '纹章奥义',
      cost: `${emblem.skill.ap || 1} AP${emblem.skill.mp ? ` · ${emblem.skill.mp} SP` : ''}`,
      damageType: inferDamageType(emblem.skill, stats) || SUPPORT_TYPE,
      text: emblem.skill.text || finalSkillText(emblem.skill, markName),
    });
  }

  const renderCard = (card, i) => {
    const [k1] = skillColor(card.kind);
    const typeMeta = damageTypeMeta(card.damageType);
    return `<article class="fe-skill-card" style="--k1:${k1};--i:${i}">
      <div
        class="pp-skill-ico is-dmg-emblem"
        style="--dmg-color:${typeMeta.color};--dmg-glow:${typeMeta.glow}"
        title="${escapeText(typeMeta.name)}"
      >
        ${damageTypeIcon(card.damageType, { size: 22 })}
      </div>
      <div class="fe-skill-body">
        <div class="pp-skill-top"><u>${escapeText(card.kind)}</u><small>${escapeText(card.cost)}</small></div>
        <strong>${escapeText(card.name)}</strong>
        <p>${escapeText(card.text)}</p>
      </div>
    </article>`;
  };

  // Universal slots: 2 active + 2 future locked expansion slots
  const universalSlotsHtml = [0, 1, 2, 3]
    .map((slot) => {
      if (slot >= 2) {
        const req = slot === 2 ? 'Lv.20 突破' : 'Lv.40 突破';
        return `<div class="fe-equip-slot is-locked" title="后续版本随阶位突破开放更多特技槽">
          <div class="fe-slot-head">
            <span class="fe-slot-index">特技槽 ${slot + 1}</span>
            <span class="fe-slot-lock">${req}开放</span>
          </div>
          <div class="fe-slot-empty">未解锁扩展槽位</div>
        </div>`;
      }
      const currentId = equippedSlots[slot] || '';
      const blueprint = currentId ? LEARNABLE_SKILL_MAP[currentId] : null;
      const dmgType = blueprint?.damageType || SUPPORT_TYPE;
      const typeMeta = damageTypeMeta(dmgType);
      const summaryText = blueprint
        ? `${blueprint.ap || 1} AP${blueprint.mp ? ` · ${blueprint.mp} SP` : ''}${blueprint.hp ? ` · ${blueprint.hp} HP` : ''} · ${blueprint.summary || ''}`
        : '点击从已研习特技库中装配（公会「战技研习台」可解锁更多）';
      return `<label class="fe-equip-slot ${blueprint ? 'is-equipped' : 'is-empty'}" role="button" tabindex="0">
        <div class="fe-slot-top">
          <div
            class="pp-skill-ico is-dmg-emblem fe-slot-ico"
            style="--dmg-color:${typeMeta.color};--dmg-glow:${typeMeta.glow}"
          >
            ${damageTypeIcon(dmgType, { size: 20 })}
          </div>
          <div class="fe-slot-meta">
            <div class="fe-slot-head">
              <span class="fe-slot-index">特技槽 ${slot + 1}</span>
              <span class="fe-slot-action">更换 ▾</span>
            </div>
            <strong class="fe-slot-name">${escapeText(blueprint ? blueprint.name : '未配装特技')}</strong>
          </div>
        </div>
        <p class="fe-slot-desc">${escapeText(summaryText)}</p>
        <select
          data-universal-skill-character="${escapeText(member.id)}"
          data-universal-skill-slot="${slot}"
          tabindex="-1"
          aria-hidden="true"
          aria-label="特技槽 ${slot + 1}"
        >
          <option value="">— 卸下当前特技 —</option>
          ${learnedIds
            .map((id) => {
              const bp = LEARNABLE_SKILL_MAP[id];
              if (!bp) return '';
              const typeTag = DAMAGE_TYPES[bp.damageType]?.short || '技';
              return `<option value="${escapeText(id)}" ${id === currentId ? 'selected' : ''}>[${escapeText(typeTag)}] ${escapeText(bp.name)}（${bp.mp ? `${bp.mp}SP` : `${bp.hp || 0}HP`}）</option>`;
            })
            .join('')}
        </select>
      </label>`;
    })
    .join('');

  const resolvedSkillTab = ['native', 'universal', 'base'].includes(skillSubtab)
    ? skillSubtab
    : 'native';

  return html`<div class="fe-skill-board" data-mobile-skill-subtab="${resolvedSkillTab}">
    <div class="prepare-mobile-subtabs" role="tablist" aria-label="技能分类">
      <button
        type="button"
        role="tab"
        data-mobile-skill-subtab="native"
        aria-selected="${resolvedSkillTab === 'native'}"
        class="${resolvedSkillTab === 'native' ? 'on' : ''}"
      >
        固有技能
      </button>
      <button
        type="button"
        role="tab"
        data-mobile-skill-subtab="universal"
        aria-selected="${resolvedSkillTab === 'universal'}"
        class="${resolvedSkillTab === 'universal' ? 'on' : ''}"
      >
        通用特技
      </button>
      <button
        type="button"
        role="tab"
        data-mobile-skill-subtab="base"
        aria-selected="${resolvedSkillTab === 'base'}"
        class="${resolvedSkillTab === 'base' ? 'on' : ''}"
      >
        基础与纹章
      </button>
    </div>
    <section class="fe-class-banner">
      <div class="fe-class-badge" aria-hidden="true">♛</div>
      <div class="fe-class-info">
        <div class="fe-class-kicker">CLASS &amp; PROMOTION · 职业与转职</div>
        <div class="fe-class-title">
          <strong>${escapeText(member.setting?.profession?.name || '本源旅者')}</strong>
          <span>Lv.${level} · 基础阶位</span>
        </div>
        <small>转职系统筹备中 · 未来可在此切换职业、继承跨职特技与六维专精</small>
      </div>
      <button type="button" class="fe-class-btn" disabled title="转职系统机制设计中">
        转职 · 筹备中
      </button>
    </section>

    <section class="fe-skill-section" data-skill-group="universal">
      <header class="fe-section-head">
        <strong>通用特技装配</strong>
        <small>已研习 ${learnedIds.length}/${LEARNABLE_SKILLS.length} · 点击槽位直接切换</small>
      </header>
      <div class="fe-slots-grid">${universalSlotsHtml}</div>
    </section>

    <section class="fe-skill-section" data-skill-group="native">
      <header class="fe-section-head">
        <strong>角色固有技 · 升级解锁</strong>
        <small>含角色本源招式与高阶觉醒技能位</small>
      </header>
      <div class="fe-cards-grid">
        ${nativeCards.map((c, i) => renderCard(c, i)).join('')}
        ${unlockPreviews
          .map(
            (slot) => `<article class="fe-skill-card is-locked-preview">
              <div class="fe-lock-ico" aria-hidden="true">🔒</div>
              <div class="fe-skill-body">
                <div class="pp-skill-top"><u>待解锁</u><small>${escapeText(slot.reqLv <= level ? '筹备中' : `Lv.${slot.reqLv}`)}</small></div>
                <strong>${escapeText(slot.label)}</strong>
                <p>${escapeText(slot.hint)}</p>
              </div>
            </article>`,
          )
          .join('')}
      </div>
    </section>

    <section class="fe-skill-section" data-skill-group="base">
      <header class="fe-section-head">
        <strong>基础战斗动作${emblemCards.length ? ' &amp; 纹章结合' : ''}</strong>
        <small>普攻、换入技${emblemCards.length ? '与当前佩戴纹章奥义' : ''}</small>
      </header>
      <div class="fe-cards-grid">
        ${[...baseCards, ...emblemCards].map((c, i) => renderCard(c, i)).join('')}
      </div>
    </section>
  </div>`;
}

function loreMarkup(member) {
  const raw = String(member.setting?.worldbook || '').trim();
  const paragraphs = raw
    ? raw
        .split(/\n{2,}/u)
        .map((line) => line.trim())
        .filter(Boolean)
    : ['暂无人物背景记录。'];
  return html`<article class="prepare-lore-card">
    <header>
      <strong>${escapeText(member.setting?.name || '')}</strong>
    </header>
    <div class="prepare-lore-body">
      ${paragraphs.map((p) => `<p>${escapeText(p)}</p>`).join('')}
    </div>
  </article>`;
}

function serviceRank(p) {
  return p >= 80 ? 'S' : p >= 60 ? 'A' : p >= 40 ? 'B' : p >= 20 ? 'C' : 'D';
}

/** Sync the mobile formation-expand toggle label and ARIA state with `#party-panel`. */
export function syncLeftExpandControl(
  panel = typeof document !== 'undefined' ? document.querySelector('#party-panel') : null,
) {
  if (!panel) return;
  const expanded = panel.classList.contains('left-expanded');
  const button = panel.querySelector('#prepare-expand-left');
  if (!button) return;
  button.textContent = expanded ? '收起编队' : '放大编队';
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

/** Collapse the expanded left formation panel and reset scroll offset. */
export function resetLeftExpand(
  panel = typeof document !== 'undefined' ? document.querySelector('#party-panel') : null,
) {
  if (!panel) return;
  panel.classList.remove('left-expanded');
  panel.dataset.mobileView = 'overview';
  const col = panel.querySelector('.prepare-formation-col');
  if (col) col.scrollTop = 0;
  syncLeftExpandControl(panel);
}

/** Ensure `#prepare-expand-left` exists in `.prepare-formation-col` and cleans up on close/confirm. */
export function ensureLeftExpandControl() {
  if (typeof document === 'undefined') return;
  const panel = document.querySelector('#party-panel');
  const head = panel?.querySelector('.prepare-formation-col > .prepare-col-head');
  if (!panel || !head) return;
  let button = head.querySelector('#prepare-expand-left');
  if (!button) {
    button = document.createElement('button');
    button.id = 'prepare-expand-left';
    button.type = 'button';
    button.className = 'prepare-expand-btn';
    button.setAttribute('aria-controls', 'prepare-slots prepare-pool');
    head.append(button);
    button.addEventListener('click', () => {
      const next = !panel.classList.contains('left-expanded');
      panel.classList.toggle('left-expanded', next);
      const col = panel.querySelector('.prepare-formation-col');
      if (col) col.scrollTop = 0;
      syncLeftExpandControl(panel);
    });
  }
  if (!panel.dataset.leftExpandBound) {
    panel.dataset.leftExpandBound = 'true';
    panel.addEventListener('close', () => resetLeftExpand(panel));
    panel.querySelector('#prepare-close')?.addEventListener('click', () => resetLeftExpand(panel));
    panel.querySelector('#prepare-done')?.addEventListener('click', () => resetLeftExpand(panel));
  }
  syncLeftExpandControl(panel);
}

function bondPanelMarkup(library, inspected) {
  const stories = unlockedBondStories(library, inspected.id);
  const rows = library.characters
    .filter((member) => member.id !== inspected.id)
    .map((member) => {
      const relation = relationshipBetween(library, inspected.id, member.id);
      const points = Number.isSafeInteger(relation.affection) ? relation.affection : 0;
      if (points <= 0) return '';
      const rank = affectionRank(points);
      const tier = bondTier(rank.level);
      const next =
        rank.level < 1
          ? { name: 'C', level: 1 }
          : rank.level < 3
            ? { name: 'B', level: 3 }
            : rank.level < 5
              ? { name: 'A', level: 5 }
              : null;
      const nextThreshold = next
        ? Array.from({ length: next.level }, (_, index) => affectionThreshold(index)).reduce(
            (sum, value) => sum + value,
            0,
          )
        : null;
      const progress = next ? Math.min(100, Math.round((points / nextThreshold) * 100)) : 100;
      const meter =
        '<div class="prepare-bond-track" role="progressbar" aria-label="与' +
        escapeText(member.setting.name) +
        '的好感进度" aria-valuenow="' +
        points +
        '" aria-valuemin="0" aria-valuemax="' +
        (nextThreshold ?? points) +
        '"><i style="width:' +
        progress +
        '%"></i></div>';
      const pairStories = stories.filter((entry) => entry.pair.includes(member.id));
      const readyStories = pairStories.filter(
        (entry) => rank.level >= { C: 1, B: 3, A: 5 }[entry.tier],
      );
      const button = readyStories.length
        ? readyStories
            .map(
              (entry) =>
                '<button type="button" data-bond-story="' +
                escapeText(entry.id) +
                '"' +
                (entry.read !== true ? ' data-bond-ready="true"' : '') +
                '>' +
                (entry.read ? '回顾' : '观看') +
                ' · ' +
                escapeText(entry.tier) +
                ' · ' +
                escapeText(entry.title) +
                '</button>',
            )
            .join('')
        : pairStories.length
          ? '<small>羁绊已收录，尚未解锁</small>'
          : '';
      return (
        '<article class="prepare-bond-row"><div class="prepare-bond-person"><strong>♥ ' +
        escapeText(member.setting.name) +
        '</strong><span>' +
        points +
        ' · ' +
        (tier || '未解锁') +
        (next ? ' · 下一级 ' + next.name : ' · 已达最高级') +
        '</span></div>' +
        meter +
        '<small>' +
        (next ? points + ' / ' + nextThreshold : '羁绊已完整') +
        '</small>' +
        button +
        '</article>'
      );
    })
    .filter(Boolean);
  return rows.length
    ? '<div class="prepare-bond-list">' + rows.join('') + '</div>'
    : '<p class="prepare-bond-empty">同行者之间的羁绊会在共同旅途后逐渐显现。</p>';
}

/** Render center showcase & right-side character inspector inside `#prepare-detail`. */
export function prepDetailMarkup(library, inspected, activeTab = 'status', options = {}) {
  ensureLeftExpandControl();
  const tab = TABS.some(([key]) => key === activeTab) ? activeTab : 'status';
  const statusSubtab = options.statusSubtab === 'stats' ? 'stats' : 'equip';
  const skillSubtab = ['native', 'universal', 'base'].includes(options.skillSubtab)
    ? options.skillSubtab
    : 'native';
  const stats = compileCharacterCombat(inspected, equippedDefinitions(library, inspected));
  const limits = battleResourceLimits(stats);
  const dcStats = effectiveDcAttrs(library, inspected);
  const rel = relationship(library, inspected.id);
  const rank = affectionRank(rel.affection);
  const tone = inspected.combat?.color || '#5b8def';
  const enMark = String(inspected.combat?.id || inspected.id || 'HERO')
    .replace(/^official-/i, '')
    .toUpperCase()
    .slice(0, 10);
  const bestAttr = [...DC_ATTRIBUTES]
    .map((a) => ({ ...a, mod: dcStats.mods[a.key]?.mod ?? attrFallbackMod(dcStats.base[a.key]) }))
    .sort((a, b) => b.mod - a.mod)[0];
  const serviceRows = Object.entries(SERVICE_ROLES)
    .map(([id, name]) => {
      const level = serviceProficiency(library.daily.serviceGrowth, inspected.id, id);
      return `<tr><th>${escapeText(name)}</th><td><span class="prepare-prof-num">${level}</span><div class="prepare-prof-bar"><i style="width:${Math.min(100, level)}%"></i></div><u class="prepare-prof-grade">${serviceRank(level)}</u></td><td>+${serviceWaitBonus(level)} 秒</td><td>${serviceAutoChance(level)}%</td></tr>`;
    })
    .join('');
  const loadout = preparationLoadoutSummary(library, inspected);
  const inspectedBondReady = hasUnreadBondStories(library, inspected.id);

  return html`<section class="prepare-mobile-subbar">
      <nav class="prepare-mobile-roster" aria-label="切换角色">
        ${library.characters
          .map(
            (member) =>
              `<button type="button" data-mobile-hero-switch="${escapeText(member.id)}" aria-pressed="${member.id === inspected.id}"${hasUnreadBondStories(library, member.id) ? ' data-bond-ready="true"' : ''}><img src="${portraitUrl(member.combat)}" alt="" /><span>${escapeText(member.setting.name)}</span></button>`,
          )
          .join('')}
      </nav>
    </section>
    <section class="prepare-stage-col" style="--c:${escapeText(tone)}">
      <div class="pp-show-bg" aria-hidden="true"></div>
      <svg
        class="prepare-sigil"
        viewBox="0 0 540 540"
        fill="none"
        stroke="currentColor"
        aria-hidden="true"
      >
        <circle cx="270" cy="270" r="262" stroke-width="1.5" />
        <circle cx="270" cy="270" r="246" stroke-width="1" stroke-dasharray="3 12" />
        <circle cx="270" cy="270" r="190" stroke-width="1" />
        <polygon points="270,24 483,393 57,393" stroke-width="1" />
        <polygon points="270,516 57,147 483,147" stroke-width="1" />
      </svg>
      <div class="pp-en" aria-hidden="true">${escapeText(enMark)}</div>
      <span class="prepare-pos-badge"
        >${escapeText(positionLabel(library.party, inspected.id))}</span
      >
      <span class="prepare-lv-badge"
        ><span><small>LV</small>${stats.level}</span></span
      >
      <section class="prepare-portrait">
        <img
          src="${portraitUrl(inspected.combat)}"
          alt="${escapeText(inspected.setting.name)}的立绘"
        />
        <div class="prepare-stage-plate">
          <div class="prepare-stage-head">
            <h2 id="prepare-character-title">${escapeText(inspected.setting.name)}</h2>
            <span class="prepare-mobile-pos"
              >${escapeText(positionLabel(library.party, inspected.id))}</span
            >
          </div>
          ${
            inspected.id === library.campaign?.protagonistId
              ? `<p class="prepare-protagonist-core">★ 万象酒馆之主 · 契约核心</p>`
              : `<p class="prepare-affection">♥ ${escapeText(affectionLabel(rel.affection))}</p>
          <div class="prepare-aff-bar"><i style="width:${Math.min(100, Math.round((rank.progress / (rank.required || 100)) * 100))}%"></i></div>`
          }
          <details class="prepare-portrait-tools">
            <summary>更换立绘</summary>
            <div>
              <button type="button" data-edit-portrait="${inspected.id}">自定义卡面 / 立绘</button>
              <button type="button" data-portrait-url="${inspected.id}">图床链接</button>
              <button type="button" data-reset-portrait="${inspected.id}">恢复默认</button>
            </div>
          </details>
        </div>
      </section>
    </section>
    <section class="prepare-inspector-col" style="--c:${escapeText(tone)}">
      <dl class="prepare-stat-grid">
        ${[
          ['等级', stats.level, '', '♛'],
          ['生命', limits.hp, 'hp', '♥'],
          ['法力', limits.mp, 'mp', '💧'],
          ['攻击力', stats.attack, '', '⚔'],
          ['行动', stats.limit, '', '⚡'],
        ]
          .map(
            ([label, value, cls, bg]) =>
              `<div class="${cls}"><dt>${label}</dt><dd>${value ?? '—'}</dd><span class="pp-stat-bg" aria-hidden="true">${bg}</span></div>`,
          )
          .join('')}
      </dl>
      <div class="prepare-mobile-overview">
        <div class="prepare-mobile-loadout">
          <button
            type="button"
            class="prepare-mobile-emblem"
            data-mobile-inspect="status"
            data-mobile-status-target="equip"
          >
            <span>纹章</span><strong>${escapeText(loadout.emblemName)}</strong>
          </button>
          ${loadout.slots
            .map(
              (item) =>
                `<button type="button" class="prepare-mobile-gear" data-quality="${item.qualityKey}" data-mobile-inspect="status" data-mobile-status-target="equip"><span>${escapeText(item.icon)} ${escapeText(item.label)}</span><strong>${escapeText(item.name)}</strong></button>`,
            )
            .join('')}
        </div>
        ${loadout.mealBonus ? `<p class="prepare-mobile-meal">参战补给 · ${escapeText(loadout.mealBonus)}</p>` : ''}
        <div class="prepare-mobile-actions" aria-label="角色详情">
          <button type="button" data-mobile-inspect="status" data-mobile-status-target="stats">
            属性
          </button>
          <button type="button" data-mobile-inspect="skill">技能</button>
          <button type="button" data-mobile-inspect="job">营业</button>
          <button type="button" data-mobile-inspect="lore">背景</button>
          <button
            type="button"
            data-mobile-inspect="bond"
            ${inspectedBondReady ? 'data-bond-ready="true"' : ''}
          >
            羁绊
          </button>
        </div>
      </div>
      <nav class="prepare-tabs" role="tablist" aria-label="角色详情分页">
        ${TABS.map(
          ([key, label]) =>
            `<button type="button" role="tab" data-prepare-tab="${key}" aria-selected="${key === tab}" class="${key === tab ? 'on' : ''}"${key === 'bond' && inspectedBondReady ? ' data-bond-ready="true"' : ''}>${label}</button>`,
        ).join('')}
      </nav>
      <div class="prepare-tabpanels">
        <div
          class="prepare-tabpanel"
          role="tabpanel"
          data-prepare-panel="bond"
          ${tab !== 'bond' ? 'hidden' : ''}
        >
          ${bondPanelMarkup(library, inspected)}
        </div>
        <div
          class="prepare-tabpanel"
          role="tabpanel"
          data-prepare-panel="status"
          ${tab !== 'status' ? 'hidden' : ''}
        >
          <div class="prepare-mobile-subtabs" role="tablist" aria-label="能力与装备视图">
            <button
              type="button"
              role="tab"
              data-mobile-status-subtab="equip"
              aria-selected="${statusSubtab === 'equip'}"
              class="${statusSubtab === 'equip' ? 'on' : ''}"
            >
              装备与宝珠
            </button>
            <button
              type="button"
              role="tab"
              data-mobile-status-subtab="stats"
              aria-selected="${statusSubtab === 'stats'}"
              class="${statusSubtab === 'stats' ? 'on' : ''}"
            >
              六维与技能点
            </button>
          </div>
          <div class="prepare-status-split" data-mobile-status-subtab="${statusSubtab}">
            <div class="prepare-dc-pane">
              <div class="prepare-subhead">六维属性 <span>2D6 检定修正</span></div>
              ${radarSvg(dcStats.base)}
              <div class="prepare-attr-pills">
                ${DC_ATTRIBUTES.map((attr) => {
                  const mod = dcStats.mods[attr.key]?.mod ?? 0;
                  const gemBonus = dcStats.mods[attr.key]?.gemBonus ?? 0;
                  return `<div class="prepare-attr-pill" title="${attr.label} 检定修正 ${formatMod(mod)}${gemBonus ? `（含宝石+${gemBonus}）` : ''}">
                    <i>${attr.label.slice(0, 1)}</i>
                    <div><b>${dcStats.base[attr.key]}</b><span class="${mod < 0 ? 'neg' : ''}">${formatMod(mod)}</span></div>
                  </div>`;
                }).join('')}
              </div>
              <div class="prepare-best-check">
                <div>
                  <small>擅长检定</small><b>${bestAttr.label} ${formatMod(bestAttr.mod)}</b>
                </div>
                ${[6, 8, 10]
                  .map(
                    (dc) =>
                      `<span>难度 ${dc} <u>${dcSuccessProbability(bestAttr.mod, dc)}%</u></span>`,
                  )
                  .join('')}
              </div>
              ${preparationEquipmentSkills(library, inspected)}
            </div>
            <div class="prepare-equip-pane">${preparationEquipment(library, inspected)}</div>
          </div>
        </div>
        <div
          class="prepare-tabpanel"
          role="tabpanel"
          data-prepare-panel="skill"
          ${tab !== 'skill' ? 'hidden' : ''}
        >
          ${skillsMarkup(stats, inspected, library, skillSubtab)}
        </div>
        <div
          class="prepare-tabpanel"
          role="tabpanel"
          data-prepare-panel="job"
          ${tab !== 'job' ? 'hidden' : ''}
        >
          <div class="prepare-service">
            <div class="prepare-subhead">营业能力 <span>INN SERVICE</span></div>
            <table class="prepare-service-table">
              <thead>
                <tr>
                  <th>岗位</th>
                  <th>熟练度</th>
                  <th>等候</th>
                  <th>自动</th>
                </tr>
              </thead>
              <tbody>
                ${serviceRows}
              </tbody>
            </table>
          </div>
        </div>
        <div
          class="prepare-tabpanel"
          role="tabpanel"
          data-prepare-panel="lore"
          ${tab !== 'lore' ? 'hidden' : ''}
        >
          ${loreMarkup(inspected)}
        </div>
      </div>
    </section>`;
}

function attrFallbackMod(score = 10) {
  return Math.floor((score - 10) / 2);
}
