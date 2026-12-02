/**
 * 纹章士结合技演出系统
 * 采用 Canvas 2D 进行高性能全屏绘制，取代旧版局部 CSS 特效
 */

const EFFECTS = {
  balance: { color: '#FFD700', particles: 120 },
  overload: { color: '#FF4500', pulse: 2.0 },
  dragonVein: { color: '#8A2BE2', spread: 500 },
  deceitSacrifice: { color: '#4B0082', chains: 8 },
  moonEye: { color: '#00FFFF', eyeRadius: 150 },
  shatterShell: { color: '#FFFFFF', fragments: 200 },
};

export class EngageRenderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.activeEffects = [];
  }

  trigger(type, timestamp) {
    this.activeEffects.push({ type, startTime: timestamp, duration: 1500 });
  }

  render(timestamp, uiRects) {
    const { ctx } = this;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    this.activeEffects = this.activeEffects.filter((e) => timestamp - e.startTime < e.duration);

    this.activeEffects.forEach((effect) => {
      const progress = (timestamp - effect.startTime) / effect.duration;
      this.drawEffect(ctx, effect.type, progress, uiRects);
    });
  }

  drawEffect(ctx, type, progress, uiRects) {
    ctx.save();
    // 基础剪裁：排除 UI 区域
    uiRects.forEach((rect) => {
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.width, rect.height);
      ctx.clip('evenodd');
    });

    // 绘制逻辑
    ctx.globalAlpha = 1 - progress;
    ctx.fillStyle = EFFECTS[type]?.color || '#FFFFFF';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    ctx.restore();
  }
}
