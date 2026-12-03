import {
  type DayTimelapseState,
  cycleAmbientDesign,
  mountAmbientLightCanvas,
  toggleDayTimelapse,
} from './ambientLightCanvas';

let isNavigating = false;

export function hydrateVasuPage(): void {
  mountAmbientLightCanvas();
  mountScrollTopButton();
  hydrateTranscriptDemo();
  bindSoftNavigation();
  bindKeyboardNavigation();
}

function mountScrollTopButton(): void {
  if (document.querySelector('.vasu-floating-actions')) return;

  const wrap = document.createElement('div');
  wrap.className = 'vasu-floating-actions';

  const lookBtn = document.createElement('button');
  lookBtn.type = 'button';
  lookBtn.className = 'vasu-float-pill';
  lookBtn.setAttribute('aria-label', 'Change look');
  lookBtn.title = 'Change look (L)';
  lookBtn.textContent = '🔄';
  lookBtn.addEventListener('click', () => {
    cycleAmbientDesign();
  });

  const dayBtn = document.createElement('button');
  dayBtn.type = 'button';
  dayBtn.className = 'vasu-float-pill';
  dayBtn.setAttribute('aria-label', 'Play Day');
  dayBtn.title = 'Play Day (P)';
  dayBtn.setAttribute('aria-pressed', 'false');
  dayBtn.textContent = '⏾ ☀️ ⏾';
  dayBtn.addEventListener('click', () => {
    toggleDayTimelapse();
  });
  window.addEventListener('vasu:timelapse-state', (ev: Event) => {
    const { playing, paused, hour } = (ev as CustomEvent<DayTimelapseState>).detail;
    dayBtn.setAttribute('aria-pressed', String(playing));
    const hh = String(Math.floor(hour)).padStart(2, '0');
    const mm = String(Math.floor((hour % 1) * 60)).padStart(2, '0');
    dayBtn.textContent = playing ? `⏸ ${hh}:${mm}` : paused ? `▶ ${hh}:${mm}` : '⏾ ☀️ ⏾';
  });

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vasu-scroll-top';
  btn.setAttribute('aria-label', 'Jump back to top');
  btn.textContent = '↑ Top';
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  wrap.append(lookBtn, dayBtn, btn);
  document.body.append(wrap);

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
    if (k === 'l') cycleAmbientDesign();
    else if (k === 'p') toggleDayTimelapse();
  });
}
