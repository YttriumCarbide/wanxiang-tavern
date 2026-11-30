import {
  EQUIPMENT_QUALITIES,
  blacksmithSaleFits,
  blacksmithSaleGold,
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
      temperCost(template, instance, Math.min(maxUnlockedEquipmentLevel(library), instance.level + 1)),
    apply: temperEquipment,
  },
  {
    id: 'reforge',
    label: '重铸',
    description: '生成一次怪异炼化候选，同时重洗基础属性、固有技能与孔位。生成候选时扣费；确认替换后镶嵌宝珠无损退回，保留原版不退重铸费用。',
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
  if (template.category === 'gem')
    unavailable = '第四槽宝石只强化探索 DC，不可升级、重铸或出售';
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

function comparisonDetails(item, library) {
  const view = gearWithDecorations(item, library);
  const skills = (view.skillGrants || [])
    .map((grant) => `${DECORATION_POOL.find((entry) => entry.skillId === grant.skillId)?.skillName || grant.skillId} Lv.${grant.points}`)
    .join('、');
  const sockets = (view.sockets || [])
    .map((size, index) => {
      const installed = view.socketedDecorations[index];
      const name = DECORATION_POOL.find((entry) => entry.skillId === installed?.skillId)?.name;
      return `Lv.${size}孔 · ${name || '空'}`;
    })
    .join('；');
  return {
    stats: equipmentDescription({ stats: view.stats || {} }) || '无基础属性',
    skills: skills || '无固有技能',
    sockets: sockets || '无宝珠孔位',
  };
}

function renderComparison(pending, row, library) {
  if (!pending || pending.instanceId !== row.instance.id) return '';
  const before = comparisonDetails(pending.before, library);
  const after = comparisonDetails(pending.after, library);
  const card = (title, values, item) => html`<article class="blacksmith-reforge-card">
    <header><small>${title}</small><strong data-overbudget="${item.rollPercent > 100}">${item.rollPercent > 100 ? `超模 +${item.rollPercent - 100}%` : `炼化倍率 ${escapeText(item.rollPercent ?? 100)}%`}</strong></header>
    <p><b>基础属性</b>${escapeText(values.stats)}</p>
    <p><b>固有技能</b>${escapeText(values.skills)}</p>
    <p><b>孔位与宝珠</b>${escapeText(values.sockets)}</p>
  </article>`;
  return html`<section class="blacksmith-reforge-preview" aria-label="重铸前后对比">
    <header><strong>怪异炼化 · 候选对比</strong><small>费用已扣，确认后才替换原装备</small></header>
    <div class="blacksmith-reforge-columns">
      ${card('原装备', before, pending.before)}
      ${card('新候选', after, pending.after)}
    </div>
    <p class="blacksmith-reforge-warning">确认替换会自动无损退回原孔位中的宝珠；保留原版只会舍弃候选，不返还本次重铸费用。</p>
    <div class="blacksmith-reforge-actions">
      <button type="button" data-reforge-choice="replace">确认替换</button>
      <button type="button" data-reforge-choice="keep">保留原版</button>
    </div>
  </section>`;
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
          <div class="blacksmith-workpiece"></div>
          <div class="blacksmith-vfx">
            <span class="blacksmith-vfx-heat"></span>
            <span class="blacksmith-vfx-sheen"></span>
            <span class="blacksmith-vfx-badge"></span>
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
  const feedback = createEquipmentFeedback(stage, events);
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
      reforge: '怪异炼化完成',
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
          <span><strong>${escapeText(template.name)}</strong><small>Lv.${instance.level} · ${escapeText(wearer || EQUIPMENT_QUALITIES[quality].name)}</small></span>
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
      anvil.innerHTML = html`<div class="blacksmith-item"><div><h3>${escapeText(row.template.name)}</h3><span>第四槽探索宝石 · DC 加成</span></div></div>
        <p>${escapeText(equipmentDescription(row.view))}</p>
        <p>探索宝石与主装备三维分开管理，不可升级、重铸或出售。</p>`;
      return;
    }
    const comparison = renderComparison(pendingReforge, row, library);
    anvil.innerHTML = html`<div class="blacksmith-item">
        <div>
          <h3>${escapeText(row.template.name)}</h3>
          <span>Lv.${row.instance.level} · ${EQUIPMENT_QUALITIES[quality].name} · 极品度 ${row.instance.rollPercent ?? 100}%</span>
        </div>
      </div>
      ${comparison || html`<p>${escapeText(equipmentDescription(row.view))}</p>
        ${row.wearer ? html`<p>${escapeText(row.wearer)}穿戴中</p>` : ''}
        <div class="blacksmith-tools">
          ${SERVICES.map((service) => {
            const { price, unavailable } = smithQuote(service, row, library);
            const amount = `${service.id === 'sell' ? '+' : ''}${price} 金币`;
            return html`<button type="button" data-smith-service="${service.id}" ${busy || unavailable ? 'disabled' : ''}>
              ${service.label} <small>${escapeText(unavailable || amount)}</small>
            </button>`;
          }).join('')}
        </div>`}`;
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
    const pick = event.target.closest('[data-smith-pick]');
    if (pick) {
      if (pendingReforge) return;
      selected = pick.dataset.smithPick;
      setStatus();
      render();
      rack.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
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
        receipt = id === 'sell'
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
          const nextAction = dialog.querySelector(`[data-smith-service="${pendingReforge ? '' : id}"]:enabled`);
          (nextAction || rack.querySelector('[aria-pressed="true"]') || dialog.querySelector('button'))
            ?.focus({ preventScroll: true });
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
