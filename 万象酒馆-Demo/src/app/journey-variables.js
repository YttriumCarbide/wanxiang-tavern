import { settingOnly } from '../ai/contracts.js';
import { nextBondCandidate } from '../bond-stories.js';
import { encounterLevel } from '../enemy-growth.js';
import { node4PlayMode, skippingAi } from '../generation-options.js';
import { applyDungeonVariables, applyInvitationVariables } from '../journey-variables.js';
import { isTestScriptRecord } from '../memory.js';
import { routeKey } from '../worlds.js';
import { currentEncounterSpec } from '../expedition.js';
import { synthesizeFallbackQuestSpots } from '../adventure/state.js';

export function createJourneyVariables(context) {
  const { session } = context;
  const jobs = new Map();
  const questJobs = new Map();
  let lastVariableNotice = null;
  const library = () => session.ai.library;
  const current = (job) => job.owner === library() && !session.runtime.disposed;
  const syncLedger = () => context.ledger?.sync?.();

  function commit(job) {
    if (!job.result || !job.outcome || job.applied || !current(job)) return;
    const owner = job.owner;
    // Stage derived data so failed persistence does not leak unclaimed items into the live save.
    const prior = {
      archives: owner.archives,
      equipment: owner.equipment,
      bondStories: owner.bondStories,
      ...(job.input.mode === 'dungeon'
        ? { history: owner.history, exploration: owner.exploration }
        : { invitationHistory: owner.invitationHistory, daily: owner.daily }),
    };
    for (const [key, data] of Object.entries(prior)) owner[key] = structuredClone(data);
    let equipment = [];
    try {
      if (job.input.mode === 'dungeon')
        equipment = applyDungeonVariables(owner, job.outcome, job.result);
      else applyInvitationVariables(owner, job.id, job.result);
      if (!context.generation.save()) throw Error('结果未能保存，请整理存档空间后重试。');
    } catch (failure) {
      Object.assign(owner, prior);
      throw failure;
    }
    job.applied = true;
    job.status = 'ready';
    job.error = '';
    jobs.delete(job.id);
    const readyText =
      job.input.mode === 'dungeon' ? '旅途见闻与收获已收录' : '约见回忆与后续话题已收录';
    lastVariableNotice = {
      id: job.id,
      mode: job.input.mode,
      label: job.input.mode === 'dungeon' ? '副本变量' : '约见变量',
      status: 'ready',
      detail: readyText,
    };
    context.shell.toast(
      equipment.length
        ? `旅途见闻已收录，${equipment.length} 件装备已放入背包。`
        : job.input.mode === 'dungeon'
          ? '旅途见闻已收录'
          : '约见回忆与下次话题已收录',
    );
    if (equipment.length) context.backpack?.refreshInnBag();
    if (job.input.mode === 'invitation') context.daily?.refresh();
    context.shell?.renderParty?.();
    syncLedger();
  }

  function reportFailure(job, failure) {
    if (!current(job)) return;
    job.status = 'error';
    job.error = failure?.message || '请求失败';
    if (job.trip?.adventure?.questSpots && job.trip.adventure.questSpots.status !== 'ready') {
      job.trip.adventure.questSpots.status = 'error';
      job.trip.adventure.questSpots.error = job.error;
      context.adventure?.render?.();
    }
    context.shell?.toast?.('变量 API 请求失败：' + job.error);
    syncLedger();
    context.generation?.reportApiFailure?.('variable', failure, {
      input: job.input,
      retryLabel: '重试变量 API',
      disableLocalValidate: true,
      silent: true,
      onRetry: () => request(job, { force: true }),
    });
  }

  function applyQuestSpotsFromVariable(trip, spots) {
    if (!trip?.adventure || !Array.isArray(spots) || !spots.length) return false;
    trip.adventure.questSpots = {
      ...(trip.adventure.questSpots || {}),
      items: spots,
      status: 'ready',
      error: '',
    };
    context.generation?.save?.();
    context.shell?.toast?.('第四节点可点击调查内容已准备就绪');
    context.adventure?.render?.();
    return true;
  }

  function request(job, { force = false } = {}) {
    if (!current(job)) return;
    if (force) {
      job.controller?.abort();
      job.pending = null;
      job.result = null;
      job.applied = false;
    } else if (job.pending) {
      return;
    }
    if (lastVariableNotice?.id === job.id) lastVariableNotice = null;
    const controller = new AbortController();
    job.controller = controller;
    job.status = 'loading';
    job.error = '';
    if (job.trip?.adventure && job.input.overview?.length) {
      job.trip.adventure.questSpots = {
        ...(job.trip.adventure.questSpots || { items: [], investigated: {} }),
        status: 'loading',
        error: '',
      };
      context.adventure?.render?.();
    }
    syncLedger();
    job.pending = (async () => {
      try {
        if (!job.result) {
          const { variable } = await context.apiClient.request('generate/variable', job.input, {
            signal: controller.signal,
            background: true,
            ledgerOnly: true,
          });
          if (job.controller !== controller || controller.signal.aborted) return;
          if (!variable) throw Error('变量 API 未返回有效结果');
          if (job.trip?.adventure && job.input.overview?.length) {
            if (!Array.isArray(variable.questSpots) || !variable.questSpots.length) {
              throw Error('变量 API 未返回有效的节点4调查内容');
            }
            applyQuestSpotsFromVariable(job.trip, variable.questSpots);
          }
          job.result = variable;
          job.status = 'ready';
          job.error = '';
        }
        if (job.controller === controller && !controller.signal.aborted) {
          commit(job);
          syncLedger();
        }
      } catch (failure) {
        if (job.controller === controller && failure?.name !== 'AbortError') {
          reportFailure(job, failure);
        }
      } finally {
        if (job.controller === controller) job.pending = null;
        if (!current(job)) jobs.delete(job.id);
        syncLedger();
      }
    })();
  }

  function cast(owner, preferred, storyCast = []) {
    const occupied = [...jobs.values()]
      .filter((job) => job.owner === owner)
      .map((job) => job.input.bondCandidate)
      .filter(Boolean);
    const candidate = nextBondCandidate(owner, preferred, occupied);
    const ids = new Set([...(candidate?.pair || []), ...preferred]);
    const people = new Map(storyCast.map((entry) => [entry.id, entry]));
    for (const entry of owner.characters) {
      if (ids.has(entry.id) && !people.has(entry.id)) people.set(entry.id, settingOnly(entry));
    }
    return {
      people: [...people.values()],
      bondCandidate: candidate
        ? {
            pair: candidate.pair,
            tier: candidate.tier,
            settingScope: 'pure-daily-detached',
            minCharacters: 500,
            guidance:
              '完全脱离当前副本/关卡/敌人或本次约见事件进度，写成任何时候翻看都自然成立的纯粹日常向剧情（如酒馆大厅、壁炉边、露台、工坊、午茶、保养装备、散步闲聊）；对话与旁白总计至少 500 字（建议 550～800 字、8～16 句，用【旁白】... 与【对白：角色名】... 交替演出）。',
          }
        : null,
    };
  }

  function startDungeon(book, trip) {
    if (
      !book?.runId ||
      book.recollection ||
      isTestScriptRecord(book) ||
      !trip ||
      skippingAi(session.ai.generationOptions)
    )
      return;
    const owner = library();
    const existingJob = jobs.get(book.runId);
    if (existingJob) {
      if (
        existingJob.owner !== owner &&
        owner.history.some((entry) => entry.runId === book.runId)
      ) {
        existingJob.owner = owner;
      }
      return;
    }
    const record = owner.history.find((entry) => entry.runId === book.runId);
    if (!record) return;
    const map = trip.exploration ? routeKey(trip.exploration) : record.map || 'ruins';
    const spec = currentEncounterSpec(trip, 4);
    const known = new Set(owner.characters.map((entry) => entry.setting.name));
    const npcPlaceholders = (book.npcs || [])
      .filter(({ name }) => !known.has(name))
      .map(({ name, roleHint, encounter }) => ({ name, roleHint, encounter: encounter ?? 0 }));
    const quest = book.adventure?.quest;
    const mode4 = book.nodeModes?.node4 || node4PlayMode(session.ai.generationOptions);
    const questReady = trip.adventure?.questSpots?.status === 'ready';
    const includeQuest = Boolean(
      mode4 !== 'old' && quest?.overview?.length && quest?.goals?.length && trip.adventure,
    );
    if (includeQuest && !questReady) {
      trip.adventure.questSpots ||= { status: 'loading', items: [], investigated: {}, error: '' };
      trip.adventure.questSpots.status = 'loading';
      trip.adventure.questSpots.error = '';
    }
    const job = {
      id: book.runId,
      owner,
      book,
      trip,
      input: {
        mode: 'dungeon',
        // Speculative victory draft. Final assets are gated by the actual result in commit().
        markedVictory: true,
        phase: 'forecast',
        title: book.title,
        map,
        region: spec.name,
        enemies: spec.enemyIds,
        synopsis: book.synopsis,
        script: book.story || book.scenes,
        epilogue: book.adventure?.epilogue,
        npcPlaceholders,
        ...(includeQuest
          ? {
              questTitle: quest.title,
              description: quest.description,
              overview: quest.overview,
              goals: quest.goals,
            }
          : {}),
        ...cast(owner, (trip.partyIds || owner.party).filter(Boolean), book.party),
      },
      source: {
        runId: book.runId,
        scriptId: book.id,
        title: book.title,
        map,
        level: encounterLevel(spec),
        npcPlaceholders,
      },
    };
    jobs.set(job.id, job);
    request(job);
  }

  function startQuestSpots(book, trip, { force = false } = {}) {
    const quest = book?.adventure?.quest;
    const advState = trip?.adventure;
    if (!quest?.overview?.length || !advState) return null;
    const mode4 = book?.nodeModes?.node4 || node4PlayMode(session.ai.generationOptions);
    if (mode4 === 'old') return null;
    advState.questSpots ||= { status: 'idle', items: [], investigated: {}, error: '' };
    if (!force && advState.questSpots.status === 'ready' && advState.questSpots.items?.length) {
      return Promise.resolve(advState.questSpots.items);
    }
    const dungeonJob = book?.runId ? jobs.get(book.runId) : null;
    if (
      dungeonJob &&
      current(dungeonJob) &&
      !dungeonJob.applied &&
      dungeonJob.input.overview?.length
    ) {
      dungeonJob.trip = trip;
      dungeonJob.book = book;
      if (force) {
        request(dungeonJob, { force: true });
      } else if (dungeonJob.result?.questSpots?.length) {
        applyQuestSpotsFromVariable(trip, dungeonJob.result.questSpots);
        return Promise.resolve(advState.questSpots.items);
      } else if (!dungeonJob.pending) {
        request(dungeonJob);
      }
      return dungeonJob.pending
        ? dungeonJob.pending.then(() => advState.questSpots.items || [])
        : Promise.resolve(advState.questSpots.items || []);
    }
    const jobId = `${trip.id}:quest-spots`;
    const existing = questJobs.get(jobId);
    if (!force && existing?.pending) return existing.pending;
    if (force && existing?.controller) existing.controller.abort();

    if (
      skippingAi(session.ai.generationOptions) ||
      book?.recollection ||
      isTestScriptRecord(book)
    ) {
      advState.questSpots.items = synthesizeFallbackQuestSpots(quest);
      advState.questSpots.status = 'ready';
      advState.questSpots.error = '';
      context.adventure?.render?.();
      return Promise.resolve(advState.questSpots.items);
    }

    const owner = library();
    const partyIds = (trip.partyIds || owner.party).filter(Boolean);
    const party = partyIds
      .map((id) => owner.characters.find((c) => c.id === id))
      .filter(Boolean)
      .map((entry) => settingOnly(entry));
    const controller = new AbortController();
    advState.questSpots.status = 'loading';
    advState.questSpots.error = '';
    syncLedger();
    const job = { id: jobId, owner, trip, controller, pending: null };
    const questInput = {
      mode: 'quest',
      title: book.title,
      questTitle: quest.title,
      description: quest.description,
      overview: quest.overview,
      goals: quest.goals,
      storyOpening: book.story?.[3] || '',
      party,
    };
    const pending = (async () => {
      try {
        const { variable } = await context.apiClient.request('generate/variable', questInput, {
          signal: controller.signal,
          background: true,
          ledgerOnly: true,
        });
        if (!current(job) || controller.signal.aborted) return null;
        const spots = Array.isArray(variable?.questSpots) ? variable.questSpots : [];
        if (!spots.length) throw Error('变量 API 未返回有效的节点4调查内容');
        advState.questSpots.items = spots;
        advState.questSpots.status = 'ready';
        advState.questSpots.error = '';
        context.generation?.save?.();
        context.shell?.toast?.('第四节点可点击调查内容已准备就绪');
        context.adventure?.render?.();
        syncLedger();
        return spots;
      } catch (failure) {
        if (!current(job) || failure?.name === 'AbortError') return null;
        advState.questSpots.status = 'error';
        advState.questSpots.error = failure.message || '生成调查内容失败';
        context.shell?.toast?.(`节点4调查内容生成失败：${advState.questSpots.error}`);
        context.adventure?.render?.();
        syncLedger();
        context.generation?.reportApiFailure?.('variable', failure, {
          input: questInput,
          retryLabel: '重新生成调查内容',
          disableLocalValidate: true,
          onRetry: () => void startQuestSpots(book, trip, { force: true }),
        });
        return null;
      } finally {
        if (questJobs.get(jobId) === job) questJobs.delete(jobId);
        syncLedger();
      }
    })();
    job.pending = pending;
    questJobs.set(jobId, job);
    return pending;
  }

  function ensureQuestSpots(book, trip, options = {}) {
    return startQuestSpots(book, trip, options);
  }

  function jobStatusEntry(job) {
    const mode = job.input.mode;
    const label = mode === 'dungeon' ? '副本变量' : '约见变量';
    if (job.status === 'error') {
      return {
        key: mode,
        label,
        status: 'error',
        detail: job.error || '请求失败',
        retryable: !job.applied,
        hasResponse: true,
      };
    }
    if (job.pending || job.status === 'loading') {
      return {
        key: mode,
        label,
        status: 'loading',
        detail: '正在请求中…',
        retryable: !job.applied,
        hasResponse: false,
      };
    }
    return {
      key: mode,
      label,
      status: 'ready',
      detail: job.outcome
        ? mode === 'dungeon'
          ? '旅途见闻与收获已收录'
          : '约见回忆与后续话题已收录'
        : '已预备（通关后自动收录）',
      retryable: !job.applied,
      hasResponse: Boolean(job.result),
    };
  }

  function status() {
    const entries = [];
    const skip = skippingAi(session.ai.generationOptions);
    const book = session.ai.activeScript;
    const trip = session.journey.expedition;
    const activeScriptEligible = Boolean(
      book?.runId && trip && !book.recollection && !isTestScriptRecord(book),
    );
    const seenJobIds = new Set();
    if (activeScriptEligible) {
      const dungeonJob = jobs.get(book.runId);
      if (dungeonJob && current(dungeonJob)) {
        seenJobIds.add(dungeonJob.id);
        entries.push({
          ...jobStatusEntry(dungeonJob),
          retryable: !skip && !dungeonJob.applied,
        });
      }
      const mode4 = book.nodeModes?.node4 || node4PlayMode(session.ai.generationOptions);
      if (mode4 !== 'old' && book.adventure?.quest?.overview?.length && trip.adventure) {
        const qs = trip.adventure.questSpots;
        if (qs?.status && ['loading', 'ready', 'error'].includes(qs.status)) {
          entries.push({
            key: 'quest',
            label: '节点4调查',
            status: qs.status,
            detail:
              qs.status === 'loading'
                ? '正在请求中…'
                : qs.status === 'error'
                  ? qs.error || '生成失败'
                  : `已就绪（${qs.items?.length || 0} 处可调查）`,
            retryable: !skip && trip.adventure.status !== 'resolved',
            hasResponse: qs.status === 'ready' || qs.status === 'error',
          });
        }
      }
    }
    for (const job of jobs.values()) {
      if (!current(job) || seenJobIds.has(job.id)) continue;
      entries.push({ ...jobStatusEntry(job), retryable: !skip && !job.applied });
    }
    if (!entries.length && lastVariableNotice) {
      entries.push({
        key: lastVariableNotice.mode,
        label: lastVariableNotice.label,
        status: lastVariableNotice.status,
        detail: lastVariableNotice.detail,
        retryable: false,
        hasResponse: true,
      });
    }
    return {
      entries,
      hasPending: entries.some((entry) => entry.status === 'loading'),
      hasError: entries.some((entry) => entry.status === 'error'),
      canRetry: entries.some((entry) => entry.retryable),
      hasResponse: entries.some((entry) => entry.hasResponse),
      hasAny: entries.length > 0,
    };
  }

  function retryCurrent() {
    if (skippingAi(session.ai.generationOptions)) {
      context.shell?.toast?.('开发者模式已跳过AI生成，无法重新请求变量');
      return false;
    }
    let triggered = false;
    const book = session.ai.activeScript;
    const trip = session.journey.expedition;
    const activeRunId =
      book?.runId && trip && !book.recollection && !isTestScriptRecord(book) ? book.runId : null;
    if (activeRunId) {
      const existing = jobs.get(activeRunId);
      if (!existing) {
        startDungeon(book, trip);
        triggered = Boolean(jobs.get(activeRunId));
      } else if (!existing.applied) {
        request(existing, { force: true });
        triggered = true;
      } else if (
        book.adventure?.quest?.overview?.length &&
        trip.adventure &&
        trip.adventure.status !== 'resolved'
      ) {
        void startQuestSpots(book, trip, { force: true });
        triggered = true;
      }
    }
    for (const job of jobs.values()) {
      if (!current(job) || job.applied || job.id === activeRunId) continue;
      request(job, { force: true });
      triggered = true;
    }
    if (triggered) {
      context.shell?.toast?.('已重新请求变量 API');
      syncLedger();
    }
    return triggered;
  }

  return {
    startDungeon,
    startQuestSpots,
    ensureQuestSpots,
    status,
    retryCurrent,
    finishDungeon(book, trip, won) {
      if (!book?.runId || !trip) return;
      startDungeon(book, trip);
      const job = jobs.get(book.runId);
      if (!job || job.outcome || !current(job)) return;
      const record = job.owner.history.find((entry) => entry.runId === book.runId);
      const seen = [
        ...new Set([
          ...(record?.lines || []).map(({ encounter, stage }) =>
            stage === 'tavern-prelude' ? -1 : encounter,
          ),
          ...(record?.played || []).flatMap((key) => {
            const match = /-(\d+)-before$/.exec(key);
            return match ? [Number(match[1])] : [];
          }),
        ]),
      ];
      job.outcome = { ...job.source, won, seen };
      try {
        commit(job);
      } catch (failure) {
        reportFailure(job, failure);
      }
    },
    invitation(runId, member, people) {
      if (skippingAi(session.ai.generationOptions)) return;
      const owner = library();
      const record = owner.invitationHistory.find((entry) => entry.id === runId);
      if (!record || jobs.has(runId)) return;
      const job = {
        id: runId,
        owner,
        outcome: true,
        input: {
          mode: 'invitation',
          person: record.person,
          title: record.title,
          place: record.place,
          transcript:
            record.text.length > 10000
              ? `${record.text.slice(0, 2000)}\n…\n${record.text.slice(-8000)}`
              : record.text,
          ...cast(owner, [owner.campaign?.protagonistId, member].filter(Boolean), people),
        },
      };
      jobs.set(job.id, job);
      request(job);
    },
    pendingSettlement() {
      return Promise.all(
        [...jobs.values()]
          .filter((job) => current(job) && job.outcome)
          .map((job) => job.pending)
          .filter(Boolean),
      );
    },
    dispose() {
      lastVariableNotice = null;
      for (const job of jobs.values()) job.controller?.abort();
      jobs.clear();
      for (const job of questJobs.values()) job.controller?.abort();
      questJobs.clear();
    },
  };
}
