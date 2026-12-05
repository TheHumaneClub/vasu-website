// Pure coordinate mapping & waveform resampling for stitched (ripple-deleted) audio timelines.
import type { TimeSpan } from './audioSpans';
import { subtractSpans } from './audioSpans';

export interface StitchedKeepSegment {
  srcStartMs: number;
  srcEndMs: number;
  outStartMs: number;
  outEndMs: number;
}

export interface StitchedTimeline {
  durationMs: number;
  segments: StitchedKeepSegment[];
  seamOutMs: number[];
  peaks: number[];
  bodies: number[];
}

export function buildStitchedTimeline(
  sourceDurationMs: number,
  cuts: TimeSpan[],
  sourcePeaks: number[],
  sourceBodies: number[],
  outBars = 200
): StitchedTimeline {
  const keeps = subtractSpans(sourceDurationMs, cuts);
  const segments: StitchedKeepSegment[] = [];
  const seamOutMs: number[] = [];
  let cursor = 0;

  for (let i = 0; i < keeps.length; i++) {
    const k = keeps[i];
    const len = k.endMs - k.startMs;
    if (len <= 0) continue;
    if (segments.length > 0) {
      seamOutMs.push(cursor);
    }
    segments.push({
      srcStartMs: k.startMs,
      srcEndMs: k.endMs,
      outStartMs: cursor,
      outEndMs: cursor + len,
    });
    cursor += len;
  }

  const durationMs = cursor;
  const peaks: number[] = [];
  const bodies: number[] = [];
  const srcN = sourcePeaks.length;

  if (durationMs > 0 && srcN > 0) {
    for (let b = 0; b < outBars; b++) {
      const outMidMs = ((b + 0.5) / outBars) * durationMs;
      const srcMs = stitchedToSourceMs(segments, outMidMs);
      const frac = Math.min(0.9999, Math.max(0, srcMs / Math.max(1, sourceDurationMs)));
      const idx = Math.floor(frac * srcN);
      peaks.push(sourcePeaks[idx] ?? 0);
      bodies.push(sourceBodies[idx] ?? 0);
    }
  }

  return { durationMs, segments, seamOutMs, peaks, bodies };
}

export function stitchedToSourceMs(segments: StitchedKeepSegment[], outMs: number): number {
  if (segments.length === 0) return 0;
  for (const seg of segments) {
    if (outMs <= seg.outEndMs) {
      const offset = Math.max(0, outMs - seg.outStartMs);
      return Math.min(seg.srcEndMs, seg.srcStartMs + offset);
    }
  }
  return segments[segments.length - 1].srcEndMs;
}

export function sourceToStitchedMs(segments: StitchedKeepSegment[], srcMs: number): number {
  if (segments.length === 0) return 0;
  for (const seg of segments) {
    if (srcMs <= seg.srcStartMs) return seg.outStartMs;
    if (srcMs <= seg.srcEndMs) return seg.outStartMs + (srcMs - seg.srcStartMs);
  }
  return segments[segments.length - 1].outEndMs;
}

export function mapSpanToStitched(segments: StitchedKeepSegment[], span: TimeSpan): TimeSpan | null {
  let lo = Number.POSITIVE_INFINITY;
  let hi = -1;
  for (const seg of segments) {
    const ovStart = Math.max(span.startMs, seg.srcStartMs);
    const ovEnd = Math.min(span.endMs, seg.srcEndMs);
    if (ovEnd <= ovStart) continue;
    lo = Math.min(lo, seg.outStartMs + (ovStart - seg.srcStartMs));
    hi = Math.max(hi, seg.outStartMs + (ovEnd - seg.srcStartMs));
  }
  return hi > lo ? { startMs: lo, endMs: hi } : null;
}
