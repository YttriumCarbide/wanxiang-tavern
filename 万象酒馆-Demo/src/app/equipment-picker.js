import { equipmentArt } from './equipment-art.js';
import { EMBLEMS } from '../emblems.js';
import { DECORATION_POOL } from '../content/decorations.js';
import { findEquipmentSkill } from '../content/equipment-skills.js';
import {
  clampEquipmentLevel,
  EQUIPMENT_QUALITIES,
  EQUIPMENT_STATS,
  equipmentInstanceView,
  resolveEquipmentQuality,
  resolveEquipmentTemplate,
} from '../equipment.js';
import { escapeText } from '../ui.js';
import { emblemIconSvg, emblemVisual } from './emblem-icons.js';
import {
  describeEquipmentSkillLevel,
  equipmentSkillBadge,
  socketSlotIconSvg,
} from './equipment-icons.js';

function resolvePickerDecorations(library, instance, view) {
  if (!view) return [];
  const decorations = new Map(
    (library?.equipment?.decorations || []).map((entry) => [entry.id, entry]),
  );
  return (view.socketedDecorationIds || view.socketed || []).map((id, index) => {
    const decoration = decorations.get(id);
    const definition = DECORATION_POOL.find((entry) => entry.id === decoration?.decorationId);
    return definition
      ? { skillId: definition.skillId, points: definition.points, name: definition.name }
      : instance?.socketedDecorations?.[index] || null;
  });
}

function collectEntrySkills(entry) {
  if (!entry || entry.ring || !entry.item) return [];
  const list = [];
  for (const grant of entry.item.skillGrants || []) {
    const skill = findEquipmentSkill(grant.skillId);
    if (!skill) continue;
    list.push({
      skill,
      points: grant.points || 1,
      source: '固有技能',
    });
  }
  for (const deco of entry.socketedDecorations || []) {
    if (!deco?.skillId) continue;
    const skill = findEquipmentSkill(deco.skillId);
    if (!skill) continue;
    list.push({
      skill,
      points: deco.points || 1,
      source: deco.name ? `宝珠·${deco.name}` : '已镶嵌宝珠',
    });
  }
  return list;
}

function buildEntry(option, library, ring, selectedValue, description) {
  const instance =
    !ring && option.value
      ? (library.equipment?.owned || []).find((owned) => owned.id === option.value)
      : null;
  const template =
    !ring && instance ? resolveEquipmentTemplate(library, instance.templateId) : null;
  const item = ring ? EMBLEMS[option.value]?.emblem : equipmentInstanceView(template, instance);
  const socketedDecorations = resolvePickerDecorations(library, instance, item);
  const emblemEntry = ring && option.value ? EMBLEMS[option.value] || null : null;
  const qualityKey = !ring && item ? resolveEquipmentQuality(item.quality, item.price) : '';
  const qualityName = qualityKey ? EQUIPMENT_QUALITIES[qualityKey]?.name || '' : '';
  const level = !ring && item ? clampEquipmentLevel(item.level || 1) : 0;
  const wearer =
    ring && option.value
      ? (library.characters || []).find((member) => member.emblemId === option.value)
      : null;
  const selected = selectedValue === option.value;
  const badgeText = qualityKey ? (level ? `${qualityName} · Lv.${level}` : qualityName) : '';
  const note = wearer
    ? `${wearer.setting?.name || wearer.name || ''}佩戴中${selected ? '' : ' · 确认转移'}`
    : selected
      ? badgeText
        ? `当前已装备 · ${badgeText}`
        : '当前选择'
      : option.value
        ? badgeText || (ring ? emblemEntry?.emblem?.title || '纹章士' : '可装备')
        : ring
          ? '不佩戴纹章戒指'
          : '空出当前槽位';
  const summaryText = item ? (ring ? item.text : description(item)) : '';
  return {
    value: option.value,
    label: option.textContent.trim(),
    ring,
    item,
    socketedDecorations,
    emblemEntry,
    qualityKey,
    qualityName,
    level,
    wearer,
    selected,
    note,
    summaryText,
  };
}

