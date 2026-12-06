import { DEFINITIONS } from '../data.js';
import { bondStoryDialogues } from '../bond-stories.js';
import { query as $ } from './dom.js';
import { mountBattleTextSelection } from './text-selection.js';
import { mountPreparationTouch } from './preparation-touch.js';

export function mountInput(context) {
  mountPreparationTouch(context);
  mountBattleTextSelection(context);
  const { session, portraitEditor } = context;
  context.events.on(document, 'pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('[data-tooltip]')) return;
    const el = e.target.closest('[data-dragunit]');
    if (
      !el ||
      !context.viewport.canPlan() ||
      session.battle.state.units[el.dataset.dragunit].hp <= 0
    )
      return;
    $('#drag-menu').hidden = true;
    session.runtime.drag = {
      id: el.dataset.dragunit,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      source: el,
      rect: el.getBoundingClientRect(),
      pointer: e.pointerId,
    };
  });
  context.events.on(
    document,
    'pointermove',
    (e) => {
      if (
        !session.runtime.drag ||
        session.runtime.drag.finished ||
        e.pointerId !== session.runtime.drag.pointer
      )
        return;
      if (session.runtime.drag.moved && e.pointerType === 'mouse' && !(e.buttons & 1)) {
        context.drag.finishDrag(e, true);
        return;
      }
      if (
        !session.runtime.drag.moved &&
        Math.hypot(e.clientX - session.runtime.drag.x, e.clientY - session.runtime.drag.y) > 9
      ) {
        if (
          !session.runtime.view?.startDrag(
            session.runtime.drag.id,
            session.runtime.drag.x,
            session.runtime.drag.y,
            session.runtime.drag.rect,
          )
        ) {
          session.runtime.drag = null;
          return;
        }
        session.runtime.drag.moved = true;
        context.audio.play('drag');
        session.runtime.drag.source.classList.add('is-drag-source');
        document.body.classList.add('is-dragging');
      }
      if (session.runtime.drag.moved) {
        e.preventDefault();
        session.runtime.view?.moveDrag(e.clientX, e.clientY);
        context.drag.clearDropHighlights();
        const fromReserve =
          session.battle.forecast.final.formation.indexOf(session.runtime.drag.id) >= 3;
        document.body.classList.toggle('drag-from-reserve', fromReserve);
        const hit = document.elementFromPoint(e.clientX, e.clientY),
          slot = hit?.closest('[data-start]');
        if (slot) {
          slot.classList.add(
            context.planning.fitsAt(Number(slot.dataset.start), 1)
              ? 'card-slot-drop'
              : 'blocked-card-drop',
          );
          return;
        }
        const drop = hit?.closest('[data-unit],[data-rear],[data-empty-slot]');
        if ((drop?.dataset?.unit || drop?.dataset?.rear) !== session.runtime.drag.id) {
          drop?.classList.add('drop-target');
          if (fromReserve) drop?.classList.add('drop-incoming');
        }
      }
    },
    { passive: false },
  );
  context.events.on(
    document,
    'touchmove',
    (e) => {
      if (session.runtime.drag && !session.runtime.drag.finished) e.preventDefault();
    },
    { passive: false },
  );
  context.events.on(document, 'pointerup', (e) => context.drag.finishDrag(e));
  context.events.on(document, 'pointercancel', (e) => context.drag.finishDrag(e, true));
  context.events.on(window, 'blur', () => context.drag.finishDrag({}, true));
  context.events.on(document, 'keydown', (e) => {
    if (e.key === 'Escape') {
      if (e.target.closest('dialog[open]')) return;
      if (session.runtime.drag) context.drag.finishDrag({}, true);
      context.selection.clearSelection(true);
      if (session.runtime.mode === 'battle') context.renderer.render();
    }
  });
  context.events.on(document, 'pointerdown', (e) => {
    if (
      !context.viewport.canPlan() ||
      session.runtime.drag?.moved ||
      e.target.closest(
        'dialog[open],#tutorial-guide,#details,[data-unit],[data-rear],[data-empty-slot],.time-cell,.time-action,[data-skill],.command-controls button,#drag-menu button,.hud-toggle,#round-label,#ap-orb,#battle-reading-toggle,#gal-dungeon-menu,#audio-toggle,#audio-panel,#story-toggle',
      )
    )
      return;
    if (
      session.selection.selectedCell >= 0 ||
      session.selection.pending ||
      session.selection.inspectedEnemy ||
      session.selection.interactionStep ||
      session.selection.selected ||
      !$('#drag-menu').hidden
    ) {
      context.selection.clearSelection(true);
      context.renderer.render();
    }
  });
  context.events.on(document, 'click', (event) => {
    const empty = event.target.closest('[data-empty-slot]');
    if (!empty || !context.viewport.canPlan() || !session.selection.selected) return;
    context.planning.queueSwap(session.selection.selected, Number(empty.dataset.emptySlot));
  });
  context.events.on($('#commit'), 'click', () => context.playback.commit());
  context.events.on($('#clear'), 'click', () => {
    session.battle.plan = [];
    context.selection.clearSelection(true);
    context.planning.recompute();
    context.renderer.render();
  });
  const updateSpeedLabels = () => {
    const label = `演出 ×${session.battle.speed}`;
    $('#speed').textContent = label;
    $('#mobile-battle-speed').textContent = label;
  };
  const toggleBattleSpeed = () => {
    session.battle.speed = session.battle.speed === 1 ? 2 : 1;
    updateSpeedLabels();
    context.ledger?.sync();
  };
  context.events.on($('#speed'), 'click', toggleBattleSpeed);
  context.events.on($('#mobile-battle-speed'), 'click', toggleBattleSpeed);
  const mobileBattleMenu = $('#mobile-battle-menu');
  const mobileBattleMenuPanel = $('#mobile-battle-menu-panel');
  const setMobileBattleMenuOpen = (open) => {
    mobileBattleMenuPanel.hidden = !open;
    mobileBattleMenu.setAttribute('aria-expanded', String(open));
    mobileBattleMenuPanel.querySelectorAll('[data-battle-menu-action]').forEach((button) => {
      const target = document.querySelector(button.dataset.battleMenuAction);
      button.disabled = !target || target.hidden || target.disabled;
    });
  };
  context.events.on(mobileBattleMenu, 'click', () => {
    setMobileBattleMenuOpen(mobileBattleMenuPanel.hidden);
  });
  context.events.on(mobileBattleMenuPanel, 'click', (event) => {
    const button = event.target.closest('[data-battle-menu-action]');
    if (!button || button.disabled) return;
    const target = document.querySelector(button.dataset.battleMenuAction);
    const sealedRetreat = target.dataset.overlordSealed === 'retreat';
    if (!sealedRetreat) setMobileBattleMenuOpen(false);
    target.click();
    if (sealedRetreat && !target.dataset.overlordSealed) setMobileBattleMenuOpen(false);
  });
  context.events.on(document, 'click', (event) => {
    if (!event.target.closest('.mobile-battle-hud') && !mobileBattleMenuPanel.hidden)
      setMobileBattleMenuOpen(false);
  });
  context.events.on($('#back-inn'), 'click', () => {
    if (session.battle.playing) return context.shell.toast('请等待本轮结算完成。');
    context.journey.returnInn();
  });
  const portraitInput = document.createElement('input');
  portraitInput.type = 'file';
  portraitInput.accept = 'image/*';
  portraitInput.hidden = true;
  portraitInput.id = 'portrait-file-input';
  document.body.append(portraitInput);

  let editingHeroId = null;

  function restorePreparationOpenerFocus() {
    const opener = $('#party-toggle');
    if (!opener?.isConnected || opener.disabled || opener.hidden || !opener.getClientRects().length)
      return;
    opener.focus({ preventScroll: true });
  }

  function closePreparation() {
    const panel = $('#party-panel');
    if (!panel.open) return;
    panel.dataset.mobileView = 'overview';
    panel.close();
    restorePreparationOpenerFocus();
  }

  context.events.on($('#party-toggle'), 'click', () => {
    if (session.runtime.mode !== 'inn' || Boolean(session.ai.departureParty)) {
      context.shell.toast(
        session.runtime.mode !== 'inn'
          ? '战斗中暂不可调整战阵。'
          : '生成进行中，请稍后再调整战阵。',
      );
      return;
    }
    const panel = $('#party-panel');
    if (panel.open) {
      context.shell.renderParty();
      closePreparation();
      return;
    }
    panel.classList.remove('left-expanded');
    if (document.documentElement.dataset.gameLayout === 'mobile') {
      panel.dataset.mobileView = 'overview';
    } else {
      delete panel.dataset.mobileView;
    }
    context.shell.renderParty();
    panel.showModal();
  });

  function closeMobileSocketSheet(panel) {
    const openRow = panel.querySelector('.prepare-socket-row[data-socket-sheet-open="true"]');
    if (!openRow) return false;
    delete openRow.dataset.socketSheetOpen;
    const list = openRow.querySelector('.prepare-decoration-picker');
    if (list) list.hidden = true;
    openRow.querySelector('[data-decoration-picker]')?.setAttribute('aria-expanded', 'false');
    return true;
  }

  context.events.on($('#party-panel'), 'click', (e) => {
    const panel = $('#party-panel');
    const mobileBack = e.target.closest('[data-mobile-back]');
    if (mobileBack) {
      if (closeMobileSocketSheet(panel)) return;
      if (panel.dataset.mobileView === 'inspect') {
        panel.dataset.mobileView = 'overview';
        context.shell.renderParty();
      } else {
        closePreparation();
      }
      return;
    }
    const mobileInspect = e.target.closest('[data-mobile-inspect]');
    if (mobileInspect && document.documentElement.dataset.gameLayout === 'mobile') {
      session.ai.preparationTab = mobileInspect.dataset.mobileInspect;
      if (mobileInspect.dataset.mobileStatusTarget) {
        session.ai.preparationStatusSubtab = mobileInspect.dataset.mobileStatusTarget;
      }
      panel.dataset.mobileView = 'inspect';
      context.shell.renderParty();
      context.onboarding?.prepTabViewed?.(session.ai.preparationTab);
      panel.querySelector('.prepare-tabpanels')?.scrollTo({ top: 0, left: 0 });
      return;
    }
    const statusSubtabBtn = e.target.closest('[data-mobile-status-subtab]');
    if (statusSubtabBtn && statusSubtabBtn.tagName === 'BUTTON') {
      session.ai.preparationStatusSubtab = statusSubtabBtn.dataset.mobileStatusSubtab;
      context.shell.renderParty();
      panel.querySelector('.prepare-tabpanels')?.scrollTo({ top: 0, left: 0 });
      return;
    }
    const skillSubtabBtn = e.target.closest('[data-mobile-skill-subtab]');
    if (skillSubtabBtn && skillSubtabBtn.tagName === 'BUTTON') {
      session.ai.preparationSkillSubtab = skillSubtabBtn.dataset.mobileSkillSubtab;
      context.shell.renderParty();
      panel.querySelector('.prepare-tabpanels')?.scrollTo({ top: 0, left: 0 });
      return;
    }
    const mobileHero = e.target.closest('[data-mobile-hero-switch]');
    if (mobileHero && document.documentElement.dataset.gameLayout === 'mobile') {
      const heroId = mobileHero.dataset.mobileHeroSwitch;
      session.ai.preparationCharacter = heroId;
      const slot = session.ai.library.party.indexOf(heroId);
      if (slot >= 0) session.ai.preparationSlot = slot;
      context.shell.renderParty();
      panel.querySelector('.prepare-tabpanels')?.scrollTo({ top: 0, left: 0 });
      return;
    }
    const bondButton = e.target.closest('[data-bond-story]');
    if (bondButton) {
      const story = session.ai.library.bondStories?.find(
        (entry) => entry.id === bondButton.dataset.bondStory,
      );
      if (!story) return;
      const members = new Map(session.ai.library.characters.map((member) => [member.id, member]));
      story.read = true;
      context.generation.save();
      context.shell.renderParty();
      context.ledger?.sync?.();
      void context.gal.play(
        bondStoryDialogues(story, members, session.ai.library.campaign?.protagonistId),
        { owner: 'bond-preparation', title: story.title },
      );
      return;
    }
    const modeBtn = e.target.closest('[data-prepare-roster-mode]');
    if (modeBtn) {
      session.ai.preparationRosterMode =
        modeBtn.dataset.prepareRosterMode === 'story' ? 'story' : 'combat';
      context.shell.renderParty();
      return;
    }
    const storyAddBtn = e.target.closest('[data-story-add]');
    if (storyAddBtn) {
      const library = session.ai.library;
      const base =
        Array.isArray(library.storyParty) && library.storyParty.length
          ? library.storyParty
          : library.party.filter(Boolean).slice(0, 6);
      const next = [...new Set([...base, storyAddBtn.dataset.storyAdd])].slice(0, 6);
      library.storyParty = next;
      session.ai.storyCastIds = [...next];
      session.ai.preparationCharacter = storyAddBtn.dataset.storyAdd;
      if (
        !context.onboarding?.recruitPreparationSelected?.('story', session.ai.preparationCharacter)
      )
        context.generation.save();
      context.shell.renderParty();
      return;
    }
    const storyRemoveBtn = e.target.closest('[data-story-remove]');
    if (storyRemoveBtn) {
      const library = session.ai.library;
      const base =
        Array.isArray(library.storyParty) && library.storyParty.length
          ? library.storyParty
          : library.party.filter(Boolean).slice(0, 6);
      if (base.length <= 1) {
        context.shell.toast('剧情主角团至少保留 1 位角色');
        return;
      }
      const next = base.filter((id) => id !== storyRemoveBtn.dataset.storyRemove);
      library.storyParty = next;
      session.ai.storyCastIds = [...next];
      context.generation.save();
      context.shell.renderParty();
      return;
    }
    const tabBtn = e.target.closest('[data-prepare-tab]');
    if (tabBtn) {
      session.ai.preparationTab = tabBtn.dataset.prepareTab;
      context.shell.renderParty();
      context.onboarding?.prepTabViewed?.(session.ai.preparationTab);
      panel.querySelector('.prepare-tabpanels')?.scrollTo({ top: 0, left: 0 });
      return;
    }
    if (e.target.closest('[data-prepare-buy]')) {
      context.shop.open({ preparation: true });
      return;
    }
    if (e.target.closest('[data-prepare-exchange]')) {
      context.equipment.openExchange();
      return;
    }
    const slot = e.target.closest('[data-prepare-slot]');
    if (slot) {
      session.ai.preparationSlot = Number(slot.dataset.prepareSlot);
      if (slot.dataset.prepareHero) {
        session.ai.preparationCharacter = slot.dataset.prepareHero;
        context.onboarding?.recruitPreparationSelected?.('combat', slot.dataset.prepareHero);
      }
      context.shell.renderParty();
      return;
    }
    const inspect = e.target.closest('[data-prepare-view]');
    if (inspect) {
      session.ai.preparationCharacter = inspect.dataset.prepareView;
      const empty = session.ai.library.party.findIndex((id) => !id);
      if (empty >= 0) session.ai.preparationSlot = empty;
      context.shell.renderParty();
      return;
    }
    const storyInspect = e.target.closest('[data-story-inspect]');
    if (storyInspect) {
      session.ai.preparationCharacter = storyInspect.dataset.storyInspect;
      context.onboarding?.recruitPreparationSelected?.('story', storyInspect.dataset.storyInspect);
      context.shell.renderParty();
      return;
    }

    const urlButton = e.target.closest('[data-portrait-url]');
    if (urlButton) {
      portraitEditor.open(urlButton.dataset.portraitUrl);
      return;
    }
    const resetBtn = e.target.closest('[data-reset-portrait]');
    if (resetBtn) {
      e.stopPropagation();
      const heroId = resetBtn.dataset.resetPortrait;
      context.shell.setCustomPortrait(heroId, null);
      return;
    }
    const editWrap = e.target.closest('[data-edit-portrait]');
    if (editWrap) {
      editingHeroId = editWrap.dataset.editPortrait;
      portraitEditor.open(editingHeroId);
    }
  });

  for (const id of ['prepare-close', 'prepare-done'])
    context.events.on($('#' + id), 'click', closePreparation);
  context.events.on($('#party-panel'), 'cancel', (event) => {
    event.preventDefault();
    const panel = event.currentTarget;
    if (
      document.documentElement.dataset.gameLayout === 'mobile' &&
      panel.dataset.mobileView === 'inspect'
    ) {
      if (closeMobileSocketSheet(panel)) return;
      panel.dataset.mobileView = 'overview';
      context.shell.renderParty();
      return;
    }
    if (panel.dataset.pendingGeneration === 'true') return;
    closePreparation();
  });
  context.events.on($('#party-panel'), 'keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const editWrap = e.target.closest('[data-edit-portrait]');
      if (editWrap) {
        e.preventDefault();
        editWrap.click();
      }
    }
  });

  context.events.on($('#party-panel'), 'dragstart', (e) => {
    if (session.ai.formationLocked) {
      e.preventDefault();
      return;
    }
    const member = e.target.closest('.prepare-member');
    const slot = e.target.closest('.prepare-slot');
    if (member && member.dataset.prepareHero) {
      e.dataTransfer.setData(
        'text/plain',
        JSON.stringify({ type: 'hero', id: member.dataset.prepareHero }),
      );
      e.dataTransfer.effectAllowed = 'copyMove';
      member.classList.add('dragging');
    } else if (slot && slot.dataset.prepareHero) {
      e.dataTransfer.setData(
        'text/plain',
        JSON.stringify({
          type: 'slot',
          slot: Number(slot.dataset.prepareSlot),
          id: slot.dataset.prepareHero,
        }),
      );
      e.dataTransfer.effectAllowed = 'move';
      slot.classList.add('dragging');
    }
  });

  context.events.on($('#party-panel'), 'dragend', () => {
    for (const el of $('#party-panel').querySelectorAll('.dragging')) {
      el.classList.remove('dragging');
    }
    for (const el of $('#party-panel').querySelectorAll('.drag-over')) {
      el.classList.remove('drag-over');
    }
  });

  context.events.on($('#party-panel'), 'dragover', (e) => {
    if (e.target.closest('[data-edit-portrait]')) {
      e.preventDefault();
      return;
    }
    const slot = e.target.closest('.prepare-slot');
    const pool = e.target.closest('#prepare-pool');
    if (slot || pool) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (slot) {
        for (const s of $('#party-panel').querySelectorAll('.prepare-slot.drag-over')) {
          if (s !== slot) s.classList.remove('drag-over');
        }
        slot.classList.add('drag-over');
      }
    }
  });

  context.events.on($('#party-panel'), 'dragleave', (e) => {
    const slot = e.target.closest('.prepare-slot');
    if (slot && !slot.contains(e.relatedTarget)) {
      slot.classList.remove('drag-over');
    }
  });

  context.events.on($('#party-panel'), 'drop', async (e) => {
    const editWrap = e.target.closest('[data-edit-portrait]');
    if (editWrap && e.dataTransfer?.files?.[0]) {
      e.preventDefault();
      const heroId = editWrap.dataset.editPortrait;
      try {
        await portraitEditor.importFile(e.dataTransfer.files[0], heroId);
      } catch (err) {
        if (err.name !== 'AbortError') context.shell.toast(err.message || '图片读取失败');
      }
      return;
    }

    const slot = e.target.closest('.prepare-slot');
    const pool = e.target.closest('#prepare-pool');
    for (const s of $('#party-panel').querySelectorAll('.drag-over')) {
      s.classList.remove('drag-over');
    }
    for (const el of $('#party-panel').querySelectorAll('.dragging')) {
      el.classList.remove('dragging');
    }
    let data;
    try {
      data = JSON.parse(e.dataTransfer.getData('text/plain'));
    } catch {
      return;
    }
    if (!data) return;
    e.preventDefault();

    if (slot) {
      const targetIndex = Number(slot.dataset.prepareSlot);
      if (data.type === 'hero') {
        session.ai.preparationSlot = targetIndex;
        session.ai.preparationCharacter = data.id;
        context.generation.setPartySlot(targetIndex, data.id);
      } else if (data.type === 'slot') {
        if (data.slot !== targetIndex) {
          session.ai.preparationSlot = targetIndex;
          context.generation.setPartySlot(targetIndex, data.id);
        }
      }
    } else if (pool && data.type === 'slot') {
      context.generation.setPartySlot(data.slot, null);
    }
  });

  context.events.on(portraitInput, 'change', async () => {
    const file = portraitInput.files?.[0];
    if (!file || !editingHeroId) return;
    try {
      await portraitEditor.importFile(file, editingHeroId);
    } catch (err) {
      if (err.name !== 'AbortError') context.shell.toast(err.message || '图片读取失败');
    }
  });
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => $('#rules').close()));
  context.events.on(window, 'message', (e) => {
    if (
      e.origin === location.origin &&
      e.source === $('#inn-frame iframe')?.contentWindow &&
      e.data?.type === 'tavern-bookshelf'
    ) {
      context.bookshelf.open(e.data.action);
      return;
    }
    if (
      e.origin === location.origin &&
      e.source === $('#inn-frame iframe')?.contentWindow &&
      e.data?.type === 'tavern-portal-visibility'
    ) {
      context.generation.setSummonVisible(e.data.summon === true);
      return;
    }
    if (
      e.origin === location.origin &&
      e.source === $('#inn-frame iframe')?.contentWindow &&
      e.data?.type === 'summon-character'
    ) {
      void context.generation.portal('character');
      return;
    }
    if (
      e.origin === location.origin &&
      e.source === $('#inn-frame iframe')?.contentWindow &&
      e.data?.type === 'enter-dungeon'
    )
      context.destinations.open();
  });
  context.events.on($('#route-close'), 'click', () => $('#route').close());
  context.events.on($('#route-confirm'), 'click', () => {
    $('#route').close();
    $('#mode-label').textContent = `月痕遗迹 · 终点${DEFINITIONS[session.journey.bossChoice].name}`;
  });
  context.events.on($('#result'), 'cancel', (e) => e.preventDefault());
  context.events.on($('#turn-toggle'), 'click', () => {
    $('.turn-column').classList.toggle('mobile-open');
    $('#details').classList.remove('mobile-open');
  });
  context.events.on($('#details-toggle'), 'click', () => {
    $('#details').classList.toggle('mobile-open');
    $('.turn-column').classList.remove('mobile-open');
  });
  context.events.on(window, 'resize', () => {
    if (context.viewport.compactHUD()) $('#details').classList.remove('mobile-open');
    clearTimeout(session.runtime.resizeTimer);
    session.runtime.resizeTimer = setTimeout(() => {
      if (session.runtime.mode === 'battle' && !session.runtime.drag) context.renderer.render();
    }, 80);
  });
}
