import './styles/vasu.css';
import './styles/spatial.css';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;

varying vec2 vUv;
uniform vec2 uRes;
uniform float uHour;   // 0.0 .. 24.0
uniform float uDark;   // 0.0 = pure white + fresh California sky squares, 1.0 = spatial Pacific midnight
uniform float uScroll; // gentle vertical parallax

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// ---------------------------------------------------------------------------
// 24-Hour Solar / Lunar Arc
// ---------------------------------------------------------------------------
vec3 getSkyArc(float hour, float dark) {
  float dayPhase = clamp((hour - 6.0) / 12.5, 0.0, 1.0) * 2.0 - 1.0;
  float nightHour = hour < 6.0 ? hour + 24.0 : hour;
  float nightPhase = clamp((nightHour - 18.5) / 11.5, 0.0, 1.0) * 2.0 - 1.0;

  float phase = mix(dayPhase, nightPhase, dark);
  float elevNorm = cos(phase * 1.5707963);
  float afternoon = smoothstep(-0.15, 0.85, dayPhase);
  return vec3(phase, elevNorm, afternoon);
}

// ---------------------------------------------------------------------------
// Modern Spatial California Clear-Sky Window Light (Clean Matte Gallery Surface)
// Pure #FFFFFF reading space on the left + crisp, silky sky-blue window squares
// purposefully framing the product showcase on the right and moving over 24h.
// Returns vec3(skySquareMask [0..1], sashMullion [0..1], softAtmosphericGlow [0..1])
// ---------------------------------------------------------------------------
vec3 sampleModernSunlight(vec2 uv, float aspect, vec3 arc) {
  float phase = arc.x;      // -1 = Morning (East/Right), 0 = Noon, +1 = Afternoon (West/Left)
  float elevNorm = arc.y;

  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  p.y -= uScroll * 0.12;

  // Natural physical slant & elongation across the gallery wall
  float slant = phase * 0.38;
  float stretchY = mix(1.56, 1.0, elevNorm);

  // Purposefully staged toward the right product showcase so hero typography stays serene pure white
  float beamCenterX = (0.24 - phase * 0.28) * aspect;
  float wx = (p.x - beamCenterX) - p.y * slant;
  float wy = p.y / stretchY;

  // Ultra-clean optical penumbra: crisp near top architectural reveal, silky diffused below
  float penumbra = mix(0.044, 0.020, elevNorm) + (1.0 - uv.y) * 0.042;

  // Grand 2x2 architectural skylight / studio window aperture
  float halfW = mix(0.56, 0.70, elevNorm);
  float halfH = 0.58;
  float winX = 1.0 - smoothstep(halfW - penumbra * 1.4, halfW + penumbra * 1.4, abs(wx));
  float winY = 1.0 - smoothstep(halfH - penumbra * 1.6, halfH + penumbra * 1.6, abs(wy - 0.06));
  float windowOpen = clamp(winX * winY, 0.0, 1.0);

  // Calm hero typography protection (left upper hero stays 100% pure crisp white)
  float heroCopyMask = smoothstep(0.32, 0.56, uv.x) + smoothstep(0.44, 0.16, uv.y) * 0.85;
  windowOpen *= clamp(heroCopyMask, 0.0, 1.0);

  // Clean minimalist architectural mullion & transom bars (razor-clean geometry)
  float vMullion = 1.0 - smoothstep(0.014, 0.028 + penumbra * 0.45, abs(wx));
  float hTransom = 1.0 - smoothstep(0.012, 0.025 + penumbra * 0.45, abs(wy - 0.16));
  float sashBar  = clamp(max(vMullion, hTransom) * 0.92, 0.0, 1.0);

  // Broad, silky ambient sky glow gently radiating behind the frosted Liquid Glass cards
  float glowX = 1.0 - smoothstep(halfW * 0.7, halfW * 1.45, abs(wx));
  float glowY = 1.0 - smoothstep(halfH * 0.7, halfH * 1.45, abs(wy - 0.06));
  float ambientGlow = clamp(glowX * glowY * clamp(heroCopyMask, 0.0, 1.0), 0.0, 1.0);

  float skySquares = clamp(windowOpen * (1.0 - sashBar), 0.0, 1.0);
  float sashMask   = clamp(windowOpen * sashBar, 0.0, 1.0);
  return vec3(skySquares, sashMask, ambientGlow);
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec3 arc = getSkyArc(uHour, uDark);
  float elevNorm = arc.y;
  float afternoon = arc.z;

  vec3 light = sampleModernSunlight(vUv, aspect, arc);
  float skySquares  = light.x;
  float sashMask    = light.y;
  float ambientGlow = light.z;

  // Vertical clear-sky luminance gradient inside the squares (brighter near horizon, crisper azure overhead)
  float skyGrad = smoothstep(0.0, 1.0, vUv.y);

  // Whisper-fine modern anti-banding micro-grain (ZERO dated fabric/linen crosshatch!)
  float grain = (hash21(gl_FragCoord.xy * 0.9) - 0.5);

  // -------------------------------------------------------------------------
  // LIGHT MODE: 2026 Spatial Minimalism — Pure #FFFFFF Matte Gallery Wall
  //             + Silky, Radiant California Clear-Sky Blue Window Squares
  // -------------------------------------------------------------------------
  vec3 pureWhite = vec3(1.000, 1.000, 1.000);

  // Crisp, airy, modern California sky blues (luminous azure overhead -> soft mist-blue below)
  vec3 morningPane   = mix(vec3(0.912, 0.962, 1.000), vec3(0.835, 0.925, 1.000), skyGrad);
  vec3 noonPane      = mix(vec3(0.898, 0.955, 1.000), vec3(0.815, 0.915, 1.000), skyGrad);
  vec3 afternoonPane = mix(vec3(0.926, 0.956, 0.998), vec3(0.855, 0.918, 0.996), skyGrad);
  vec3 skyPaneCol    = mix(mix(morningPane, afternoonPane, afternoon), noonPane, elevNorm * 0.72);

  // Whisper-soft atmospheric sky bloom right around the window edges
  vec3 lightCol = mix(pureWhite, vec3(0.962, 0.984, 1.000), ambientGlow * 0.45);
  // Crisp California sky squares
  lightCol = mix(lightCol, skyPaneCol, skySquares * mix(0.88, 1.0, elevNorm));
  // Clean pure #FFFFFF mullions slicing across the blue squares
  lightCol = mix(lightCol, pureWhite, sashMask);
  lightCol += grain * 0.0035;

  // -------------------------------------------------------------------------
  // DARK MODE: Deep Spatial Pacific Midnight (#050B16) + Luminous Sapphire Panes
  // -------------------------------------------------------------------------
  vec3 midnightBase = vec3(0.020, 0.043, 0.086); // #050B16 deep spatial sapphire
  vec3 moonGlow     = vec3(0.042, 0.088, 0.165);
  vec3 moonSquare   = mix(vec3(0.095, 0.195, 0.345), vec3(0.145, 0.275, 0.455), skyGrad);

  vec3 darkCol = mix(midnightBase, moonGlow, ambientGlow * 0.55);
  darkCol = mix(darkCol, moonSquare, skySquares * 0.92);
  darkCol = mix(darkCol, midnightBase, sashMask);
  darkCol += grain * 0.007;

  vec3 finalCol = mix(lightCol, darkCol, smoothstep(0.0, 1.0, uDark));
  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('Modern sunlight shader error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function getLocalHour(): number {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

function hourToDark(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.25 && h <= 6.75) {
    const t = (h - 5.25) / 1.5;
    return 1 - t * t * (3 - 2 * t);
  }
  if (h > 6.75 && h < 18.0) return 0;
  if (h >= 18.0 && h <= 19.5) {
    const t = (h - 18.0) / 1.5;
    return t * t * (3 - 2 * t);
  }
  return 1;
}

function hourToPhase(hour: number, dark: number): number {
  const h = ((hour % 24) + 24) % 24;
  const dayPhase = Math.min(1, Math.max(0, (h - 6.0) / 12.5)) * 2.0 - 1.0;
  const nightH = h < 6.0 ? h + 24.0 : h;
  const nightPhase = Math.min(1, Math.max(0, (nightH - 18.5) / 11.5)) * 2.0 - 1.0;
  return dayPhase * (1 - dark) + nightPhase * dark;
}

function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = String(Math.floor(h)).padStart(2, '0');
  const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface DayState {
  playing: boolean;
  paused: boolean;
  hour: number;
}

function getInitialHour(): number {
  const param = new URLSearchParams(window.location.search).get('hour');
  if (param !== null) {
    const parsed = Number.parseFloat(param);
    if (Number.isFinite(parsed)) return ((parsed % 24) + 24) % 24;
  }
  return getLocalHour();
}

const hasUrlHour = new URLSearchParams(window.location.search).has('hour');

const dayState: DayState = {
  playing: false,
  paused: hasUrlHour,
  hour: getInitialHour(),
};

let requestRender: () => void = () => {};

function emitDayState(): void {
  window.dispatchEvent(new CustomEvent<DayState>('vasu:sun-state', { detail: { ...dayState } }));
  requestRender();
}

function togglePlayDay(): void {
  if (!dayState.playing && !dayState.paused) {
    dayState.hour = 7.0;
    dayState.playing = true;
    dayState.paused = false;
  } else if (dayState.playing) {
    dayState.playing = false;
    dayState.paused = true;
  } else {
    dayState.playing = true;
    dayState.paused = false;
  }
  emitDayState();
}

function toggleDayNight(): void {
  const isNight = hourToDark(dayState.hour) > 0.5;
  dayState.hour = isNight ? 9.25 : 21.5;
  dayState.playing = false;
  dayState.paused = true;
  emitDayState();
}

function mountModernSunlight(): void {
  const canvas = document.createElement('canvas');
  canvas.id = 'sunlight-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  let program: WebGLProgram | null = null;
  let uRes: WebGLUniformLocation | null = null;
  let uHour: WebGLUniformLocation | null = null;
  let uDark: WebGLUniformLocation | null = null;
  let uScroll: WebGLUniformLocation | null = null;

  if (gl) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (vs && fs) {
      program = gl.createProgram();
      if (program) {
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const aPos = gl.getAttribLocation(program, 'aPos');
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

          uRes = gl.getUniformLocation(program, 'uRes');
          uHour = gl.getUniformLocation(program, 'uHour');
          uDark = gl.getUniformLocation(program, 'uDark');
          uScroll = gl.getUniformLocation(program, 'uScroll');
        } else {
          program = null;
        }
      }
    }
  }

  if (gl && program) {
    document.body.prepend(canvas);
  }

  let scrollNorm = 0;
  let currentDark = hourToDark(dayState.hour);
  let rafId: number | null = null;
  let lastFrame = performance.now();
  const root = document.documentElement;

  const drawFrame = (): void => {
    const phase = hourToPhase(dayState.hour, currentDark);
    const elev = Math.cos(phase * Math.PI * 0.5);

    const shadowX = phase * 18;
    const shadowY = 18 + (1 - elev) * 10;
    const isDark = currentDark > 0.5;

    root.style.setProperty('--sun-dark', currentDark.toFixed(4));
    root.style.setProperty('--sun-shadow-x', `${shadowX.toFixed(1)}px`);
    root.style.setProperty('--sun-shadow-y', `${shadowY.toFixed(1)}px`);
    root.classList.toggle('is-dark-sunlight', isDark);
    document.body.classList.toggle('is-dark-sunlight', isDark);

    if (gl && program) {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uHour, dayState.hour);
      gl.uniform1f(uDark, currentDark);
      gl.uniform1f(uScroll, scrollNorm);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!canvas.classList.contains('is-ready')) {
        canvas.classList.add('is-ready');
      }
    }
  };

  const step = (now: number): void => {
    rafId = null;
    const dt = Math.min(0.1, (now - lastFrame) * 0.001);
    lastFrame = now;

    if (dayState.playing) {
      dayState.hour = (dayState.hour + dt * 1.333) % 24;
      window.dispatchEvent(new CustomEvent<DayState>('vasu:sun-state', { detail: { ...dayState } }));
    } else if (!dayState.paused) {
      dayState.hour = getLocalHour();
    }

    const targetDark = hourToDark(dayState.hour);
    const diff = targetDark - currentDark;
    if (Math.abs(diff) < 0.002) {
      currentDark = targetDark;
    } else {
      currentDark += diff * 0.14;
    }

    drawFrame();

    if (dayState.playing || Math.abs(targetDark - currentDark) >= 0.002) {
      rafId = requestAnimationFrame(step);
    }
  };

  requestRender = (): void => {
    if (rafId === null) {
      lastFrame = performance.now();
      rafId = requestAnimationFrame(step);
    }
  };

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    requestRender();
  };

  const updateScroll = (): void => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollNorm = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    requestRender();
  };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('scroll', updateScroll, { passive: true });

  window.setInterval(() => {
    if (!dayState.playing && !dayState.paused) {
      requestRender();
    }
  }, 30_000);

  resize();
  updateScroll();
}

