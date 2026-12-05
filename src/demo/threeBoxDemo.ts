// Side-by-Side 3-Step Vasu Interactive Transcript & Waveform Demo Controller (purely visual, instant live updates).
import { DEMO_CLIP, type DemoSuggestion, type DemoWordToken } from './demoData';
import { mergeSpans, type TimeSpan } from './audioSpans';
import { WaveformTimeline } from './waveformCanvas';
import {
  buildStitchedTimeline,
  collectActiveSuggestionEdits,
  mapSpansToStitched,
  type StitchedTimeline,
} from './stitchedTimeline';
import {
  buildBox1TranscriptHtml,
  buildBox2TranscriptHtml,
  buildThreeBoxShellHtml,
  fmtSec,
} from './threeBoxViews';

interface UndoSnapshot {
  b1ActiveIds: string[];
  b1UserCutWords: string[];
  cutSpans: TimeSpan[];
  cutWords: string[];
  bleepSpans: TimeSpan[];
  bleepWords: string[];
}

export class ThreeBoxVasuDemo {
  private readonly root: HTMLElement;
  private readonly allWords: DemoWordToken[];
  private readonly suggestions: DemoSuggestion[];

  private box1ActiveIds: Set<string>;
  private box1UserCutWords: Set<string> = new Set();
  private b1SelectedWordIds: string[] = [];
  private b2CutSpans: TimeSpan[] = [];
  private b2CutWords: Set<string> = new Set();
  private b2BleepSpans: TimeSpan[] = [];
  private b2BleepWords: Set<string> = new Set();
  private b2PendingWords: Set<string> = new Set();
  private b2SelectedWords: Set<string> = new Set();
  private b2UndoStack: UndoSnapshot[] = [];
  private b2Stitched!: StitchedTimeline;

  private b2Swiping = false;
  private b2SwipeAnchor: string | null = null;

  private waves!: { 1: WaveformTimeline; 2: WaveformTimeline };
  private txEls!: { 1: HTMLElement; 2: HTMLElement };
  private elB1Box!: HTMLElement;
  private elB1Pct!: HTMLElement;
  private elB1Sub!: HTMLElement;
  private elB1Menu!: HTMLElement;
  private elB1CutBtn!: HTMLButtonElement;
  private elB2Box!: HTMLElement;
  private elB2Pct!: HTMLElement;
  private elB2Sub!: HTMLElement;
  private elB2Undo!: HTMLButtonElement;
  private elB2Menu!: HTMLElement;
  private elB2CutBtn!: HTMLButtonElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.allWords = DEMO_CLIP.paragraphs.flatMap((p) => p.tokens.filter((t): t is DemoWordToken => t.type === 'word'));
    this.suggestions = [...DEMO_CLIP.suggestions];
    this.box1ActiveIds = new Set(this.suggestions.map((s) => s.id));

