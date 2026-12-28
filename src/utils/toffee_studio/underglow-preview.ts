import chroma from 'chroma-js';
import type {LightingState} from './hid';
import {REAR_EFFECTS} from './lighting-effects';

// Module lighting.c, discovery_back_leds in lighting_draw_rear's clockwise order.
// Start at the upper left in typing view. The corner LEDs belong to both edges.
export const rearPositions = [
  [10, 8], [25, 8], [50, 8], [80, 8], [115, 8], [150, 8], [180, 8], [225, 8], [240, 8],
  [240, 80], [240, 156],
  [240, 190], [225, 190], [180, 190], [150, 190], [115, 190], [80, 190], [50, 190], [25, 190], [10, 190],
  [10, 156], [10, 80],
] as const;
const count = rearPositions.length;
const ranges = [255, 170, 127, 85, 64];
const wave = (angle: number) => (1 + Math.sin(angle * Math.PI / 128)) / 2;
const breathe = (step: number) =>
  (Math.exp(Math.sin(step * Math.PI / 255)) - 1.85 / Math.E) / (Math.E - 1 / Math.E);

export function staticUnderglow({effect, speed, brightness}: LightingState) {
  const mode = effect - REAR_EFFECTS.length;
  if (!brightness) return true;
  if (mode < 0) return effect === 0 || speed === 0;
  return mode <= 1 || (mode >= 25 && mode <= 34);
}

// Replay QMK's RGBLight mode numbers and preset timer intervals. The first ten
// Module effects use the original speed byte and XY positions instead.
export function underglowFrame(state: LightingState, ms: number): string[] {
  const {effect, hue, saturation, speed, brightness} = state;
  const mode = effect - REAR_EFFECTS.length;
  const time = Math.floor(ms * speed / 2048);
  const level = Math.sqrt(brightness / 255);
  return rearPositions.map(([x, y], i) => {
    let h = hue, s = saturation, v = 1;
    if (mode < 0) {
      const axis = effect === 2 || effect === 4 ? x : y;
      const angle = (Math.atan2(y - 104, x - 130) + Math.PI) * 255 / (2 * Math.PI);
      switch (effect) {
        case 0: break;
        case 1: v = wave(time); break;
        case 2: case 3: h = time + 4 * axis; s = 255; break;
        case 4: case 5: s *= 1 - Math.abs(((time + axis) & 255) / 128 - 1); break;
        case 6: h += 32 * wave(time); break;
        case 7: h = angle + time; s = 255; break;
        case 8: s = 32 + 223 * wave(time + angle); break;
        case 9: {
          const distance = x - (Math.floor(ms * speed / 50) % 355 - 100);
          const tail = 1 - distance / 100;
          v = distance > 0 && distance < 100 ? tail * tail * (3 - 2 * tail) : 0;
          break;
        }
      }
    } else if (mode === 0) {
      v = 0;
    } else if (mode === 1) {
      // Solid uses the selected HSV unchanged.
    } else if (mode <= 5) {
      v = breathe(Math.floor(ms / [30, 20, 10, 5][mode - 2]) % 256);
    } else if (mode <= 8) {
      h = Math.floor(ms / [120, 60, 30][mode - 6]);
    } else if (mode <= 20) {
      const variant = mode < 15 ? mode - 9 : mode - 15;
      const direction = variant % 2 ? 1 : -1;
      const step = Math.floor(ms / [100, 50, 20][variant >> 1]);
      if (mode < 15) {
        h = Math.floor(255 / count) * i + direction * step;
      } else {
        const distance = (step - direction * i + count) % count;
        v = Math.max(0, 1 - distance / 4);
      }
    } else if (mode <= 23) {
      const step = Math.floor(ms / [127, 63, 31][mode - 21]);
      const start = count - 1 - Math.abs(((step + 2) % (2 * count + 2)) - count - 1);
      v = i >= start && i < start + 3 ? 1 : 0;
    } else if (mode === 24) {
      const p = Math.abs(32 - Math.floor(ms / 40) % 64);
      const red = 85 * p ** 3 / (p ** 3 + (32 - p) ** 3);
      h = (i & 2) ? 85 - red : red;
      v = 1 - 1.5 * Math.min(h, 85 - h) / 255;
    } else if (mode <= 34) {
      const variant = mode - 25;
      h += (variant % 2 ? -1 : 1) * Math.floor(i * ranges[variant >> 1] / count);
    } else if (mode === 35) {
      h = 85 * (Math.floor(ms / 1024) % 3);
      s = 255;
    } else if (mode === 36) {
      v = (i < count / 2) === Boolean(Math.floor(ms / 500) % 2) ? 1 : 0;
    } else {
      // The device uses its own RNG. Seed a repeatable set of 200-tick fades
      // locally so a redraw cannot cause a different set of LEDs to flash.
      const step = Math.floor(ms / [30, 15, 5][(mode - 37) % 3]);
      const tick = step + (i * 179) % 455;
      const seed = Math.imul((i + 1) * 739 + Math.floor(tick / 455), 0x45d9f3b);
      const age = tick % 455 - ((seed >>> 16) % 220);
      v = age < 0 || age >= 200 ? 0 : (breathe(age * 255 / 200) - breathe(0)) / (breathe(127) - breathe(0));
      if (mode >= 40) {
        h = seed >>> 8;
        s *= .5 + (seed & 255) / 510;
      }
    }
    return chroma.hsv((h & 255) * 360 / 255, s / 255, v * level).hex();
  });
}
