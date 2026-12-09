/** Coalesce streamed byte counts into one display update per animation frame. */
export function createSceneProgress(element) {
  const jobs = new Map();
  const meter = element.querySelector('[role="progressbar"]');
  const fill = meter.querySelector('i');
  const tip = element.querySelector('[data-wl-tip]');
  const percent = element.querySelector('[data-wl-percent]').firstChild;
  const tag = element.querySelector('[data-wl-tag]');
  const phaseLabel = element.querySelector('.scene-loading-phase');
  const details = element.querySelector('.scene-loading-details small');
  const percentageLabel = element.querySelector('.scene-loading-details span');
  let highWater = 0;
  let frame = null;

  function render(value, text) {
    const next = Math.max(highWater, Math.min(100, Math.floor(value)));
    if (next !== highWater) {
      highWater = next;
      const label = next + '%';
      meter.setAttribute('aria-valuenow', String(next));
      fill.style.width = tip.style.left = label;
      percent.nodeValue = String(next);
      percentageLabel.textContent = label;
      if (next === 100) tag.textContent = 'READY';
    }
    if (phaseLabel.textContent !== text) phaseLabel.textContent = text;
  }
  function renderTransfer() {
    frame = null;
    let total = 0;
    let loaded = 0;
    let done = 0;
    let cached = false;
    for (const job of jobs.values()) {
      const size = job.total || 1;
      total += size;
      loaded += Math.min(job.loaded, size);
      if (job.total && job.loaded >= job.total) done++;
      if (job.cached) cached = true;
    }
    render((loaded / total) * 88, '正在读取场景资源…');
    details.textContent = `${done}/${jobs.size} 项${cached ? ' · 已复用本机缓存' : ''}`;
  }
  function cancel() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }
  return {
    prepare(files, catalog, base) {
      for (const file of files) {
        const relative = new URL(file, base).pathname.slice(base.pathname.length);
        jobs.set(file, { loaded: 0, total: catalog.files[relative]?.bytes || 1 });
      }
      render(0, '正在读取场景资源…');
    },
    update(file, state) {
      jobs.set(file, state);
      if (frame === null) frame = requestAnimationFrame(renderTransfer);
    },
    phase(text, value = 0) {
      if (frame !== null) {
        cancel();
        renderTransfer();
      }
      render(value, text);
    },
    fail(error) {
      cancel();
      phaseLabel.textContent = '载入失败：' + error.message;
      tag.textContent = 'ERROR';
    },
    cancel,
  };
}
