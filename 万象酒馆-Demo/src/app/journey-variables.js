import { settingOnly } from '../ai/contracts.js';
import { nextBondCandidate } from '../bond-stories.js';
import { encounterLevel } from '../enemy-growth.js';
import { skippingAi } from '../generation-options.js';
import { applyDungeonVariables, applyInvitationVariables } from '../journey-variables.js';
import { isTestScriptRecord } from '../memory.js';
import { routeKey } from '../worlds.js';
import { currentEncounterSpec } from '../expedition.js';

export function createJourneyVariables(context) {
  const { session } = context;
  const jobs = new Map();
  const library = () => session.ai.library;
  const current = (job) => job.owner === library() && !session.runtime.disposed;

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
    try {
      if (job.input.mode === 'dungeon') applyDungeonVariables(owner, job.outcome, job.result);
      else applyInvitationVariables(owner, job.id, job.result);
      if (!context.generation.save()) throw Error('结果未能保存，请整理存档空间后重试。');
    } catch (failure) {
      Object.assign(owner, prior);
      throw failure;
    }
    job.applied = true;
    jobs.delete(job.id);
    context.shell.toast(job.input.mode === 'dungeon' ? '旅途见闻已收录' : '约见回忆与下次话题已收录');
    if (job.input.mode === 'invitation') context.daily?.refresh();
  }

  function reportFailure(job, failure) {
    if (!current(job)) return;
    context.apiClient.setBackgroundStatus(`variable:${job.id}`, {
      text: `见闻整理失败 · ${failure.message}`,
      action: '重试',
      onAction: () => request(job),
      onCancel: () => {
        jobs.delete(job.id);
        context.apiClient.setBackgroundStatus(`variable:${job.id}`, null);
      },
    });
  }

  function request(job) {
    if (!current(job) || job.pending) return;
    context.apiClient.setBackgroundStatus(`variable:${job.id}`, null);
    const controller = new AbortController();
    job.controller = controller;
    job.pending = (async () => {
      try {
        if (!job.result) {
          const { variable } = await context.apiClient.request('generate/variable', job.input, {
            signal: controller.signal,
            background: true,
          });
          if (!variable) throw Error('变量 API 未返回有效结果');
          job.result = variable;
        }
        if (!controller.signal.aborted) commit(job);
      } catch (failure) {
        reportFailure(job, failure);
      } finally {
        job.pending = null;
        if (!current(job)) jobs.delete(job.id);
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
      bondCandidate: candidate ? { pair: candidate.pair, tier: candidate.tier } : null,
    };
  }

  function startDungeon(book, trip) {
    if (!book?.runId || book.recollection || isTestScriptRecord(book) || !trip ||
        skippingAi(session.ai.generationOptions) || jobs.has(book.runId)) return;
    const owner = library();
    const record = owner.history.find((entry) => entry.runId === book.runId);
    if (!record) return;
    const map = trip.exploration ? routeKey(trip.exploration) : record.map || 'ruins';
    const spec = currentEncounterSpec(trip, 4);
    const known = new Set(owner.characters.map((entry) => entry.setting.name));
    const npcPlaceholders = (book.npcs || []).filter(({ name }) => !known.has(name))
      .map(({ name, roleHint, encounter }) => ({ name, roleHint, encounter: encounter ?? 0 }));
    const job = {
      id: book.runId,
      owner,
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
        ...cast(owner, (trip.partyIds || owner.party).filter(Boolean), book.party),
      },
      source: { runId: book.runId, scriptId: book.id, title: book.title, map,
        level: encounterLevel(spec), npcPlaceholders },
    };
    jobs.set(job.id, job);
    request(job);
  }

  return {
    startDungeon,
    finishDungeon(book, trip, won) {
      if (!book?.runId || !trip) return;
      startDungeon(book, trip);
      const job = jobs.get(book.runId);
      if (!job || job.outcome || !current(job)) return;
      const record = job.owner.history.find((entry) => entry.runId === book.runId);
      const seen = [...new Set([...(record?.lines || []).map(({ encounter, stage }) =>
        stage === 'tavern-prelude' ? -1 : encounter), ...(record?.played || []).flatMap((key) => {
        const match = /-(\d+)-before$/.exec(key);
        return match ? [Number(match[1])] : [];
      })])];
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
          transcript: record.text.length > 10000
            ? `${record.text.slice(0, 2000)}\n…\n${record.text.slice(-8000)}`
            : record.text,
          ...cast(owner, [owner.campaign?.protagonistId, member].filter(Boolean), people),
        },
      };
      jobs.set(job.id, job);
      request(job);
    },
    pendingSettlement() {
      return Promise.all([...jobs.values()].filter((job) => current(job) && job.outcome)
        .map((job) => job.pending).filter(Boolean));
    },
    dispose() {
      for (const job of jobs.values()) job.controller?.abort();
      jobs.clear();
    },
  };
}
