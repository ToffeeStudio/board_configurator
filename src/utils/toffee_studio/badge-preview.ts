import type {LightingState} from './hid';
import type {Edition} from './edition';
type Finish = Edition | 'neutral';

// A single rounded stone above the 16 badge LEDs. The surface stays visible when off.
// The textures and focused diffusion are illustrations, not measured optical data.
export const badgeSize = 104;
export const badgeMaterial = {white: 'Natural Crystal', blue: 'Grey Cat’s Eye', black: 'Black Glass'};
const size = badgeSize;
const clamp = (x: number) => Math.min(1, Math.max(0, x)),
  mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sq = (x: number) => x * x,
  bell = (x: number) => Math.exp(-x * x),
  fade = (x: number) => x * x * (3 - 2 * x);
const soft = (a: number, b: number, t: number) => fade(clamp((t - a) / (b - a)));
function random(ix: number, iy: number) {
  let n = (Math.imul(ix, 3266489917) + Math.imul(iy, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = fade(x - a),
    v = fade(y - b);
  return mix(mix(random(a, b), random(a + 1, b), u), mix(random(a, b + 1), random(a + 1, b + 1), u), v);
}
function fog(x: number, y: number) {
  return (
    0.5 * noise(x, y) +
    0.28 * noise(x * 2.1, y * 2.1) +
    0.15 * noise(4.7 * x, 4.7 * y) +
    0.07 * noise(11 * x, 11 * y)
  );
}
function fracture(x: number, y: number) {
  let first = 10,
    second = 10,
    t = 0,
    tx = 0,
    ty = 0;
  for (let b = Math.floor(y) - 1; b <= Math.floor(y) + 1; b++)
    for (let a = Math.floor(x) - 1; a <= Math.floor(x) + 1; a++) {
      const dx = x - a - random(a, b),
        dy = y - b - random(b + 13, a + 12),
        d = dx * dx + dy * dy;
      if (d < first) {
        second = first;
        first = d;
        t = random(57 + a, b + 43);
        tx = dx;
        ty = dy;
      } else if (d < second) second = d;
    }
  const dist = Math.sqrt(second) - Math.sqrt(first);
  const edge = bell(dist / 0.044),
    shine = bell((dist - 0.064) / 0.045);
  return [t, edge, shine, tx, ty];
}
function material(m: Finish) {
  const n = size;
  const body = new Float32Array(n * n * 6);
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 6) {
      const x = ((i + 0.5) * 2) / n - 1,
        y = ((j + 0.5) * 2) / n - 1;
      const dx = Math.abs(x) - 0.78,
        dy = Math.abs(y) - 0.78;
      const depth = 0.22 - Math.min(0, Math.max(dx, dy)) - Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
      if (depth < -0.005) continue;
      const bevel = bell(depth / 0.115),
        shoulder = bell((depth - 0.09) / 0.09);
      const u = x * (1 - 0.09 * bevel),
        v = y * (1 - 0.09 * bevel);
      const grain = random(i, j) - 0.5,
        warp = fog(u * 2.3 + 9, v * 2.3 + 9) - 0.5;
      let tint: number[],
        trans: number,
        glint = 0;
      if (m === 'neutral') {
      tint = [125, 133, 147];
      trans = 1;
    } else if (m === 'white') {
        const mass = fog(2.4 * u + 3 * warp, 2.5 * v + 0.5 * u),
          strata = fog(u * 3 - v * 1.2, v * 7 + warp * 4);
        const vein = bell((strata - 0.55) / 0.038) * soft(0.27, 0.71, mass);
        const p = 32 * (mass - 0.5) + 24 * (strata - 0.55) + vein * 11 + grain * 3;
        tint = [188 + p, 194 + p, 211 + p];
        trans = 0.93 + 0.26 * mass + 0.09 * vein;
      } else if (m === 'blue') {
        const a = u + 0.21 * v + 0.043 * v * v + 0.058 * warp;
        const silk = (noise(a * 117 + 50, v * 0.9) - 0.5) * 13 + (noise(a * 51, v * 1.7) - 0.5) * 10;
        const band = bell((a - 0.13) / 0.17),
          fibre = bell((a - 0.116) / 0.065);
        const p =
          20 * warp +
          silk +
          band * 38 +
          fibre * 14 +
          24 * bell((a + 0.22) / 0.67) +
          16 * (noise(13 * a, 3 * v) - 0.5) +
          grain * 4;
        tint = [92 + p, 121 + p, 148 + p];
        trans = 0.75 + band * 0.31 + silk * 0.01 + 0.23 * noise(9 * a, v) + 0.12 * warp;
      } else {
        const [a, l, r, du, dv] = fracture(u * 6.5 + warp * 1.52 + 3, v * 4.6 + u * 0.87 + warp * 1.5 + 1);
        const [b, f, h] = fracture(17 * u - 5 * v + 1.55 * warp, v * 11 + u + warp * 1.75);
        const facet = 9 + 22 * a + 12 * b + 21 * du - 13 * dv + 47 * a ** 6 + 16 * warp;
        const p = facet + grain * 7 + 20 * r + 8 * h;
        glint =
          (l * 66 + f * 62) * (0.15 + 0.85 * b) +
          127 * b ** 9 * a ** 2 +
          81 * bell((du + 0.18) / 0.04) * b ** 2;
        tint = [p * 0.8, p * 0.96 + 3, p * 1.1 + 8];
        trans = 0.31 + 0.32 * a + 0.33 * b + 0.64 * l + 0.32 * f;
      }
      const curve = x * x * 0.062 + y * y * 0.04;
      const dome = 1 - 0.065 * (x * x + y * y) - 0.37 * bevel + 0.01 * grain;
      const left = bell((x + 0.932 - curve * 0.65) / 0.023) * bell((y + 0.27) / 0.62);
      const top = bell((y + 0.955 - x * x * 0.045) / 0.025) * soft(0.98, 0.41, Math.abs(x + 0.11));
      const strip = bell((x - 0.772 + 0.042 * y * y) / 0.026) * bell((y + 0.04) / 0.39);
      const rim = bell((depth - 0.043) / 0.016);
      const softbox =
        soft(-0.6, -0.67, y + 0.055 * x + 0.13 * x * x) *
        soft(-0.92, -0.83, y) *
        soft(0.83, 0.58, Math.abs(x + 0.065));
      const flash = bell((x + 0.47) / 0.27) * bell((y + 0.774 - 0.057 * sq(x + 0.23)) / 0.038);
      const bounce = bell((y - 0.89 + 0.04 * x * x) / 0.035) * bell((x - 0.15) / 0.64);
      glint +=
        88 * left +
        104 * top +
        101 * strip +
        27 * rim +
        30 * softbox +
        132 * flash +
        34 * bounce +
        25 * bell((x + 0.63) / 0.39) * bell((y + 0.42) / 0.65) +
        27 * bell((x - 0.55) / 0.34) * bell((y - 0.2) / 0.78) +
        16 * shoulder +
        35 * bell((depth - 0.13) / 0.022) * soft(0.47, 0.91, y);
      for (let ch = 0; ch < 3; ch++) body[k + ch] = tint[ch] * dome;
      body[k + 3] = glint;
      body[k + 4] = trans;
      body[k + 5] = clamp(0.5 + (depth * n) / 2) * 255;
    }
  return body;
}
const layout = [3, 4, 11, 12, 2, 5, 10, 13, 1, 6, 9, 14, 0, 7, 8, 15];
function rgbHue(h: number) {
  return [5, 3, 1].map((n) => {
    const k = (n + (h * 6) / 256) % 6;
    return 1 - clamp(Math.min(k, 4 - k));
  });
}
function halo() {
  const n = size;
  const fields = Array.from({length: 16}, () => new Float32Array(n * n));
  for (let y = 0, p = 0; y < n; y++)
    for (let x = 0; x < n; x++, p++) {
      const u = (x / (n - 1)) * 2 - 1,
        v = (y / (n - 1)) * 2 - 1;
      let total = 0;
      for (let i = 0; i < 16; i++) {
        const d = sq(u - ((i % 4) - 1.5) * 0.466) + sq(v - ((i >> 2) - 1.5) * 0.466);
        const light = 0.925 * Math.exp(-d / 0.135) + 0.075 * Math.exp(-d / 0.37);
        total += light;
        fields[layout[i]][p] = light;
      }
      const scale = 1.26 / total;
      for (const field of fields) field[p] *= scale;
    }
  return fields;
}
const textures: Partial<Record<Finish, Float32Array>> = {};
let illumination: Float32Array[] | undefined;
const n = size;
const pool = Float32Array.from(
  {length: n * n},
  (_, i) => 0.28 + 1.45 * Math.exp(-(sq((2 * (i % n)) / n - 1) + sq((2 * Math.floor(i / n)) / n - 1)) / 0.68),
);
const frames = new WeakMap<HTMLCanvasElement, ImageData>();

export function paintBadge(ct: CanvasRenderingContext2D, edition: Edition | undefined, state: LightingState, ms: number) {
  const m = edition ?? 'neutral';
  const {speed, brightness, hue, saturation, effect: e} = state;
  const t = e === 5 ? ms % 1300 : ms; // Sample a key press without monitoring the user's keyboard.
  let data = frames.get(ct.canvas);
  if (!data) {
    data = ct.createImageData(n, n);
    frames.set(ct.canvas, data);
  }
  const tex = (textures[m] ??= material(m)),
    out = data.data,
    fields = (illumination ??= halo());
  const period = 4000 - Math.floor((speed * 3500) / 255);
  const clock = Math.floor(((t % period) * 4096) / period),
    phase = clock >> 4;
  const head = clock >> 8,
    frac = (clock % 256) / 256;
  let power = e ? brightness / 255 : 0;
  if (e === 2) power *= Math.min(phase, 255 - phase) / 127;
  if (e === 5) power *= Math.max(0, 1 - t / (1200 - Math.floor((speed * 1000) / 255)));
  const rgb = e === 3 ? rgbHue((phase + hue) & 255) : rgbHue(hue).map((v) => mix(1, v, saturation / 255));
  const a = fields[head],
    b = fields[(head + 1) & 15],
    c = fields[(head + 15) & 15],
    d = fields[(head + 14) & 15],
    f = fields[(head + 13) & 15];
  const wa = mix(1, 0.5, frac),
    wb = frac,
    wc = mix(0.5, 0.15625, frac),
    wd = mix(0.15625, 0.03125, frac),
    wf = 0.03125 * (1 - frac);
  for (let j = 0, k = 0, p = 0; j < n * n; j++, k += 6, p += 4) {
    if (!tex[k + 5]) continue;
    const raw = e === 4 ? (a[j] * wa + b[j] * wb + c[j] * wc + d[j] * wd + f[j] * wf) * 2.15 : pool[j];
    const glow = power * raw * tex[k + 4];
    const lift = glow / (0.8 + glow),
      shade = 1 - (m === 'white' ? 0.92 : m === 'blue' ? 0.76 : 0.47) * lift;
    const energy = lift * (m === 'white' ? 306 : m === 'blue' ? 345 : 395);
    for (let ch = 0; ch < 3; ch++) {
      const val = tex[k + ch] * shade + tex[k + 3] + energy * rgb[ch] + 28 * lift * lift;
      out[p + ch] = val > 221 ? 255 - 34 / (1 + (val - 221) / 34) : val;
    }
    out[p + 3] = tex[k + 5];
  }
  ct.putImageData(data, 0, 0);
}
