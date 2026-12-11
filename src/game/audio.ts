// Fully synthesized audio — no asset files needed.
class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  music!: GainNode;
  noiseBuf!: AudioBuffer;
  muted = false;
  engOsc: OscillatorNode | null = null;
  engOsc2: OscillatorNode | null = null;
  engGain: GainNode | null = null;
  engFilt: BiquadFilterNode | null = null;
  rainGain: GainNode | null = null;
  scene: 'none' | 'out' | 'in' = 'none';
  night = false;
  timer: number | null = null;
  nextT = 0;
  step = 0;
  drone: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode } | null = null;
  delay!: DelayNode;
  muff!: BiquadFilterNode;
  dry!: GainNode;

  constructor() {
    try {
      this.muted = localStorage.getItem('dh_muted') === '1';
    } catch {
      /* ignore */
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx!;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(c.destination);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.9;
      // world sounds pass through a low-pass so the outside feels muffled when you are inside the RV
      this.muff = c.createBiquadFilter();
      this.muff.type = 'lowpass';
      this.muff.frequency.value = 20000;
      this.muff.Q.value = 0.6;
      this.sfx.connect(this.muff);
      this.muff.connect(this.master);
      this.dry = c.createGain();
      this.dry.gain.value = 0.9;
      this.dry.connect(this.master);
      this.music = c.createGain();
      this.music.gain.value = 0.32;
      this.music.connect(this.master);
      this.delay = c.createDelay(1.5);
      this.delay.delayTime.value = 0.42;
      const fb = c.createGain();
      fb.gain.value = 0.38;
      const dl = c.createGain();
      dl.gain.value = 0.5;
      this.delay.connect(fb);
      fb.connect(this.delay);
      this.delay.connect(dl);
      dl.connect(this.music);
      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.setupEngine();
      this.setupRain();
      this.timer = window.setInterval(() => this.tick(), 100);
      this.nextT = c.currentTime + 0.1;
    }
    if (this.ctx!.state === 'suspended') this.ctx!.resume();
    if (!this.drone && this.scene === 'out') {
      this.scene = 'none';
      this.setScene('out', this.night);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('dh_muted', this.muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }

  private setupEngine() {
    const c = this.ctx!;
    this.engOsc = c.createOscillator();
    this.engOsc2 = c.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engOsc2.type = 'square';
    this.engFilt = c.createBiquadFilter();
    this.engFilt.type = 'lowpass';
    this.engFilt.frequency.value = 300;
    this.engGain = c.createGain();
    this.engGain.gain.value = 0;
    this.engOsc.connect(this.engFilt);
    this.engOsc2.connect(this.engFilt);
    this.engFilt.connect(this.engGain);
    this.engGain.connect(this.sfx);
    this.engOsc.start();
    this.engOsc2.start();
  }

  private setupRain() {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 3200;
    f.Q.value = 0.4;
    this.rainGain = c.createGain();
    this.rainGain.gain.value = 0;
    src.connect(f);
    f.connect(this.rainGain);
    this.rainGain.connect(this.sfx);
    src.start();
  }

  engine(speedNorm: number, on: boolean, boost = false) {
    if (!this.ctx || !this.engGain) return;
    const t = this.ctx.currentTime;
    const f = 38 + speedNorm * 70 + (boost ? 25 : 0);
    this.engOsc!.frequency.setTargetAtTime(f, t, 0.08);
    this.engOsc2!.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.engFilt!.frequency.setTargetAtTime(180 + speedNorm * 520, t, 0.1);
    this.engGain.gain.setTargetAtTime(on ? 0.1 + speedNorm * 0.07 : 0, t, 0.15);
  }

  rain(i: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(i * 0.11, this.ctx.currentTime, 0.5);
  }

  tone(f: number, d: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0, bus?: AudioNode) {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(bus || this.sfx);
    o.start(t);
    o.stop(t + d + 0.05);
  }

  noise(d: number, vol = 0.2, freq = 2000, type: BiquadFilterType = 'lowpass', slide = 0, delay = 0, q = 0.8, bus?: AudioNode) {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f);
    f.connect(g);
    g.connect(bus || this.sfx);
    s.start(t, Math.random());
    s.stop(t + d + 0.05);
  }

  shot(kind: string) {
    switch (kind) {
      case 'pistol':
        this.noise(0.12, 0.35, 2600, 'lowpass', -1800);
        this.tone(190, 0.1, 'square', 0.12, -120);
        break;
      case 'smg':
        this.noise(0.08, 0.28, 3000, 'lowpass', -2000);
        this.tone(240, 0.06, 'square', 0.09, -140);
        break;
      case 'shotgun':
        this.noise(0.3, 0.55, 1800, 'lowpass', -1400);
        this.tone(90, 0.22, 'sawtooth', 0.2, -50);
        break;
      case 'revolver':
        this.noise(0.28, 0.5, 2000, 'lowpass', -1500);
        this.tone(120, 0.25, 'sawtooth', 0.2, -70);
        break;
      case 'rifle':
        this.noise(0.4, 0.5, 3500, 'lowpass', -3000);
        this.tone(150, 0.3, 'sawtooth', 0.18, -100);
        break;
      case 'flame':
        this.noise(0.12, 0.16, 900, 'bandpass', 300);
        break;
      case 'turret':
        this.noise(0.05, 0.12, 3500, 'lowpass', -2000);
        break;
    }
  }
  swing() {
    this.noise(0.14, 0.14, 1400, 'bandpass', 1400, 0, 1.2);
  }
  hit() {
    this.noise(0.08, 0.28, 700, 'lowpass', -400);
    this.tone(110, 0.08, 'triangle', 0.18, -50);
  }
  splat() {
    this.noise(0.14, 0.24, 500, 'lowpass', -250);
    this.tone(70, 0.12, 'sine', 0.2, -30);
  }
  thud() {
    this.noise(0.2, 0.4, 300, 'lowpass', -150);
    this.tone(55, 0.2, 'sine', 0.35, -20);
  }
  groan(big = false) {
    const f = big ? 62 : 95 + Math.random() * 40;
    this.tone(f, 0.9, 'sawtooth', 0.06, -f * 0.35);
    this.noise(0.8, 0.03, 500, 'bandpass', -200, 0, 3);
  }
  scream() {
    this.tone(900, 0.9, 'sawtooth', 0.11, 500);
    this.tone(1330, 0.9, 'square', 0.05, 300);
    this.noise(0.9, 0.08, 2500, 'bandpass', 800, 0, 2);
  }
  hurt() {
    this.tone(160, 0.2, 'sawtooth', 0.22, -90);
    this.noise(0.14, 0.25, 900, 'lowpass', -400);
  }
  pickup(rarity: number) {
    const base = 520 + rarity * 90;
    this.tone(base, 0.12, 'triangle', 0.16);
    this.tone(base * 1.5, 0.16, 'triangle', 0.14, 0, 0.06);
    if (rarity >= 2) this.tone(base * 2, 0.3, 'sine', 0.12, 0, 0.12);
    if (rarity >= 3) this.tone(base * 3, 0.4, 'sine', 0.08, 0, 0.18);
  }
  explode(big = true) {
    this.noise(big ? 1.1 : 0.6, 0.8, 1400, 'lowpass', -1100);
    this.tone(70, big ? 0.9 : 0.5, 'sine', 0.55, -45);
    this.tone(120, 0.4, 'sawtooth', 0.15, -80);
  }
  thunder() {
    this.noise(2.4, 0.5, 400, 'lowpass', -250, 0.5);
    this.tone(48, 2, 'sine', 0.3, -15, 0.5);
  }
  ui() {
    this.tone(660, 0.06, 'square', 0.07, 0, 0, this.dry);
  }
  uiOk() {
    this.tone(520, 0.08, 'triangle', 0.14, 0, 0, this.dry);
    this.tone(780, 0.12, 'triangle', 0.14, 0, 0.07, this.dry);
  }
  uiBad() {
    this.tone(180, 0.18, 'sawtooth', 0.12, -40, 0, this.dry);
  }
  lock() {
    this.tone(75, 0.2, 'sine', 0.35, -28, 0, this.dry);
    this.noise(0.1, 0.25, 500, 'lowpass', -250, 0, 0.8, this.dry);
    this.tone(1900, 0.03, 'square', 0.07, 0, 0.16, this.dry);
    this.tone(1350, 0.04, 'square', 0.07, 0, 0.27, this.dry);
  }
  door() {
    this.noise(0.18, 0.3, 500, 'lowpass', -200);
    this.tone(90, 0.2, 'square', 0.12, -30);
    this.tone(300, 0.08, 'triangle', 0.1, 0, 0.15);
  }
  reload() {
    this.tone(1200, 0.04, 'square', 0.08);
    this.tone(700, 0.05, 'square', 0.08, 0, 0.35);
  }
  empty() {
    this.tone(900, 0.03, 'square', 0.1);
  }
  spray() {
    this.noise(0.45, 0.2, 5000, 'highpass', 0, 0, 0.5);
  }
  search() {
    this.noise(0.1, 0.1, 1200 + Math.random() * 600, 'bandpass', 0, 0, 2);
  }
  lockTick() {
    this.tone(1400 + Math.random() * 200, 0.03, 'square', 0.06);
  }
  lockOk() {
    this.tone(880, 0.1, 'triangle', 0.18);
    this.tone(1320, 0.16, 'triangle', 0.16, 0, 0.08);
  }
  perfect() {
    [660, 880, 1320, 1760].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.14, 0, i * 0.05));
  }
  place() {
    this.tone(300, 0.08, 'triangle', 0.2, -80, 0, this.dry);
    this.noise(0.06, 0.12, 900, 'lowpass', 0, 0, 0.8, this.dry);
  }
  bell() {
    this.tone(880, 1.2, 'sine', 0.12, 0, 0, this.dry);
    this.tone(1760, 0.8, 'sine', 0.05, 0, 0, this.dry);
  }
  tune() {
    this.noise(0.45, 0.16, 1800, 'bandpass', -900, 0, 1.4);
    this.tone(1400, 0.05, 'square', 0.05, -600, 0.05);
    this.noise(0.3, 0.1, 900, 'bandpass', 700, 0.18, 2);
  }
  blip() {
    this.tone(1500 + Math.random() * 700, 0.018, 'square', 0.028);
  }
  off() {
    this.noise(0.3, 0.12, 2200, 'bandpass', -1400, 0, 1.2);
  }
  honk() {
    this.tone(330, 0.25, 'square', 0.1);
    this.tone(415, 0.25, 'square', 0.1);
  }
  boost() {
    this.noise(0.6, 0.25, 600, 'bandpass', 2600, 0, 1.5);
  }
  victory() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.18, 0, i * 0.14));
  }
  lose() {
    [330, 262, 196, 147].forEach((f, i) => this.tone(f, 0.7, 'sawtooth', 0.14, -20, i * 0.25));
  }

  setScene(s: 'none' | 'out' | 'in', night: boolean) {
    this.night = night;
    if (this.ctx) {
      const tt = this.ctx.currentTime;
      this.muff.frequency.setTargetAtTime(s === 'in' ? 700 : 20000, tt, 0.18);
      this.sfx.gain.setTargetAtTime(s === 'in' ? 0.7 : 0.9, tt, 0.18);
    }
    if (s === this.scene) return;
    this.scene = s;
    if (!this.ctx) return;
    const c = this.ctx;
    if (this.drone) {
      const d = this.drone;
      d.g.gain.setTargetAtTime(0, c.currentTime, 0.4);
      d.o1.stop(c.currentTime + 2);
      d.o2.stop(c.currentTime + 2);
      this.drone = null;
    }
    if (s === 'out') {
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.value = 55;
      o2.frequency.value = 55.6;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 160;
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.1, c.currentTime, 1.2);
      o1.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(this.music);
      o1.start();
      o2.start();
      this.drone = { o1, o2, g };
    }
  }

  private tick() {
    if (!this.ctx || this.scene === 'none') return;
    const c = this.ctx;
    while (this.nextT < c.currentTime + 0.3) {
      const t = this.nextT;
      if (this.scene === 'in') {
        const beat = 0.5;
        const chords = [
          [174.6, 220, 261.6, 329.6],
          [164.8, 196, 246.9, 329.6],
          [146.8, 174.6, 220, 261.6],
          [130.8, 196, 246.9, 329.6],
        ];
        const bar = Math.floor(this.step / 8) % 4;
        const ch = chords[bar];
        if (this.step % 8 === 0) {
          ch.forEach((f) => this.padNote(f / 2, t, 3.6, 0.05));
        }
        const arp = ch[[0, 2, 1, 3, 2, 1, 3, 2][this.step % 8]];
        if (this.step % 2 === 0 || Math.random() < 0.3) this.pluck(arp * 2, t, 0.05);
        this.step++;
        this.nextT += beat;
      } else {
        const beat = 0.9;
        const scale = this.night ? [220, 261.6, 329.6, 392, 440, 523.2] : [220, 261.6, 293.7, 329.6, 440, 587.3];
        if (this.step % 4 === 0 && Math.random() < 0.7) {
          this.pluck(scale[Math.floor(Math.random() * scale.length)], t, 0.04, true);
        }
        if (this.step % 16 === 8) this.tone(41, 3, 'sine', 0.2, -3, t - c.currentTime, this.music);
        this.step++;
        this.nextT += beat;
      }
    }
  }

  private padNote(f: number, t: number, d: number, v: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 1.0);
    g.gain.linearRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(this.music);
    o.start(t);
    o.stop(t + d + 0.1);
  }

  private pluck(f: number, t: number, v: number, echo = false) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = echo ? 'sine' : 'triangle';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (echo ? 1.6 : 0.7));
    o.connect(g);
    g.connect(this.music);
    if (echo) g.connect(this.delay);
    o.start(t);
    o.stop(t + 2);
  }
}

export const audio = new AudioEngine();
