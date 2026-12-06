import { html } from '../shared/html.js';
import { escapeText, shortCharacterName } from '../ui.js';
import { portraitUrl } from '../portraits.js';
import { growthGainText, restoreGrowth, xpToNext } from '../growth.js';
import { levelLines } from '../content/level-dialogue.js';
import { chooseRest, currentEncounterSpec } from '../expedition.js';
import { createDialogue } from './dialogue.js';
import { ITEMS } from '../content/items.js';
import { INGREDIENTS } from '../content/dining.js';
import { findGemById } from '../content/gems.js';
import { ADVENTURE_NODE_LABELS } from '../adventure/definition.js';

const RESULT_ICONS = Object.freeze({
  victoryCrest:
    '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="28" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.5" stroke-dasharray="4 4"/><path d="M32 6l4.5 14.5L51 25l-14.5 4.5L32 44l-4.5-14.5L13 25l14.5-4.5L32 6Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M21 48h22M25 53h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M32 13v24M20 25h24" stroke="currentColor" stroke-opacity="0.6" stroke-width="1.2"/></svg>',
  completeCrest:
    '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="29" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.5" stroke-dasharray="5 3"/><path d="M14 42l4-18 9 7 5-15 5 15 9-7 4 18H14Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="16" y="45" width="32" height="6" rx="2" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.6"/><circle cx="32" cy="11" r="3" fill="currentColor"/><circle cx="17" cy="20" r="2.2" fill="currentColor"/><circle cx="47" cy="20" r="2.2" fill="currentColor"/></svg>',
  defeatCrest:
    '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 8l18 7v16c0 12.5-7.8 21.8-18 26-10.2-4.2-18-13.5-18-26V15l18-7Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M36 14l-7 13 6 5-9 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trophy:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  equip:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 7v9M8.5 11.5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  emblem:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="13.5" r="6.5" stroke="currentColor" stroke-width="2"/><path d="M9 6.5L12 3l3 3.5-3 2.2-3-2.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  orb: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><path d="M12 6.8l1.6 3.6 3.6 1.6-3.6 1.6L12 17.2l-1.6-3.6-3.6-1.6 3.6-1.6L12 6.8Z" fill="currentColor"/></svg>',
  gem: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 7-7 11-7-11 7-7Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 10h14M12 3l-2.5 7 2.5 11 2.5-11L12 3Z" stroke="currentColor" stroke-opacity="0.7" stroke-width="1.2"/></svg>',
  item: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 3h5M10.5 3v4.2L6.4 14a4.5 4.5 0 0 0 3.8 7h3.6a4.5 4.5 0 0 0 3.8-7l-4.1-6.8V3" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  ingredient:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 14c0-4.5 3.6-8 8.5-8 2.4 0 4.5.9 5.5 2.4-.5 5.6-4.2 10.1-9.6 10.6A4.5 4.5 0 0 1 5 14Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M7 18c2.2-2.6 5.2-4.8 9-6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  treasure:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8l2.6 6.6 6.6 2.6-6.6 2.6L12 21.2l-2.6-6.6-6.6-2.6 6.6-2.6L12 2.8Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  chest:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/><path d="M3 12h18M10 12v3h4v-3M5 8l1.6-3.2A1.5 1.5 0 0 1 8 4h8a1.5 1.5 0 0 1 1.4.8L19 8" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  xp: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l2.4 5.4L20 9.2l-4.2 3.9 1.1 5.9L12 16.1 7.1 19l1.1-5.9L4 9.2l5.6-.8L12 3Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  sleep:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 4l.8 1.8L18.6 6.6l-1.8.8L16 9.2l-.8-1.8-1.8-.8 1.8-.8L16 4Z" fill="currentColor"/></svg>',
  meal: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 13h16a7 7 0 0 1-14 0H4Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 19h8M9 9.5c0-1.4 1.2-1.8 1.2-3.2M12.5 9.5c0-1.4 1.2-1.8 1.2-3.2M16 9.5c0-1.4 1.2-1.8 1.2-3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  journal:
    '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 3.5h9.5A2.5 2.5 0 0 1 16 6v10.5H6.5A2.5 2.5 0 0 0 4 19V3.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.5 7.5h5M7.5 10.8h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  arrow:
    '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10h11M11 5.5L15.5 10 11 14.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  home: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 9.5L10 4l6.5 5.5V16a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V9.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 17v-5h4v5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
});

