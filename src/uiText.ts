// Dual-layer Hi-DPI CRISP PIXEL FONT overlay renderer
// Uses genuine 12px bitmap pixel font ("Fusion Pixel 12px Proportional SC")
// rendered at native display resolution without synthetic bold or blur,
// giving authentic retro pixel-art typography that stays razor-sharp!

export interface CrispTextOpts {
  color?: string;
  size?: number; // virtual 768x432 units
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  weight?: 'normal' | 'bold' | '800';
  stroke?: boolean;
  alpha?: number;
  mono?: boolean;
}

const PIXEL_FONT = '"Fusion Pixel 12px Proportional SC", "SimSun", monospace';

export class CrispTextLayer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private virtualW: number;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement, virtualW: number, _virtualH: number) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Text overlay 2D context unavailable');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.virtualW = virtualW;
    this.syncSize();
    window.addEventListener('resize', () => this.syncSize());
  }

  public syncSize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(rect.width * dpr));
    const ph = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.scale = pw / this.virtualW;
  }

  public clear() {
    this.syncSize();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Clears any underlying text inside a virtual-space rectangle so floating
   * tooltips, banners, and modal plaques NEVER have lower-layer text bleeding through!
   */
  public clearRect(vx: number, vy: number, vw: number, vh: number) {
    const s = this.scale;
    this.ctx.clearRect(
      Math.floor(vx * s) - 2,
      Math.floor(vy * s) - 2,
      Math.ceil(vw * s) + 4,
      Math.ceil(vh * s) + 4
    );
  }

  public text(str: string, vx: number, vy: number, opts?: CrispTextOpts) {
    const ctx = this.ctx;
    const s = this.scale;
    // Snap to clean multiples of 6px/12px for crisp 12x12 pixel-grid glyph strokes!
    const rawPx = (opts?.size ?? 11) * s;
    const sizePx = Math.max(12, Math.round(rawPx / 6) * 6);
    const step = Math.max(1, Math.round(sizePx / 12));

    ctx.save();
    ctx.globalAlpha = opts?.alpha ?? 1;
    // NEVER use synthetic 'bold' on a bitmap pixel font—400 normal keeps every 1px stroke razor sharp!
    ctx.font = `400 ${sizePx}px ${PIXEL_FONT}`;
    ctx.textAlign = opts?.align ?? 'left';
    ctx.textBaseline = opts?.baseline ?? 'top';

    const px = Math.round(vx * s);
    const py = Math.round(vy * s);

    if (opts?.stroke !== false) {
      ctx.fillStyle = '#0a0609';
      // Crisp 4-way pixel outline + bottom-right pixel drop shadow (zero blur!)
      ctx.fillText(str, px - step, py);
      ctx.fillText(str, px + step, py);
      ctx.fillText(str, px, py - step);
      ctx.fillText(str, px, py + step);
      ctx.fillText(str, px + step, py + step);
    }

    ctx.fillStyle = opts?.color ?? '#f5e8ce';
    ctx.fillText(str, px, py);
    ctx.restore();
  }

  /** Renders crisp retro pixel LED digital readout (no fuzzy CSS glow blur) */
  public led(str: string, vx: number, vy: number, size: number, color = '#ff5247', glow = true) {
    const ctx = this.ctx;
    const s = this.scale;
    const sizePx = Math.max(12, Math.round((size * s) / 6) * 6);
    const step = Math.max(1, Math.round(sizePx / 12));

    ctx.save();
    ctx.font = `400 ${sizePx}px ${PIXEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const px = Math.round(vx * s);
    const py = Math.round(vy * s);

    if (glow) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = color;
      ctx.fillText(str, px - step, py);
      ctx.fillText(str, px + step, py);
      ctx.fillText(str, px, py - step);
      ctx.fillText(str, px, py + step);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    ctx.fillText(str, px, py);
    ctx.restore();
  }
}
