import {
  EQUIPMENT_QUALITIES,
  EQUIPMENT_STATS,
  blacksmithSaleFits,
  blacksmithSaleGold,
  clampEquipmentLevel,
  confirmReforgeEquipment,
  maxUnlockedEquipmentLevel,
  prepareReforgeEquipment,
  reforgeCost,
  resolveEquipmentQuality,
  resolveEquipmentTemplate,
  sellEquipmentToBlacksmith,
  temperCost,
  temperEquipment,
} from '../equipment.js';
import { DECORATION_POOL } from '../content/decorations.js';
import { findEquipmentSkill } from '../content/equipment-skills.js';
import { equipmentSkillBadge, socketSlotIconSvg } from './equipment-icons.js';
import { html } from '../shared/html.js';
import { equipmentDescription } from '../skill-text.js';
import { escapeText } from '../ui.js';
import { cityServiceArt } from './city-service-art.js';
import { equipmentArt } from './equipment-art.js';
import { createEquipmentFeedback } from './equipment-feedback.js';
import { createBlacksmithFx } from './blacksmith-fx.js';

const SERVICES = Object.freeze([
  {
    id: 'temper',
    label: '升级',
    description: '稳定提高装备等级与基础属性，不改变固有技能、孔位或镶嵌宝珠。',
    cost: (template, instance, library) =>
      temperCost(
        template,
        instance,
        Math.min(maxUnlockedEquipmentLevel(library), instance.level + 1),
      ),
    apply: temperEquipment,
  },
  {
    id: 'reforge',
    label: '重铸',
    description:
      '生成一次局部重铸候选，预览 2～4 项属性、技能或孔位变化。生成候选时扣费；确认替换后已镶嵌宝珠无损退回，保留原装备不退重铸费用。',
    cost: reforgeCost,
  },
  {
    id: 'sell',
    label: '出售',
    description: '交出卸下的装备并获得金币；镶嵌宝珠会自动退回宝珠背包。',
    cost: blacksmithSaleGold,
    apply: sellEquipmentToBlacksmith,
  },
]);

function gearWithDecorations(instance, library) {
  const decorationById = new Map(
    (library.equipment.decorations || []).map((entry) => [entry.id, entry]),
  );
  return {
    ...instance,
    socketedDecorations: (instance.socketedDecorationIds || []).map((id) => {
      const decoration = decorationById.get(id);
      const definition = DECORATION_POOL.find((entry) => entry.id === decoration?.decorationId);
      return definition ? { skillId: definition.skillId, points: definition.points } : null;
    }),
  };
}

function smithQuote(service, { instance, template, wearer }, library) {
  const price = service.cost(template, instance, library);
  let unavailable = '';
  if (template.category === 'gem') unavailable = '第四槽宝石只强化探索 DC，不可升级、重铸或出售';
  else if (service.id === 'sell') {
    if (wearer) unavailable = '请先卸下装备';
    else if (!blacksmithSaleFits(library, template)) unavailable = '金币将超过持有上限';
  } else if (service.id === 'temper') {
    const limit = maxUnlockedEquipmentLevel(library);
    if (instance.level >= limit) unavailable = `已达升级上限 Lv.${limit}`;
  }
  if (service.id !== 'sell' && !unavailable && (library.inventory.gold || 0) < price)
    unavailable = '金币不足';
  return { price, unavailable };
}

function changeDirection(change) {
  if (!change) return 'same';
  const difference = Number(change.after || 0) - Number(change.before || 0);
  return difference > 0 ? 'up' : difference < 0 ? 'down' : 'same';
}

function reforgeChangeLabel(change) {
  if (change.type === 'stat') {
    const label = EQUIPMENT_STATS[change.key] || change.key;
    return (
      label +
      ' ' +
      (change.before ? '+' + change.before : '—') +
      ' → ' +
      (change.after ? '+' + change.after : '—')
    );
  }
  if (change.type === 'skill') {
    const skill = findEquipmentSkill(change.skillId);
    return (
      (skill?.name || change.skillId) +
      ' ' +
      (change.before || 0) +
      ' → ' +
      (change.after || 0) +
      '级'
    );
  }
  return (
    '孔位 ' +
    (change.index + 1) +
    ' ' +
    (change.before ? change.before + '级' : '未开') +
    ' → ' +
    (change.after ? change.after + '级' : '未开')
  );
}

