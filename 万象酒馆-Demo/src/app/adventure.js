import {
  adventureReady,
  adventureTurnContext,
  acceptAdventureReply,
  confirmEventChoice,
  resolveLocalEventChoice,
  applyQuestSpotResult,
} from '../adventure/state.js';
import { bossLines } from '../adventure/patches.js';
import { applyFutureDialogue, dungeonDialogueScenes } from './future-dialogue.js';
import { rpBackground } from '../content/rp-backgrounds.js';
import { claimedEventRewardText, eventReward, eventRewardText } from '../adventure/rewards.js';
import { node2PlayMode, node4PlayMode, skippingAi } from '../generation-options.js';
import { escapeText } from '../ui.js';
import { memoryHash } from '../memory.js';
import { archiveMilestone } from '../archives.js';
import { galIconMarkup } from './gal-icons.js';
import { fallbackChoiceOutcomeText, normalizeSceneOverview } from '../adventure/definition.js';
import { expeditionActs, expeditionNodeType } from '../expedition.js';
import { portraitUrl } from '../portraits.js';
import {
  DC_DEFAULT_DIFFICULTY,
  adjustDcForProtagonist,
  computeMapDc,
  consumeGemReroll,
  dcAttrLabel,
  dcRiskTag,
  effectiveDcAttrs,
  formatMod,
  remainingGemRerolls,
} from '../dc.js';
import {
  CHOICE_TIER_DC_OFFSET,
  DC_ITEM_AID_RULES,
  applyDcPenalty,
  availableDcAidItems,
  consumeDcAidItem,
  formatDcEffectSummary,
  prepareFreeDcContext,
  rerollLocalCheck,
  resolveFixedChoiceCheck,
  settleDcReward,
  settleNode2ChoiceTier,
} from '../dc-rp.js';
import { ITEMS } from '../content/items.js';
import { recordExpeditionHarvest } from '../expedition-harvest.js';
import { html } from '../shared/html.js';

