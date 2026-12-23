import type { DspSettings } from "../types/ymusic";

export type DspSourceMode = "idle" | "preview" | "file";

/**
 * Generates an FFmpeg `-af` audio filter chain matching the 6 DSP channels.
 * Used in EqualizerModal so users can copy the filter string for local FFmpeg processing.
 */
export function buildFfmpegDspFilter(dsp: DspSettings): string {
  if (!dsp.enabled) return "";
  const filters: string[] = [];

  if (dsp.bass > 0) {
    const gainDb = ((dsp.bass / 100) * 14).toFixed(1);
    filters.push(`equalizer=f=80:width_type=o:width=1.2:g=${gainDb}`);
  }
  if (dsp.clarity > 0) {
    const gainDb = ((dsp.clarity / 100) * 12).toFixed(1);
    filters.push(`treble=g=${gainDb}:f=6000`);
  }
  if (dsp.ambience > 0) {
    const decay = Math.min(0.65, 0.15 + (dsp.ambience / 100) * 0.45).toFixed(2);
    filters.push(`aecho=0.8:0.88:60|120:${decay}|${(Number(decay) * 0.6).toFixed(2)}`);
  }
  if (dsp.surround > 0) {
    const m = (1 + (dsp.surround / 100) * 1.4).toFixed(2);
    filters.push(`extrastereo=m=${m}`);
  }
  if (dsp.stereo > 0) {
    const hz = (0.12 + (dsp.stereo / 100) * 0.35).toFixed(2);
    const amt = Math.min(1, 0.25 + (dsp.stereo / 100) * 0.75).toFixed(2);
    filters.push(`apulsator=mode=sine:hz=${hz}:amount=${amt}`);
  }
  if (dsp.dynamic > 0) {
    const threshold = Math.max(0.15, 0.6 - (dsp.dynamic / 100) * 0.35).toFixed(2);
    const ratio = (1.5 + (dsp.dynamic / 100) * 4.5).toFixed(1);
    filters.push(`acompressor=threshold=${threshold}:ratio=${ratio}:attack=20:release=180`);
  }

  return filters.join(",");
}

/**
 * Real-time 6-channel Web Audio API DSP engine.
 * Processes either:
 *  - Built-in musical preview loop (synthesized warm chords + bass + pulse)
 *  - User-selected local audio file (MP3, WAV, M4A, OGG, FLAC, etc.)
 */
export class DspAudioEngine {
  private ctx: AudioContext | null = null;
  private inputBus: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private clarityFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGain: GainNode | null = null;
  private dryDelayGain: GainNode | null = null;
  private wetDelayGain: GainNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private feedbackLeft: GainNode | null = null;
  private feedbackRight: GainNode | null = null;
  private sideGain: GainNode | null = null;
  private midGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private panLfo: OscillatorNode | null = null;
  private panLfoGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private objectUrl: string | null = null;
  private previewTimer: number | null = null;
  private previewStep = 0;

