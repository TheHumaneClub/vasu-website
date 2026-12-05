// Ultra-clean borderless Vasu waveform canvas harmonized with crisp cool spatial typography.
import type { TimeSpan } from './audioSpans';

export interface WaveformRenderState {
  durationMs: number;
  scaleDurationMs?: number;
  playheadMs: number;
  peaks: number[];
  bodies: number[];
  cutSpans: TimeSpan[];
  bleepSpans: TimeSpan[];
  seamMarksMs: number[];
  active: boolean;
  dark: boolean;
}

export interface WaveformCallbacks {
  onSeek: (ms: number) => void;
}

export class WaveformTimeline {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: WaveformCallbacks;
  private state: WaveformRenderState;

  constructor(canvas: HTMLCanvasElement, initialState: WaveformRenderState, callbacks: WaveformCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.state = initialState;
    this.callbacks = callbacks;

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.state.durationMs <= 0) return;
      const rect = this.canvas.getBoundingClientRect();
      const refDur = Math.max(this.state.durationMs, this.state.scaleDurationMs ?? this.state.durationMs);
      const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
      this.callbacks.onSeek(Math.min(this.state.durationMs, frac * refDur));
    });

    this.resize();
  }

  public update(patch: Partial<WaveformRenderState>): void {
    Object.assign(this.state, patch);
    this.render();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(32, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  public render(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    const s = this.state;
    const dark = s.dark;
    const padY = 6;
    const waveH = h - padY * 2;
    const midY = h / 2;

    ctx.clearRect(0, 0, w, h);
    if (s.durationMs <= 0) return;

    const refDur = Math.max(s.durationMs, s.scaleDurationMs ?? s.durationMs);
    const activeW = Math.max(12, (s.durationMs / refDur) * w);

    // Centered symmetrical modern waveform bars
    const n = s.peaks.length;
    if (n > 0) {
      const targetBars = Math.max(28, Math.min(n, Math.floor(activeW / 3.4)));
      const pitch = activeW / targetBars;
      const barW = Math.max(1.5, Math.min(2.4, pitch - 1.2));
      for (let i = 0; i < targetBars; i++) {
        const srcIdx = Math.min(n - 1, Math.floor((i / targetBars) * n));
        const barMs = ((i + 0.5) / targetBars) * s.durationMs;
        const x = i * pitch;
        const inCut = s.cutSpans.some((c) => barMs >= c.startMs && barMs <= c.endMs);
        const amp = Math.max(0.08, s.peaks[srcIdx] * 0.88);
        const barH = Math.max(3, amp * waveH);

        if (inCut) {
          ctx.fillStyle = dark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(148, 163, 184, 0.34)';
        } else {
          ctx.fillStyle = dark ? 'rgba(203, 213, 225, 0.72)' : 'rgba(15, 23, 42, 0.52)';
        }
        ctx.beginPath();
        ctx.roundRect(x, midY - barH / 2, barW, barH, 1.5);
        ctx.fill();
      }
    }

    // Playhead indicator
    const playPx = Math.min(activeW - 1, Math.max(1, (s.playheadMs / refDur) * w));
    ctx.fillStyle = s.active ? '#0071E3' : (dark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.22)');
    ctx.beginPath();
    ctx.roundRect(playPx - 1, 2, 2, h - 4, 1);
    ctx.fill();
  }
}
