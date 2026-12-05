// Simple, instant Side-by-Side 3-Box Vasu Demo Controller.
// Box 1 (Original) -> Box 2 (AI Cuts + Enhance) -> Box 3 (Cleaned Wave + Click/Swipe Self-Cut + Enhance in-place).
import { DEMO_CLIP, type DemoSuggestion, type DemoWordToken } from './demoData';
import { mergeSpans, VasuAudioEngine, type TimeSpan } from './audioEngine';
import { WaveformTimeline } from './waveformCanvas';
import {
  buildStitchedTimeline,
  mapSpanToStitched,
  sourceToStitchedMs,
  stitchedToSourceMs,
  type StitchedTimeline,
} from './stitchedTimeline';
import {
  buildBox1TranscriptHtml,
  buildBox2TranscriptHtml,
  buildBox3EmptyHtml,
  buildBox3TranscriptHtml,
  buildThreeBoxShellHtml,
  fmtSec,
} from './threeBoxViews';

type BoxId = 1 | 2 | 3;

interface Box3Snapshot {
  committedCutSpans: TimeSpan[];
  committedCutWordIds: string[];
  committedBleepSpans: TimeSpan[];
  committedBleepWordIds: string[];
  pendingCutWordIds: string[];
}

const VOICE_OUT_MS = 130;
const VOICE_IN_MS = 70;

function suggestionCutSpan(s: DemoSuggestion): TimeSpan | null {
  if (s.op !== 'cut') return null;
  if (s.kind !== 'silence' || s.isEdgeSilence) return { startMs: s.startMs, endMs: s.endMs };
  const start = s.startMs + VOICE_OUT_MS;
  const end = s.endMs - VOICE_IN_MS;
  return end > start + 80 ? { startMs: start, endMs: end } : null;
}

export class ThreeBoxVasuDemo {
  private readonly root: HTMLElement;
  private readonly audio: VasuAudioEngine;
  private readonly allWords: DemoWordToken[];
  private readonly aiSuggestions: DemoSuggestion[];

  private box2ActiveIds: Set<string>;

  private box3Ready = false;
  private b3CommittedCutSpans: TimeSpan[] = [];
  private b3CommittedCutWords: Set<string> = new Set();
  private b3CommittedBleepSpans: TimeSpan[] = [];
  private b3CommittedBleepWords: Set<string> = new Set();
  private b3PendingCutWords: Set<string> = new Set();
  private b3UndoStack: Box3Snapshot[] = [];
  private b3Stitched: StitchedTimeline | null = null;

  // Direct swipe-to-strike gesture in Box 3 (click or drag words to cross them out immediately!)
  private b3Swiping = false;
  private b3SwipeMode: 'cut' | 'keep' = 'cut';
  private b3SwipeAnchor: string | null = null;
  private b3SwipePreSnapshot: Set<string> = new Set();

  private activeBox: BoxId | null = null;
  private playheads: Record<BoxId, number> = { 1: 0, 2: 0, 3: 0 };
  private spokenWordId: string | null = null;

  private waves!: Record<BoxId, WaveformTimeline>;
  private txEls!: Record<BoxId, HTMLElement>;
  private playBtns!: Record<BoxId, HTMLButtonElement>;
  private elB2Pct!: HTMLElement;
  private elB2Sub!: HTMLElement;
  private elB2Bar!: HTMLElement;
  private elB2Enhance!: HTMLButtonElement;
  private elB3Box!: HTMLElement;
  private elB3Pct!: HTMLElement;
  private elB3Sub!: HTMLElement;
  private elB3Bar!: HTMLElement;
  private elB3Undo!: HTMLButtonElement;
  private elB3Enhance!: HTMLButtonElement;
  private elB3Foot!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.allWords = [];
    for (const p of DEMO_CLIP.paragraphs) {
      for (const t of p.tokens) if (t.type === 'word') this.allWords.push(t);
    }
    this.aiSuggestions = [...DEMO_CLIP.suggestions];
    this.box2ActiveIds = new Set(this.aiSuggestions.map((s) => s.id));

    this.audio = new VasuAudioEngine({
      durationMs: DEMO_CLIP.durationMs,
      voiceUrl: DEMO_CLIP.voiceUrl,
      musicUrl: DEMO_CLIP.musicUrl,
      speechSpans: DEMO_CLIP.speechSpans,
    });

