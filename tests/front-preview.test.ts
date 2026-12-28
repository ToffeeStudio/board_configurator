import {expect, test} from 'bun:test';
import {FRONT_EFFECTS} from '../src/utils/toffee_studio/lighting-effects';
import {frontFrame, sampleHits, staticFront} from '../src/utils/toffee_studio/front-preview';
import map from '../src/utils/toffee_studio/lighting-map.json';

const state = {speed: 100, brightness: 140, hue: 190, saturation: 230};
const frame = (effect: number, time: number) =>
  frontFrame({...state, effect}, time, sampleHits(time));

test('all Module effects render one colour per key, with motion only for animated IDs', () => {
  for (const {value, label} of FRONT_EFFECTS) {
    const frames = Array.from({length: 31}, (_, i) => frame(value, i * 130));
    expect(frames.every(f => f.length === 66 && f.every(c => /^#[0-9a-f]{6}$/.test(c)))).toBe(true);
    const still = [0, 1, 6, 7, 9].includes(value);
    expect(staticFront(value)).toBe(still);
    expect(new Set(frames.map(f => f.join())).size === 1, label).toBe(still);
    expect(frame(value, 0)).toEqual(frames[0]);
    const dark = frontFrame({...state, effect: value, brightness: 0}, 710, sampleHits(710));
    expect(new Set(dark)).toEqual(new Set(['#000000']));
  }
});

test('a horizontal cycle travels between physical keys, vertical gradients follow rows', () => {
  // The first two LEDs are 14 units apart. The QMK runner advances 14 in 138 ms at speed 100.
  expect(frame(4, 138)[1]).toBe(frame(4, 0)[0]);
  expect(frame(4, 0)[1]).not.toBe(frame(4, 0)[0]);
  const vertical = frame(7, 0);
  expect(new Set(vertical).size).toBe(5);
  for (const [i, key] of map.front.entries()) {
    expect(vertical[i]).toBe(vertical[map.front.findIndex(k => k.y === key.y)]);
  }
  expect(new Set(frame(9, 0)).size).toBe(2);
  expect(new Set(frame(0, 0))).toEqual(new Set(['#000000']));
  const white = {...state, effect: 4, saturation: 0};
  expect(new Set(frontFrame(white, 0, [])).size).toBe(1);
  expect(frontFrame(white, 0, [])).toEqual(frontFrame(white, 400, []));
});

test('reactive hits illuminate the intended physical key and expire', () => {
  const hit = [{key: 35, at: 240}];
  const simple = {...state, effect: 33};
  const now = frontFrame(simple, 240, hit);
  expect(now[35]).not.toBe('#000000');
  expect(now.filter(c => c !== '#000000')).toHaveLength(1);
  expect(frontFrame(simple, 1120, hit)).toEqual(frame(0, 0));
  expect(frontFrame({...state, effect: 35}, 240, hit).filter(c => c !== '#000000').length).toBeGreaterThan(1);
});
