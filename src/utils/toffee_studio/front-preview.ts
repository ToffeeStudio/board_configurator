import type {LightingState} from './hid';
import map from './lighting-map.json';

// Module front IDs follow lighting/groups.c. Positions and matrix addresses come
// from the same screenless map as the firmware. One colour per physical key.
const modifiers = new Set([47, 18, 29, 17, 15, 13, 7, 6]);
const points = map.front.map(({index, x, y, matrix}) => {
  const dx = x - 112, dy = y - 32;
  const ay = Math.abs(dy);
  // lib8tion's integer atan2, expressed as a turn in 256 steps.
  const angle = dx >= 0
    ? (ay === 0 ? 0 : 32 - Math.trunc(32 * (dx - ay) / (dx + ay)))
    : 96 - Math.trunc(32 * (dx + ay) / (ay - dx));
  return {index, x, y, dx, dy, angle: dy < 0 ? -angle : angle,
    radius: Math.floor(Math.hypot(dx, dy)), row: matrix[0][0], col: matrix[0][1]};
});

export const staticFront = (effect: number) => [0, 1, 6, 7, 9].includes(effect);
export const reactiveFront = (effect: number) => effect === 31 || effect >= 33;
export type FrontHit = {key: number; at: number};

// A short, looping demo types across the board.
// No input monitoring or device traffic is needed to preview typing effects.
const taps = [33, 22, 17, 36, 32, 19, 49, 60, 34, 35, 33, 34, 37, 46, 15, 42, 20, 30, 3, 61, 44, 23];
export function sampleHits(ms: number): FrontHit[] {
  const current = Math.floor(ms / 235);
  return Array.from({length: 8}, (_, n) => {
    const step = current - 7 + n;
    return {key: taps[(step + taps.length) % taps.length], at: step * 235};
  });
}

const scale = (value: number, amount: number) => (value * amount) >> 8;
const clamp = (v: number) => Math.max(0, Math.min(v, 255));
const abs8 = (n: number) => Math.abs(((n + 128) & 255) - 128);
const sin = (n: number) => Math.round(127 * Math.sin(n * Math.PI / 128));

// Stable, time-indexed noise keeps random effects in sync across the big board
// and every thumbnail. It intentionally does not depend on a browser's frame rate.
function noise(seed: number) {
  let x = Math.imul(seed + 17, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) & 255;
}

function rgb(hue: number, saturation: number, value: number): string {
  const v = clamp(Math.round(value));
  if (!v) return '#000000';
  if (saturation === 0) return '#' + v.toString(16).padStart(2, '0').repeat(3);
  const h = hue & 255;
  const sector = Math.floor(6 * h / 255);
  const fraction = 6 * h - 255 * sector;
  const low = scale(v, 255 - saturation);
  const down = scale(v, 255 - scale(saturation, fraction));
  const up = scale(v, 255 - scale(saturation, 255 - fraction));
  let r = v, g = up, b = low;
  switch (sector) {
    case 1: r = down; g = v; break;
    case 2: r = low; g = v; b = up; break;
    case 3: r = low; g = down; b = v; break;
    case 4: r = up; g = low; b = v; break;
    case 5: g = low; b = down; break;
  }
  return '#' + ((1 << 24) | r << 16 | g << 8 | b).toString(16).slice(1);
}

