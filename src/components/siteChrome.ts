import {
  type DayTimelapseState,
  cycleAmbientDesign,
  mountAmbientLightCanvas,
  toggleDayTimelapse,
} from './ambientLightCanvas';

let isNavigating = false;

export function hydrateVasuPage(): void {
  mountAmbientLightCanvas();
  mountKeybar();
  mountScrollTopButton();
  hydrateTranscriptDemo();
  bindSoftNavigation();
  bindKeyboardNavigation();
}

function mountKeybar(): void {
  if (document.querySelector('.vasu-keybar')) return;

  const bar = document.createElement('footer');
  bar.className = 'vasu-keybar';
  bar.setAttribute('aria-label', 'Keyboard shortcuts');

  const quickOpen = document.createElement('span');
  quickOpen.className = 'vasu-keybar-item';
  quickOpen.innerHTML = `<kbd class="vasu-keycap">1-9</kbd><span>Quick open any page</span>`;
  bar.append(quickOpen);

  const lightBtn = document.createElement('button');
  lightBtn.type = 'button';
  lightBtn.className = 'vasu-keybar-item vasu-keybar-btn';
  lightBtn.innerHTML = `<kbd class="vasu-keycap">L</kbd><span>Change look</span>`;
  lightBtn.addEventListener('click', () => {
    cycleAmbientDesign();
  });
  bar.append(lightBtn);

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'vasu-keybar-item vasu-keybar-btn';
  const playKey = document.createElement('kbd');
  playKey.className = 'vasu-keycap';
  playKey.textContent = 'P';
  const playLabel = document.createElement('span');
  playLabel.textContent = 'Play Day';
  playBtn.append(playKey, playLabel);
  playBtn.setAttribute('aria-pressed', 'false');
  playBtn.addEventListener('click', () => {
    toggleDayTimelapse();
  });
  window.addEventListener('vasu:timelapse-state', (ev: Event) => {
    const { playing, paused, hour } = (ev as CustomEvent<DayTimelapseState>).detail;
    playBtn.setAttribute('aria-pressed', String(playing));
    const hh = String(Math.floor(hour)).padStart(2, '0');
    const mm = String(Math.floor((hour % 1) * 60)).padStart(2, '0');
    const nextLabel = playing ? `Pause Day (${hh}:${mm})` : paused ? `Resume Day (${hh}:${mm})` : 'Play Day';
    if (playLabel.textContent !== nextLabel) playLabel.textContent = nextLabel;
  });
  bar.append(playBtn);

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'vasu-keybar-item vasu-keybar-btn';
  backBtn.innerHTML = `<kbd class="vasu-keycap">Esc</kbd><span>← Back</span>`;
  backBtn.addEventListener('click', () => {
    window.history.back();
  });
  bar.append(backBtn);

  document.body.append(bar);
}

function mountScrollTopButton(): void {
  if (document.querySelector('.vasu-scroll-top')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vasu-scroll-top';
  btn.setAttribute('aria-label', 'Jump back to top');
  btn.textContent = '↑ Top';
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.body.append(btn);

  const sync = (): void => {
    btn.classList.toggle('is-visible', window.scrollY > 240);
  };
  window.addEventListener('scroll', sync, { passive: true });
  sync();
}

function hydrateTranscriptDemo(): void {
  const btn = document.querySelector<HTMLButtonElement>('[data-vasu-cut-toggle]');
  const status = document.querySelector<HTMLElement>('[data-vasu-cut-status]');
  if (!btn || !status || btn.dataset.bound === '1') return;

  btn.dataset.bound = '1';
  let cut = false;
  btn.addEventListener('click', () => {
    cut = !cut;
    btn.classList.toggle('is-cut', cut);
    btn.setAttribute('aria-pressed', String(cut));
    status.textContent = cut
      ? 'Cut planned — 1.4s trimmed. Original video untouched.'
      : 'Click the red phrase to plan a reversible cut';
  });
}

async function navigateTo(href: string, pushState = true): Promise<void> {
  if (isNavigating) return;
  const targetUrl = new URL(href, window.location.href);
  if (targetUrl.origin !== window.location.origin) {
    window.location.href = href;
    return;
  }
  if (targetUrl.pathname === window.location.pathname && targetUrl.hash) {
    return;
  }

  isNavigating = true;
  const currentStage = document.querySelector<HTMLElement>('.vasu-stage');

  try {
    if (currentStage) currentStage.classList.add('is-fading');
    const [res] = await Promise.all([
      fetch(targetUrl.href, { credentials: 'same-origin' }),
      new Promise((r) => setTimeout(r, 110)),
    ]);
    if (!res.ok) {
      window.location.href = targetUrl.href;
      return;
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nextStage = doc.querySelector<HTMLElement>('.vasu-stage');

    if (!nextStage || !currentStage) {
      window.location.href = targetUrl.href;
      return;
    }

    document.title = doc.title;
    currentStage.className = nextStage.className;
    currentStage.innerHTML = nextStage.innerHTML;

    if (pushState) {
      window.history.pushState({ href: targetUrl.href }, '', targetUrl.href);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    hydrateTranscriptDemo();

    requestAnimationFrame(() => {
      currentStage.classList.remove('is-fading');
    });
  } catch {
    window.location.href = targetUrl.href;
  } finally {
    isNavigating = false;
  }
}

function bindSoftNavigation(): void {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const anchor = (e.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || anchor.target === '_blank') return;

    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;

    e.preventDefault();
    void navigateTo(url.href, true);
  });

  window.addEventListener('popstate', () => {
    void navigateTo(window.location.href, false);
  });
}

function bindKeyboardNavigation(): void {
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key.toLowerCase();
    if (k === '1') void navigateTo('/index.html');
    else if (k === '2') void navigateTo('/features.html');
    else if (k === '3') void navigateTo('/why-us.html');
    else if (k === '4') void navigateTo('/manifesto.html');
    else if (k === '5' || k === 'd') void navigateTo('/download.html');
    else if (k === 'l') cycleAmbientDesign();
    else if (k === 'p') toggleDayTimelapse();
    else if (k === 'escape') window.history.back();
  });
}
