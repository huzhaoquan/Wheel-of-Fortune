export interface Afterimage {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  tint: string;
}

export interface BouncingCoin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  floorY: number;
  life: number;
  collectDelay: number;
  collected: boolean;
}

export interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

type RigAction = 'idle' | 'powerup' | 'attack' | 'ult' | 'hurt' | 'death';

export class CharacterRig {
  public homeX: number;
  public homeY: number;
  public x: number;
  public y: number;
  public facing: 1 | -1; // 1 = right (hero), -1 = left (enemy)

  public action: RigAction = 'idle';
  public actionT = 0;
  public actionDur = 0.5;
  public attackTargetX = 0;
  public impactFired = false;
  public onImpact?: () => void;

  public scaleX = 1;
  public scaleY = 1;
  public tilt = 0;
  public flashAlpha = 0;
  public flashColor = '#ffffff';
  public opacity = 1;

  public afterimages: Afterimage[] = [];
  private ghostTimer = 0;
  private breathPhase: number;

  // Reusable offscreen canvas for crisp exact-silhouette tint flashing (never a rectangle!)
  private static tintCanvas: HTMLCanvasElement | null = null;
  private static tintCtx: CanvasRenderingContext2D | null = null;

  constructor(homeX: number, homeY: number, facing: 1 | -1) {
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.facing = facing;
    this.breathPhase = facing === 1 ? 0 : 1.7;
  }

  public reset(homeX: number, homeY: number) {
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.action = 'idle';
    this.actionT = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.tilt = 0;
    this.flashAlpha = 0;
    this.opacity = 1;
    this.afterimages = [];
    this.onImpact = undefined;
    this.impactFired = false;
  }

  public playPowerup(color: string) {
    if (this.action === 'attack' || this.action === 'ult' || this.action === 'death') return;
    this.action = 'powerup';
    this.actionT = 0;
    this.actionDur = 0.36;
    this.flashColor = color;
    this.flashAlpha = 0.85;
  }

  public playAttack(targetX: number, speedMult: number, onImpact: () => void, isUlt = false) {
    this.action = isUlt ? 'ult' : 'attack';
    this.actionT = 0;
    this.actionDur = (isUlt ? 0.78 : 0.56) / speedMult;
    this.attackTargetX = targetX;
    this.impactFired = false;
    this.onImpact = onImpact;
    this.ghostTimer = 0;
  }

  public playHurt(heavy = false) {
    if (this.action === 'death') return;
    this.action = 'hurt';
    this.actionT = 0;
    this.actionDur = heavy ? 0.36 : 0.26;
    this.flashColor = heavy ? '#ffe078' : '#ffffff';
    this.flashAlpha = 1;
  }

  public playDeath() {
    this.action = 'death';
    this.actionT = 0;
    this.actionDur = 0.65;
    this.flashColor = '#ffffff';
    this.flashAlpha = 1;
  }

  public update(
    dt: number,
    time: number,
    spriteW: number,
    spriteH: number,
    opts?: { floating?: boolean; onDust?: (x: number, y: number, count: number) => void }
  ) {
    // Decay flash & afterimages
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 4.2);
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 3.8;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    if (this.action === 'idle') {
      // Smoothly ease home
      this.x += (this.homeX - this.x) * Math.min(1, dt * 10);
      const b = Math.sin(time * 3.4 + this.breathPhase);
      if (opts?.floating) {
        const fx = Math.cos(time * 2.2 + this.breathPhase) * 3;
        const fy = Math.sin(time * 3.6 + this.breathPhase) * 5 - 8;
        this.x = this.homeX + fx;
        this.y = this.homeY + fy;
        this.scaleX = 1 - b * 0.02;
        this.scaleY = 1 + b * 0.03;
        this.tilt = Math.sin(time * 2.2) * 0.04;
      } else {
        this.y += (this.homeY - this.y) * Math.min(1, dt * 12);
        this.scaleX = 1 - b * 0.022;
        this.scaleY = 1 + b * 0.032;
        this.tilt = b * 0.025 * this.facing;
      }
      return;
    }

    this.actionT += dt;
    const u = Math.min(1, this.actionT / Math.max(0.01, this.actionDur));

    if (this.action === 'powerup') {
      if (u < 0.22) {
        const k = u / 0.22;
        this.scaleX = 1 + 0.16 * k;
        this.scaleY = 1 - 0.14 * k;
        this.y = this.homeY;
      } else if (u < 0.72) {
        const k = (u - 0.22) / 0.5;
        this.y = this.homeY - Math.sin(k * Math.PI) * 18;
        this.scaleX = 0.92;
        this.scaleY = 1.12;
        this.tilt = -0.06 * this.facing * Math.sin(k * Math.PI);
      } else {
        const k = (u - 0.72) / 0.28;
        this.y = this.homeY;
        this.scaleX = 1 + 0.1 * (1 - k);
        this.scaleY = 1 - 0.1 * (1 - k);
        this.tilt = 0;
      }
      if (u >= 1) {
        this.action = 'idle';
        opts?.onDust?.(this.homeX, this.homeY, 4);
      }
      return;
    }

