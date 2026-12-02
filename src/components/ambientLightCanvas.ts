import {
  AMBIENT_DESIGNS,
  type AmbientDesignId,
  type RGB,
  type SolarLightState,
  evaluateSolarClock,
} from '../lib/solarClock';

const SESSION_KEY = 'vasu.ambientDesign';
let activeDesign: AmbientDesignId | null = null;

export function getActiveAmbientDesign(): AmbientDesignId {
  if (activeDesign) return activeDesign;
  const previous = sessionStorage.getItem(SESSION_KEY) as AmbientDesignId | null;
  const candidates = AMBIENT_DESIGNS.filter((d) => d.id !== previous);
  const pool = candidates.length > 0 ? candidates : AMBIENT_DESIGNS;
  const picked = pool[Math.floor(Math.random() * pool.length)].id;
  activeDesign = picked;
  sessionStorage.setItem(SESSION_KEY, picked);
  return picked;
}

export function setActiveAmbientDesign(id: AmbientDesignId): void {
  activeDesign = id;
  sessionStorage.setItem(SESSION_KEY, id);
  window.dispatchEvent(new CustomEvent<AmbientDesignId>('vasu:ambient-change', { detail: id }));
}

export function cycleAmbientDesign(): AmbientDesignId {
  const current = getActiveAmbientDesign();
  const idx = AMBIENT_DESIGNS.findIndex((d) => d.id === current);
  const next = AMBIENT_DESIGNS[(idx + 1) % AMBIENT_DESIGNS.length].id;
  setActiveAmbientDesign(next);
  return next;
}

export interface DayTimelapseState {
  playing: boolean;
  paused: boolean;
  hour: number;
  phaseLabel: string;
}

const TIMELAPSE_DURATION_MS = 30_000; // Full 24-hour cycle in 30 seconds
let timelapsePlaying = false;
let timelapsePaused = false;
let timelapseElapsedMs = 0;
let timelapseLastTickMs = 0;
const TIMELAPSE_START_HOUR = 0.0; // Start at midnight (00:00)

export function toggleDayTimelapse(): boolean {
  if (timelapsePlaying) {
    // Pause at current simulated hour
    timelapsePlaying = false;
    timelapsePaused = true;
    const simHour = (TIMELAPSE_START_HOUR + (timelapseElapsedMs / TIMELAPSE_DURATION_MS) * 24) % 24;
    const cur = evaluateSolarClock(new Date(), simHour);
    window.dispatchEvent(
      new CustomEvent<DayTimelapseState>('vasu:timelapse-state', {
        detail: { playing: false, paused: true, hour: simHour, phaseLabel: cur.phaseLabel },
      })
    );
    return false;
  }
  // Start fresh or resume from paused hour
  if (!timelapsePaused) {
    timelapseElapsedMs = 0;
  }
  timelapsePlaying = true;
  timelapsePaused = false;
  timelapseLastTickMs = performance.now();
  const simHour = (TIMELAPSE_START_HOUR + (timelapseElapsedMs / TIMELAPSE_DURATION_MS) * 24) % 24;
  const cur = evaluateSolarClock(new Date(), simHour);
  window.dispatchEvent(
    new CustomEvent<DayTimelapseState>('vasu:timelapse-state', {
      detail: { playing: true, paused: false, hour: simHour, phaseLabel: cur.phaseLabel },
    })
  );
  return true;
}

function rgba(c: RGB, a = 1): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
}

let plasterPatternCache: CanvasPattern | null = null;
function getPlasterPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (plasterPatternCache) return plasterPatternCache;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const g = tile.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(128, 128);
  const data = img.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = 128 + ((seed & 63) - 32);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 10;
  }
  g.putImageData(img, 0, 0);
  plasterPatternCache = ctx.createPattern(tile, 'repeat');
  return plasterPatternCache;
}

function drawPeepalLeaf(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  color: RGB,
  alpha: number
): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.strokeStyle = rgba(color, alpha * 0.8);
  g.lineWidth = Math.max(1.5, size * 0.04);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(size * 0.24, 0);
  g.stroke();

  g.translate(size * 0.22, 0);
  g.fillStyle = rgba(color, alpha);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-size * 0.14, -size * 0.44, size * 0.45, -size * 0.5, size * 0.74, -size * 0.1);
  g.quadraticCurveTo(size * 0.92, -size * 0.02, size * 1.18, 0);
  g.quadraticCurveTo(size * 0.92, size * 0.02, size * 0.74, size * 0.1);
  g.bezierCurveTo(size * 0.45, size * 0.5, -size * 0.14, size * 0.44, 0, 0);
  g.fill();
  g.restore();
}

