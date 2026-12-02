export type AmbientDesignId =
  | 'ashvattha'
  | 'jali'
  | 'arghya'
  | 'shanku';

export interface AmbientDesignMeta {
  id: AmbientDesignId;
  title: string;
  subtitle: string;
}

export const AMBIENT_DESIGNS: readonly AmbientDesignMeta[] = [
  { id: 'ashvattha', title: 'Ashvattha · Peepal', subtitle: 'Heart-shaped courtyard leaves swaying in sunlight' },
  { id: 'jali', title: 'Jali · Mandapa', subtitle: 'Softly defocused carved sandstone lattice' },
  { id: 'arghya', title: 'Arghya & Spanda', subtitle: 'Warm sun-vessel glow breathing on a 10s cadence' },
  { id: 'shanku', title: 'Shanku & Chhaya', subtitle: 'Ancient sundial declination arc and gnomon shadow' },
] as const;

export type RGB = [number, number, number];

export interface SolarLightState {
  timeZone: string;
  localHour: number;
  sunriseHour: number;
  sunsetHour: number;
  activeDirX: number;
  activeAltDeg: number;
  daylight: number;
  golden: number;
  dawn: number;
  noon: number;
  beamStrength: number;
  declinationNorm: number;
  wallColor: RGB;
  wallLit: RGB;
  wallShade: RGB;
  beamColor: RGB;
  bloomColor: RGB;
  shadowColor: RGB;
  phaseLabel: string;
}

