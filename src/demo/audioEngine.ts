// Multi-stem skip-cut Web Audio scheduler with 22 ms click-free micro-crossfades & bleep synthesis.
import { AudioDspBus, type AudioFixState, type StemMode } from './audioDsp';
import { mergeSpans, reverseAudioBuffer, subtractSpans, type TimeSpan } from './audioSpans';

export type { AudioFixState, StemMode, TimeSpan };
export { mergeSpans, subtractSpans };

interface ScheduledSlice {
  ctxStart: number;
  ctxEnd: number;
  srcStartMs: number;
  srcEndMs: number;
  rate: number;
}

const CROSSFADE_SEC = 0.022;

export class VasuAudioEngine {
  private ctx: AudioContext | null = null;
  private dsp: AudioDspBus | null = null;
  private voiceBuffer: AudioBuffer | null = null;
  private musicBuffer: AudioBuffer | null = null;
  private voiceRevBuffer: AudioBuffer | null = null;
  private musicRevBuffer: AudioBuffer | null = null;
  private loadPromise: Promise<void> | null = null;

  private activeNodes: AudioNode[] = [];
  private slices: ScheduledSlice[] = [];

  private playing = false;
  private playheadMs = 0;
  private playbackRate = 1.0;
  private stem: StemMode = 'mixed';
  private hearRaw = false;
  private fixes: AudioFixState = { hum: true, rumble: true, oneSided: true, duck: true };

  private readonly durationMs: number;
  private readonly voiceUrl: string;
  private readonly musicUrl: string;
  private readonly speechSpans: [number, number][];
  private cutSpans: TimeSpan[] = [];
  private bleepSpans: TimeSpan[] = [];

  private selectionEndMs: number | null = null;
  private lastSeamFlashMs = -1;
  private rafId: number | null = null;

  public onTick: ((ms: number, playing: boolean, jumpedSeam: boolean) => void) | null = null;
  public onEnded: (() => void) | null = null;

  constructor(opts: {
    durationMs: number;
    voiceUrl: string;
    musicUrl: string;
    speechSpans: [number, number][];
  }) {
    this.durationMs = opts.durationMs;
    this.voiceUrl = opts.voiceUrl;
    this.musicUrl = opts.musicUrl;
    this.speechSpans = opts.speechSpans;
  }

  public isPlaying(): boolean { return this.playing; }
  public getPlayheadMs(): number { return this.playheadMs; }
  public getPlaybackRate(): number { return this.playbackRate; }
  public getStem(): StemMode { return this.stem; }
  public getHearRaw(): boolean { return this.hearRaw; }
  public getFixes(): AudioFixState { return { ...this.fixes }; }

