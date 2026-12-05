// Pure coordinate mapping & waveform resampling for stitched (ripple-deleted) audio timelines.
import type { TimeSpan } from './audioSpans';
import { mergeSpans, subtractSpans } from './audioSpans';
import type { DemoSuggestion } from './demoData';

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

export function mapSpansToStitched(segments: StitchedKeepSegment[], spans: TimeSpan[]): TimeSpan[] {
  return spans.map((sp) => mapSpanToStitched(segments, sp)).filter((x): x is TimeSpan => x !== null);
}

export interface SuggestionEditSet {
  cutSpans: TimeSpan[];
  cutWords: Set<string>;
  bleepSpans: TimeSpan[];
  bleepWords: Set<string>;
}

export function collectActiveSuggestionEdits(
  suggestions: DemoSuggestion[],
  activeIds: Set<string>
): SuggestionEditSet {
  const cutSpans: TimeSpan[] = [];
  const cutWords = new Set<string>();
  const bleepSpans: TimeSpan[] = [];
  const bleepWords = new Set<string>();

  for (const s of suggestions) {
    if (!activeIds.has(s.id)) continue;
    if (s.op === 'bleep') {
      bleepSpans.push({ startMs: s.startMs, endMs: s.endMs });
      for (const wid of s.wordIds) bleepWords.add(wid);
      continue;
    }
    if (s.kind !== 'silence' || s.isEdgeSilence) {
      cutSpans.push({ startMs: s.startMs, endMs: s.endMs });
    } else {
      const start = s.startMs + 130;
      const end = s.endMs - 70;
      if (end > start + 80) cutSpans.push({ startMs: start, endMs: end });
    }
    for (const wid of s.wordIds) cutWords.add(wid);
  }

  return {
    cutSpans: mergeSpans(cutSpans),
    cutWords,
    bleepSpans: mergeSpans(bleepSpans),
    bleepWords,
  };
}
