/** Rotated iframes otherwise let Chromium treat a vertical in-game swipe as browser Back. */
export function mountRotatedScrolling(events) {
  if (
    window === window.top ||
    !window.top.document.body.matches('.landscape-host, .mobile-sim-host')
  )
    return;
  const rotated = () => window.top.document.body.matches('.landscape-host, .mobile-sim-rotated');
  const threshold = 5;
  let gesture = null;
  let inertiaFrame = 0;

  function stopInertia() {
    if (inertiaFrame) window.cancelAnimationFrame(inertiaFrame);
    inertiaFrame = 0;
  }

  function scrollers(target) {
    const result = [];
    for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const horizontal =
        /(auto|scroll)/u.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1;
      const vertical =
        /(auto|scroll)/u.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
      if (horizontal || vertical) result.push(node);
    }
    return result;
  }

  function canScroll(targets, axis, delta) {
    const property = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const dimension = axis === 'x' ? 'scrollWidth' : 'scrollHeight';
    const viewport = axis === 'x' ? 'clientWidth' : 'clientHeight';
    return targets.some((node) => {
      const max = node[dimension] - node[viewport];
      return max > 1 && (delta > 0 ? node[property] < max - 1 : node[property] > 1);
    });
  }

  function scrollBy(targets, axis, delta) {
    const property = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const dimension = axis === 'x' ? 'scrollWidth' : 'scrollHeight';
    const viewport = axis === 'x' ? 'clientWidth' : 'clientHeight';
    let remaining = delta;
    for (const node of targets) {
      const max = node[dimension] - node[viewport];
      if (max <= 1) continue;
      const before = node[property];
      node[property] = Math.max(0, Math.min(max, before + remaining));
      remaining -= node[property] - before;
      if (Math.abs(remaining) < 0.5) break;
    }
    return delta - remaining;
  }

  function startInertia(targets, axis, velocity) {
    if (Math.abs(velocity) < 0.04) return;
    let previousTime = performance.now();
    const tick = (now) => {
      const elapsed = Math.min(40, now - previousTime);
      previousTime = now;
      const moved = scrollBy(targets, axis, velocity * elapsed);
      if (Math.abs(moved) < 0.5) {
        inertiaFrame = 0;
        return;
      }
      velocity *= Math.pow(0.92, elapsed / 16);
      if (Math.abs(velocity) < 0.025) {
        inertiaFrame = 0;
        return;
      }
      inertiaFrame = window.requestAnimationFrame(tick);
    };
    inertiaFrame = window.requestAnimationFrame(tick);
  }

  events.on(
    document,
    'touchstart',
    (event) => {
      stopInertia();
      gesture = null;
      if (!rotated() || event.touches.length !== 1) return;
      if (
        event.target.closest(
          'input,textarea,select,[contenteditable="true"],[data-mobile-back],#destination-map,.prepare-member,.prepare-slot[data-prepare-hero],.prepare-drag-handle,[data-dragunit],[data-drag-handle],[draggable="true"]',
        )
      )
        return;
      const touch = event.touches[0];
      const targets = scrollers(event.target);
      if (targets.length) {
        gesture = {
          x: touch.clientX,
          y: touch.clientY,
          previousX: touch.clientX,
          previousY: touch.clientY,
          previousAt: performance.now(),
          targets,
          axis: '',
          scrolling: false,
          velocity: 0,
        };
      }
    },
    { passive: true, capture: true },
  );
  events.on(
    document,
    'touchmove',
    (event) => {
      if (!rotated() || !gesture || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const deltaX = gesture.previousX - touch.clientX;
      const deltaY = gesture.previousY - touch.clientY;
      if (!gesture.axis) {
        const movedX = Math.abs(touch.clientX - gesture.x);
        const movedY = Math.abs(touch.clientY - gesture.y);
        if (Math.max(movedX, movedY) < threshold) return;
        const preferred = movedX >= movedY ? 'x' : 'y';
        const preferredDelta = preferred === 'x' ? deltaX : deltaY;
        const alternate = preferred === 'x' ? 'y' : 'x';
        const alternateDelta = alternate === 'x' ? deltaX : deltaY;
        if (canScroll(gesture.targets, preferred, preferredDelta)) gesture.axis = preferred;
        else if (canScroll(gesture.targets, alternate, alternateDelta)) gesture.axis = alternate;
        else return;
        gesture.scrolling = true;
      }
      if (event.cancelable) event.preventDefault();
      const delta = gesture.axis === 'x' ? deltaX : deltaY;
      const moved = scrollBy(gesture.targets, gesture.axis, delta);
      const now = performance.now();
      const elapsed = Math.max(1, now - gesture.previousAt);
      if (moved && elapsed < 80)
        gesture.velocity = gesture.velocity * 0.55 + (moved / elapsed) * 0.45;
      else if (Math.abs(moved) < 0.5) gesture.velocity = 0;
      gesture.previousX = touch.clientX;
      gesture.previousY = touch.clientY;
      gesture.previousAt = now;
    },
    { passive: false, capture: true },
  );
  events.on(
    document,
    'touchend',
    () => {
      if (gesture?.scrolling) startInertia(gesture.targets, gesture.axis, gesture.velocity);
      gesture = null;
    },
    { passive: true, capture: true },
  );
  events.on(
    document,
    'touchcancel',
    () => {
      gesture = null;
      stopInertia();
    },
    { passive: true, capture: true },
  );
}