function previewMarkup(entry, currentEquippedEntry = null) {
  if (!entry) return '';
  if (!entry.value || !entry.item) {
    return `
      <div class="px-preview-empty">
        <div class="px-preview-crest is-none" aria-hidden="true">－</div>
        <h3>${entry.ring ? '卸下纹章戒指' : '卸下当前装备'}</h3>
        <p>${entry.ring ? '解除与该角色的纹章共鸣，将戒指归还行囊。' : '移除当前栏位的装备，将其放回行囊备用。'}</p>
      </div>
      <footer class="px-actions">
        <button type="button" class="px-btn-secondary" data-picker-close>取消</button>
        <button type="button" class="px-btn-primary" data-picker-confirm>${entry.selected ? '保持空置' : '确认卸下'}</button>
      </footer>`;
  }
  const colorStyle = entry.ring ? `style="--emblem-c:${emblemVisual(entry.value).color}"` : '';
  const icon = entry.ring ? emblemIconSvg(entry.value) : equipmentArt(entry.item, entry.qualityKey);
  const currentStats =
    !entry.ring && currentEquippedEntry?.item && !entry.selected
      ? currentEquippedEntry.item.stats || {}
      : null;
  const statKeys = !entry.ring
    ? Object.keys(EQUIPMENT_STATS).filter(
        (key) =>
          Number(entry.item.stats?.[key] || 0) !== 0 || Number(currentStats?.[key] || 0) !== 0,
      )
    : [];
  const stats = statKeys
    .map((key) => {
      const nextVal = Number(entry.item.stats?.[key] || 0);
      const prevVal = currentStats ? Number(currentStats[key] || 0) : nextVal;
      const delta = currentStats ? nextVal - prevVal : 0;
      const deltaBadge =
        currentStats && delta !== 0
          ? `<small class="px-stat-delta ${delta > 0 ? 'is-up' : 'is-down'}">${delta > 0 ? `+${delta}` : delta}</small>`
          : '';
      return `<div class="px-stat-chip"><span>${escapeText(EQUIPMENT_STATS[key] || key)}</span><div><b>${nextVal > 0 ? `+${nextVal}` : nextVal}</b>${deltaBadge}</div></div>`;
    })
    .join('');

  const skillsList = collectEntrySkills(entry);
  const skillsHtml = skillsList.length
    ? `<div class="px-skills-box">
        <div class="px-box-head"><small>装备技能详览（点击徽章看全等级）</small></div>
        <div class="px-skill-cards">
          ${skillsList
            .map(({ skill, points, source }) => {
              const scale = entry.level || 1;
              const effect = describeEquipmentSkillLevel(skill.id, points, scale);
              return `<div class="px-skill-card">
                <div class="px-skill-card-head">
                  ${equipmentSkillBadge(skill.id, points, { scaleLevel: scale })}
                  <span class="px-skill-source">${escapeText(source)}</span>
                </div>
                <p>${escapeText(effect)}</p>
              </div>`;
            })
            .join('')}
        </div>
      </div>`
    : '';

  const socketsHtml =
    !entry.ring && entry.item.sockets?.length
      ? `<div class="px-socket-strip">${entry.item.sockets
          .map((size, idx) =>
            socketSlotIconSvg(size, entry.socketedDecorations?.[idx], {
              className: 'px-socket-dot',
            }),
          )
          .join('')}</div>`
      : '';

  const emblemSkill = entry.emblemEntry?.skill;
  return `
    <div class="px-preview-body" data-quality="${entry.qualityKey || 'none'}" ${colorStyle}>
      <div class="px-preview-top">
        <div class="px-preview-crest" aria-hidden="true">${icon}</div>
        <div class="px-preview-title-col">
          <div class="px-preview-tags">
            ${entry.qualityName ? `<em data-quality="${entry.qualityKey}">${escapeText(entry.qualityName)}</em>` : ''}
            ${entry.level ? `<em>Lv.${entry.level}</em>` : ''}
            ${entry.ring && entry.emblemEntry?.emblem?.title ? `<em>${escapeText(entry.emblemEntry.emblem.title)}</em>` : ''}
            ${socketsHtml}
          </div>
          <h3>${escapeText(entry.item.name)}</h3>
        </div>
      </div>
      ${
        entry.wearer && !entry.selected
          ? `<p class="px-wearer-note">当前正由 <strong>${escapeText(entry.wearer.setting?.name || entry.wearer.name || '')}</strong> 佩戴，确认后将直接转移。</p>`
          : ''
      }
      ${stats ? `<div class="px-stat-grid">${stats}</div>` : ''}
      ${skillsHtml}
      ${
        entry.ring || !skillsList.length || entry.summaryText
          ? `<div class="px-effect-box">
              <small>${entry.ring ? '纹章共鸣效果' : '装备效果说明'}</small>
              <p>${escapeText(entry.summaryText || '暂无额外说明。')}</p>
            </div>`
          : ''
      }
      ${
        emblemSkill
          ? `<div class="px-effect-box is-skill">
              <small>结合奥义 · ${escapeText(emblemSkill.name || '纹章奥义')}</small>
              <p>${escapeText(emblemSkill.text || '')}</p>
            </div>`
          : ''
      }
      ${entry.item.flavor ? `<p class="px-flavor">${escapeText(entry.item.flavor)}</p>` : ''}
    </div>
    <footer class="px-actions">
      <button type="button" class="px-btn-secondary" data-picker-close>取消</button>
      <button type="button" class="px-btn-primary" data-picker-confirm>${entry.selected ? '保持当前' : '确认装备'}</button>
    </footer>`;
}

