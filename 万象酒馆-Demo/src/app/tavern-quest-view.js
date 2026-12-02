import { isBountyReadyToClaim } from '../guild.js';
import { QUEST_TYPES } from '../tavern-quests.js';
import { escapeText } from '../ui.js';
import { questFactionFor, questWingMarkup } from './tavern-quest-crests.js';

const SCROLL_ARROW = `<svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
  <path d="M5 .6L9.4 5.4H.6Z" fill="currentColor"/>
</svg>`;

function questRule(kind) {
  const title = kind === 'title';
  const diamond = title ? '9,1 16,5 9,9 2,5' : '5,0.6 9.4,5 5,9.4 0.6,5';
  return `<div class="ow-quest-rule is-${kind}" aria-hidden="true">
    <svg viewBox="${title ? '0 0 18 10' : '0 0 10 10'}"><polygon points="${diamond}" fill="currentColor"/></svg>
  </div>`;
}

function scrollCap(direction) {
  const label = direction === 'up' ? '向上滚动任务列表' : '向下滚动任务列表';
  return `<button class="ow-quest-scroll" type="button" data-quest-scroll="${direction}"
    data-quest-focus="scroll:${direction}"
    aria-label="${label}" aria-controls="tavern-quest-list">${SCROLL_ARROW}</button>`;
}

function trackingMark(tracked, extraClass = '') {
  const cls = extraClass ? `ow-quest-marker ${extraClass}` : 'ow-quest-marker';
  return `<svg class="${cls}" viewBox="0 0 28 24" aria-hidden="true" fill="none">
    ${
      tracked
        ? `<polygon points="1.8,12 8.2,8.4 6.7,12 8.2,15.6" fill="#eae8e3"/>
           <polygon points="26.2,12 19.8,8.4 21.3,12 19.8,15.6" fill="#eae8e3"/>
           <polygon points="14,2.2 19.1,12 14,21.8 8.9,12" fill="#f4f3f1" stroke="#dbd8d1" stroke-width=".55"/>
           <polygon points="14,3.4 14,12 9.8,12" fill="#f1f0f0" fill-opacity=".45"/>
           <polygon points="14,12 18.2,12 14,20.6" fill="#aaa9a5" fill-opacity=".22"/>
           <polygon points="14,6.4 16.7,12 14,17.6 11.3,12" stroke="#2a2822" stroke-opacity=".24" stroke-width=".55"/>`
        : `<polygon points="2.5,12 8,9 6.9,12 8,15" stroke="#d2d0cc" stroke-width=".85"/>
           <polygon points="25.5,12 20,9 21.1,12 20,15" stroke="#d2d0cc" stroke-width=".85"/>
           <polygon points="14,3.2 18.6,12 14,20.8 9.4,12" fill="#f2f1ee" fill-opacity=".06" stroke="#e7e6e1" stroke-width="1.05"/>`
    }
  </svg>`;
}

function objectiveMark(done, tracked = false) {
  return `<svg class="ow-quest-objective-mark" viewBox="0 0 26 22" aria-hidden="true" fill="none">
    ${
      done
        ? `<g opacity=".68">
          <polygon points="13,3.2 19.2,11 13,18.8 6.8,11" fill="#aaa8a2" fill-opacity=".56" stroke="#c8c6c0" stroke-opacity=".72" stroke-width="1"/>
          <polygon points="13,6.6 16.3,11 13,15.4 9.7,11" fill="#deddda" fill-opacity=".42"/>
        </g>`
        : tracked
          ? `<g>
            <polygon points="1.6,11 7.2,8.1 5.9,11 7.2,13.9" fill="#ebe9e5"/>
            <polygon points="24.4,11 18.8,8.1 20.1,11 18.8,13.9" fill="#ebe9e5"/>
            <polygon points="13,2.4 17.8,11 13,19.6 8.2,11" fill="#f5f4f2" stroke="#f1f0f0" stroke-width=".55"/>
            <polygon points="13,6.2 15.4,11 13,15.8 10.6,11" fill="#f1f0f0" fill-opacity=".28"/>
          </g>`
          : `<polygon points="13,3 19.4,11 13,19 6.6,11" fill="#f2f1ee" fill-opacity=".03" stroke="#edebe7" stroke-width="1.25"/>
             <polygon points="13,6.6 16.4,11 13,15.4 9.6,11" stroke="#edebe7" stroke-opacity=".34" stroke-width=".7"/>`
    }
  </svg>`;
}