const KNOWN_ZONES: Record<string, [number, number]> = {
  'Asia/Kolkata': [12.97, 77.59],
  'Asia/Calcutta': [22.57, 88.36],
  'Asia/Tokyo': [35.68, 139.65],
  'Asia/Singapore': [1.35, 103.82],
  'Asia/Dubai': [25.2, 55.27],
  'Europe/London': [51.51, -0.13],
  'Europe/Paris': [48.86, 2.35],
  'Europe/Berlin': [52.52, 13.41],
  'America/New_York': [40.71, -74.01],
  'America/Chicago': [41.88, -87.63],
  'America/Denver': [39.74, -104.99],
  'America/Los_Angeles': [37.77, -122.42],
  'Australia/Sydney': [-33.87, 151.21],
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function evaluateSolarClock(now: Date = new Date(), overrideHour?: number): SolarLightState {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const offsetHours = -now.getTimezoneOffset() / 60;
  const [lat, lon] = KNOWN_ZONES[timeZone] ?? [28.0, offsetHours * 15.0];

  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000) || 172;
  const hour = overrideHour ?? (now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600);

  // NOAA solar declination & sunrise/sunset
  const gamma = (2 * Math.PI * (dayOfYear - 1)) / 365;
  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma);
  const latRad = (lat * Math.PI) / 180;
  const cosH0 = clamp(
    Math.cos((90.833 * Math.PI) / 180) / (Math.cos(latRad) * Math.cos(declRad)) -
      Math.tan(latRad) * Math.tan(declRad),
    -0.98,
    0.98
  );
  const halfDay = (Math.acos(cosH0) * 180) / Math.PI / 15;
  const solarNoon = clamp(12 + (offsetHours * 15 - lon) / 15, 10.5, 14.0);
  const sunriseHour = Math.max(3.0, solarNoon - halfDay);
  const sunsetHour = Math.min(22.5, solarNoon + halfDay);

  const dayPhase = (hour - solarNoon) / Math.max(1, halfDay);
  const maxAlt = clamp(90 - Math.abs(lat - (declRad * 180) / Math.PI), 18, 86);
  const sunAlt =
    Math.abs(dayPhase) <= 1
      ? Math.cos(dayPhase * Math.PI * 0.5) * maxAlt
      : -Math.sin(Math.min(Math.abs(dayPhase) - 1, 1) * Math.PI * 0.5) * 42;

  const sunDirX = clamp(dayPhase * 1.12, -1.12, 1.12);
  const nightDur = Math.max(1, 24 - sunsetHour + sunriseHour);
  const nightFrac = clamp(
    hour >= sunsetHour ? (hour - sunsetHour) / nightDur : (hour + (24 - sunsetHour)) / nightDur,
    0,
    1
  );
  const moonDirX = -0.88 + 1.76 * nightFrac;
  const moonAlt = Math.sin(nightFrac * Math.PI) * 50;

  const daylight = smoothstep(-6.5, 4.5, sunAlt);
  const golden = smoothstep(-3.5, 8.5, sunAlt) * (1 - smoothstep(10, 28, sunAlt));
  const dawn = golden * (dayPhase < 0 ? 1 : 0);
  const dusk = golden * (dayPhase >= 0 ? 1 : 0);
  const twilight = smoothstep(-12, -2.5, sunAlt) * (1 - smoothstep(-2, 5, sunAlt));
  const noon = smoothstep(24, 56, sunAlt);

  // Radiant golden-sunburst palette (inspired by backlit trees & golden-hour street sun):
  // Saturated honey-amber -> glowing golden-yellow -> bright warm-white sun core (zero beige)
  const nightLit: RGB = [34, 54, 88];
  const nightShade: RGB = [18, 30, 56];

  const twiLit: RGB = dayPhase < 0 ? [255, 214, 128] : [255, 186, 102];
  const twiShade: RGB = dayPhase < 0 ? [242, 162, 74] : [224, 134, 62];

  const mornLit: RGB = [255, 240, 178];      // Radiant sunlit gold-ivory (#FFF0B2)
  const mornShade: RGB = [244, 172, 62];     // Warm golden-apricot honey (#F4AC3E)

  const noonLit: RGB = [255, 244, 194];      // Luminous sunlit warm-gold (#FFF4C2)
  const noonShade: RGB = [247, 183, 74];     // Rich warm sunlit honey (#F7B74A)

  const goldLit: RGB = [255, 224, 134];      // Intense golden-hour glow (#FFE086)
  const goldShade: RGB = [235, 148, 44];     // Deep luminous amber (#EB942C)

  let wallLit = mixRGB(nightLit, mornLit, daylight);
  wallLit = mixRGB(wallLit, noonLit, noon);
  wallLit = mixRGB(wallLit, goldLit, dusk * 0.88);
  wallLit = mixRGB(wallLit, twiLit, twilight * 0.65);

  let wallShade = mixRGB(nightShade, mornShade, daylight);
  wallShade = mixRGB(wallShade, noonShade, noon);
  wallShade = mixRGB(wallShade, goldShade, dusk * 0.88);
  wallShade = mixRGB(wallShade, twiShade, twilight * 0.65);

  const wallColor = wallLit;

  const moonBeam: RGB = [228, 244, 255];
  const dawnBeam: RGB = [255, 246, 214];
  const mornBeam: RGB = [255, 253, 240];     // Bright warm-white sun core (#FFFDF0)
  const noonBeam: RGB = [255, 255, 246];     // Blindingly crisp sunlit white-gold (#FFFFF6)
  const goldBeam: RGB = [255, 244, 200];     // Glowing golden-white beam (#FFF4C8)
  const duskBeam: RGB = [255, 230, 172];

  let beamColor = mixRGB(moonBeam, mornBeam, daylight);
  beamColor = mixRGB(beamColor, noonBeam, noon);
  beamColor = mixRGB(beamColor, dawnBeam, dawn * 0.9);
  beamColor = mixRGB(beamColor, goldBeam, dusk * 0.92);
  beamColor = mixRGB(beamColor, duskBeam, twilight * (dayPhase >= 0 ? 0.55 : 0.25));

  const moonBloom: RGB = [160, 204, 248];
  const dayBloom: RGB = [255, 190, 58];      // Saturated golden sunburst halo (#FFBE3A)
  const goldBloom: RGB = [255, 166, 40];
  let bloomColor = mixRGB(moonBloom, dayBloom, daylight);
  bloomColor = mixRGB(bloomColor, goldBloom, golden * 0.85);

  const nightShadow: RGB = [14, 24, 48];
  const dayShadow: RGB = [184, 116, 20];     // Rich warm sunlit amber-gold shadow (#B87414)
  const goldShadow: RGB = [164, 96, 14];
  let shadowColor = mixRGB(nightShadow, dayShadow, daylight);
  shadowColor = mixRGB(shadowColor, goldShadow, golden * 0.65);

  const sunStrength = daylight * (0.88 + golden * 0.12);
  const moonStrength = (1 - daylight) * 0.84 * smoothstep(2, 14, moonAlt);
  const beamStrength = Math.max(sunStrength, moonStrength);

  const activeDirX = moonDirX + (sunDirX - moonDirX) * daylight;
  const activeAltDeg = Math.max(10, moonAlt) + (Math.max(6, sunAlt) - Math.max(10, moonAlt)) * daylight;

  let phaseLabel = 'Purnima · Moonlight';
  if (sunAlt >= 28) phaseLabel = 'Madhyahna · Midday Sun';
  else if (sunAlt >= 10 && dayPhase < 0) phaseLabel = 'Pratah · Morning Sun';
  else if (sunAlt >= 10 && dayPhase >= 0) phaseLabel = 'Aparahna · Afternoon';
  else if (sunAlt >= -2.5 && dayPhase < 0) phaseLabel = 'Usha · Dawn Light';
  else if (sunAlt >= -2.5 && dayPhase >= 0) phaseLabel = 'Godhuli · Golden Hour';
  else if (sunAlt >= -9.5) phaseLabel = 'Sandhya · Twilight';

  return {
    timeZone,
    localHour: hour,
    sunriseHour,
    sunsetHour,
    activeDirX,
    activeAltDeg,
    daylight,
    golden,
    dawn,
    noon,
    beamStrength,
    declinationNorm: clamp(((declRad * 180) / Math.PI) / 23.4, -1, 1),
    wallColor,
    wallLit,
    wallShade,
    beamColor,
    bloomColor,
    shadowColor,
    phaseLabel,
  };
}