function comparisonCard(title, item, side, changes, library) {
  const view = gearWithDecorations(item, library);
  const getChange = (type, key) =>
    changes.find(
      (change) =>
        change.type === type &&
        (type === 'socket'
          ? change.index === key
          : type === 'stat'
            ? change.key === key
            : change.skillId === key),
    );
  const stats =
    [...new Set(Object.keys(view.stats || {}))]
      .map((key) => {
        const change = getChange('stat', key);
        const direction = changeDirection(change);
        const value = Number(view.stats[key]) || 0;
        return (
          '<li data-diff="' +
          direction +
          '"><span>' +
          (direction === 'up' ? '+' : direction === 'down' ? '−' : '') +
          escapeText(EQUIPMENT_STATS[key] || key) +
          '</span><strong>' +
          (value ? '+' + value : '—') +
          '</strong></li>'
        );
      })
      .join('') || '<li class="is-empty">无基础属性</li>';
  const scaleLevel = clampEquipmentLevel(view.level || 1);
  const skills =
    (view.skillGrants || [])
      .map((grant) => {
        const change = getChange('skill', grant.skillId);
        return (
          '<li data-diff="' +
          changeDirection(change) +
          '">' +
          equipmentSkillBadge(grant.skillId, grant.points, {
            className: 'blacksmith-skill-diff',
            scaleLevel,
          }) +
          '</li>'
        );
      })
      .join('') || '<li class="is-empty">无固有技能</li>';
  const sockets =
    (view.sockets || [])
      .map((size, index) => {
        const change = getChange('socket', index);
        const installed = view.socketedDecorations[index];
        const decoration = DECORATION_POOL.find((entry) => entry.skillId === installed?.skillId);
        return (
          '<li data-diff="' +
          changeDirection(change) +
          '">' +
          socketSlotIconSvg(size, decoration) +
          '<span>孔位 ' +
          (index + 1) +
          ' · ' +
          size +
          '级 · ' +
          escapeText(decoration?.name || '空') +
          '</span></li>'
        );
      })
      .join('') || '<li class="is-empty">无宝珠孔位</li>';
  const used = Math.round(item.budget?.used || 0);
  const total = Math.round(item.budget?.total || 0);
  return (
    '<article class="blacksmith-reforge-card" data-side="' +
    side +
    '"><header><strong>' +
    title +
    '</strong>' +
    (total ? '<small>潜能 ' + used + ' / ' + total + '</small>' : '') +
    '</header>' +
    '<section><h4>基础属性</h4><ul class="blacksmith-diff-list">' +
    stats +
    '</ul></section>' +
    '<section><h4>固有技能</h4><ul class="blacksmith-skill-list">' +
    skills +
    '</ul></section>' +
    '<section><h4>孔位</h4><ul class="blacksmith-socket-list">' +
    sockets +
    '</ul></section></article>'
  );
}

function compareGearDimensions(before, after) {
  const changes = [];
  const add = (identity, original, candidate) => {
    if (original !== candidate) changes.push({ ...identity, before: original, after: candidate });
  };
  for (const key of new Set([...Object.keys(before.stats), ...Object.keys(after.stats)])) {
    add({ type: 'stat', key }, before.stats[key] || 0, after.stats[key] || 0);
  }
  const beforeSkills = new Map(
    (before.skillGrants || []).map(({ skillId, points }) => [skillId, points]),
  );
  const afterSkills = new Map(after.skillGrants.map(({ skillId, points }) => [skillId, points]));
  for (const skillId of new Set([...beforeSkills.keys(), ...afterSkills.keys()])) {
    add({ type: 'skill', skillId }, beforeSkills.get(skillId) || 0, afterSkills.get(skillId) || 0);
  }
  const beforeSockets = before.sockets || [];
  for (let index = 0; index < Math.max(beforeSockets.length, after.sockets.length); index += 1) {
    add({ type: 'socket', index }, beforeSockets[index] || 0, after.sockets[index] || 0);
  }
  return changes;
}

