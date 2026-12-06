/** Touch handles drag cards without stealing normal scrolling from the reserve list. */
export function mountPreparationTouch(context) {
  const panel = document.querySelector('#party-panel');
  let drag = null;
  let suppressClick = false;
  function clear() {
    if (!drag) return;
    drag.ghost?.remove();
    drag.source.classList.remove('dragging');
    drag.source.draggable = true;
    panel
      .querySelectorAll('.drag-over')
      .forEach((element) => element.classList.remove('drag-over'));
    drag = null;
  }
  context.events.on(panel, 'pointerdown', (event) => {
    suppressClick = false;
    if (context.session.ai.formationLocked) return;
    if (event.pointerType === 'mouse') return;
    if (event.target.closest('.prepare-action-btn, [data-story-add], [data-story-remove]')) return;
    const source = event.target.closest('[data-prepare-hero]');
    if (!source) return;
    const fromHandle = Boolean(event.target.closest('.prepare-drag-handle'));
    const pool = source.closest('#prepare-pool');
    const scrollablePool = Boolean(pool && pool.scrollWidth > pool.clientWidth + 1);
    source.draggable = false;
    if (!scrollablePool || fromHandle) {
      try {
        source.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic touch inputs that do not support pointer capture.
      }
    }
    drag = {
      source,
      id: source.dataset.prepareHero,
      slot: source.dataset.prepareSlot,
      pointer: event.pointerId,
      fromHandle,
      scrollablePool,
      x: event.clientX,
      y: event.clientY,
    };
  });
  context.events.on(
    panel,
    'pointermove',
    (event) => {
      if (!drag || event.pointerId !== drag.pointer) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.ghost && Math.hypot(dx, dy) < 6) return;
      if (!drag.ghost && drag.scrollablePool && !drag.fromHandle) {
        if (Math.abs(dx) > Math.abs(dy)) {
          clear();
          return;
        }
        try {
          drag.source.setPointerCapture(event.pointerId);
        } catch {
          // Ignore browsers that disallow delayed pointer capture.
        }
      }
      event.preventDefault();
      if (!drag.ghost) {
        drag.ghost = document.createElement('div');
        drag.ghost.className = 'prepare-drag-ghost';
        const img = drag.source.querySelector('img');
        if (img) drag.ghost.append(img.cloneNode(true));
        panel.append(drag.ghost);
        drag.source.classList.add('dragging');
      }
      const rect = panel.getBoundingClientRect();
      const rotated = matchMedia('(max-width: 760px) and (orientation: portrait)').matches;
      const x = rotated ? event.clientY - rect.top : event.clientX - rect.left;
      const y = rotated ? rect.right - event.clientX : event.clientY - rect.top;
      drag.ghost.style.transform = `translate(${x - 32}px, ${y - 42}px) rotate(-4deg)`;
      panel
        .querySelectorAll('.drag-over')
        .forEach((element) => element.classList.remove('drag-over'));
      document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest('[data-prepare-slot], #prepare-pool')
        ?.classList.add('drag-over');
    },
    { passive: false },
  );
  context.events.on(panel, 'pointerup', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.ghost) {
      clear();
      return;
    }
    suppressClick = true;
    event.preventDefault();
    const active = drag;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const slot = target?.closest('[data-prepare-slot]');
    const pool = target?.closest('#prepare-pool');
    clear();
    if (slot) {
      const targetIndex = Number(slot.dataset.prepareSlot);
      context.session.ai.preparationSlot = targetIndex;
      context.session.ai.preparationCharacter = active.id;
      if (active.slot === undefined || Number(active.slot) !== targetIndex) {
        context.generation.setPartySlot(targetIndex, active.id);
      }
    } else if (pool && active.slot !== undefined)
      context.generation.setPartySlot(Number(active.slot), null);
  });
  context.events.on(
    panel,
    'click',
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
  context.events.on(panel, 'pointercancel', clear);
  context.events.on(panel, 'close', clear);
  context.events.on(window, 'blur', clear);
  context.events.on(window, 'pagehide', clear);
}
