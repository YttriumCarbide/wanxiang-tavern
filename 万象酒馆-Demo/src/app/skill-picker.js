import {
  LEARNABLE_SKILL_CATEGORIES,
  LEARNABLE_SKILL_MAP,
  restoreEquippedSkills,
  restoreLearnedSkills,
} from '../learnable-skills.js';
import { DAMAGE_TYPES, SUPPORT_TYPE, damageTypeIcon, damageTypeMeta } from '../damage-types.js';
import { finalSkillText } from '../skill-text.js';
import { escapeText } from '../ui.js';

const TARGET_LABELS = Object.freeze({
  enemy: '敌方单体',
  allEnemies: '敌方全体',
  ally: '友方单体',
  allAllies: '全体队友',
  self: '自身',
  lowestAlly: '生命最低队友',
  lowestEnemy: '生命最低敌人',
  opposite: '正对位敌人',
});

function attackModeLabel(blueprint) {
  if (!blueprint.damageType) return '非攻击 · 辅助/防御';
  const meta = DAMAGE_TYPES[blueprint.damageType];
  if (!meta) return '特殊伤害';
  const kind = meta.category === 'weapon' ? '武器物理' : '元素秘术';
  return `${meta.name}系 · ${kind}`;
}

function costSummary(blueprint) {
  const parts = [`${blueprint.ap || 1} AP`];
  if (blueprint.mp) parts.push(`${blueprint.mp} SP`);
  if (blueprint.hp) parts.push(`${blueprint.hp} HP`);
  return parts.join(' · ');
}

function buildEntry(id, slotIndex, equippedSlots, currentValue) {
  if (!id) {
    return {
      value: '',
      name: '卸下当前特技',
      category: '',
      categoryLabel: '',
      rank: '',
      damageType: SUPPORT_TYPE,
      typeMeta: damageTypeMeta(SUPPORT_TYPE),
      attackMode: '空置槽位',
      targetLabel: '—',
      costText: '无消耗',
      effectText: '清空该特技槽，不额外占用战斗动作栏。',
      summary: '清空当前特技槽位，将其恢复为空置状态。',
      retreatSwap: false,
      selected: currentValue === '',
      otherSlot: -1,
      note: currentValue === '' ? '当前空置' : '点击清空本槽位',
    };
  }
  const bp = LEARNABLE_SKILL_MAP[id];
  if (!bp) return null;
  const dmgType = bp.damageType || SUPPORT_TYPE;
  const typeMeta = damageTypeMeta(dmgType);
  const otherSlot = equippedSlots.findIndex(
    (equippedId, idx) => idx !== slotIndex && equippedId === id,
  );
  const selected = currentValue === id;
  const targetLabel = TARGET_LABELS[bp.target] || bp.target || '—';
  const costText = costSummary(bp);
  const effectText = finalSkillText(bp);
  const categoryLabel = LEARNABLE_SKILL_CATEGORIES[bp.category] || bp.category || '特技';
  const note = selected
    ? `当前已装配 · ${typeMeta.name}系`
    : otherSlot >= 0
      ? `槽位 ${otherSlot + 1} 已装配 · 确认将换位`
      : `${categoryLabel} · ${bp.rank || 'F'}阶 · ${costText}`;
  return {
    value: id,
    name: bp.name,
    category: bp.category || 'tactical',
    categoryLabel,
    rank: bp.rank || 'F',
    damageType: dmgType,
    typeMeta,
    attackMode: attackModeLabel(bp),
    targetLabel,
    costText,
    effectText,
    summary: bp.summary || '',
    retreatSwap: Boolean(bp.retreatSwap),
    selected,
    otherSlot,
    note,
  };
}