  private mode: DspSourceMode = "idle";
  private lastDsp: DspSettings | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  private ensureGraph(): AudioContext {
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Input bus -> Bass (80Hz lowshelf) -> Clarity (6kHz highshelf) -> Compressor -> Makeup
    const inputBus = ctx.createGain();
    inputBus.gain.value = 0.85;

    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = "lowshelf";
    bassFilter.frequency.value = 80;
    bassFilter.Q.value = 0.7;

    const clarityFilter = ctx.createBiquadFilter();
    clarityFilter.type = "highshelf";
    clarityFilter.frequency.value = 6000;
    clarityFilter.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.attack.value = 0.015;
    compressor.release.value = 0.18;
    compressor.knee.value = 18;

    const makeupGain = ctx.createGain();
    makeupGain.gain.value = 1.0;

    // Ambience (stereo slap/echo)
    const dryDelayGain = ctx.createGain();
    const wetDelayGain = ctx.createGain();
    const delayLeft = ctx.createDelay(0.6);
    const delayRight = ctx.createDelay(0.6);
    delayLeft.delayTime.value = 0.14;
    delayRight.delayTime.value = 0.21;
    const feedbackLeft = ctx.createGain();
    const feedbackRight = ctx.createGain();
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = "lowpass";
    echoFilter.frequency.value = 3200;
    const delayMerge = ctx.createChannelMerger(2);
    const echoSum = ctx.createGain();

    // Surround (Mid/Side stereo widener)
    const splitter = ctx.createChannelSplitter(2);
    const midSum = ctx.createGain();
    const midGain = ctx.createGain();
    const sidePos = ctx.createGain();
    const sideNeg = ctx.createGain();
    sideNeg.gain.value = -1;
    const sideGain = ctx.createGain();
    const sideInvOut = ctx.createGain();
    sideInvOut.gain.value = -1;
    const msMerger = ctx.createChannelMerger(2);

    // Stereo Motion (LFO Auto-Panner)
    const panner = ctx.createStereoPanner();
    const panLfo = ctx.createOscillator();
    panLfo.type = "sine";
    panLfo.frequency.value = 0.25;
    const panLfoGain = ctx.createGain();
    panLfoGain.gain.value = 0;
    panLfo.connect(panLfoGain);
    panLfoGain.connect(panner.pan);
    panLfo.start();

    // Master + Analyser
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Wire serial chain
    inputBus.connect(bassFilter);
    bassFilter.connect(clarityFilter);
    clarityFilter.connect(compressor);
    compressor.connect(makeupGain);

    // Dry + stereo echo ambience
    makeupGain.connect(dryDelayGain);
    dryDelayGain.connect(echoSum);

    makeupGain.connect(echoFilter);
    echoFilter.connect(delayLeft);
    echoFilter.connect(delayRight);
    delayLeft.connect(feedbackLeft);
    feedbackLeft.connect(delayRight);
    delayRight.connect(feedbackRight);
    feedbackRight.connect(delayLeft);
    delayLeft.connect(delayMerge, 0, 0);
    delayRight.connect(delayMerge, 0, 1);
    delayMerge.connect(wetDelayGain);
    wetDelayGain.connect(echoSum);

    // Mid/Side widener
    echoSum.connect(splitter);
    // Mid = 0.5*(L+R)
    splitter.connect(midSum, 0);
    splitter.connect(midSum, 1);
    midSum.gain.value = 0.5;
    midSum.connect(midGain);
    // Side = 0.5*(L-R)
    splitter.connect(sidePos, 0);
    splitter.connect(sideNeg, 1);
    sidePos.gain.value = 0.5;
    sideNeg.gain.value = -0.5;
    sidePos.connect(sideGain);
    sideNeg.connect(sideGain);
    sideGain.connect(sideInvOut);
    // Out L = Mid + Side, Out R = Mid - Side
    midGain.connect(msMerger, 0, 0);
    sideGain.connect(msMerger, 0, 0);
    midGain.connect(msMerger, 0, 1);
    sideInvOut.connect(msMerger, 0, 1);

    // Stereo motion -> Master -> Analyser -> Destination
    msMerger.connect(panner);
    panner.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.inputBus = inputBus;
    this.bassFilter = bassFilter;
    this.clarityFilter = clarityFilter;
    this.compressor = compressor;
    this.makeupGain = makeupGain;
    this.dryDelayGain = dryDelayGain;
    this.wetDelayGain = wetDelayGain;
    this.delayLeft = delayLeft;
    this.delayRight = delayRight;
    this.feedbackLeft = feedbackLeft;
    this.feedbackRight = feedbackRight;
    this.sideGain = sideGain;
    this.midGain = midGain;
    this.panner = panner;
    this.panLfo = panLfo;
    this.panLfoGain = panLfoGain;
    this.masterGain = masterGain;
    this.analyser = analyser;

    if (this.lastDsp) {
      this.applyDsp(this.lastDsp);
    }

    return ctx;
  }

  public applyDsp(dsp: DspSettings): void {
    this.lastDsp = dsp;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tau = 0.04;

    if (!dsp.enabled) {
      this.bassFilter?.gain.setTargetAtTime(0, now, tau);
      this.clarityFilter?.gain.setTargetAtTime(0, now, tau);
      this.compressor?.threshold.setTargetAtTime(0, now, tau);
      this.compressor?.ratio.setTargetAtTime(1, now, tau);
      this.makeupGain?.gain.setTargetAtTime(1.0, now, tau);
      this.dryDelayGain?.gain.setTargetAtTime(1.0, now, tau);
      this.wetDelayGain?.gain.setTargetAtTime(0, now, tau);
      this.feedbackLeft?.gain.setTargetAtTime(0, now, tau);
      this.feedbackRight?.gain.setTargetAtTime(0, now, tau);
      this.midGain?.gain.setTargetAtTime(1.0, now, tau);
      this.sideGain?.gain.setTargetAtTime(1.0, now, tau);
      this.panLfoGain?.gain.setTargetAtTime(0, now, tau);
      this.panner?.pan.setTargetAtTime(0, now, tau);
      return;
    }

    const bassDb = (dsp.bass / 100) * 14;
    const clarityDb = (dsp.clarity / 100) * 12;
    const amb = dsp.ambience / 100;
    const sur = dsp.surround / 100;
    const ste = dsp.stereo / 100;
    const dyn = dsp.dynamic / 100;

    this.bassFilter?.gain.setTargetAtTime(bassDb, now, tau);
    this.clarityFilter?.gain.setTargetAtTime(clarityDb, now, tau);

    this.compressor?.threshold.setTargetAtTime(-8 - dyn * 24, now, tau);
    this.compressor?.ratio.setTargetAtTime(1 + dyn * 5, now, tau);
    this.makeupGain?.gain.setTargetAtTime(1 + dyn * 0.25, now, tau);

    this.dryDelayGain?.gain.setTargetAtTime(1.0, now, tau);
    this.wetDelayGain?.gain.setTargetAtTime(amb * 0.55, now, tau);
    this.feedbackLeft?.gain.setTargetAtTime(amb * 0.36, now, tau);
    this.feedbackRight?.gain.setTargetAtTime(amb * 0.32, now, tau);

    // Mid/Side widener: at 0% normal stereo (mid=1, side=1); at 100% wide 3D stage (mid=0.92, side=2.2)
    this.midGain?.gain.setTargetAtTime(1 - sur * 0.08, now, tau);
    this.sideGain?.gain.setTargetAtTime(1 + sur * 1.2, now, tau);

    // Auto-panning stereo motion
    this.panLfo?.frequency.setTargetAtTime(0.18 + ste * 0.55, now, tau);
    this.panLfoGain?.gain.setTargetAtTime(ste * 0.72, now, tau);
  }

