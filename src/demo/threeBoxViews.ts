// Ultra-clean side-by-side 3-Box HTML builders.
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
    <div class="tb-grid" role="region" aria-label="Three-step Vasu audio editing demo">
      <!-- BOX 1: Original -->
      <section class="tb-box" data-box="1" aria-labelledby="tb-title-1">
        <header class="tb-head">
          <div class="tb-head-id">
            <span class="tb-step-num">1</span>
            <h2 id="tb-title-1" class="tb-title">Original</h2>
          </div>
          <div class="tb-head-acts">
            <button type="button" class="tb-play-btn" data-play-box="1" aria-label="Play original audio">
              <span class="tb-play-ico" aria-hidden="true">▶</span>
            </button>
          </div>
        </header>
        <div class="tb-wave-wrap">
          <canvas class="tb-wave-canvas" data-wave="1"></canvas>
        </div>
        <div class="tb-meter">
          <div class="tb-meter-top">
            <strong class="tb-pct">0% <small>cleaned</small></strong>
            <span class="tb-meter-sub">${fmtSec(DEMO_CLIP.durationMs)} raw</span>
          </div>
          <div class="tb-meter-track">
            <span class="tb-bar-raw" style="width:100%"></span>
          </div>
        </div>
        <div class="tb-transcript" data-tx="1"></div>
        <footer class="tb-foot">Full untouched recording</footer>
      </section>

      <div class="tb-flow-arrow" aria-hidden="true">→</div>

      <!-- BOX 2: AI Cuts + Enhance -> Box 3 -->
      <section class="tb-box tb-box-ai" data-box="2" aria-labelledby="tb-title-2">
        <header class="tb-head">
          <div class="tb-head-id">
            <span class="tb-step-num is-green">2</span>
            <h2 id="tb-title-2" class="tb-title">AI cuts</h2>
          </div>
          <div class="tb-head-acts">
            <button type="button" class="tb-play-btn" data-play-box="2" aria-label="Preview AI cuts">
              <span class="tb-play-ico" aria-hidden="true">▶</span>
            </button>
            <button type="button" class="tb-enhance-btn" data-enhance-b2>Enhance →</button>
          </div>
        </header>
        <div class="tb-wave-wrap">
          <canvas class="tb-wave-canvas" data-wave="2"></canvas>
        </div>
        <div class="tb-meter">
          <div class="tb-meter-top">
            <strong class="tb-pct is-green" data-b2-pct></strong>
            <span class="tb-meter-sub" data-b2-sub></span>
          </div>
          <div class="tb-meter-track" data-b2-bar></div>
        </div>
        <div class="tb-transcript" data-tx="2"></div>
        <footer class="tb-foot">Click any cut to toggle · Hit <strong>Enhance</strong></footer>
      </section>

      <div class="tb-flow-arrow" aria-hidden="true">→</div>

      <!-- BOX 3: Cleaned Up + Self-Cut + Enhance in-place -->
      <section class="tb-box tb-box-clean" data-box="3" aria-labelledby="tb-title-3">
        <header class="tb-head">
          <div class="tb-head-id">
            <span class="tb-step-num is-brand">3</span>
            <h2 id="tb-title-3" class="tb-title">Cleaned</h2>
          </div>
          <div class="tb-head-acts">
            <button type="button" class="tb-undo-btn" data-b3-undo hidden title="Undo">↺</button>
            <button type="button" class="tb-play-btn" data-play-box="3" disabled aria-label="Play cleaned audio">
              <span class="tb-play-ico" aria-hidden="true">▶</span>
            </button>
            <button type="button" class="tb-enhance-btn" data-enhance-b3 disabled>Enhance</button>
          </div>
        </header>
        <div class="tb-wave-wrap">
          <canvas class="tb-wave-canvas" data-wave="3"></canvas>
        </div>
        <div class="tb-meter" data-b3-meter>
          <div class="tb-meter-top">
            <strong class="tb-pct is-brand" data-b3-pct>—</strong>
            <span class="tb-meter-sub" data-b3-sub>Hit Enhance in Box 2</span>
          </div>
          <div class="tb-meter-track" data-b3-bar>
            <span class="tb-bar-wait" style="width:100%"></span>
          </div>
        </div>
        <div class="tb-transcript" data-tx="3"></div>
        <footer class="tb-foot" data-b3-foot>Press <strong>Enhance</strong> in Box 2</footer>
      </section>
    </div>
  `;
}

export function buildBox1TranscriptHtml(spokenWordId: string | null): string {
  return DEMO_CLIP.paragraphs
    .map((p) => {
      const sp = DEMO_CLIP.speakers.find((s) => s.id === p.speakerId);
      const tokens = p.tokens
        .map((t) => {
          if (t.type === 'gap') {
            if (t.kind === 'speech_without_words') return `<span class="tb-gap is-quiet">[aside]</span> `;
            return `<span class="tb-gap">[${t.durationSec.toFixed(1)}s]</span> `;
          }
          const spoken = spokenWordId === t.id ? ' is-spoken' : '';
          return `<span class="tb-word${spoken}" data-b1-word="${t.id}">${escapeHtml(t.text)}</span> `;
        })
        .join('');
      return `<p class="tb-para"><b class="tb-sp">${escapeHtml(sp?.suggestedName ?? 'Host')}:</b> ${tokens}</p>`;
    })
    .join('');
}

export function buildBox2TranscriptHtml(
  suggestions: DemoSuggestion[],
  activeIds: Set<string>,
  spokenWordId: string | null
): string {
  const sugForWord = (wid: string): DemoSuggestion | undefined => suggestions.find((s) => s.wordIds.includes(wid));
  const sugForGap = (gid: string): DemoSuggestion | undefined => suggestions.find((s) => s.gapId === gid);

  return DEMO_CLIP.paragraphs
    .map((p) => {
      const sp = DEMO_CLIP.speakers.find((s) => s.id === p.speakerId);
      const tokens = p.tokens
        .map((t) => {
          if (t.type === 'gap') {
            if (t.kind === 'speech_without_words') {
              return `<span class="tb-gap is-guarded" title="Quiet voice kept safe">[voice kept]</span> `;
            }
            const sug = sugForGap(t.id);
            if (!sug) return `<span class="tb-gap">[${t.durationSec.toFixed(1)}s]</span> `;
            const active = activeIds.has(sug.id);
            return `<button type="button" class="tb-gap tb-ai-chip ${active ? 'is-cut' : 'is-kept'}" data-b2-sug="${sug.id}">[${t.durationSec.toFixed(1)}s]</button> `;
          }
          const sug = sugForWord(t.id);
          const spoken = spokenWordId === t.id ? ' is-spoken' : '';
          if (!sug) return `<span class="tb-word${spoken}" data-b2-word="${t.id}">${escapeHtml(t.text)}</span> `;
          const active = activeIds.has(sug.id);
          const cls = sug.op === 'bleep'
            ? (active ? 'is-bleep' : 'is-kept-ai')
            : (active ? 'is-cut-ai' : 'is-kept-ai');
          return `<span class="tb-word ${cls}${spoken}" data-b2-word="${t.id}" data-b2-sug="${sug.id}" title="${escapeHtml(sug.title)} — click to toggle">${escapeHtml(t.text)}</span> `;
        })
        .join('');
      return `<p class="tb-para"><b class="tb-sp">${escapeHtml(sp?.suggestedName ?? 'Host')}:</b> ${tokens}</p>`;
    })
    .join('');
}

export function buildBox3EmptyHtml(): string {
  return `
    <div class="tb-empty">
      <p>Hit <strong>Enhance →</strong> in Box 2 to strip the cuts and clean the wave here.</p>
      <button type="button" class="tb-empty-cta" data-empty-enhance>Enhance now →</button>
    </div>
  `;
}

export function buildBox3TranscriptHtml(
  keptWordIds: Set<string>,
  pendingCutWordIds: Set<string>,
  bleepWordIds: Set<string>,
  spokenWordId: string | null
): string {
  const blocks = DEMO_CLIP.paragraphs
    .map((p) => {
      const sp = DEMO_CLIP.speakers.find((s) => s.id === p.speakerId);
      const words = p.tokens.filter((t): t is DemoWordToken => t.type === 'word' && keptWordIds.has(t.id));
      if (words.length === 0) return '';
      const html = words
        .map((w) => {
          const text = w.suggestedSpelling ?? w.text;
          const cls = ['tb-word', 'is-editable'];
          if (pendingCutWordIds.has(w.id)) cls.push('is-user-cut');
          if (bleepWordIds.has(w.id)) cls.push('is-bleep-clean');
          if (spokenWordId === w.id) cls.push('is-spoken');
          return `<span class="${cls.join(' ')}" data-b3-word="${w.id}">${escapeHtml(bleepWordIds.has(w.id) ? '[bleep]' : text)}</span> `;
        })
        .join('');
      return `<p class="tb-para"><b class="tb-sp">${escapeHtml(sp?.suggestedName ?? 'Host')}:</b> ${html}</p>`;
    })
    .filter(Boolean)
    .join('');

  return blocks || `<div class="tb-empty"><p>All words cut. Click <strong>↺</strong> to undo.</p></div>`;
}
