/** Generative ambient soundtrack built entirely from WebAudio oscillators and noise (no assets). */
export type Mood = 'hub' | 'a' | 'b';

const CHORDS: Record<Mood, number[][]> = {
  hub: [[50, 57, 62, 64], [47, 54, 59, 62], [45, 52, 57, 64], [48, 55, 62, 67]],
  a: [[50, 57, 60, 64], [46, 53, 57, 62], [43, 50, 55, 58], [45, 52, 57, 60]], // D dorian: cool, mysterious
  b: [[48, 55, 59, 64], [53, 57, 60, 64], [45, 52, 55, 60], [50, 57, 60, 65]], // C lydian: warm, heroic
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  ac: AudioContext | null = null;
  private master!: GainNode;
  private padBus!: GainNode;
  private arpBus!: GainNode;
  private filter!: BiquadFilterNode;
  private reverb!: ConvolverNode;
  private delay!: DelayNode;
  private voices: { osc: OscillatorNode[]; gain: GainNode }[] = [];
  private drone: OscillatorNode | null = null;
  private droneGain!: GainNode;
  private timer = 0;
  private nextNote = 0;
  private chordIdx = 0;
  private chordStart = 0;
  private step = 0;
  mood: Mood = 'hub';
  muted = false;

  /** Must be called from a user gesture in most browsers; safe to call repeatedly. */
  start(): void {
    if (typeof window === 'undefined' || !(window.AudioContext || (window as any).webkitAudioContext)) return;
    if (!this.ac) {
      try {
        this.ac = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return;
      }
      this.build();
    }
    if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
  }

  private build(): void {
    const ac = this.ac!;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master = ac.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(comp).connect(ac.destination);
    // generated impulse response: decaying stereo noise
    const len = ac.sampleRate * 4.5;
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.reverb = ac.createConvolver();
    this.reverb.buffer = ir;
    const wet = ac.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);
    this.filter = ac.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 0.7;
    const lfo = ac.createOscillator();
    const lfoG = ac.createGain();
    lfo.frequency.value = 0.05;
    lfoG.gain.value = 500;
    lfo.connect(lfoG).connect(this.filter.frequency);
    lfo.start();
    this.padBus = ac.createGain();
    this.padBus.gain.value = 0.16;
    this.padBus.connect(this.filter);
    this.filter.connect(this.master);
    this.filter.connect(this.reverb);
    this.delay = ac.createDelay(2);
    this.delay.delayTime.value = 0.375;
    const fb = ac.createGain();
    fb.gain.value = 0.42;
    this.delay.connect(fb).connect(this.delay);
    this.arpBus = ac.createGain();
    this.arpBus.gain.value = 0.09;
    this.arpBus.connect(this.master);
    this.arpBus.connect(this.delay);
    this.delay.connect(this.reverb);
    this.droneGain = ac.createGain();
    this.droneGain.gain.value = 0.11;
    this.droneGain.connect(this.master);
    this.nextNote = ac.currentTime + 0.1;
    this.chordStart = ac.currentTime;
    this.playChord();
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  private playChord(): void {
    const ac = this.ac!;
    const now = ac.currentTime;
    for (const v of this.voices) {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(v.gain.gain.value, now);
      v.gain.gain.linearRampToValueAtTime(0, now + 3);
      v.osc.forEach((o) => o.stop(now + 3.1));
    }
    this.voices = [];
    const chord = CHORDS[this.mood][this.chordIdx % 4];
    for (const m of chord) {
      const g = ac.createGain();
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(0.25, now + 2.5);
      g.connect(this.padBus);
      const osc: OscillatorNode[] = [];
      for (const det of [-7, 6]) {
        const o = ac.createOscillator();
        o.type = this.mood === 'b' ? 'sawtooth' : 'triangle';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(g);
        o.start(now);
        osc.push(o);
      }
      this.voices.push({ osc, gain: g });
    }
    const root = chord[0] - 24;
    if (!this.drone) {
      this.drone = ac.createOscillator();
      this.drone.type = 'sine';
      this.drone.connect(this.droneGain);
      this.drone.start();
    }
    this.drone.frequency.setTargetAtTime(mtof(root), now, 1.5);
  }

  private schedule(): void {
    const ac = this.ac;
    if (!ac) return;
    if (ac.currentTime - this.chordStart > 9.6) {
      this.chordStart = ac.currentTime;
      this.chordIdx++;
      this.playChord();
    }
    const beat = this.mood === 'b' ? 0.25 : 0.375;
    while (this.nextNote < ac.currentTime + 0.3) {
      const chord = CHORDS[this.mood][this.chordIdx % 4];
      const pool = [...chord.map((n) => n + 12), ...chord.map((n) => n + 24)];
      // gentle random walk, sparse rhythm
      this.step = (this.step + 1 + Math.floor(Math.random() * 3)) % pool.length;
      if (Math.random() < (this.mood === 'b' ? 0.7 : 0.5)) this.pluck(mtof(pool[this.step]), this.nextNote);
      this.nextNote += beat;
    }
  }

  private pluck(freq: number, t: number): void {
    const ac = this.ac!;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = this.mood === 'a' ? 'sine' : 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    o.connect(g).connect(this.arpBus);
    o.start(t);
    o.stop(t + 1.5);
  }

  setMood(m: Mood): void {
    if (m === this.mood) return;
    this.mood = m;
    if (this.ac && this.voices.length) {
      this.chordIdx = 0;
      this.chordStart = this.ac.currentTime;
      this.playChord();
    }
  }

  /** Filtered-noise sweep used on level transitions. */
  whoosh(): void {
    const ac = this.ac;
    if (!ac || this.muted) return;
    const len = ac.sampleRate * 1.6;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    const now = ac.currentTime;
    f.frequency.setValueAtTime(200, now);
    f.frequency.exponentialRampToValueAtTime(3000, now + 0.6);
    f.frequency.exponentialRampToValueAtTime(150, now + 1.5);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.25, now + 0.5);
    g.gain.linearRampToValueAtTime(0, now + 1.5);
    src.connect(f).connect(g).connect(this.master);
    g.connect(this.reverb);
    src.start(now);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ac) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ac.currentTime, 0.2);
    return this.muted;
  }

  dispose(): void {
    clearInterval(this.timer);
    this.ac?.close();
  }
}
