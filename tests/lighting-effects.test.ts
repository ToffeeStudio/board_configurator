import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {FRONT_EFFECTS, BADGE_EFFECTS, QMK_UNDERGLOW, REAR_EFFECTS} from '../src/utils/toffee_studio/lighting-effects';
const firmware = '../firmware/keyboards/toffee_studio/module/';
test('front IDs preserve old preferences and expose every configured native QMK effect', () => {
  const source = readFileSync(firmware + 'lighting/groups.c', 'utf8');
  const modes = source.match(/front_effects\[MODULE_FRONT_EFFECT_COUNT\] = \{([\s\S]*?)\};/)![1]
    .match(/RGB_MATRIX_[A-Z_]+/g)!;
  expect(modes.length).toBe(FRONT_EFFECTS.length);
  expect(new Set(modes).size).toBe(44); // Off shares SOLID_COLOR with Solid.
  expect(FRONT_EFFECTS.slice(0, 9).map(v => v.label)).toEqual([
    'Off', 'Solid', 'Breathing', 'Cycle All', 'Cycle Left–Right', 'Cycle Up–Down',
    'Gradient Left–Right', 'Gradient Up–Down', 'Rainbow Beacon']);
  const enabled = [...readFileSync(firmware + 'config.h', 'utf8').matchAll(/#define ENABLE_RGB_MATRIX_([A-Z_]+)/g)]
    .map(m => 'RGB_MATRIX_' + m[1]);
  expect(enabled.every(name => modes.includes(name))).toBe(true);
  expect(modes[33]).toBe('RGB_MATRIX_SOLID_REACTIVE_SIMPLE');
  expect(modes[31]).toBe('RGB_MATRIX_TYPING_HEATMAP');
  expect(BADGE_EFFECTS.map(v => v.label)).toEqual(['Off', 'Solid', 'Breathing', 'Rainbow Cycle', 'Chase', 'Typing Pulse']);
});

test('all VIA underglow entries map to the enabled QMK modes in order', () => {
  const engine = readFileSync(firmware + 'animations/qmk_underglow.c', 'utf8');
  const modes = readFileSync('../firmware/quantum/rgblight/rgblight_modes.h', 'utf8');
  const names: Record<string, string> = {
    STATIC_LIGHT: 'Solid Color', STATIC_GRADIENT: 'Gradient', RGB_TEST: 'RGB Test',
  };
  const families = [...modes.matchAll(/^_RGBM_\w+\((?:\w+, )?(\w+)\)/gm)].map(m => m[1]);
  const labels = families.map((family, index) => {
    if (family !== 'STATIC_LIGHT') expect(engine).toContain('#define RGBLIGHT_EFFECT_' + family + '\n');
    const label = names[family] ?? family.toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    const first = families.indexOf(family);
    return first === families.lastIndexOf(family) ? label : label + ' ' + (index - first + 1);
  });
  expect(REAR_EFFECTS.length).toBe(10);
  expect(QMK_UNDERGLOW.length).toBe(43);
  expect(QMK_UNDERGLOW).toEqual(['All Off', ...labels].map((label, mode) => ({label, mode, value: mode + 10})));
});