function mountFloatingControls(): void {
  const wrap = document.createElement('div');
  wrap.className = 'vasu-floating-actions';

  const group = document.createElement('div');
  group.className = 'vasu-sun-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Sunlight controls');

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'vasu-sun-group-btn vasu-sun-icon-btn';
  modeBtn.setAttribute('aria-label', 'Switch Day and Night');
  modeBtn.title = 'Day / Night (D)';
  modeBtn.textContent = hourToDark(dayState.hour) > 0.5 ? '☀' : '☾';
  modeBtn.addEventListener('click', toggleDayNight);

  const dayBtn = document.createElement('button');
  dayBtn.type = 'button';
  dayBtn.className = 'vasu-sun-group-btn';
  dayBtn.setAttribute('aria-label', 'Play 24-hour sun timelapse');
  dayBtn.title = 'Play 24h timelapse (P)';
  dayBtn.setAttribute('aria-pressed', 'false');
  dayBtn.textContent = hasUrlHour ? `▶ ${formatHour(dayState.hour)}` : '▶';
  dayBtn.addEventListener('click', togglePlayDay);

  window.addEventListener('vasu:sun-state', (ev: Event) => {
    const { playing, paused, hour } = (ev as CustomEvent<DayState>).detail;
    dayBtn.setAttribute('aria-pressed', String(playing));
    const clock = formatHour(hour);
    dayBtn.textContent = playing ? `⏸ ${clock}` : paused ? `▶ ${clock}` : '▶';
    modeBtn.textContent = hourToDark(hour) > 0.5 ? '☀' : '☾';
  });

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      togglePlayDay();
    } else if (e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      toggleDayNight();
    }
  });

  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.className = 'vasu-scroll-top';
  topBtn.setAttribute('aria-label', 'Jump back to top');
  topBtn.textContent = '↑ Top';
  topBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  group.append(modeBtn, dayBtn);
  wrap.append(group, topBtn);
  document.body.append(wrap);

  const sync = (): void => {
    topBtn.classList.toggle('is-visible', window.scrollY > 240);
  };
  window.addEventListener('scroll', sync, { passive: true });
  sync();
}

const scheduleIdle = (cb: () => void): void => {
  const ric = (globalThis as { requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(cb, { timeout: 200 });
  } else {
    globalThis.setTimeout(cb, 0);
  }
};

mountFloatingControls();
scheduleIdle(mountModernSunlight);
