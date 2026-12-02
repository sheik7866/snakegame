/**
 * AudioManager — tiny synthesised sound layer (no audio files, no network).
 * The AudioContext is only created after a user gesture so autoplay rules are respected.
 */
class AudioManagerClass {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  unlock(): void {
    this.ensure();
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    slideTo?: number
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(amp).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  private noise(duration: number, gain: number, cutoff = 1200): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const frames = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(this.master);
    src.start();
  }

  click(): void {
    this.tone(520, 0.06, 'square', 0.16, 660);
  }

  kick(): void {
    this.tone(150, 0.12, 'triangle', 0.35, 60);
  }

  pass(): void {
    this.tone(340, 0.07, 'sine', 0.2, 260);
  }

  tackle(): void {
    this.noise(0.12, 0.22, 800);
  }

  save(): void {
    this.noise(0.18, 0.25, 500);
    this.tone(220, 0.1, 'sine', 0.15, 150);
  }

  goal(): void {
    this.noise(0.9, 0.35, 1400);
    this.tone(523, 0.18, 'square', 0.18);
    window.setTimeout(() => this.tone(659, 0.18, 'square', 0.18), 140);
    window.setTimeout(() => this.tone(784, 0.3, 'square', 0.2), 280);
  }

  card(): void {
    this.tone(300, 0.09, 'square', 0.16, 220);
    window.setTimeout(() => this.tone(190, 0.14, 'square', 0.13, 130), 90);
  }

  whistle(): void {
    this.tone(1850, 0.16, 'sine', 0.16, 2200);
    window.setTimeout(() => this.tone(1950, 0.12, 'sine', 0.12, 1750), 170);
  }
}

export const AudioManager = new AudioManagerClass();
