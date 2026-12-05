// Pure span geometry & buffer utilities for skip-cut playback.

export interface TimeSpan {
  startMs: number;
  endMs: number;
}

export function mergeSpans(spans: TimeSpan[]): TimeSpan[] {
  const valid = spans
    .filter((s) => s.endMs > s.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  if (valid.length === 0) return [];
  const merged: TimeSpan[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const cur = valid[i];
    const last = merged[merged.length - 1];
    if (cur.startMs <= last.endMs + 15) {
      last.endMs = Math.max(last.endMs, cur.endMs);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

export function subtractSpans(durationMs: number, cuts: TimeSpan[]): TimeSpan[] {
  const merged = mergeSpans(cuts);
  const keeps: TimeSpan[] = [];
  let cursor = 0;
  for (const c of merged) {
    const start = Math.max(0, Math.min(durationMs, c.startMs));
    const end = Math.max(0, Math.min(durationMs, c.endMs));
    if (start > cursor + 10) {
      keeps.push({ startMs: cursor, endMs: start });
    }
    cursor = Math.max(cursor, end);
  }
  if (durationMs > cursor + 10) {
    keeps.push({ startMs: cursor, endMs: durationMs });
  }
  return keeps;
}

export function reverseAudioBuffer(ctx: AudioContext, buf: AudioBuffer): AudioBuffer {
  const rev = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const src = buf.getChannelData(ch);
    const dst = rev.getChannelData(ch);
    for (let i = 0, n = src.length; i < n; i++) {
      dst[i] = src[n - 1 - i];
    }
  }
  return rev;
}
