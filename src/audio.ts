class RetroAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.08,
    slideTo?: number,
    delay = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playCoinToss() {
    this.tone(980, 0.06, 'triangle', 0.08, 1480, 0);
    this.tone(1560, 0.1, 'square', 0.06, 1980, 0.08);
  }

  playTick(progress: number, isInner: boolean) {
    const base = isInner ? 620 : 380;
    const freq = base + (1 - progress) * 260;
    this.tone(freq, 0.032, 'square', 0.045);
  }

  playLand(kind: string) {
    if (kind === 'jackpot' || kind === 'luck') {
      this.tone(523, 0.09, 'square', 0.08, undefined, 0);
      this.tone(659, 0.09, 'square', 0.08, undefined, 0.08);
      this.tone(784, 0.12, 'square', 0.09, undefined, 0.16);
      this.tone(1046, 0.22, 'triangle', 0.1, undefined, 0.24);
    } else if (kind === 'amp' || kind === 'respin') {
      this.tone(440, 0.07, 'triangle', 0.08, 880, 0);
      this.tone(880, 0.12, 'triangle', 0.07, undefined, 0.07);
    } else {
      this.tone(440, 0.06, 'square', 0.06, 587, 0);
      this.tone(659, 0.11, 'triangle', 0.07, undefined, 0.05);
    }
  }

  playSlap() {
    this.tone(160, 0.11, 'sawtooth', 0.14, 48, 0);
    this.tone(320, 0.05, 'square', 0.08, 120, 0.02);
  }

  playTrainDing(idx: number) {
    const notes = [523, 587, 659, 784, 880, 1046];
    const f = notes[idx % notes.length];
    this.tone(f, 0.11, 'square', 0.075);
  }

  playInnerPortal() {
    this.tone(330, 0.14, 'sawtooth', 0.08, 660, 0);
    this.tone(494, 0.14, 'square', 0.08, 988, 0.1);
    this.tone(659, 0.25, 'triangle', 0.1, 1318, 0.2);
  }

  playRefresh() {
    this.tone(280, 0.05, 'triangle', 0.06, 420, 0);
    this.tone(360, 0.06, 'triangle', 0.06, 560, 0.05);
  }

  playUpgrade() {
    [440, 554, 659, 880].forEach((n, i) => {
      this.tone(n, 0.11, 'square', 0.07, undefined, i * 0.07);
    });
  }

  playSlash(crit: boolean) {
    if (crit) {
      this.tone(240, 0.14, 'sawtooth', 0.13, 70, 0);
      this.tone(880, 0.1, 'square', 0.08, 440, 0.02);
    } else {
      this.tone(210, 0.08, 'sawtooth', 0.09, 85, 0);
    }
  }

  playBlock() {
    this.tone(520, 0.05, 'triangle', 0.08, 290, 0);
  }

  playUlt() {
    this.tone(180, 0.18, 'sawtooth', 0.14, 90, 0);
    this.tone(523, 0.12, 'square', 0.09, undefined, 0.05);
    this.tone(784, 0.15, 'square', 0.09, undefined, 0.14);
    this.tone(1046, 0.28, 'sawtooth', 0.1, 523, 0.22);
  }

  playVictory() {
    [523, 659, 784, 1046].forEach((n, i) => {
      this.tone(n, 0.16, 'triangle', 0.09, undefined, i * 0.11);
    });
  }

  playDefeat() {
    [330, 293, 246, 196].forEach((n, i) => {
      this.tone(n, 0.2, 'sawtooth', 0.08, undefined, i * 0.14);
    });
  }
}

export const audio = new RetroAudio();
