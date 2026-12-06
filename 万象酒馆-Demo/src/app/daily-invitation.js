import { gameTime, withInvitationMemories } from '../memory.js';
import { settingOnly } from '../ai/contracts.js';
import { applyFutureDialogue, dialogueTargets } from './future-dialogue.js';
import { officialCharacter } from '../ai/library.js';
import { TOWN_GUESTS } from '../content/town-guests.js';
import { TAVERN_VISITORS, standingSprite } from '../content/tavern-visitors.js';
import { formatCharacterSetting } from '../ai/character-setting.js';
import { parseGalText } from '../gal.js';
import { dailySceneTime, startTavernActivity } from '../daily.js';
import { invitationPlayMode } from '../generation-options.js';
import { dcAttrLabel } from '../dc.js';
import { claimBattleRewards } from '../rewards.js';
import { createWorldLoadingOverlay } from '../shared/scene-loading.js';
import { escapeText } from '../ui.js';
import { html } from '../shared/html.js';
import {
  INVITATION_SCENES,
  PERSONAL_EVENT_TRUST,
  applyInvitationPatches,
  invitationAdvance,
  invitationBrief,
  invitationExcerpt,
  invitationRecord,
  invitationSceneProse,
  invitationTranscript,
  invitationTrust,
} from '../invitation.js';
import { addPairAffection, relationship } from '../relationships.js';
import { recruitmentPassed, recruitmentStatus } from '../recruitment.js';
import { prepareFreeDcContext, resolveFixedChoiceCheck } from '../dc-rp.js';
import { resolveGalBackdrop } from './gal-backdrop.js';
import {
  availableInvitationCities,
  invitationCityVenues,
  invitationVenue,
  sameCityStreet,
  validateCityInvitationPlan,
} from '../invitation-location.js';

function invitationDialogueScenes(run) {
  return [...run.plan.stages.slice(run.index + 1), run.plan.finale].map((scene) => ({
    id: scene.id || 'finale',
    text: invitationSceneProse(run, scene),
    write(text) {
      scene.intro = text;
      if (run.sceneEdits) delete run.sceneEdits[scene.id || 'finale'];
    },
  }));
}

function unrecruitedTavernGuests(library) {
  return Object.entries(TOWN_GUESTS).flatMap(([key, guest]) => {
    const id = 'official-' + key;
    if (library.characters.some((member) => member.id === id)) return [];
    const sprite = TAVERN_VISITORS.find((entry) => entry.combatId === key);
    return [
      {
        id,
        source: 'town',
        combat: {
          ...structuredClone(guest.combat),
          ...(sprite ? { customStanding: standingSprite(sprite) } : {}),
        },
        setting: {
          name: guest.setting.name,
          worldbook: formatCharacterSetting(guest.setting, {
            skillCount: guest.combat.skills.length,
          }),
          ...(Array.isArray(guest.setting.mvpLines)
            ? { mvpLines: structuredClone(guest.setting.mvpLines) }
            : {}),
          formatVersion: 3,
        },
      },
    ];
  });
}

export function invitationCandidates(library, city = 'starbell') {
  return [
    ...library.characters.filter((member) => member.id !== library.campaign?.protagonistId),
    ...(city === 'starbell' ? unrecruitedTavernGuests(library) : []),
  ];
}

export function canRecruitInvitation(library, id) {
  return recruitmentStatus(library, id)?.ready === true;
}