function previewMarkup(entry) {
  if (!entry) return '';
  if (!entry.value) {
    return `
      <div class="sk-preview-empty">
        <div class="sk-preview-crest is-none" aria-hidden="true">－</div>
        <h3>卸下当前特技</h3>
        <p>清空本特技槽位的装配，角色出战时将不携带该通用特技。</p>
      </div>
      <footer class="sk-actions">
        <button type="button" class="sk-btn-secondary" data-skill-picker-close>取消</button>
        <button type="button" class="sk-btn-primary" data-skill-picker-confirm>${entry.selected ? '保持空置' : '确认卸下'}</button>
      </footer>`;
  }
  return `
    <div class="sk-preview-body" style="--dmg-color:${entry.typeMeta.color};--dmg-glow:${entry.typeMeta.glow}">
      <div class="sk-preview-top">
        <div class="sk-preview-crest" aria-hidden="true">${damageTypeIcon(entry.damageType, { size: 28 })}</div>
        <div>
          <div class="sk-preview-tags">
            <em>${escapeText(entry.categoryLabel)}</em>
            <em>${escapeText(entry.rank)}阶</em>
            <em class="is-dmg">${escapeText(entry.typeMeta.name)}属性</em>
            ${entry.retreatSwap ? '<em class="is-swap">撤退换入</em>' : ''}
          </div>
          <h3>${escapeText(entry.name)}</h3>
        </div>
      </div>
      ${
        entry.otherSlot >= 0
          ? `<p class="sk-transfer-note">当前正装配于 <strong>特技槽 ${entry.otherSlot + 1}</strong>，确认后将自动调换至本槽位。</p>`
          : ''
      }
      <div class="sk-stat-grid">
        <div class="sk-stat-chip"><span>攻击方式</span><b>${escapeText(entry.attackMode)}</b></div>
        <div class="sk-stat-chip"><span>作用目标</span><b>${escapeText(entry.targetLabel)}</b></div>
        <div class="sk-stat-chip"><span>消耗代价</span><b>${escapeText(entry.costText)}</b></div>
        <div class="sk-stat-chip"><span>战技流派</span><b>${escapeText(entry.categoryLabel)}</b></div>
      </div>
      <div class="sk-effect-box">
        <small>战斗效果规则</small>
        <p>${escapeText(entry.effectText || '暂无额外效果说明。')}</p>
      </div>
      ${
        entry.summary
          ? `<div class="sk-effect-box is-summary">
              <small>战术说明</small>
              <p>${escapeText(entry.summary)}</p>
            </div>`
          : ''
      }
    </div>
    <footer class="sk-actions">
      <button type="button" class="sk-btn-secondary" data-skill-picker-close>取消</button>
      <button type="button" class="sk-btn-primary" data-skill-picker-confirm>${entry.selected ? '保持当前' : '确认装配'}</button>
    </footer>`;
}