    this.root.innerHTML = buildThreeBoxShellHtml();
    this.cacheRefs();
    this.initWaveforms();
    this.bindEvents();

    this.audio.onTick = (srcMs, playing) => this.handleTick(srcMs, playing);
    this.audio.onEnded = () => {
      this.spokenWordId = null;
      this.syncPlayButtons();
      this.highlightSpoken();
    };

    this.renderAll();
  }

  private cacheRefs(): void {
    this.txEls = {
      1: this.root.querySelector('[data-tx="1"]')!,
      2: this.root.querySelector('[data-tx="2"]')!,
      3: this.root.querySelector('[data-tx="3"]')!,
    };
    this.playBtns = {
      1: this.root.querySelector('[data-play-box="1"]')!,
      2: this.root.querySelector('[data-play-box="2"]')!,
      3: this.root.querySelector('[data-play-box="3"]')!,
    };
    this.elB2Pct = this.root.querySelector('[data-b2-pct]')!;
    this.elB2Sub = this.root.querySelector('[data-b2-sub]')!;
    this.elB2Bar = this.root.querySelector('[data-b2-bar]')!;
    this.elB2Enhance = this.root.querySelector('[data-enhance-b2]')!;
    this.elB3Box = this.root.querySelector('[data-box="3"]')!;
    this.elB3Pct = this.root.querySelector('[data-b3-pct]')!;
    this.elB3Sub = this.root.querySelector('[data-b3-sub]')!;
    this.elB3Bar = this.root.querySelector('[data-b3-bar]')!;
    this.elB3Undo = this.root.querySelector('[data-b3-undo]')!;
    this.elB3Enhance = this.root.querySelector('[data-enhance-b3]')!;
    this.elB3Foot = this.root.querySelector('[data-b3-foot]')!;
  }

  private initWaveforms(): void {
    const dark = document.body.classList.contains('is-dark-sunlight');
    this.waves = {
      1: new WaveformTimeline(
        this.root.querySelector<HTMLCanvasElement>('[data-wave="1"]')!,
        {
          durationMs: DEMO_CLIP.durationMs,
          playheadMs: 0,
          peaks: DEMO_CLIP.waveformPeaks,
          bodies: DEMO_CLIP.waveformBodies,
          cutSpans: [],
          bleepSpans: [],
          seamMarksMs: [],
          active: true,
          dark,
        },
        { onSeek: (ms) => void this.playBoxFrom(1, ms) }
      ),
      2: new WaveformTimeline(
        this.root.querySelector<HTMLCanvasElement>('[data-wave="2"]')!,
        {
          durationMs: DEMO_CLIP.durationMs,
          playheadMs: 0,
          peaks: DEMO_CLIP.waveformPeaks,
          bodies: DEMO_CLIP.waveformBodies,
          cutSpans: this.box2CutSpans(),
          bleepSpans: this.box2BleepSpans(),
          seamMarksMs: [],
          active: false,
          dark,
        },
        { onSeek: (ms) => void this.playBoxFrom(2, ms) }
      ),
      3: new WaveformTimeline(
        this.root.querySelector<HTMLCanvasElement>('[data-wave="3"]')!,
        {
          durationMs: 0,
          scaleDurationMs: DEMO_CLIP.durationMs,
          playheadMs: 0,
          peaks: [],
          bodies: [],
          cutSpans: [],
          bleepSpans: [],
          seamMarksMs: [],
          active: false,
          dark,
          placeholder: true,
        },
        {
          onSeek: (outMs) => {
            if (!this.box3Ready || !this.b3Stitched) return;
            void this.playBoxFrom(3, outMs);
          },
        }
      ),
    };
  }

  private bindEvents(): void {
    ([1, 2, 3] as const).forEach((id) => {
      this.playBtns[id].addEventListener('click', () => void this.togglePlayBox(id));
    });

    this.txEls[1].addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b1-word]');
      if (!el) return;
      const w = this.findWord(el.dataset.b1Word!);
      if (w) void this.playBoxFrom(1, w.startMs);
    });

    this.txEls[2].addEventListener('click', (e) => {
      const sugEl = (e.target as HTMLElement).closest<HTMLElement>('[data-b2-sug]');
      if (sugEl) {
        const id = sugEl.dataset.b2Sug!;
        if (this.box2ActiveIds.has(id)) this.box2ActiveIds.delete(id);
        else this.box2ActiveIds.add(id);
        this.renderBox2();
        if (this.activeBox === 2 && this.audio.isPlaying()) {
          this.audio.setEdits(this.box2CutSpans(), this.box2BleepSpans());
        }
        return;
      }
      const wordEl = (e.target as HTMLElement).closest<HTMLElement>('[data-b2-word]');
      if (wordEl) {
        const w = this.findWord(wordEl.dataset.b2Word!);
        if (w) void this.playBoxFrom(2, w.startMs);
      }
    });

    this.elB2Enhance.addEventListener('click', () => this.runBox2Enhance());
    this.txEls[3].addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-empty-enhance]')) this.runBox2Enhance();
    });

    // Box 3: Click OR swipe across words to immediately cross them out (or un-cross them)!
    this.txEls[3].addEventListener('mousedown', (e) => {
      if (!this.box3Ready || e.button !== 0) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b3-word]');
      if (!el) return;
      e.preventDefault();
      const wid = el.dataset.b3Word!;
      this.pushB3Undo();
      this.b3Swiping = true;
      this.b3SwipeAnchor = wid;
      this.b3SwipePreSnapshot = new Set(this.b3PendingCutWords);
      this.b3SwipeMode = this.b3PendingCutWords.has(wid) ? 'keep' : 'cut';
      this.applyB3Swipe(wid);
    });

    this.txEls[3].addEventListener('mousemove', (e) => {
      if (!this.b3Swiping || !this.b3SwipeAnchor) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b3-word]');
      if (!el) return;
      this.applyB3Swipe(el.dataset.b3Word!);
    });

    window.addEventListener('mouseup', () => {
      if (!this.b3Swiping) return;
      this.b3Swiping = false;
      if (this.activeBox === 3 && this.audio.isPlaying()) {
        this.audio.setEdits(this.box3EffectiveCutSpansSrc(), this.b3CommittedBleepSpans);
      }
    });

    this.elB3Enhance.addEventListener('click', () => this.runBox3SelfEnhance());
    this.elB3Undo.addEventListener('click', () => this.undoBox3());

    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && this.b3UndoStack.length > 0) {
        e.preventDefault();
        this.undoBox3();
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === ' ') {
        e.preventDefault();
        void this.togglePlayBox(this.activeBox ?? (this.box3Ready ? 3 : 1));
      }
    });

    window.addEventListener('resize', () => {
      this.waves[1].resize();
      this.waves[2].resize();
      this.waves[3].resize();
    });

    window.addEventListener('vasu:sun-state', () => {
      const dark = document.body.classList.contains('is-dark-sunlight');
      this.waves[1].update({ dark });
      this.waves[2].update({ dark });
      this.waves[3].update({ dark });
    });
  }

  private applyB3Swipe(curWordId: string): void {
    if (!this.b3SwipeAnchor) return;
    const range = this.b3KeptWordIdsBetween(this.b3SwipeAnchor, curWordId);
    this.b3PendingCutWords = new Set(this.b3SwipePreSnapshot);
    for (const id of range) {
      if (this.b3SwipeMode === 'cut') this.b3PendingCutWords.add(id);
      else this.b3PendingCutWords.delete(id);
    }
    this.renderBox3();
  }

  private findWord(id: string): DemoWordToken | undefined {
    return this.allWords.find((w) => w.id === id);
  }

  private box2CutSpans(): TimeSpan[] {
    const spans: TimeSpan[] = [];
    for (const s of this.aiSuggestions) {
      if (!this.box2ActiveIds.has(s.id)) continue;
      const sp = suggestionCutSpan(s);
      if (sp) spans.push(sp);
    }
    return mergeSpans(spans);
  }

  private box2BleepSpans(): TimeSpan[] {
    return mergeSpans(
      this.aiSuggestions
        .filter((s) => this.box2ActiveIds.has(s.id) && s.op === 'bleep')
        .map((s) => ({ startMs: s.startMs, endMs: s.endMs }))
    );
  }

  private box3KeptWords(): DemoWordToken[] {
    return this.allWords.filter((w) => !this.b3CommittedCutWords.has(w.id));
  }

  private b3KeptWordIdsBetween(a: string, b: string): string[] {
    const kept = this.box3KeptWords();
    const ia = kept.findIndex((w) => w.id === a);
    const ib = kept.findIndex((w) => w.id === b);
    if (ia < 0 || ib < 0) return [];
    return kept.slice(Math.min(ia, ib), Math.max(ia, ib) + 1).map((w) => w.id);
  }

  private box3PendingCutSpansSrc(): TimeSpan[] {
    return mergeSpans(
      [...this.b3PendingCutWords]
        .map((id) => this.findWord(id))
        .filter((w): w is DemoWordToken => Boolean(w))
        .map((w) => ({ startMs: w.startMs, endMs: w.endMs }))
    );
  }

  private box3EffectiveCutSpansSrc(): TimeSpan[] {
    return mergeSpans([...this.b3CommittedCutSpans, ...this.box3PendingCutSpansSrc()]);
  }

  private runBox2Enhance(): void {
    this.audio.stop();
    const active = this.aiSuggestions.filter((s) => this.box2ActiveIds.has(s.id));
    const cutSpans: TimeSpan[] = [];
    const cutWords = new Set<string>();
    const bleepSpans: TimeSpan[] = [];
    const bleepWords = new Set<string>();

    for (const s of active) {
      if (s.op === 'bleep') {
        bleepSpans.push({ startMs: s.startMs, endMs: s.endMs });
        for (const wid of s.wordIds) bleepWords.add(wid);
      } else {
        const sp = suggestionCutSpan(s);
        if (sp) cutSpans.push(sp);
        for (const wid of s.wordIds) cutWords.add(wid);
      }
    }

    this.box3Ready = true;
    this.b3UndoStack = [];
    this.b3CommittedCutSpans = mergeSpans(cutSpans);
    this.b3CommittedCutWords = cutWords;
    this.b3CommittedBleepSpans = mergeSpans(bleepSpans);
    this.b3CommittedBleepWords = bleepWords;
    this.b3PendingCutWords = new Set();
    this.playheads[3] = 0;
    this.rebuildBox3Stitched();

    this.pulseBox3();
    this.renderAll();
    void this.playBoxFrom(3, 0);
  }

  private runBox3SelfEnhance(): void {
    if (!this.box3Ready || this.b3PendingCutWords.size === 0) return;
    this.pushB3Undo();

    this.b3CommittedCutSpans = mergeSpans([...this.b3CommittedCutSpans, ...this.box3PendingCutSpansSrc()]);
    for (const wid of this.b3PendingCutWords) this.b3CommittedCutWords.add(wid);
    this.b3PendingCutWords = new Set();
    this.playheads[3] = 0;
    this.rebuildBox3Stitched();

    this.pulseBox3();
    this.renderBox3();
    void this.playBoxFrom(3, 0);
  }

  private pulseBox3(): void {
    this.elB3Box.classList.remove('is-pulsing');
    void this.elB3Box.offsetWidth;
    this.elB3Box.classList.add('is-pulsing');
  }

  private pushB3Undo(): void {
    this.b3UndoStack.push({
      committedCutSpans: this.b3CommittedCutSpans.map((s) => ({ ...s })),
      committedCutWordIds: [...this.b3CommittedCutWords],
      committedBleepSpans: this.b3CommittedBleepSpans.map((s) => ({ ...s })),
      committedBleepWordIds: [...this.b3CommittedBleepWords],
      pendingCutWordIds: [...this.b3PendingCutWords],
    });
    if (this.b3UndoStack.length > 30) this.b3UndoStack.shift();
  }

  private undoBox3(): void {
    const snap = this.b3UndoStack.pop();
    if (!snap) return;
    this.audio.stop();
    this.b3CommittedCutSpans = snap.committedCutSpans;
    this.b3CommittedCutWords = new Set(snap.committedCutWordIds);
    this.b3CommittedBleepSpans = snap.committedBleepSpans;
    this.b3CommittedBleepWords = new Set(snap.committedBleepWordIds);
    this.b3PendingCutWords = new Set(snap.pendingCutWordIds);
    this.rebuildBox3Stitched();
    this.renderBox3();
  }

  private rebuildBox3Stitched(): void {
    this.b3Stitched = buildStitchedTimeline(
      DEMO_CLIP.durationMs,
      this.b3CommittedCutSpans,
      DEMO_CLIP.waveformPeaks,
      DEMO_CLIP.waveformBodies,
      180
    );
  }

  private async togglePlayBox(box: BoxId): Promise<void> {
    if (box === 3 && !this.box3Ready) return;
    if (this.activeBox === box && this.audio.isPlaying()) {
      this.audio.stop();
      this.syncPlayButtons();
      return;
    }
    const maxDur = box === 3 ? (this.b3Stitched?.durationMs ?? 0) : DEMO_CLIP.durationMs;
    const from = this.playheads[box] >= maxDur - 120 ? 0 : this.playheads[box];
    await this.playBoxFrom(box, from);
  }

  private async playBoxFrom(box: BoxId, posMs: number): Promise<void> {
    if (box === 3 && (!this.box3Ready || !this.b3Stitched)) return;
    this.activeBox = box;
    this.playheads[box] = posMs;

    if (box === 1) {
      this.audio.setHearRaw(true);
      this.audio.setEdits([], []);
      await this.audio.play(posMs);
    } else if (box === 2) {
      this.audio.setHearRaw(false);
      this.audio.setEdits(this.box2CutSpans(), this.box2BleepSpans());
      await this.audio.play(posMs);
    } else {
      this.audio.setHearRaw(false);
      this.audio.setEdits(this.box3EffectiveCutSpansSrc(), this.b3CommittedBleepSpans);
      await this.audio.play(stitchedToSourceMs(this.b3Stitched!.segments, posMs));
    }
    this.syncPlayButtons();
    ([1, 2, 3] as const).forEach((id) => this.waves[id].update({ active: this.activeBox === id }));
  }

  private handleTick(srcMs: number, playing: boolean): void {
    const box = this.activeBox;
    if (!box) return;
    if (box === 3 && this.b3Stitched) {
      const outMs = sourceToStitchedMs(this.b3Stitched.segments, srcMs);
      this.playheads[3] = outMs;
      this.waves[3].update({ playheadMs: outMs, active: true });
    } else {
      this.playheads[box] = srcMs;
      this.waves[box].update({ playheadMs: srcMs, active: true });
    }
    const hit = this.allWords.find((w) => srcMs >= w.startMs && srcMs <= w.endMs)?.id ?? null;
    if (hit !== this.spokenWordId) {
      this.spokenWordId = hit;
      this.highlightSpoken();
    }
    if (!playing) this.syncPlayButtons();
  }

  private highlightSpoken(): void {
    this.root.querySelectorAll('.tb-word.is-spoken').forEach((el) => el.classList.remove('is-spoken'));
    if (!this.spokenWordId || !this.activeBox) return;
    const attr = this.activeBox === 1 ? 'data-b1-word' : this.activeBox === 2 ? 'data-b2-word' : 'data-b3-word';
    this.txEls[this.activeBox].querySelector(`[${attr}="${this.spokenWordId}"]`)?.classList.add('is-spoken');
  }

  private syncPlayButtons(): void {
    const playing = this.audio.isPlaying();
    ([1, 2, 3] as const).forEach((id) => {
      const active = playing && this.activeBox === id;
      const btn = this.playBtns[id];
      btn.classList.toggle('is-playing', active);
      btn.querySelector('.tb-play-ico')!.textContent = active ? '⏸' : '▶';
    });
  }

  private renderAll(): void {
    this.txEls[1].innerHTML = buildBox1TranscriptHtml(this.activeBox === 1 ? this.spokenWordId : null);
    this.renderBox2();
    this.renderBox3();
    this.syncPlayButtons();
  }

  private renderBox2(): void {
    const cuts = this.box2CutSpans();
    const cutMs = cuts.reduce((a, r) => a + (r.endMs - r.startMs), 0);
    const savedPct = Math.round((cutMs / DEMO_CLIP.durationMs) * 100);
    const keptMs = Math.max(0, DEMO_CLIP.durationMs - cutMs);
    this.elB2Pct.innerHTML = `${savedPct}% <small>saved by AI</small>`;
    this.elB2Sub.textContent = `${fmtSec(DEMO_CLIP.durationMs)} → ${fmtSec(keptMs)}`;
    this.elB2Bar.innerHTML = `
      <span class="tb-bar-kept" style="width:${Math.max(0, 100 - savedPct)}%"></span>
      <span class="tb-bar-ai-cut" style="width:${savedPct}%"></span>
    `;
    this.elB2Enhance.disabled = this.box2ActiveIds.size === 0;
    this.waves[2].update({ cutSpans: cuts, bleepSpans: this.box2BleepSpans() });
    this.txEls[2].innerHTML = buildBox2TranscriptHtml(
      this.aiSuggestions,
      this.box2ActiveIds,
      this.activeBox === 2 ? this.spokenWordId : null
    );
  }

  private renderBox3(): void {
    this.playBtns[3].disabled = !this.box3Ready;
    this.elB3Undo.hidden = this.b3UndoStack.length === 0;

    if (!this.box3Ready || !this.b3Stitched) {
      this.elB3Pct.innerHTML = `0% <small>cleaned yet</small>`;
      this.elB3Sub.textContent = 'Hit Enhance in Box 2';
      this.elB3Bar.innerHTML = `<span class="tb-bar-wait" style="width:100%"></span>`;
      this.elB3Enhance.disabled = true;
      this.elB3Enhance.textContent = 'Enhance';
      this.elB3Foot.innerHTML = 'Press <strong>Enhance</strong> in Box 2';
      this.waves[3].update({ placeholder: true, durationMs: 0, peaks: [], bodies: [], cutSpans: [], bleepSpans: [], seamMarksMs: [] });
      this.txEls[3].innerHTML = buildBox3EmptyHtml();
      return;
    }

    const st = this.b3Stitched;
    const savedPct = Math.round(((DEMO_CLIP.durationMs - st.durationMs) / DEMO_CLIP.durationMs) * 100);

    const pendingStitched = this.box3PendingCutSpansSrc()
      .map((sp) => mapSpanToStitched(st.segments, sp))
      .filter((x): x is TimeSpan => x !== null);
    const pendingMs = pendingStitched.reduce((a, r) => a + (r.endMs - r.startMs), 0);
    const pendingPct = Math.round((pendingMs / DEMO_CLIP.durationMs) * 100);
    const projectedPct = Math.min(99, savedPct + pendingPct);
    const keptBarPct = Math.max(0, 100 - savedPct - pendingPct);

    const pendingCount = this.b3PendingCutWords.size;
    if (pendingCount > 0) {
      this.elB3Pct.innerHTML = `${savedPct}% → ${projectedPct}% <small>saved</small>`;
      this.elB3Sub.textContent = `${fmtSec(st.durationMs)} → ${fmtSec(Math.max(0, st.durationMs - pendingMs))}`;
    } else {
      this.elB3Pct.innerHTML = `${savedPct}% <small>saved</small>`;
      this.elB3Sub.textContent = `${fmtSec(DEMO_CLIP.durationMs)} → ${fmtSec(st.durationMs)}`;
    }

    this.elB3Bar.innerHTML = `
      <span class="tb-bar-kept" style="width:${keptBarPct}%"></span>
      ${pendingPct > 0 ? `<span class="tb-bar-pending" style="width:${pendingPct}%"></span>` : ''}
      <span class="tb-bar-saved" style="width:${savedPct}%"></span>
    `;

    this.elB3Enhance.disabled = pendingCount === 0;
    this.elB3Enhance.textContent = pendingCount > 0 ? `Enhance (${pendingCount})` : 'Enhance';
    this.elB3Foot.innerHTML = pendingCount > 0
      ? `Hit <strong>Enhance</strong> to reach <strong>${projectedPct}% saved</strong>`
      : 'Click or swipe words to cut more · then hit <strong>Enhance</strong>';

    const bleepsStitched = this.b3CommittedBleepSpans
      .map((sp) => mapSpanToStitched(st.segments, sp))
      .filter((x): x is TimeSpan => x !== null);

    this.waves[3].update({
      placeholder: false,
      durationMs: st.durationMs,
      scaleDurationMs: DEMO_CLIP.durationMs,
      playheadMs: Math.min(this.playheads[3], st.durationMs),
      peaks: st.peaks,
      bodies: st.bodies,
      cutSpans: pendingStitched,
      bleepSpans: bleepsStitched,
      seamMarksMs: st.seamOutMs,
    });

    const keptIds = new Set(this.box3KeptWords().map((w) => w.id));
    this.txEls[3].innerHTML = buildBox3TranscriptHtml(
      keptIds,
      this.b3PendingCutWords,
      this.b3CommittedBleepWords,
      this.activeBox === 3 ? this.spokenWordId : null
    );
  }
}