/** Presentation consumes already-awarded experience and the engine's recovery changes. */
export function createSettlement(context) {
  const { session, events } = context;
  const panel = document.querySelector('#result');
  const dialogue = createDialogue(events, 'level-dialogue', context.gal);
  let release = null;
  let disposed = false;
  let presenting = false;
  let presentationEpoch = 0;
  function waitAnimation(animation, timeoutMs) {
    return Promise.race([
      animation.finished.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }
  events.on(panel, 'cancel', (event) => {
    if (presenting) event.preventDefault();
  });
  const members = () =>
    (session.journey.expedition.partyIds || session.ai.library.party)
      .filter(Boolean)
      .map((id) => session.ai.library.characters.find((member) => member.id === id))
      .filter(Boolean);
  function totals(awards) {
    const grouped = new Map();
    for (const award of awards || []) {
      const current = grouped.get(award.id);
      if (!current) grouped.set(award.id, structuredClone(award));
      else {
        current.amount += award.amount;
        current.after = award.after;
        current.levels.push(...award.levels);
        current.level = award.level;
      }
    }
    return grouped;
  }
  async function levelDialogues(awards) {
    for (const award of awards.values()) {
      const member = session.ai.library.characters.find((entry) => entry.id === award.id);
      if (!member) continue;
      for (const level of award.levels) {
        if (disposed) return;
        const lines = levelLines(member);
        context.audio.play('shield');
        await new Promise((resolve) => {
          release = resolve;
          dialogue.show(
            [
              {
                speaker: `${member.setting.name} · Lv.${level.level}`,
                portrait: portraitUrl(member.combat),
                text: lines[Math.floor(Math.random() * lines.length)],
                bonuses: Object.entries(level.gains).map(([key, value]) =>
                  growthGainText(key, value),
                ),
                levelUp: {
                  name: member.setting.name,
                  level: level.level,
                  previousLevel: level.previousLevel ?? level.level - 1,
                  rank: level.rank || '',
                  promoted: Boolean(level.promoted),
                  rows: level.rows || [],
                  hitCount: Object.keys(level.gains || {}).length,
                },
              },
            ],
            resolve,
            { onCancel: resolve },
          );
        });
        release = null;
      }
    }
  }
  async function experience(awards) {
    await Promise.all(
      members().map(async (member, memberIndex) => {
        const award = awards.get(member.id);
        if (!award) return;
        const row = [...panel.querySelectorAll('[data-experience]')].find(
          (entry) => entry.dataset.experience === member.id,
        );
        if (!row) return;
        const bar = row.querySelector('.experience-track i');
        const label = row.querySelector('[data-level]');
        const numbers = row.querySelector('[data-xp]');
        const start = award.before || restoreGrowth(member.growth, member.id);
        const end = award.after || restoreGrowth(member.growth, member.id);
        if (memberIndex > 0) await new Promise((resolve) => setTimeout(resolve, memberIndex * 70));
        for (let level = start.level; level <= end.level; level++) {
          if (disposed || !panel.open) return;
          const from = level === start.level ? start.xp : 0;
          const to = level === end.level ? end.xp : xpToNext(level);
          const maximum = xpToNext(level);
          label.textContent = `Lv.${level}`;
          numbers.textContent = `${to} / ${maximum} EXP`;
          const animation = bar.animate(
            [{ width: `${(from / maximum) * 100}%` }, { width: `${(to / maximum) * 100}%` }],
            { duration: 560, easing: 'cubic-bezier(.18,.88,.22,1)', fill: 'forwards' },
          );
          await waitAnimation(animation, 1200);
          bar.style.width = `${(to / maximum) * 100}%`;
          animation.cancel();
          if (disposed || !panel.open) return;
          if (level < end.level) {
            context.audio.play('shield');
            row.dataset.experienceState = 'level-up';
            row.classList.add('is-level-up');
            label.textContent = `Lv.${level + 1}`;
            const badge = row.querySelector('[data-level-up]');
            badge.hidden = false;
            const flash = row.animate(
              [
                { transform: 'scale(1)', boxShadow: '0 0 0 rgba(255,222,125,0)' },
                {
                  transform: 'scale(1.028)',
                  boxShadow: '0 0 28px rgba(255,222,125,0.68)',
                  offset: 0.42,
                },
                { transform: 'scale(1)', boxShadow: '0 0 12px rgba(255,222,125,0.22)' },
              ],
              { duration: 420, easing: 'ease-out' },
            );
            await waitAnimation(flash, 900);
            flash.cancel();
          }
          row.dataset.experienceState = 'filling';
        }
        row.dataset.experienceState = 'complete';
      }),
    );
  }
  function experienceRows(awards) {
    return members()
      .map((member, index) => {
        const award = awards.get(member.id);
        const growth = award?.before || restoreGrowth(member.growth, member.id);
        const pct = Math.min(100, (growth.xp / Math.max(1, xpToNext(growth.level))) * 100);
        const gained = award?.amount || 0;
        return html`<article
          class="experience-row"
          data-experience="${member.id}"
          data-experience-state="${award ? 'filling' : 'complete'}"
          style="--stagger:${index}"
        >
          <div class="experience-avatar">
            <img src="${portraitUrl(member.combat)}" alt="${escapeText(member.setting.name)}" />
            <span class="experience-level-pill" data-level>Lv.${growth.level}</span>
          </div>
          <div class="experience-meta">
            <header>
              <strong>${escapeText(shortCharacterName(member.setting.name))}</strong>
              <small class="experience-gain">${gained ? `+${gained} EXP` : '已就绪'}</small>
            </header>
            <div class="experience-track">
              <i style="width:${pct}%"></i>
            </div>
            <div class="experience-foot">
              <small data-xp>${growth.xp} / ${xpToNext(growth.level)} EXP</small>
              <span class="experience-level-up" data-level-up hidden>✦ LEVEL UP</span>
            </div>
          </div>
        </article>`;
      })
      .join('');
  }
  async function rest(onward) {
    panel.querySelector('.result-buttons').hidden = true;
    const body = panel.querySelector('.settlement-body') || panel;
    const area = document.createElement('section');
    area.className = 'rest-choices';
    area.innerHTML = html`<header class="settlement-section-head">
        <span class="settlement-section-ico">${RESULT_ICONS.sleep}</span>
        <div>
          <small>CAMPFIRE RESPITE</small>
          <h3>旅途休整 · 择一恢复</h3>
        </div>
      </header>
      <div class="rest-choice-grid">
        <button type="button" data-rest="sleep">
          <span class="rest-choice-ico">${RESULT_ICONS.sleep}</span>
          <strong>安眠休整</strong>
          <small>恢复已损失生命值的 60%</small>
        </button>
        <button type="button" data-rest="meal">
          <span class="rest-choice-ico">${RESULT_ICONS.meal}</span>
          <strong>围炉热餐</strong>
          <small>恢复已损失法力值的 60%</small>
        </button>
      </div>`;
    body.append(area);
    area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    for (const button of area.querySelectorAll('[data-rest]'))
      button.onclick = async () => {
        for (const choice of area.querySelectorAll('button')) choice.disabled = true;
        const changes = chooseRest(session.journey.expedition, button.dataset.rest);
        context.generation.save();
        context.checkpoint.saveNow();
        context.audio.play('heal');
        const recovery = panel.querySelector('.experience-list');
        recovery.replaceChildren();
        recovery.classList.add('rest-recovery');
        area.innerHTML = html`<header class="settlement-section-head">
          <span class="settlement-section-ico"
            >${button.dataset.rest === 'sleep' ? RESULT_ICONS.sleep : RESULT_ICONS.meal}</span
          >
          <div>
            <small>RECOVERING</small>
            <h3>
              ${button.dataset.rest === 'sleep' ? '篝火小憩 · 气血回涌' : '热食暖胃 · 魔力回流'}
            </h3>
          </div>
        </header>`;
        for (const [index, change] of changes.entries()) {
          const member =
            session.ai.library.characters.find(
              (entry) =>
                entry.id ===
                session.journey.expedition.partyIds?.[
                  Object.keys(session.journey.expedition.heroDefinitions).indexOf(change.id)
                ],
            ) || members()[index];
          const before = button.dataset.rest === 'sleep' ? change.before : change.beforeMp;
          const after = button.dataset.rest === 'sleep' ? change.after : change.mp;
          const max = button.dataset.rest === 'sleep' ? change.maxHp : change.maxMp;
          const delta = Math.max(0, after - before);
          recovery.insertAdjacentHTML(
            'beforeend',
            html`<article class="recovery-row ${button.dataset.rest}" style="--stagger:${index}">
              <img src="${portraitUrl(member.combat)}" alt="${escapeText(member.setting.name)}" />
              <div>
                <header>
                  <strong>${escapeText(shortCharacterName(member.setting.name))}</strong>
                  <em class="recovery-delta"
                    >+${delta} ${button.dataset.rest === 'sleep' ? 'HP' : 'SP'}</em
                  >
                </header>
                <span><i style="width:${(before / Math.max(1, max)) * 100}%"></i></span>
                <small>${before} → ${after} / ${max}</small>
              </div>
            </article>`,
          );
        }
        await Promise.all(
          [...recovery.querySelectorAll('i')].map(async (bar, index) => {
            const change = changes[index];
            const after =
              button.dataset.rest === 'sleep'
                ? change.after / Math.max(1, change.maxHp)
                : change.mp / Math.max(1, change.maxMp);
            await bar
              .animate([{ width: bar.style.width }, { width: `${after * 100}%` }], {
                duration: 1050,
                easing: 'cubic-bezier(.2,.85,.25,1)',
                fill: 'forwards',
              })
              .finished.catch(() => {});
          }),
        );
        if (disposed) return;
        const done = document.createElement('button');
        done.className = 'primary settlement-btn settlement-btn-primary';
        done.id = 'rest-continue';
        done.innerHTML = html`<span>继续旅途</span>${RESULT_ICONS.arrow}`;
        done.onclick = onward;
        area.append(done);
      };
  }
  function buildHarvestCards(complete, harvest) {
    if (!complete || !harvest) return [];
    const cards = [];
    let cardIdx = 0;
    for (const eq of harvest.equipment || []) {
      cards.push(
        html`<article
          class="harvest-card harvest-card-equip quality-${escapeText(eq.quality || 'common')}"
          style="--stagger:${cardIdx++}"
        >
          <div class="harvest-card-icon">${RESULT_ICONS.equip}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag"
                >${escapeText(eq.categoryLabel || '装备')} · Lv.${eq.level || 1}</span
              >
              <em class="harvest-quality">${escapeText(eq.qualityLabel || '精良')}</em>
            </div>
            <strong>${escapeText(eq.name)}</strong>
            <p class="harvest-card-effect">${escapeText(eq.description || '无额外词条效果')}</p>
          </div>
        </article>`,
      );
    }
    for (const emb of harvest.emblems || []) {
      cards.push(
        html`<article class="harvest-card harvest-card-emblem" style="--stagger:${cardIdx++}">
          <div class="harvest-card-icon">${RESULT_ICONS.emblem}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag">纹章戒指</span>
              <em class="harvest-quality">霸主信物</em>
            </div>
            <strong>${escapeText(emb.name)}</strong>
            <p class="harvest-card-effect">
              ${escapeText(emb.summary || '装备后解锁专属纹章技艺')}
            </p>
          </div>
        </article>`,
      );
    }
    for (const deco of harvest.decorations || []) {
      cards.push(
        html`<article
          class="harvest-card harvest-card-orb quality-${escapeText(deco.rarity || 'common')}"
          style="--stagger:${cardIdx++}"
        >
          <div class="harvest-card-icon">${RESULT_ICONS.orb}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag">宝珠 ${escapeText(deco.slotGlyph || '')}</span>
              <em class="harvest-quality">${escapeText(deco.skillName || '镶嵌技能')}</em>
            </div>
            <strong>${escapeText(deco.name)}</strong>
            <p class="harvest-card-effect">
              ${escapeText(deco.description || '镶嵌后强化对应装备技能')}
            </p>
          </div>
        </article>`,
      );
    }
    for (const gem of harvest.gems || []) {
      cards.push(
        html`<article
          class="harvest-card harvest-card-gem quality-${escapeText(gem.rarity || 'common')}"
          style="--stagger:${cardIdx++}"
        >
          <div class="harvest-card-icon">${RESULT_ICONS.gem}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag">宝石</span>
              <em class="harvest-quality">${escapeText(gem.rarity || '常规')}</em>
            </div>
            <strong>${escapeText(gem.name)}</strong>
            <p class="harvest-card-effect">${escapeText(gem.description || '提供检定属性加成')}</p>
          </div>
        </article>`,
      );
    }
    for (const item of harvest.items || []) {
      cards.push(
        html`<article class="harvest-card harvest-card-item" style="--stagger:${cardIdx++}">
          <div class="harvest-card-icon">${RESULT_ICONS.item}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag">补给品</span>
              <em class="harvest-count">×${item.count}</em>
            </div>
            <strong>${escapeText(item.name)}</strong>
            <p class="harvest-card-effect">
              ${escapeText(item.description || '可在旅途与战斗中使用')}
            </p>
          </div>
        </article>`,
      );
    }
    for (const ing of harvest.ingredients || []) {
      cards.push(
        html`<article class="harvest-card harvest-card-ingredient" style="--stagger:${cardIdx++}">
          <div class="harvest-card-icon">${RESULT_ICONS.ingredient}</div>
          <div class="harvest-card-body">
            <div class="harvest-card-head">
              <span class="harvest-tag">食材</span>
              <em class="harvest-count">×${ing.count}</em>
            </div>
            <strong>${escapeText(ing.name)}</strong>
            <p class="harvest-card-effect">
              ${escapeText(ing.description || '可在酒馆备餐台烹制料理')}
            </p>
          </div>
        </article>`,
      );
    }
    return cards;
  }
  async function show({
    won,
    complete,
    encounter,
    rewards,
    ether,
    loot = [],
    harvest,
    awards = [],
    mvp,
    onward,
    onwardLabel = '',
    back,
    backLabel = '返回酒馆',
    journal,
    retreat,
    hideDefeatGuide = false,
    exitToInn = null,
  }) {
    const grouped = totals(awards);
    const activeMode =
      session.runtime.mode === 'battle' ||
      (session.runtime.mode === 'event' && session.journey.expedition?.status === 'complete');
    if (disposed || !activeMode) return;
    const epoch = ++presentationEpoch;
    release?.();
    release = null;
    dialogue.close();
    context.gal?.cancel?.('settlement-mvp');
    const summaryRewards = complete && harvest?.totals ? harvest.totals : rewards;
    const totalGold = summaryRewards?.gold || 0;
    const totalContracts = summaryRewards?.summonContracts || 0;
    const totalEther = complete && harvest?.totals ? harvest.totals.ether || 0 : ether || 0;
    const totalVouchers = summaryRewards?.equipmentVouchers || 0;
    const totalExp = [...grouped.values()].reduce((sum, item) => sum + (item.amount || 0), 0);
    const tone = !won ? 'defeat' : complete ? 'complete' : 'victory';
    panel.dataset.tone = tone;
    panel.dataset.complete = complete ? 'true' : 'false';

    let tokenIndex = 0;
    const reward = (icon, count, label, cls = '', accent = 'gold') =>
      count
        ? html`<div
            class="reward-token reward-accent-${accent} ${cls}"
            aria-label="${label} ${count}"
            data-tooltip="${label}"
            style="--stagger:${tokenIndex++}"
          >
            <div class="reward-token-halo" aria-hidden="true"></div>
            <div class="reward-token-media">
              <img src="./assets/icons/${icon}.svg" alt="${label}" />
            </div>
            <div class="reward-token-info">
              <span class="reward-token-label">${label}</span>
              <b data-count-target="${count}">+${count}</b>
            </div>
          </div>`
        : '';

    const coreTokens = html`${reward('gold', totalGold, '金币', 'gold-reward', 'gold')}${reward(
      'ether',
      totalEther,
      '以太',
      'ether-reward',
      'cyan',
    )}${reward('summon-contract', totalContracts, '召唤契约', 'contract-reward', 'violet')}${reward(
      'equipment-voucher',
      totalVouchers,
      '装备兑换券',
      'voucher-reward',
      'amber',
    )}`;
    const extraTokens =
      complete && harvest?.totals
        ? ''
        : Object.entries(rewards?.items || {})
            .map(
              ([id, count]) =>
                html`<div
                  class="reward-token reward-accent-emerald"
                  title="${escapeText(ITEMS[id].name)}"
                  style="--stagger:${tokenIndex++}"
                >
                  <div class="reward-token-halo" aria-hidden="true"></div>
                  <div class="reward-token-media">
                    <img src="${ITEMS[id].icon}" alt="${escapeText(ITEMS[id].name)}" />
                  </div>
                  <div class="reward-token-info">
                    <span class="reward-token-label">${escapeText(ITEMS[id].name)}</span>
                    <b>×${count}</b>
                  </div>
                </div>`,
            )
            .join('') +
          Object.entries(rewards?.ingredients || {})
            .map(([id, count]) =>
              INGREDIENTS[id] && count > 0
                ? html`<div
                    class="reward-token reward-accent-emerald"
                    title="${escapeText(INGREDIENTS[id].name)}"
                    style="--stagger:${tokenIndex++}"
                  >
                    <div class="reward-token-halo" aria-hidden="true"></div>
                    <div class="reward-token-media reward-token-svg">
                      ${RESULT_ICONS.ingredient}
                    </div>
                    <div class="reward-token-info">
                      <span class="reward-token-label">${escapeText(INGREDIENTS[id].name)}</span>
                      <b>×${count}</b>
                    </div>
                  </div>`
                : '',
            )
            .join('') +
          (rewards?.gems || [])
            .map((entry) => {
              const gem = findGemById(entry.gemId);
              return gem
                ? html`<div
                    class="reward-token reward-accent-violet"
                    title="${escapeText(gem.name)}"
                    style="--stagger:${tokenIndex++}"
                  >
                    <div class="reward-token-halo" aria-hidden="true"></div>
                    <div class="reward-token-media reward-token-svg">${RESULT_ICONS.gem}</div>
                    <div class="reward-token-info">
                      <span class="reward-token-label">${escapeText(gem.name)}</span>
                      <b>NEW</b>
                    </div>
                  </div>`
                : '';
            })
            .join('');
    const rewardTokensMarkup = coreTokens + extraTokens;
    const harvestCards = buildHarvestCards(complete, harvest);
    const displayLoot = complete && harvest?.treasures?.length ? harvest.treasures : loot || [];
    const expedition = session.journey.expedition;
    const headingTitle = expedition.overlandBattle
      ? `${escapeText(currentEncounterSpec(expedition).name)} · ${won ? '交锋胜利' : '行动失败'}`
      : won
        ? `${expedition.adventure ? ADVENTURE_NODE_LABELS[encounter] : `第 ${encounter + 1} 场`}通过${complete ? ' · 副本完成' : ''}`
        : '本次旅途结束';
    const eyebrow = !won
      ? 'EXPEDITION HALTED · 暂退重整'
      : complete
        ? 'GRAND EXPEDITION CLEAR · 凯旋大捷'
        : 'ENCOUNTER CLEARED · 破阵告捷';
    const subtitle = !won
      ? '整顿装备与补给后随时再战，星灯街永远为你们留着灯。'
      : complete
        ? `满载而归！共收获 ${totalGold} 金币、${totalEther} 以太${harvestCards.length ? ` 与 ${harvestCards.length} 件珍稀战利品` : ''}。`
        : totalExp > 0
          ? `配合漂亮！全队累计斩获 ${totalExp} 点实战经验。`
          : '防线稳固，继续向前推进吧！';
    const crestSvg = !won
      ? RESULT_ICONS.defeatCrest
      : complete
        ? RESULT_ICONS.completeCrest
        : RESULT_ICONS.victoryCrest;
    const sparksMarkup = won
      ? Array.from(
          { length: complete ? 12 : 7 },
          (_, idx) => `<i class="settlement-spark" style="--i:${idx}"></i>`,
        ).join('')
      : '';

    const harvestSection = harvestCards.length
      ? html`<section class="harvest-chest" data-settlement-harvest aria-label="本次副本全部战利品">
          <header class="settlement-section-head harvest-chest-head">
            <span class="settlement-section-ico">${RESULT_ICONS.chest}</span>
            <div>
              <small>EXPEDITION HARVEST · 全程战利品箱</small>
              <h3>本次副本共获战利品与装备</h3>
            </div>
            <em class="harvest-total-pill">共 ${harvestCards.length} 项</em>
          </header>
          <div class="harvest-grid">${harvestCards.join('')}</div>
        </section>`
      : '';

    const lootSection = displayLoot.length
      ? html`<section class="result-loot">
          <header class="settlement-section-head">
            <span class="settlement-section-ico">${RESULT_ICONS.treasure}</span>
            <div>
              <small>${complete ? 'ETHER CONVERSION' : 'FIELD DISCOVERY'}</small>
              <h3>${complete ? '秘境发现与以太转化' : '获取道具'}</h3>
            </div>
          </header>
          <div class="result-loot-grid">
            ${displayLoot
              .map(
                (item, idx) =>
                  html`<article style="--stagger:${idx}">
                    <span class="result-loot-ico">${RESULT_ICONS.treasure}</span>
                    <div>
                      <strong>${escapeText(item.name)}</strong>
                      <small>${escapeText(item.description)}</small>
                    </div>
                    <b>+${item.value} <img src="./assets/icons/ether.svg" alt="以太" /></b>
                  </article>`,
              )
              .join('')}
          </div>
        </section>`
      : '';

    const showDefeatGuide = tone === 'defeat' && !hideDefeatGuide && !expedition?.prologueBattle;
    const defeatGuideSection = showDefeatGuide
      ? html`<section class="settlement-defeat-guide" aria-label="战力提升引导">
          <p class="settlement-defeat-guide-copy">
            战力不足时，可先回酒馆兑换装备，再去整备给角色穿戴装备。
          </p>
          <div class="settlement-defeat-guide-actions">
            <button
              type="button"
              class="settlement-btn settlement-btn-ghost"
              data-result-guide="exchange"
            >
              ${RESULT_ICONS.equip}<span>兑换装备</span>
            </button>
            <button
              type="button"
              class="settlement-btn settlement-btn-ghost"
              data-result-guide="equip"
            >
              ${RESULT_ICONS.trophy}<span>去整备穿装备</span>
            </button>
          </div>
        </section>`
      : '';

    panel.innerHTML = html`<div class="settlement-shell">
      <div class="settlement-ambient" aria-hidden="true">
        <span class="settlement-sunburst"></span>
        ${sparksMarkup}
      </div>
      <header class="settlement-hero">
        <div class="settlement-crest" aria-hidden="true">${crestSvg}</div>
        <div class="settlement-hero-copy">
          <small class="settlement-eyebrow">${eyebrow}</small>
          <h2>${headingTitle}</h2>
          <p class="settlement-subtitle">${subtitle}</p>
        </div>
        ${
          won
            ? html`<div class="settlement-grade" aria-hidden="true">
                <span>${complete ? 'CLEAR' : 'WIN'}</span>
                <strong>${complete ? 'S' : '✦'}</strong>
              </div>`
            : ''
        }
      </header>
      <div class="settlement-body">
        ${
          mvp
            ? html`<article class="result-mvp">
                <div class="result-mvp-avatar">
                  <img
                    src="${portraitUrl(mvp.member.combat)}"
                    alt="${escapeText(mvp.member.setting.name)}"
                  />
                  <span class="result-mvp-crown" aria-hidden="true">${RESULT_ICONS.trophy}</span>
                </div>
                <div class="result-mvp-copy">
                  <small>MVP · 本次副本最佳战友</small>
                  <strong>${escapeText(mvp.member.setting.name)}</strong>
                  <p>“${escapeText(mvp.line)}”</p>
                </div>
              </article>`
            : ''
        }
        <section class="settlement-rewards-panel" ${rewardTokensMarkup ? '' : 'hidden'}>
          <header class="settlement-section-head">
            <span class="settlement-section-ico">${RESULT_ICONS.chest}</span>
            <div>
              <small>${complete ? 'TOTAL TREASURY' : 'BATTLE SPOILS'}</small>
              <h3>${complete ? '通关总收获' : '本场战利品'}</h3>
            </div>
          </header>
          <div class="battle-rewards">${rewardTokensMarkup}</div>
        </section>
        <section class="settlement-exp-panel">
          <header class="settlement-section-head">
            <span class="settlement-section-ico">${RESULT_ICONS.xp}</span>
            <div>
              <small>PARTY GROWTH</small>
              <h3>同伴实战历练</h3>
            </div>
          </header>
          <div class="experience-list">${experienceRows(grouped)}</div>
        </section>
        ${harvestSection} ${lootSection} ${defeatGuideSection}
      </div>
      <footer class="result-buttons">
        ${
          journal
            ? html`<button id="result-journal" class="settlement-btn settlement-btn-ghost">
                ${RESULT_ICONS.journal}<span>路途手记</span>
              </button>`
            : ''
        }
        ${
          won && !complete
            ? html`<button id="continue" class="primary settlement-btn settlement-btn-primary">
                <span
                  >${escapeText(onwardLabel || (expedition.restPending ? '休整' : '下一场'))}</span
                >
                ${RESULT_ICONS.arrow}
              </button>`
            : ''
        }
        <button
          id="result-back"
          class="settlement-btn ${complete || !won ? 'primary settlement-btn-primary' : 'settlement-btn-ghost'}"
          ${won && !complete && !retreat ? 'hidden' : ''}
        >
          ${RESULT_ICONS.home}<span>${escapeText(backLabel)}</span>
        </button>
      </footer>
    </div>`;

    panel.querySelector('#result-back').onclick = back;
    const next = panel.querySelector('#continue');
    if (next)
      next.onclick = () => (session.journey.expedition.restPending ? void rest(onward) : onward());
    const story = panel.querySelector('#result-journal');
    if (story) story.onclick = journal;
    const leaveToInnForGuide = () => {
      if (presenting) return false;
      if (panel.open) panel.close();
      const exited = exitToInn ? exitToInn() : context.journey?.returnInn?.();
      return exited !== false && session.runtime.mode === 'inn';
    };
    const guideExchange = panel.querySelector('[data-result-guide="exchange"]');
    if (guideExchange) {
      guideExchange.onclick = () => {
        if (!leaveToInnForGuide()) return;
        context.equipment?.openExchangeDirect?.();
        context.shell?.toast?.('已打开装备兑换台，可先兑换装备再重新挑战。');
      };
    }
    const guideEquip = panel.querySelector('[data-result-guide="equip"]');
    if (guideEquip) {
      guideEquip.onclick = () => {
        if (!leaveToInnForGuide()) return;
        session.ai.preparationTab = 'status';
        session.ai.preparationStatusSubtab = 'equip';
        const partyPanel = document.querySelector('#party-panel');
        if (partyPanel && document.documentElement.dataset.gameLayout === 'mobile') {
          partyPanel.dataset.mobileView = 'inspect';
        }
        context.shell?.renderParty?.();
        if (partyPanel && !partyPanel.open) partyPanel.showModal();
        context.shell?.toast?.('已打开整备界面，请为出战角色穿戴装备。');
      };
    }

    if (!panel.open) panel.showModal();
    context.gal?.syncTopLayer?.();
    for (const counter of panel.querySelectorAll('[data-count-target]')) {
      const value = Number(counter.dataset.countTarget);
      if (value > 0) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
          counter.textContent = `+${value}`;
        } else {
          counter.textContent = '+0';
          const start = performance.now();
          const tick = (now) => {
            if (disposed || !panel.open) return;
            const t = Math.min(1, (now - start) / 720);
            const eased = 1 - (1 - t) ** 3;
            counter.textContent = `+${Math.max(1, Math.round(value * eased))}`;
            if (t < 1) requestAnimationFrame(tick);
            else counter.textContent = `+${value}`;
          };
          requestAnimationFrame(tick);
        }
      }
    }

    presenting = true;
    const buttons = [...panel.querySelectorAll('.result-buttons button, [data-result-guide]')];
    buttons.forEach((button) => {
      button.disabled = true;
    });
    try {
      await experience(grouped);
      if (
        disposed ||
        epoch !== presentationEpoch ||
        !panel.open ||
        !['battle', 'event'].includes(session.runtime.mode)
      )
        return;
      await levelDialogues(grouped);
      if (mvp && panel.open && epoch === presentationEpoch)
        await context.gal?.play([{ speaker: mvp.member.setting.name, text: mvp.line }], {
          owner: 'settlement-mvp',
        });
    } finally {
      if (epoch === presentationEpoch) {
        presenting = false;
        if (!disposed)
          buttons.forEach((button) => {
            button.disabled = false;
          });
      }
    }
  }
  return {
    show,
    dispose() {
      disposed = true;
      panel.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      release?.();
      dialogue.dispose();
    },
  };
}
