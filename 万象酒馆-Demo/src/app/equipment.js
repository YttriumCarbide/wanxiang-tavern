import { resourceText } from '../resource-text.js';
import { foodBonusText } from '../content/dining.js';
import { equipmentBaseStatsText, equipmentDescription } from '../skill-text.js';
import { equipmentArt } from './equipment-art.js';
import {
  decorationIconSvg,
  describeEquipmentSkillLevel,
  equipmentSkillBadge,
  socketSlotIconSvg,
} from './equipment-icons.js';
import { createEquipmentPicker } from './equipment-picker.js';
import { createEquipmentFeedback } from './equipment-feedback.js';
import { createBlacksmith } from './blacksmith.js';
import { EMBLEMS, equipEmblem } from '../emblems.js';
import { equipUniversalSkill } from '../learnable-skills.js';
import { emblemIconSvg, emblemVisual } from './emblem-icons.js';
import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_QUALITIES,
  EQUIPMENT_SLOT_ORDER,
  EQUIPMENT_STATS,
  buyEquipment,
  clampEquipmentLevel,
  deleteEquipmentPlan,
  dismantleEquipment,
  dismantleEther,
  equip,
  equippedDefinitions,
  equipmentInstanceView,
  favoriteEquipment,
  hasLegacyCategorizedEquipment,
  resolveEquipmentQuality,
  resolveEquipmentTemplate,
  rollVoucherEquipmentSpec,
  instantiateEquipmentFromDescriptor,
  socketDecoration,
  unsocketDecoration,
} from '../equipment.js';
import { ITEMS } from '../content/items.js';
import { DECORATION_POOL } from '../content/decorations.js';
import { compileCharacterEquipmentSkills } from '../content/equipment-skills.js';
import { html } from '../shared/html.js';
import { escapeText } from '../ui.js';

export { equipmentDescription };

function resolveInstanceView(template, instance, library) {
  const view = equipmentInstanceView(template, instance);
  if (!view) return null;
  const decorations = new Map(
    (library?.equipment?.decorations || []).map((entry) => [entry.id, entry]),
  );
  view.socketedDecorations = (view.socketedDecorationIds || view.socketed || []).map(
    (id, index) => {
      const decoration = decorations.get(id);
      const definition = DECORATION_POOL.find((entry) => entry.id === decoration?.decorationId);
      return definition
        ? { skillId: definition.skillId, points: definition.points }
        : instance?.socketedDecorations?.[index] || null;
    },
  );
  return view;
}

const forgeIcons = {
  settings:
    '<path d="M10 2h4l.7 2.6 2 .9 2.4-1 2 3.5-1.8 1.8v2.4l1.8 1.8-2 3.5-2.4-1-2 .9L14 20h-4l-.7-2.6-2-.9-2.4 1-2-3.5 1.8-1.8V9.8L2.9 8l2-3.5 2.4 1 2-.9z"/><circle cx="12" cy="11" r="3"/>',
  favorite: '<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/>',
  delete: '<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
};

function forgeIcon(name) {
  return html`<svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${forgeIcons[name]}
  </svg>`;
}

function badgesHtml({ qualityKey, qualityName, level, levelLabel = 'Lv.' }) {
  return html`<div class="forge-badges">
    <span class="quality-pill" data-quality="${qualityKey}">${escapeText(qualityName)}</span>
    <span class="level-pill">${escapeText(levelLabel)}${level}</span>
  </div>`;
}

function statRangeBarsHtml(stats = {}, statRanges = {}) {
  const entries = Object.entries(statRanges || {}).filter(([, range]) => Array.isArray(range));
  if (!entries.length) return '';
  return html`<ul class="forge-stat-ranges">
    ${entries
      .map(([key, [min, max]]) => {
        const value = Number(stats[key]) || min;
        const pct =
          max > min
            ? Math.max(8, Math.min(100, Math.round(((value - min) / (max - min)) * 100)))
            : 100;
        const label = resourceText(EQUIPMENT_STATS[key] || key);
        return html`<li>
          <div class="stat-range-head">
            <span>${escapeText(label)}</span>
            <strong>+${value}</strong>
            <small>${min}~${max}</small>
          </div>
          <div class="stat-range-track"><span style="width:${pct}%"></span></div>
        </li>`;
      })
      .join('')}
  </ul>`;
}

function forgeDismantleActions(template, library, busy) {
  const equipped = new Set(library.characters.flatMap((member) => member.equipment || []));
  const instances = library.equipment.owned.filter((item) => item.templateId === template.id);
  if (!instances.length) return '';
  const available = instances.filter((item) => !equipped.has(item.id));
  const options = available.map((item) => {
    const quality = resolveEquipmentQuality(item.quality, template.price);
    return html`<option value="${escapeText(item.id)}">
      #${instances.indexOf(item) + 1} · Lv.${item.level} ${EQUIPMENT_QUALITIES[quality].name}
    </option>`;
  });
  return html`<div class="forge-dismantle">
    <select
      data-dismantle-choice
      aria-label="分解哪一件装备"
      ${busy || !options.length ? 'disabled' : ''}
    >
      ${options.join('') || '<option value="">均在穿戴</option>'}
    </select>
    <button type="button" data-dismantle-instance ${busy || !options.length ? 'disabled' : ''}>
      分解
    </button>
  </div>`;
}

export function preparationLoadoutSummary(library, member) {
  const emblem = EMBLEMS[member.emblemId]?.emblem;
  const pendingMeal = library.dining?.pending?.[member.id]?.bonus;
  const owned = library.equipment?.owned || [];
  const slots = EQUIPMENT_SLOT_ORDER.map((categoryKey, slot) => {
    const category = EQUIPMENT_CATEGORIES[categoryKey];
    const instance = owned.find((item) => item.id === member.equipment?.[slot]);
    const template = resolveEquipmentTemplate(library, instance?.templateId);
    const resolved = resolveInstanceView(template, instance, library);
    return {
      categoryKey,
      icon: category.icon,
      label: category.label,
      name: resolved?.name || '未装备',
      equipped: Boolean(resolved),
      qualityKey: resolved ? resolveEquipmentQuality(resolved.quality, resolved.price) : 'empty',
    };
  });
  return {
    emblemName: emblem ? `${emblem.title} · ${emblem.name}` : '未装备纹章',
    hasEmblem: Boolean(emblem),
    mealBonus: pendingMeal ? foodBonusText(pendingMeal) : '',
    slots,
  };
}