  public async ensureLoaded(): Promise<void> {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.dsp = new AudioDspBus(this.ctx);
      this.syncDsp();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        const [vRes, mRes] = await Promise.all([fetch(this.voiceUrl), fetch(this.musicUrl)]);
        const [vArr, mArr] = await Promise.all([vRes.arrayBuffer(), mRes.arrayBuffer()]);
        if (!this.ctx) return;
        const [vBuf, mBuf] = await Promise.all([
          this.ctx.decodeAudioData(vArr),
          this.ctx.decodeAudioData(mArr),
        ]);
        this.voiceBuffer = vBuf;
        this.musicBuffer = mBuf;
      })();
    }
    await this.loadPromise;
  }

  private syncDsp(): void {
    this.dsp?.apply({
      playing: this.playing,
      hearRaw: this.hearRaw,
      stem: this.stem,
      fixes: this.fixes,
      playheadMs: this.playheadMs,
      speechSpans: this.speechSpans,
    });
  }

  public setEdits(cuts: TimeSpan[], bleeps: TimeSpan[]): void {
    this.cutSpans = mergeSpans(cuts);
    this.bleepSpans = mergeSpans(bleeps);
    if (this.playing && this.selectionEndMs === null) {
      void this.play(this.playheadMs);
    }
  }

  public setFixes(next: Partial<AudioFixState>): void {
    this.fixes = { ...this.fixes, ...next };
    this.syncDsp();
  }

  public setStem(stem: StemMode): void {
    this.stem = stem;
    this.syncDsp();
  }

  public setHearRaw(raw: boolean): void {
    if (this.hearRaw === raw) return;
    this.hearRaw = raw;
    this.syncDsp();
    if (this.playing && this.selectionEndMs === null) {
      void this.play(this.playheadMs);
    }
  }

  public seek(ms: number): void {
    const clamped = Math.max(0, Math.min(this.durationMs, ms));
    this.playheadMs = clamped;
    this.selectionEndMs = null;
    if (this.playing) {
      void this.play(clamped);
    } else {
      this.onTick?.(this.playheadMs, false, false);
    }
  }

  public async shuttleForward(): Promise<void> {
    if (!this.playing || this.playbackRate < 0) this.playbackRate = 1.0;
    else if (this.playbackRate < 1.25) this.playbackRate = 1.5;
    else this.playbackRate = 2.0;
    await this.play(this.playheadMs);
  }

  public async shuttleReverse(): Promise<void> {
    if (!this.playing || this.playbackRate > 0) this.playbackRate = -1.0;
    else if (this.playbackRate > -1.25) this.playbackRate = -1.5;
    else this.playbackRate = -2.0;
    await this.play(this.playheadMs);
  }

  public stop(): void {
    this.stopSources();
    this.playing = false;
    this.playbackRate = 1.0;
    this.selectionEndMs = null;
    this.syncDsp();
    this.stopRaf();
    this.onTick?.(this.playheadMs, false, false);
  }

  public async togglePlay(): Promise<void> {
    if (this.playing) {
      this.stop();
    } else {
      const start = this.playheadMs >= this.durationMs - 80 ? 0 : this.playheadMs;
      this.playbackRate = 1.0;
      await this.play(start);
    }
  }

  public async playRange(startMs: number, endMs: number): Promise<void> {
    await this.ensureLoaded();
    if (!this.ctx || !this.voiceBuffer || !this.musicBuffer) return;
    this.stopSources();
    this.playbackRate = 1.0;
    const s = Math.max(0, Math.min(this.durationMs, startMs));
    const e = Math.max(s + 80, Math.min(this.durationMs, endMs));
    this.playheadMs = s;
    this.selectionEndMs = e;
    this.playing = true;
    this.scheduleRanges([{ startMs: s, endMs: e }], 1.0, false);
    this.syncDsp();
    this.startRaf();
  }

  public async play(fromMs?: number): Promise<void> {
    await this.ensureLoaded();
    if (!this.ctx || !this.voiceBuffer || !this.musicBuffer) return;
    this.stopSources();
    this.selectionEndMs = null;

    const startMs = fromMs !== undefined ? Math.max(0, Math.min(this.durationMs, fromMs)) : this.playheadMs;
    const allKeeps = subtractSpans(this.durationMs, this.hearRaw ? [] : this.cutSpans);
    if (allKeeps.length === 0) {
      this.playing = false;
      this.onTick?.(this.playheadMs, false, false);
      return;
    }

    let ranges: TimeSpan[] = [];
    if (this.playbackRate >= 0) {
      for (const k of allKeeps) {
        if (k.endMs <= startMs + 10) continue;
        ranges.push({ startMs: Math.max(k.startMs, startMs), endMs: k.endMs });
      }
      if (ranges.length === 0) ranges = allKeeps;
      this.playheadMs = ranges[0].startMs;
    } else {
      if (!this.voiceRevBuffer) {
        this.voiceRevBuffer = reverseAudioBuffer(this.ctx, this.voiceBuffer);
        this.musicRevBuffer = reverseAudioBuffer(this.ctx, this.musicBuffer);
      }
      for (let i = allKeeps.length - 1; i >= 0; i--) {
        const k = allKeeps[i];
        if (k.startMs >= startMs - 10) continue;
        ranges.push({ startMs: k.startMs, endMs: Math.min(k.endMs, startMs) });
      }
      if (ranges.length === 0) {
        this.stop();
        return;
      }
      this.playheadMs = ranges[0].endMs;
    }

    this.playing = true;
    this.scheduleRanges(ranges, this.playbackRate, !this.hearRaw);
    this.syncDsp();
    this.startRaf();
  }

  private scheduleRanges(ranges: TimeSpan[], rate: number, applyBleeps: boolean): void {
    if (!this.ctx || !this.dsp || !this.voiceBuffer || !this.musicBuffer) return;
    const ctx = this.ctx;
    const absRate = Math.abs(rate);
    const reverse = rate < 0;
    const vBuf = reverse ? this.voiceRevBuffer! : this.voiceBuffer;
    const mBuf = reverse ? this.musicRevBuffer! : this.musicBuffer;

    let cursorCtx = ctx.currentTime + 0.02;
    this.slices = [];

    for (const r of ranges) {
      const srcDurSec = (r.endMs - r.startMs) / 1000;
      if (srcDurSec <= 0.01) continue;
      const playDurSec = srcDurSec / absRate;
      const fade = Math.min(CROSSFADE_SEC, playDurSec * 0.25);
      const offsetSec = reverse
        ? Math.max(0, vBuf.duration - r.endMs / 1000)
        : Math.max(0, r.startMs / 1000);

      const vSrc = ctx.createBufferSource();
      vSrc.buffer = vBuf;
      vSrc.playbackRate.value = absRate;
      const vEnv = ctx.createGain();
      vEnv.gain.setValueAtTime(0.0001, cursorCtx);
      vEnv.gain.linearRampToValueAtTime(1.0, cursorCtx + fade);
      vEnv.gain.setValueAtTime(1.0, Math.max(cursorCtx + fade, cursorCtx + playDurSec - fade));
      vEnv.gain.linearRampToValueAtTime(0.0001, cursorCtx + playDurSec);

      if (applyBleeps && !reverse) {
        this.scheduleBleepsForRange(r, cursorCtx, absRate, vEnv);
      }

      vSrc.connect(vEnv);
      vEnv.connect(this.dsp.voiceInput);
      vSrc.start(cursorCtx, offsetSec, srcDurSec);
      this.activeNodes.push(vSrc, vEnv);

      const mSrc = ctx.createBufferSource();
      mSrc.buffer = mBuf;
      mSrc.playbackRate.value = absRate;
      const mEnv = ctx.createGain();
      mEnv.gain.setValueAtTime(0.0001, cursorCtx);
      mEnv.gain.linearRampToValueAtTime(1.0, cursorCtx + fade);
      mEnv.gain.setValueAtTime(1.0, Math.max(cursorCtx + fade, cursorCtx + playDurSec - fade));
      mEnv.gain.linearRampToValueAtTime(0.0001, cursorCtx + playDurSec);
      mSrc.connect(mEnv);
      mEnv.connect(this.dsp.musicInput);
      mSrc.start(cursorCtx, Math.min(offsetSec, Math.max(0, mBuf.duration - 0.05)), srcDurSec);
      this.activeNodes.push(mSrc, mEnv);

      this.slices.push({ ctxStart: cursorCtx, ctxEnd: cursorCtx + playDurSec, srcStartMs: r.startMs, srcEndMs: r.endMs, rate });
      cursorCtx += Math.max(0.01, playDurSec - fade * 0.75);
    }
  }

  private scheduleBleepsForRange(r: TimeSpan, cursorCtx: number, absRate: number, vEnv: GainNode): void {
    if (!this.ctx || !this.dsp) return;
    for (const b of this.bleepSpans) {
      const ovStart = Math.max(r.startMs, b.startMs);
      const ovEnd = Math.min(r.endMs, b.endMs);
      if (ovEnd <= ovStart + 20) continue;
      const tStart = cursorCtx + (ovStart - r.startMs) / 1000 / absRate;
      const tEnd = cursorCtx + (ovEnd - r.startMs) / 1000 / absRate;
      vEnv.gain.setValueAtTime(1.0, Math.max(cursorCtx, tStart - 0.01));
      vEnv.gain.linearRampToValueAtTime(0.0, tStart + 0.006);
      vEnv.gain.setValueAtTime(0.0, Math.max(tStart + 0.006, tEnd - 0.008));
      vEnv.gain.linearRampToValueAtTime(1.0, tEnd + 0.008);

      const osc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      bGain.gain.setValueAtTime(0.0001, tStart);
      bGain.gain.linearRampToValueAtTime(0.22, tStart + 0.012);
      bGain.gain.setValueAtTime(0.22, Math.max(tStart + 0.012, tEnd - 0.012));
      bGain.gain.linearRampToValueAtTime(0.0001, tEnd);
      osc.connect(bGain);
      bGain.connect(this.dsp.voiceMaster);
      osc.start(tStart);
      osc.stop(tEnd + 0.02);
      this.activeNodes.push(osc, bGain);
    }
  }

  private stopSources(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore stopped nodes
      }
    }
    this.activeNodes = [];
    this.slices = [];
  }

  private startRaf(): void {
    this.stopRaf();
    const tick = (): void => {
      if (!this.playing || !this.ctx || this.slices.length === 0) return;
      const now = this.ctx.currentTime;
      const last = this.slices[this.slices.length - 1];
      if (now >= last.ctxEnd) {
        this.playheadMs = last.rate >= 0 ? last.srcEndMs : last.srcStartMs;
        this.stop();
        this.onEnded?.();
        return;
      }

      let jumpedSeam = false;
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        if (now >= s.ctxStart && now <= s.ctxEnd) {
          const frac = Math.min(1, Math.max(0, (now - s.ctxStart) / Math.max(0.001, s.ctxEnd - s.ctxStart)));
          const prev = this.playheadMs;
          this.playheadMs = s.rate >= 0
            ? s.srcStartMs + frac * (s.srcEndMs - s.srcStartMs)
            : s.srcEndMs - frac * (s.srcEndMs - s.srcStartMs);
          if (i > 0 && Math.abs(this.playheadMs - prev) > 120 && Math.abs(s.srcStartMs - this.lastSeamFlashMs) > 80) {
            jumpedSeam = true;
            this.lastSeamFlashMs = s.srcStartMs;
          }
          break;
        }
      }

      this.dsp?.updateDuck(this.playheadMs, this.hearRaw, this.stem, this.fixes, this.speechSpans);
      this.onTick?.(this.playheadMs, true, jumpedSeam);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