function renderComparison(pending, row, library) {
  if (!pending || pending.instanceId !== row.instance.id) return '';
  const changes = compareGearDimensions(pending.before, pending.after);
  const summary = changes
    .map(
      (change) =>
        '<li data-diff="' +
        changeDirection(change) +
        '"><b>' +
        (changeDirection(change) === 'up' ? '+' : changeDirection(change) === 'down' ? '−' : '·') +
        '</b>' +
        escapeText(reforgeChangeLabel(change)) +
        '</li>',
    )
    .join('');
  const refundCount = (
    pending.before.socketedDecorationIds ||
    pending.before.socketed ||
    []
  ).filter(Boolean).length;
  return (
    '<section class="blacksmith-reforge-preview" aria-label="重铸前后对照"><header><strong>重铸预览 · 锻造变化对照</strong><small>候选以初始形态生成，确认后才替换当前装备</small></header>' +
    '<ul class="blacksmith-change-summary">' +
    (summary || '<li>属性、技能和孔位与当前装备一致</li>') +
    '</ul><div class="blacksmith-reforge-columns">' +
    comparisonCard('原装备', pending.before, 'before', changes, library) +
    comparisonCard('新候选', pending.after, 'after', changes, library) +
    '</div>' +
    (refundCount
      ? '<p class="blacksmith-reforge-warning" role="note">确认替换后，已镶嵌的 ' +
        refundCount +
        ' 颗宝珠将无损退回背包。</p>'
      : '') +
    '<p class="blacksmith-reforge-note">保留原装备会舍弃候选，本次重铸费用不退还。</p><div class="blacksmith-reforge-actions">' +
    '<button type="button" data-reforge-choice="replace">确认替换</button><button type="button" data-reforge-choice="keep">保留原装备</button></div></section>'
  );
}