/** Centered two-column universal skill picker modal matching equipment-picker UX. */
export function createSkillPicker(context) {
  const { events, session } = context;
  const panel = document.createElement('dialog');
  panel.id = 'skill-picker';
  panel.className = 'sk-mask';
  panel.setAttribute('aria-label', '通用特技装配');
  panel.innerHTML =
    '<div class="sk-dialog"><header class="sk-head"><div><small class="sk-kicker">PREPARATION / 战技装配</small><h2>选择通用特技</h2></div><button type="button" class="sk-close" data-skill-picker-close aria-label="关闭窗口">×</button></header><div class="sk-filters" role="tablist" aria-label="特技分类筛选"></div><div class="sk-body"><div class="sk-list"></div><aside class="sk-preview"></aside></div></div>';

  let source = null;
  let focusedValue = '';
  let activeCategory = 'all';
  let entries = [];
  let focusRestoreCleanup = null;

  function clearFocusRestoreWatch() {
    focusRestoreCleanup?.();
    focusRestoreCleanup = null;
  }

  function focusSlot(select) {
    const slot = select?.closest('.fe-equip-slot');
    if (!slot?.isConnected) return false;
    slot.focus({ preventScroll: true });
    return document.activeElement === slot;
  }

  function findSource(characterId, slotIndex) {
    return (
      [...document.querySelectorAll('[data-universal-skill-character]')].find(
        (select) =>
          select.dataset.universalSkillCharacter === characterId &&
          select.dataset.universalSkillSlot === String(slotIndex),
      ) || null
    );
  }

  function createFocusRestorer(select, watchRender = false) {
    const charId = select?.dataset?.universalSkillCharacter;
    const slotIndex = select?.dataset?.universalSkillSlot;
    if (watchRender && charId) {
      clearFocusRestoreWatch();
      const host = document.querySelector('#prepare-detail');
      if (host) {
        let timeoutId;
        const finish = () => {
          observer.disconnect();
          window.clearTimeout(timeoutId);
          if (focusRestoreCleanup === finish) focusRestoreCleanup = null;
        };
        const observer = new MutationObserver(() => {
          if (panel.open) return finish();
          const replacement = findSource(charId, slotIndex);
          if (replacement && replacement !== select) {
            finish();
            focusSlot(replacement);
          }
        });
        observer.observe(host, { childList: true, subtree: true });
        timeoutId = window.setTimeout(finish, 5000);
        focusRestoreCleanup = finish;
      }
    }
    return () => focusSlot(findSource(charId, slotIndex) || select);
  }

  function renderFilters() {
    const tabs = [['all', '全部'], ...Object.entries(LEARNABLE_SKILL_CATEGORIES)];
    panel.querySelector('.sk-filters').innerHTML = tabs
      .map(
        ([key, label]) =>
          `<button type="button" role="tab" data-skill-cat="${escapeText(key)}" aria-selected="${activeCategory === key}">${escapeText(label)}</button>`,
      )
      .join('');
  }

  function renderEntries() {
    const visible =
      activeCategory === 'all'
        ? entries
        : entries.filter((entry) => !entry.value || entry.category === activeCategory);
    if (!visible.some((entry) => entry.value === focusedValue)) {
      focusedValue = visible.find((entry) => entry.value)?.value ?? '';
    }
    panel.querySelector('.sk-list').innerHTML = visible
      .map((entry) => {
        const isFocused = entry.value === focusedValue;
        const badge = entry.selected
          ? '当前'
          : entry.otherSlot >= 0
            ? `槽${entry.otherSlot + 1}`
            : entry.value
              ? '›'
              : '清空';
        return `<button type="button" data-skill-picker-value="${escapeText(entry.value)}" aria-pressed="${isFocused}" style="--dmg-color:${entry.typeMeta.color};--dmg-glow:${entry.typeMeta.glow}"><span class="sk-seal">${entry.value ? damageTypeIcon(entry.damageType, { size: 20 }) : '－'}</span><span class="sk-card-copy"><strong>${escapeText(entry.name)}</strong><small>${escapeText(entry.note)}</small><p>${escapeText(entry.effectText)}</p></span><b>${escapeText(badge)}</b></button>`;
      })
      .join('');
    const currentEntry =
      entries.find((entry) => entry.value === focusedValue) || visible[0] || entries[0];
    panel.querySelector('.sk-preview').innerHTML = previewMarkup(currentEntry);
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
    const library = session.ai.library;
    const charId = select.dataset.universalSkillCharacter;
    const slotIndex = Number(select.dataset.universalSkillSlot) || 0;
    const member = library?.characters?.find((c) => c.id === charId);
    const learnedIds = restoreLearnedSkills(library?.learnedSkills);
    const equippedSlots = restoreEquippedSkills(member?.equippedSkills, new Set(learnedIds));
    panel.querySelector('h2').textContent =
      `选择通用特技 · ${member?.setting?.name || ''}（槽位 ${slotIndex + 1}）`;
    entries = ['', ...learnedIds]
      .map((id) => buildEntry(id, slotIndex, equippedSlots, select.value))
      .filter(Boolean);
    focusedValue = select.value || learnedIds[0] || '';
    activeCategory = 'all';
    if (!panel.isConnected) document.body.append(panel);
    if (!panel.open) {
      panel.inert = false;
      panel.showModal();
    }
    renderFilters();
    renderEntries();
  }

  events.on(document.querySelector('#party-panel'), 'click', (event) => {
    const slot = event.target.closest('.fe-equip-slot:not(.is-locked)');
    if (!slot || event.target.closest('#skill-picker')) return;
    const select = slot.querySelector('select[data-universal-skill-character]');
    if (!select) return;
    event.preventDefault();
    open(select);
  });

  events.on(document.querySelector('#party-panel'), 'keydown', (event) => {
    const slot = event.target.closest('.fe-equip-slot:not(.is-locked)');
    if (!slot || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    const select = slot.querySelector('select[data-universal-skill-character]');
    if (select) open(select);
  });

  events.on(panel, 'click', (event) => {
    if (event.target === panel || event.target.closest('[data-skill-picker-close]')) {
      dismiss();
      return;
    }
    if (event.target.closest('[data-skill-picker-confirm]')) {
      commitSelection(focusedValue);
      return;
    }
    const catBtn = event.target.closest('[data-skill-cat]');
    if (catBtn) {
      activeCategory = catBtn.dataset.skillCat;
      renderFilters();
      renderEntries();
      return;
    }
    const choice = event.target.closest('[data-skill-picker-value]');
    if (!choice || !source) return;
    focusedValue = choice.dataset.skillPickerValue;
    renderEntries();
  });

  events.on(panel, 'dblclick', (event) => {
    const choice = event.target.closest('[data-skill-picker-value]');
    if (!choice || !source) return;
    commitSelection(choice.dataset.skillPickerValue);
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