function decorationMount(library, decorationId) {
  for (const item of library.equipment?.owned || []) {
    const index = (item.socketedDecorationIds || item.socketed || []).indexOf(decorationId);
    if (index < 0) continue;
    const template = resolveEquipmentTemplate(library, item.templateId);
    const member = library.characters?.find((entry) => entry.equipment?.includes(item.id));
    return `${member?.setting?.name ? `${member.setting.name} · ` : ''}${template?.name || '装备'} · 孔位 ${index + 1}`;
  }
  return '';
}
function preparationSocketControls(instance, library, socketedIds) {
  const rows = (instance.sockets || []).map((size, socketIndex) => {
    const mountedId = socketedIds[socketIndex] || '';
    const mounted = (library.equipment.decorations || []).find((entry) => entry.id === mountedId);
    const mountedDefinition = DECORATION_POOL.find((entry) => entry.id === mounted?.decorationId);
    const currentName = mountedDefinition?.name || '空孔位';
    const currentSummary = mountedDefinition
      ? describeEquipmentSkillLevel(
          mountedDefinition.skillId,
          mountedDefinition.points || 1,
          clampEquipmentLevel(instance.level || 1),
        ) || mountedDefinition.summary
      : '点击弹窗选择可镶嵌宝珠';
    return (
      '<div class="prepare-socket-row" data-decoration-slot="' +
      socketIndex +
      '" data-equipment-id="' +
      escapeText(instance.id) +
      '" data-socket-size="' +
      size +
      '">' +
      '<button type="button" class="prepare-socket-face" data-decoration-picker aria-haspopup="dialog">' +
      socketSlotIconSvg(size, mountedDefinition) +
      '<span class="prepare-socket-summary"><small>孔位 ' +
      (socketIndex + 1) +
      ' · ' +
      size +
      '级</small><strong data-socket-current>' +
      escapeText(currentName) +
      '</strong><em>' +
      escapeText(currentSummary) +
      '</em></span><span class="prepare-socket-open">' +
      (mountedDefinition ? '更换 / 摘下' : '镶嵌') +
      ' ›</span></button></div>'
    );
  });
  return '<div class="prepare-socket-controls" aria-label="宝珠孔位">' + rows.join('') + '</div>';
}

export function preparationEquipmentSkills(library, member) {
  const skills = compileCharacterEquipmentSkills(
    equippedDefinitions(library, member),
    member.growth?.level || 1,
  );
  return html`<div class="prepare-equipment-skill-progress" aria-label="装备技能点">
    <div class="prepare-subhead">装备技能 <span>EQUIPMENT SKILLS</span></div>
    ${
      skills.length
        ? skills
            .map((skill) => {
              const badge = equipmentSkillBadge(skill, null, {
                className: 'prepare-skill-line',
                scaleLevel: skill.scaleLevel,
              });
              const effect = describeEquipmentSkillLevel(
                skill.skillId,
                skill.activeLevel,
                skill.scaleLevel,
              );
              return `<div class="prepare-skill-entry">${badge}${effect ? `<p class="prepare-skill-effect">${escapeText(effect)}</p>` : ''}</div>`;
            })
            .join('')
        : '<p class="prepare-skill-empty">当前未触发装备技能，穿戴带固有技能的装备或镶嵌宝珠后即可激活。</p>'
    }
  </div>`;
}

function equipmentBlueprintMarks(item, compact = false) {
  const level = clampEquipmentLevel(item.level || 1);
  const grants = (item.skillGrants || []).slice(0, compact ? 2 : 4);
  const skills =
    grants
      .map((grant) => {
        const badge = equipmentSkillBadge(grant.skillId, grant.points, {
          className: compact ? 'forge-skill-chip' : 'forge-skill-row',
          scaleLevel: level,
        });
        if (compact) return badge;
        const effect = describeEquipmentSkillLevel(grant.skillId, grant.points, level);
        return (
          '<div class="forge-skill-entry">' +
          badge +
          (effect ? '<p class="forge-skill-effect">' + escapeText(effect) + '</p>' : '') +
          '</div>'
        );
      })
      .join('') || '<span class="forge-no-skill">无固有技能</span>';
  const sockets =
    (item.sockets || [])
      .map((size) =>
        socketSlotIconSvg(size, null, {
          className: 'forge-socket-mark',
        }),
      )
      .join('') || '<span class="forge-no-socket">无孔位</span>';
  return (
    '<div class="forge-gear-profile' +
    (compact ? ' is-compact' : '') +
    '"><div class="forge-profile-skills"><small>固有技能</small><div>' +
    skills +
    '</div></div>' +
    '<div class="forge-profile-sockets"><small>孔位</small><div>' +
    sockets +
    '</div></div></div>'
  );
}