export function createBlacksmith(context, commitEquipment, refreshEquipment) {
  const { events, session } = context;
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('../../styles/blacksmith.css', import.meta.url).href;
  document.head.append(stylesheet);

  const dialog = document.createElement('dialog');
  dialog.id = 'city-blacksmith';
  dialog.className = 'city-service-dialog';
  dialog.setAttribute('aria-labelledby', 'blacksmith-title');
  dialog.innerHTML = html`<header class="city-service-head">
      <button type="button" data-smith-back hidden aria-label="返回装备清单">← 装备</button>
      <div class="blacksmith-heading">
        <svg class="blacksmith-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <path d="m7 5 7 7-3 3-7-7m8 8 9-9 6 6-9 9m-8-5-6 10h17l-3-7m-8-3-3 3" />
          <path d="M7 26h20" />
        </svg>
        <h2 id="blacksmith-title">铁匠铺</h2>
      </div>
      <span data-smith-wallet></span>
      <form method="dialog"><button type="submit" aria-label="离开铁匠铺">×</button></form>
    </header>
    <div class="blacksmith-floor">
      <div class="blacksmith-rack" aria-label="装备架"></div>
      <div class="blacksmith-workbench">
        <div class="blacksmith-stage" data-forge-reserve="true" aria-hidden="true">
          <div class="blacksmith-anvil-rig">
            <span class="blacksmith-impact-point"></span>
            <div class="blacksmith-workpiece"></div>
            <div class="blacksmith-vfx">
              <span class="blacksmith-vfx-heat"></span>
              <span class="blacksmith-vfx-sheen"></span>
              <span class="blacksmith-vfx-badge"></span>
            </div>
          </div>
        </div>
        <section class="blacksmith-anvil" aria-label="待加工装备"></section>
      </div>
    </div>
    <p class="city-service-status" role="status" aria-live="polite"></p>`;
  document.body.append(dialog);
  const rack = dialog.querySelector('.blacksmith-rack');
  const anvil = dialog.querySelector('.blacksmith-anvil');
  const status = dialog.querySelector('[role="status"]');
  const stage = dialog.querySelector('.blacksmith-stage');
  const workpiece = stage.querySelector('.blacksmith-workpiece');
  const vfxBadge = stage.querySelector('.blacksmith-vfx-badge');
  const feedback = createEquipmentFeedback(stage.querySelector('.blacksmith-anvil-rig'), events);
  const fx = createBlacksmithFx(stage);
  const getLibrary = () => session.ai.library;
  let selected = '';
  let busy = false;
  let visit = 0;
  let fxTimer = null;
  let pendingReforge = null;

  function clearForgeVfx() {
    clearTimeout(fxTimer);
    fxTimer = null;
    delete stage.dataset.forgeFx;
    if (vfxBadge) vfxBadge.textContent = '';
  }

  function playForgeVfx(serviceId, level) {
    clearForgeVfx();
    const badges = {
      temper: `升级完成 · Lv.${level || 1}`,
      reforge: '重铸完成',
    };
    if (vfxBadge) vfxBadge.textContent = badges[serviceId] || '锻造完成';
    void stage.offsetWidth;
    stage.dataset.forgeFx = serviceId;
    fx.trigger(serviceId);
    fxTimer = setTimeout(() => {
      if (!session.runtime.disposed) clearForgeVfx();
    }, 1650);
  }

  function setStatus(state = '', message = '') {
    dialog.dataset.smithState = state;
    status.textContent = message;
  }

  function inventoryRows() {
    const library = getLibrary();
    const wearers = new Map();
    for (const member of library.characters) {
      for (const id of member.equipment || []) if (id) wearers.set(id, member.setting.name);
    }
    return library.equipment.owned.flatMap((instance) => {
      const template = resolveEquipmentTemplate(library, instance.templateId);
      if (!template) return [];
      const view = {
        ...template,
        ...gearWithDecorations(instance, library),
        id: instance.id,
        templateId: template.id,
        category: template.category,
        level: instance.level || template.level || 1,
        quality: instance.quality || template.quality,
      };
      return [{ instance, template, view, wearer: wearers.get(instance.id) || '' }];
    });
  }

  function render() {
    const library = getLibrary();
    const rows = inventoryRows();
    const row = rows.find(({ instance }) => instance.id === selected) || rows[0];
    selected = row?.instance.id || '';
    if (pendingReforge && !rows.some(({ instance }) => instance.id === pendingReforge.instanceId))
      pendingReforge = null;
    dialog.querySelector('[data-smith-wallet]').textContent = `金币 ${library.inventory.gold || 0}`;
    rack.innerHTML = rows
      .map(({ instance, template, view, wearer }) => {
        const quality = resolveEquipmentQuality(view.quality, template.price);
        return html`<button
          type="button"
          data-smith-pick="${escapeText(instance.id)}"
          data-smith-category="${escapeText(template.category)}"
          aria-pressed="${instance.id === selected}"
          ${pendingReforge && pendingReforge.instanceId !== instance.id ? 'disabled' : ''}
        >
          ${equipmentArt(view, quality)}
          <span
            ><strong>${escapeText(template.name)}</strong
            ><small
              >Lv.${instance.level} ·
              ${escapeText(wearer || EQUIPMENT_QUALITIES[quality].name)}</small
            ></span
          >
        </button>`;
      })
      .join('');
    if (!row) {
      workpiece.replaceChildren();
      anvil.innerHTML = '<p>行囊中没有装备。</p>';
      return;
    }
    const quality = resolveEquipmentQuality(row.view.quality, row.template.price);
    workpiece.innerHTML = equipmentArt(row.view, quality);
    if (row.template.category === 'gem') {
      anvil.innerHTML = html`<div class="blacksmith-item">
          <div>
            <h3>${escapeText(row.template.name)}</h3>
            <span>第四槽探索宝石 · DC 加成</span>
          </div>
        </div>
        <p>${escapeText(equipmentDescription(row.view))}</p>
        <p>探索宝石与主装备三维分开管理，不可升级、重铸或出售。</p>`;
      return;
    }
    const comparison = renderComparison(pendingReforge, row, library);
    anvil.innerHTML = html`<div class="blacksmith-item">
        <div>
          <h3>${escapeText(row.template.name)}</h3>
          <span>Lv.${row.instance.level} · ${EQUIPMENT_QUALITIES[quality].name}</span>
        </div>
      </div>
      ${
        comparison ||
        html`<p>${escapeText(equipmentDescription(row.view))}</p>
          ${row.wearer ? html`<p>${escapeText(row.wearer)}穿戴中</p>` : ''}
          <div class="blacksmith-tools">
            ${SERVICES.map((service) => {
              const { price, unavailable } = smithQuote(service, row, library);
              const amount = `${service.id === 'sell' ? '+' : ''}${price} 金币`;
              return html`<button
                type="button"
                data-smith-service="${service.id}"
                ${busy || unavailable ? 'disabled' : ''}
              >
                ${service.label} <small>${escapeText(unavailable || amount)}</small>
              </button>`;
            }).join('')}
          </div>`
      }`;
  }

  events.on(dialog, 'click', async (event) => {
    const choice = event.target.closest('[data-reforge-choice]');
    if (choice) {
      if (busy || !pendingReforge || session.runtime.mode !== 'inn') return;
      if (choice.dataset.reforgeChoice === 'keep') {
        pendingReforge = null;
        setStatus('', '已舍弃重铸候选，原装备和镶嵌宝珠保持不变；重铸费用已使用。');
        render();
        return;
      }
      busy = true;
      const currentLibrary = getLibrary();
      const candidate = pendingReforge;
      try {
        await commitEquipment((draft) => confirmReforgeEquipment(draft, candidate));
        if (!session.runtime.disposed && currentLibrary === getLibrary()) {
          pendingReforge = null;
          setStatus('forged', '已确认替换；原镶嵌宝珠已无损退回背包。');
        }
      } catch (failure) {
        if (!session.runtime.disposed) setStatus('error', failure.message);
      } finally {
        busy = false;
        if (dialog.open && !session.runtime.disposed) {
          render();
          if (!pendingReforge) {
            const updated = inventoryRows().find(({ instance }) => instance.id === selected);
            playForgeVfx('reforge', updated?.instance.level);
            feedback.play('reforge', '', workpiece.querySelector('.equipment-art'));
            context.audio.play('exchange');
          }
        }
        if (!session.runtime.disposed && currentLibrary === getLibrary() && !pendingReforge) {
          context.shell.renderParty?.();
          refreshEquipment();
        }
      }
      return;
    }

    if (busy) return;
    const back = event.target.closest('[data-smith-back]');
    if (back) {
      dialog.dataset.mobileView = 'rack';
      back.hidden = true;
      return;
    }
    const pick = event.target.closest('[data-smith-pick]');
    if (pick) {
      if (pendingReforge) return;
      selected = pick.dataset.smithPick;
      if (document.documentElement.dataset.gameLayout === 'mobile') {
        dialog.dataset.mobileView = 'workbench';
        dialog.querySelector('[data-smith-back]').hidden = false;
      }
      setStatus();
      render();
      if (document.documentElement.dataset.gameLayout === 'mobile')
        dialog.querySelector('[data-smith-back]').focus({ preventScroll: true });
      else rack.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    const action = event.target.closest('[data-smith-service]');
    const id = action?.dataset.smithService;
    const service = SERVICES.find((item) => item.id === id);
    if (!service || session.runtime.mode !== 'inn') return;
    const row = inventoryRows().find(({ instance }) => instance.id === selected);
    if (!row) return;
    const library = getLibrary();
    const { price, unavailable } = smithQuote(service, row, library);
    if (unavailable) return;
    busy = true;
    setStatus();
    const currentVisit = visit;
    const canShowResult = () =>
      !session.runtime.disposed &&
      dialog.open &&
      currentVisit === visit &&
      library === getLibrary() &&
      session.runtime.mode === 'inn';
    let receipt = '';
    try {
      const approved = await feedback.confirm({
        title: `${service.label} · ${row.template.name}`,
        cost: `${id === 'sell' ? '收到' : '支付'} ${price} 金币`,
        description: service.description,
      });
      if (!approved || !canShowResult()) return;
      const freshRow = inventoryRows().find(({ instance }) => instance.id === row.instance.id);
      if (!freshRow) throw Error('未持有该装备实例');
      const quote = smithQuote(service, freshRow, library);
      if (quote.unavailable) throw Error(quote.unavailable);
      if (quote.price !== price) throw Error('报价已更新，请重新确认');
      if (id === 'reforge') {
        const candidate = prepareReforgeEquipment(library, row.instance.id);
        if (candidate.cost !== price) throw Error('重铸报价已更新，请重新确认');
        await commitEquipment((draft) => {
          if ((draft.inventory.gold || 0) < candidate.cost) throw Error('金币不足以重铸');
          draft.inventory.gold -= candidate.cost;
        });
        if (!canShowResult()) return;
        pendingReforge = candidate;
        receipt = '重铸候选已生成，请对比基础属性、固有技能与孔位后选择。';
      } else {
        setStatus('pending', '正在保存交易…');
        const updated = await commitEquipment((draft) => service.apply(draft, row.instance.id));
        if (!canShowResult()) return;
        receipt =
          id === 'sell'
            ? `已出售 · 金币 +${updated} · 镶嵌宝珠已退回背包`
            : `升级完成 · 金币 −${price}`;
      }
    } catch (failure) {
      if (canShowResult()) setStatus('error', failure.message);
    } finally {
      busy = false;
      if (dialog.open && !session.runtime.disposed) {
        const hadActionFocus = document.activeElement === action;
        render();
        if (hadActionFocus) {
          const nextAction = dialog.querySelector(
            `[data-smith-service="${pendingReforge ? '' : id}"]:enabled`,
          );
          (
            nextAction ||
            rack.querySelector('[aria-pressed="true"]') ||
            dialog.querySelector('button')
          )?.focus({ preventScroll: true });
        }
        if (receipt && canShowResult()) {
          setStatus(pendingReforge ? 'preview' : id === 'sell' ? 'sold' : 'forged', receipt);
          if (!pendingReforge && id === 'temper') {
            const updatedRow = inventoryRows().find(({ instance }) => instance.id === selected);
            playForgeVfx(id, updatedRow?.instance.level);
            feedback.play(id, '', workpiece.querySelector('.equipment-art'));
          }
          context.audio.play('exchange');
        }
      }
      if (receipt && !pendingReforge && canShowResult()) {
        context.shell.renderParty?.();
        refreshEquipment();
      }
    }
  });

  events.on(dialog, 'close', () => {
    fx.setActive(false);
    clearForgeVfx();
  });

  return {
    open(cityId) {
      const { name } = cityServiceArt(cityId, context.daily?.scene?.());
      dialog.querySelector('#blacksmith-title').textContent = `${name} · 铁匠铺`;
      if (!dialog.open) {
        visit += 1;
        setStatus();
        clearForgeVfx();
      }
      if (document.documentElement.dataset.gameLayout === 'mobile') {
        dialog.dataset.mobileView = 'rack';
        dialog.querySelector('[data-smith-back]').hidden = true;
      } else delete dialog.dataset.mobileView;
      render();
      if (!dialog.open) {
        dialog.showModal();
        fx.setActive(true);
      }
    },
    dispose() {
      clearForgeVfx();
      fx.dispose();
      feedback.dispose();
      dialog.remove();
      stylesheet.remove();
    },
  };
}