/** Centered two-column preparation picker modal delegating to existing change handlers. */
export function createEquipmentPicker(context, description) {
  const { events, session } = context;
  const panel = document.createElement('dialog');
  panel.id = 'equipment-picker';
  panel.className = 'px-mask';
  panel.setAttribute('aria-label', '装备配置');
  panel.innerHTML =
    '<div class="px-dialog"><header class="px-head"><div><small class="px-kicker">PREPARATION / 行囊配置</small><h2></h2></div><button type="button" class="px-close" data-picker-close aria-label="关闭窗口">×</button></header><div class="px-body"><div class="equipment-picker-list"></div><aside class="px-preview"></aside></div></div>';

  let source = null;
  let focusedValue = '';
  let entries = [];
  let focusRestoreCleanup = null;

  function clearFocusRestoreWatch() {
    focusRestoreCleanup?.();
    focusRestoreCleanup = null;
  }

  function focusSource(select) {
    const row = select?.closest('.prepare-gear-row,.prepare-emblem-row');
    if (!row?.isConnected) return false;
    row.focus({ preventScroll: true });
    return document.activeElement === row;
  }

  function focusSourceKey(select) {
    if (select && 'emblemCharacter' in select.dataset)
      return { kind: 'emblem', character: select.dataset.emblemCharacter };
    if (select && 'equipmentCharacter' in select.dataset)
      return {
        kind: 'equipment',
        character: select.dataset.equipmentCharacter,
        slot: select.dataset.equipmentSlot,
      };
    return null;
  }

  function findFocusSource(key) {
    if (!key) return null;
    const selector =
      key.kind === 'emblem' ? '[data-emblem-character]' : '[data-equipment-character]';
    return (
      [...document.querySelectorAll(selector)].find(
        (select) =>
          select.dataset[key.kind === 'emblem' ? 'emblemCharacter' : 'equipmentCharacter'] ===
            key.character &&
          (key.kind === 'emblem' || select.dataset.equipmentSlot === key.slot),
      ) || null
    );
  }

  function createFocusRestorer(select, watchRender = false) {
    const key = focusSourceKey(select);
    if (watchRender && key) {
      clearFocusRestoreWatch();
      const host = document.querySelector('#prepare-detail');
      if (host) {
        let timeoutId;
        const observer = new MutationObserver(() => {
          if (panel.open) return finish();
          const replacement = findFocusSource(key);
          if (replacement && replacement !== select) {
            finish();
            focusSource(replacement);
          }
        });
        const finish = () => {
          observer.disconnect();
          window.clearTimeout(timeoutId);
          if (focusRestoreCleanup === finish) focusRestoreCleanup = null;
        };
        observer.observe(host, { childList: true, subtree: true });
        timeoutId = window.setTimeout(finish, 5000);
        focusRestoreCleanup = finish;
      }
    }
    return () => focusSource(findFocusSource(key) || select);
  }

  function renderEntries() {
    const equippedEntry = entries.find((entry) => entry.selected && entry.item) || null;
    panel.querySelector('.equipment-picker-list').innerHTML = entries
      .map((entry) => {
        const isFocused = entry.value === focusedValue;
        const colorStyle =
          entry.ring && entry.value ? `style="--emblem-c:${emblemVisual(entry.value).color}"` : '';
        const rowStats =
          !entry.ring && entry.item
            ? Object.entries(entry.item.stats || {})
                .filter(([, value]) => Number(value) !== 0)
                .slice(0, 4)
                .map(
                  ([key, value]) =>
                    `<span class="px-row-stat">${escapeText(EQUIPMENT_STATS[key] || key)} +${Number(value)}</span>`,
                )
                .join('')
            : '';
        const rowSkills = collectEntrySkills(entry)
          .slice(0, 3)
          .map(
            ({ skill, points }) =>
              `<span class="px-row-skill">${escapeText(skill.name)} Lv.${points}</span>`,
          )
          .join('');
        const rowSockets =
          !entry.ring && entry.item?.sockets?.length
            ? `<span class="px-row-sockets">${entry.item.sockets
                .map((size, idx) =>
                  socketSlotIconSvg(size, entry.socketedDecorations?.[idx], {
                    className: 'px-row-socket-dot',
                  }),
                )
                .join('')}</span>`
            : '';
        const rowMeta =
          rowStats || rowSkills || rowSockets
            ? `<div class="px-row-meta">${rowStats}${rowSkills}${rowSockets}</div>`
            : entry.summaryText
              ? `<p>${escapeText(entry.summaryText)}</p>`
              : '';
        return `<button type="button" data-picker-value="${escapeText(entry.value)}" data-quality="${entry.qualityKey || 'none'}" ${colorStyle} aria-pressed="${isFocused}"><span class="picker-seal">${entry.value ? (entry.ring ? emblemIconSvg(entry.value) : equipmentArt(entry.item, entry.qualityKey)) : '－'}</span><span class="px-card-copy"><strong>${escapeText(entry.item?.name || entry.label || '卸下')}</strong><small>${escapeText(entry.note)}</small>${rowMeta}</span><b>${entry.selected ? '已装备' : entry.wearer ? '转移' : '›'}</b></button>`;
      })
      .join('');
    const currentEntry = entries.find((entry) => entry.value === focusedValue) || entries[0];
    panel.querySelector('.px-preview').innerHTML = previewMarkup(currentEntry, equippedEntry);
  }

  function collapse(restoreFocus = null) {
    if (!panel.open) return;
    panel.close();
    panel.inert = true;
    source = null;
    entries = [];
    restoreFocus?.();
  }

  function dismiss() {
    if (!panel.open) return;
    collapse(createFocusRestorer(source));
  }

  function commitSelection(value = focusedValue) {
    if (!source) return dismiss();
    const selectedSource = source;
    const restoreFocus = createFocusRestorer(selectedSource, true);
    selectedSource.value = value;
    selectedSource.dispatchEvent(new Event('change', { bubbles: true }));
    collapse(restoreFocus);
  }

  function open(select) {
    if (source === select && panel.open) return dismiss();
    clearFocusRestoreWatch();
    source = select;
    const ring = Boolean(select.dataset.emblemCharacter);
    const library = session.ai.library;
    entries = [...select.options].map((option) =>
      buildEntry(option, library, ring, select.value, description),
    );
    const slotLabel = select.getAttribute('aria-label') || '装备';
    const itemCount = Math.max(0, entries.length - 1);
    panel.querySelector('.px-kicker').textContent = ring
      ? `纹章戒指 · 共 ${itemCount} 枚可选`
      : `${slotLabel} · 共 ${itemCount} 件可选`;
    panel.querySelector('h2').textContent = ring ? '选择纹章士戒指' : `更换${slotLabel}`;
    focusedValue = select.value;
    if (!panel.isConnected) document.body.append(panel);
    if (!panel.open) {
      panel.inert = false;
      panel.showModal();
    }
    renderEntries();
  }

  events.on(document.querySelector('#party-panel'), 'click', (event) => {
    const row = event.target.closest('.prepare-gear-row,.prepare-emblem-row');
    if (!row || event.target.closest('#equipment-picker')) return;
    const select = row.querySelector('select');
    if (!select || event.target === select) return;
    event.preventDefault();
    open(select);
  });

  events.on(document.querySelector('#party-panel'), 'keydown', (event) => {
    const row = event.target.closest('.prepare-gear-row,.prepare-emblem-row');
    if (!row || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    const select = row.querySelector('select');
    if (select) open(select);
  });

  events.on(panel, 'click', (event) => {
    if (event.target === panel || event.target.closest('[data-picker-close]')) {
      dismiss();
      return;
    }
    if (event.target.closest('[data-picker-confirm]')) {
      commitSelection(focusedValue);
      return;
    }
    const choice = event.target.closest('[data-picker-value]');
    if (!choice || !source) return;
    focusedValue = choice.dataset.pickerValue;
    renderEntries();
  });

  events.on(panel, 'dblclick', (event) => {
    const choice = event.target.closest('[data-picker-value]');
    if (!choice || !source) return;
    commitSelection(choice.dataset.pickerValue);
  });

  events.on(panel, 'cancel', (event) => {
    event.preventDefault();
    dismiss();
  });

  events.on(window, 'keydown', (event) => {
    if (event.key === 'Escape' && panel.open) {
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    }
  });

  return {
    dispose() {
      clearFocusRestoreWatch();
      if (panel.open) panel.close();
      panel.remove();
    },
  };
}
