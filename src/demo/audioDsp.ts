// Live non-destructive DSP graph: hum, wind rumble, one-sided lav centering, and auto-ducking.

export type StemMode = 'mixed' | 'voice' | 'music';

export interface AudioFixState {
  hum: boolean;
  rumble: boolean;
  oneSided: boolean;
  duck: boolean;
}

export class AudioDspBus {
  public readonly voiceInput: GainNode;
  public readonly voiceMaster: GainNode;
  public readonly musicInput: GainNode;

  private readonly ctx: AudioContext;
  private readonly voiceHpf: BiquadFilterNode;
  private readonly voicePanner: StereoPannerNode;
  private readonly musicDuck: GainNode;
  private readonly musicMaster: GainNode;
  private readonly defectGain: GainNode;
  private readonly humGain: GainNode;
  private readonly rumbleGain: GainNode;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;

    const masterLim = ctx.createDynamicsCompressor();
    masterLim.threshold.value = -3.0;
    masterLim.knee.value = 6;
    masterLim.ratio.value = 8;
    masterLim.attack.value = 0.003;
    masterLim.release.value = 0.09;
    masterLim.connect(ctx.destination);

    this.voiceInput = ctx.createGain();
    this.voiceHpf = ctx.createBiquadFilter();
    this.voiceHpf.type = 'highpass';
    this.voiceHpf.frequency.value = 85;
    this.voiceHpf.Q.value = 0.707;
    this.voicePanner = ctx.createStereoPanner();
    this.voiceMaster = ctx.createGain();

    this.voiceInput.connect(this.voiceHpf);
    this.voiceHpf.connect(this.voicePanner);
    this.voicePanner.connect(this.voiceMaster);
    this.voiceMaster.connect(masterLim);

    this.musicInput = ctx.createGain();
    this.musicDuck = ctx.createGain();
    this.musicMaster = ctx.createGain();
    this.musicInput.connect(this.musicDuck);
    this.musicDuck.connect(this.musicMaster);
    this.musicMaster.connect(masterLim);

    this.defectGain = ctx.createGain();
    this.defectGain.gain.value = 0;
    this.defectGain.connect(this.voicePanner);

    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.humGain.connect(this.defectGain);

    for (const [freq, amp] of [[60, 0.55], [120, 0.28], [180, 0.14]] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.value = amp;
      osc.connect(g);
      g.connect(this.humGain);
      osc.start();
    }

    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    const noiseLen = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.5;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 92;
    lpf.Q.value = 1.2;
    noiseSrc.connect(lpf);
    lpf.connect(this.rumbleGain);
    this.rumbleGain.connect(this.defectGain);
    noiseSrc.start();
  }

  public apply(opts: {
    playing: boolean;
    hearRaw: boolean;
    stem: StemMode;
    fixes: AudioFixState;
    playheadMs: number;
    speechSpans: [number, number][];
  }): void {
    const now = this.ctx.currentTime;
    const eff = opts.hearRaw
      ? { hum: false, rumble: false, oneSided: false, duck: false }
      : opts.fixes;

    this.voicePanner.pan.setTargetAtTime(eff.oneSided ? 0.0 : -0.82, now, 0.025);
    this.voiceHpf.frequency.setTargetAtTime(eff.rumble ? 85 : 18, now, 0.025);

    const voiceActive = opts.playing && opts.stem !== 'music';
    this.defectGain.gain.setTargetAtTime(voiceActive ? 1.0 : 0.0, now, 0.03);
    this.humGain.gain.setTargetAtTime(eff.hum ? 0.0 : 0.068, now, 0.03);
    this.rumbleGain.gain.setTargetAtTime(eff.rumble ? 0.0 : 0.28, now, 0.03);

    this.voiceMaster.gain.setTargetAtTime(opts.stem === 'music' ? 0.0 : 1.0, now, 0.03);
    this.musicMaster.gain.setTargetAtTime(opts.stem === 'voice' ? 0.0 : 1.0, now, 0.03);

    this.updateDuck(opts.playheadMs, opts.hearRaw, opts.stem, opts.fixes, opts.speechSpans);
  }

  public updateDuck(
    ms: number,
    hearRaw: boolean,
    stem: StemMode,
    fixes: AudioFixState,
    speechSpans: [number, number][]
  ): void {
    const now = this.ctx.currentTime;
    const duckActive = !hearRaw && fixes.duck && stem === 'mixed';
    if (!duckActive) {
      this.musicDuck.gain.setTargetAtTime(0.76, now, 0.05);
      return;
    }
    const speaking = speechSpans.some(([s, e]) => ms >= s - 80 && ms <= e + 140);
    this.musicDuck.gain.setTargetAtTime(speaking ? 0.16 : 0.72, now, speaking ? 0.045 : 0.14);
  }
}