function miscBranchMarkup(quest) {
  const items = quest.subObjectives || [];
  if (!items.length) return '';
  const rows = items
    .map((obj) => {
      const qid = escapeText(obj.questId);
      const oid = escapeText(obj.objId);
      const done = Boolean(obj.done);
      const tracked = Boolean(obj.tracked) && !done;
      const focusKey = `misc:${qid}:${oid}`;
      return `<button type="button"
        class="ow-quest-misc-sub${done ? ' is-done' : tracked ? ' is-tracked' : ''}"
        data-quest-misc-quest="${qid}"
        data-quest-misc-obj="${oid}"
        data-quest-focus="${focusKey}"
        aria-pressed="${tracked}"
        ${done ? 'disabled' : ''}
        title="${done ? '此杂项目标已完成' : tracked ? '点击取消追踪此杂项目标' : '点击追踪此杂项目标'}">
        ${trackingMark(tracked, 'ow-quest-misc-marker')}
        <span class="ow-quest-misc-text">${escapeText(obj.label)}</span>
        ${obj.location ? `<span class="ow-quest-misc-loc">${escapeText(obj.location)}</span>` : ''}
      </button>`;
    })
    .join('');
  return `<li class="ow-quest-misc-branch-item">
    <div class="ow-quest-misc-branch" role="group" aria-label="杂项子目标">
      <span class="ow-quest-misc-chain" aria-hidden="true"></span>
      <div class="ow-quest-misc-list">${rows}</div>
    </div>
  </li>`;
}

function questRow(quest, selectedId, trackedId, claimingId) {
  const id = escapeText(quest.id);
  const title = escapeText(quest.title);
  const selected = quest.id === selectedId;
  const tracked = quest.isMiscAggregate ? Boolean(quest.tracked) : quest.id === trackedId;
  const canTrack = quest.status === 'active' && !quest.isProjection;
  const showBranch = quest.isMiscAggregate && selected;
  const row = `<li class="skyrim-quest-item${selected ? ' is-selected' : ''}${quest.isMiscAggregate ? ' is-misc' : ''}" data-status="${quest.status}">
    ${selected ? '<span class="skyrim-focus-tick" aria-hidden="true"></span>' : ''}
    ${
      canTrack
        ? `<button class="ow-quest-mark-button" type="button" tabindex="-1" data-quest-track="${id}"
          aria-label="追踪：${title}" aria-pressed="${tracked}" title="${tracked ? '取消追踪' : '追踪任务'}">
          ${trackingMark(tracked)}
        </button>`
        : '<span class="ow-quest-mark-slot" aria-hidden="true"></span>'
    }
    <button class="skyrim-quest-tab" type="button" data-quest-select="${id}"
      data-quest-focus="row:${id}" tabindex="${selected ? '0' : '-1'}"
      aria-current="${selected}" aria-controls="tavern-quest-detail" title="${title}">
      <span>${title}</span>
    </button>
    ${quest.status === 'offered' ? '<small class="ow-quest-row-state">待接取</small>' : ''}
    ${
      isBountyReadyToClaim(quest)
        ? `<button class="skyrim-quick-pick" type="button" data-quest-pick="${id}" ${claimingId ? 'disabled' : ''}
          tabindex="${selected ? '0' : '-1'}" data-quest-focus="quick:${id}" aria-label="领取悬赏奖励：${title}">${quest.id === claimingId ? '交付中…' : '领奖'}</button>`
        : ''
    }
  </li>`;
  return showBranch ? row + miscBranchMarkup(quest) : row;
}

