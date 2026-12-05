// Minimal, airy 2-Card HTML builders — Card 1 (Predicted cuts + Enhance) & Card 2 (Cleaned + Swipe to cut more).
import { DEMO_CLIP, type DemoSuggestion, type DemoWordToken } from './demoData';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function fmtSec(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildThreeBoxShellHtml(): string {
  return `
    <div class="tb-grid" role="region" aria-label="Three-step Vasu audio editing and export demo">
      <!-- STEP 1: Predicted cuts -->
      <div class="tb-col">
        <p class="tb-col-head">
          <span class="tb-step-tag">Step 1:</span> Drop in a video. Vasu transcribes English and nine Indian languages, labels speakers, and marks the cuts.
        </p>
        <section class="tb-box" data-box="1" aria-label="Step 1: Predicted cuts">
          <header class="tb-head-row">
            <div class="tb-metric-group">
              <strong class="tb-metric is-green" data-b1-pct></strong>
              <span class="tb-metric-note" data-b1-sub></span>
            </div>
            <div class="tb-wave-wrap">
              <canvas class="tb-wave-canvas" data-wave="1"></canvas>
            </div>
          </header>
          <div class="tb-transcript" data-tx="1"></div>
          <div class="tb-float-menu" data-b1-menu hidden>
            <button type="button" class="tb-float-cut" data-b1-cut>
              <span>Cut</span>
              <kbd>⌫</kbd>
            </button>
          </div>
        </section>
      </div>

      <div class="tb-arrow" aria-hidden="true"><span>→</span></div>

      <!-- STEP 2: Cleaned & interactive -->
      <div class="tb-col">
        <p class="tb-col-head">
          <span class="tb-step-tag">Step 2:</span> After AI has cleaned, you can manually edit more.
        </p>
        <section class="tb-box tb-box-final" data-box="2" aria-label="Step 2: Cleaned recording">
          <header class="tb-head-row">
            <div class="tb-metric-group">
              <strong class="tb-metric is-blue" data-b2-pct></strong>
              <span class="tb-metric-note" data-b2-sub></span>
            </div>
            <div class="tb-wave-wrap">
              <canvas class="tb-wave-canvas" data-wave="2"></canvas>
            </div>
            <button type="button" class="tb-undo-btn" data-b2-undo hidden title="Undo">↺</button>
          </header>
          <div class="tb-transcript" data-tx="2"></div>
          <div class="tb-float-menu" data-b2-menu hidden>
            <button type="button" class="tb-float-cut" data-b2-cut>
              <span>Cut</span>
              <kbd>⌫</kbd>
            </button>
          </div>
        </section>
      </div>

      <div class="tb-arrow" aria-hidden="true"><span>→</span></div>

      <!-- STEP 3: Export (2 standalone sub-cards) -->
      <div class="tb-col">
        <p class="tb-col-head">
          <span class="tb-step-tag">Step 3:</span>
        </p>
        <div class="tb-export-stack" data-box="3" aria-label="Step 3: Export options">
          <div class="tb-export-card">
            <span class="tb-export-top">
              <span class="tb-export-title">Publish yourself</span>
            </span>
            <span class="tb-export-desc">Tighter videos keep people watching.</span>
            <span class="tb-export-tags">
              <span>MP4</span><span>Captions (SRT)</span><span>Balanced audio</span>
            </span>
          </div>
          <div class="tb-export-card">
            <span class="tb-export-top">
              <span class="tb-export-title">Send to video editor</span>
            </span>
            <span class="tb-export-desc">Hand over an editable sequence. Not just an MP4.</span>
            <span class="tb-export-tags">
              <span>FCPXML</span><span>Premiere XML</span><span>OTIO</span><span>Audio stems</span>
            </span>
            <span class="tb-nle-row">
              <span class="tb-nle-item">
                <img class="tb-nle-ico" src="/logos/final-cut-pro.svg" alt="Final Cut Pro" width="28" height="28" />
              </span>
              <span class="tb-nle-item">
                <img class="tb-nle-ico" src="/logos/premiere-pro.svg" alt="Adobe Premiere Pro" width="28" height="28" />
              </span>
              <span class="tb-nle-item">
                <img class="tb-nle-ico" src="/logos/davinci-resolve.svg" alt="DaVinci Resolve" width="28" height="28" />
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function buildBox1TranscriptHtml(
  suggestions: DemoSuggestion[],
  activeIds: Set<string>,
  userCutWordIds: Set<string>,
  spokenWordId: string | null
): string {
  const sugForWord = (wid: string): DemoSuggestion | undefined => suggestions.find((s) => s.wordIds.includes(wid));
  const sugForGap = (gid: string): DemoSuggestion | undefined => suggestions.find((s) => s.gapId === gid);

  return DEMO_CLIP.paragraphs
    .map((p) => {
      const tokens = p.tokens
        .map((t) => {
          if (t.type === 'gap') {
            if (t.kind === 'speech_without_words') return '';
            const sug = sugForGap(t.id);
            if (!sug) return `<span class="tb-pause">${t.durationSec.toFixed(1)}s</span> `;
            const active = activeIds.has(sug.id);
            return `<button type="button" class="tb-pause tb-ai-chip ${active ? 'is-cut' : 'is-kept'}" data-b1-sug="${sug.id}">${t.durationSec.toFixed(1)}s</button> `;
          }
          const sug = sugForWord(t.id);
          const spoken = spokenWordId === t.id ? ' is-spoken' : '';
          if (userCutWordIds.has(t.id)) {
            return `<span class="tb-word is-user-cut${spoken}" data-b1-word="${t.id}" data-b1-usercut="${t.id}" title="Click to restore">${escapeHtml(t.text)}</span> `;
          }
          if (!sug) return `<span class="tb-word${spoken}" data-b1-word="${t.id}">${escapeHtml(t.text)}</span> `;
          const active = activeIds.has(sug.id);
          const cls = sug.op === 'bleep'
            ? (active ? 'is-bleep' : 'is-kept-ai')
            : (active ? 'is-cut-ai' : 'is-kept-ai');
          return `<span class="tb-word ${cls}${spoken}" data-b1-word="${t.id}" data-b1-sug="${sug.id}" title="${escapeHtml(sug.title)} — click to toggle">${escapeHtml(t.text)}</span> `;
        })
        .join('');
      return `<p class="tb-para">${tokens}</p>`;
    })
    .join('');
}

export function buildBox2TranscriptHtml(
  keptWordIds: Set<string>,
  pendingCutWordIds: Set<string>,
  selectedWordIds: Set<string>,
  bleepWordIds: Set<string>,
  spokenWordId: string | null
): string {
  const blocks = DEMO_CLIP.paragraphs
    .map((p) => {
      const words = p.tokens.filter((t): t is DemoWordToken => t.type === 'word' && keptWordIds.has(t.id));
      if (words.length === 0) return '';
      const html = words
        .map((w) => {
          const text = w.suggestedSpelling ?? w.text;
          const cls = ['tb-word', 'is-editable'];
          if (pendingCutWordIds.has(w.id)) cls.push('is-user-cut');
          if (selectedWordIds.has(w.id)) cls.push('is-selected-demo');
          if (bleepWordIds.has(w.id)) cls.push('is-bleep-clean');
          if (spokenWordId === w.id) cls.push('is-spoken');
          return `<span class="${cls.join(' ')}" data-b2-word="${w.id}">${escapeHtml(bleepWordIds.has(w.id) ? 'bleep' : text)}</span> `;
        })
        .join('');
      return `<p class="tb-para">${html}</p>`;
    })
    .filter(Boolean)
    .join('');

  return blocks || `<p class="tb-para tb-empty-line">All cut. Click ↺ to undo.</p>`;
}
