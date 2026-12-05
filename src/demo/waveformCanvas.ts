// High-DPI Vasu waveform canvas with proportional scale support so Box 3 visibly shrinks on Enhance!
import type { TimeSpan } from './audioSpans';

export interface WaveformRenderState {
  durationMs: number;
  scaleDurationMs?: number; // Full reference duration so Box 3's shorter wave visibly contracts!
  playheadMs: number;
  peaks: number[];
  bodies: number[];
  cutSpans: TimeSpan[];
  bleepSpans: TimeSpan[];
  seamMarksMs: number[];
  active: boolean;
  dark: boolean;
  placeholder?: boolean;
}

export interface WaveformCallbacks {
  onSeek: (ms: number) => void;
}

function fmtShort(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${m}:${String(rem).padStart(2, '0')}`;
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
      if (e.button !== 0 || this.state.placeholder || this.state.durationMs <= 0) return;
      const rect = this.canvas.getBoundingClientRect();
      const refDur = Math.max(this.state.durationMs, this.state.scaleDurationMs ?? this.state.durationMs);
      const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const clickedMs = Math.min(this.state.durationMs, frac * refDur);
      this.callbacks.onSeek(clickedMs);
    });

    this.resize();
  }

  public update(patch: Partial<WaveformRenderState>): void {
    Object.assign(this.state, patch);
    this.render();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(180, Math.floor(rect.width));
    const h = Math.max(60, Math.floor(rect.height));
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
    const rulerH = 18;
    const waveTop = rulerH + 5;
    const waveH = h - waveTop - 6;
    const baselineY = waveTop + waveH;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = dark ? '#14171D' : '#FFFEFB';
    ctx.fillRect(0, 0, w, h);

    if (s.placeholder || s.durationMs <= 0) {
      const n = 56;
      const pitch = w / n;
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,21,19,0.07)';
      for (let i = 0; i < n; i++) {
        const fake = 0.14 + 0.36 * Math.abs(Math.sin(i * 0.43) * Math.cos(i * 0.19));
        const bh = Math.max(3, fake * waveH);
        ctx.fillRect(i * pitch, baselineY - bh, Math.max(1.5, pitch - 2), bh);
      }
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.09)' : '#EAE5DC';
      ctx.fillRect(0, rulerH, w, 1);
      ctx.fillRect(0, baselineY, w, 1);
      return;
    }

    const refDur = Math.max(s.durationMs, s.scaleDurationMs ?? s.durationMs);
    const activeW = Math.max(12, (s.durationMs / refDur) * w);

    // Subtle trimmed-off saved zone on the right when Box 3 is shorter than Box 1!
    if (activeW < w - 6) {
      ctx.fillStyle = dark ? 'rgba(56, 120, 76, 0.08)' : 'rgba(56, 120, 76, 0.06)';
      ctx.fillRect(activeW, rulerH + 1, w - activeW, h - rulerH - 1);

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = dark ? 'rgba(74, 222, 128, 0.35)' : 'rgba(56, 120, 76, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(activeW + 0.5, rulerH + 1);
      ctx.lineTo(activeW + 0.5, h);
      ctx.stroke();
      ctx.restore();

      const savedPct = Math.max(1, Math.round(((refDur - s.durationMs) / refDur) * 100));
      const savedSec = Math.max(1, Math.round((refDur - s.durationMs) / 1000));
      if (w - activeW > 52) {
        const cx = activeW + (w - activeW) / 2;
        const cy = waveTop + waveH / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 12px "IBM Plex Mono", monospace';
        ctx.fillStyle = dark ? '#86EFAC' : '#245634';
        ctx.fillText(`${savedPct}%`, cx, cy - 6);
        ctx.font = '600 9.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = dark ? 'rgba(134, 239, 172, 0.8)' : 'rgba(36, 86, 52, 0.78)';
        ctx.fillText(`−${savedSec}s`, cx, cy + 7);
        ctx.textAlign = 'left';
      }
    }

    // Playhead pill bounds
    const playPx = Math.min(activeW - 1, Math.max(1, (s.playheadMs / refDur) * w));
    const pillLabel = fmtShort(s.playheadMs);
    ctx.font = '700 10px "IBM Plex Mono", monospace';
    const pillW = ctx.measureText(pillLabel).width + 10;
    const pillX = Math.min(w - pillW - 2, Math.max(2, playPx - pillW / 2));

    // Minimal ruler (start + end time)
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.fillStyle = dark ? '#8B92A0' : '#857F76';
    ctx.textBaseline = 'bottom';
    const endLbl = fmtShort(s.durationMs);
    const endW = ctx.measureText(endLbl).width;
    const endX = Math.min(w - endW - 3, Math.max(pillX + pillW + 6, activeW - endW - 2));
    if (endX > pillX + pillW + 4) {
      ctx.fillText(endLbl, endX, rulerH - 3);
    }

    ctx.fillStyle = dark ? 'rgba(255,255,255,0.1)' : '#E5E0D6';
    ctx.fillRect(0, rulerH, w, 1);

    // Waveform bars inside [0 .. activeW]
    const n = s.peaks.length;
    if (n > 0) {
      const targetBars = Math.max(24, Math.min(n, Math.floor(activeW / 3)));
      const pitch = activeW / targetBars;
      const barW = Math.max(1.4, Math.min(2.6, pitch - 0.9));
      for (let i = 0; i < targetBars; i++) {
        const srcIdx = Math.min(n - 1, Math.floor((i / targetBars) * n));
        const barMs = ((i + 0.5) / targetBars) * s.durationMs;
        const x = i * pitch;
        const inBleep = s.bleepSpans.some((b) => barMs >= b.startMs && barMs <= b.endMs);
        const pkH = Math.max(2, s.peaks[srcIdx] * waveH * 0.94);
        const bodyH = Math.max(1.5, s.bodies[srcIdx] * waveH * 0.82);

        if (inBleep) {
          ctx.fillStyle = dark ? '#F59E0B' : '#C03018';
          ctx.fillRect(x, baselineY - Math.max(pkH, waveH * 0.5), barW, Math.max(pkH, waveH * 0.5));
        } else {
          ctx.fillStyle = dark ? '#4B5563' : '#BEB9AF';
          ctx.fillRect(x, baselineY - pkH, barW, pkH);
          ctx.fillStyle = dark ? '#9CA3AF' : '#57534C';
          ctx.fillRect(x, baselineY - bodyH, barW, bodyH);
        }
      }
    }

    ctx.fillStyle = dark ? 'rgba(255,255,255,0.1)' : '#DDD7CB';
    ctx.fillRect(0, baselineY, activeW, 1);

    // Subtle green seam stitch ticks on Box 3
    for (const seamMs of s.seamMarksMs) {
      const x = Math.round((seamMs / refDur) * w);
      ctx.fillStyle = dark ? 'rgba(74, 222, 128, 0.5)' : 'rgba(56, 120, 76, 0.55)';
      ctx.fillRect(x, waveTop, 1.5, waveH);
    }

    // Cut dimming veils + crisp edge seams
    for (const c of s.cutSpans) {
      const x1 = (c.startMs / refDur) * w;
      const x2 = (c.endMs / refDur) * w;
      if (x2 <= x1) continue;
      ctx.fillStyle = dark ? 'rgba(11, 13, 17, 0.74)' : 'rgba(255, 254, 251, 0.80)';
      ctx.fillRect(x1, rulerH + 1, x2 - x1, h - rulerH - 1);
      ctx.fillStyle = dark ? 'rgba(244,242,238,0.65)' : '#1E1D1B';
      ctx.fillRect(Math.round(x1), rulerH + 1, 1.1, h - rulerH - 2);
      ctx.fillRect(Math.round(x2), rulerH + 1, 1.1, h - rulerH - 2);
    }

    // Playhead stem + time pill
    ctx.fillStyle = s.active ? '#1F5FBF' : (dark ? 'rgba(255,255,255,0.34)' : 'rgba(30,29,27,0.34)');
    ctx.fillRect(Math.round(playPx) - 0.8, rulerH, 2, h - rulerH);

    ctx.fillStyle = s.active ? (dark ? '#F4F2EE' : '#1E1D1B') : (dark ? '#2B313D' : '#767169');
    ctx.beginPath();
    ctx.roundRect(pillX, 1.5, pillW, 15, 4);
    ctx.fill();

    ctx.fillStyle = s.active ? (dark ? '#161513' : '#FFFEFB') : '#FFFEFB';
    ctx.font = '700 9.5px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillLabel, pillX + 5, 9.5);
  }
}