  public getMode(): DspSourceMode {
    return this.mode;
  }

  /** Returns 6 normalized energy bands [0..100] matching the 6 equalizer bars. */
  public getBandLevels(): number[] {
    if (!this.analyser || this.mode === "idle") return [0, 0, 0, 0, 0, 0];
    this.analyser.getByteFrequencyData(this.freqBuf);
    const len = this.freqBuf.length;
    const ranges: Array<[number, number]> = [
      [Math.floor(len * 0.45), Math.floor(len * 0.85)], // clarity / treble
      [Math.floor(len * 0.25), Math.floor(len * 0.48)], // ambience / upper mid
      [Math.floor(len * 0.16), Math.floor(len * 0.34)], // surround / mid
      [Math.floor(len * 0.1), Math.floor(len * 0.24)], // stereo motion
      [Math.floor(len * 0.04), Math.floor(len * 0.14)], // dynamic punch
      [0, Math.max(3, Math.floor(len * 0.08))], // sub-bass
    ];
    return ranges.map(([start, end]) => {
      let sum = 0;
      let count = 0;
      for (let i = start; i < end && i < len; i++) {
        sum += this.freqBuf[i];
        count++;
      }
      return count > 0 ? Math.min(100, Math.round((sum / count / 255) * 125)) : 0;
    });
  }

  public async startPreview(dsp: DspSettings): Promise<void> {
    this.stop();
    const ctx = this.ensureGraph();
    if (ctx.state === "suspended") await ctx.resume();
    this.applyDsp(dsp);
    this.mode = "preview";
    this.previewStep = 0;

    // Gentle acoustic-ish chord + bass + crisp hat groove so all 6 DSP channels are clearly audible
    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
      [164.81, 196.0, 246.94, 329.63], // Em7
    ];
    const bassNotes = [55.0, 43.65, 49.0, 41.2];

    const triggerStep = () => {
      if (!this.ctx || !this.inputBus || this.mode !== "preview") return;
      const now = this.ctx.currentTime;
      const bar = Math.floor(this.previewStep / 4) % chords.length;
      const beat = this.previewStep % 4;
      this.previewStep++;

      // Kick + sub-bass hit on beats 0 and 2 (tests Bass Boost & Dynamic)
      if (beat === 0 || beat === 2) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(110, now);
        kick.frequency.exponentialRampToValueAtTime(bassNotes[bar], now + 0.14);
        kGain.gain.setValueAtTime(0.45, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        kick.connect(kGain);
        kGain.connect(this.inputBus);
        kick.start(now);
        kick.stop(now + 0.44);
      }

      // Warm stereo pad chord on beat 0 (tests Ambience, Surround, Stereo Motion)
      if (beat === 0) {
        chords[bar].forEach((freq, idx) => {
          if (!this.ctx || !this.inputBus) return;
          const osc = this.ctx.createOscillator();
          const f = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          const pan = this.ctx.createStereoPanner();
          osc.type = idx % 2 === 0 ? "triangle" : "sawtooth";
          osc.frequency.setValueAtTime(freq, now);
          f.type = "lowpass";
          f.frequency.setValueAtTime(2200, now);
          pan.pan.value = idx % 2 === 0 ? -0.45 : 0.45;
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.065, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
          osc.connect(f);
          f.connect(g);
          g.connect(pan);
          pan.connect(this.inputBus);
          osc.start(now);
          osc.stop(now + 1.5);
        });
      }

      // Crisp hi-hat tick on every beat (tests Clarity 6kHz treble & Echo)
      const bufSize = Math.floor(this.ctx.sampleRate * 0.045);
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 5500;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(beat % 2 === 1 ? 0.14 : 0.06, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.inputBus);
      noise.start(now);
    };

    triggerStep();
    this.previewTimer = window.setInterval(triggerStep, 390);
  }

  public async playFile(file: File, dsp: DspSettings, onEnded?: () => void): Promise<void> {
    this.stop();
    const ctx = this.ensureGraph();
    if (ctx.state === "suspended") await ctx.resume();
    this.applyDsp(dsp);

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = "anonymous";
      this.mediaSource = ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.inputBus!);
    }

    this.objectUrl = URL.createObjectURL(file);
    this.audioEl.src = this.objectUrl;
    this.audioEl.loop = false;
    this.audioEl.onended = () => {
      this.mode = "idle";
      onEnded?.();
    };
    this.mode = "file";
    await this.audioEl.play();
  }

  public stop(): void {
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    this.mode = "idle";
  }

  public dispose(): void {
    this.stop();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    try {
      this.panLfo?.stop();
    } catch {
      // ignore
    }
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.audioEl = null;
    this.mediaSource = null;
  }
}
