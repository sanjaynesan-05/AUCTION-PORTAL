// Auction-room sound effects, synthesized with the Web Audio API (no audio files to load).
// Browsers only allow sound after a click or key press, so the context starts on first use.

const MUTE_KEY = 'ipl_sim_muted';

type Wave = OscillatorType;

class SoundFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = localStorage.getItem(MUTE_KEY) === '1';

  setMuted(muted: boolean) {
    this.muted = muted;
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  }

  /** Call from a click/keypress so the browser lets us play sound */
  unlock() {
    const ac = this.audio();
    if (ac && ac.state === 'suspended') void ac.resume();
  }

  private audio(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    const ac = this.audio();
    if (!ac || ac.state !== 'running') {
      if (ac?.state === 'suspended') void ac.resume();
      return ac?.state === 'running' ? ac : null;
    }
    return ac;
  }

  /** One note with a quick attack and exponential fade */
  private tone(freq: number, start: number, dur: number, wave: Wave = 'sine', vol = 0.3, slideTo?: number) {
    const ac = this.ready();
    if (!ac || !this.master) return;
    const t = ac.currentTime + start;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Filtered noise burst: hammer knocks, crowd, explosions */
  private noise(start: number, dur: number, vol = 0.4, filterFreq = 1200, type: BiquadFilterType = 'lowpass') {
    const ac = this.ready();
    if (!ac || !this.master) return;
    const t = ac.currentTime + start;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
  }

  /** You placed a bid: bright double pluck */
  myBid() {
    this.tone(660, 0, 0.12, 'triangle', 0.35);
    this.tone(990, 0.06, 0.18, 'triangle', 0.3);
  }

  /** A computer team bid: soft blip */
  rivalBid() {
    this.tone(420 + Math.random() * 60, 0, 0.08, 'sine', 0.12);
  }

  /** Someone just outbid you */
  outbid() {
    this.tone(520, 0, 0.14, 'square', 0.12, 330);
  }

  /** Clock tick in the final seconds */
  tick(urgent: boolean) {
    this.tone(urgent ? 1400 : 1000, 0, 0.04, 'square', urgent ? 0.08 : 0.05);
  }

  /** "Going once / going twice" chime */
  going() {
    this.tone(784, 0, 0.18, 'sine', 0.2);
    this.tone(587, 0.16, 0.25, 'sine', 0.18);
  }

  /** New player comes up */
  nextLot() {
    this.tone(392, 0, 0.12, 'triangle', 0.15);
    this.tone(523, 0.08, 0.16, 'triangle', 0.15);
  }

  /** Gavel: a sold to someone else */
  hammer() {
    this.noise(0, 0.12, 0.6, 900);
    this.tone(140, 0, 0.18, 'sine', 0.4, 70);
  }

  unsold() {
    this.tone(300, 0, 0.25, 'sawtooth', 0.08, 180);
  }

  /** You bought a player: gavel, fanfare, crowd roar and explosions */
  win() {
    this.hammer();
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.1 + i * 0.09, 0.35, 'triangle', 0.28));
    this.tone(1047, 0.48, 0.7, 'triangle', 0.25);
    this.tone(1319, 0.48, 0.7, 'sine', 0.15);
    this.noise(0.15, 1.6, 0.18, 2500, 'bandpass'); // crowd
    for (let i = 0; i < 5; i++) this.boom(0.3 + i * 0.28 + Math.random() * 0.1);
  }

  /** Firework explosion */
  boom(start = 0) {
    this.noise(start, 0.7, 0.55, 600);
    this.tone(90, start, 0.4, 'sine', 0.35, 40);
    this.noise(start + 0.05, 0.5, 0.12, 5000, 'highpass'); // crackle
  }

  /** End of the auction: big finish for a podium place */
  finale(podium: boolean) {
    const notes = podium ? [523, 659, 784, 1047, 1319] : [392, 349, 330, 262];
    notes.forEach((f, i) => this.tone(f, i * 0.14, 0.45, 'triangle', 0.25));
    if (podium) for (let i = 0; i < 6; i++) this.boom(0.6 + i * 0.35);
  }
}

export const sfx = new SoundFX();
