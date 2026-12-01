/**
 * Crisp 2D Canvas renderer for Pixel Pet.
 * Ensures nearest-neighbor pixelated scaling, clean horizontal flipping,
 * subtle shadow, and lightweight pixel pop-in sparkles.
 */

export class CanvasPetRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ spriteScale?: number, groundPadding?: number }} options
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.spriteScale = options.spriteScale ?? 3; // 32 * 3 = 96px
    this.groundPadding = options.groundPadding ?? 16;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._sparkles = [];
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  spawnSparkles(x, y, count = 8) {
    const colors = ["#ffd166", "#ff9ebb", "#4ea8de", "#ffffff"];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 28 + Math.random() * 42;
      this._sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.2,
        size: Math.random() > 0.5 ? 4 : 3,
        color: colors[i % colors.length],
      });
    }
  }

  updateEffects(dt) {
    for (let i = this._sparkles.length - 1; i >= 0; i -= 1) {
      const p = this._sparkles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      if (p.life >= p.maxLife) {
        this._sparkles.splice(i, 1);
      }
    }
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Render one frame of the pet sprite and optional sparkles.
   */
  render({
    visible,
    image,
    frame,
    x,
    yOffset,
    facing,
    scale = 1,
    opacity = 1,
    groundY: customGroundY = null,
  }) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingEnabled = false;

    const spriteSize = 32 * this.spriteScale;
    const groundY =
      customGroundY !== null ? customGroundY : this.height - this.groundPadding;

    if (visible && image && frame && opacity > 0) {
      const drawW = spriteSize * scale;
      const drawH = spriteSize * scale;
      const centerX = Math.round(x);
      const footY = Math.round(groundY + yOffset);

      // Ground shadow shrinks subtly when jumping higher
      const heightRatio = Math.max(0.45, 1 + yOffset / 60);
      ctx.save();
      ctx.globalAlpha = 0.16 * opacity * heightRatio;
      ctx.fillStyle = "#2d232e";
      const shadowW = Math.round(44 * scale * heightRatio);
      const shadowH = Math.round(8 * scale * heightRatio);
      ctx.beginPath();
      ctx.ellipse(centerX, groundY - 4, shadowW / 2, shadowH / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sprite draw (anchored at bottom-center so scale pop-in pops from the ground)
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.translate(centerX, footY);
      ctx.scale(facing, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        image,
        frame.sx,
        frame.sy,
        frame.sw,
        frame.sh,
        Math.round(-drawW / 2),
        Math.round(-drawH),
        Math.round(drawW),
        Math.round(drawH)
      );
      ctx.restore();
    }

    // Crisp pixel sparkles
    for (const p of this._sparkles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }
  }
}