function paintSunlitWall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  m: SolarLightState,
  srcX: number
): void {
  // Architectural matte wall with warm Shutters golden-ochre shade-to-light gradient
  const wallGrad = ctx.createLinearGradient(srcX, 0, w - srcX, h);
  wallGrad.addColorStop(0, rgba(m.wallLit, 1));
  wallGrad.addColorStop(0.5, rgba(m.wallLit, 0.94));
  wallGrad.addColorStop(1, rgba(m.wallShade, 1));
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Radiant sunburst glow from just off-screen in the sun's corner
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const sunCore = ctx.createRadialGradient(srcX, h * 0.04, 4, srcX, h * 0.14, w * 0.48);
  sunCore.addColorStop(0, rgba(m.beamColor, 0.72 * m.beamStrength));
  sunCore.addColorStop(0.45, rgba(m.bloomColor, 0.36 * m.beamStrength));
  sunCore.addColorStop(1, rgba(m.bloomColor, 0));
  ctx.fillStyle = sunCore;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function renderAmbientFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  design: AmbientDesignId,
  m: SolarLightState,
  t: number
): void {
  const dir = m.activeDirX;
  const alt = Math.max(0.12, Math.min(1, m.activeAltDeg / 72));
  // Sun/moon glides smoothly from left (east) across overhead to right (west)
  const srcX = w * (0.5 + dir * 0.42);
  // Keep the architectural pattern anchored in one steady place on the right wing
  const wingX = w * 0.84;

  paintSunlitWall(ctx, w, h, m, srcX);

  ctx.save();
  if (design === 'ashvattha') {
    // Ashvattha · Peepal: sunlit golden backdrop + crisp swaying courtyard leaf shadows anchored on both wings
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(srcX, h * 0.12, 10, w * 0.5, h * 0.55, w * 0.95);
    grad.addColorStop(0, rgba(m.beamColor, 0.84 * m.beamStrength));
    grad.addColorStop(1, rgba(m.beamColor, 0.14));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    const sway = Math.sin(t * 0.55) * 14 + Math.sin(t * 0.28 + 1.1) * 6;
    const shadowShift = -dir * w * 0.045;
    const branches = [
      { ox: w + 12, oy: -10, ex: w * 0.72 + shadowShift + sway, ey: h * 0.64, a: 0.42, blur: 1.6, sgn: -1 },
      { ox: w * 0.9, oy: -12, ex: w * 0.78 + shadowShift + sway * 0.8, ey: h * 0.38, a: 0.32, blur: 2.2, sgn: -1 },
      { ox: -12, oy: h * 0.04, ex: w * 0.22 + shadowShift - sway * 0.6, ey: h * 0.52, a: 0.34, blur: 2.0, sgn: 1 },
    ];
    branches.forEach((b, bi) => {
      ctx.save();
      ctx.filter = `blur(${b.blur}px)`;
      const cx = (b.ox + b.ex) * 0.5;
      const cy = (b.oy + b.ey) * 0.45;
      ctx.strokeStyle = rgba(m.shadowColor, b.a * 0.9);
      ctx.lineWidth = Math.max(2.5, w * 0.0028);
      ctx.beginPath();
      ctx.moveTo(b.ox, b.oy);
      ctx.quadraticCurveTo(cx, cy, b.ex, b.ey);
      ctx.stroke();
      [0.22, 0.46, 0.7, 0.94].forEach((u, ni) => {
        const nx = (1 - u) * (1 - u) * b.ox + 2 * (1 - u) * u * cx + u * u * b.ex;
        const ny = (1 - u) * (1 - u) * b.oy + 2 * (1 - u) * u * cy + u * u * b.ey;
        const sz = Math.max(32, w * 0.046) * (0.85 + (ni % 2) * 0.25);
        const baseA = (bi === 2 ? 0.5 : Math.PI - 0.5);
        drawPeepalLeaf(ctx, nx, ny, sz, baseA - 0.38, m.shadowColor, b.a);
        drawPeepalLeaf(ctx, nx + b.sgn * 8, ny + 8, sz * 0.85, baseA + 0.45, m.shadowColor, b.a * 0.85);
      });
      ctx.restore();
    });
  } else if (design === 'jali') {
    // Jali · Mandapa: crisp carved sandstone diamond/star lattice across the wall & side wings
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = 'blur(1.5px)';
    ctx.fillStyle = rgba(m.beamColor, 0.88 * m.beamStrength);
    const cell = Math.max(46, w * 0.048);
    const skew = -dir * 0.26;
    ctx.translate(wingX, h * 0.48);
    ctx.transform(1, -dir * 0.06, skew, 1, 0, 0);
    for (let r = -5; r <= 5; r++) {
      for (let c = -3; c <= 3; c++) {
        const px = c * cell + (r % 2 ? cell * 0.5 : 0);
        const py = r * cell * 0.88;
        const rad = cell * 0.34;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const rr = k % 2 === 0 ? rad : rad * 0.72;
          const vx = px + Math.cos(a) * rr;
          const vy = py + Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (design === 'arghya') {
    // Arghya & Spanda: luminous sun-vessel glow & crisp breathing ring in the side wing
    ctx.globalCompositeOperation = 'screen';
    const cyc = t % 10;
    const breath = cyc < 4 ? cyc / 4 : 1 - (cyc - 4) / 6;
    const cx = wingX;
    const cy = h * 0.44;
    const rad = Math.min(w * 0.19, h * 0.42) * (0.94 + breath * 0.12);
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    g.addColorStop(0, rgba(m.beamColor, 0.92 * m.beamStrength));
    g.addColorStop(0.62, rgba(m.bloomColor, 0.38 * m.beamStrength));
    g.addColorStop(1, rgba(m.bloomColor, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.filter = 'blur(1.6px)';
    ctx.strokeStyle = rgba(m.beamColor, 0.85 * m.beamStrength);
    ctx.lineWidth = Math.max(3.5, w * 0.004);
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Shanku & Chhaya: ancient sundial declination arcs and crisp gnomon shadow in the side wing
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(srcX, h * 0.12, 10, wingX, h * 0.5, w * 0.75);
    g.addColorStop(0, rgba(m.beamColor, 0.86 * m.beamStrength));
    g.addColorStop(1, rgba(m.beamColor, 0.06));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    const cx = wingX;
    const cy = h * 0.52 + m.declinationNorm * h * 0.05;
    const baseR = Math.min(w * 0.17, h * 0.42);
    ctx.strokeStyle = m.daylight > 0.35 ? rgba(m.shadowColor, 0.42) : rgba(m.beamColor, 0.34);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    const ang = Math.atan2(0.45 + (1 - alt) * 0.35, -dir * 1.35);
    const len = baseR * (0.85 + (1 - alt) * 0.55);
    ctx.filter = 'blur(1.8px)';
    ctx.fillStyle = m.daylight > 0.35 ? rgba(m.shadowColor, 0.45) : 'rgba(8,14,28,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 3);
    ctx.lineTo(cx + 5, cy + 3);
    ctx.lineTo(cx + Math.cos(ang) * len + 12, cy + Math.sin(ang) * len + 9);
    ctx.lineTo(cx + Math.cos(ang) * len - 10, cy + Math.sin(ang) * len - 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Subtle matte plaster grain
  const plaster = getPlasterPattern(ctx);
  if (plaster) {
    ctx.save();
    ctx.fillStyle = plaster;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

export function mountAmbientLightCanvas(): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'vasu-ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => canvas.remove();

  let design = getActiveAmbientDesign();
  let solar = evaluateSolarClock();
  let lastSolarAt = performance.now();
  let lastDrawAt = 0;
  let rafId = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onChange = (ev: Event): void => {
    design = (ev as CustomEvent<AmbientDesignId>).detail;
    if (reduceMotion) draw(performance.now());
  };
  window.addEventListener('vasu:ambient-change', onChange);

  const draw = (now: number): void => {
    if (!reduceMotion && now - lastDrawAt < 55) {
      rafId = requestAnimationFrame(draw);
      return;
    }
    lastDrawAt = now;

    // Render at crisp architectural resolution (up to 1440px wide) so shadows and light edges stay clear.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const targetW = Math.min(1440, Math.round(window.innerWidth * dpr));
    const scale = targetW / Math.max(1, window.innerWidth);
    const w = Math.max(320, targetW);
    const h = Math.max(200, Math.round(window.innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (timelapsePlaying) {
      const dt = Math.max(0, now - timelapseLastTickMs);
      timelapseLastTickMs = now;
      timelapseElapsedMs += dt;
      if (timelapseElapsedMs >= TIMELAPSE_DURATION_MS) {
        timelapsePlaying = false;
        timelapsePaused = false;
        timelapseElapsedMs = 0;
        solar = evaluateSolarClock();
        lastSolarAt = now;
        window.dispatchEvent(
          new CustomEvent<DayTimelapseState>('vasu:timelapse-state', {
            detail: { playing: false, paused: false, hour: solar.localHour, phaseLabel: solar.phaseLabel },
          })
        );
      } else {
        const simHour = (TIMELAPSE_START_HOUR + (timelapseElapsedMs / TIMELAPSE_DURATION_MS) * 24) % 24;
        solar = evaluateSolarClock(new Date(), simHour);
        window.dispatchEvent(
          new CustomEvent<DayTimelapseState>('vasu:timelapse-state', {
            detail: { playing: true, paused: false, hour: simHour, phaseLabel: solar.phaseLabel },
          })
        );
      }
    } else if (!timelapsePaused && now - lastSolarAt > 30_000) {
      solar = evaluateSolarClock();
      lastSolarAt = now;
    }
    renderAmbientFrame(ctx, w, h, design, solar, reduceMotion ? 0 : now * 0.001);

    if (!reduceMotion) {
      rafId = requestAnimationFrame(draw);
    }
  };

  const onResize = (): void => {
    if (reduceMotion) draw(performance.now());
  };
  window.addEventListener('resize', onResize);

  rafId = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('vasu:ambient-change', onChange);
    window.removeEventListener('resize', onResize);
    canvas.remove();
  };
}
