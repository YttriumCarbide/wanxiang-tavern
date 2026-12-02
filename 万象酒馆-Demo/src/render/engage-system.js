export const EMBLEM_EFFECTS = {
  balance: { color: '#FFD700', shape: 'scale', duration: 1200 },
  overload: { color: '#FF4500', shape: 'shockwave', duration: 800 },
  dragonVein: { color: '#8A2BE2', shape: 'eruption', duration: 1500 },
  deceitSacrifice: { color: '#4B0082', shape: 'chains', duration: 1000 },
  moonEye: { color: '#00FFFF', shape: 'pulse', duration: 2000 },
  shatterShell: { color: '#FFFFFF', shape: 'shatter', duration: 600 },
};

export class EngageSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.active = [];
  }
  trigger(id) {
    if (EMBLEM_EFFECTS[id]) {
      this.active.push({ id, start: Date.now(), ...EMBLEM_EFFECTS[id] });
    }
  }
  update(uiRects) {
    const now = Date.now();
    this.active = this.active.filter((e) => now - e.start < e.duration);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.active.forEach((e) => this.draw(e, (now - e.start) / e.duration, uiRects));
  }
  draw(effect, progress, uiRects) {
    this.ctx.save();
    uiRects.forEach((rect) => {
      this.ctx.beginPath();
      this.ctx.rect(rect.x, rect.y, rect.width, rect.height);
      this.ctx.clip('evenodd');
    });
    this.ctx.globalAlpha = 1 - progress;
    this.ctx.fillStyle = effect.color;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore();
  }
}
