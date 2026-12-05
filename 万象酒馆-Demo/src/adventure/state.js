import { bossLines, linesProse, applyBossPatches } from './patches.js';
import { claimBattleRewards } from '../rewards.js';
import { eventReward, rollEventReward } from './rewards.js';
import { normalizeDcAttrKey } from '../dc.js';
import { expeditionNodeType } from './definition.js';
import { recordExpeditionHarvest } from '../expedition-harvest.js';

export function createAdventureState(book, episodeId = book.runId || book.id) {
  const finalStory = book.story[4] || book.story.at(-1) || '';
  const lines = bossLines(finalStory);
  const goals = book.adventure?.quest?.goals || [];
  return {
    version: 1,
    event: {
      choiceId: null,
      supplement: '',
      resolved: !book.adventure?.event,
      rewardClaimed: !book.adventure?.event,
      ...(book.adventure?.event ? { reward: rollEventReward(`${episodeId}:event-2`) } : {}),
    },
    goals: Object.fromEntries(goals.map((goal) => [goal.id, { status: 'pending', evidence: '' }])),
    boss: { original: structuredClone(lines), lines, revision: 0, patches: [], locked: false },
    questSpots: { status: 'idle', items: [], investigated: {}, error: '' },
    responses: [],
    drafts: {},
    history: [],
    readyPrompted: false,
    questRewardClaimed: !book.adventure?.quest,
  };
}

export function adventureReady(definition, state) {
  if (!definition?.quest?.goals?.length) return true;
  return definition.quest.goals
    .filter((goal) => goal.required)
    .every((goal) => state.goals[goal.id]?.status === 'completed');
}

export function confirmEventChoice(
  definition,
  state,
  choiceId,
  supplement = '',
  choiceCheck = null,
) {
  const choice = definition.event.choices.find((item) => item.id === choiceId);
  if (!choice) throw Error('请先选择一个事件选项');
  if (state.event.resolved) throw Error('本事件已经结算');
  if (state.event.choiceId && state.event.choiceId !== choiceId)
    throw Error('已经确认的选项不可更改');
  if (typeof supplement !== 'string' || supplement.length > 10000) throw Error('补充内容过长');
  Object.assign(state.event, {
    choiceId,
    supplement,
    ...(choiceCheck ? { choiceCheck } : {}),
  });
  return choice;
}

export function validateTaskReply(value, context) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value.episodeId !== context.episodeId ||
    !Number.isInteger(value.revision) ||
    value.revision < 0 ||
    !Array.isArray(value.tasks) ||
    value.tasks.length > 6 ||
    Object.keys(value).some((key) => !['episodeId', 'revision', 'tasks', 'patches'].includes(key))
  )
    throw Error('任务结果的副本ID、版本或数据格式不符；已确认进度保留');
  const ids = new Set();
  for (const task of value.tasks) {
    const goal = context.goals.find((item) => item.id === task.id);
    if (
      !goal ||
      ids.has(task.id) ||
      !['pending', 'completed', 'failed'].includes(task.status) ||
      (goal.required && task.status === 'failed') ||
      typeof task.evidence !== 'string' ||
      task.evidence.length > 500 ||
      (task.status === 'completed' && !task.evidence.trim()) ||
      Object.keys(task).some((key) => !['id', 'status', 'evidence'].includes(key))
    )
      throw Error('任务ID、状态或完成依据无效；已确认进度保留');
    ids.add(task.id);
  }
  return structuredClone(value);
}

