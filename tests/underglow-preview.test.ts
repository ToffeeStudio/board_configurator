import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {staticUnderglow, rearPositions, underglowFrame} from '../src/utils/toffee_studio/underglow-preview';
import {QMK_UNDERGLOW, REAR_EFFECTS, REAR_COUNT} from '../src/utils/toffee_studio/lighting-effects';
import firmware from '../../firmware/keyboards/toffee_studio/module/lighting/screenless-map.json';

const state = {speed: 110, brightness: 255, hue: 0, saturation: 255};
const frame = (mode: number, ms: number) =>
  underglowFrame({...state, effect: QMK_UNDERGLOW[mode].value}, ms);

test('the preview follows the firmware’s clockwise 22-LED perimeter', () => {
  const code = readFileSync('../firmware/keyboards/toffee_studio/module/lighting/lighting.c', 'utf8');
  const order = code.split('clockwise[] = {')[1].split('};')[0].split(',').map(Number);
  expect(rearPositions).toEqual(order.map(i => [firmware.rear[i].x, firmware.rear[i].y]));
  expect(new Set(rearPositions.map(point => point.join())).size).toBe(22);
});

test('all legacy and VIA modes respect brightness and only moving effects change', () => {
  for (let effect = 0; effect < REAR_COUNT; effect++) {
    const saved = {...state, effect};
    const frames = Array.from({length: 33}, (_, i) => underglowFrame(saved, i * 137));
    expect(frames.every(f => f.length === 22 && f.every(c => /^#[0-9a-f]{6}$/.test(c)))).toBe(true);
    const mode = effect - REAR_EFFECTS.length;
    const still = effect === 0 || mode === 0 || mode === 1 || mode >= 25 && mode <= 34;
    expect(staticUnderglow(saved)).toBe(still);
    expect(new Set(frames.map(f => f.join())).size === 1, 'effect ' + effect).toBe(still);
    expect(underglowFrame({...saved, brightness: 0}, 1280)).toEqual(Array(22).fill('#000000'));
  }
});

test('solid, swirl pairs, snake, test and alternating use the expected positions and intervals', () => {
  expect(frame(0, 0)).toEqual(Array(22).fill('#000000'));
  expect(frame(1, 0)).toEqual(Array(22).fill('#ff0000'));
  expect(frame(9, 99)).toEqual(frame(9, 0));
  expect(frame(9, 100)).not.toEqual(frame(9, 0));
  expect(frame(9, 100)).toEqual(frame(11, 50));
  expect(frame(10, 100)).toEqual(frame(14, 20));
  expect(frame(9, 100)).not.toEqual(frame(10, 100));
  expect(frame(15, 100).indexOf('#ff0000')).toBe(21);
  expect(frame(16, 100).indexOf('#ff0000')).toBe(1);
  expect([0, 1024, 2048].map(t => frame(35, t)[0])).toEqual(['#ff0000', '#00ff00', '#0000ff']);
  expect(frame(36, 0).slice(0, 11)).toEqual(Array(11).fill('#000000'));
  expect(frame(36, 500).slice(0, 11)).toEqual(Array(11).fill('#ff0000'));
  for (let mode = 25; mode < 35; mode += 2) {
    expect(frame(mode, 0)[0]).toBe('#ff0000');
    expect(frame(mode, 0)).not.toEqual(frame(mode + 1, 0));
  }
});