    this.root.innerHTML = buildThreeBoxShellHtml();
    this.cacheRefs();
    this.syncBox2FromBox1();
    this.selectDefaultBox2Sentence();
    this.initWaveforms();
    this.bindEvents();
    this.renderAll();
    requestAnimationFrame(() => this.positionB2Menu());
  }

  private cacheRefs(): void {
    const q = <T extends HTMLElement>(sel: string) => this.root.querySelector<T>(sel)!;
    this.txEls = { 1: q('[data-tx="1"]'), 2: q('[data-tx="2"]') };
    this.elB1Box = q('[data-box="1"]');
    this.elB1Pct = q('[data-b1-pct]');
    this.elB1Sub = q('[data-b1-sub]');
    this.elB1Menu = q('[data-b1-menu]');
    this.elB1CutBtn = q('[data-b1-cut]');
    this.elB2Box = q('[data-box="2"]');
    this.elB2Pct = q('[data-b2-pct]');
    this.elB2Sub = q('[data-b2-sub]');
    this.elB2Undo = q('[data-b2-undo]');
    this.elB2Menu = q('[data-b2-menu]');
    this.elB2CutBtn = q('[data-b2-cut]');
  }

  private isDarkMode(): boolean {
    return (
      document.documentElement.classList.contains('is-dark-sunlight') ||
      document.body.classList.contains('is-dark-sunlight')
    );
  }

  private initWaveforms(): void {
    const dark = this.isDarkMode();
    const wave = (n: 1 | 2) => this.root.querySelector<HTMLCanvasElement>(`[data-wave="${n}"]`)!;
    const b1Edits = this.box1Edits();
    const noop = { onSeek: () => {} };
    this.waves = {
      1: new WaveformTimeline(
        wave(1),
        {
          durationMs: DEMO_CLIP.durationMs,
          playheadMs: 0,
          peaks: DEMO_CLIP.waveformPeaks,
          bodies: DEMO_CLIP.waveformBodies,
          cutSpans: b1Edits.cutSpans,
          bleepSpans: b1Edits.bleepSpans,
          seamMarksMs: [],
          active: false,
          dark,
        },
        noop
      ),
      2: new WaveformTimeline(
        wave(2),
        {
          durationMs: this.b2Stitched.durationMs,
          scaleDurationMs: DEMO_CLIP.durationMs,
          playheadMs: 0,
          peaks: this.b2Stitched.peaks,
          bodies: this.b2Stitched.bodies,
          cutSpans: [],
          bleepSpans: [],
          seamMarksMs: this.b2Stitched.seamOutMs,
          active: false,
          dark,
        },
        noop
      ),
    };
  }

  private bindEvents(): void {
    // Step 1: Click predicted cut or user-cut word to toggle; select text to open floating Cut menu
    this.txEls[1].addEventListener('click', (e) => {
      if (window.getSelection()?.toString().trim()) return;
      const userCutEl = (e.target as HTMLElement).closest<HTMLElement>('[data-b1-usercut]');
      if (userCutEl) {
        this.pushB2Undo();
        this.box1UserCutWords.delete(userCutEl.dataset.b1Usercut!);
        this.hideB1Menu();
        this.syncBox2FromBox1();
        this.renderAll();
        return;
      }
      const sugEl = (e.target as HTMLElement).closest<HTMLElement>('[data-b1-sug]');
      if (!sugEl) return;
      this.pushB2Undo();
      const id = sugEl.dataset.b1Sug!;
      if (this.box1ActiveIds.has(id)) this.box1ActiveIds.delete(id);
      else this.box1ActiveIds.add(id);
      this.hideB1Menu();
      this.syncBox2FromBox1();
      this.renderAll();
    });

    this.txEls[1].addEventListener('mouseup', () => this.updateB1SelectionMenu());

    this.elB1CutBtn.addEventListener('mousedown', (e) => e.preventDefault());
    this.elB1CutBtn.addEventListener('click', () => this.applyB1SelectionCut());

    document.addEventListener('mousedown', (e) => {
      const target = e.target as Node;
      if (!this.elB1Menu.contains(target) && !this.txEls[1].contains(target)) {
        this.hideB1Menu();
      }
    });

    // Step 2: Click or swipe across words to cut them immediately on release
    this.txEls[2].addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b2-word]');
      if (!el) return;
      this.b2Swiping = true;
      this.b2SwipeAnchor = el.dataset.b2Word!;
      this.applyB2Swipe(this.b2SwipeAnchor);
    });

    this.txEls[2].addEventListener('mousemove', (e) => {
      if (!this.b2Swiping || !this.b2SwipeAnchor) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b2-word]');
      if (el) this.applyB2Swipe(el.dataset.b2Word!);
    });

    window.addEventListener('mouseup', () => {
      if (!this.b2Swiping) return;
      this.b2Swiping = false;
      this.b2SwipeAnchor = null;
      this.commitPendingBox2Cuts();
    });

    this.elB2CutBtn.addEventListener('mousedown', (e) => e.preventDefault());
    this.elB2CutBtn.addEventListener('click', () => this.applyB2SelectionCut());
    this.elB2Undo.addEventListener('click', () => this.undoBox2());

    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.key === 'Backspace' || e.key === 'Delete') && this.b1SelectedWordIds.length > 0 && !this.elB1Menu.hidden) {
        e.preventDefault();
        this.applyB1SelectionCut();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && this.b2SelectedWords.size > 0 && !this.elB2Menu.hidden) {
        e.preventDefault();
        this.applyB2SelectionCut();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && this.b2UndoStack.length > 0) {
        e.preventDefault();
        this.undoBox2();
      }
    });

    window.addEventListener('resize', () => {
      this.waves[1].resize();
      this.waves[2].resize();
      this.positionB2Menu();
    });

    window.addEventListener('vasu:sun-state', () => {
      const dark = this.isDarkMode();
      this.waves[1].update({ dark });
      this.waves[2].update({ dark });
    });
  }

  private selectDefaultBox2Sentence(): void {
    const p1 = DEMO_CLIP.paragraphs[1];
    if (!p1) return;
    const ids = p1.tokens
      .filter((t): t is DemoWordToken => t.type === 'word' && !this.b2CutWords.has(t.id))
      .map((w) => w.id);
    this.b2SelectedWords = new Set(ids);
  }

  private positionB2Menu(): void {
    if (this.b2SelectedWords.size === 0) {
      this.elB2Menu.hidden = true;
      return;
    }
    const firstId = [...this.b2SelectedWords][0];
    const firstEl = this.txEls[2].querySelector<HTMLElement>(`[data-b2-word="${firstId}"]`);
    if (!firstEl) {
      this.elB2Menu.hidden = true;
      return;
    }
    const wordRect = firstEl.getBoundingClientRect();
    const boxRect = this.elB2Box.getBoundingClientRect();
    if (boxRect.width === 0) return;
    const left = Math.max(60, Math.min(boxRect.width - 60, boxRect.width / 2));
    const top = Math.max(8, wordRect.top - boxRect.top - 48);
    this.elB2Menu.style.left = `${left}px`;
    this.elB2Menu.style.top = `${top}px`;
    this.elB2Menu.hidden = false;
  }

  private applyB2SelectionCut(): void {
    if (this.b2SelectedWords.size === 0) return;
    this.pushB2Undo();
    const spans = [...this.b2SelectedWords]
      .map((id) => this.findWord(id))
      .filter((w): w is DemoWordToken => Boolean(w))
      .map((w) => ({ startMs: w.startMs, endMs: w.endMs }));
    this.b2CutSpans = mergeSpans([...this.b2CutSpans, ...spans]);
    for (const wid of this.b2SelectedWords) this.b2CutWords.add(wid);
    this.b2SelectedWords = new Set();
    this.elB2Menu.hidden = true;
    this.rebuildBox2Stitched();
    this.pulseBox2();
    this.renderBox2();
  }

  private applyB2Swipe(curWordId: string): void {
    if (!this.b2SwipeAnchor) return;
    const kept = this.box2KeptWords();
    const ia = kept.findIndex((w) => w.id === this.b2SwipeAnchor);
    const ib = kept.findIndex((w) => w.id === curWordId);
    if (ia < 0 || ib < 0) return;
    this.b2PendingWords = new Set(kept.slice(Math.min(ia, ib), Math.max(ia, ib) + 1).map((w) => w.id));
    this.renderBox2();
  }

  private commitPendingBox2Cuts(): void {
    if (this.b2PendingWords.size === 0) return;
    this.pushB2Undo();
    this.b2CutSpans = mergeSpans([...this.b2CutSpans, ...this.box2PendingCutSpansSrc()]);
    for (const wid of this.b2PendingWords) this.b2CutWords.add(wid);
    this.b2PendingWords = new Set();
    this.rebuildBox2Stitched();
    this.pulseBox2();
    this.renderBox2();
  }

  private findWord(id: string): DemoWordToken | undefined {
    return this.allWords.find((w) => w.id === id);
  }

  private updateB1SelectionMenu(): void {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim() || sel.rangeCount === 0) {
      this.hideB1Menu();
      return;
    }
    const range = sel.getRangeAt(0);
    if (!this.txEls[1].contains(range.commonAncestorContainer)) {
      this.hideB1Menu();
      return;
    }
    const wordEls = [...this.txEls[1].querySelectorAll<HTMLElement>('[data-b1-word]')];
    const picked = wordEls.filter((el) => range.intersectsNode(el)).map((el) => el.dataset.b1Word!);
    if (picked.length === 0) {
      this.hideB1Menu();
      return;
    }
    this.b1SelectedWordIds = picked;
    const selRect = range.getBoundingClientRect();
    const boxRect = this.elB1Box.getBoundingClientRect();
    const left = Math.max(54, Math.min(boxRect.width - 54, selRect.left - boxRect.left + selRect.width / 2));
    const top = Math.max(8, selRect.top - boxRect.top - 48);
    this.elB1Menu.style.left = `${left}px`;
    this.elB1Menu.style.top = `${top}px`;
    this.elB1Menu.hidden = false;
  }

  private hideB1Menu(): void {
    this.b1SelectedWordIds = [];
    this.elB1Menu.hidden = true;
  }

  private applyB1SelectionCut(): void {
    if (this.b1SelectedWordIds.length === 0) return;
    this.pushB2Undo();
    for (const wid of this.b1SelectedWordIds) this.box1UserCutWords.add(wid);
    window.getSelection()?.removeAllRanges();
    this.hideB1Menu();
    this.syncBox2FromBox1();
    this.pulseBox2();
    this.renderAll();
  }

  private box1Edits() {
    const base = collectActiveSuggestionEdits(this.suggestions, this.box1ActiveIds);
    const userSpans = [...this.box1UserCutWords]
      .map((id) => this.findWord(id))
      .filter((w): w is DemoWordToken => Boolean(w))
      .map((w) => ({ startMs: w.startMs, endMs: w.endMs }));
    const cutWords = new Set(base.cutWords);
    for (const wid of this.box1UserCutWords) cutWords.add(wid);
    return {
      ...base,
      cutSpans: mergeSpans([...base.cutSpans, ...userSpans]),
      cutWords,
    };
  }

  private box2KeptWords(): DemoWordToken[] {
    return this.allWords.filter((w) => !this.b2CutWords.has(w.id));
  }

  private box2PendingCutSpansSrc(): TimeSpan[] {
    return mergeSpans(
      [...this.b2PendingWords]
        .map((id) => this.findWord(id))
        .filter((w): w is DemoWordToken => Boolean(w))
        .map((w) => ({ startMs: w.startMs, endMs: w.endMs }))
    );
  }

  private syncBox2FromBox1(): void {
    const edits = this.box1Edits();
    this.b2CutSpans = edits.cutSpans;
    this.b2CutWords = edits.cutWords;
    this.b2BleepSpans = edits.bleepSpans;
    this.b2BleepWords = edits.bleepWords;
    this.b2PendingWords = new Set();
    this.rebuildBox2Stitched();
  }

  private pulseBox2(): void {
    this.elB2Box.classList.remove('is-pulsing');
    void this.elB2Box.offsetWidth;
    this.elB2Box.classList.add('is-pulsing');
  }

  private pushB2Undo(): void {
    this.b2UndoStack.push({
      b1ActiveIds: [...this.box1ActiveIds],
      b1UserCutWords: [...this.box1UserCutWords],
      cutSpans: this.b2CutSpans.map((s) => ({ ...s })),
      cutWords: [...this.b2CutWords],
      bleepSpans: this.b2BleepSpans.map((s) => ({ ...s })),
      bleepWords: [...this.b2BleepWords],
    });
    if (this.b2UndoStack.length > 30) this.b2UndoStack.shift();
  }

  private undoBox2(): void {
    const snap = this.b2UndoStack.pop();
    if (!snap) return;
    this.box1ActiveIds = new Set(snap.b1ActiveIds);
    this.box1UserCutWords = new Set(snap.b1UserCutWords);
    this.b2CutSpans = snap.cutSpans;
    this.b2CutWords = new Set(snap.cutWords);
    this.b2BleepSpans = snap.bleepSpans;
    this.b2BleepWords = new Set(snap.bleepWords);
    this.b2PendingWords = new Set();
    this.hideB1Menu();
    this.rebuildBox2Stitched();
    this.renderAll();
  }

  private rebuildBox2Stitched(): void {
    this.b2Stitched = buildStitchedTimeline(
      DEMO_CLIP.durationMs,
      this.b2CutSpans,
      DEMO_CLIP.waveformPeaks,
      DEMO_CLIP.waveformBodies,
      180
    );
  }

  private renderAll(): void {
    this.renderBox1();
    this.renderBox2();
  }

  private renderBox1(): void {
    const { cutSpans, bleepSpans } = this.box1Edits();
    const cutMs = cutSpans.reduce((a, r) => a + (r.endMs - r.startMs), 0);
    const savedPct = Math.round((cutMs / DEMO_CLIP.durationMs) * 100);
    const keptMs = Math.max(0, DEMO_CLIP.durationMs - cutMs);
    this.elB1Pct.textContent = `${savedPct}%`;
    this.elB1Sub.textContent = `planned cut · ${fmtSec(keptMs)}`;
    this.waves[1].update({ cutSpans, bleepSpans });
    this.txEls[1].innerHTML = buildBox1TranscriptHtml(this.suggestions, this.box1ActiveIds, this.box1UserCutWords, null);
  }

  private renderBox2(): void {
    this.elB2Undo.hidden = this.b2UndoStack.length === 0;
    const st = this.b2Stitched;
    const savedPct = Math.round(((DEMO_CLIP.durationMs - st.durationMs) / DEMO_CLIP.durationMs) * 100);
    const pendingStitched = mapSpansToStitched(st.segments, this.box2PendingCutSpansSrc());
    const pendingMs = pendingStitched.reduce((a, r) => a + (r.endMs - r.startMs), 0);
    const projectedPct = Math.min(99, savedPct + Math.round((pendingMs / DEMO_CLIP.durationMs) * 100));
    const hasPending = this.b2PendingWords.size > 0;

    const finalMs = Math.max(0, st.durationMs - (hasPending ? pendingMs : 0));
    const finalPct = hasPending ? projectedPct : savedPct;
    this.elB2Pct.textContent = `${finalPct}%`;
    this.elB2Sub.textContent = `cut · ${fmtSec(finalMs)}`;

    this.waves[2].update({
      durationMs: st.durationMs,
      scaleDurationMs: DEMO_CLIP.durationMs,
      playheadMs: 0,
      peaks: st.peaks,
      bodies: st.bodies,
      cutSpans: pendingStitched,
      bleepSpans: mapSpansToStitched(st.segments, this.b2BleepSpans),
      seamMarksMs: st.seamOutMs,
    });

    const keptIds = new Set(this.box2KeptWords().map((w) => w.id));
    this.txEls[2].innerHTML = buildBox2TranscriptHtml(
      keptIds,
      this.b2PendingWords,
      this.b2SelectedWords,
      this.b2BleepWords,
      null
    );
    this.positionB2Menu();
  }
}