    if (this.action === 'attack') {
      const strikeX = this.attackTargetX - this.facing * 52;
      if (u < 0.24) {
        // Phase 1: Wind-up anticipation (pull back, crouch, lean back)
        const k = u / 0.24;
        const ease = k * k;
        this.x = this.homeX - this.facing * 18 * ease;
        this.y = this.homeY;
        this.scaleX = 1 + 0.12 * ease;
        this.scaleY = 1 - 0.13 * ease;
        this.tilt = -0.16 * this.facing * ease;
      } else if (u < 0.44) {
        // Phase 2: Explosive dash forward with pixel afterimages!
        const k = (u - 0.24) / 0.2;
        const ease = 1 - Math.pow(1 - k, 3);
        const startX = this.homeX - this.facing * 18;
        this.x = startX + (strikeX - startX) * ease;
        this.y = this.homeY - Math.sin(k * Math.PI) * 8;
        this.scaleX = 1.18 - 0.1 * k;
        this.scaleY = 0.88 + 0.12 * k;
        this.tilt = 0.2 * this.facing;

        this.ghostTimer -= dt;
        if (this.ghostTimer <= 0) {
          this.ghostTimer = 0.025;
          this.afterimages.push({
            x: this.x,
            y: this.y,
            w: spriteW,
            h: spriteH,
            tilt: this.tilt,
            scaleX: this.scaleX,
            scaleY: this.scaleY,
            alpha: 0.55,
            tint: this.facing === 1 ? '#f5b83d' : '#ff5959'
          });
        }
      } else {
        // Trigger exact-frame impact once!
        if (!this.impactFired) {
          this.impactFired = true;
          opts?.onDust?.(strikeX, this.homeY, 8);
          if (this.onImpact) this.onImpact();
        }
        // Phase 3 & 4: Crisp follow-through pause then parabolic hop back
        if (u < 0.56) {
          this.x = strikeX + this.facing * 6;
          this.y = this.homeY;
          this.scaleX = 0.92;
          this.scaleY = 1.08;
          this.tilt = 0.24 * this.facing;
        } else {
          const k = (u - 0.56) / 0.44;
          const ease = 1 - Math.pow(1 - k, 2);
          this.x = strikeX + (this.homeX - strikeX) * ease;
          this.y = this.homeY - Math.sin(k * Math.PI) * 16;
          this.scaleX = 1;
          this.scaleY = 1;
          this.tilt = 0.24 * this.facing * (1 - k);
        }
      }
      if (u >= 1) {
        this.action = 'idle';
        this.x = this.homeX;
        this.y = this.homeY;
        this.tilt = 0;
        opts?.onDust?.(this.homeX, this.homeY, 5);
      }
      return;
    }

    if (this.action === 'ult') {
      // Cinematic leaping Abyssal Cleave!
      const strikeX = this.attackTargetX - this.facing * 42;
      if (u < 0.34) {
        // High soaring golden leap
        const k = u / 0.34;
        const ease = 1 - Math.pow(1 - k, 2);
        this.x = this.homeX + (strikeX - this.homeX) * 0.45 * ease;
        this.y = this.homeY - 64 * ease;
        this.scaleX = 0.9;
        this.scaleY = 1.15;
        this.tilt = -0.22 * this.facing * ease;
        this.flashColor = '#ffe078';
        this.flashAlpha = 0.35 + k * 0.45;
      } else if (u < 0.52) {
        // Diagonal meteor slam onto target!
        const k = (u - 0.34) / 0.18;
        const ease = k * k;
        const midX = this.homeX + (strikeX - this.homeX) * 0.45;
        this.x = midX + (strikeX - midX) * ease;
        this.y = this.homeY - 64 * (1 - ease);
        this.scaleX = 1.24;
        this.scaleY = 0.84;
        this.tilt = 0.32 * this.facing;
        this.ghostTimer -= dt;
        if (this.ghostTimer <= 0) {
          this.ghostTimer = 0.018;
          this.afterimages.push({
            x: this.x,
            y: this.y,
            w: spriteW,
            h: spriteH,
            tilt: this.tilt,
            scaleX: this.scaleX,
            scaleY: this.scaleY,
            alpha: 0.7,
            tint: '#ffe078'
          });
        }
      } else {
        if (!this.impactFired) {
          this.impactFired = true;
          opts?.onDust?.(strikeX, this.homeY, 14);
          if (this.onImpact) this.onImpact();
        }
        if (u < 0.68) {
          this.x = strikeX + this.facing * 8;
          this.y = this.homeY;
          this.scaleX = 1.18;
          this.scaleY = 0.85;
          this.tilt = 0.26 * this.facing;
        } else {
          const k = (u - 0.68) / 0.32;
          this.x = strikeX + (this.homeX - strikeX) * k;
          this.y = this.homeY - Math.sin(k * Math.PI) * 18;
          this.scaleX = 1;
          this.scaleY = 1;
          this.tilt = 0.26 * this.facing * (1 - k);
        }
      }
      if (u >= 1) {
        this.action = 'idle';
        this.x = this.homeX;
        this.y = this.homeY;
        this.tilt = 0;
        opts?.onDust?.(this.homeX, this.homeY, 6);
      }
      return;
    }

