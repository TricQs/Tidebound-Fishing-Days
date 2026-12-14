import type { createLakeShader } from "./lakeShader";
import type { WeatherKind } from "./data";

export const W = 320;
export const H = 180;
export const HORIZON = 104;

type RGB = [number, number, number];
const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c: RGB, a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a))})`;

// 8 cyclic keyframes: dawn (0.0), morning (0.5), midday (1.0), late afternoon (1.5),
// dusk (2.0), evening blue hour (2.5), midnight (3.0), pre-dawn blue hour (3.5)
const SKY_TOP = [
  "#425799",
  "#448ec6",
  "#338dc2",
  "#3c7db4",
  "#3e396b",
  "#172347",
  "#070e1f",
  "#152245",
].map(hex);
const SKY_BOT = [
  "#f59e67",
  "#ffe8b8",
  "#f7f2d2",
  "#ffd08e",
  "#ee7c50",
  "#3b4673",
  "#162340",
  "#4c507c",
].map(hex);
const MTN_FAR = [
  "#64729c",
  "#7597b4",
  "#7aa0b8",
  "#768aa6",
  "#695177",
  "#2a2e4c",
  "#0f182b",
  "#283254",
].map(hex);
const MTN_NEAR = [
  "#3b4f6e",
  "#446778",
  "#466d7a",
  "#465f70",
  "#3f3354",
  "#181f36",
  "#080f1c",
  "#19233b",
].map(hex);
const PINE = [
  "#1d363e",
  "#21433e",
  "#22473d",
  "#233f3b",
  "#21253a",
  "#0f1626",
  "#050a13",
  "#0e1828",
].map(hex);
const WATER = [
  "#36727c",
  "#3f9ca3",
  "#43a7ac",
  "#3b8994",
  "#243652",
  "#14253e",
  "#0a182b",
  "#172c45",
].map(hex);
const WATER_DEEP = [
  "#0d3245",
  "#0d4354",
  "#0c4959",
  "#0e3a4c",
  "#121c33",
  "#091325",
  "#040a16",
  "#081528",
].map(hex);

export const CYCLE = 840; // 7 minutes of daylight and 7 minutes of night

export function dayInfo(t: number) {
  const wrapped = ((t % CYCLE) + CYCLE) % CYCLE;
  const p = (wrapped / CYCLE) * 4;
  const i = Math.floor(p) % 4;
  const j = (i + 1) % 4;
  const f = p - Math.floor(p);
  const s = f * f * (3 - 2 * f);
  return { i, j, s, phase: p, isNight: p >= 2 };
}

export function dayPeriodLabel(t: number): "Dawn" | "Day" | "Dusk" | "Night" {
  const { phase } = dayInfo(t);
  if (phase < 0.55) return "Dawn";
  if (phase < 1.78) return "Day";
  if (phase < 2.38) return "Dusk";
  return "Night";
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return u * u * u * (u * (u * 6 - 15) + 10);
};

function catmullRom(p0: number, p1: number, p2: number, p3: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

/** C1-continuous cyclic palette lookup across 8 stops so dawn and dusk never stall. */
function pick(arr: RGB[], d: ReturnType<typeof dayInfo>): RGB {
  const n = arr.length;
  const pos = (d.phase / 4) * n;
  const i1 = Math.floor(pos) % n;
  const i0 = (i1 - 1 + n) % n;
  const i2 = (i1 + 1) % n;
  const i3 = (i1 + 2) % n;
  const u = pos - Math.floor(pos);
  const c0 = arr[i0]!,
    c1 = arr[i1]!,
    c2 = arr[i2]!,
    c3 = arr[i3]!;
  return [
    clamp255(catmullRom(c0[0], c1[0], c2[0], c3[0], u)),
    clamp255(catmullRom(c0[1], c1[1], c2[1], c3[1], u)),
    clamp255(catmullRom(c0[2], c1[2], c2[2], c3[2], u)),
  ];
}

/** Smooth continuous 0..1 night darkness factor wrapping seamlessly across midnight -> dawn. */
function nightFactor(phase: number): number {
  if (phase >= 0.55 && phase <= 1.6) return 0;
  if (phase > 1.6 && phase < 2.75) return smootherstep(1.6, 2.75, phase);
  if (phase >= 2.75 && phase <= 3.25) return 1;
  const wrappedDist = phase > 3.25 ? phase - 3.25 : phase + (4 - 3.25);
  return 1 - smootherstep(0, 1.3, wrappedDist);
}
const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

const farRidgeY = (x: number) =>
  37 +
  Math.abs(Math.sin(x * 0.025 - 0.63)) * 24 +
  Math.abs(Math.sin(x * 0.074 + 1)) * 7 +
  Math.sin(x * 0.27) * 2 +
  hash(Math.floor(x)) * 2;
const farRidgeSlope = (x: number) => (farRidgeY(x + 3) - farRidgeY(x - 3)) / 6;
const nearRidgeY = (x: number) => 79 + Math.sin(x * 0.045 + 2) * 6 + Math.sin(x * 0.11) * 3;
const nearRidgeSlope = (x: number) => Math.cos(x * 0.045 + 2) * 0.27 + Math.cos(x * 0.11) * 0.33;

export function mountainLineY(x: number) {
  return Math.min(farRidgeY(x), nearRidgeY(x));
}

/** Lambert term for a ridge column lit by a point light (the sun) in screen space. */
function ridgeDiffuse(x: number, y: number, slope: number, lx: number, ly: number) {
  const nLen = Math.hypot(slope, 1);
  const dx = lx - x,
    dy = ly - y;
  const lLen = Math.hypot(dx, dy) || 1;
  return (slope * dx - dy) / (nLen * lLen);
}

const CABIN_X = 86;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export interface SubFish {
  x: number;
  y: number;
  vx: number;
  size: number;
  depth: number;
  curious?: boolean;
}

export interface LilyFrog {
  lilyIdx: number;
  life: number;
  maxLife: number;
  /** 0 = sitting calmly on pad, >0..1 = hopping off into the water. */
  hopOut: number;
  facing: 1 | -1;
  seed: number;
}

export interface BankFrog {
  /** -1 = bottom-left foreground grass, 1 = bottom-right foreground grass. */
  side: -1 | 1;
  /** 0..1 position inside the foreground reed cluster. */
  xFrac: number;
  life: number;
  maxLife: number;
  /** 0..1 hop-in arrival progress. */
  enter: number;
  /** 0..1 hop-out departure progress. */
  exit: number;
  seed: number;
}

export interface Swan {
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  hasCygnet: boolean;
  seed: number;
}

export interface SceneState {
  t: number;
  /** Independent day/night clock in seconds (0..CYCLE) so cycle speed does not warp visual animations. */
  dayTime?: number;
  phase: string;
  power: number;
  bobber: { x: number; y: number } | null;
  castT: number;
  biteT: number;
  reelPull: number;
  splash: number;
  rain?: number;
  weather?: WeatherKind;
  wind?: number;
  boatX?: number;
  boatVx?: number;
  /** 1 = angler faces right, -1 = faces left. */
  facing?: number;
  /** 0..1 eased storm darkness, so the sky does not snap when a storm ends. */
  storm?: number;
  boatLevel?: number;
  rodLevel?: number;
  tension?: number;
  reelProgress?: number;
  fishPulling?: boolean;
  nibbleAnim?: number;
  jigAnim?: number;
  perfectFlash?: number;
  fishColor?: string;
  subFish?: SubFish[];
  lilyFrogs?: LilyFrog[];
  bankFrog?: BankFrog | null;
  swans?: Swan[];
  fishJump?: number;
  fishX?: number;
  surfaceSplash?: number;
  surfaceX?: number;
  fishY?: number;
  surfaceY?: number;
  birdT?: number;
  birdDuration?: number;
  birdFlock?: number;
  birdDir?: number;
  birdY?: number;
  meteorT?: number;
  meteorX?: number;
  meteorY?: number;
  lightningFlash?: number;
}

function px(ctx: CanvasRenderingContext2D, c: string, x: number, y: number, w = 1, h = 1) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function line(
  ctx: CanvasRenderingContext2D,
  c: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
  ctx.fillStyle = c;
  for (let k = 0; k <= n; k++) {
    const u = n ? k / n : 0;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u), 1, 1);
  }
}

function quadCurvePx(
  ctx: CanvasRenderingContext2D,
  c: string,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  steps = 28,
) {
  ctx.fillStyle = c;
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const inv = 1 - u;
    const x = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
    const y = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

/** Filled pixel disc (keeps the chunky pixel-art look for glows and flare ghosts). */
function disc(ctx: CanvasRenderingContext2D, c: string, cx: number, cy: number, r: number) {
  ctx.fillStyle = c;
  const rr = r * r;
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) {
    const span = rr - y * y;
    if (span < 0) continue;
    const half = Math.floor(Math.sqrt(span));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

function rainFogColor(night: number, isStorm: boolean): RGB {
  return mix(
    mix([162, 182, 194], [116, 134, 150], isStorm ? 0.65 : 0),
    mix([28, 42, 62], [17, 27, 42], isStorm ? 0.68 : 0),
    night,
  );
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  st: SceneState,
  actor: CanvasRenderingContext2D,
  shader?: ReturnType<typeof createLakeShader>,
) {
  const { t } = st;
  const d = dayInfo(st.dayTime ?? t);
  const weather: WeatherKind = st.weather ?? ((st.rain ?? 0) > 0 ? "rain" : "clear");
  // Rain is a 0..1 intensity that ramps in (drizzle -> shower) and out
  const rainAmt = clamp01(st.rain ?? (weather === "rain" || weather === "storm" ? 1 : 0));
  const isRaining = rainAmt > 0.3;
  const isStormWeather = weather === "storm";
  const isBiolume = weather === "biolume";

  // Terrain ridges are anchored in world space so mountains never drift with boat movement.
  const ridgeAt = mountainLineY;
  const night = nightFactor(d.phase);

  // Depth-based atmospheric rain fog reduces render distance progressively from far mountains to near shore
  const fogDensity = clamp01(rainAmt * (isStormWeather ? 1.12 : 0.96));
  const fogCol = rainFogColor(night, isStormWeather);
  const fogSkyTop = mix(fogCol, [58, 72, 92], 0.36 * (1 - night));

  const top = mix(pick(SKY_TOP, d), fogSkyTop, fogDensity * 0.68);
  const bot = mix(pick(SKY_BOT, d), fogCol, fogDensity * 0.84);

  // 1. Sky gradient bands
  const bands = 52;
  for (let b = 0; b < bands; b++) {
    ctx.fillStyle = css(mix(top, bot, b / (bands - 1)));
    ctx.fillRect(0, Math.floor((b * HORIZON) / bands), W, Math.ceil(HORIZON / bands) + 1);
  }

  // Smooth directional sunrise & sunset atmospheric glow behind the mountains so
  // pre-dawn -> sunrise and sunset -> blue hour evolve continuously without static pauses.
  const dawnDelta = d.phase > 3 ? d.phase - 4 : d.phase;
  const dawnGlow = Math.exp(-Math.pow((dawnDelta - 0.04) / 0.36, 2)) * (1 - rainAmt * 0.65);
  const duskGlow = Math.exp(-Math.pow((d.phase - 2.0) / 0.38, 2)) * (1 - rainAmt * 0.65);
  const twilightWarm = Math.max(dawnGlow, duskGlow);

  if (dawnGlow > 0.01) {
    const gDawn = ctx.createRadialGradient(54, HORIZON - 10, 4, 54, HORIZON - 10, 128);
    gDawn.addColorStop(0, `rgba(255,196,126,${0.44 * dawnGlow})`);
    gDawn.addColorStop(0.45, `rgba(244,132,102,${0.2 * dawnGlow})`);
    gDawn.addColorStop(1, "rgba(244,132,102,0)");
    ctx.fillStyle = gDawn;
    ctx.fillRect(0, 0, W, HORIZON);
  }
  if (duskGlow > 0.01) {
    const gDusk = ctx.createRadialGradient(W - 54, HORIZON - 10, 4, W - 54, HORIZON - 10, 132);
    gDusk.addColorStop(0, `rgba(255,158,96,${0.46 * duskGlow})`);
    gDusk.addColorStop(0.45, `rgba(218,104,116,${0.22 * duskGlow})`);
    gDusk.addColorStop(1, "rgba(180,82,120,0)");
    ctx.fillStyle = gDusk;
    ctx.fillRect(0, 0, W, HORIZON);
  }

  // Sun (phase 0..2) and Moon (phase 2..4) both rise from behind the left mountains (y = 93)
  // and set behind the right mountains (y = 93) so neither ever pops in mid-sky.
  const moon = d.isNight;
  const uSun = clamp01(d.phase / 2);
  const uMoon = clamp01((d.phase - 2) / 2);
  const sx = 38 + uSun * (W - 76),
    sy = 93 - Math.sin(uSun * Math.PI) * 73;
  const mx = moon ? 38 + uMoon * (W - 76) : sx,
    my = moon ? 93 - Math.sin(uMoon * Math.PI) * 71 : sy;

  // How strongly the sun lights the world: fades when behind mountains, near horizon, at night, and under rain
  const weatherDim = 1 - 0.75 * rainAmt;
  const sunVis = moon ? 0 : clamp01((ridgeAt(sx) - sy) / 7);
  const sunStrength = moon ? 0 : (1 - night) * sunVis * clamp01((92 - sy) / 28) * weatherDim;
  const sunLow = clamp01((sy - 24) / 48);
  const sunCol: RGB = mix([255, 241, 205], [255, 148, 92], sunLow);

  // 2. Stars & Bioluminescent Aurora
  const starTwinkle = (k: number) =>
    0.15 +
    0.85 * (0.5 + 0.5 * Math.sin(t * (0.9 + hash(k + 333) * 1.4) + hash(k + 444) * Math.PI * 2));
  if (night > 0.05) {
    for (let k = 0; k < 48; k++) {
      const starX = hash(k) * W,
        starY = hash(k + 50) * 64;
      const alpha = night * starTwinkle(k);
      if (starY < ridgeAt(starX)) {
        px(ctx, `rgba(255,246,220,${alpha})`, starX, starY);
        if (k % 9 === 0 && alpha > 0.6) {
          px(ctx, `rgba(255,246,220,${alpha * 0.35})`, starX - 1, starY, 3, 1);
          px(ctx, `rgba(255,246,220,${alpha * 0.35})`, starX, starY - 1, 1, 3);
        }
      }
    }
    // Luminous edge-to-edge Aurora Borealis curtains (full 0..W span so 16:10 / 1920x1200 never clips)
    const auroraFade = (isBiolume ? night : smootherstep(0.48, 0.84, night)) * (1 - rainAmt * 0.65);
    if (auroraFade > 0.01) {
      const baseStrength = (isBiolume ? 0.42 : 0.27) * auroraFade;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let x = 0; x < W; x += 1) {
        const ridge = ridgeAt(x);
        const wave1 = Math.sin(x * 0.024 + t * 0.34) * 5.2;
        const wave2 = Math.cos(x * 0.058 - t * 0.22) * 2.6;
        const ay = 24 + wave1 + wave2;
        const ray = 0.5 + 0.5 * Math.sin(x * 0.13 + t * 1.1 + Math.sin(x * 0.042 - t * 0.45) * 2.1);
        const rawH = 8 + Math.sin(x * 0.048 + t * 0.6) * 3 + ray * 4.5;
        const ah = Math.max(0, Math.min(rawH, ridge - ay));
        if (ah < 2) continue;

        const colAlpha = baseStrength * (0.68 + 0.32 * ray);
        const bottomY = ay + ah;

        // Luminous emerald-mint lower rim (brightest edge of real northern lights)
        px(ctx, `rgba(118,255,208,${Math.min(0.85, colAlpha * 1.3)})`, x, bottomY - 2, 1, 2);
        // Vibrant emerald-teal core curtain
        const coreH = Math.max(1, ah - 4);
        px(ctx, `rgba(56,238,196,${colAlpha * 0.82})`, x, ay + 2, 1, coreH);
        // Soft cyan-blue upper glow
        px(ctx, `rgba(88,186,255,${colAlpha * 0.48})`, x, ay - 1, 1, 3);
        // Delicate violet-magenta upper crown rising with active shimmer rays
        const crownH = 2.5 + ray * 3.5;
        const crownTop = Math.max(10, ay - 1 - crownH);
        const crownDrawH = ay - 1 - crownTop;
        if (crownDrawH > 0.5) {
          px(ctx, `rgba(182,98,255,${colAlpha * 0.46})`, x, crownTop, 1, crownDrawH);
        }

        // Secondary softer ribbon gliding slightly behind the primary curtain for depth
        const ay2 = 19 + Math.sin(x * 0.019 - t * 0.25 + 1.4) * 4.2;
        const ah2 = Math.max(0, Math.min(5 + ray * 2.5, ridge - ay2));
        if (ah2 >= 1.5 && ay2 >= 10) {
          px(ctx, `rgba(74,232,212,${colAlpha * 0.34})`, x, ay2, 1, ah2);
        }
      }
      ctx.restore();
    }
  }

  // 3. Shooting star / Meteor (drawn before mountains so it passes naturally behind the mountain ridge)
  if ((st.meteorT ?? -1) >= 0 && d.isNight && !isRaining) {
    const elapsed = st.meteorT ?? 0;
    const sx0 = st.meteorX ?? 190,
      sy0 = st.meteorY ?? 15;
    const meteorX = sx0 + elapsed * 34,
      meteorY = sy0 + elapsed * 36;
    const glow = Math.max(0.24, 0.95 - elapsed * 0.16);
    line(
      ctx,
      `rgba(255,247,224,${glow * 0.32})`,
      meteorX - 16,
      meteorY - 12,
      meteorX - 8,
      meteorY - 6,
    );
    line(ctx, `rgba(255,247,224,${glow * 0.78})`, meteorX - 8, meteorY - 6, meteorX, meteorY);
    px(ctx, `rgba(255,255,243,${glow})`, meteorX, meteorY, 2, 1);
  }

  // 4. Sun & Moon with atmospheric glow halo
  const sc = moon ? "#f3ecd2" : "#ffd27a";
  // Soft outer halo
  for (let y = -10; y <= 10; y++) {
    for (let x = -10; x <= 10; x++) {
      const r2 = x * x + y * y;
      if (r2 > 36 && r2 <= 96) {
        px(ctx, moon ? "rgba(243,236,210,0.08)" : "rgba(255,215,130,0.12)", mx + x, my + y);
      }
    }
  }
  for (let y = -6; y <= 6; y++)
    for (let x = -6; x <= 6; x++) if (x * x + y * y <= 36) px(ctx, sc, mx + x, my + y);
  if (moon) {
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++)
        if ((x + 3) * (x + 3) + (y - 1) * (y - 1) <= 20 && x * x + y * y <= 36)
          px(ctx, "#d7cfb3", mx + x, my + y);
  }

  // 5. Far Mountains — static ridges, lit per column by the travelling sun so lit faces sweep across the range
  // Also populate `actor` as a sky/mountain/tree/cloud occlusion mask for the volumetric sunray shader
  // (`actor` is cleared before drawing the boat in step 14).
  if (shader) {
    actor.fillStyle = "#000000";
    actor.fillRect(0, 0, W, H);
    actor.fillStyle = "#ffffff";
    actor.fillRect(0, 0, W, HORIZON);
  }
  const far = pick(MTN_FAR, d);
  const farShadeCol = mix(far, [10, 16, 30], 0.34);
  const skyHaze = mix(bot, top, 0.15);
  const quant = (v: number) => Math.round(v * 8) / 8; // pixel-art banding of the light ramp
  if (shader) actor.fillStyle = "#000000";
  for (let x = 0; x < W; x++) {
    const y = farRidgeY(x);
    const ry = Math.round(y);
    if (shader) actor.fillRect(x, ry, 1, Math.max(0, HORIZON - ry));
    const diff = quant(ridgeDiffuse(x, y, farRidgeSlope(x), sx, sy));
    const lit = Math.max(0, diff) * sunStrength;
    const shade = Math.max(0, -diff) * (0.3 + 0.7 * sunStrength);
    const body = lit > 0 ? mix(far, sunCol, lit * 0.3) : mix(far, farShadeCol, shade);
    const rim = lit > 0 ? mix(far, sunCol, Math.min(0.75, lit * 0.62)) : body;
    const foot = mix(body, skyHaze, 0.3); // aerial perspective toward the base
    ctx.fillStyle = css(rim);
    ctx.fillRect(x, ry, 1, 3);
    ctx.fillStyle = css(body);
    ctx.fillRect(x, ry + 3, 1, 12);
    ctx.fillStyle = css(foot);
    ctx.fillRect(x, ry + 15, 1, Math.max(0, HORIZON - ry - 15));
    if (y < 57) {
      // Snowcaps pick up alpenglow at sunrise/sunset and cool blue on the shadow side
      const snowBase = mix([246, 244, 238], [96, 114, 146], night);
      const snowLit =
        lit > 0 ? mix(snowBase, sunCol, lit * 0.5) : mix(snowBase, [140, 160, 194], shade * 0.7);
      const snow = mix(snowLit, [255, 178, 132], twilightWarm * 0.34);
      const depth = 1 + Math.floor((57 - y) * (0.32 + 0.22 * Math.sin(x * 0.82)));
      px(ctx, css(snow), x, ry, 1, depth);
    }
    // Occasional glints on the brightest sunlit crests
    if (lit > 0.55 && hash(x + 77) > 0.86 && Math.sin(t * 2.4 + x * 1.3) > 0.55) {
      px(ctx, rgba([255, 250, 235], 0.75 * lit), x, ry, 1, 1);
    }
  }

  // Far-distance rain fog veil: distant snow mountains recede softly into misty rain clouds
  if (fogDensity > 0.01) {
    const farFogGrad = ctx.createLinearGradient(0, 32, 0, HORIZON);
    farFogGrad.addColorStop(0, rgba(fogCol, 0.74 * fogDensity));
    farFogGrad.addColorStop(0.55, rgba(fogCol, 0.86 * fogDensity));
    farFogGrad.addColorStop(1, rgba(fogCol, 0.94 * fogDensity));
    ctx.fillStyle = farFogGrad;
    ctx.fillRect(0, 32, W, HORIZON - 32);
  }

  // 6. Near Mountains (static) & Distant Waterfall
  const nearBase = pick(MTN_NEAR, d);
  const nearShadeCol = mix(nearBase, [6, 10, 20], 0.36);
  if (shader) actor.fillStyle = "#000000";
  for (let x = 0; x < W; x++) {
    const y = nearRidgeY(x);
    const ry = Math.round(y);
    if (shader) actor.fillRect(x, ry, 1, Math.max(0, HORIZON - ry));
    const diff = quant(ridgeDiffuse(x, y, nearRidgeSlope(x), sx, sy));
    const lit = Math.max(0, diff) * sunStrength * 0.8;
    const shade = Math.max(0, -diff) * (0.3 + 0.7 * sunStrength);
    const body = lit > 0 ? mix(nearBase, sunCol, lit * 0.24) : mix(nearBase, nearShadeCol, shade);
    const rim = lit > 0 ? mix(nearBase, sunCol, Math.min(0.6, lit * 0.5)) : body;
    ctx.fillStyle = css(rim);
    ctx.fillRect(x, ry, 1, 2);
    ctx.fillStyle = css(body);
    ctx.fillRect(x, ry + 2, 1, Math.max(0, HORIZON - ry - 2));
  }
  // Distant mountain waterfall cascading downward through a rocky gorge (at x = 236)
  const wfScreenX = 236;
  const wfTop = Math.round(nearRidgeY(236)) + 4;
  const gorgeRock = css(mix(nearShadeCol, [8, 14, 24], 0.45));
  // Subtle rocky cleft at the top lip of the falls
  px(ctx, gorgeRock, wfScreenX - 1, wfTop - 1, 4, 2);
  for (let wy = wfTop; wy < HORIZON; wy++) {
    const dropRatio = (wy - wfTop) / Math.max(1, HORIZON - wfTop);
    const width = dropRatio > 0.62 ? 3 : 2;
    const xLeft = wfScreenX - (width === 3 ? 1 : 0);
    // Wet dark cliff rock flanking the chute
    px(ctx, gorgeRock, xLeft - 1, wy, 1, 1);
    px(ctx, gorgeRock, xLeft + width, wy, 1, 1);

    // Subtract `t * speed` so water and foam streaks flow DOWNWARD (+y) as time advances
    const waveA = Math.sin(wy * 0.55 - t * 16) > 0.15;
    const waveB = Math.cos(wy * 0.85 - t * 23 + 1.2) > 0.35;
    const baseWater = rgba(mix([145, 198, 218], [78, 122, 158], night), 0.58 - 0.1 * night);
    const crestFoam = rgba(mix([238, 252, 255], [155, 205, 232], night), 0.82 - 0.27 * night);
    px(ctx, baseWater, xLeft, wy, width, 1);
    if (waveA) {
      px(ctx, crestFoam, wfScreenX, wy, 1, 1);
    }
    if (waveB && width >= 2) {
      px(ctx, crestFoam, wfScreenX + 1, wy, 1, 1);
    }
    // Small rock shelf mid-fall that kicks out a tiny side droplet
    if (wy === wfTop + 9 || wy === wfTop + 16) {
      px(ctx, gorgeRock, xLeft - 1, wy, 2, 1);
      if (Math.sin(t * 14 + wy) > 0) {
        px(ctx, crestFoam, xLeft + width, wy, 1, 1);
      }
    }
  }
  // Animated plunge pool foam & soft mist at the base of the waterfall
  const poolPulse = Math.sin(t * 8) * 0.6;
  px(
    ctx,
    rgba(mix([230, 248, 255], [145, 195, 220], night), 0.62 - 0.24 * night),
    wfScreenX - 1 + poolPulse * 0.4,
    HORIZON - 1,
    4,
    1,
  );
  px(
    ctx,
    rgba(mix([215, 242, 250], [120, 170, 198], night), 0.34 - 0.12 * night),
    wfScreenX - 2,
    HORIZON - 2,
    6,
    1,
  );

  // Mid-far rain fog veil over near hills & waterfall (gradual depth attenuation)
  if (fogDensity > 0.01) {
    const midFogGrad = ctx.createLinearGradient(0, 62, 0, HORIZON);
    midFogGrad.addColorStop(0, rgba(fogCol, 0.34 * fogDensity));
    midFogGrad.addColorStop(0.6, rgba(fogCol, 0.54 * fogDensity));
    midFogGrad.addColorStop(1, rgba(fogCol, 0.66 * fogDensity));
    ctx.fillStyle = midFogGrad;
    ctx.fillRect(0, 62, W, HORIZON - 62);
  }

  // Distant spruce bands, separated by lake mist (anchored in world space).
  for (let layer = 0; layer < 2; layer++) {
    const tone = css(mix(nearBase, pick(PINE, d), 0.28 + layer * 0.34));
    for (let x = 0; x < W; x++) {
      const h = 14 - layer * 5 + 6 * Math.sin(x * 0.046 + layer * 3) + hash(x + layer * 471) * 6;
      px(ctx, tone, x, HORIZON - h, 1, h + 1);
    }
  }

  // 7. Shoreline Pine Forest (static) with a tiny cabin tucked between the trees
  const pineBase = pick(PINE, d);
  const pine = css(pineBase);
  const pineLit = css(mix(pineBase, sunCol, 0.1 + 0.24 * sunStrength));
  const pineDark = css(mix(pineBase, [4, 8, 14], 0.3));
  const drawPine = (cx: number, h: number) => {
    const litRight = sx > cx;
    if (shader) actor.fillStyle = "#000000";
    for (let r = 0; r < h; r++) {
      const hw = Math.floor((r / h) * 3.6);
      const yy = Math.round(HORIZON - h + r);
      ctx.fillStyle = pine;
      ctx.fillRect(Math.round(cx - hw), yy, hw * 2 + 1, 1);
      if (shader) actor.fillRect(Math.round(cx - hw), yy, hw * 2 + 1, 1);
      if (hw > 0 && r % 2 === 0) {
        if (sunStrength > 0.05) {
          ctx.fillStyle = pineLit;
          ctx.fillRect(Math.round(litRight ? cx + hw : cx - hw), yy, 1, 1);
        }
        ctx.fillStyle = pineDark;
        ctx.fillRect(Math.round(litRight ? cx - hw : cx + hw), yy, 1, 1);
      }
    }
  };
  for (let i = -1; i < W / 7 + 2; i++) {
    const cx = i * 7 + Math.floor(hash(i + 42) * 6);
    if (cx > CABIN_X - 5 && cx < CABIN_X + 14) continue; // clearing around the cabin
    drawPine(cx, 4 + hash(i) * 10 + 6 * Math.sin(cx * 0.051) ** 2);
  }
  // Tall pine standing just behind the cabin roof
  drawPine(CABIN_X + 2, 18);

  // Cabin — small because it sits far across the lake
  const cabWall = mix([112, 74, 46], [28, 21, 22], night * 0.85);
  const cabRoof = mix([96, 48, 38], [24, 18, 24], night * 0.85);
  const cabRoofLit = mix(cabRoof, sunCol, 0.3 * sunStrength);
  const cabWallLit = mix(cabWall, sunCol, 0.18 * sunStrength);
  const roofLitRight = sx > CABIN_X + 4;
  // Stone chimney
  px(ctx, css(mix([104, 100, 98], [30, 30, 36], night * 0.85)), CABIN_X + 6, HORIZON - 13, 2, 4);
  // Gable roof rows (r = 0 is the ridge)
  for (let r = 0; r < 5; r++) {
    const ry = HORIZON - 10 + r;
    const left = CABIN_X + 3 - r;
    const w = 3 + 2 * r;
    px(ctx, css(cabRoof), left, ry, w, 1);
    px(ctx, css(cabRoofLit), roofLitRight ? CABIN_X + 4 : left, ry, Math.ceil(w / 2), 1);
  }
  // Walls, sun-facing wall slightly warmer
  px(ctx, css(cabWall), CABIN_X, HORIZON - 5, 9, 4);
  px(ctx, css(cabWallLit), roofLitRight ? CABIN_X + 5 : CABIN_X, HORIZON - 5, 4, 4);
  px(ctx, css(mix(cabWall, [10, 8, 8], 0.5)), CABIN_X + 5, HORIZON - 4, 2, 3); // door
  const cabinGlow = clamp01(Math.max(smootherstep(0.18, 0.55, night), rainAmt * 0.9));
  px(ctx, css(mix([43, 58, 68], [255, 212, 120], cabinGlow)), CABIN_X + 1, HORIZON - 4, 2, 1);
  if (cabinGlow > 0.02) {
    const winFlicker = (0.85 + 0.15 * Math.sin(t * 5)) * cabinGlow;
    px(ctx, `rgba(255,190,90,${0.22 * winFlicker})`, CABIN_X, HORIZON - 5, 4, 3);
    px(ctx, `rgba(255,212,120,${winFlicker})`, CABIN_X + 1, HORIZON - 4, 2, 1);
  }
  // Foreground pines framing the cabin
  drawPine(CABIN_X - 4, 11);
  drawPine(CABIN_X + 13, 14);
  ctx.fillStyle = pine;
  ctx.fillRect(0, HORIZON - 2, W, 2);

  // Mid-distance shoreline mist veil during rain (so far treeline sits in fog while warm cabin glows softly through)
  if (fogDensity > 0.01) {
    const shoreFog = ctx.createLinearGradient(0, HORIZON - 28, 0, HORIZON);
    shoreFog.addColorStop(0, rgba(fogCol, 0.12 * fogDensity));
    shoreFog.addColorStop(0.65, rgba(fogCol, 0.32 * fogDensity));
    shoreFog.addColorStop(1, rgba(fogCol, 0.44 * fogDensity));
    ctx.fillStyle = shoreFog;
    ctx.fillRect(0, HORIZON - 28, W, 28);
    if (cabinGlow > 0.05) {
      px(ctx, `rgba(255,205,110,${0.48 * cabinGlow})`, CABIN_X + 1, HORIZON - 4, 2, 1);
    }
  }

  // Chimney smoke: puffs rise, swell, curl and drift with the breeze before fading out
  const smokeCol = mix([222, 226, 230], [86, 96, 112], night * 0.8);
  const chimX = CABIN_X + 7,
    chimY = HORIZON - 14;
  for (let sm = 0; sm < 10; sm++) {
    const age = (t * 0.15 + sm / 10) % 1;
    const sxp = chimX + age * age * 16 + Math.sin(t * 0.9 + sm * 1.7) * (0.4 + age * 2.4);
    const syp = chimY - age * 30;
    const size = 0.8 + age * 3.4;
    const fadeIn = age < 0.1 ? age / 0.1 : 1;
    const a = fadeIn * (1 - age) * 0.42 * (1 - rainAmt * 0.5);
    disc(ctx, rgba(smokeCol, a), sxp, syp, size);
  }

  // Headlands on either side of the cove (anchored to the lake edges).
  if (shader) actor.fillStyle = "#000000";
  for (const side of [-1, 1]) {
    for (let i = -9; i < 18; i++) {
      const edge = i * 4 + Math.round(hash(i + side * 37) * 4);
      const x = side === 1 ? W - edge : edge;
      const h = Math.round((1 - Math.max(0, i) / 20) * (32 + hash(i + 20 * side) * 47));
      const shadow = css(mix(pineBase, [3, 16, 32], 0.48));
      const glint = css(mix(pineBase, sunCol, 0.06 + sunStrength * 0.19));
      for (let r = 0; r < h; r++) {
        const hw = Math.floor(
          (r / h) * h * 0.18 * (0.52 + 0.48 * ((r % 6) / 5)) + hash(i * 77 + r) * 1.5,
        );
        const y = HORIZON - h + r;
        px(ctx, shadow, x - hw, y, hw * 2 + 1);
        if (shader) actor.fillRect(Math.round(x - hw), Math.round(y), Math.round(hw * 2 + 1), 1);
        if (r % 6 >= 2)
          px(ctx, glint, x + (side > 0 ? -hw : Math.floor(hw * 0.45)), y, Math.ceil(hw * 0.56));
      }
    }
  }

  // Light rain-mist softening on closer cove headlands (preserves foreground-vs-background depth!)
  if (fogDensity > 0.01) {
    const headFog = ctx.createLinearGradient(0, HORIZON - 56, 0, HORIZON);
    headFog.addColorStop(0, rgba(fogCol, 0.06 * fogDensity));
    headFog.addColorStop(1, rgba(fogCol, 0.2 * fogDensity));
    ctx.fillStyle = headFog;
    ctx.fillRect(0, HORIZON - 56, W, 56);
  }

  // 8. Clouds with smooth continuous day -> twilight blush -> night shading
  const cloudCount = 4 + Math.ceil(rainAmt * 4);
  const dayCloudBase = mix([242, 246, 238], [146, 156, 168], rainAmt);
  const nightCloudBase = mix([28, 42, 66], [20, 28, 42], rainAmt);
  const twilightCloudBase = mix([255, 198, 158], [145, 132, 152], rainAmt);
  const cloudRgb: RGB = mix(
    mix(dayCloudBase, nightCloudBase, night),
    twilightCloudBase,
    twilightWarm * 0.58 * (1 - night * 0.45),
  );
  const dayShadeBase = mix([176, 198, 204], [108, 118, 132], rainAmt);
  const nightShadeBase: RGB = [17, 27, 45];
  const twilightShadeBase = mix([198, 126, 128], [86, 84, 108], rainAmt);
  const shadeRgb: RGB = mix(
    mix(dayShadeBase, nightShadeBase, night),
    twilightShadeBase,
    twilightWarm * 0.52 * (1 - night * 0.45),
  );
  const cloudAlphaBase = (0.66 + rainAmt * 0.18) * (1 - night) + 0.72 * night;
  const shadeAlphaBase = (0.34 + rainAmt * 0.2) * (1 - night) + 0.5 * night;
  let sunCloudOcc = 0;
  for (let i = 0; i < cloudCount; i++) {
    const width = 24 + hash(i + 1700) * 26;
    const x = ((hash(i + 1750) * (W + width) + t * (0.9 + i * 0.22)) % (W + width)) - width;
    const y = 20 + hash(i + 1800) * 28;
    const fade = i < 4 ? 1 : clamp01((rainAmt - (i - 4) * 0.15) * 4);
    if (!moon && sx >= x - 2 && sx <= x + width + 2 && sy >= y - 2 && sy <= y + 9) {
      sunCloudOcc = Math.max(sunCloudOcc, fade * 0.85);
    }
    const cloud = rgba(cloudRgb, cloudAlphaBase * fade);
    const cloudShade = rgba(shadeRgb, shadeAlphaBase * fade);
    px(ctx, cloudShade, x + 2, y + 5, width, 2);
    px(ctx, cloud, x + 4, y + 2, width - 8, 3);
    px(ctx, cloud, x, y + 4, width, 3);
    px(ctx, cloud, x + 6, y, 9, 4);
    px(ctx, cloud, x + width * 0.55, y + 1, 11, 3);
    // Clouds softly occlude sunlight so moving volumetric shafts shift across the valley
    if (shader) {
      const cloudMask = `rgba(0,0,0,${0.72 * fade})`;
      px(actor, cloudMask, x + 4, y + 2, width - 8, 3);
      px(actor, cloudMask, x, y + 4, width, 3);
      px(actor, cloudMask, x + 6, y, 9, 4);
      px(actor, cloudMask, x + width * 0.55, y + 1, 11, 3);
    }
    // Sun-kissed / twilight-warmed cloud crests
    const rimStrength = Math.max(sunStrength, twilightWarm * 0.65);
    if (rimStrength > 0.04) {
      const rim = rgba(mix(sunCol, [255, 178, 122], twilightWarm), 0.32 * rimStrength * fade);
      px(ctx, rim, x + 6, y, 9, 1);
      px(ctx, rim, x + width * 0.55, y + 1, 11, 1);
    }
  }

  // 9. Soft solar disc bloom right behind the shader pass (cinematic optical lens flare is drawn in step 19)
  const bloomK = sunVis * (1 - sunCloudOcc * 0.65) * (1 - night) * weatherDim;
  if (bloomK > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bloom = ctx.createRadialGradient(mx, my, 2, mx, my, 20);
    bloom.addColorStop(0, rgba([255, 252, 238], 0.22 * bloomK));
    bloom.addColorStop(0.35, rgba(sunCol, 0.09 * bloomK));
    bloom.addColorStop(1, rgba(sunCol, 0));
    ctx.fillStyle = bloom;
    ctx.fillRect(mx - 20, my - 20, 40, 40);
    ctx.restore();
  }

  // 9b. Bird silhouettes — drawn after clouds and the sun so they fly in front of both
  if ((st.birdT ?? -1) >= 0 && !d.isNight && rainAmt < 0.3) {
    const duration = Math.max(1, st.birdDuration ?? 12);
    const progress = clamp01((st.birdT ?? 0) / duration);
    const dir = st.birdDir ?? 1;
    const centerX = dir > 0 ? -12 + progress * (W + 24) : W + 12 - progress * (W + 24);
    const count = st.birdFlock ? 5 : 1;
    const birdCol = rgba([40, 56, 66], 1 - rainAmt * 2);
    for (let i = 0; i < count; i++) {
      const offset = st.birdFlock ? (i - 2) * 6 : 0;
      const bx = centerX + offset;
      const by =
        (st.birdY ?? 28) +
        Math.sin(progress * Math.PI * 2 + i * 0.5) * 1.2 +
        Math.abs(offset) * 0.35;
      const wing = 2 + Math.floor((Math.sin(t * 7 + i) + 1) * 0.7);
      line(ctx, birdCol, bx - wing, by - 1, bx, by + 1);
      line(ctx, birdCol, bx, by + 1, bx + wing, by - 1);
    }
  }

  // 10. Water surface with Horizontal Bathymetry (Shallows -> Deep Trench)
  const wTop = pick(WATER, d),
    wBot = pick(WATER_DEEP, d);
  const wb = 12;
  for (let b = 0; b < wb; b++) {
    const rowRatio = b / (wb - 1);
    const baseRow = mix(wTop, wBot, rowRatio);
    const y0 = HORIZON + Math.floor((b * (H - HORIZON)) / wb);
    const hBand = Math.ceil((H - HORIZON) / wb) + 1;
    ctx.fillStyle = css(baseRow);
    ctx.fillRect(0, y0, W, hBand);
  }

  // Subtle horizontal bathymetry tint: warm teal shallows on left, deep indigo trench on right
  const bathyGrad = ctx.createLinearGradient(0, HORIZON, W, HORIZON);
  bathyGrad.addColorStop(0, rgba(mix([75, 175, 165], [35, 85, 90], night), 0.18 - 0.04 * night));
  bathyGrad.addColorStop(0.38, "rgba(0,0,0,0)");
  bathyGrad.addColorStop(0.75, "rgba(8,22,42,0.16)");
  bathyGrad.addColorStop(1, "rgba(4,10,24,0.34)");
  ctx.fillStyle = bathyGrad;
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  // Underwater sunbeams / god rays fade smoothly with sunStrength (no abrupt sunset cut)
  if (sunStrength > 0.02) {
    const rayK = sunStrength;
    for (let r = 0; r < 4; r++) {
      const rx = 65 + r * 62 + Math.sin(t * 0.4 + r) * 8;
      for (let dy = 2; dy < 42; dy += 2) {
        const rw = Math.max(1, 5 - Math.floor(dy / 10));
        px(
          ctx,
          `rgba(190,240,235,${0.065 * rayK * (1 - dy / 42)})`,
          rx + dy * 0.35,
          HORIZON + dy,
          rw,
          2,
        );
      }
    }
  }

  // Celestial water reflection (fades smoothly as the sun or moon rises/sets behind the mountains)
  const celestialVis = clamp01((ridgeAt(mx) - my) / 7) * (1 - rainAmt * 0.7);
  if (celestialVis > 0.02) {
    for (let k = 0; k < 14; k++) {
      const ry = HORIZON + 3 + k * 3;
      const wob = Math.sin(t * 2.2 + k * 1.7) * (2 + k * 0.14);
      const ww = Math.max(1, 13 - k + Math.round(Math.sin(t * 3 + k) * 2));
      px(
        ctx,
        moon
          ? `rgba(216,226,238,${0.21 * celestialVis})`
          : `rgba(255,205,125,${0.22 * celestialVis})`,
        mx - ww / 2 + wob,
        ry,
        ww,
        1,
      );
    }
  }

  // Cabin window reflection on the water below the treeline
  if (cabinGlow > 0.02) {
    for (let k = 0; k < 4; k++) {
      px(
        ctx,
        `rgba(255,195,95,${0.16 * cabinGlow})`,
        CABIN_X + Math.sin(t * 3 + k) * 1.5,
        HORIZON + 2 + k * 2,
        3 - k * 0.5,
        1,
      );
    }
  }

  // Parallax water ripples
  const layers = [
    { y: HORIZON + 4, rows: 4, sp: 2, len: 3, a: 0.18, gap: 18 },
    { y: HORIZON + 22, rows: 4, sp: 5, len: 5, a: 0.22, gap: 24 },
    { y: HORIZON + 44, rows: 4, sp: 9, len: 8, a: 0.28, gap: 32 },
  ];
  layers.forEach((L, li) => {
    for (let r = 0; r < L.rows; r++) {
      const y = L.y + r * 5;
      for (let k = 0; k < W / L.gap + 2; k++) {
        const x =
          ((k * L.gap + hash(k + r * 13 + li * 7) * L.gap + t * L.sp * (r % 2 ? 1 : 0.7)) %
            (W + L.gap)) -
          L.gap;
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.5 + k + r);
        const col = isBiolume
          ? `rgba(94,242,220,${L.a * pulse * 1.4})`
          : `rgba(200,235,240,${L.a * pulse})`;
        px(ctx, col, x, y + Math.sin(t + k) * 0.6, L.len, 1);
      }
    }
  });

  // Bioluminescent plankton particles in deep water or during Biolume event
  if (isBiolume || night > 0.3) {
    const count = isBiolume ? 28 : 10;
    for (let i = 0; i < count; i++) {
      const bx = (hash(i + 500) * (W - 70) + 60 + Math.sin(t * 0.6 + i) * 8) % W;
      const by = HORIZON + 8 + hash(i + 550) * (H - HORIZON - 12);
      const glow = 0.3 + 0.7 * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
      if (bx > 180 || isBiolume) {
        px(ctx, `rgba(64,235,220,${glow * (isBiolume ? 0.65 : 0.35)})`, bx, by, 1, 1);
      }
    }
  }

  // Mountain & Pine reflections (smooth day-to-night color blending)
  const mtnReflCol = rgba(mix([150, 180, 180], [76, 91, 119], night), 0.11 + 0.01 * night);
  const pineReflCol = rgba(mix([31, 62, 59], [28, 44, 59], night), 0.13 + 0.05 * night);
  for (let x = 0; x < W; x += 2) {
    const ridge = ridgeAt(x);
    const depth = Math.min(27, Math.max(3, (HORIZON - ridge) * 0.32));
    const shimmer = Math.sin(t * 1.8 + x * 0.19) * 1.5;
    px(ctx, mtnReflCol, x + shimmer, HORIZON + depth, 1 + (x % 7 === 0 ? 2 : 0), 1);
    if (x % 6 === 0)
      px(
        ctx,
        pineReflCol,
        x - shimmer,
        HORIZON + 3 + hash(x + 1880) * 7,
        2,
        2 + hash(x + 1900) * 5,
      );
  }

  const waterPower = celestialVis * (moon ? 0.48 : 1);
  // Strictly gate volumetric rays by celestialVis so sun/moon light NEVER shines through solid terrain
  const volumetricPower = celestialVis * (1 - rainAmt * 0.72) * (moon ? 0.42 : 1);
  shader?.draw(ctx, actor.canvas, t, mx, my, waterPower, volumetricPower, night, rainAmt);

  // Depth-perspective fog bank hugging the far lake surface during rain (fades cleanly to clear foreground)
  if (fogDensity > 0.01) {
    const lakeFog = ctx.createLinearGradient(0, HORIZON - 6, 0, HORIZON + 46);
    lakeFog.addColorStop(0, rgba(fogCol, 0.44 * fogDensity));
    lakeFog.addColorStop(0.28, rgba(fogCol, 0.34 * fogDensity));
    lakeFog.addColorStop(0.68, rgba(fogCol, 0.14 * fogDensity));
    lakeFog.addColorStop(1, rgba(fogCol, 0));
    ctx.fillStyle = lakeFog;
    ctx.fillRect(0, HORIZON - 6, W, 52);
  }

  // Small stars can fall between distorted texture samples. Keep a faint broken glint.
  if (night > 0.1) {
    for (let k = 0; k < 48; k++) {
      const x = hash(k) * W,
        y = hash(k + 50) * 64;
      if (y >= ridgeAt(x)) continue;
      const flicker = night * starTwinkle(k) * (1 - rainAmt) * 0.52;
      px(
        ctx,
        rgba([182, 220, 255], flicker),
        x + Math.sin(t * 1.8 + k) * 2,
        HORIZON + (HORIZON - y) * 0.68,
        2,
      );
    }
  }
  // 11. Underwater Swimming Fish Silhouettes!
  if (st.subFish && st.subFish.length > 0) {
    for (const sf of st.subFish) {
      const dir = sf.vx >= 0 ? 1 : -1;
      const wag = Math.sin(t * 9 + sf.x * 0.2) * 0.8;
      const alpha = sf.curious ? 0.52 : 0.28;
      const shadowCol = isBiolume
        ? `rgba(45,212,191,${alpha})`
        : rgba(mix([14, 42, 56], [8, 18, 32], night), alpha + 0.15 * night);
      const w = sf.size;
      px(ctx, shadowCol, sf.x - w / 2, sf.y, w, 2);
      px(ctx, shadowCol, sf.x - w / 2 + 1, sf.y - 1, Math.max(2, w - 2), 1);
      // Tail fin wagging
      const tailX = dir > 0 ? sf.x - w / 2 - 2 : sf.x + w / 2;
      px(ctx, shadowCol, tailX, sf.y + wag, 2, 2);
    }
  }

  // 11b. Ambient Graceful Swans (Angsa) gliding randomly across the calm lake
  if (st.swans && st.swans.length > 0) {
    const swanFog = fogDensity * 0.25;
    const swanBody = css(mix(mix([244, 248, 250], [148, 170, 196], night), fogCol, swanFog));
    const swanHi = css(mix(mix([255, 255, 255], [186, 206, 228], night), fogCol, swanFog));
    const swanShade = css(mix(mix([198, 214, 224], [96, 118, 144], night), fogCol, swanFog));
    const swanBeak = css(mix(mix([238, 138, 52], [142, 86, 44], night), fogCol, swanFog));
    const cygnetBody = css(mix(mix([208, 218, 222], [116, 134, 156], night), fogCol, swanFog));
    const swanRefl = rgba(mix([228, 240, 248], [130, 155, 185], night), 0.24 * (1 - swanFog));
    const wakeCol = rgba(mix([225, 246, 252], [145, 178, 208], night), 0.36);

    for (const sw of st.swans) {
      const dDir = sw.dir;
      const sxp = Math.round(sw.x);
      const bob = Math.sin(t * 2.3 + sw.seed) * 0.45;
      const syp = Math.round(sw.y + bob);
      const dip = Math.sin(t * 1.1 + sw.seed * 2) > 0.82 ? 1 : 0;

      // Trailing gentle V-wake water ripples behind the swan
      for (let w = 0; w < 3; w++) {
        const wx = sxp - dDir * (5 + w * 4);
        const wa = (0.34 - w * 0.09) * (0.7 + 0.3 * Math.sin(t * 4 + w + sw.seed));
        px(ctx, rgba([225, 246, 252], wa), wx, syp + 1 + (w === 2 ? 1 : 0), 3, 1);
      }

      // Soft shimmering water reflection beneath the swan
      px(ctx, swanRefl, sxp - 3 + Math.sin(t * 3 + sw.seed), syp + 2, 7, 1);
      px(ctx, swanRefl, sxp - 2 + Math.sin(t * 3.5 + sw.seed + 1), syp + 3, 5, 1);

      // Buoyant rounded body + slightly raised feathery wing + upturned tail
      px(ctx, swanShade, sxp - 3, syp, 7, 1);
      px(ctx, swanBody, sxp - 3, syp - 2, 6, 2);
      px(ctx, swanHi, sxp - 2, syp - 3, 4, 1);
      // Upturned tail tip on the trailing side
      px(ctx, swanBody, dDir > 0 ? sxp - 4 : sxp + 3, syp - 2, 1, 1);

      // Graceful S-curved neck + head + orange beak on the leading side
      const neckX = dDir > 0 ? sxp + 2 : sxp - 2;
      px(ctx, swanBody, neckX, syp - 4, 1, 3);
      px(ctx, swanHi, neckX + dDir, syp - 6 + dip, 1, 3);
      const headX = dDir > 0 ? neckX + 1 : neckX - 2;
      px(ctx, swanHi, headX, syp - 6 + dip, 2, 2);
      px(ctx, "#18222e", dDir > 0 ? headX + 1 : headX, syp - 6 + dip, 1, 1);
      px(ctx, swanBeak, dDir > 0 ? headX + 2 : headX - 1, syp - 5 + dip, 1, 1);

      // Optional adorable baby cygnet paddling peacefully behind its parent
      if (sw.hasCygnet) {
        const cxp = Math.round(sw.x - dDir * 12);
        const cyp = Math.round(sw.y + 1 + Math.sin(t * 2.8 + sw.seed + 1.5) * 0.4);
        px(ctx, wakeCol, cxp - dDir * 3, cyp + 1, 2, 1);
        px(ctx, cygnetBody, cxp - 2, cyp - 1, 4, 2);
        px(ctx, cygnetBody, dDir > 0 ? cxp + 1 : cxp - 2, cyp - 3, 2, 2);
        px(ctx, swanBeak, dDir > 0 ? cxp + 3 : cxp - 3, cyp - 2, 1, 1);
      }
    }
  }

  // 12. Left Shoreline Reeds, Lily Pads & Wooden Willow Dock
  // Cattails & Reeds near left shore (smooth day-to-night color blending)
  const reedStemCol = css(mix([45, 90, 67], [18, 38, 36], night));
  const reedHeadCol = css(mix([92, 58, 33], [36, 25, 20], night));
  const reedPositions = [32, 36, 41, 44, 49, 54, 118, 122];
  reedPositions.forEach((rx, idx) => {
    const sway = Math.sin(t * 1.8 + idx) * 1.2;
    const rh = 9 + (idx % 3) * 3;
    const ry = HORIZON + 4 + (idx % 4) * 3;
    line(ctx, reedStemCol, rx, ry, rx + sway, ry - rh);
    if (idx % 2 === 0) {
      px(ctx, reedHeadCol, rx + sway * 0.8, ry - rh + 2, 1, 3);
    }
  });

  // Floating Lily Pads & Lotus in Shallows
  const lilyBaseCol = css(mix([58, 125, 82], [23, 56, 49], night));
  const lilyTopCol = css(mix([82, 158, 102], [33, 77, 66], night));
  const lilies = [
    { x: 48, y: HORIZON + 18, flower: true },
    { x: 60, y: HORIZON + 24, flower: false },
    { x: 54, y: HORIZON + 31, flower: false },
    { x: 112, y: HORIZON + 15, flower: true },
  ];
  lilies.forEach((lp, idx) => {
    const bob = Math.sin(t * 1.6 + idx * 2) * 0.5;
    px(ctx, lilyBaseCol, lp.x, lp.y + bob, 6, 2);
    px(ctx, lilyTopCol, lp.x + 1, lp.y - 1 + bob, 4, 1);
    if (lp.flower) {
      px(ctx, "#f48fb1", lp.x + 2, lp.y - 2 + bob, 2, 2);
      px(ctx, "#fce4ec", lp.x + 2, lp.y - 2 + bob, 1, 1);
    }
  });

  // Ambient Random Frogs (Kodok) perched on floating lily pads, blinking & hopping into the water
  if (st.lilyFrogs && st.lilyFrogs.length > 0) {
    const frogDark = css(mix([46, 110, 54], [18, 46, 32], night));
    const frogMid = css(mix([78, 158, 72], [28, 68, 46], night));
    const frogLight = css(mix([142, 206, 108], [52, 98, 66], night));
    const frogThroat = css(mix([216, 238, 166], [92, 118, 92], night));
    const frogEye = css(mix([244, 250, 212], [148, 172, 146], night));

    for (const fr of st.lilyFrogs) {
      const pad = lilies[fr.lilyIdx];
      if (!pad) continue;
      const padBob = Math.sin(t * 1.6 + fr.lilyIdx * 2) * 0.5;
      const baseX = pad.x + (pad.flower ? 0 : 1);
      const baseY = pad.y - 1 + padBob;

      if (fr.hopOut > 0) {
        if (fr.hopOut < 0.72) {
          // Cute parabolic leap off the lily pad into the shallows
          const hu = fr.hopOut / 0.72;
          const fx = baseX + fr.facing * hu * 9;
          const fy = baseY - Math.sin(hu * Math.PI) * 6.5 + hu * 2;
          px(ctx, frogMid, fx, fy - 1, 3, 2);
          px(ctx, frogDark, fx - fr.facing, fy + 1, 2, 1);
        } else {
          // Tiny concentric plop splash when frog lands in water
          const su = (fr.hopOut - 0.72) / 0.28;
          const sxp = baseX + fr.facing * 9 + 1;
          const syp = baseY + 2;
          const r = 1 + su * 4.5;
          const sa = (1 - su) * 0.75;
          px(ctx, `rgba(225,248,252,${sa})`, sxp - r, syp, 1, 1);
          px(ctx, `rgba(225,248,252,${sa})`, sxp + r, syp, 1, 1);
          if (su < 0.5) px(ctx, `rgba(245,252,255,${sa})`, sxp, syp - 1 - su * 2, 1, 1);
        }
      } else {
        const croak = Math.sin(t * 3.4 + fr.seed) > 0.76;
        const blink = (t + fr.seed * 3.1) % 4.2 > 4.02;
        // Compact seated frog silhouette
        px(ctx, frogDark, baseX, baseY - 1, 4, 2);
        px(ctx, frogMid, baseX + (fr.facing > 0 ? 1 : 0), baseY - 2, 3, 2);
        px(ctx, frogLight, baseX + 1, baseY - 2, 2, 1);
        // Throat puff when croaking
        const throatX = fr.facing > 0 ? baseX + 3 : baseX;
        px(ctx, frogThroat, throatX, baseY - 1, 1, croak ? 2 : 1);
        // Tiny expressive eye
        const eyeX = fr.facing > 0 ? baseX + 2 : baseX + 1;
        px(ctx, blink ? frogDark : frogEye, eyeX, baseY - 3, 1, 1);
      }
    }
  }

  // Wooden Willow Dock on far left (x: 0..34)
  const dockY = HORIZON + 12;
  // Pilings & Reflection
  for (const pxX of [6, 18, 30]) {
    px(ctx, "#2e1b0f", pxX, dockY, 3, 14);
    px(ctx, "rgba(25,16,10,0.35)", pxX + Math.sin(t * 2) * 1, dockY + 14, 3, 6);
  }
  // Dock Planks
  px(ctx, "#5a351d", 0, dockY - 2, 34, 3);
  for (let dx = 1; dx < 33; dx += 4) {
    px(ctx, "#8c5630", dx, dockY - 2, 3, 2);
  }
  // Dock Post & Hanging Warm Lantern (lights up ONLY at night, fading smoothly at dusk/dawn, attracting laron)
  px(ctx, "#4a2b17", 29, dockY - 14, 2, 12);
  px(ctx, "#4a2b17", 29, dockY - 14, 5, 1);
  const lanternAmt = d.isNight
    ? smootherstep(2.04, 2.34, d.phase) * (1 - smootherstep(3.72, 3.98, d.phase))
    : 0;
  const mothAmt = d.isNight
    ? smootherstep(2.14, 2.44, d.phase) * (1 - smootherstep(3.66, 3.94, d.phase))
    : 0;
  const lanternOn = lanternAmt > 0.02;
  const lanternX = 33;
  const lanternY = dockY - 12;
  // Iron lantern cap and base frame
  px(ctx, "#2a1f1b", lanternX, lanternY - 1, 2, 1);
  px(ctx, "#2a1f1b", lanternX, lanternY + 3, 2, 1);
  // Smoothly transition lantern glass from unlit cool glass to warm amber flame
  px(ctx, css(mix([100, 116, 134], [255, 190, 79], lanternAmt)), lanternX, lanternY, 2, 3);
  if (lanternOn) {
    const flicker = 0.88 + 0.12 * Math.sin(t * 7.5 + Math.sin(t * 3.1));
    const intensity = lanternAmt * flicker;
    px(ctx, rgba([255, 243, 184], lanternAmt), lanternX, lanternY + 1, 2, 1);

    // Warm radial lantern bloom against the dark night sky
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const lampGrad = ctx.createRadialGradient(
      lanternX + 1,
      lanternY + 1.5,
      1,
      lanternX + 1,
      lanternY + 1.5,
      14,
    );
    lampGrad.addColorStop(0, `rgba(255,224,130,${0.34 * intensity})`);
    lampGrad.addColorStop(0.45, `rgba(255,180,75,${0.14 * intensity})`);
    lampGrad.addColorStop(1, "rgba(255,160,60,0)");
    ctx.fillStyle = lampGrad;
    ctx.fillRect(lanternX - 13, lanternY - 13, 28, 28);
    ctx.restore();

    const lGlow = (0.24 + 0.05 * Math.sin(t * 6)) * intensity;
    for (let r = 1; r <= 6; r++) {
      px(
        ctx,
        `rgba(255,195,90,${lGlow * (1 - r / 7)})`,
        34 - r,
        dockY - 11 - r * 0.5,
        r * 2,
        r * 2,
      );
    }

    // Fluttering moths (laron) orbiting & darting around the glowing dock lantern at night
    if (mothAmt > 0.02) {
      const mothCount = rainAmt > 0.65 ? 2 : rainAmt > 0.25 ? 4 : 6;
      const damp = (1 - rainAmt * 0.45) * mothAmt;
      for (let m = 0; m < mothCount; m++) {
        const dir = m % 2 === 0 ? 1 : -1;
        const speed = (2.6 + hash(m + 21) * 1.9) * dir;
        const orbit = t * speed + hash(m + 41) * Math.PI * 2;
        const rx = 3.2 + (m % 3) * 2.1 + Math.sin(t * 1.7 + m * 2.1) * 1.1;
        const ry = 2.0 + ((m + 1) % 3) * 1.3 + Math.cos(t * 2.1 + m) * 0.6;
        const flutter = Math.sin(t * (16 + m * 2.3) + m * 3.7) * 0.9;
        const laronX = lanternX + 1 + Math.cos(orbit) * rx;
        const laronY = lanternY + 1 + Math.sin(orbit * 1.35 + m * 0.8) * ry + flutter;
        const flap = Math.sin(t * 26 + m * 4.7);
        const bodyAlpha = (0.68 + 0.32 * Math.max(0, flap)) * damp;
        px(ctx, `rgba(255,247,208,${bodyAlpha})`, laronX, laronY, 1, 1);
        // Tiny flickering wing pixel so the laron reads clearly as a fluttering moth
        if (flap > 0.15) {
          const wingDx = Math.cos(orbit) >= 0 ? -1 : 1;
          px(ctx, `rgba(255,232,168,${0.48 * damp})`, laronX + wingDx, laronY - 1, 1, 1);
        }
      }
    }

    // Lantern reflection on dockside water
    for (let k = 0; k < 5; k++) {
      px(
        ctx,
        `rgba(255,195,90,${(0.24 - k * 0.038) * intensity})`,
        32 + Math.sin(t * 3 + k) * 1.5,
        dockY + 12 + k * 3,
        4 - k * 0.5,
        1,
      );
    }
  } else {
    // Daytime unlit lantern glass highlight
    px(ctx, "#8fa2b5", lanternX, lanternY, 1, 2);
  }

  // 13. Natural Jumping Fish in background
  if ((st.fishJump ?? 0) > 0) {
    const left = st.fishJump!;
    const progress = Math.max(0, Math.min(1, (1.35 - left) / 0.95));
    const fx = st.fishX ?? 190;
    const waterY = st.fishY ?? HORIZON + 8;
    if (left > 0.3) {
      const fy = waterY - Math.sin(progress * Math.PI) * 17;
      const facing = progress < 0.5 ? 1 : -1;
      px(ctx, "#d5b45b", fx, fy, 7, 3);
      px(ctx, "#e9d17c", fx + (facing > 0 ? 2 : 1), fy - 2, 4, 2);
      px(ctx, "#6c9b8c", fx + (facing > 0 ? 1 : 5), fy + 2, 2, 2);
      px(ctx, "#f7e8b7", fx + (facing > 0 ? 6 : 0), fy, 1, 1);
    } else {
      const splashAge = (0.3 - left) / 0.3;
      const radius = 2 + splashAge * 7;
      px(ctx, `rgba(225,246,250,${1 - splashAge})`, fx - radius, waterY, 2, 1);
      px(ctx, `rgba(225,246,250,${1 - splashAge})`, fx + radius, waterY, 2, 1);
      px(
        ctx,
        `rgba(225,246,250,${1 - splashAge})`,
        fx - radius * 0.5,
        waterY - splashAge * 3,
        1,
        2,
      );
    }
  }

  // 14. Boat & Angler (Movable left/right across the lake + directional facing & casting!)
  const boatLevel = st.boatLevel ?? 0;
  const bx = Math.round(st.boatX ?? 70);
  const boatVx = st.boatVx ?? 0;
  const facing = (st.facing ?? 1) < 0 ? -1 : 1;
  const mxBoat = (dx: number, w = 1) => (facing > 0 ? bx + dx : bx + 60 - dx - w);
  const by = 130 + Math.round(Math.sin(t * 1.5 + bx * 0.05) * 1);
  const hull =
    boatLevel >= 3
      ? ["#384b5c", "#4d6478", "#283645", "#1b2530"]
      : boatLevel === 2
        ? ["#5c3d2e", "#754f3c", "#452c20", "#2e1d15"]
        : boatLevel === 1
          ? ["#7c4728", "#945632", "#5e341c", "#422413"]
          : ["#6b3f22", "#7d4a28", "#5a331b", "#3f2413"];

  const ax = bx + 30,
    ay = by,
    waterline = by + 5;
  const rodTipX = ax + facing * 20,
    rodTipY = ay - 26;

  // Boat Wake ripples when moving left or right
  if (Math.abs(boatVx) > 1.5) {
    const wakeX = boatVx > 0 ? bx - 6 : bx + 62;
    for (let w = 0; w < 4; w++) {
      const wx = wakeX - Math.sign(boatVx) * w * 5 + Math.sin(t * 10 + w) * 1.5;
      px(ctx, `rgba(225,248,252,${0.48 - w * 0.1})`, wx, waterline + 1 + w, 4, 1);
    }
  }

  // Isolate the actual sprite so the reflection follows its gear, posture and upgrades.
  const lake = ctx;
  ctx = actor;
  ctx.clearRect(0, 0, W, H);

  // Boat Canopy / Steam Launch Superstructure (mirrors with boat facing)
  if (boatLevel === 2) {
    // Canopy supports
    line(ctx, "#4a2c18", mxBoat(8), by, mxBoat(10), by - 22);
    line(ctx, "#4a2c18", mxBoat(44), by, mxBoat(42), by - 22);
    // Striped Canopy Roof
    px(ctx, "#d96b43", mxBoat(6, 40), by - 24, 40, 3);
    for (let dx = 8; dx < 44; dx += 6) {
      px(ctx, "#f4e8c1", mxBoat(dx, 3), by - 24, 3, 3);
    }
  } else if (boatLevel >= 3) {
    // Steam Launch Cabin & Brass Smokestack at stern
    px(ctx, "#2b3a4a", mxBoat(6, 18), by - 14, 18, 14);
    px(ctx, "#d4a359", mxBoat(5, 20), by - 15, 20, 2);
    // Glowing cabin porthole
    px(ctx, css(mix([168, 218, 220], [255, 209, 102], lanternAmt)), mxBoat(12, 5), by - 9, 5, 4);
    // Brass smokestack
    px(ctx, "#c98a3b", mxBoat(13, 4), by - 24, 4, 9);
    px(ctx, "#e6b86a", mxBoat(12, 6), by - 25, 6, 2);
    // Steam puffs drifting toward stern
    const stackX = mxBoat(13, 3);
    for (let sp = 0; sp < 4; sp++) {
      const spAge = ((t * 1.8 + sp * 0.7) % 3) / 3;
      px(
        ctx,
        `rgba(240,246,250,${(1 - spAge) * 0.45})`,
        stackX - facing * spAge * 8 - boatVx * 0.08,
        by - 27 - spAge * 9,
        3,
        2,
      );
    }
  }

  // Open gunwale, bench and tackle chest above the waterline.
  px(ctx, "#382638", bx + 3, by - 3, 54, 4);
  px(ctx, "#b96537", bx + 5, by - 3, 50);
  px(ctx, "#f8c579", bx + 6, by - 4, 48);
  px(ctx, "#462e31", mxBoat(9, 10), by - 7, 10, 7);
  px(ctx, "#b45531", mxBoat(10, 8), by - 6, 8, 5);
  px(ctx, "#f4b95e", mxBoat(9, 10), by - 6, 10, 1);
  px(ctx, "#ffe29e", mxBoat(13, 2), by - 5, 2, 2);
  // Boat Hull
  for (let r = 0; r < 8; r++) {
    const inset = Math.floor(r * r * 0.18);
    px(
      ctx,
      r === 0 ? (boatLevel >= 3 ? "#d4a359" : "#c98a4b") : hull[r % 4 === 0 ? 3 : r % 2 ? 1 : 0]!,
      bx + inset,
      by + r,
      60 - inset * 2,
      1,
    );
  }
  px(ctx, boatLevel >= 3 ? "#f0c87a" : "#e2a85c", mxBoat(2, 52), by + 3, 52, 1);

  for (let i = 0; i < 5; i++) {
    px(ctx, "#563338", bx + 7 + i * 11, by, 1, 5);
    px(ctx, "#ffdb91", bx + 7 + i * 11, by + 1);
  }
  px(ctx, "#ffcf80", bx, by, 60);
  for (let i = 0; i < 8; i++) {
    px(
      ctx,
      "rgba(182,244,238,.52)",
      bx + 3 + i * 7,
      by + 8 + Math.sin(t * 2 + i),
      3 + Math.sin(t + i) * 2,
    );
  }
  // Boat Bow Lantern (mounted at the front bow in the direction the boat faces)
  const hasBoatLantern = boatLevel >= 1 || lanternOn;
  if (hasBoatLantern) {
    const lx = mxBoat(57, 2),
      ly = by - 5;
    line(ctx, "#4a2c18", mxBoat(54, 1), by, lx + (facing < 0 ? 1 : 0), ly);
    px(ctx, css(mix([148, 163, 184], [255, 209, 102], lanternAmt)), lx, ly, 2, 3);
    if (lanternOn) {
      const bGlow = (0.25 + 0.05 * Math.sin(t * 7)) * lanternAmt;
      for (let r = 1; r <= 7; r++) {
        px(
          ctx,
          `rgba(255,205,100,${bGlow * (1 - r / 8)})`,
          lx + 1 - r,
          ly + 1 - r * 0.5,
          r * 2,
          r * 2,
        );
      }
      // Warm reflection on water ahead of bow
      for (let k = 0; k < 5; k++) {
        px(
          ctx,
          `rgba(255,200,95,${(0.24 - k * 0.04) * lanternAmt})`,
          lx - 1 + Math.sin(t * 4 + k) * 2,
          waterline + 3 + k * 2,
          4 - k * 0.5,
          1,
        );
      }
    }
  }

  // Angler (seated, facing left or right with breathing, wind-blown scarf & dynamic posture)
  const pull =
    st.phase === "reeling" ? Math.round(Math.sin(t * 22) * 1.4) - (st.fishPulling ? 1 : 0) : 0;
  const breath = Math.sin(t * 2.2) > 0.3 ? -1 : 0;
  const lean = st.phase === "reeling" ? -facing : 0;
  px(ctx, "#2c5c6a", ax - 4 + lean, ay - 10 + breath, 9, 10 - breath); // coat
  px(ctx, "#1f4450", ax - 4, ay - 3, 9, 3);
  px(ctx, "#f2c9a0", facing > 0 ? ax - 2 : ax - 3, ay - 15 + breath, 6, 5); // face
  px(ctx, "#1b2533", facing > 0 ? ax + 2 : ax - 2, ay - 13 + breath, 1, 1); // eye
  // Hat
  const hatBrimX = facing > 0 ? ax - 4 : ax - 5;
  const hatCrownX = facing > 0 ? ax - 2 : ax - 3;
  px(ctx, "#e0a24a", hatBrimX, ay - 17 + breath, 10, 2);
  px(ctx, "#c8862f", hatCrownX, ay - 19 + breath, 6, 2);
  px(ctx, "#a2442f", hatBrimX, ay - 16 + breath, 10, 1);
  // Hair, cheek, scarf collar and light on the coat.
  px(ctx, "#603533", facing > 0 ? ax - 3 : ax + 1, ay - 15 + breath, 3, 3);
  px(ctx, "#e78b64", ax + facing, ay - 12 + breath, 2);
  px(ctx, "#ffc768", hatCrownX, ay - 19 + breath, 5);
  px(ctx, "#ffda7c", hatBrimX, ay - 17 + breath, 9);
  px(ctx, "#722f35", ax - 4, ay - 10 + breath, 9, 2);
  px(ctx, "#f4643d", ax - 4, ay - 10 + breath, 8);
  px(ctx, "#77a799", ax - 4, ay - 8 + breath, 1, 6);
  px(ctx, "#1a3647", ax + facing, ay - 7 + breath, 1, 7);
  px(ctx, "#ffa955", ax + facing, ay - 5 + breath);
  // Wind-blown red scarf tail behind angler
  const scarfWave = Math.round(Math.sin(t * 6) * 1.2);
  px(ctx, "#c94a38", facing > 0 ? ax - 6 : ax + 4, ay - 10 + breath, 3, 2);
  px(ctx, "#a23828", facing > 0 ? ax - 8 : ax + 7, ay - 10 + breath + scarfWave, 2, 1);

  // Arm & Hand
  const handX = facing > 0 ? ax + 6 + pull : ax - 7 - pull,
    handY = ay - 7 + breath;
  px(ctx, "#2c5c6a", facing > 0 ? ax + 3 : ax - 6, ay - 8 + breath, 4, 2);
  px(ctx, "#f2c9a0", handX, handY - 1, 2, 2);

  // 15. Dynamic Curved Fishing Rod (casts & bends left or right depending on facing!)
  const rodColors = ["#8a5a2b", "#a47138", "#c28342", "#64748b", "#7dd3fc", "#f472b6"];
  const rodColor = rodColors[Math.min(rodColors.length - 1, st.rodLevel ?? 0)]!;
  const tension = st.tension ?? 0;
  const gripX = facing > 0 ? handX : handX + 1;

  let tipX = rodTipX,
    tipY = rodTipY;
  let ctrlX = (gripX + rodTipX) / 2,
    ctrlY = (handY + rodTipY) / 2 - 3;

  if (st.phase === "charging") {
    tipX = gripX - facing * (10 + st.power * 8);
    tipY = rodTipY - 4 + st.power * 3;
    ctrlX = gripX - facing * 4;
    ctrlY = handY - 14;
  } else if (st.phase === "bite") {
    tipX = rodTipX + facing * 4;
    tipY = rodTipY + 8;
    ctrlX = gripX + facing * 10;
    ctrlY = rodTipY - 2;
  } else if (st.phase === "reeling") {
    const bend = 4 + tension * 12 + (st.fishPulling ? 4 : 0);
    tipX = rodTipX + facing * (3 + Math.sin(t * 28) * (0.6 + tension));
    tipY = rodTipY + bend;
    ctrlX = gripX + facing * 11;
    ctrlY = rodTipY - 4 + bend * 0.25;
  } else if ((st.jigAnim ?? 0) > 0) {
    tipY = rodTipY - 4;
  }

  quadCurvePx(ctx, rodColor, gripX, handY, ctrlX, ctrlY, tipX, tipY, 26);
  // Reel handle at grip
  px(ctx, "#e0a24a", facing > 0 ? handX + 1 : handX - 1, handY - 1, 2, 2);

  ctx = lake;
  ctx.save();
  for (let r = 0; r < 32; r++) {
    const shift = Math.round(Math.sin(t * 2.1 + r * 0.8) * (1 + r * 0.09) + hash(r) * 2 - 1);
    ctx.globalAlpha = (0.46 - 0.012 * r) * (0.7 + hash(r) * 0.3);
    ctx.drawImage(actor.canvas, 0, by + 7 - r, W, 1, shift, by + 8 + r, W, 1);
  }
  ctx.restore();
  ctx.drawImage(actor.canvas, 0, 0);

  // "PERFECT CAST!" sparkle text above angler
  if ((st.perfectFlash ?? 0) > 0) {
    const py = ay - 26 - (1 - st.perfectFlash!) * 8;
    px(ctx, "#fde047", ax - 6, py, 16, 2);
    px(ctx, "#ffffff", ax - 4, py - 1, 12, 1);
  }

  // 16. Fishing Line, Bobber, Nibble Rings & Active Reeling Fight
  if (st.bobber) {
    const b = st.bobber;
    let bxp = b.x,
      byp = b.y;

    if (st.phase === "casting") {
      const u = st.castT;
      bxp = tipX + (b.x - tipX) * u;
      const arc = Math.min(26, Math.max(6, (b.y - tipY) * 0.42));
      byp = tipY + (b.y - tipY) * u - Math.sin(u * Math.PI) * arc;
    } else if (st.phase === "waiting") {
      const nibbleOffset = (st.nibbleAnim ?? 0) > 0 ? 2.2 : 0;
      const jigOffset = (st.jigAnim ?? 0) > 0 ? -1.8 : 0;
      byp += Math.round(Math.sin(t * 3) * 0.6 + nibbleOffset + jigOffset);
      if ((st.jigAnim ?? 0) > 0) {
        bxp -= facing * 1.5;
      }
    } else if (st.phase === "bite") {
      byp += 3 + Math.round(Math.abs(Math.sin(t * 18)) * 2.5);
    } else if (st.phase === "reeling") {
      // As reelProgress goes 0 -> 1, the hooked fish is pulled closer to the bow side of the boat!
      const prog = Math.max(0, Math.min(0.88, st.reelProgress ?? 0));
      const targetX = facing > 0 ? bx + 68 : bx - 8;
      const targetY = waterline + 2;
      bxp =
        b.x +
        (targetX - b.x) * prog +
        Math.sin(t * (st.fishPulling ? 18 : 8)) * (st.fishPulling ? 5 : 2.5);
      byp = b.y + (targetY - b.y) * prog + Math.cos(t * 14) * 1.5;
    }

    // Bobber reflection
    if (st.phase === "casting" && byp >= HORIZON - 2) {
      const fade = Math.max(0, Math.min(0.18, (byp - HORIZON + 5) * 0.025));
      px(
        ctx,
        `rgba(242,220,166,${fade})`,
        bxp - 2 + Math.sin(t * 3) * 2,
        Math.min(H - 1, byp + 3),
        2,
        1,
      );
    } else if (st.phase === "waiting" || st.phase === "bite" || st.phase === "reeling") {
      px(ctx, "rgba(217,69,59,0.22)", bxp + Math.sin(t * 3) * 2, Math.min(H - 1, byp + 3), 2, 1);
    }

    // Fishing Line (Catenary sag when waiting, vibrating taut line when reeling!)
    const n = 44;
    const isTaut = st.phase === "reeling" || st.phase === "bite";
    const lineColor =
      st.phase === "reeling" && tension > 0.78
        ? "rgba(255,110,95,0.95)"
        : st.phase === "reeling" && tension > 0.5
          ? "rgba(255,215,115,0.9)"
          : "rgba(240,234,214,0.85)";
    ctx.fillStyle = lineColor;
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const sag = isTaut ? Math.max(0.4, 2.5 * (1 - tension)) : 10;
      const vib = isTaut && st.fishPulling ? Math.sin(u * Math.PI * 4 + t * 50) * 0.7 : 0;
      const x = tipX + (bxp - tipX) * u;
      const y = tipY + (byp - tipY) * u + Math.sin(u * Math.PI) * sag + vib;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }

    // Hooked Fish Silhouette & Thrashing Foam during Reeling
    if (st.phase === "reeling") {
      const fCol = st.fishColor ?? "#72efdd";
      const thrashX = bxp + Math.sin(t * 24) * 2;
      // Underwater shadow + flash of fish flank
      px(ctx, "rgba(12,28,40,0.65)", thrashX - 4, byp + 2, 8, 3);
      if (Math.sin(t * 16) > 0) {
        px(ctx, fCol, thrashX - 2, byp + 1, 5, 2);
      }
      // Whitewater foam & spray droplets when fish is fighting
      const sprayCount = st.fishPulling ? 6 : 3;
      for (let sp = 0; sp < sprayCount; sp++) {
        const sx = bxp + Math.cos(t * 15 + sp * 2.1) * (4 + sp);
        const sy = byp - Math.abs(Math.sin(t * 18 + sp * 1.7)) * (st.fishPulling ? 6 : 3);
        px(ctx, "rgba(235,250,255,0.85)", sx, sy, 1, 1);
      }
    }

    // Draw Bobber
    const submerged = st.phase === "bite" || st.phase === "reeling" || (st.nibbleAnim ?? 0) > 0.15;
    px(ctx, "#fdf6e3", bxp - 1, byp - 3, 3, 2);
    if (!submerged) px(ctx, "#d9453b", bxp - 1, byp - 1, 3, 2);
    else px(ctx, "#d9453b", bxp - 1, byp - 1, 3, 1);

    // Concentric Ripple Rings around Bobber
    if (st.phase !== "casting") {
      const speed = (st.nibbleAnim ?? 0) > 0 || (st.jigAnim ?? 0) > 0 ? 12 : 6;
      const rr = (t * speed) % 10;
      const a = 0.55 * (1 - rr / 10);
      px(ctx, `rgba(220,245,248,${a})`, bxp - 3 - rr, byp + 1, 2, 1);
      px(ctx, `rgba(220,245,248,${a})`, bxp + 2 + rr, byp + 1, 2, 1);
    }

    // Subtle Nibble "?" or twitch droplets
    if (st.phase === "waiting" && (st.nibbleAnim ?? 0) > 0) {
      px(ctx, "rgba(235,248,255,0.85)", bxp - 3, byp - 2, 1, 1);
      px(ctx, "rgba(235,248,255,0.85)", bxp + 3, byp - 3, 1, 1);
    }

    // Strike "!!" Alert Cue
    if (st.phase === "bite") {
      const flash = Math.floor(t * 10) % 2 === 0;
      const alertCol = flash ? "#ffd27a" : "#ff4d6d";
      px(ctx, alertCol, bxp - 2, byp - 17, 2, 7);
      px(ctx, alertCol, bxp - 2, byp - 8, 2, 2);
      px(ctx, alertCol, bxp + 2, byp - 17, 2, 7);
      px(ctx, alertCol, bxp + 2, byp - 8, 2, 2);
      for (let k = 0; k < 5; k++) {
        px(
          ctx,
          "rgba(255,255,255,0.85)",
          bxp - 5 + k * 2.5,
          byp + 1 - Math.abs(Math.sin(t * 12 + k)) * 4,
          1,
          1,
        );
      }
    }
  }

  // Cast Landing Splash
  if (st.splash > 0 && st.bobber) {
    const s = 1 - st.splash;
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * Math.PI;
      px(
        ctx,
        `rgba(230,248,252,${st.splash})`,
        st.bobber.x + Math.cos(a) * s * 9,
        st.bobber.y - Math.sin(a) * s * 9,
        1,
        1,
      );
    }
  }

  // Surface ambient splash
  if ((st.surfaceSplash ?? 0) > 0) {
    const age = 1 - st.surfaceSplash!;
    const radius = 1 + age * 5;
    const sx = st.surfaceX ?? 220,
      sy = st.surfaceY ?? HORIZON + 8;
    px(ctx, `rgba(220,245,250,${st.surfaceSplash})`, sx - radius, sy, 2, 1);
    px(ctx, `rgba(220,245,250,${st.surfaceSplash})`, sx + radius, sy, 2, 1);
    px(ctx, `rgba(245,252,255,${st.surfaceSplash})`, sx, sy - age * 3, 1, 2);
  }

  // 17. Weather Overlays: Layered Valley Mist Puffs & Physically-Aligned Rainfall
  if (rainAmt > 0.01) {
    // Subtle upper-sky raincloud shadow only (foreground stays crisp so depth fog reads naturally!)
    const skyShade = (isStormWeather ? 0.2 : 0.1) * rainAmt;
    const overcast = ctx.createLinearGradient(0, 0, 0, HORIZON + 20);
    const shadeRgb = isStormWeather ? "12,22,38" : "19,32,51";
    overcast.addColorStop(0, `rgba(${shadeRgb},${skyShade})`);
    overcast.addColorStop(0.75, `rgba(${shadeRgb},${skyShade * 0.4})`);
    overcast.addColorStop(1, `rgba(${shadeRgb},0)`);
    ctx.fillStyle = overcast;
    ctx.fillRect(0, 0, W, HORIZON + 20);

    // Drifting low-lying fog banks rolling across the valley & far lake surface (realistic short visibility)
    for (let m = 0; m < 6; m++) {
      const mRad = 44 + (m % 3) * 18;
      const speed = 2.0 + (m % 3) * 0.65;
      const mxp = ((m * 72 + t * speed) % (W + mRad * 2)) - mRad;
      const myp = HORIZON - 14 + (m % 3) * 14 + Math.sin(t * 0.35 + m * 1.9) * 4;
      const puff = ctx.createRadialGradient(mxp, myp, 3, mxp, myp, mRad);
      const puffAlpha = (0.14 - 0.03 * night) * fogDensity;
      puff.addColorStop(0, rgba(fogCol, puffAlpha));
      puff.addColorStop(0.5, rgba(fogCol, puffAlpha * 0.48));
      puff.addColorStop(1, rgba(fogCol, 0));
      ctx.fillStyle = puff;
      ctx.fillRect(mxp - mRad, myp - mRad, mRad * 2, mRad * 2);
    }

    // Physically aligned rainfall + stationary perspective water ripples on impact.
    // Speed, travel time, and cycle length are strictly time-invariant per drop so
    // drizzle fade-in / fade-out NEVER shifts `t % cycle` backwards (drops always fall downward!).
    const isStorm = weather === "storm";
    const maxDrops = isStorm ? 108 : 78;
    const dropCount = Math.max(2, Math.round(maxDrops * Math.pow(rainAmt, 1.3)));
    const alphaScale = 0.35 + 0.65 * rainAmt;
    // Calm lakeside diagonal drizzle angle; constant so trajectories never drift backwards
    const windVx = -9;
    const rainBright = mix([216, 240, 250], [150, 186, 218], night);
    const rainSoft = mix([182, 218, 236], [116, 152, 188], night);
    const splashCol = mix([234, 248, 255], [164, 200, 230], night);

    ctx.lineWidth = 1;
    for (let i = 0; i < dropCount; i++) {
      const depth = Math.pow(hash(i + 301), 0.85); // 0 = distant near horizon, 1 = foreground
      const speed = 104 * (0.68 + 0.54 * depth);
      const startY = -10 - hash(i + 610) * 18;
      const impactY = HORIZON + 2 + depth * (H - HORIZON - 7);
      const travel = Math.max(0.25, (impactY - startY) / speed);
      const rippleDur = 0.44 + depth * 0.26;
      const cycle = travel + rippleDur;
      const rawTime = t + hash(i + 910) * cycle;
      const cycleIdx = Math.floor(rawTime / cycle);
      const age = rawTime - cycleIdx * cycle;

      // Fixed landing spot per drop cycle — fresh random X every cycle, never dragged by wind!
      const impactX = hash(i * 19.37 + cycleIdx * 73.13 + 210) * (W + 16) - 8;

      if (age < travel) {
        // Compute drop trajectory strictly backward from its fixed landing spot along (windVx, speed)
        const timeLeft = travel - age;
        const headX = impactX - windVx * timeLeft;
        const headY = impactY - speed * timeLeft;
        if (headY < -8 || headX < -10 || headX > W + 10) continue;

        const streakDt = 0.02 + 0.014 * depth + 0.008 * rainAmt;
        const tailX = headX - windVx * streakDt;
        const tailY = headY - speed * streakDt;
        const dropAlpha = (0.24 + 0.34 * depth) * alphaScale;
        ctx.strokeStyle = rgba(depth > 0.55 ? rainBright : rainSoft, dropAlpha);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, Math.min(impactY, headY));
        ctx.stroke();
      } else if (impactX >= -4 && impactX <= W + 4) {
        // Stationary water impact: micro splash plume + expanding foreshortened pixel ripple ring
        const u = (age - travel) / rippleDur;
        const fade = Math.pow(1 - u, 1.35) * (0.42 + 0.42 * depth) * alphaScale;
        if (fade <= 0.02) continue;

        // Tiny vertical water crown bounce right at impact
        if (u < 0.28) {
          const crownU = u / 0.28;
          const lift = Math.sin(crownU * Math.PI) * (1.1 + depth * 1.4);
          px(
            ctx,
            rgba(splashCol, (1 - crownU * 0.6) * 0.72 * alphaScale),
            impactX,
            impactY - lift,
            1,
            1,
          );
        }

        // Calm expanding elliptical ripple centered firmly at (impactX, impactY)
        const rx = 0.8 + Math.pow(u, 0.72) * (2.4 + depth * 3.8);
        const ry = Math.max(0.45, rx * 0.33);
        const ringCol = rgba(splashCol, fade);
        px(ctx, ringCol, impactX - rx, impactY, 1, 1);
        px(ctx, ringCol, impactX + rx, impactY, 1, 1);
        if (rx > 1.8) {
          const arcCol = rgba(splashCol, fade * 0.62);
          const midX = rx * 0.55;
          px(ctx, arcCol, impactX - midX, impactY - ry, 1, 1);
          px(ctx, arcCol, impactX + midX, impactY - ry, 1, 1);
          px(ctx, arcCol, impactX - midX, impactY + ry, 1, 1);
          px(ctx, arcCol, impactX + midX, impactY + ry, 1, 1);
        }
        if (depth > 0.4 && rx > 2.6) {
          const crestCol = rgba(splashCol, fade * 0.42);
          px(ctx, crestCol, impactX, impactY - ry, 1, 1);
          px(ctx, crestCol, impactX, impactY + ry, 1, 1);
        }
      }
    }
  }

  if ((st.lightningFlash ?? 0) > 0) {
    ctx.fillStyle = `rgba(235,245,255,${st.lightningFlash! * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }

  // 18. Fireflies fade smoothly in at dusk/night and gently out at dawn or rain
  const fireflyFade = smootherstep(0.2, 0.58, night) * clamp01(1 - rainAmt * 2.2);
  if (fireflyFade > 0.02) {
    for (let k = 0; k < 10; k++) {
      const fx = (hash(k) * W + Math.sin(t * 0.5 + k) * 14) % W;
      const fy = HORIZON - 4 - hash(k + 9) * 24 + Math.sin(t + k * 2) * 3;
      const pulse = Math.sin(t * 2.4 + k * 3);
      if (pulse > 0.1) {
        px(ctx, `rgba(255,230,120,${fireflyFade * pulse * 0.3})`, fx - 1, fy - 1, 3, 3);
        px(ctx, `rgba(255,245,160,${fireflyFade})`, fx, fy, 1, 1);
      }
    }
  }

  // 19. Realistic Cinematic Sunlight Optical Lens Flare (veiling glare + chromatic aperture ghosts)
  // Drawn in screen space over the whole frame so it feels like real sunlight hitting a camera lens,
  // dimming naturally whenever the sun passes behind mountains, clouds, or rain.
  const lensK = sunVis * (1 - sunCloudOcc * 0.8) * (1 - night) * weatherDim;
  if (lensK > 0.02) {
    const breath = 0.92 + 0.08 * Math.sin(t * 1.8);
    const k = lensK * breath * (0.85 + 0.3 * sunLow);
    const cx = W * 0.5;
    const cy = H * 0.52;
    const ax = cx - sx;
    const ay = cy - sy;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Subtle warm sunlit veiling glare around the sun (soft circular optical halation, zero lines)
    const veil = ctx.createRadialGradient(sx, sy, 2, sx, sy, 40);
    veil.addColorStop(0, rgba([255, 248, 224], 0.15 * k));
    veil.addColorStop(0.3, rgba(sunCol, 0.075 * k));
    veil.addColorStop(0.68, rgba([255, 198, 128], 0.028 * k));
    veil.addColorStop(1, "rgba(255,198,128,0)");
    ctx.fillStyle = veil;
    ctx.fillRect(sx - 40, sy - 40, 80, 80);

    // Helper for translucent glowing camera aperture bokeh discs
    const drawBokeh = (u: number, r: number, col: RGB, alpha: number) => {
      const gx = sx + ax * u;
      const gy = sy + ay * u;
      const grad = ctx.createRadialGradient(gx, gy, r * 0.15, gx, gy, r);
      grad.addColorStop(0, rgba(col, alpha * 0.55));
      grad.addColorStop(0.72, rgba(col, alpha * 0.85));
      grad.addColorStop(0.92, rgba(col, alpha * 1.1));
      grad.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    };

    // Helper for realistic hollow chromatic prism ring (warm amber outer rim, cool cyan-green inner rim)
    const drawChromaticRing = (u: number, r: number, alpha: number) => {
      const gx = sx + ax * u;
      const gy = sy + ay * u;
      const grad = ctx.createRadialGradient(gx, gy, r * 0.45, gx, gy, r);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.58, rgba([110, 235, 215], alpha * 0.55));
      grad.addColorStop(0.76, rgba([255, 232, 162], alpha * 0.85));
      grad.addColorStop(0.9, rgba([255, 138, 92], alpha * 0.72));
      grad.addColorStop(1, "rgba(255,120,80,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    };

    // Optical flare chain across the lens axis (sun -> center -> opposite quadrant)
    drawBokeh(0.32, 8.5, [255, 214, 148], 0.11 * k);
    drawChromaticRing(0.62, 6.5, 0.14 * k);
    drawBokeh(0.88, 3.8, [160, 240, 224], 0.13 * k);
    drawChromaticRing(1.26, 13.5, 0.13 * k);
    drawBokeh(1.52, 4.2, [255, 230, 165], 0.16 * k);
    drawChromaticRing(1.86, 19.0, 0.095 * k);

    ctx.restore();
  }
}

// Keep the fishing simulation in lake coordinates. Tall screens follow the cast
// and extend the sky and lake instead of stretching the sprites.
export function presentLake(
  view: CanvasRenderingContext2D,
  lake: HTMLCanvasElement,
  st: SceneState,
) {
  const canvas = view.canvas;
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  const boat = st.boatX ?? 68;
  const travel = st.phase === "casting" ? Math.sin((st.castT * Math.PI) / 2) : 1;
  const target = boat + 30 + ((st.bobber?.x ?? boat + 30) - boat - 30) * travel;
  const left = Math.min(boat, target) - 8,
    right = Math.max(boat + 60, target) + 8;
  const width =
    aspect >= 0.95
      ? W
      : Math.min(W, Math.max(156, Math.ceil(right - left), Math.round(H * aspect)));
  const height = Math.max(H, Math.round(width / Math.max(0.3, aspect)));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    view.imageSmoothingEnabled = false;
  }
  const origin = Math.max(0, Math.min(W - width, Math.round((left + right - width) / 2)));
  const top = Math.round((height - H) * 0.54);
  const d = dayInfo(st.dayTime ?? st.t);
  const night = nightFactor(d.phase);
  const rainAmt = clamp01(st.rain ?? (st.weather === "rain" || st.weather === "storm" ? 1 : 0));
  const isStormWeather = st.weather === "storm";
  const fogDensity = clamp01(rainAmt * (isStormWeather ? 1.12 : 0.96));
  const fogCol = rainFogColor(night, isStormWeather);
  const fogSkyTop = mix(fogCol, [58, 72, 92], 0.36 * (1 - night));
  const topSky = mix(pick(SKY_TOP, d), fogSkyTop, fogDensity * 0.68);
  if (height > H) {
    const grad = view.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, css(mix(topSky, [3, 17, 43], 0.56)));
    grad.addColorStop(top / height, css(topSky));
    grad.addColorStop((top + H) / height, css(pick(WATER_DEEP, d)));
    grad.addColorStop(1, "#031321");
    view.fillStyle = grad;
    view.fillRect(0, 0, width, height);
    for (let i = 0; i < 75; i++) {
      px(
        view,
        "rgba(159,229,224,.13)",
        hash(i) * width + Math.sin(st.t + i) * 4,
        top + H + hash(i + 45) * (height - top - H),
        3 + hash(i + 22) * 9,
      );
    }
  }
  view.drawImage(lake, -origin, top);
  if (height > H) {
    const water = pick(WATER_DEEP, d);
    const blend = view.createLinearGradient(0, top, 0, top + H);
    blend.addColorStop(0, css(topSky));
    blend.addColorStop(0.055, rgba(topSky, 0));
    blend.addColorStop(0.93, rgba(water, 0));
    blend.addColorStop(1, css(water));
    view.fillStyle = blend;
    view.fillRect(0, top, width, H);
    if (night > 0.05 && rainAmt < 0.7)
      for (let i = 0; i < 45; i++) {
        px(
          view,
          rgba([255, 250, 221], night * (1 - rainAmt * 1.2) * (0.45 + 0.35 * Math.sin(st.t + i))),
          hash(i + 31) * width,
          hash(i + 7) * top,
        );
      }
  }
  // Wind-blown reeds at the near bank (frontmost foreground layer), with a random frog nestled among the grass!
  const cattailHighlight = css(mix([212, 133, 69], [114, 81, 73], night));
  const drawBankReeds = (fromIdx: number, toIdx: number) => {
    for (const sign of [-1, 1]) {
      for (let i = fromIdx; i < toIdx; i++) {
        const seed = i + sign * 110;
        const x = (sign === 1 ? 0 : width) + sign * (hash(seed) * width * 0.18 - 4);
        const h = Math.floor(
          (9 + hash(seed + 91) * 44) * Math.max(0.1, 1 - Math.min(x, width - x) / (width * 0.2)),
        );
        const tip = x + Math.sin(st.t * 0.85 + i) * 2 + hash(seed + 3) * 14 - 7;
        const c = i < 22 ? "#123737" : "#051e28";
        line(view, c, x, height, tip, height - h);
        line(view, c, x + 1, height, tip, height - h * 0.72);
        if (i % 6 === 0) {
          px(view, "#412a28", tip - 1, height - h - 5, 3, 7);
          px(view, cattailHighlight, tip, height - h - 5, 1, 4);
        }
      }
    }
  };

  // Back half of foreground bank reeds
  drawBankReeds(0, 22);

  // Foreground Frog (Kodok) perched right among the frontmost grass blades (bottom-left or bottom-right)
  if (st.bankFrog) {
    const bf = st.bankFrog;
    const facing = bf.side < 0 ? 1 : -1; // faces inward toward the lake
    const baseX =
      bf.side < 0
        ? Math.round(width * (0.04 + bf.xFrac * 0.12))
        : Math.round(width * (0.84 + bf.xFrac * 0.1));
    const perchY = height > H * 1.25 ? height - Math.round(height * 0.14) : height - 16;

    // Small mossy grass tussock / leaf clump tucked cleanly among the foreground reeds
    px(view, css(mix([24, 62, 42], [9, 26, 22], night)), baseX - 2, perchY + 2, 11, 5);
    px(view, css(mix([44, 98, 58], [16, 42, 32], night)), baseX - 1, perchY + 1, 9, 2);

    // Smooth hop-in arrival and hop-out departure arc
    let hopX = 0;
    let hopY = 0;
    if (bf.enter < 1) {
      const u = bf.enter;
      hopX = -facing * (1 - u) * 12;
      hopY = -Math.sin(u * Math.PI) * 8 + (1 - u) * 5;
    } else if (bf.exit > 0) {
      const u = bf.exit;
      hopX = facing * u * 14;
      hopY = -Math.sin(u * Math.PI) * 9 + u * 6;
    }

    const fx = Math.round(baseX + hopX);
    const fy = Math.round(perchY + hopY);
    const croak = bf.enter >= 1 && bf.exit === 0 && Math.sin(st.t * 3.1 + bf.seed) > 0.72;
    const blink = (st.t + bf.seed * 2.7) % 3.8 > 3.62;

    const fgDark = css(mix([38, 92, 46], [14, 38, 28], night));
    const fgMid = css(mix([72, 148, 66], [26, 62, 44], night));
    const fgHi = css(mix([124, 198, 98], [44, 92, 64], night));
    const fgThroat = css(mix([214, 238, 158], [88, 118, 92], night));
    const fgEye = css(mix([246, 252, 214], [148, 174, 146], night));

    // Close-up foreground pixel frog (~7x5 px)
    // Tucked hind haunch & feet
    px(view, fgDark, facing > 0 ? fx : fx + 3, fy - 1, 4, 3);
    px(view, fgDark, fx, fy + 1, 7, 1);
    // Plump arched body & bright back highlight
    px(view, fgMid, fx + 1, fy - 3, 5, 4);
    px(view, fgHi, facing > 0 ? fx + 1 : fx + 2, fy - 3, 4, 1);
    // Cute throat sac puffing gently when croaking
    const throatX = facing > 0 ? fx + 5 : fx + 1;
    px(view, fgThroat, throatX, fy - 1, 2, croak ? 2 : 1);
    // Two cute raised frog eyes with dark pupil & blinking
    const eye1X = facing > 0 ? fx + 4 : fx + 2;
    const eye2X = facing > 0 ? fx + 2 : fx + 4;
    px(view, fgMid, eye1X, fy - 4, 2, 1);
    px(view, blink ? fgDark : fgEye, eye1X, fy - 5, 2, 2);
    px(view, blink ? fgDark : fgEye, eye2X, fy - 4, 1, 1);
    if (!blink) {
      px(view, "#14221a", facing > 0 ? eye1X + 1 : eye1X, fy - 5, 1, 1);
    }
  }

  // Front half of foreground bank reeds (partially framing the frog among the grass blades!)
  drawBankReeds(22, 42);
}