function questRewards(quest) {
  if (quest.type === 'bounty' && quest.rewards) {
    const { gold, ether, merit } = quest.rewards;
    return `<p class="ow-quest-reward">报酬：金币 ${escapeText(gold)} · 以太 ${escapeText(ether)} · 公会功勋 +${escapeText(merit)}</p>`;
  }
  if (quest.type === 'social' && quest.plan?.reward) {
    const reward = quest.plan.reward;
    if (reward.kind === 'gold') {
      return `<p class="ow-quest-reward">完结报酬：金币 ${escapeText(reward.gold || 45)} — ${escapeText(reward.summary || '')}</p>`;
    }
    if (reward.kind === 'affection' || reward.kind === 'story' || !reward.name) {
      return `<p class="ow-quest-reward">见闻收获：${escapeText(reward.summary || '加深与同伴及地方势力的羁绊记忆')}</p>`;
    }
    return `<p class="ow-quest-reward">完结赠礼：${escapeText(reward.name)} — ${escapeText(reward.description || '')}</p>`;
  }
  return '';
}

function questHeading(quest) {
  const type = QUEST_TYPES[quest.type] || '委托';
  const faction = questFactionFor(quest);
  return `<header class="ow-quest-folio-head">
    <div class="ow-quest-crest" data-quest-crest="${escapeText(faction)}">
      ${questWingMarkup(faction)}
      <h3 class="skyrim-folio-title">${escapeText(quest.title)}</h3>
      ${questWingMarkup(faction, true)}
    </div>
    ${questRule('title')}
    <p class="ow-quest-meta" aria-label="委托类型与等级">
      <span>${escapeText(type)}</span>
      ${quest.rank ? `<span>${escapeText(quest.rank)} 级</span>` : ''}
      ${quest.isMiscAggregate ? `<span>共 ${escapeText((quest.subObjectives || []).length)} 项</span>` : `<span>建议 Lv.${escapeText(quest.level || 1)}</span>`}
      ${quest.status === 'offered' ? '<span class="is-pending">待接取</span>' : ''}
    </p>
  </header>`;
}

function questObjectiveList(objectives, quest) {
  if (!objectives.length) return '';
  const ordered = [
    ...objectives.filter(({ done }) => !done),
    ...objectives.filter(({ done }) => done),
  ];
  const isMisc = Boolean(quest?.isMiscAggregate);
  const rows = ordered
    .map((obj) => {
      const { label, done, detail, tracked, questId, objId, location } = obj;
      if (isMisc && questId && objId) {
        const qid = escapeText(questId);
        const oid = escapeText(objId);
        const isTracked = Boolean(tracked) && !done;
        const focusKey = `detail-misc:${qid}:${oid}`;
        const note = detail || (done ? '已完成' : location || '');
        return `<li${done ? ' class="is-done"' : ''}>
          <button type="button" class="ow-quest-objective-btn"
            data-quest-misc-quest="${qid}"
            data-quest-misc-obj="${oid}"
            data-quest-focus="${focusKey}"
            aria-pressed="${isTracked}"
            ${done ? 'disabled' : ''}
            title="${done ? '此杂项目标已完成' : isTracked ? '点击取消追踪此杂项目标' : '点击追踪此杂项目标'}">
            ${objectiveMark(done, isTracked)}
            <span>${escapeText(label)}</span>
            ${note ? `<small>${escapeText(note)}</small>` : ''}
          </button>
        </li>`;
      }
      return `<li${done ? ' class="is-done"' : ''}>
        ${objectiveMark(done)}
        <span>${escapeText(label)}</span>
        ${detail || done ? `<small>${escapeText(detail || '已完成')}</small>` : ''}
      </li>`;
    })
    .join('');
  return `${questRule('objectives')}
    <ul class="ow-quest-objectives" aria-label="任务目标">${rows}</ul>`;
}

function questDetail(quest, location, objectives) {
  const completed = quest.status === 'completed';
  const seal = completed
    ? '<p class="ow-quest-seal"><i aria-hidden="true"></i>已完成<i aria-hidden="true"></i></p>'
    : '';
  return `<article class="skyrim-folio${completed ? ' is-completed' : ''}" data-quest-detail="${escapeText(quest.id)}">
    ${questHeading(quest)}
    ${seal}
    <p class="skyrim-folio-desc">${escapeText(quest.description)}</p>
    ${location ? `<p class="ow-quest-location">目标地点：${escapeText(location)}</p>` : ''}
    ${questObjectiveList(objectives, quest)}
    ${questRewards(quest)}
  </article>`;
}