    if (this.action === 'hurt') {
      // Snappy knockback + squash recoil
      const knock = Math.sin((1 - u) * Math.PI * 0.5) * 24;
      this.x = this.homeX - this.facing * knock;
      this.y = this.homeY - Math.sin(u * Math.PI) * 5;
      this.scaleX = 0.86 + 0.14 * u;
      this.scaleY = 1.12 - 0.12 * u;
      this.tilt = -0.24 * this.facing * (1 - u);
      if (u >= 1) {
        this.action = 'idle';
        this.x = this.homeX;
        this.y = this.homeY;
        this.tilt = 0;
      }
      return;
    }

    if (this.action === 'death') {
      const ease = 1 - Math.pow(1 - u, 2);
      this.x = this.homeX - this.facing * 36 * ease;
      this.y = this.homeY - Math.sin(u * Math.PI) * 14 + 10 * ease;
      this.tilt = -0.85 * this.facing * ease;
      this.opacity = Math.max(0, 1 - Math.max(0, (u - 0.25) / 0.75));
    }
  }

  private static getTintedSprite(
    img: HTMLImageElement,
    w: number,
    h: number,
    color: string
  ): HTMLCanvasElement | null {
    if (!CharacterRig.tintCanvas) {
      CharacterRig.tintCanvas = document.createElement('canvas');
      CharacterRig.tintCtx = CharacterRig.tintCanvas.getContext('2d');
    }
    const c = CharacterRig.tintCanvas;
    const tctx = CharacterRig.tintCtx;
    if (!tctx) return null;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    tctx.imageSmoothingEnabled = false;
    tctx.clearRect(0, 0, w, h);
    tctx.globalCompositeOperation = 'source-over';
    tctx.drawImage(img, 0, 0, w, h);
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = color;
    tctx.fillRect(0, 0, w, h);
    tctx.globalCompositeOperation = 'source-over';
    return c;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | undefined,
    drawW: number,
    drawH: number,
    shadowWidth: number
  ) {
    if (!img || !img.complete || img.naturalWidth === 0 || this.opacity <= 0.01) return;

    // 1. Dynamic ground shadow anchored on floor (shrinks when jumping!)
    const jumpH = Math.max(0, this.homeY - this.y);
    const shScale = Math.max(0.4, 1 - jumpH / 120);
    ctx.save();
    ctx.globalAlpha = 0.62 * this.opacity * shScale;
    ctx.fillStyle = '#070406';
    const sw = Math.round(shadowWidth * shScale);
    ctx.fillRect(Math.round(this.x - sw / 2), Math.round(this.homeY - 4), sw, 6);
    ctx.restore();

    // 2. Render tinted afterimage ghosts during dashes!
    for (const g of this.afterimages) {
      const tinted = CharacterRig.getTintedSprite(img, drawW, drawH, g.tint);
      if (!tinted) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, g.alpha);
      ctx.translate(Math.round(g.x), Math.round(g.y));
      ctx.rotate(g.tilt);
      ctx.scale(g.scaleX, g.scaleY);
      ctx.drawImage(tinted, Math.round(-drawW / 2), Math.round(-drawH), drawW, drawH);
      ctx.restore();
    }

    // 3. Render main character with bottom-center pivot squash/stretch & rotation
    ctx.save();
    ctx.globalAlpha = this.opacity;
    ctx.translate(Math.round(this.x), Math.round(this.y));
    ctx.rotate(this.tilt);
    ctx.scale(this.scaleX, this.scaleY);
    ctx.drawImage(img, Math.round(-drawW / 2), Math.round(-drawH), drawW, drawH);

    // 4. Exact pixel-silhouette flash overlay (NEVER an ugly box!)
    if (this.flashAlpha > 0.04) {
      const tinted = CharacterRig.getTintedSprite(img, drawW, drawH, this.flashColor);
      if (tinted) {
        ctx.globalAlpha = Math.min(0.9, this.flashAlpha) * this.opacity;
        ctx.drawImage(tinted, Math.round(-drawW / 2), Math.round(-drawH), drawW, drawH);
      }
    }
    ctx.restore();
  }
}