/** Accept one response once, then use the existing code-owned reward ledger. */
export function acceptAdventureReply(library, expedition, book, turn, reply, responseId) {
  const state = expedition.adventure;
  if (!state || state.responses.includes(responseId)) return { duplicate: true, warnings: [] };
  if (turn.node !== expedition.index || turn.episodeId !== expedition.id || state.boss.locked)
    throw Error('场景已切换，忽略这次回应');
  if (typeof reply.content !== 'string' || !reply.content.trim()) throw Error('事件回应为空');
  const warnings = [];
  if (turn.mode === 'quest' && turn.boss.revision !== state.boss.revision)
    throw Error('当前剧情已更新，请基于最新进度重试');
  if (turn.mode === 'event') {
    const choice = book.adventure.event.choices.find((item) => item.id === state.event.choiceId);
    if (!choice || turn.choice?.id !== choice.id) throw Error('事件选项已变化');
    if (!state.event.resolved) {
      const reward = eventReward(expedition);
      claimBattleRewards(library, `${expedition.id}:event-2`, reward);
      recordExpeditionHarvest(expedition, `${expedition.id}:event-2`, reward);
      state.event.rewardClaimed = true;
      state.event.resolved = true;
    }
  } else if (turn.mode === 'quest') {
    const result = validateTaskReply(reply.adventure, turn);
    for (const task of result.tasks) {
      if (state.goals[task.id].status === 'completed') continue;
      state.goals[task.id] = { status: task.status, evidence: task.evidence };
    }
    if (adventureReady(book.adventure, state) && result.patches?.length) {
      const revision = state.boss.revision;
      warnings.push(
        ...applyBossPatches(state.boss, result.patches ?? [], result.revision, responseId),
      );
      if (state.boss.revision !== revision) {
        book.story[4] = linesProse(state.boss.lines);
        if (book.display?.story) book.display.story[4] = book.story[4];
      }
    } else if (result.patches?.length) warnings.push('主要目标尚未完成，未应用Boss剧情补丁');
  }
  state.responses.push(responseId);
  state.history.push(
    {
      id: responseId,
      node: expedition.index,
      role: 'user',
      content: turn.playerText || turn.choice?.label || '',
    },
    {
      id: `${responseId}-reply`,
      node: expedition.index,
      role: 'assistant',
      content: reply.content,
    },
  );
  return { duplicate: false, warnings };
}

export function adventureTurnContext(expedition, book, playerText = '', choiceCheck = null) {
  const state = expedition.adventure;
  const nodeType = expeditionNodeType(expedition);
  if (!state || !['event', 'quest', 'story'].includes(nodeType)) return null;
  const event = book.adventure?.event || null;
  const quest = book.adventure?.quest || null;
  const choice = event?.choices?.find((item) => item.id === state.event?.choiceId) || null;
  const resolvedCheck =
    nodeType === 'event' ? choiceCheck || state.event?.choiceCheck || null : null;
  return {
    mode:
      nodeType === 'story'
        ? 'story'
        : nodeType === 'event'
          ? state.event.resolved
            ? 'event-chat'
            : 'event'
          : 'quest',
    episodeId: expedition.id,
    node: expedition.index,
    playerText,
    ...(event
      ? {
          event: {
            title: event.title,
            description: event.description,
            choices: event.choices.map(({ id, label, detail, dcCheck }) => ({
              id,
              label,
              detail,
              ...(dcCheck ? { dcCheck } : {}),
            })),
          },
        }
      : {}),
    choice: choice
      ? {
          id: choice.id,
          label: choice.label,
          detail: choice.detail,
          ...(choice.dcCheck ? { dcCheck: choice.dcCheck } : {}),
        }
      : null,
    ...(resolvedCheck ? { choiceCheck: resolvedCheck } : {}),
    goals: quest ? quest.goals.map((goal) => ({ ...goal, ...state.goals[goal.id] })) : [],
    scene: quest || { title: book.title || '纯故事节点', description: '' },
    boss: { revision: state.boss.revision, lines: structuredClone(state.boss.lines) },
    fullScript: (book.story || []).map((text, index) => ({
      node: index + 1,
      temporal:
        index < expedition.index
          ? '已发生'
          : index === expedition.index
            ? '当前'
            : '未来预定，仅供衔接，禁止剧透',
      text,
    })),
    history: structuredClone(state.history),
    npcs: (book.npcs || []).map((npc) => ({
      name: npc.name,
      appearance: npc.appearance,
      history: npc.history,
      setting: npc.setting,
      temporal:
        (npc.encounter ?? 0) <= expedition.index
          ? '已到达的节点人物资料'
          : '未来预定人物，只供衔接禁止剧透',
    })),
  };
}

export function lockBoss(expedition, book) {
  if (!adventureReady(book.adventure, expedition.adventure)) throw Error('主要目标尚未完成');
  expedition.adventure.boss.locked = true;
  if (!expedition.adventure.questRewardClaimed) return true;
  return false;
}

/** Locally settle Node 2 fixed choice without waiting on the chat API. */
export function resolveLocalEventChoice(
  library,
  expedition,
  book,
  choiceId,
  choiceCheck,
  { narrative = '', dcReceipt = null, supplement = '' } = {},
) {
  const state = expedition.adventure;
  if (!state) throw Error('当前无冒险状态');
  const choice = confirmEventChoice(book.adventure, state, choiceId, supplement, choiceCheck);
  if (!state.event.resolved) {
    const reward = eventReward(expedition);
    claimBattleRewards(library, `${expedition.id}:event-2`, reward);
    recordExpeditionHarvest(expedition, `${expedition.id}:event-2`, reward);
    state.event.rewardClaimed = true;
    state.event.resolved = true;
  }
  state.event.choiceCheck = choiceCheck;
  if (dcReceipt) state.event.dcReceipt = dcReceipt;
  state.history.push(
    {
      id: `local-${expedition.index}-${choice.id}`,
      node: expedition.index,
      role: 'user',
      content: choice.label,
    },
    {
      id: `local-${expedition.index}-${choice.id}-reply`,
      node: expedition.index,
      role: 'assistant',
      content: narrative,
    },
  );
  return choice;
}