function journalCommands(quest, trackedId, { claimingId, accepting, acceptDisabled }) {
  if (!quest) return '';
  const id = escapeText(quest.id);
  const tracked = quest.id === trackedId;
  const active = quest.status === 'active' && !quest.isProjection;
  let primary = '';
  if (isBountyReadyToClaim(quest)) {
    primary = `<button type="button" class="ow-quest-primary" data-quest-claim="${id}" ${claimingId ? 'disabled' : ''}
      data-quest-focus="claim">${quest.id === claimingId ? '交付中…' : '交付并领取悬赏奖励'}</button>`;
  } else if (
    !quest.isProjection &&
    (quest.status === 'offered' || (quest.status === 'completed' && quest.type === 'social'))
  ) {
    primary = `<button type="button" class="ow-quest-primary" data-quest-folio-pick="${id}" ${acceptDisabled ? 'disabled' : ''}
      data-quest-focus="accept">${accepting ? '接取中…' : quest.status === 'offered' ? '接取该委托' : '继续后续章节'}</button>`;
  }
  const track = active
    ? `<button type="button" data-quest-track="${id}" data-quest-focus="track" aria-label="追踪任务" aria-pressed="${tracked}">
        <kbd aria-hidden="true">Enter</kbd>
        <span>${tracked ? '取消追踪' : '追踪任务'}</span>
      </button>`
    : '';
  const map =
    quest.status !== 'completed'
      ? `<button type="button" data-quest-open-atlas data-quest-focus="atlas" aria-keyshortcuts="M">
        <kbd aria-hidden="true">M</kbd>
        <span>打开大地图</span>
      </button>`
      : '';
  return `${primary}${track}${map}`;
}

export function renderQuestJournal({
  currentDate,
  groups,
  selected,
  trackedId,
  location,
  objectives,
  accepting,
  acceptDisabled,
  claimingId,
}) {
  const rows = groups
    .filter(({ entries }) => entries.length)
    .map(
      ({ entries, label, archived }) =>
        `<ul class="ow-quest-group${archived ? ' is-archive' : ''}" aria-label="${label}"><li class="ow-quest-group-label" aria-hidden="true">${escapeText(label)}</li>${entries
          .map((quest) => questRow(quest, selected?.id, trackedId, claimingId))
          .join('')}</ul>`,
    )
    .join('');
  const detail = selected
    ? questDetail(selected, location, objectives)
    : '<p class="skyrim-quest-empty" role="status">暂无任务记录</p>';
  return `<header class="skyrim-head">
      <h2 id="tavern-quests-title">任务日志</h2>
      <span class="ow-quest-header-needle" aria-hidden="true"><i></i></span>
      <div class="skyrim-head-actions">
        <span class="skyrim-head-date">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width=".9" aria-hidden="true">
            <circle cx="8" cy="8" r="6.4"/><path d="M8 4.2V8l2.6 1.7" stroke-linecap="round"/>
          </svg>
          <span data-quest-date>${escapeText(currentDate)}</span>
        </span>
        <button type="button" class="quests-close" data-quest-focus="close" aria-label="关闭任务日志">
          <span aria-hidden="true">×</span>
        </button>
      </div>
    </header>
    <div class="skyrim-journal-grid">
      <aside class="skyrim-index-col" aria-label="任务目录">
        ${rows ? scrollCap('up') : ''}
        <div id="tavern-quest-list" class="ow-quest-list">${rows}</div>
        ${rows ? scrollCap('down') : ''}
      </aside>
      <section id="tavern-quest-detail" class="skyrim-folio-col" aria-label="任务详情"
        ${selected ? 'tabindex="0" data-quest-focus="detail"' : ''}>
        ${detail}
      </section>
    </div>
    <footer class="skyrim-keybar">
      <button type="button" data-quest-open-guild data-quest-focus="guild">冒险者公会</button>
      <div class="ow-quest-commands">
        ${journalCommands(selected, trackedId, { claimingId, accepting, acceptDisabled })}
        ${selected ? '<span class="ow-quest-keyhint" aria-hidden="true"><kbd>↑/↓ · W/S</kbd> 选择</span>' : ''}
      </div>
    </footer>`;
}