export function preparationEquipment(library, member) {
  const currentEmblem = EMBLEMS[member.emblemId]?.emblem;
  return html`<section class="equipment-slots">
    <div class="prepare-subhead">
      装备与纹章
      ${
        hasLegacyCategorizedEquipment(library)
          ? '<small class="prepare-gear-note" title="旧装备已自动归类，可在装备兑换台删除旧方案。">旧装已归类</small>'
          : '<span>EQUIPMENT</span>'
      }
    </div>
    ${library.dining?.pending?.[member.id] ? html`<p class="meal-pending-bonus">下一次参战 · ${escapeText(foodBonusText(library.dining.pending[member.id].bonus))}</p>` : ''}
    <label
      class="prepare-emblem-row"
      data-emblem-id="${escapeText(currentEmblem?.id || '')}"
      style="--emblem-c:${emblemVisual(currentEmblem?.id).color}"
      role="button"
      tabindex="0"
      title="${escapeText(resourceText(currentEmblem ? currentEmblem.text : '在各地 Boss 战中获得纹章戒指'))}"
    >
      <div class="pp-ring-ico" aria-hidden="true">
        <span>${emblemIconSvg(currentEmblem?.id)}</span>
      </div>
      <div class="pp-ring-body">
        <small>纹章戒指</small>
        <h4 class="emblem-choice-label">
          ${escapeText(currentEmblem ? `${currentEmblem.title} · ${currentEmblem.name}` : '未装备 · 点击选择')}
        </h4>
        <p>
          ${escapeText(resourceText(currentEmblem ? currentEmblem.text : '在各地 Boss 战中获得纹章戒指'))}
        </p>
      </div>
      <select data-emblem-character="${member.id}" aria-label="装备纹章士">
        <option value="">未装备</option>
        ${(library.emblems || [])
          .map((id) => {
            const item = EMBLEMS[id]?.emblem;
            if (!item) return '';
            return `<option value="${item.id}" ${member.emblemId === item.id ? 'selected' : ''}>${item.title} · ${item.name}</option>`;
          })
          .join('')}
      </select>
    </label>
    <div class="prepare-gear-list">
      ${EQUIPMENT_SLOT_ORDER.map((categoryKey, slot) => {
        const category = EQUIPMENT_CATEGORIES[categoryKey];
        const current = member.equipment?.[slot];
        const instance = library.equipment.owned.find((item) => item.id === current);
        const template = resolveEquipmentTemplate(library, instance?.templateId);
        const resolved = resolveInstanceView(template, instance, library);
        const qualityKey = resolved
          ? resolveEquipmentQuality(resolved.quality, resolved.price)
          : '';
        const qualityName = qualityKey ? EQUIPMENT_QUALITIES[qualityKey].name : '';
        const level = resolved ? clampEquipmentLevel(resolved.level || 1) : 1;
        const baseStats = resolved ? equipmentBaseStatsText(resolved) : '';
        const socketedIds = instance?.socketedDecorationIds || instance?.socketed || [];
        const socketControls =
          instance && categoryKey !== 'gem'
            ? preparationSocketControls(instance, library, socketedIds)
            : '';
        return html`<div class="prepare-gear-entry">
          <div
            class="prepare-gear-row ${resolved ? '' : 'empty'}"
            role="button"
            tabindex="0"
            data-quality="${qualityKey || 'empty'}"
            data-category="${categoryKey}"
            data-tooltip="${escapeText(resolved ? baseStats || `${qualityName}装备` : `点击选择${category.label}`)}"
          >
            <span class="prepare-gear-icon"
              >${resolved ? equipmentArt(resolved, qualityKey) : category.icon}</span
            >
            <span class="prepare-gear-copy">
              <small>槽位 ${slot + 1} · ${category.label}</small>
              <strong
                >${escapeText(resolved ? resolved.name : `— 未装备${category.label} —`)}</strong
              >
              <em
                >${escapeText(
                  resolved
                    ? categoryKey === 'gem'
                      ? [qualityName, baseStats].filter(Boolean).join(' · ')
                      : [`Lv.${level} ${qualityName}`, baseStats].filter(Boolean).join(' · ')
                    : '点击更换 / 装备',
                )}</em
              >
            </span>
            <b>${resolved ? '更换 ›' : '装备 ›'}</b>
            <select
              data-equipment-character="${member.id}"
              data-equipment-slot="${slot}"
              aria-label="${category.label}"
            >
              <option value="">未装备</option>
              ${library.equipment.owned
                .filter((item) => {
                  const tpl = resolveEquipmentTemplate(library, item.templateId);
                  if (!tpl || tpl.category !== categoryKey) return false;
                  if (item.id === current) return true;
                  return (
                    !library.characters.some((entry) => entry.equipment?.includes(item.id)) &&
                    !equippedDefinitions(library, member).some(
                      (equipped) => equipped.id !== current && equipped.name === tpl.name,
                    )
                  );
                })
                .map((item) => {
                  const entry = resolveEquipmentTemplate(library, item.templateId);
                  const view = resolveInstanceView(entry, item, library);
                  const qName = view
                    ? EQUIPMENT_QUALITIES[resolveEquipmentQuality(view.quality, view.price)].name
                    : '';
                  const lv = view ? clampEquipmentLevel(view.level || 1) : 1;
                  return html`<option value="${item.id}" ${item.id === current ? 'selected' : ''}>
                    ${
                      view
                        ? escapeText(
                            categoryKey === 'gem'
                              ? `[${qName}] ${view.name}`
                              : `[Lv.${lv} ${qName}] ${view.name}`,
                          )
                        : '装备'
                    }
                  </option>`;
                })
                .join('')}
            </select>
          </div>
          ${socketControls}
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

export function createEquipment(context) {
  const { session, events } = context;
  const library = () => session.ai.library;
  const panel = document.createElement('dialog');
  panel.id = 'ether-forge';
  panel.innerHTML = html`<header>
      <div class="forge-heading">
        <h2><span>ETHER FORGE ·</span> 以太锻炉</h2>
      </div>
      <div class="forge-wallet">
        <strong id="forge-vouchers"></strong><strong id="forge-ether"></strong>
      </div>
      <button data-forge-close aria-label="关闭装备兑换台">×</button>
    </header>
    <div class="forge-toolbar">
      <button data-forge-drawer="list" aria-expanded="false">装备清单</button>
      <button id="forge-voucher-btn">使用兑换券随机兑换</button>
      <button data-forge-drawer="details" aria-expanded="false">装备详情</button>
    </div>
    <section id="forge-lesson" aria-live="polite" hidden>
      <div>
        <small>伊蒂丝 · 装备指南</small><strong id="forge-lesson-title"></strong>
        <p id="forge-lesson-text"></p>
      </div>
      <button id="forge-lesson-next" class="primary"></button>
      <button id="forge-lesson-skip" type="button">跳过说明</button>
    </section>
    <nav id="forge-category-tabs" class="forge-category-tabs" aria-label="装备分类">
      <button type="button" data-forge-category="all" aria-pressed="true">全部</button>
      ${EQUIPMENT_SLOT_ORDER.map((categoryKey) => {
        const category = EQUIPMENT_CATEGORIES[categoryKey];
        return html`<button type="button" data-forge-category="${categoryKey}" aria-pressed="false">
          ${escapeText(category.label)}
        </button>`;
      }).join('')}
    </nav>
    <div class="forge-layout">
      <nav id="forge-list" aria-label="可兑换装备清单"></nav>
      <aside id="forge-catalog" aria-label="装备详情">
        <div id="forge-catalog-content"></div>
        <footer class="forge-casting-actions">
          <button type="button" id="forge-redeem" hidden></button>
        </footer>
      </aside>
    </div>
    <p id="forge-status" role="status"></p>`;
  document.body.append(panel);
  if (document.documentElement.dataset.gameLayout === 'mobile') {
    const header = panel.querySelector('header');
    header.insertBefore(
      panel.querySelector('#forge-voucher-btn'),
      header.querySelector('.forge-wallet'),
    );
  }
  const picker = createEquipmentPicker(context, equipmentBaseStatsText);
  const feedback = createEquipmentFeedback(panel, events);
  const blacksmith = createBlacksmith(context, commitEquipment, refresh);
  const bag = document.createElement('details');
  bag.id = 'prepare-bag';
  bag.hidden = true;
  bag.innerHTML = '<summary>查看背包</summary><div></div>';
  document.querySelector('#party-panel > footer').prepend(bag);
  let lessonStage = 0;
  let exchangeCategory = 'all';
  let selected = null;
  let teaching = false;
  let exchangeOnly = false;
  let confirming = false;
  let commitPending = false;
  let forgeTouch = null;
  let suppressForgeClickUntil = 0;
  const forgeList = panel.querySelector('#forge-list');
  function setForgeDrawer(view) {
    if (document.documentElement.dataset.gameLayout === 'mobile') {
      delete panel.dataset.drawer;
      return;
    }
    panel.dataset.drawer = window.matchMedia('(max-width: 1023px)').matches ? view : '';
  }

  events.on(
    forgeList,
    'touchstart',
    (event) => {
      if (event.touches.length !== 1) {
        forgeTouch = null;
        return;
      }
      suppressForgeClickUntil = 0;
      const y = event.touches[0].clientY;
      forgeTouch = { startY: y, lastY: y, moved: false };
    },
    { passive: true },
  );
  events.on(
    forgeList,
    'touchmove',
    (event) => {
      if (!forgeTouch || event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      if (!forgeTouch.moved && Math.abs(y - forgeTouch.startY) < 4) return;
      forgeTouch.moved = true;
      forgeList.scrollTop += forgeTouch.lastY - y;
      forgeTouch.lastY = y;
      if (event.cancelable) event.preventDefault();
    },
    { passive: false },
  );
  events.on(
    forgeList,
    'touchend',
    () => {
      if (forgeTouch?.moved) suppressForgeClickUntil = performance.now() + 350;
      forgeTouch = null;
    },
    { passive: true },
  );
  events.on(
    forgeList,
    'touchcancel',
    () => {
      forgeTouch = null;
    },
    { passive: true },
  );
  events.on(
    forgeList,
    'click',
    (event) => {
      if (performance.now() > suppressForgeClickUntil) return;
      suppressForgeClickUntil = 0;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );

  function explainForge() {
    const lesson = panel.querySelector('#forge-lesson');
    lesson.hidden = !teaching;
    panel
      .querySelectorAll('.tutorial-focus')
      .forEach((target) => target.classList.remove('tutorial-focus'));
    if (!teaching) return;
    const steps = [
      ['认识兑换台', '以太和兑换券都能直接换取已入库装备；兑换券也可按本地规则生成成品装备。'],
      [
        '认识装备与宝珠',
        '武器、护甲、挂坠由基础数值、自带技能和宝珠孔位构成；第 4 槽宝石只强化探索 DC 检定，和装备构筑分开。',
      ],
      [
        '认识铁匠铺',
        '铁匠铺提供稳定升级、保留装备主体并局部调整属性、技能与孔位的重铸，以及出售。重铸会先展示新旧对比，确认后替换。',
      ],
    ];
    const [title, description] = steps[lessonStage];
    panel.querySelector('#forge-lesson-title').textContent = title;
    panel.querySelector('#forge-lesson-text').textContent = description;
    panel.querySelector('#forge-lesson-next').textContent =
      lessonStage < steps.length - 1 ? '下一项 →' : '明白了';
    if (lessonStage === 0)
      panel.querySelector('#forge-voucher-btn').classList.add('tutorial-focus');
  }
  events.on(panel.querySelector('#forge-lesson-next'), 'click', () => {
    if (!teaching) return;
    if (lessonStage < 2) {
      lessonStage += 1;
      refresh();
      return;
    }
    teaching = false;
    context.onboarding?.equipmentExchangeLearned?.();
    refresh();
    panel.querySelector('#forge-status').textContent = '装备指南已完成。';
  });
  events.on(panel.querySelector('#forge-lesson-skip'), 'click', () => {
    teaching = false;
    context.onboarding?.equipmentExchangeLearned?.();
    refresh();
    panel.querySelector('#forge-status').textContent = '已跳过装备指南。';
  });
  function syncForgeVoucherButton() {
    const voucherBtn = panel.querySelector('#forge-voucher-btn');
    const header = panel.querySelector('header');
    const toolbar = panel.querySelector('.forge-toolbar');
    if (!voucherBtn || !header || !toolbar) return;
    if (document.documentElement.dataset.gameLayout === 'mobile') {
      const wallet = header.querySelector('.forge-wallet');
      if (!header.contains(voucherBtn)) header.insertBefore(voucherBtn, wallet);
      return;
    }
    const detailsToggle = toolbar.querySelector('[data-forge-drawer="details"]');
    if (!toolbar.contains(voucherBtn)) toolbar.insertBefore(voucherBtn, detailsToggle);
  }

  function refresh() {
    syncForgeVoucherButton();
    panel.querySelectorAll('[data-forge-drawer]').forEach((control) => {
      control.setAttribute(
        'aria-expanded',
        String(control.dataset.forgeDrawer === panel.dataset.drawer),
      );
    });
    panel.querySelector('.forge-toolbar').hidden = false;
    const categoryTabs = panel.querySelector('#forge-category-tabs');
    categoryTabs.hidden = false;
    categoryTabs.querySelectorAll('[data-forge-category]').forEach((button) => {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.forgeCategory === exchangeCategory),
      );
    });
    const vouchers = library().inventory.equipmentVouchers || 0;
    panel.querySelector('#forge-vouchers').textContent = `兑换券 ${vouchers}`;
    panel.querySelector('#forge-ether').textContent = `以太 ${library().inventory.ether}`;
    panel.querySelector('#forge-voucher-btn').disabled = commitPending || vouchers < 1;
    panel.dataset.busy = String(commitPending);
    panel.querySelector('#forge-catalog').hidden = false;
    explainForge();
    const ownedGems = [...new Set(library().equipment.owned.map((entry) => entry.templateId))]
      .map((id) => resolveEquipmentTemplate(library(), id))
      .filter((entry) => entry?.category === 'gem');
    const exchangePool = [...library().equipment.catalog, ...ownedGems]
      .filter((item) => !library().equipment.hidden?.includes(item.id))
      .sort(
        (a, b) =>
          Number(library().equipment.favorites?.includes(b.id)) -
          Number(library().equipment.favorites?.includes(a.id)),
      );
    const entries =
      exchangeCategory === 'all'
        ? exchangePool
        : exchangePool.filter((item) => item.category === exchangeCategory);
    if (!entries.some((item) => item.id === selected)) selected = entries[0]?.id || null;
    panel.querySelector('#forge-list').innerHTML =
      entries
        .map((item) => {
          const qualityKey = resolveEquipmentQuality(item.quality, item.price ?? item.value ?? 10);
          const qualityName = EQUIPMENT_QUALITIES[qualityKey].name;
          const level = clampEquipmentLevel(item.level || 1);
          const categoryLabel = EQUIPMENT_CATEGORIES[item.category]?.label;
          return html`<button
            data-forge-select="${item.id}"
            data-quality="${qualityKey}"
            aria-pressed="${item.id === selected}"
          >
            ${equipmentArt(item, qualityKey)}
            <div class="forge-list-meta">
              <strong
                >${library().equipment.favorites?.includes(item.id) ? '★ ' : ''}${escapeText(item.name)}</strong
              >
              <small
                >${categoryLabel ? `${categoryLabel} · ` : ''}Lv.${level} ·
                ${escapeText(qualityName)}</small
              >
              ${equipmentBlueprintMarks(item, true)}
            </div>
          </button>`;
        })
        .join('') || '<p class="forge-empty">暂无可兑换装备</p>';
    const item = resolveEquipmentTemplate(library(), selected);
    const redeem = panel.querySelector('#forge-redeem');
    redeem.hidden = !item || item.category === 'gem';
    redeem.closest('.forge-casting-actions').hidden = redeem.hidden;
    redeem.disabled = Boolean(
      commitPending || redeem.hidden || library().inventory.ether < item?.price,
    );
    redeem.textContent = redeem.hidden ? '' : '兑换 · ' + item.price + ' 以太';
    if (!redeem.hidden)
      redeem.setAttribute('aria-label', '兑换' + item.name + ' · ' + item.price + ' 以太');
    const qualityKey = item ? resolveEquipmentQuality(item.quality, item.price) : 'common';
    const quality = EQUIPMENT_QUALITIES[qualityKey];
    const level = item ? clampEquipmentLevel(item.level || 1) : 1;
    const catalog = panel.querySelector('#forge-catalog');
    const catalogContent = panel.querySelector('#forge-catalog-content');
    catalog.dataset.template = item?.id || '';
    const favorite = item && library().equipment.favorites?.includes(item.id);
    catalogContent.innerHTML = item
      ? html`${item.legacyCategorized ? '<p class="forge-migration-note">旧装备已自动归类，可在兑换库中继续使用。</p>' : ''}
          <article class="forge-item" data-quality="${qualityKey}">
            <div class="forge-item-head">
              <span class="equipment-emblem">${equipmentArt(item, qualityKey)}</span>
              <div class="forge-item-title">
                <h3>
                  ${escapeText(item.name)}
                  ${EQUIPMENT_CATEGORIES[item.category] ? html`<small class="forge-cat-tag">[${EQUIPMENT_CATEGORIES[item.category].label}]</small>` : ''}
                </h3>
                ${badgesHtml({ qualityKey, qualityName: quality.name, level, levelLabel: '设计 Lv.' })}
              </div>
              ${
                item.category === 'gem'
                  ? ''
                  : html`<div class="forge-item-actions">
                      <button
                        type="button"
                        class="forge-icon-button"
                        data-forge-favorite="${escapeText(item.id)}"
                        aria-pressed="${Boolean(favorite)}"
                        aria-label="${favorite ? '取消收藏' : '收藏'}"
                        title="${favorite ? '取消收藏' : '收藏'}"
                      >
                        ${forgeIcon('favorite')}
                      </button>
                      <button
                        type="button"
                        class="forge-icon-button"
                        data-forge-delete="${escapeText(item.id)}"
                        aria-label="删除此方案"
                        title="删除此方案"
                      >
                        ${forgeIcon('delete')}
                      </button>
                    </div>`
              }
            </div>
            ${item.flavor ? `<blockquote class="forge-flavor">${escapeText(item.flavor)}</blockquote>` : ''}
            ${equipmentBaseStatsText(item) ? `<div class="forge-effects">${escapeText(equipmentBaseStatsText(item))}</div>` : ''}
            ${item.category === 'gem' ? '' : equipmentBlueprintMarks(item)}
            ${statRangeBarsHtml(item.stats, item.statRanges)}
            <div class="forge-source-line">
              <span
                >来源：${escapeText(item.sourceName || item.name)}${item.sourceDescription ? ` · ${escapeText(item.sourceDescription)}` : ''}</span
              >
              ${forgeDismantleActions(item, library(), commitPending)}
            </div>
          </article>`
      : exchangeCategory !== 'all' && exchangePool.length
        ? html`<p class="forge-empty">
            当前分类「${escapeText(EQUIPMENT_CATEGORIES[exchangeCategory]?.label || exchangeCategory)}」暂无可兑换装备。
          </p>`
        : '<p class="forge-empty">当前没有可兑换装备。</p>';
    const mountedDecorationIds = new Set(
      library().equipment.owned.flatMap(
        (item) => item.socketedDecorationIds || item.socketed || [],
      ),
    );
    const looseDecorations = (library().equipment.decorations || []).filter(
      (entry) => !mountedDecorationIds.has(entry.id),
    );
    bag.querySelector('div').innerHTML =
      Object.values(ITEMS)
        .filter((entry) => library().inventory.items[entry.id] > 0)
        .map(
          (entry) =>
            html`<p tabindex="0" data-tooltip="${escapeText(entry.text)}">
              <img width="64" height="64" src="${entry.icon}" alt="" /><span
                >${entry.name} × ${library().inventory.items[entry.id]}</span
              >
            </p>`,
        )
        .join('') +
      library()
        .equipment.owned.map((instance) => {
          const entry = resolveEquipmentTemplate(library(), instance.templateId);
          const wearer = library().characters.find((member) =>
            member.equipment?.includes(instance.id),
          );
          const view = resolveInstanceView(entry, instance, library());
          const qKey = view ? resolveEquipmentQuality(view.quality, view.price) : 'common';
          const qName = EQUIPMENT_QUALITIES[qKey].name;
          const lv = view ? clampEquipmentLevel(view.level || 1) : 1;
          return html`<p
            data-quality="${qKey}"
            data-tooltip="${escapeText(view ? equipmentDescription(view) : '')}"
          >
            ${equipmentArt(view || entry, qKey)} [Lv.${lv} ${escapeText(qName)}]
            ${escapeText(entry?.name || '装备')} ·
            ${wearer ? escapeText(wearer.setting.name) + '装备中' : '未装备'}
          </p>`;
        })
        .join('') +
      looseDecorations
        .map((entry) => {
          const decoration = DECORATION_POOL.find(
            (candidate) => candidate.id === entry.decorationId,
          );
          return decoration
            ? `<p data-decoration-id="${escapeText(entry.id)}">${escapeText(decoration.name)} · ${escapeText(decoration.skillName)} +1级</p>`
            : '';
        })
        .join('');
  }

  async function commitEquipment(change) {
    if (commitPending) throw Error('正在保存装备，请稍候');
    commitPending = true;
    try {
      const current = library();
      const before = {
        equipment: structuredClone(current.equipment),
        inventory: structuredClone(current.inventory),
      };
      const draft = structuredClone(current);
      const result = change(draft);
      current.equipment = draft.equipment;
      current.inventory = draft.inventory;
      try {
        if (context.generation.save() === false) throw Error('装备未能保存，请先整理存储空间');
        await context.storage.flush?.();
      } catch (failure) {
        current.equipment = before.equipment;
        current.inventory = before.inventory;
        context.generation.save();
        throw failure;
      }
      return result;
    } finally {
      commitPending = false;
    }
  }
  events.on(panel.querySelector('#forge-voucher-btn'), 'click', async () => {
    if (commitPending || session.runtime.mode !== 'inn') return;
    const original = library();
    if ((original.inventory.equipmentVouchers || 0) < 1) {
      panel.querySelector('#forge-status').textContent = '没有可用的装备兑换券。';
      return;
    }
    try {
      const descriptor = rollVoucherEquipmentSpec(original, {
        id: `voucher-${crypto.randomUUID()}`,
      });
      const { template, instance } = instantiateEquipmentFromDescriptor(descriptor, {
        instanceId: `voucher-${crypto.randomUUID()}`,
      });
      await commitEquipment((draft) => {
        if ((draft.inventory.equipmentVouchers || 0) < 1) throw Error('兑换券数量已变化');
        if (draft.equipment.owned.length >= 1000) throw Error('装备背包已满');
        draft.inventory.equipmentVouchers -= 1;
        draft.equipment.catalog.push(template);
        draft.equipment.owned.push(instance);
      });
      if (session.runtime.disposed || original !== library()) return;
      context.summoning?.refresh?.();
      context.shell.renderParty?.();
      selected = template.id;
      exchangeCategory = template.category;
      panel.querySelector('#forge-status').textContent =
        `已兑换并获得「${template.name}」，已选中查看。`;
      feedback.play('forge', '兑换完成', panel.querySelector('.forge-item-head .equipment-art'));
      context.audio.play('exchange');
    } catch (failure) {
      if (!session.runtime.disposed)
        panel.querySelector('#forge-status').textContent = failure.message;
    } finally {
      if (!session.runtime.disposed) refresh();
    }
  });
  events.on(panel, 'click', async (event) => {
    if (event.target.closest('[data-forge-close]')) {
      if (panel.open) panel.close();
      return;
    }
    const drawer = event.target.closest('[data-forge-drawer]');
    if (drawer) {
      const next =
        panel.dataset.drawer === drawer.dataset.forgeDrawer ? '' : drawer.dataset.forgeDrawer;
      panel.dataset.drawer = next;
      panel.querySelectorAll('[data-forge-drawer]').forEach((control) => {
        control.setAttribute('aria-expanded', String(control.dataset.forgeDrawer === next));
      });
      return;
    }
    const favorite = event.target.closest('[data-forge-favorite]');
    const remove = event.target.closest('[data-forge-delete]');
    if (favorite || remove) {
      if (confirming || commitPending) return;
      confirming = true;
      const originalLibrary = library();
      try {
        await commitEquipment((draft) => {
          if (favorite) favoriteEquipment(draft, favorite.dataset.forgeFavorite);
          else deleteEquipmentPlan(draft, remove.dataset.forgeDelete);
        });
        if (session.runtime.disposed || originalLibrary !== library()) return;
        refresh();
        panel.querySelector('#forge-status').textContent = remove
          ? '已删除兑换方案，背包和已穿戴装备保留。'
          : '收藏已保存';
      } catch (failure) {
        if (!session.runtime.disposed)
          panel.querySelector('#forge-status').textContent = failure.message;
      } finally {
        confirming = false;
      }
      return;
    }
    const categoryTab = event.target.closest('[data-forge-category]');
    if (categoryTab) {
      exchangeCategory = categoryTab.dataset.forgeCategory || 'all';
      refresh();
      context.audio.play('select');
      return;
    }
    const pick = event.target.closest('[data-forge-select]');
    if (pick) {
      selected = pick.dataset.forgeSelect;
      setForgeDrawer('details');
      refresh();
      context.audio.play('select');
      return;
    }
    const redeem = event.target.closest('#forge-redeem');
    const dismantle = event.target.closest('[data-dismantle-instance]');
    if (!redeem && !dismantle) return;
    const canExchange = () =>
      session.runtime.mode === 'inn' ||
      (exchangeOnly && document.querySelector('#party-panel').open);
    if (confirming || commitPending || !canExchange()) return;
    const originalLibrary = library();
    const itemId = selected;
    confirming = true;
    try {
      const instanceId = dismantle?.parentElement.querySelector('[data-dismantle-choice]').value;
      if (dismantle) {
        const instance = originalLibrary.equipment.owned.find((entry) => entry.id === instanceId);
        const template = resolveEquipmentTemplate(originalLibrary, instance?.templateId);
        if (!template) throw Error('装备蓝图不存在');
        const approved = await feedback.confirm({
          title: `分解 · ${template.name}`,
          cost: `回收 ${dismantleEther(template, instance)} 以太`,
          description: '分解后此件装备会被消耗。',
        });
        if (
          !approved ||
          !panel.open ||
          !canExchange() ||
          originalLibrary !== library() ||
          session.runtime.disposed
        )
          return;
      }
      panel.dataset.operationState = 'resolving';
      let message;
      if (redeem) {
        const owned = await commitEquipment((draft) =>
          buyEquipment(draft, itemId, crypto.randomUUID()),
        );
        message = `已兑换 Lv.${owned.level} ${EQUIPMENT_QUALITIES[owned.quality].name}装备，已加入背包。`;
      } else {
        const refund = await commitEquipment((draft) => dismantleEquipment(draft, instanceId));
        message = `已分解装备，回收 ${refund} 点以太。`;
      }
      if (session.runtime.disposed || originalLibrary !== library()) return;
      context.shell.renderParty?.();
      refresh();
      panel.querySelector('#forge-status').textContent = message;
      panel.dataset.operationState = 'success';
      context.audio.play(dismantle ? 'select' : 'exchange');
      if (redeem)
        feedback.play('forge', message, panel.querySelector('.forge-item-head .equipment-art'));
    } catch (failure) {
      if (!session.runtime.disposed) {
        panel.querySelector('#forge-status').textContent = failure.message;
        panel.dataset.operationState = 'failure';
      }
    } finally {
      confirming = false;
    }
  });
  let socketBusy = false;
  const socketDialog = document.createElement('dialog');
  socketDialog.id = 'decoration-socket-dialog';
  socketDialog.className = 'decoration-socket-dialog';
  socketDialog.setAttribute('aria-labelledby', 'decoration-socket-title');
  document.body.append(socketDialog);
  let activeSocketContext = null;

  function renderSocketDialog() {
    if (!activeSocketContext) return;
    const prevScrollTop = socketDialog.querySelector('.socket-dialog-body')?.scrollTop || 0;
    const { equipmentId, slotIndex } = activeSocketContext;
    const currentLibrary = library();
    const instance = (currentLibrary.equipment?.owned || []).find(
      (entry) => entry.id === equipmentId,
    );
    const template = resolveEquipmentTemplate(currentLibrary, instance?.templateId);
    const size = instance?.sockets?.[slotIndex] || activeSocketContext.socketSize || 1;
    const socketedIds = instance?.socketedDecorationIds || instance?.socketed || [];
    const mountedId = socketedIds[slotIndex] || '';
    const mountedEntry = (currentLibrary.equipment?.decorations || []).find(
      (entry) => entry.id === mountedId,
    );
    const mountedDef = DECORATION_POOL.find((entry) => entry.id === mountedEntry?.decorationId);
    if (!activeSocketContext.selectedId) {
      activeSocketContext.selectedId = mountedId;
    }
    const selectedId = activeSocketContext.selectedId || '';
    const scaleLevel = clampEquipmentLevel(instance?.level || 1);

    const grouped = new Map();
    for (const entry of currentLibrary.equipment?.decorations || []) {
      const definition = DECORATION_POOL.find((item) => item.id === entry.decorationId);
      if (!definition || definition.slotSize > size) continue;
      if (!grouped.has(definition.id)) grouped.set(definition.id, { definition, entries: [] });
      grouped.get(definition.id).entries.push(entry);
    }

    const choicesHtml =
      [...grouped.values()]
        .map(({ definition, entries }) => {
          const locations = entries
            .map((entry) => decorationMount(currentLibrary, entry.id))
            .filter(Boolean);
          const pickedEntry =
            entries.find((entry) => entry.id === selectedId) ||
            entries.find((entry) => entry.id === mountedId) ||
            entries.find((entry) => !decorationMount(currentLibrary, entry.id)) ||
            entries[0];
          const pressed = Boolean(selectedId && entries.some((entry) => entry.id === selectedId));
          const locationText = locations.length
            ? '已镶嵌 · ' + locations.slice(0, 2).join('、')
            : '宝珠背包';
          const effectText =
            describeEquipmentSkillLevel(definition.skillId, definition.points || 1, scaleLevel) ||
            definition.summary;
          return `<button type="button" class="prepare-decoration-choice" data-decoration-choice="${escapeText(pickedEntry.id)}" aria-pressed="${String(pressed)}">
            ${decorationIconSvg(definition)}
            <span class="socket-choice-main">
              <strong>${escapeText(definition.name)}</strong>
              <small>${escapeText(effectText)}</small>
            </span>
            <span class="prepare-decoration-meta">
              <b>×${entries.length}</b>
              <em class="eq-skill-info-dot" role="button" tabindex="0" data-equipment-skill-id="${escapeText(definition.skillId)}" data-equipment-skill-level="${definition.points || 1}" data-equipment-skill-scale="${scaleLevel}" title="查看技能全等级效果">?</em>
            </span>
            <small class="prepare-decoration-location">${escapeText(locationText)}</small>
          </button>`;
        })
        .join('') || '<p class="prepare-decoration-empty">背包中暂无符合该孔位等级的宝珠。</p>';

    const selectedLocation = selectedId ? decorationMount(currentLibrary, selectedId) : '';
    const actionLabel =
      selectedId && selectedLocation && selectedId !== mountedId
        ? '替换 / 转移'
        : mountedId
          ? '替换'
          : '镶嵌';

    socketDialog.innerHTML = `<header class="socket-dialog-head">
        <div>
          <small>${escapeText(template?.name || '装备')} · 孔位 ${slotIndex + 1}（${size} 级孔）</small>
          <h3 id="decoration-socket-title">${escapeText(mountedDef ? `当前：${mountedDef.name}` : '空孔位 · 选择宝珠镶嵌')}</h3>
        </div>
        <button type="button" data-decoration-picker-close aria-label="关闭宝珠镶嵌弹窗">×</button>
      </header>
      <div class="socket-dialog-body">
        <div class="prepare-decoration-picker">${choicesHtml}</div>
      </div>
      <footer class="socket-dialog-actions">
        <button type="button" data-decoration-picker-close>取消</button>
        ${mountedId ? '<button type="button" data-decoration-remove>摘下宝珠</button>' : ''}
        <button type="button" class="primary" data-decoration-insert ${grouped.size && selectedId && selectedId !== mountedId ? '' : 'disabled'}>${escapeText(actionLabel)}</button>
      </footer>`;
    const bodyEl = socketDialog.querySelector('.socket-dialog-body');
    if (bodyEl && prevScrollTop > 0) bodyEl.scrollTop = prevScrollTop;
  }

  function closeSocketDialog() {
    activeSocketContext = null;
    if (socketDialog.open) socketDialog.close();
  }

  events.on(socketDialog, 'close', () => {
    activeSocketContext = null;
  });

  events.on(document.querySelector('#party-panel'), 'click', (event) => {
    const picker = event.target.closest('[data-decoration-picker]');
    if (!picker) return;
    const row = picker.closest('[data-decoration-slot]');
    if (!row) return;
    const equipmentId = row.dataset.equipmentId;
    const slotIndex = Number(row.dataset.decorationSlot);
    const socketSize = Number(row.dataset.socketSize) || 1;
    if (!equipmentId || !Number.isInteger(slotIndex)) return;
    activeSocketContext = { equipmentId, slotIndex, socketSize, selectedId: '' };
    renderSocketDialog();
    if (!socketDialog.open) socketDialog.showModal();
  });

  events.on(socketDialog, 'click', async (event) => {
    if (event.target.closest('.eq-skill-info-dot')) return;
    if (event.target.closest('[data-decoration-picker-close]')) {
      closeSocketDialog();
      return;
    }
    const choice = event.target.closest('.prepare-decoration-choice[data-decoration-choice]');
    if (choice && activeSocketContext) {
      activeSocketContext.selectedId = choice.dataset.decorationChoice || '';
      renderSocketDialog();
      return;
    }
    const insert = event.target.closest('[data-decoration-insert]');
    const remove = event.target.closest('[data-decoration-remove]');
    if ((!insert && !remove) || !activeSocketContext) return;
    if (socketBusy) return;
    if (session.runtime.mode === 'battle') {
      context.shell.toast('战斗中不能调整装备宝珠。');
      return;
    }

    const { equipmentId, slotIndex, selectedId } = activeSocketContext;
    const originalLibrary = library();
    const target = originalLibrary.equipment.owned.find((item) => item.id === equipmentId);
    if (!target || !Number.isInteger(slotIndex)) return;

    const mountedIds = target.socketedDecorationIds || target.socketed || [];
    const previousDecorationId = mountedIds[slotIndex] || null;
    let decorationId = null;
    let definition = null;
    let source = null;
    if (insert) {
      decorationId = selectedId;
      if (!decorationId) {
        context.shell.toast('请先选择一颗可放入该孔位的宝珠。');
        return;
      }
      const decoration = originalLibrary.equipment.decorations?.find(
        (item) => item.id === decorationId,
      );
      definition = DECORATION_POOL.find((item) => item.id === decoration?.decorationId);
      if (!definition) {
        context.shell.toast('这颗宝珠已不在背包中，请刷新后重试。');
        closeSocketDialog();
        refreshParty();
        return;
      }
      if (previousDecorationId === decorationId) return;
      source = originalLibrary.equipment.owned
        .map((item) => ({
          item,
          slot: (item.socketedDecorationIds || item.socketed || []).indexOf(decorationId),
        }))
        .find(({ slot }) => slot >= 0);
    }

    socketBusy = true;
    try {
      if (insert && source) {
        const sourceTemplate = resolveEquipmentTemplate(originalLibrary, source.item.templateId);
        const sourceWearer = originalLibrary.characters.find((member) =>
          member.equipment?.includes(source.item.id),
        );
        const targetTemplate = resolveEquipmentTemplate(originalLibrary, target.templateId);
        const approved = await feedback.confirm({
          title: `转移 · ${definition.name}`,
          cost: '不消耗资源',
          description: `确定将「${definition.name}」从「${sourceWearer?.setting?.name ? `${sourceWearer.setting.name}的` : ''}${sourceTemplate?.name || '装备'} · 孔位 ${source.slot + 1}」摘下，并镶嵌到「${targetTemplate?.name || '装备'} · 孔位 ${slotIndex + 1}」吗？${previousDecorationId ? '该孔位原有的宝珠会退回背包。' : ''}`,
        });
        if (
          !approved ||
          session.runtime.mode === 'battle' ||
          originalLibrary !== library() ||
          session.runtime.disposed
        )
          return;
      } else if (insert && previousDecorationId) {
        const approved = await feedback.confirm({
          title: `替换 · ${definition.name}`,
          cost: '免费且无损',
          description: '确定替换这颗宝珠吗？原宝珠会退回背包。',
        });
        if (
          !approved ||
          session.runtime.mode === 'battle' ||
          originalLibrary !== library() ||
          session.runtime.disposed
        )
          return;
      } else if (remove && previousDecorationId) {
        const installed = originalLibrary.equipment.decorations?.find(
          (item) => item.id === previousDecorationId,
        );
        const installedDefinition = DECORATION_POOL.find(
          (item) => item.id === installed?.decorationId,
        );
        const template = resolveEquipmentTemplate(originalLibrary, target.templateId);
        const approved = await feedback.confirm({
          title: `摘下 · ${installedDefinition?.name || '宝珠'}`,
          cost: '免费且无损',
          description: `确定将「${installedDefinition?.name || '宝珠'}」从「${template?.name || '装备'} · 孔位 ${slotIndex + 1}」摘下并放回宝珠背包吗？`,
        });
        if (
          !approved ||
          session.runtime.mode === 'battle' ||
          originalLibrary !== library() ||
          session.runtime.disposed
        )
          return;
      } else if (remove) {
        return;
      }

      await commitEquipment((draft) => {
        if (insert)
          socketDecoration(draft, equipmentId, slotIndex, decorationId, {
            confirmed: Boolean(source || previousDecorationId),
          });
        else unsocketDecoration(draft, equipmentId, slotIndex, { confirmed: true });
      });
      if (session.runtime.disposed || originalLibrary !== library()) return;
      closeSocketDialog();
      refreshParty();
      context.onboarding?.prepUpdated?.();
      const previous = DECORATION_POOL.find(
        (item) =>
          item.id ===
          originalLibrary.equipment.decorations?.find((entry) => entry.id === previousDecorationId)
            ?.decorationId,
      );
      context.shell.toast(
        insert
          ? previous && previousDecorationId !== decorationId
            ? `已镶嵌「${definition.name}」；原孔位的「${previous.name}」已退回宝珠背包。`
            : `已镶嵌「${definition.name}」。`
          : `已摘下「${previous?.name || '宝珠'}」并放回宝珠背包。`,
      );
      context.audio.play('select');
    } catch (failure) {
      if (!session.runtime.disposed) context.shell.toast(failure.message);
      refreshParty();
    } finally {
      socketBusy = false;
    }
  });
  function refreshParty() {
    context.shell.renderParty?.();
  }
  events.on(document.querySelector('#party-panel'), 'change', async (event) => {
    const emblem = event.target.closest('[data-emblem-character]');
    if (emblem) {
      try {
        if (session.runtime.mode === 'battle') throw Error('战斗中不能更换纹章士');
        equipEmblem(library(), emblem.dataset.emblemCharacter, emblem.value);
        if (context.generation.save() === false) throw Error('纹章未能保存，请先整理存储空间');
        await context.storage.flush?.();
        context.shell.renderParty();
        context.emblems?.equipped();
      } catch (failure) {
        context.shell.toast(failure.message);
        context.shell.renderParty();
      }
      return;
    }
    const skillSelect = event.target.closest('[data-universal-skill-character]');
    if (skillSelect) {
      try {
        if (session.runtime.mode === 'battle') throw Error('战斗中不能更换特技');
        equipUniversalSkill(
          library(),
          skillSelect.dataset.universalSkillCharacter,
          Number(skillSelect.dataset.universalSkillSlot),
          skillSelect.value,
        );
        if (context.generation.save() === false) throw Error('战技未能保存，请先整理存储空间');
        await context.storage.flush?.();
        context.shell.renderParty();
      } catch (failure) {
        context.shell.toast(failure.message);
        context.shell.renderParty();
      }
      return;
    }
    const select = event.target.closest('[data-equipment-character]');
    if (!select) return;
    try {
      if (session.runtime.mode === 'battle') throw Error('副本中不能更换装备');
      equip(
        library(),
        select.dataset.equipmentCharacter,
        Number(select.dataset.equipmentSlot),
        select.value,
      );
      if (context.generation.save() === false) throw Error('装备未能保存，请先整理存储空间');
      await context.storage.flush?.();
      context.shell.renderParty();
      context.onboarding?.prepUpdated?.();
    } catch (failure) {
      context.shell.toast(failure.message);
      context.shell.renderParty();
    }
  });
  events.on(document.querySelector('#party-panel'), 'click', (event) => {
    if (event.target.closest('[data-equipment-focus]')) {
      session.ai.preparationTab = 'status';
      context.shell.renderParty();
      document
        .querySelector('#prepare-detail .equipment-slots')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
  function openTavernExchange() {
    if (session.runtime.mode !== 'inn') return;
    teaching = context.onboarding?.equipmentExchangeOpened?.() === true;
    lessonStage = 0;
    exchangeOnly = false;
    refresh();
    setForgeDrawer('list');
    if (!panel.open) panel.showModal();
  }
  function openExchangeDirect() {
    if (session.runtime.mode !== 'inn') return false;
    openTavernExchange();
    return true;
  }
  events.on(window, 'message', (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== document.querySelector('#inn-frame iframe')?.contentWindow ||
      event.data?.type !== 'tavern-equipment-exchange'
    )
      return;
    openTavernExchange();
  });
  return {
    openTavernExchange,
    openExchangeDirect,
    openBlacksmith(cityId) {
      if (session.runtime.mode !== 'inn') return;
      blacksmith.open(cityId);
    },
    openExchange() {
      if (!document.querySelector('#party-panel').open) return;
      exchangeOnly = true;
      exchangeCategory = 'all';
      selected = null;
      teaching = false;
      setForgeDrawer('list');
      refresh();
      if (!panel.open) panel.showModal();
    },
    refresh,
    dispose() {
      panel.remove();
      bag.remove();
      socketDialog.remove();
      picker.dispose();
      feedback.dispose();
      blacksmith.dispose();
    },
  };
}
