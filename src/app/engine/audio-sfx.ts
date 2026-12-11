import type {AttackStyle, MoveStyle} from '../../shared/chess-types';

export class ChessAudioSfx {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.06);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playMoveStyle(style: MoveStyle) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (style === 'teleport') {
      [480, 920, 680].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.06;
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.09);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });
      return;
    }

    if (style === 'hop') {
      [0, 0.15].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now + offset);
        osc.frequency.exponentialRampToValueAtTime(540, now + offset + 0.09);
        gain.gain.setValueAtTime(0.11, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
      return;
    }

    if (style === 'swing' || style === 'dash') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'dash' ? 'sawtooth' : 'triangle';
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(style === 'dash' ? 1400 : 1800, now);
      osc.frequency.setValueAtTime(style === 'dash' ? 280 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'dash' ? 980 : 210, now + 0.18);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
      return;
    }

    if (style === 'fly' || style === 'hover_glide') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'fly' ? 'sawtooth' : 'sine';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(style === 'fly' ? 460 : 900, now);
      osc.frequency.setValueAtTime(style === 'fly' ? 110 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'fly' ? 230 : 620, now + 0.24);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
      return;
    }

    // march / leap grounded thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(style === 'leap' ? 145 : 170, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.27);
    gain.gain.setValueAtTime(style === 'leap' ? 0.2 : 0.13, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + 0.1);
    osc.stop(now + 0.3);
  }

  playAttackStyle(style: AttackStyle) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Textured noise burst
    const dur = style === 'dragon_fire' ? 0.42 : 0.25;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * (style === 'dragon_fire' ? 0.16 : 0.055)));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = style === 'energy_beam' || style === 'arcane_nova' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      style === 'dragon_fire' ? 680 : style === 'lightsaber_duel' ? 2200 : 1050,
      now,
    );

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(style === 'dragon_fire' ? 0.26 : 0.2, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);

    if (style === 'lightsaber_duel') {
      const hum = ctx.createOscillator();
      const hGain = ctx.createGain();
      hum.type = 'sawtooth';
      hum.frequency.setValueAtTime(140, now);
      hum.frequency.exponentialRampToValueAtTime(420, now + 0.07);
      hum.frequency.exponentialRampToValueAtTime(115, now + 0.34);
      hGain.gain.setValueAtTime(0.14, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      hum.connect(hGain).connect(ctx.destination);
      hum.start(now);
      hum.stop(now + 0.38);
      return;
    }

    if (style === 'energy_beam' || style === 'arcane_nova') {
      const base = style === 'arcane_nova' ? 520 : 880;
      const beam = ctx.createOscillator();
      const bGain = ctx.createGain();
      beam.type = 'sawtooth';
      beam.frequency.setValueAtTime(base, now);
      beam.frequency.exponentialRampToValueAtTime(base * 0.36, now + 0.36);
      bGain.gain.setValueAtTime(0.12, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      beam.connect(bGain).connect(ctx.destination);
      beam.start(now);
      beam.stop(now + 0.4);
    }

    if (style === 'sonic_whirl') {
      [420, 630, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.35, t + 0.09);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(g).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    }

    // Impact sub-bass thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(style === 'meteor_slam' ? 140 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + (style === 'meteor_slam' ? 0.42 : 0.28));
    subGain.gain.setValueAtTime(style === 'meteor_slam' ? 0.32 : 0.22, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.46);
  }

  playCheck() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      gain.gain.setValueAtTime(0.06, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.48);
    });
  }

  playGameEnd(victory: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = victory ? [392, 493.88, 587.33, 783.99] : [349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