const SPOT_DEFAULT_ATTRS = Object.freeze(['wis', 'int', 'dex', 'cha']);
const SPOT_DEFAULT_OFFSETS = Object.freeze([-1, 0, 1, 0]);

/** Deterministic offline/skip fallback investigation spots derived from overview + goals. */
export function synthesizeFallbackQuestSpots(quest) {
  const overview = Array.isArray(quest?.overview) ? quest.overview : [];
  const goals = Array.isArray(quest?.goals) ? quest.goals : [];
  const reqGoals = goals.filter((g) => g.required);
  const optGoals = goals.filter((g) => !g.required);
  return overview.slice(0, 6).map((item, index) => {
    const attr = normalizeDcAttrKey(quest?.dcHints?.[index]?.attr) || SPOT_DEFAULT_ATTRS[index % 4];
    const matchedGoal =
      reqGoals[index] || optGoals[index - reqGoals.length] || reqGoals[0] || goals[0];
    const location = item?.location || `观察点 ${index + 1}`;
    return {
      index,
      label: `勘查${location}`,
      actionPrompt: `上前仔细查探「${location}」的异样`,
      attr,
      dcOffset: SPOT_DEFAULT_OFFSETS[index % 4],
      successText: `【旁白】众人沿着「${location}」细细搜寻，从残迹间拼出了关键线索，原本含糊的前路顿时明朗了几分。`,
      failText: `【旁白】试探「${location}」时触发了轻微暗绊，手忙脚乱间虽受了点波折，好在也摸清了此处的虚实。`,
      clueReveal: `在「${location}」确认了与「${matchedGoal?.title || '前路机关'}」相关的实体痕迹。`,
      goalId: matchedGoal?.id || '',
    };
  });
}

/** Record click-to-investigate outcome at Node 4 with Fail-Forward anti-softlock progress. */
export function applyQuestSpotResult(
  library,
  expedition,
  book,
  spotIndex,
  spot,
  displayCheck,
  dcReceipt,
  narrative = '',
) {
  const state = expedition.adventure;
  if (!state) throw Error('当前无冒险状态');
  state.questSpots ||= { status: 'ready', items: [], investigated: {}, error: '' };
  state.questSpots.investigated ||= {};
  state.questSpots.investigated[spotIndex] = {
    outcome: displayCheck?.outcome || 'success',
    success: Boolean(displayCheck?.success),
    clueReveal: displayCheck?.success ? spot?.clueReveal || '' : '',
  };
  if (dcReceipt) state.questLastDc = dcReceipt;

  const goals = book?.adventure?.quest?.goals || [];
  if (displayCheck?.success) {
    const preferred =
      spot?.goalId && state.goals[spot.goalId] && state.goals[spot.goalId].status !== 'completed'
        ? goals.find((g) => g.id === spot.goalId)
        : null;
    const nextRequired = goals.find((g) => g.required && state.goals[g.id]?.status !== 'completed');
    const nextOptional = goals.find((g) => state.goals[g.id]?.status !== 'completed');
    const target = preferred || nextRequired || nextOptional;
    if (target && state.goals[target.id]) {
      state.goals[target.id] = {
        status: 'completed',
        evidence: spot?.clueReveal || spot?.label || '通过现场调查取得突破',
      };
    }
  }

  const exploredCount = Object.keys(state.questSpots.investigated).length;
  const overviewCount = (book?.adventure?.quest?.overview || []).length || 4;
  if (exploredCount >= Math.min(3, overviewCount)) {
    for (const goal of goals) {
      if (goal.required && state.goals[goal.id]?.status !== 'completed') {
        state.goals[goal.id] = {
          status: 'completed',
          evidence: '综合多处现场勘查线索，历经波折后终将前行道路打通',
        };
      }
    }
  }

  state.history.push(
    {
      id: `spot-${spotIndex}`,
      node: expedition.index,
      role: 'user',
      content: spot?.actionPrompt || spot?.label || `调查点 ${spotIndex + 1}`,
    },
    {
      id: `spot-${spotIndex}-reply`,
      node: expedition.index,
      role: 'assistant',
      content: narrative || (displayCheck?.success ? spot?.successText : spot?.failText) || '',
    },
  );
  return state.questSpots.investigated[spotIndex];
}