export function createDailyInvitation(context, { getScene, navigate, complete, refresh }) {
  const library = () => context.session.ai.library;
  const active = () => library().daily.active;
  const current = () => (active()?.kind === 'invitation' ? active().run : null);
  const save = () => context.generation.save();
  const owner = 'daily-invitation';
  const stagePanel = document.querySelector('#gal-stage');
  const form = document.createElement('form');
  form.id = 'daily-invitation';
  form.hidden = true;
  form.innerHTML = `<header class="invite-meta">
    <span class="invite-progress" aria-live="polite"></span>
    <div class="invite-actions"><button type="button" data-invite-end>结束约见</button></div></header>
    <div class="invite-choices" aria-label="本幕选项" hidden></div>
    <div class="invite-reply">
      <textarea id="invite-input" rows="3" maxlength="3000" required
        aria-label="约见回应" placeholder="你想说什么，或做什么？"></textarea>
      <button id="invite-send" type="submit" aria-label="回应">回应</button>
    </div>
    <p class="invite-error" role="status"></p>`;
  document.body.append(form);
  const choicesLayer = document.createElement('div');
  choicesLayer.className = 'gal-invite-choices';
  choicesLayer.setAttribute('aria-label', '本幕抉择');
  choicesLayer.hidden = true;
  const receiptBanner = document.createElement('aside');
  receiptBanner.className = 'gal-invite-receipt';
  receiptBanner.setAttribute('aria-live', 'polite');
  receiptBanner.hidden = true;
  stagePanel.append(receiptBanner, choicesLayer);
  const field = form.querySelector('textarea');
  const choices = form.querySelector('.invite-choices');
  const notice = form.querySelector('.invite-error');
  let request = null;
  let reservationController = null;
  let workspace = false;
  let reading = false;
  let resolvingChoice = false;
  let lastBackdropKey = '';

  function placeName(run, id) {
    return run?.allowedScenes?.[id] || INVITATION_SCENES[id] || '';
  }

  function venue(run, id) {
    if (!run?.city || !Object.hasOwn(run.allowedScenes || {}, id)) return null;
    return invitationVenue(library(), run.city, id);
  }

  function activeAct(run) {
    return run.unread?.type === 'finale' ? run.plan.finale : run.plan.stages[run.index];
  }

  function invitationBackdrop(run, act) {
    const place = venue(run, run.scene);
    const timeOfDay = dailySceneTime(active()) || 'day';
    const backdrop = resolveGalBackdrop({
      sceneId: place?.streetScene || run.scene,
      timeOfDay,
      stageTitle: act?.title,
      invitationMode: true,
    }) || {
      key: `invitation-fallback:${run.scene}:${act?.title || ''}:${timeOfDay}`,
      image: place?.image || './assets/title-tavern.png',
      cityName: '星钟城',
      placeName: placeName(run, run.scene) || act?.title || '约见之处',
      pos: '50% 48%',
      scale: 1.48,
      blur: 9.5,
      bri: timeOfDay === 'night' ? 0.44 : 0.5,
      sat: 0.98,
      mood: timeOfDay === 'night' ? 'star' : 'candle',
      cinemaBars: true,
      environment: act?.environment
        ? { placeId: run.scene, title: placeName(run, run.scene) || '', text: act.environment }
        : null,
    };
    if (place?.image) backdrop.image = place.image;
    backdrop.blur = Math.max(8.5, backdrop.blur || 9);
    backdrop.bri = Math.min(0.54, backdrop.bri || 0.5);
    backdrop.cinemaBars = true;
    return backdrop;
  }

  function setReservationStatus(text, action, onAction, onCancel) {
    context.apiClient.setBackgroundStatus('script-reservation', {
      text,
      ...(action ? { action } : {}),
      ...(onAction ? { onAction } : {}),
      ...(onCancel ? { onCancel, cancelLabel: '取消预约' } : {}),
    });
  }

  function cancelReservation(reservation = library().daily.memory.invitationReservation) {
    const currentReservation = library().daily.memory.invitationReservation;
    if (!reservation || currentReservation?.id !== reservation.id) return false;
    delete library().daily.memory.invitationReservation;
    if (!save()) {
      library().daily.memory.invitationReservation = currentReservation;
      setReservationStatus(
        '约见取消未能保存，预约仍保留。',
        '重试取消',
        () => cancelReservation(currentReservation),
        () => {},
      );
      return false;
    }
    reservationController?.abort();
    reservationController = null;
    context.apiClient.setBackgroundStatus('script-reservation', null);
    refresh();
    return true;
  }

  function requestReservation(reservation) {
    if (!reservation || reservationController || reservation.status === 'ready') return;
    const controller = new AbortController();
    reservationController = controller;
    const ownerLibrary = library();
    const currentReservation = () =>
      !context.session.runtime.disposed &&
      ownerLibrary === library() &&
      library().daily.memory.invitationReservation === reservation;
    const retry = () => {
      if (!currentReservation()) return;
      reservation.status = 'pending';
      save();
      requestReservation(reservation);
    };
    void (async () => {
      try {
        setReservationStatus('约见筹备中 0/1（等待旅途见闻收录）', null, null, () =>
          cancelReservation(reservation),
        );
        await context.journeyVariables?.pendingSettlement();
        if (!currentReservation() || controller.signal.aborted) return;
        setReservationStatus('约见筹备中 0/1（正在撰写）', null, null, () =>
          cancelReservation(reservation),
        );
        const input = withInvitationMemories('script', reservation.input, library());
        const result = reservation.run.plan
          ? null
          : await context.apiClient.request('generate/script', input, {
              signal: controller.signal,
              background: true,
            });
        if (!currentReservation() || controller.signal.aborted) return;
        const run = reservation.run;
        const startScene = reservation.input.invitation.startScene;
        if (!venue(run, startScene)) throw Error('开场地点已不可用');
        if (!run.plan) {
          if (!result?.invitation) throw Error('约见剧本缺少计划数据');
          run.plan = validateCityInvitationPlan(result.invitation, {
            startScene,
            allowedScenes: run.allowedScenes,
          });
          queueScene(run, run.plan.stages[0], 'intro');
        }
        run.scene = startScene;
        delete run.destination;
        delete run.arriving;
        reservation.status = 'ready';
        if (!save()) throw Error('约见剧本已生成，但尚未保存；请重试写入。');
        setReservationStatus(
          '约见筹备 1/1（已就绪）',
          '开始约见',
          () => context.daily?.resumeInvitationReservation?.(),
          () => cancelReservation(reservation),
        );
      } catch (failure) {
        if (!currentReservation() || controller.signal.aborted) return;
        reservation.status = 'failed';
        reservation.error = failure.message;
        save();
        setReservationStatus('约见筹备失败 · ' + failure.message, '重试约见', retry, () =>
          cancelReservation(reservation),
        );
        context.generation?.reportApiFailure?.('script', failure, {
          input: reservation.input,
          retryLabel: '重试约见剧本',
          disableLocalValidate: true,
          onRetry: retry,
        });
      } finally {
        if (reservationController === controller) reservationController = null;
      }
    })();
  }

  function target(id) {
    return invitationCandidates(library()).find((member) => member.id === id) || null;
  }

  function party(run) {
    const protagonist = library().characters.find(
      (member) => member.id === library().campaign?.protagonistId,
    );
    const member = target(run.member);
    if (!member) throw Error('这位角色当前不在可约见名单');
    return [protagonist, member].filter(Boolean).map(settingOnly);
  }

  function renderReceiptBanner(run) {
    const receipt = run?.lastChoiceReceipt;
    if (!workspace || !receipt || !receipt.chips?.length) {
      receiptBanner.hidden = true;
      receiptBanner.replaceChildren();
      return;
    }
    receiptBanner.hidden = false;
    receiptBanner.innerHTML = receipt.chips
      .map(
        (chip) =>
          html`<span class="gal-invite-receipt-chip ${chip.warn ? 'is-warn' : ''}"
            >${escapeText(chip.text)}</span
          >`,
      )
      .join('');
  }

  function stageChoiceEntries(stage) {
    if (Array.isArray(stage?.choiceEntries) && stage.choiceEntries.length) {
      return stage.choiceEntries;
    }
    return (stage?.choices || []).map((label, index) => ({
      id: `choice-${index + 1}`,
      label,
      check: stage?.choiceChecks?.[index] || null,
      reward: { trust: 1, gold: 0 },
    }));
  }

  function update() {
    const run = current();
    if (!run?.plan || form.hidden) {
      choicesLayer.hidden = true;
      receiptBanner.hidden = true;
      return;
    }
    const stage = run.plan.stages[run.index];
    const turns = run.turns.filter((turn) => turn.stageId === stage.id);
    const isNewMode = run.playMode !== 'old';
    form.classList.toggle('is-new-mode', isNewMode);
    form.querySelector('.invite-progress').textContent =
      `第 ${run.index + 1}/${run.plan.stages.length} 幕 · ${placeName(run, run.scene)}${stage.title ? ' · ' + stage.title : ''}`;
    field.placeholder = isNewMode
      ? '选择上方抉择直接推进，或补充自定义话语…'
      : '你想说什么，或做什么？';
    field.disabled =
      !!request || reading || resolvingChoice || !!run.unread || invitationAdvance(run);
    form.querySelector('[type="submit"]').disabled = field.disabled;
    form.querySelector('[data-invite-end]').disabled = !!request || reading || resolvingChoice;
    const available = !field.disabled && !turns.length ? stageChoiceEntries(stage) : [];
    choices.hidden = true;
    choicesLayer.hidden = !available.length || !workspace;
    choicesLayer.replaceChildren(
      ...available.map((entry, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'gal-invite-choice-btn';
        button.dataset.inviteChoice = String(index);
        const hasRichMeta = Boolean(entry.stance || entry.effectHint || entry.check);
        if (!hasRichMeta) {
          button.textContent = entry.label;
        } else {
          const badges = [
            entry.stance
              ? html`<span class="gal-choice-stance">${escapeText(entry.stance)}</span>`
              : '',
            entry.check?.attr
              ? html`<span class="gal-choice-dc"
                  >${escapeText(dcAttrLabel(entry.check.attr))} DC${entry.check.dc || 9}</span
                >`
              : '',
          ]
            .filter(Boolean)
            .join('');
          button.innerHTML = html`${badges ? `<div class="gal-choice-badges">${badges}</div>` : ''}<strong
              class="gal-choice-label"
              >${escapeText(entry.label)}</strong
            >${entry.effectHint ? `<small class="gal-choice-hint">${escapeText(entry.effectHint)}</small>` : ''}`;
        }
        return button;
      }),
    );
    renderReceiptBanner(run);
  }

  function sceneDialogue(run) {
    if (run.unread && run.unread.type !== 'reply') return [];
    const stage = run.plan.stages[run.index];
    const dialogue = parseGalText(invitationSceneProse(run, stage));
    for (const [index, message] of run.history.entries()) {
      if (run.turns[Math.floor(index / 2)]?.stageId !== stage.id) continue;
      if (message.role === 'user') dialogue.push({ speaker: 'user', text: message.content });
      else if (run.unread?.type !== 'reply' || index !== run.history.length - 1)
        dialogue.push(...parseGalText(message.content));
    }
    return dialogue;
  }

  function openWorkspace(run) {
    if (workspace || current() !== run) return;
    workspace = true;
    form.hidden = false;
    field.value = run.draft || '';
    const stage = activeAct(run);
    const backdrop = invitationBackdrop(run, stage);
    const prologuePending = Boolean(
      run.index === 0 &&
      run.unread?.type === 'intro' &&
      run.plan.prologue &&
      !run.prologueShown &&
      context.chapterTheater,
    );
    const shouldShutter = Boolean(backdrop && !prologuePending && lastBackdropKey !== backdrop.key);
    if (shouldShutter) lastBackdropKey = backdrop.key;
    context.gal.workspace({
      owner,
      title: run.plan.title,
      actors: [run.member],
      followSpeakers: true,
      backdrop,
      shutter: shouldShutter,
      kicker: run.index === 0 ? '约 见' : '转 场',
      shutterTitle: stage?.title || placeName(run, run.scene) || '',
      composer: [form],
      onLayout({ height }) {
        stagePanel.style.setProperty('--daily-invite-composer', `${height}px`);
      },
      transcript: () => sceneDialogue(run),
      onClose() {
        stagePanel.style.removeProperty('--daily-invite-composer');
        workspace = false;
        lastBackdropKey = '';
        form.hidden = true;
        choicesLayer.hidden = true;
        choicesLayer.replaceChildren();
        receiptBanner.hidden = true;
        receiptBanner.replaceChildren();
        request?.abort();
        refresh();
      },
    });
    update();
    refresh();
  }

  function finish(run, ended, { animateWorkspaceExit = false } = {}) {
    if (current() !== run) return;
    const member = target(run.member);
    const flags = (library().daily.unlocks[run.member] ||= {});
    const completed =
      ended &&
      run.plan.stages.every((stage) =>
        stage.goals.every((goal) =>
          run.turns.some((turn) => turn.stageId === stage.id && turn.completed.includes(goal.id)),
        ),
      );
    const bonus = completed && run.personal && !flags.personal ? 20 : 0;
    if (bonus) flags.personal = true;
    const change = addPairAffection(
      library(),
      library().campaign?.protagonistId,
      run.member,
      invitationTrust(run) + bonus,
    );
    const gain = change?.delta || 0;
    const record = invitationRecord(run, ended ? 'completed' : 'ended');
    const text = invitationTranscript(run).join('\n\n');
    if (text) {
      const id = (run.id ||= crypto.randomUUID());
      const history = library().invitationHistory;
      if (!history.some((entry) => entry.id === id))
        history.push({
          id,
          member: run.member,
          title: record.title,
          text,
          finishedAt: Date.now(),
          gameTime: run.gameTime || gameTime(library().daily),
          place: placeName(run, run.plan.stages[0]?.scene) || placeName(run, run.scene),
          person: member?.setting.name,
          recap: [record.premise, ...record.stages.map((stage) => stage.summary)]
            .filter(Boolean)
            .join('\n'),
        });
    }
    const joined = run.recruitment && ended && recruit(run.member, run);
    const dismissAfterFinish = !ended && animateWorkspaceExit && workspace;
    if (!dismissAfterFinish) context.gal.cancel(owner);
    complete(
      'invitation',
      `${ended ? '事件结束' : '约见提前结束'} · ${member?.setting.name || '同伴'} · 好感 +${gain}${bonus ? ' · 个人事件完成' : ''}${run.recruitment ? (joined ? ' · 招募成功' : ' · 交涉未通过') : ''}`,
      record,
    );
    if (dismissAfterFinish) void context.gal.dismissWorkspace(owner);
    context.shell?.renderParty?.();
    context.ledger?.sync?.();
    if (text) context.journeyVariables?.invitation(run.id, run.member, party(run));
  }

  function recruit(id, run = null) {
    const status = recruitmentStatus(library(), id);
    if (!status?.ready || !recruitmentPassed(run, status.difficulty)) return false;
    if (library().characters.length >= 100) {
      context.shell.toast('角色库已满');
      return false;
    }
    library().characters.push(officialCharacter(id.slice(9)));
    save();
    context.shell.renderParty();
    void context.generation.syncCharacters();
    refresh();
    context.shell.toast('已加入酒馆，可以在整备或排班时选择。');
    return true;
  }

  async function read(run) {
    if (reading || !run.unread || current() !== run) return;
    delete run.destination;
    const unread = run.unread;
    reading = true;
    update();
    refresh();
    let readToEnd = false;
    const stage = run.plan.stages[run.index];
    if (
      run.index === 0 &&
      unread.type === 'intro' &&
      run.plan.prologue &&
      !run.prologueShown &&
      context.chapterTheater
    ) {
      run.prologueShown = true;
      save();
      await context.chapterTheater.play({
        heading: run.plan.title,
        prose: run.plan.prologue,
        buttonLabel: '走近搭话 ›',
        mode: 'invitation',
        map: 'tavern',
        place: placeName(run, run.plan.stages[0]?.scene) || placeName(run, run.scene) || '',
      });
      if (current() !== run || context.session.runtime?.disposed) {
        reading = false;
        return;
      }
    }
    const isFinale = unread.type === 'finale';
    const nextBackdrop = invitationBackdrop(run, isFinale ? run.plan.finale : stage);
    if (nextBackdrop && lastBackdropKey !== nextBackdrop.key) {
      lastBackdropKey = nextBackdrop.key;
      context.gal.setBackdrop(nextBackdrop, {
        shutter: true,
        kicker: isFinale ? '终 幕' : run.index === 0 ? '约 见' : '转 场',
        title: nextBackdrop.placeName || '',
      });
    }
    const galOptions = {
      owner,
      title: isFinale ? run.plan.finale.title : run.plan.title,
      backdrop: nextBackdrop,
      mandatory: true,
      onComplete: () => {
        readToEnd = true;
      },
    };
    if (unread.dcReply && context.dice) {
      await context.dice.playReply(unread.dcReply, galOptions, {
        style: 'free',
        actionText: unread.actionText || '',
        member: target(run.member),
        claimId: unread.claimId || `${run.id || 'inv'}:${run.turns.length}`,
      });
    } else {
      await context.gal.play(unread.text, galOptions);
    }
    reading = false;
    if (current() !== run || !readToEnd) return;
    const played = (run.played ||= invitationTranscript(run));
    const player = unread.type === 'reply' && run.history.at(-2)?.content;
    played.push(player ? `玩家：${player}\n\n${unread.text}` : unread.text);
    run.unread = null;
    const notes = ((run.notes ||= {})[stage.id] ||= { scene: run.scene });
    if (unread.type === 'intro') {
      notes.opening = invitationExcerpt(unread.text);
      delete run.lastChoiceReceipt;
    }
    if (unread.type === 'finale') {
      delete run.lastChoiceReceipt;
      notes.recap = invitationExcerpt(unread.text);
      return finish(run, true);
    }
    if (unread.type === 'transition') {
      notes.recap = unread.recap || invitationExcerpt(unread.text);
      return advance(run, unread.scene);
    }
    if (invitationAdvance(run)) return advance(run);
    save();
    update();
    refresh();
  }

  async function call(path, payload, apply, { waiting = false } = {}) {
    if (request) return false;
    const run = current();
    const control = new AbortController();
    request = control;
    notice.textContent = '';
    if (waiting) context.gal.waiting();
    update();
    try {
      const result = await context.apiClient.request(path, payload, { signal: control.signal });
      if (control.signal.aborted || current() !== run) return false;
      apply(result);
      save();
      return true;
    } catch (failure) {
      if (current() === run && !control.signal.aborted) {
        notice.textContent = failure.message;
        if (form.hidden) context.shell.toast(failure.message);
      }
      return false;
    } finally {
      if (request === control) request = null;
      context.gal.settled(owner);
      update();
      refresh();
    }
  }

  function advance(run, legacyScene) {
    const next = run.plan.stages[run.index + 1];
    const scene = next || run.plan.finale;
    if (!scene) return finish(run, true);
    if (run.city && !venue(run, scene.scene)) return stopInvalidTravel();
    if (next) run.index++;
    queueScene(run, scene, next ? 'intro' : 'finale', run.city ? scene.scene : legacyScene);
    save();
    return presentScene(run);
  }

  function queueScene(run, scene, type) {
    run.unread = { type, text: invitationSceneProse(run, scene) };
    if (scene?.scene) run.scene = scene.scene;
    delete run.destination;
    delete run.arriving;
  }

  function presentScene(run) {
    delete run.destination;
    delete run.arriving;
    openWorkspace(run);
    return read(run);
  }

  function stopInvalidTravel() {
    context.shell.toast('该约见地点已不可用。可以结束约见。');
    refresh();
  }

  function goToDestination() {
    const run = current();
    if (!run?.plan) return;
    if (run.destination) {
      if (!run.city || venue(run, run.destination)) run.scene = run.destination;
      delete run.destination;
    }
    delete run.arriving;
    save();
    void presentScene(run);
  }

  function arrive() {
    goToDestination();
  }

  function applyChoiceRewards(run, stage, entry, dcCheck) {
    const protagonistId = library().campaign?.protagonistId;
    const ok = dcCheck ? dcCheck.success : true;
    const baseTrust = entry?.reward?.trust ?? 1;
    const trustGain = ok ? Math.max(1, baseTrust + (dcCheck?.outcome === 'crit' ? 1 : 0)) : 1;
    const goldGain = ok ? entry?.reward?.gold || 0 : 0;
    const clue = ok ? entry?.reward?.clue || '' : '';
    const rewardClaimId = `${run.id || 'inv'}:choice:${stage.id}`;
    if (!(run.rewardedStages || []).includes(stage.id)) {
      (run.rewardedStages ||= []).push(stage.id);
      if (goldGain > 0) {
        claimBattleRewards(library(), `${rewardClaimId}:gold`, {
          summonContracts: 0,
          gold: goldGain,
        });
      }
      if (clue) {
        (run.clues ||= []).push(clue);
      }
      run.choiceBonusTrust = (run.choiceBonusTrust || 0) + trustGain;
    }
    const chips = [];
    if (dcCheck) {
      const outcomeLabel =
        dcCheck.outcome === 'crit'
          ? '大成功'
          : dcCheck.outcome === 'fumble'
            ? '失手'
            : dcCheck.success
              ? '检定通过'
              : '检定失利';
      chips.push({
        text: `${dcCheck.attrLabel} ${outcomeLabel}（${dcCheck.total}/${dcCheck.dc}）`,
        warn: !dcCheck.success,
      });
    }
    chips.push({ text: `信赖 +${trustGain}` });
    if (goldGain > 0) chips.push({ text: `金币 +${goldGain}` });
    if (clue) chips.push({ text: `获得线索「${clue}」` });
    run.lastChoiceReceipt = { stageId: stage.id, chips };
    renderReceiptBanner(run);
    return { ok, trustGain, goldGain, clue, protagonistId };
  }

  async function resolveNewModeChoice(run, entry) {
    if (!run?.plan || request || reading || resolvingChoice || run.unread || invitationAdvance(run))
      return;
    resolvingChoice = true;
    update();
    try {
      const stage = run.plan.stages[run.index];
      const member = target(run.member);
      const dcCheck = entry.check
        ? resolveFixedChoiceCheck(library(), [member].filter(Boolean), entry.check)
        : null;
      const { ok, trustGain } = applyChoiceRewards(run, stage, entry, dcCheck);
      const speakerId = member?.id || run.member;
      const fallbackText = ok
        ? `【旁白】你选择了「${entry.label}」。\n【对白:${speakerId}】“原来你是这么想的……倒也确实符合你的作风。那接下来，我们顺着这个方向试试看吧。”`
        : `【旁白】你尝试着「${entry.label}」，过程却有些磕绊。\n【对白:${speakerId}】“唔，差一点就成了……不过没关系，眼下还有补救的余地。”`;
      const outcomeText = (ok ? entry.outcome : entry.outcomeFail || entry.outcome) || fallbackText;
      run.turns.push({
        stageId: stage.id,
        score: Math.min(5, Math.max(2, trustGain + 1)),
        completed: stage.goals.map((goal) => goal.id),
        note: entry.label,
      });
      run.history.push(
        { role: 'user', content: entry.label },
        { role: 'assistant', content: outcomeText },
      );
      run.unread = { type: 'reply', text: outcomeText };
      run.draft = '';
      field.value = '';
      save();
      update();
      await read(run);
    } finally {
      resolvingChoice = false;
      update();
    }
  }

  context.events.on(form, 'submit', async (event) => {
    event.preventDefault();
    const run = current();
    const text = field.value.trim();
    if (
      !run?.plan ||
      !text ||
      request ||
      reading ||
      run.unread ||
      run.destination ||
      invitationAdvance(run)
    )
      return;
    const stage = run.plan.stages[run.index];
    const people = party(run);
    const protagonistId = library().campaign?.protagonistId;
    run.draft = text;
    const ok = await call(
      'generate/quick-chat',
      {
        text,
        characters: people,
        selected: people.map(({ id }) => id),
        history: run.history,
        dialogueScenes: dialogueTargets(invitationDialogueScenes(run)),
        dcContext: {
          mode: 'free',
          forced: false,
          ...prepareFreeDcContext(library(), [target(run.member)].filter(Boolean)),
        },
        invitation: {
          stageId: stage.id,
          stageTitle: stage.title,
          title: run.plan.title,
          premise: run.plan.premise,
          description: stage.description,
          opening: invitationSceneProse(run, stage),
          protagonistId,
          scene: placeName(run, run.scene),
          timeOfDay: dailySceneTime(active()),
          goals: stage.goals,
          previous: run.turns.filter((turn) => turn.stageId === stage.id),
          turnLimit: stage.maxTurns,
          nextScene: {
            scene: (run.plan.stages[run.index + 1] || run.plan.finale).scene,
            name: placeName(run, (run.plan.stages[run.index + 1] || run.plan.finale).scene),
          },
        },
      },
      (result) => {
        if (!result.invitation || !result.content) throw Error('约见缺少正文或评分');
        const { stageId, score, completed, note } = result.invitation;
        applyInvitationPatches(run, result.invitation, people, protagonistId);
        applyFutureDialogue(
          invitationDialogueScenes(run),
          result.dialogue,
          `invitation-${run.turns.length}`,
          people.find((person) => person.id === protagonistId),
        );
        run.turns.push({ stageId, score, completed, ...(note ? { note } : {}) });
        context.quests?.collect(
          result.quest,
          `${(run.id ||= crypto.randomUUID())}:${run.turns.length}`,
          venue(run, run.scene)?.streetScene || run.scene,
        );
        run.history.push(
          { role: 'user', content: text },
          { role: 'assistant', content: result.content },
        );
        const turnChips = [{ text: `本轮表现 ${score}/5` }];
        if (Array.isArray(completed) && completed.length) {
          turnChips.push({ text: `达成目标 ×${completed.length}` });
        }
        if (result.quest?.title) {
          turnChips.push({ text: `触发委托「${result.quest.title}」` });
        }
        run.lastChoiceReceipt = { stageId, chips: turnChips };
        run.unread = {
          type: 'reply',
          text: result.display || result.content,
          ...(result.dcOutcome?.triggered
            ? {
                dcReply: result,
                actionText: text,
                claimId: `${(run.id ||= crypto.randomUUID())}:${run.turns.length}`,
              }
            : {}),
        };
        run.draft = '';
        field.value = '';
      },
      { waiting: true },
    );
    if (ok) await read(run);
  });
  function handleChoiceTrigger(button) {
    const run = current();
    if (!run || request || reading || resolvingChoice || field.disabled) return;
    const entries = stageChoiceEntries(run.plan?.stages?.[run.index]);
    const index = Number(button.dataset.inviteChoice);
    const entry = Number.isInteger(index) ? entries[index] : null;
    if (!entry) return;
    if (run.playMode !== 'old') {
      void resolveNewModeChoice(run, entry);
      return;
    }
    field.value = entry.label;
    form.requestSubmit();
  }
  context.events.on(form, 'click', (event) => {
    const run = current();
    if (!run || request || reading || resolvingChoice) return;
    if (event.target.closest('[data-invite-end]'))
      finish(run, false, { animateWorkspaceExit: true });
    const choice = event.target.closest('[data-invite-choice]');
    if (choice) handleChoiceTrigger(choice);
  });
  context.events.on(choicesLayer, 'click', (event) => {
    const choice = event.target.closest('[data-invite-choice]');
    if (choice) handleChoiceTrigger(choice);
  });

  const restoredReservation = library().daily.memory.invitationReservation;
  if (restoredReservation?.status === 'ready')
    setReservationStatus(
      '约见筹备 1/1（已就绪）',
      '开始约见',
      () => context.daily?.resumeInvitationReservation?.(),
      () => cancelReservation(restoredReservation),
    );
  else if (restoredReservation) queueMicrotask(() => requestReservation(restoredReservation));

  return {
    member: () => target(current()?.member),
    reservation: () => library().daily.memory.invitationReservation || null,
    cancelReservation,
    resumeReservation() {
      const reservation = library().daily.memory.invitationReservation;
      if (!reservation || context.session.runtime.mode !== 'inn') return false;
      if (reservation.status !== 'ready') {
        const text =
          reservation.status === 'failed'
            ? '约见筹备失败，请从角落重试。'
            : '约见仍在筹备，请留意角落进度。';
        context.shell.toast(text);
        return false;
      }
      if (active()) {
        context.shell.toast('请先结束当前日常行动，再开始已就绪的约见。');
        return false;
      }
      const overlay = createWorldLoadingOverlay('正在赴约 · 切换场景');
      overlay.show('正在赴约 · 切换场景');
      overlay.element.style.opacity = '1';
      context.ledger?.close?.();
      const entry = startTavernActivity(library().daily, 'invitation');
      if (!entry) {
        overlay.dispose();
        return false;
      }
      entry.stage = 'running';
      entry.run = reservation.run;
      entry.run.playMode ||= invitationPlayMode(context.session.ai.generationOptions);
      if (entry.run.destination) {
        entry.run.scene = entry.run.destination;
        delete entry.run.destination;
      }
      delete entry.run.arriving;
      delete library().daily.memory.invitationReservation;
      if (!save()) {
        overlay.dispose();
        library().daily.active = null;
        library().daily.memory.invitationReservation = reservation;
        setReservationStatus(
          '约见已就绪 · 存档失败，请重试开始',
          '开始约见',
          () => context.daily?.resumeInvitationReservation?.(),
          () => cancelReservation(reservation),
        );
        return false;
      }
      context.apiClient.setBackgroundStatus('script-reservation', null);
      refresh();
      this.resume();
      requestAnimationFrame(() => {
        setTimeout(() => overlay.dispose(), 220);
      });
      return true;
    },
    topics: (id) => library().daily.memory.invitationTopics?.[id] || [],
    busy: () => !!request,
    presenting: () => workspace,
    traveling: () => !!current()?.destination,
    constrained: () => Boolean(current()?.city && current()?.plan),
    placeName: (id) => placeName(current(), id),
    goToDestination,
    arrive,
    restoreLocation() {
      const run = current();
      if (!run?.city || !run.plan) return;
      if (run.arriving) {
        delete run.arriving;
        save();
      }
      const place = venue(run, run.scene);
      if (place) navigate(place.streetScene);
    },
    streetEnvironment(scene) {
      const run = current();
      const place = venue(run, run?.scene);
      if (!place || !sameCityStreet(scene, place.streetScene)) return null;
      const act = run.destination
        ? run.unread?.type === 'finale'
          ? run.plan.stages[run.index]
          : run.plan.stages[run.index - 1]
        : activeAct(run);
      return act?.environment
        ? { cityId: run.city, placeId: place.id, title: place.name, text: act.environment }
        : null;
    },
    endTravel() {
      const run = current();
      if (run?.destination) finish(run, false);
    },
    brief() {
      const run = current();
      return run?.plan ? invitationBrief(run) : null;
    },
    start({ member, activity, topic, playerIntent, city, startScene }) {
      if (request || !invitationCandidates(library(), city).some(({ id }) => id === member))
        return false;
      const entry = active();
      if (entry?.kind !== 'invitation') return false;
      if (entry.run?.plan) return this.resume();
      if (!availableInvitationCities(library(), getScene()).includes(city))
        throw Error('当前无法在这座城市约见');
      const allowedScenes = Object.fromEntries(
        invitationCityVenues(library(), city).map(({ id, name }) => [id, name]),
      );
      if (!Object.hasOwn(allowedScenes, startScene)) throw Error('请选择可用的约见地点');
      const savedReservation = library().daily.memory.invitationReservation;
      const replacingScript = library().prepared || context.session.ai.backgroundScriptReservation;
      if (
        (savedReservation || replacingScript) &&
        !globalThis.confirm('已有旅程或约见预约。确定取消并改为这次约见吗？')
      )
        return false;
      if (savedReservation && !cancelReservation(savedReservation))
        throw Error('已有约见预约未能取消，请稍后重试。');
      if (replacingScript && !context.generation.cancelReservation?.({ clearPrepared: true }))
        throw Error('当前副本预约未能取消，请稍后重试。');
      const personal =
        Object.hasOwn(TOWN_GUESTS, member.replace(/^official-/, '')) &&
        relationship(library(), member).affection >= PERSONAL_EVENT_TRUST &&
        !library().daily.unlocks[member]?.personal;
      const playMode = invitationPlayMode(context.session.ai.generationOptions);
      const run = {
        gameTime: gameTime(library().daily),
        id: crypto.randomUUID(),
        member,
        recruitment: entry.recruitment === member,
        activity,
        personal,
        playMode,
        index: 0,
        scene: startScene,
        city,
        allowedScenes,
        history: [],
        turns: [],
        played: [],
      };
      const input = {
        party: party(run),
        playerIntent,
        invitation: {
          activity,
          topic,
          member,
          city,
          startScene,
          allowedScenes,
          playMode,
          stageCount: 3,
          timeOfDay: dailySceneTime(entry),
          protagonistId: library().campaign?.protagonistId,
          trust: relationship(library(), member).affection,
          personal,
        },
      };
      const reservation = { id: run.id, run, input, status: 'pending' };
      const daily = library().daily;
      daily.memory.invitationReservation = reservation;
      daily.active = null;
      if (!save()) {
        daily.active = entry;
        delete daily.memory.invitationReservation;
        throw Error('约见预约未能保存');
      }
      requestReservation(reservation);
      return true;
    },
    resume() {
      const run = current();
      if (!run?.plan || reading) return;
      if (run.destination) {
        if (!run.city || venue(run, run.destination)) run.scene = run.destination;
        delete run.destination;
      }
      delete run.arriving;
      if (run.city && !venue(run, run.scene)) return stopInvalidTravel();
      openWorkspace(run);
      if (run.unread) void read(run);
      else if (invitationAdvance(run)) void advance(run);
    },
    recruit,
    close() {
      request?.abort();
      context.gal.cancel(owner);
    },
    dispose() {
      this.close();
      reservationController?.abort();
      reservationController = null;
      choicesLayer.remove();
      receiptBanner.remove();
      form.remove();
    },
  };
}