/** One scene controller: rules, rewards and patches belong to the pure adventure modules. */
export function createAdventure(context) {
  const { session, events } = context;
  const root = document.createElement('section');
  root.id = 'rp-scene';
  root.hidden = true;
  root.setAttribute('aria-label', '副本事件');
  const tool = (id, icon, label) =>
    `<button data-rp="${id}" title="${label}" aria-label="${label}">${galIconMarkup(icon, label)}<span>${label}</span></button>`;
  root.innerHTML = `<div class="rp-background" aria-hidden="true"></div><div class="rp-vignette"></div><div class="rp-rays" aria-hidden="true"></div><div class="rp-tilt top" aria-hidden="true"></div><div class="rp-tilt bottom" aria-hidden="true"></div><header class="rp-header"><span data-rp="chapter"></span></header>
    <main class="rp-content"><div class="rp-kicker"></div><h1></h1><p class="rp-description"></p><div class="rp-options"></div><div class="rp-item-aid" hidden></div><div class="rp-confirm-bar" hidden><button type="button" data-rp="confirm-choice">确认此抉择（0 等待判定）</button></div><div class="rp-goals"></div><section class="rp-environment"><h2>周围</h2><div class="rp-spot-actors" hidden></div><p class="rp-spot-notice" hidden></p><div class="rp-spots-grid"></div><dl></dl></section>
    <form class="rp-form" hidden><label for="rp-input">说些什么，或描述你的行动</label><p class="rp-locked-choice" aria-label="已选行动，不可编辑" hidden></p><div><textarea id="rp-input" rows="2" maxlength="10000" placeholder="输入你想说的话，或想做的事……"></textarea><button type="submit" data-rp="send">确认选择</button></div></form>
    <p class="rp-status" role="status"></p></main>
    <div class="rp-left-dock">
      <p class="rp-reward-receipt" role="status" hidden></p>
      <aside class="rp-boss-ready" hidden><strong>主要目标已完成</strong><p>前往最终首领战入口已在下方就绪，也可以继续停留探索。</p><div><button data-rp="stay">继续探索与交流</button></div></aside>
      <nav class="rp-footer"><button data-rp="retry" hidden>重试本次回应</button><button data-rp="skip" hidden>跳过RP（开发者）</button><button data-rp="next" hidden>继续冒险 →</button></nav>
    </div>
    <nav class="rp-bottom-pill-bar" aria-label="事件操作">${tool('compose', 'compose', '发言')}${tool('replay', 'replay', '重读开场')}</nav>`;
  document.body.append(root);
  const background = root.querySelector('.rp-background');
  const bossReady = root.querySelector('.rp-boss-ready');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sceneActive = () => !root.hidden && !root.inert && !session.runtime.disposed;
  const isOldNode2 = () =>
    (book()?.nodeModes?.node2 || node2PlayMode(session.ai.generationOptions)) === 'old';
  const isOldNode4 = () =>
    (book()?.nodeModes?.node4 || node4PlayMode(session.ai.generationOptions)) === 'old';
  function centerBackground() {
    background.style.removeProperty('--rp-x');
    background.style.removeProperty('--rp-y');
  }
  events.on(
    window,
    'pointermove',
    (event) => {
      if (
        !sceneActive() ||
        event.pointerType !== 'mouse' ||
        reduceMotion.matches ||
        document.documentElement.matches('[data-game-layout="mobile"], [data-android-web-view]')
      ) {
        return;
      }
      const { left, top, width, height } = root.getBoundingClientRect();
      if (!width || !height) return;
      const offset = (value, size) => Math.max(-1, Math.min(1, (value / size) * 2 - 1));
      background.style.setProperty('--rp-x', `${offset(event.clientX - left, width) * -9}px`);
      background.style.setProperty('--rp-y', `${offset(event.clientY - top, height) * -6}px`);
    },
    { passive: true },
  );
  events.on(document.documentElement, 'pointerleave', centerBackground);
  events.on(window, 'blur', centerBackground);
  const content = root.querySelector('.rp-content');
  const form = root.querySelector('.rp-form');
  const choiceActorMap = new Map();
  let selectedAidItemId = '';
  let questActorId = '';
  let resolvingSpotIndex = -1;
  let request = null;
  let replyPlayback = null;
  let selected = null;
  let introEpoch = 0;
  let exitAnimation = null;
  let bossReadyExitAnimation = null;
  let draftTimer = null;
  let workspaceOpen = false;
  const TIER_META = Object.freeze({
    steady: Object.freeze({ label: '稳妥', hint: '必付轻代价' }),
    standard: Object.freeze({ label: '常规', hint: '同伴好感' }),
    risky: Object.freeze({ label: '险招', hint: '高回报/伏兵风险' }),
  });
  const find = (selector) =>
    root.querySelector(selector) ||
    content.querySelector(selector) ||
    (form.matches(selector) ? form : form.querySelector(selector));
  const book = () => session.ai.activeScript;
  const trip = () => session.journey.expedition;
  const state = () => trip()?.adventure;
  function partyMembers() {
    const libChars = session.ai.library?.characters || [];
    const ids =
      trip()?.partyIds || book()?.party?.map((m) => m.id) || session.ai.library?.party || [];
    const mapped = ids
      .map((id) => libChars.find((c) => c.id === id) || book()?.party?.find((c) => c.id === id))
      .filter(Boolean);
    if (mapped.length) return mapped;
    const protagId = session.ai.library?.campaign?.protagonistId;
    const fallback = libChars.find((c) => c.id === protagId) || libChars[0];
    return fallback ? [fallback] : [];
  }
  function matchMember(members, ref) {
    if (!ref) return null;
    const key = String(ref).trim();
    return (
      members.find(
        (m) => m.id === key || m.setting?.name === key || m.combat?.name === key || m.name === key,
      ) || null
    );
  }
  function allowedActorsForChoice(choice, members, spec) {
    if (!members.length) return [];
    const requested = [];
    for (const ref of choice?.actors || (spec?.actor ? [spec.actor] : [])) {
      const m = matchMember(members, ref);
      if (m && !requested.some((existing) => existing.id === m.id)) requested.push(m);
    }
    if (requested.length) return requested.slice(0, 2);
    const attr = spec?.attr || 'str';
    const sorted = [...members].sort(
      (a, b) =>
        (effectiveDcAttrs(session.ai.library, b).mods[attr]?.mod ?? 0) -
        (effectiveDcAttrs(session.ai.library, a).mods[attr]?.mod ?? 0),
    );
    return sorted.slice(0, Math.min(2, sorted.length));
  }
  function resolveChoiceActor(choice, members, spec, choiceIndex = 0) {
    const allowed = allowedActorsForChoice(choice, members, spec);
    if (!allowed.length) return null;
    const storedId = choice?.id ? choiceActorMap.get(choice.id) : null;
    if (storedId) {
      const stored = allowed.find((m) => m.id === storedId);
      if (stored) return stored;
    }
    if (choice?.actors?.length === 1) return allowed[0];
    return allowed[choiceIndex % allowed.length] || allowed[0];
  }
  function allOwnedAidItems(library) {
    const bag = library?.inventory?.items || {};
    const list = [];
    for (const [id, rule] of Object.entries(DC_ITEM_AID_RULES)) {
      const count = Number(bag[id]) || 0;
      const item = ITEMS[id];
      if (count <= 0 || !item) continue;
      const scope =
        rule.attrs === 'all' ? '全属性' : rule.attrs.map((k) => dcAttrLabel(k)).join('/');
      list.push({ id, name: item.name, count, bonus: rule.bonus, attrs: rule.attrs, scope });
    }
    return list.sort((a, b) => b.bonus - a.bonus || b.count - a.count);
  }
  function aidItemAppliesToAttr(itemId, attr) {
    if (!itemId) return null;
    const rule = DC_ITEM_AID_RULES[itemId];
    if (!rule) return null;
    if (rule.attrs !== 'all' && !rule.attrs.includes(attr)) return null;
    const count = Number(session.ai.library?.inventory?.items?.[itemId]) || 0;
    return count > 0 ? { id: itemId, bonus: rule.bonus } : null;
  }
  function save() {
    const index = session.ai.library.scripts.findIndex((entry) => entry.id === book()?.id);
    if (index >= 0 && book()?.adventure && !book().recollection)
      session.ai.library.scripts[index] = structuredClone(book());
    context.generation.save();
    context.checkpoint.saveNow();
  }
  function status(text) {
    find('.rp-status').textContent = text;
    context.gal.feedback('adventure', text);
  }
  function compose() {
    if (!sceneActive() || book().recollection) return;
    if (workspaceOpen) {
      context.gal.collapseComposer(false);
      return;
    }
    workspaceOpen = true;
    form.hidden = false;
    context.gal.workspace({
      owner: 'adventure',
      title: book().title,
      persistent: true,
      composer: [form],
      onLayout({ height, collapsed }) {
        if (!sceneActive()) return;
        root.dataset.composer = collapsed ? 'collapsed' : 'open';
        root.style.setProperty('--rp-panel-bottom', collapsed ? '74px' : `${height + 16}px`);
        root.style.setProperty('--rp-pill-bottom', 'max(14px, env(safe-area-inset-bottom))');
        find('[data-rp="compose"]').setAttribute('aria-expanded', String(!collapsed));
      },
      onClose() {
        workspaceOpen = false;
        root.dataset.composer = 'closed';
        root.style.removeProperty('--rp-panel-bottom');
        root.style.removeProperty('--rp-pill-bottom');
        request?.abort();
        form.hidden = true;
        find('[data-rp="compose"]')?.setAttribute('aria-expanded', 'false');
      },
    });
    render();
  }
  function record(speaker, text, stage, id) {
    const history = session.ai.library.history.find((entry) => entry.runId === book()?.runId);
    if (
      !history ||
      book()?.recollection ||
      !text?.trim() ||
      history.lines.some((line) => line.adventureId === id)
    )
      return;
    history.lines.push({ speaker, text, encounter: trip().index, stage, adventureId: id });
    save();
  }
  async function play(text, id) {
    const epoch = introEpoch;
    const expedition = trip();
    await context.gal.play(text, {
      owner: 'adventure',
      title: book().title,
      onRead(line) {
        if (epoch !== introEpoch || expedition !== trip()) return;
        record(line.speaker || '旁白', line.text, 'rp', `${id}:${memoryHash(line.text)}`);
      },
    });
  }
  function adventureReceipt(expedition, dcReceipt, event = false) {
    const base = event ? claimedEventRewardText(expedition) : '';
    const summary = formatDcEffectSummary(dcReceipt?.reward, dcReceipt?.penalty);
    return {
      gains: [...(base ? base.split(' · ') : []), ...summary.gains],
      losses: summary.losses,
    };
  }

  function render() {
    if (!sceneActive() || !state()) return;
    const nodeType = expeditionNodeType(trip());
    const storyOnly = nodeType === 'story';
    const event = nodeType === 'event';
    const acts = expeditionActs(trip());
    const totalActs = acts.length;
    const definition = book().adventure || {};
    const scene = storyOnly
      ? {
          title: book().title || '旅途见闻',
          description:
            totalActs > 1
              ? `第 ${trip().index + 1} / ${totalActs} 幕 · 本幕为纯故事与人物互动，没有战斗与属性检定。你可以先用下方「发言」与同伴交流，也可以直接继续推进。`
              : '纯故事与人物互动章节：没有战斗与属性检定。你可以与同伴交流，或直接结束本幕。',
        }
      : event
        ? definition.event
        : definition.quest;
    const kicker = storyOnly
      ? '纯故事幕 / STORY'
      : event
        ? '旅途片刻 / ENCOUNTER'
        : '歧路之间 / EXPLORE';
    find('[data-rp="chapter"]').textContent =
      `${book().title} · ${trip().index + 1} / ${totalActs}`;
    find('.rp-kicker').textContent = kicker;
    find('h1').textContent = scene.title;
    find('.rp-description').textContent = scene.description;
    find('.rp-description').hidden = false;
    find('.rp-description').classList.toggle('rp-event-introduction', !event);
    find('.rp-options').hidden = storyOnly || !event;
    const replyBusy = !!(request || replyPlayback || resolvingSpotIndex >= 0);
    const receipt = find('.rp-reward-receipt');
    const dcReceipt = storyOnly ? null : event ? state().event.dcReceipt : state().questLastDc;
    const { gains: gainChips, losses: lossChips } = replyBusy
      ? { gains: [], losses: [] }
      : adventureReceipt(trip(), dcReceipt, event);
    const receiptParts = [];
    if (gainChips.length) {
      receiptParts.push(
        html`<div class="rp-receipt-group rp-receipt-group-gain">
          <span class="rp-receipt-title">本次收获</span>
          <div class="rp-receipt-chips">
            ${gainChips.map((chip) => `<span class="rp-receipt-chip is-gain">${escapeText(chip)}</span>`).join('')}
          </div>
        </div>`,
      );
    }
    if (lossChips.length) {
      receiptParts.push(
        html`<div class="rp-receipt-group rp-receipt-group-loss">
          <span class="rp-receipt-title">本次代价</span>
          <div class="rp-receipt-chips">
            ${lossChips.map((chip) => `<span class="rp-receipt-chip is-loss">${escapeText(chip)}</span>`).join('')}
          </div>
        </div>`,
      );
    } else if (event && !replyBusy && state().event.rewardClaimed && !receiptParts.length) {
      receiptParts.push(
        '<div class="rp-receipt-group rp-receipt-group-gain"><span class="rp-receipt-chip is-gain">本次事件已结算</span></div>',
      );
    }
    const receiptKey = `${gainChips.join('|')}::${lossChips.join('|')}`;
    receipt.hidden = receiptParts.length === 0;
    receipt.innerHTML = receiptParts.join('');
    if (!receipt.hidden && receipt.dataset.lastReceiptKey !== receiptKey) {
      receipt.dataset.lastReceiptKey = receiptKey;
      receipt.dataset.tone =
        gainChips.length && lossChips.length ? 'mixed' : lossChips.length ? 'loss' : 'gain';
      receipt.classList.remove('is-pulsing');
      void receipt.offsetWidth;
      receipt.classList.add('is-pulsing');
    } else if (receipt.hidden) {
      delete receipt.dataset.lastReceiptKey;
      delete receipt.dataset.tone;
      receipt.classList.remove('is-pulsing');
    }
    find('.rp-goals').hidden = storyOnly || event;
    find('.rp-environment').hidden = storyOnly || event;
    const aidBox = find('.rp-item-aid');
    const confirmBar = find('.rp-confirm-bar');
    if (storyOnly) {
      aidBox.hidden = true;
      confirmBar.hidden = true;
    }

    const resolved = storyOnly ? true : event && state().event.resolved;
    const members = partyMembers();
    const pickedChoice = event ? scene.choices.find((item) => item.id === selected) : null;
    const mapOrLevel = trip()?.exploration?.map || trip()?.exploration?.level || null;
    const spotsActorsBox = find('.rp-spot-actors');
    const spotsNoticeEl = find('.rp-spot-notice');
    const spotsGrid = find('.rp-spots-grid');

    if (event) {
      const oldNode2 = isOldNode2();
      let pickedAttr = null;
      find('.rp-options').innerHTML = scene.choices
        .filter((choice) => !state().event.resolved || choice.id === selected)
        .map((choice) => {
          const index = scene.choices.indexOf(choice);
          const tier = choice.tier || ['steady', 'standard', 'risky', 'standard'][index % 4];
          const tierMeta = TIER_META[tier] || TIER_META.standard;
          const tierOffset = oldNode2 ? 0 : CHOICE_TIER_DC_OFFSET[tier] || 0;
          const rawSpec =
            choice.dcCheck ||
            (choice.attr ? { attr: choice.attr, dc: choice.dc ?? DC_DEFAULT_DIFFICULTY } : null);
          const attr = rawSpec?.attr || ['str', 'wis', 'dex', 'cha'][index % 4];
          if (choice.id === selected) pickedAttr = attr;
          const baseDc = computeMapDc(
            mapOrLevel,
            Math.max(0, index),
            rawSpec?.dc ?? DC_DEFAULT_DIFFICULTY,
          );
          const dc = adjustDcForProtagonist(session.ai.library, baseDc + tierOffset);
          const spec = { ...rawSpec, attr, dc };
          const allowed = allowedActorsForChoice(choice, members, spec);
          const activeActor =
            (resolved && state().event.choiceCheck?.actorId
              ? members.find((m) => m.id === state().event.choiceCheck.actorId)
              : null) || resolveChoiceActor(choice, members, spec, index);
          if (activeActor) choiceActorMap.set(choice.id, activeActor.id);
          const mod = activeActor
            ? (effectiveDcAttrs(session.ai.library, activeActor).mods[attr]?.mod ?? 0)
            : 0;
          const aidApplied =
            choice.id === selected && !resolved
              ? aidItemAppliesToAttr(selectedAidItemId, attr)
              : null;
          const risk = dcRiskTag(mod + (aidApplied?.bonus || 0), dc);
          const tierBadge = oldNode2
            ? ''
            : `<span class="rp-tier-badge" data-tier="${escapeText(tier)}">${escapeText(tierMeta.label)} · ${escapeText(tierMeta.hint)}</span>`;
          const dcTag = `<b class="rp-dc-tag" data-risk="${escapeText(risk.key)}">DC ${dc} · ${escapeText(dcAttrLabel(attr))} (${escapeText(formatMod(mod + (aidApplied?.bonus || 0)))}) · ${escapeText(risk.label)}</b>`;
          const actorsMarkup = allowed.length
            ? `<div class="rp-choice-actors" aria-label="适配角色">${allowed
                .map((member) => {
                  const mMod = effectiveDcAttrs(session.ai.library, member).mods[attr]?.mod ?? 0;
                  const actorName = member.setting?.name || member.name || member.id;
                  const thumb = portraitUrl(member.combat || member) || '';
                  const isCurrent = member.id === activeActor?.id;
                  const inner = `${thumb ? `<img src="${thumb}" alt="" onerror="this.remove()">` : ''}<span>${escapeText(actorName)}</span><small>${escapeText(formatMod(mMod))}</small>`;
                  return allowed.length > 1 && !resolved && !replyBusy
                    ? `<button type="button" class="rp-choice-actor-pill" data-rp-actor="${escapeText(member.id)}" data-rp-actor-choice="${escapeText(choice.id)}" aria-pressed="${isCurrent}">${inner}</button>`
                    : `<span class="rp-choice-actor-pill is-locked" data-active="${isCurrent}">${inner}</span>`;
                })
                .join('')}</div>`
            : '';
          return `<div class="rp-choice-row" data-selected="${selected === choice.id}">${actorsMarkup}<button type="button" data-rp-choice="${choice.id}" aria-pressed="${selected === choice.id}" ${(state().event.choiceId && state().event.choiceId !== choice.id) || replyBusy || state().event.resolved ? 'disabled' : ''}><span class="ev-ch-mark" aria-hidden="true">◆</span><span class="rp-choice-number">0${index + 1}</span><span class="ev-ch-body"><strong>${escapeText(choice.label)}${tierBadge}</strong><small>${escapeText(choice.detail)}</small></span>${dcTag}</button></div>`;
        })
        .join('');

      const aidItems =
        !resolved && pickedChoice && pickedAttr
          ? availableDcAidItems(session.ai.library, pickedAttr)
          : [];
      if (selectedAidItemId && !aidItems.some((item) => item.id === selectedAidItemId)) {
        selectedAidItemId = '';
      }
      aidBox.hidden = resolved || !pickedChoice || !aidItems.length;
      aidBox.innerHTML = aidBox.hidden
        ? ''
        : `<span class="rp-aid-label">行囊辅助（限 1 件）：</span>${aidItems
            .map(
              (item) =>
                `<button type="button" class="rp-aid-pill" data-rp-aid="${escapeText(item.id)}" aria-pressed="${selectedAidItemId === item.id}" ${replyBusy ? 'disabled' : ''}>${escapeText(item.name)} <b>+${item.bonus}</b> <small>×${item.count}</small></button>`,
            )
            .join('')}`;
      confirmBar.hidden = resolved || !pickedChoice;
      const confirmBtn = confirmBar.querySelector('[data-rp="confirm-choice"]');
      if (confirmBtn) {
        confirmBtn.disabled = replyBusy || !pickedChoice;
        confirmBtn.textContent = oldNode2
          ? '确认此抉择（实时对话判定）'
          : '确认此抉择（0 等待判定）';
      }
      spotsActorsBox.hidden = true;
      spotsNoticeEl.hidden = true;
      spotsGrid.replaceChildren();
    } else if (!storyOnly) {
      const oldNode4 = isOldNode4();
      confirmBar.hidden = true;
      find('.rp-goals').innerHTML = scene.goals
        .map((goal) => {
          const progress = state().goals[goal.id];
          return `<article data-status="${progress.status}"><span>${progress.status === 'completed' ? '✓' : progress.status === 'failed' ? '—' : '◇'}</span><h2>${escapeText(goal.title)}${goal.required ? '' : '<small>可选</small>'}</h2></article>`;
        })
        .join('');

      const overview = normalizeSceneOverview(scene.overview, scene.description);
      const overviewList = find('.rp-environment dl');
      if (oldNode4) {
        spotsActorsBox.hidden = true;
        spotsActorsBox.replaceChildren();
        aidBox.hidden = true;
        aidBox.replaceChildren();
        spotsNoticeEl.hidden = true;
        spotsGrid.replaceChildren();
        find('.rp-environment h2').textContent = '周围';
        overviewList.hidden = false;
        overviewList.innerHTML = overview
          .map(
            (item) =>
              `<div><dt>${escapeText(item.location)}</dt><dd>${escapeText(item.detail)}</dd></div>`,
          )
          .join('');
      } else {
        const spotsState = (state().questSpots ||= {
          status: 'idle',
          items: [],
          investigated: {},
          error: '',
        });
        if (!questActorId || !members.some((m) => m.id === questActorId)) {
          questActorId = members[0]?.id || '';
        }
        spotsActorsBox.hidden = !members.length;
        spotsActorsBox.innerHTML = members.length
          ? `<span class="rp-aid-label">调查人选：</span>${members
              .map((member) => {
                const actorName = member.setting?.name || member.name || member.id;
                const thumb = portraitUrl(member.combat || member) || '';
                const active = member.id === questActorId;
                return `<button type="button" class="rp-choice-actor-pill" data-rp-quest-actor="${escapeText(member.id)}" aria-pressed="${active}" ${replyBusy ? 'disabled' : ''}>${thumb ? `<img src="${thumb}" alt="" onerror="this.remove()">` : ''}<span>${escapeText(actorName)}</span></button>`;
              })
              .join('')}`
          : '';

        const ownedAid = allOwnedAidItems(session.ai.library);
        if (selectedAidItemId && !ownedAid.some((item) => item.id === selectedAidItemId)) {
          selectedAidItemId = '';
        }
        aidBox.hidden = !ownedAid.length;
        aidBox.innerHTML = aidBox.hidden
          ? ''
          : `<span class="rp-aid-label">行囊辅助：</span>${ownedAid
              .map(
                (item) =>
                  `<button type="button" class="rp-aid-pill" data-rp-aid="${escapeText(item.id)}" aria-pressed="${selectedAidItemId === item.id}" ${replyBusy ? 'disabled' : ''}>${escapeText(item.name)} <b>+${item.bonus}${escapeText(item.scope)}</b> <small>×${item.count}</small></button>`,
              )
              .join('')}`;

        find('.rp-environment h2').textContent = '点击一处线索展开调查';
        overviewList.hidden = true;
        overviewList.replaceChildren();

        if (resolvingSpotIndex >= 0 || spotsState.status === 'loading') {
          spotsNoticeEl.hidden = false;
          spotsNoticeEl.className = 'rp-spot-notice is-loading';
          spotsNoticeEl.textContent = '调查内容正在生成中，请稍候…（就绪后将自动展开调查）';
        } else if (spotsState.status === 'error') {
          spotsNoticeEl.hidden = false;
          spotsNoticeEl.className = 'rp-spot-notice is-error';
          spotsNoticeEl.innerHTML = `<span>调查生成失败：${escapeText(spotsState.error || '请重试')}</span><button type="button" data-rp="retry-spots">重新生成</button>`;
        } else {
          spotsNoticeEl.hidden = true;
        }

        const activeMember = members.find((m) => m.id === questActorId) || members[0] || null;
        spotsGrid.innerHTML = overview
          .map((item, idx) => {
            const spot = spotsState.items?.[idx] || null;
            const recordEntry = spotsState.investigated?.[idx] || null;
            const done = Boolean(recordEntry);
            const attr = spot?.attr || ['wis', 'int', 'dex', 'cha'][idx % 4];
            const baseDc = computeMapDc(mapOrLevel, idx, 8);
            const dc = adjustDcForProtagonist(session.ai.library, baseDc + (spot?.dcOffset || 0));
            const mod = activeMember
              ? (effectiveDcAttrs(session.ai.library, activeMember).mods[attr]?.mod ?? 0)
              : 0;
            const aidApplied = !done ? aidItemAppliesToAttr(selectedAidItemId, attr) : null;
            const risk = dcRiskTag(mod + (aidApplied?.bonus || 0), dc);
            const metaBadge = spot
              ? `<b class="rp-dc-tag" data-risk="${escapeText(risk.key)}">DC ${dc} · ${escapeText(dcAttrLabel(attr))} · ${escapeText(risk.label)}</b>`
              : '<b class="rp-dc-tag" data-risk="even">生成就绪后检定</b>';
            const stateBadge = done
              ? `<span class="rp-spot-done" data-success="${Boolean(recordEntry.success)}">${recordEntry.success ? '✓ 已查明' : '△ 已探查'}</span>`
              : '';
            const clueLine =
              done && recordEntry.clueReveal
                ? `<p class="rp-spot-clue">线索：${escapeText(recordEntry.clueReveal)}</p>`
                : '';
            return `<button type="button" class="rp-spot-card" data-rp-spot="${idx}" data-done="${done}" ${done || replyBusy ? 'disabled' : ''}><div class="rp-spot-head"><strong>${escapeText(spot?.label || item.location)}</strong>${stateBadge}${metaBadge}</div><small>${escapeText(spot?.actionPrompt || item.detail)}</small>${clueLine}</button>`;
          })
          .join('');
      }
    }
    const choice = event && !resolved ? pickedChoice : null;
    find('.rp-locked-choice').hidden = !choice;
    find('.rp-locked-choice').textContent = choice ? `已选：${choice.label}` : '';
    find('[data-rp="send"]').setAttribute('aria-label', event && !resolved ? '确认选择' : '发送');
    find('[data-rp="send"]').disabled = replyBusy || (event && !resolved && !selected);
    const inputEl = find('#rp-input');
    inputEl.placeholder =
      !storyOnly && !event && isOldNode4()
        ? '结合周围线索，写下让谁出手、用什么办法破局或怎么套话……'
        : '输入你想说的话，或想做的事……';
    inputEl.disabled = replyBusy;
    const nextReady = storyOnly ? true : event ? resolved : adventureReady(definition, state());
    find('[data-rp="next"]').hidden = !nextReady;
    find('[data-rp="next"]').disabled = replyBusy;
    const nextActType = acts[trip().index + 1];
    find('[data-rp="next"]').textContent = storyOnly
      ? trip().index + 1 >= totalActs
        ? '结束本章节 →'
        : nextActType === 'battle' || nextActType === 'boss'
          ? '进入下一幕战斗 →'
          : '继续下一幕剧情 →'
      : event
        ? '继续冒险 →'
        : '进入Boss战 →';
    find('[data-rp="skip"]').hidden =
      book().recollection === true || !skippingAi(session.ai.generationOptions);
    find('[data-rp="skip"]').disabled = replyBusy;
  }
  function ready() {
    if (
      expeditionNodeType(trip()) !== 'quest' ||
      !adventureReady(book().adventure, state()) ||
      state().readyPrompted
    )
      return;
    state().readyPrompted = true;
    cancelBossReadyExitAnimation();
    bossReady.inert = false;
    bossReady.removeAttribute('aria-hidden');
    bossReady.hidden = false;
    save();
  }
  function cancelBossReadyExitAnimation() {
    const animation = bossReadyExitAnimation;
    bossReadyExitAnimation = null;
    animation?.cancel();
    delete bossReady.dataset.leaving;
    bossReady.style.removeProperty('--rp-ready-depart-opacity');
  }
  function hideBossReady() {
    cancelBossReadyExitAnimation();
    bossReady.hidden = true;
    bossReady.inert = false;
    bossReady.removeAttribute('aria-hidden');
  }
  function dismissBossReady() {
    if (bossReady.hidden || bossReadyExitAnimation) return;

    bossReady.inert = true;
    if (bossReady.contains(document.activeElement)) document.activeElement.blur?.();
    bossReady.setAttribute('aria-hidden', 'true');
    if (reduceMotion.matches) return hideBossReady();

    bossReady.style.setProperty('--rp-ready-depart-opacity', getComputedStyle(bossReady).opacity);
    bossReady.dataset.leaving = 'true';
    const animation = bossReady
      .getAnimations?.()
      .find((candidate) => candidate.animationName === 'rp-ready-depart');
    if (!animation) return hideBossReady();

    bossReadyExitAnimation = animation;
    const finish = () => {
      if (bossReadyExitAnimation === animation) hideBossReady();
    };
    void animation.finished.then(finish, finish);
  }
  async function investigateSpot(spotIndex) {
    if (request || replyPlayback || resolvingSpotIndex >= 0 || !sceneActive()) return;
    const epoch = introEpoch;
    const expedition = trip();
    const source = book();
    const adventure = state();
    if (!expedition || !source || !adventure || expedition.index !== 3) return;
    const spotsState = (adventure.questSpots ||= {
      status: 'idle',
      items: [],
      investigated: {},
      error: '',
    });
    if (spotsState.investigated?.[spotIndex]) return;

    const controller = new AbortController();
    const isSpotScene = () =>
      epoch === introEpoch &&
      trip() === expedition &&
      book() === source &&
      expedition.index === 3 &&
      sceneActive() &&
      !controller.signal.aborted;

    if (spotsState.status !== 'ready' || !spotsState.items?.[spotIndex]) {
      resolvingSpotIndex = spotIndex;
      status('调查内容正在生成中，请稍候…');
      render();
      const loaded = await context.journeyVariables?.ensureQuestSpots?.(source, expedition, {
        force: spotsState.status === 'error',
      });
      resolvingSpotIndex = -1;
      if (!isSpotScene() || !loaded?.length) {
        if (sceneActive()) render();
        return;
      }
    }

    const spot = spotsState.items[spotIndex] || spotsState.items[0];
    if (!spot) return;
    const members = partyMembers();
    const actor =
      members.find((m) => m.id === questActorId) ||
      members[spotIndex % members.length] ||
      members[0] ||
      null;
    const mapOrLevel = expedition.exploration?.map || expedition.exploration?.level || null;
    const spec = {
      attr: spot.attr || ['wis', 'int', 'dex', 'cha'][spotIndex % 4],
      dc: computeMapDc(mapOrLevel, spotIndex, 8),
    };
    const aidItem = selectedAidItemId
      ? consumeDcAidItem(session.ai.library, selectedAidItemId, spec.attr)
      : null;
    selectedAidItemId = '';
    let check = resolveFixedChoiceCheck({
      library: session.ai.library,
      member: actor,
      choice: { id: `spot-${spotIndex}`, label: spot.label, dcCheck: spec },
      itemAid: aidItem,
      dcOffset: spot.dcOffset || 0,
      seed: `${expedition.id}:spot:${spotIndex}:${actor?.id || ''}`,
    });

    replyPlayback = controller;
    render();
    try {
      const buildRerollInfo = () => {
        const info = remainingGemRerolls(session.ai.library, actor, expedition);
        return info.remaining > 0 ? info : null;
      };
      if (context.dice?.playCheck) {
        const finalCheck = await context.dice.playCheck({
          style: 'event',
          displayCheck: check,
          actionText: spot.actionPrompt || spot.label,
          rerollInfo: buildRerollInfo(),
          onReroll: () => {
            if (!consumeGemReroll(expedition, actor?.id)) return null;
            check = rerollLocalCheck(check);
            save();
            return { displayCheck: check, rerollInfo: buildRerollInfo() };
          },
          signal: controller.signal,
        });
        if (finalCheck) check = finalCheck;
      }
      if (!isSpotScene()) return;

      const claimId = `${expedition.id}:spot:${spotIndex}`;
      const reward = check.success
        ? settleDcReward(
            session.ai.library,
            `dc:${claimId}`,
            { tier: check.outcome === 'crit' ? 'high' : 'small', kind: 'item' },
            claimId,
          )
        : null;
      if (reward) recordExpeditionHarvest(expedition, `dc:${claimId}`, reward);
      const penalty = !check.success
        ? applyDcPenalty(
            session.ai.library,
            {
              hpLoss: check.outcome === 'fumble' ? 8 : 4,
              mpLoss: 0,
              debuff: 'none',
              goldLoss: 4,
              ambush: false,
              summary: `查探「${spot.label}」时触发轻微波折`,
            },
            check.actorId,
            expedition,
          )
        : null;
      const dcReceipt = { reward, penalty, ambush: false };
      const narrative =
        (check.success ? spot.successText : spot.failText) ||
        fallbackChoiceOutcomeText({ label: spot.label }, check.actorName, check.success);
      applyQuestSpotResult(
        session.ai.library,
        expedition,
        source,
        spotIndex,
        spot,
        check,
        dcReceipt,
        narrative,
      );
      record('调查行动', `${spot.label}（${check.actorName}）`, 'rp-action', claimId);
      const { lossesText, gainsText } = formatDcEffectSummary(reward, penalty);
      record('检定收获', gainsText, 'dc-reward', `${claimId}:reward`);
      record('检定代价', lossesText, 'dc-penalty', `${claimId}:penalty`);
      if (adventureReady(source.adventure, adventure)) {
        const hist = session.ai.library.history.find((entry) => entry.runId === source.runId);
        if (hist && !source.recollection) {
          archiveMilestone(session.ai.library, source, hist, expedition.index);
        }
      }
      save();
      render();
      await play(narrative, claimId);
      if (isSpotScene()) {
        await context.dice?.playReceipt?.(
          adventureReceipt(expedition, dcReceipt),
          controller.signal,
        );
      }
      if (isSpotScene()) ready();
    } finally {
      if (replyPlayback === controller) replyPlayback = null;
      if (sceneActive()) {
        context.gal.settled('adventure');
        render();
      }
    }
  }

  async function send(retry = false, local = false) {
    if (request || replyPlayback || resolvingSpotIndex >= 0 || !sceneActive()) return;
    const epoch = introEpoch;
    const expedition = trip();
    const source = book();
    const adventure = state();
    let turn = null;

    const currentType = expeditionNodeType(expedition);
    if (!retry && currentType === 'event' && !adventure.event.resolved) {
      if (!selected && local) selected = source.adventure.event.choices[0]?.id;
      const pickedIndex = source.adventure.event.choices.findIndex((c) => c.id === selected);
      if (pickedIndex < 0) {
        status('请先选择一个事件选项');
        return;
      }
      const oldNode2 = isOldNode2();
      const pickedChoice = source.adventure.event.choices[pickedIndex];
      const text = find('#rp-input').value.trim();
      const mapOrLevel = expedition.exploration?.map || expedition.exploration?.level || null;
      const rawSpec =
        pickedChoice?.dcCheck ||
        (pickedChoice?.attr
          ? { attr: pickedChoice.attr, dc: pickedChoice.dc ?? DC_DEFAULT_DIFFICULTY }
          : {
              attr: ['str', 'wis', 'dex', 'cha'][Math.max(0, pickedIndex) % 4],
              dc: DC_DEFAULT_DIFFICULTY,
            });
      const tierOffset = oldNode2
        ? 0
        : CHOICE_TIER_DC_OFFSET[pickedChoice?.tier || 'standard'] || 0;
      const spec = {
        ...rawSpec,
        dc: computeMapDc(mapOrLevel, Math.max(0, pickedIndex), rawSpec.dc),
      };
      const members = partyMembers();
      const actor =
        resolveChoiceActor(pickedChoice, members, spec, pickedIndex) || members[0] || null;
      const aidItem = selectedAidItemId
        ? consumeDcAidItem(session.ai.library, selectedAidItemId, spec.attr)
        : null;
      selectedAidItemId = '';
      let choiceCheck = resolveFixedChoiceCheck({
        library: session.ai.library,
        member: actor,
        choice: { ...pickedChoice, dcCheck: spec },
        itemAid: aidItem,
        dcOffset: tierOffset,
        seed: `${expedition.id}:event:${pickedChoice.id}:${actor?.id || ''}`,
      });
      if (oldNode2) {
        try {
          confirmEventChoice(source.adventure, adventure, selected, text, choiceCheck);
          turn = {
            ...adventureTurnContext(expedition, source, text, choiceCheck),
            responseId: crypto.randomUUID(),
          };
          adventure.pendingTurn = turn;
        } catch (failure) {
          status(failure.message);
          return;
        }
      } else {
        const controller = new AbortController();
        const isLocalActive = () =>
          epoch === introEpoch &&
          trip() === expedition &&
          book() === source &&
          expedition.index === 1 &&
          sceneActive() &&
          !controller.signal.aborted;
        replyPlayback = controller;
        render();
        try {
          const buildRerollInfo = () => {
            const info = remainingGemRerolls(session.ai.library, actor, expedition);
            return info.remaining > 0 ? info : null;
          };
          if (!local && context.dice?.playCheck) {
            const finalCheck = await context.dice.playCheck({
              style: 'event',
              displayCheck: choiceCheck,
              actionText: pickedChoice.label,
              rerollInfo: buildRerollInfo(),
              onReroll: () => {
                if (!consumeGemReroll(expedition, actor?.id)) return null;
                choiceCheck = rerollLocalCheck(choiceCheck);
                save();
                return { displayCheck: choiceCheck, rerollInfo: buildRerollInfo() };
              },
              signal: controller.signal,
            });
            if (finalCheck) choiceCheck = finalCheck;
          }
          if (!isLocalActive()) return;
          const claimId = `${expedition.id}:event-2`;
          const tierResult = settleNode2ChoiceTier({
            library: session.ai.library,
            expedition,
            choice: pickedChoice,
            displayCheck: choiceCheck,
            actorMember: actor,
            claimId,
          });
          const narrative = local
            ? '【旁白】同行者与你确认了接下来的方向。'
            : fallbackChoiceOutcomeText(pickedChoice, choiceCheck.actorName, choiceCheck.success);
          const dcReceipt = {
            reward: tierResult.reward,
            penalty: tierResult.penalty,
            ambush: tierResult.ambush && !local,
          };
          resolveLocalEventChoice(
            session.ai.library,
            expedition,
            source,
            pickedChoice.id,
            choiceCheck,
            {
              narrative,
              dcReceipt,
              supplement: text,
            },
          );
          const hist = session.ai.library.history.find((entry) => entry.runId === source.runId);
          if (hist && !source.recollection) {
            archiveMilestone(session.ai.library, source, hist, expedition.index);
          }
          record('事件选择', `正式选择：${pickedChoice.label}`, 'event-choice', claimId);
          const reward = eventRewardText(eventReward(expedition));
          record('事件收获', reward || '没有额外的数值奖励。', 'event-reward', `${claimId}:reward`);
          const { lossesText, gainsText } = formatDcEffectSummary(
            tierResult.reward,
            tierResult.penalty,
          );
          record('检定收获', gainsText, 'dc-reward', `${claimId}:dc-reward`);
          record('检定代价', lossesText, 'dc-penalty', `${claimId}:dc-penalty`);
          (adventure.drafts ||= {})[expedition.index] = '';
          find('#rp-input').value = '';
          save();
          render();
          await play(narrative, claimId);
          if (!local && isLocalActive()) {
            await context.dice?.playReceipt?.(
              adventureReceipt(expedition, dcReceipt, true),
              controller.signal,
            );
          }
          if (!local && tierResult.ambush && isLocalActive()) {
            context.shell?.toast?.('惊动了附近伏兵，准备迎战！');
            replyPlayback = null;
            await context.journey.startAmbushBattle('惊动伏兵');
            return;
          }
        } finally {
          if (replyPlayback === controller) replyPlayback = null;
          if (sceneActive()) {
            context.gal.settled('adventure');
            render();
          }
        }
        return;
      }
    }

    try {
      if (!turn) {
        if (retry) turn = adventure.pendingTurn;
        else {
          const text = find('#rp-input').value.trim();
          if (!text && !local) throw Error('写下一句话或一个行动，再发送');
          turn = {
            ...adventureTurnContext(expedition, source, text, null),
            responseId: crypto.randomUUID(),
          };
          adventure.pendingTurn = turn;
        }
      }
      if (!turn || turn.node !== expedition.index) throw Error('没有可重试的本次发言');
      selected = adventure.event.choiceId || selected;
      save();
    } catch (failure) {
      status(failure.message);
      return;
    }
    const controller = new AbortController();
    const isReplyScene = () =>
      epoch === introEpoch &&
      trip() === expedition &&
      book() === source &&
      expedition.index === turn.node &&
      sceneActive();
    const isCurrentReply = () => !controller.signal.aborted && isReplyScene();
    request = controller;
    find('[data-rp="retry"]').hidden = true;
    render();
    status('故事正在回应你的选择……');
    context.gal.waiting();
    try {
      let result;
      if (local)
        result = {
          content: '【旁白】同行者与你确认了接下来的方向。',
          ...(turn.mode === 'quest'
            ? {
                adventure: {
                  episodeId: expedition.id,
                  revision: adventure.boss.revision,
                  tasks: source.adventure.quest.goals.map((goal) => ({
                    id: goal.id,
                    status: 'completed',
                    evidence: '开发者跳过RP，目标已确认',
                  })),
                  patches: [],
                },
              }
            : {}),
        };
      else {
        const input = context.chat.input(
          'quick-chat',
          turn.playerText || turn.choice?.label || '继续当前事件',
        );
        const members = partyMembers();
        const mapOrLevel = expedition.exploration?.map || expedition.exploration?.level || null;
        result = await context.apiClient.request(
          'generate/quick-chat',
          {
            ...input,
            mapOrLevel,
            ...(turn.mode === 'quest'
              ? {
                  dcContext: {
                    mode: 'free',
                    forced: true,
                    ...prepareFreeDcContext(session.ai.library, members, Math.random, mapOrLevel),
                  },
                }
              : {}),
            environment: `${source.title} · 第${expedition.index + 1}幕\n${
              turn.mode === 'story'
                ? source.story?.[expedition.index] || ''
                : turn.mode === 'quest'
                  ? source.adventure?.quest?.description || ''
                  : source.adventure?.event?.description || ''
            }`,
            adventure: turn,
            history: adventure.history.map(({ role, content }) => ({ role, content })),
          },
          { signal: controller.signal },
        );
      }
      controller.signal.throwIfAborted();
      if (!isCurrentReply()) return;
      if (result.diagnostic)
        context.generation.recordReview(
          { ...result.diagnostic, readOnly: true },
          { adventure: turn },
          true,
        );
      const accepted = acceptAdventureReply(
        session.ai.library,
        expedition,
        source,
        turn,
        result,
        turn.responseId,
      );
      if (accepted.duplicate) return;
      context.quests?.collect(result.quest, turn.responseId, context.daily?.scene());
      const playerId = session.ai.library.campaign?.protagonistId;
      const player = source.party?.find((member) => member.id === playerId);
      applyFutureDialogue(
        dungeonDialogueScenes(source, expedition, expedition.index),
        result.dialogue,
        turn.responseId,
        player,
      );
      const history = session.ai.library.history.find((entry) => entry.runId === source.runId);
      if (
        history &&
        !source.recollection &&
        (turn.mode === 'event' || adventureReady(source.adventure, adventure))
      )
        archiveMilestone(session.ai.library, source, history, expedition.index);
      if (turn.mode === 'event') {
        record(
          '事件选择',
          `正式选择：${turn.choice.label}` +
            (turn.playerText
              ? '\n玩家补充发言（不代表实际奖励或属性变化）：' + turn.playerText
              : ''),
          'event-choice',
          turn.responseId,
        );
        const reward = eventRewardText(eventReward(expedition));
        record(
          '事件收获',
          reward || '没有额外的数值奖励。',
          'event-reward',
          `${turn.responseId}:reward`,
        );
      } else record('玩家', turn.playerText, 'rp-action', turn.responseId);
      if (turn.mode === 'quest')
        record(
          '任务进展',
          source.adventure.quest.goals
            .filter(
              (goal) =>
                adventure.goals[goal.id].status === 'completed' &&
                turn.goals.find((before) => before.id === goal.id)?.status !== 'completed',
            )
            .map((goal) => `${goal.title}：${adventure.goals[goal.id].evidence}`)
            .join('\n'),
          'quest-state',
          `${turn.responseId}:goals`,
        );
      delete adventure.pendingTurn;
      (adventure.drafts ||= {})[expedition.index] = '';
      find('#rp-input').value = '';
      save();
      status(accepted.warnings.join('；'));
      request = null;
      replyPlayback = controller;
      render();
      const playOptions = {
        owner: 'adventure',
        title: book().title,
        onRead(line) {
          if (!isCurrentReply()) return;
          record(
            line.speaker || '旁白',
            line.text,
            'rp',
            `${turn.responseId}:${memoryHash(line.text)}`,
          );
        },
      };
      const members = partyMembers();
      const actorRefId =
        turn.mode === 'event' ? turn.choiceCheck?.actorId : result.dcOutcome?.actorId;
      const chosenMember = members.find((m) => m.id === actorRefId) || members[0] || null;
      if ((turn.mode === 'event' || turn.mode === 'quest') && context.dice?.playReply) {
        const isEvent = turn.mode === 'event';
        const replyReceipt = await context.dice.playReply(result, playOptions, {
          style: isEvent ? 'event' : 'free',
          actionText: turn.choice?.label || turn.playerText || '',
          fixedCheck: isEvent && !local ? turn.choiceCheck || null : null,
          showEffects: false,
          member: chosenMember,
          claimId: turn.responseId,
          expedition,
          signal: controller.signal,
          onSettled(dcReceipt) {
            if (!isCurrentReply()) return;
            if (turn.mode === 'event') adventure.event.dcReceipt = dcReceipt;
            else adventure.questLastDc = dcReceipt;
            if (dcReceipt?.reward) {
              recordExpeditionHarvest(expedition, `dc:${turn.responseId}`, dcReceipt.reward);
            }
            const { lossesText, gainsText } = formatDcEffectSummary(
              dcReceipt.reward,
              dcReceipt.penalty,
            );
            record('检定代价', lossesText, 'dc-penalty', `${turn.responseId}:penalty`);
            record('检定收获', gainsText, 'dc-reward', `${turn.responseId}:dc-reward`);
            save();
            render();
          },
        });
        if (!local && isCurrentReply()) {
          await context.dice.playReceipt?.(
            adventureReceipt(expedition, replyReceipt, isEvent),
            controller.signal,
          );
        }
        if (!local && replyReceipt?.ambush && isCurrentReply()) {
          context.shell?.toast?.('惊动了附近伏兵，准备迎战！');
          replyPlayback = null;
          await context.journey.startAmbushBattle('惊动伏兵');
          return;
        }
      } else {
        await play(result.display || result.content, turn.responseId);
      }
      if (isCurrentReply()) ready();
    } catch (failure) {
      if (isReplyScene()) {
        if (failure.diagnostic)
          context.generation.recordReview(
            { ...failure.diagnostic, readOnly: true },
            { adventure: turn },
          );
        status(failure.name === 'AbortError' ? '已停止，已确认进度保留。' : failure.message);
        find('[data-rp="retry"]').hidden = false;
      }
    } finally {
      if (request === controller) request = null;
      if (replyPlayback === controller) replyPlayback = null;
      if (isReplyScene()) {
        context.gal.settled('adventure');
        render();
      }
    }
  }
  function cancelExitAnimation() {
    const animation = exitAnimation;
    exitAnimation = null;
    animation?.cancel();
    delete root.dataset.leaving;
    root.style.removeProperty('--rp-depart-opacity');
  }
  function hideScene() {
    root.hidden = true;
    cancelExitAnimation();
  }
  function animateExit() {
    root.style.setProperty('--rp-depart-opacity', getComputedStyle(root).opacity);
    root.dataset.leaving = 'true';
    const animation = root
      .getAnimations?.()
      .find((candidate) => candidate.animationName === 'rp-depart');
    if (!animation) return hideScene();
    exitAnimation = animation;
    const finish = () => {
      if (exitAnimation === animation) hideScene();
    };
    void animation.finished.then(finish, finish);
  }
  async function enter(resuming = false) {
    const epoch = ++introEpoch;
    cancelExitAnimation();
    hideBossReady();
    context.gal.cancel();
    const destDlg = document.querySelector('#destination-dialog');
    if (destDlg?.open) destDlg.close();
    session.runtime.mode = 'event';
    clearTimeout(session.runtime.toastTimer);
    document.querySelector('#toast').classList.remove('visible');
    context.onboarding.refresh();
    session.runtime.token++;
    session.runtime.view?.dispose();
    session.runtime.view = null;
    document.body.classList.add('in-adventure');
    context.ledger?.sync();
    document.querySelector('#battle').hidden = true;
    document.querySelector('#inn').hidden = true;
    document.querySelector('#inn-frame').replaceChildren();
    document.querySelector('#speed').hidden = true;
    document.querySelector('#back-inn').hidden = true;
    const actsCount = expeditionActs(trip()).length;
    document.querySelector('#mode-label').textContent =
      `${book().title} · 第${trip().index + 1}/${actsCount}幕`;
    document.querySelector('#ai-open').hidden = false;
    centerBackground();
    background.style.backgroundImage = `url("${rpBackground(trip().exploration?.map || 'ruins', trip().index)}")`;
    selected = state().event.choiceId;
    selectedAidItemId = '';
    resolvingSpotIndex = -1;
    if (state().event.choiceId && state().event.choiceCheck?.actorId) {
      choiceActorMap.set(state().event.choiceId, state().event.choiceCheck.actorId);
    }
    workspaceOpen = false;
    form.hidden = true;
    root.dataset.composer = 'closed';
    root.style.removeProperty('--rp-panel-bottom');
    root.style.removeProperty('--rp-pill-bottom');
    root.inert = false;
    root.removeAttribute('aria-hidden');
    root.hidden = false;
    root.dataset.intro = 'true';
    find('#rp-input').value =
      state().drafts?.[trip().index] ||
      (expeditionNodeType(trip()) === 'event' && !state().event.resolved
        ? state().event.supplement
        : '') ||
      '';
    if (state().pendingTurn && state().responses.includes(state().pendingTurn.responseId))
      delete state().pendingTurn;
    if (
      expeditionNodeType(trip()) === 'quest' &&
      !state().boss.patches.length &&
      !state().boss.locked
    )
      state().boss.lines = bossLines(book().story[4] || book().story.at(-1) || '');
    render();
    status(state().pendingTurn ? '上次回应尚未完成，可以重试。' : '');
    find('[data-rp="retry"]').hidden = !state().pendingTurn;
    save();
    if (!resuming) {
      await context.generation.showScene(trip().index, 'before');
      if (epoch !== introEpoch || !sceneActive()) return;
      await play(book().story[trip().index], `intro-${trip().index}`);
      if (epoch !== introEpoch || !sceneActive()) return;
      const enterType = expeditionNodeType(trip());
      if (enterType !== 'story' && context.chapterTheater?.playOpening) {
        const isEventNode = enterType === 'event';
        const nodeData = isEventNode ? book().adventure?.event : book().adventure?.quest;
        await context.chapterTheater.playOpening({
          mode: isEventNode ? 'event-opening' : 'quest-opening',
          heading: nodeData?.title || book().title,
          prose: nodeData?.description || '',
          map: trip().exploration?.map || 'ruins',
          testScript: book().title === '旅途测试',
        });
      }
    }
    if (epoch === introEpoch && sceneActive()) {
      root.dataset.intro = 'false';
      ready();
    }
  }
  function leave({ immediate = false } = {}) {
    // The journey can call leave again as it mounts the battle. Only the paint lingers.
    if (exitAnimation && !immediate) return;
    introEpoch++;
    clearTimeout(draftTimer);
    draftTimer = null;
    const focused = document.activeElement;
    cancelBossReadyExitAnimation();
    root.inert = true;
    if (root.contains(focused) || form.contains(focused)) focused.blur?.();
    root.setAttribute('aria-hidden', 'true');
    request?.abort();
    request = null;
    replyPlayback?.abort();
    replyPlayback = null;
    context.gal.cancel('adventure');
    document.body.classList.remove('in-adventure');
    if (immediate || root.hidden || reduceMotion.matches) hideScene();
    else animateExit();
    context.ledger?.sync();
  }
  function click(event) {
    if (!sceneActive()) return;
    const aid = event.target.closest('[data-rp-aid]');
    if (aid && !request && !replyPlayback && resolvingSpotIndex < 0) {
      const aidId = aid.dataset.rpAid;
      selectedAidItemId = selectedAidItemId === aidId ? '' : aidId;
      render();
      return;
    }
    const qActor = event.target.closest('[data-rp-quest-actor]');
    if (qActor && !request && !replyPlayback && resolvingSpotIndex < 0) {
      questActorId = qActor.dataset.rpQuestActor;
      render();
      return;
    }
    const spotBtn = event.target.closest('[data-rp-spot]');
    if (spotBtn && trip()?.index === 3) {
      void investigateSpot(Number(spotBtn.dataset.rpSpot));
      return;
    }
    const actor = event.target.closest('[data-rp-actor]');
    if (actor && !state().event.choiceId && !state().event.resolved && !request) {
      event.stopPropagation();
      const targetChoice = actor.dataset.rpActorChoice || selected;
      if (targetChoice) {
        selected = targetChoice;
        choiceActorMap.set(targetChoice, actor.dataset.rpActor);
        render();
      }
      return;
    }
    const choice = event.target.closest('[data-rp-choice]');
    if (choice && !state().event.choiceId) {
      selected = choice.dataset.rpChoice;
      render();
      return;
    }
    const action = event.target.closest('[data-rp]')?.dataset.rp;
    if (action === 'compose') {
      if (workspaceOpen) context.gal.collapseComposer(root.dataset.composer !== 'collapsed');
      else compose();
    }
    if (action === 'confirm-choice') void send(false, false);
    if (action === 'retry-spots') {
      void context.journeyVariables?.ensureQuestSpots?.(book(), trip(), { force: true });
      render();
    }
    if (action === 'retry') void send(true);
    if (action === 'skip') {
      if (
        expeditionNodeType(trip()) === 'event' &&
        !selected &&
        book().adventure?.event?.choices?.length
      ) {
        selected = book().adventure.event.choices[0].id;
      }
      void send(false, true);
    }
    if (action === 'next' || action === 'boss') void context.journey.continueAdventure();
    if (action === 'stay') dismissBossReady();
    if (action === 'replay') void play(book().story[trip().index], `intro-${trip().index}`);
  }
  events.on(root, 'click', click);
  events.on(document.querySelector('#ai-dialog'), 'close', render);
  events.on(content, 'click', (event) => {
    event.stopPropagation();
    click(event);
  });
  events.on(find('.rp-form'), 'submit', (event) => {
    event.preventDefault();
    void send();
  });
  events.on(find('#rp-input'), 'input', () => {
    if (!sceneActive() || !state()) return;
    (state().drafts ||= {})[trip().index] = find('#rp-input').value;
    clearTimeout(draftTimer);
    context.checkpoint.schedule();
    draftTimer = setTimeout(() => {
      if (!sceneActive()) return;
      try {
        save();
      } catch (failure) {
        status(failure.message);
      }
    }, 280);
  });
  events.on(find('#rp-input'), 'keydown', (event) => {
    if (sceneActive() && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void send();
    }
  });
  return {
    enter,
    leave,
    render,
    dispose() {
      leave({ immediate: true });
      root.remove();
    },
  };
}