// The spatial and time functions mirror QMK's rgb_matrix/animations runners.
// Brightness here is a perceptual screen level, not a power or LED simulation.
export function frontFrame(state: LightingState, ms: number, hits: FrontHit[]): string[] {
  const {effect, speed, brightness, hue, saturation} = state;
  const time = scale(ms, (speed >> 2) + 1) & 255;
  const radial = scale(ms, speed >> 1) & 255;
  const pulse = Math.abs(sin(scale(ms, speed >> 3))) * 2;
  const turn = scale(ms, speed >> 2);
  const cosine = sin(turn + 64), sine = sin(turn);
  const spread = scale(64, speed);
  const step = Math.max(1, Math.min(255, speed + 16) >> 4);
  const multi = [36, 38, 40, 42, 44].includes(effect);
  const level = 255 * Math.sqrt(brightness / 255);
  const pressSpeed = Math.min(255, speed + 1);
  return points.map(({x, y, dx, dy, angle, radius, row, col, index}, key) => {
    let h = hue, s = saturation, v = 255;
    switch (effect) {
      case 0: v = 0; break;
      case 1: break;
      case 2: v = pulse; break;
      case 3: h = time; break;
      case 4: h = x - time; break;
      case 5: h = y - time; break;
      case 6: h += spread * x >> 5; break;
      case 7: h += spread * (y >> 4); break;
      case 8: h += Math.trunc((dy * sine + dx * cosine) / 64); break;
      case 9: if (modifiers.has(index)) h += speed; break;
      case 10: case 11: case 12: case 13: case 14: case 15: {
        const base = effect % 2 === 0 ? saturation : brightness;
        let wave = base - Math.abs(scale(x, 228) + 28 - time) * 8;
        if (effect === 12 || effect === 13) wave = (base - radial - angle * 3) & 255;
        if (effect === 14 || effect === 15) wave = (base + radius - radial - angle) & 255;
        if (effect % 2 === 0) s = scale(clamp(wave), saturation);
        else v = clamp(wave);
        break;
      }
      case 16: h += Math.abs(dy) + x - time; break;
      case 17: h = Math.floor(1.5 * radius) + radial; break;
      case 18: h = 3 * Math.floor(Math.hypot(56 - Math.abs(dx), dy)) + radial; break;
      case 19: h = angle + radial; break;
      case 20: h = radius - radial - angle; break;
      case 21: h += Math.trunc((dy * sine + dx * cosine) / 128); break;
      case 22: h += Math.trunc(3 * (dy * sine + (56 - Math.abs(dx)) * cosine) / 128); break;
      case 23: case 24: case 28: {
        // Each drop persists until its next update. Stagger changes per key.
        const interval = effect === 28 ? 500 / step : effect === 23 ? 220 : 115;
        const epoch = Math.floor((ms / interval + noise(index) / 4) / 64);
        const seed = index + epoch * 201;
        if (effect === 23) h += (hue < 180 ? 45 : -45) * (noise(seed) & 3);
        else {
          h = noise(seed); s = 127 + (noise(seed + 211) >> 1);
          if (effect === 28 && (noise(seed + 17) & 1)) v = 0;
        }
        break;
      }
      case 25: h += scale(pulse, 12); break;
      case 26: h += scale((abs8(sin(time) + x) * 2) & 255, 12); break;
      case 27: h += scale(abs8(x - time), 24); break;
      case 29: {
        const pixel = index + Math.floor(ms * step / 3000);
        h = noise(pixel); s = 127 + (noise(pixel + 211) >> 1);
        v = (noise(pixel + 17) & 1) ? 255 : 0;
        break;
      }
      case 30: {
        const tick = Math.floor(ms * step / 3000);
        v = (noise(201 * row + tick + Math.min(col, 7 - col)) & 3) ? 0 : 255;
        break;
      }
      case 31: {
        let heat = 0;
        for (const hit of hits) {
          const p = points[hit.key];
          const dist = Math.floor(Math.hypot(x - p.x, y - p.y));
          const intensity = key === hit.key ? 32 : Math.min(16, Math.max(0, 40 - dist));
          heat += intensity * Math.max(0, 1 - (ms - hit.at) / 1700);
        }
        // A short sample represents several taps per key on the heatmap.
        heat = Math.min(255, heat * 4);
        h = 170 - Math.max(0, heat - 85);
        v = Math.min(255, heat * 3);
        break;
      }
      case 32: {
        // Green columns with a bright leading pixel and a decaying trail.
        const head = (ms / 460 + noise(col) / 17) % 15;
        const age = head - row;
        h = 85; s = age < 1 ? 76 : 255;
        v = age >= 0 ? clamp(310 - age * 64) : 0;
        break;
      }
      case 33: case 34: {
        let offset = 255;
        for (const hit of hits) if (hit.key === key) offset = clamp(scale(ms - hit.at, pressSpeed));
        if (effect === 33) v = 255 - offset;
        else h += Math.max(0, 130 - offset);
        break;
      }
      case 35: case 36: case 37: case 38: case 39: case 40:
      case 41: case 42: case 43: case 44: {
        v = 0;
        for (let i = multi ? 0 : Math.max(0, hits.length - 1); i < hits.length; i++) {
          const p = points[hits[i].key];
          const ax = Math.abs(x - p.x), ay = Math.abs(y - p.y);
          const dist = Math.floor(Math.hypot(ax, ay));
          const tick = scale(ms - hits[i].at, pressSpeed);
          let falloff = tick - dist;
          if (effect <= 36) falloff = tick + 5 * dist;
          else if (effect <= 38) falloff = tick + dist + Math.min(ax, ay) * 16;
          else if (effect <= 40) {
            if (dist > 72 || Math.min(ax, ay) > 8) continue;
            h = hue + Math.trunc((y - p.y) / 4);
          }
          if (falloff < 0 || falloff > 255) continue;
          if (effect === 41 || effect === 42) h += falloff;
          v = clamp(v + 255 - falloff);
        }
        break;
      }
      default: throw new Error('Unknown Module front effect ' + effect);
    }
    return rgb(h, s, v * level / 255);
  });
}

