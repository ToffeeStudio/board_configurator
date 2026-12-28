// C02 Dolch keycaps on the 2D board: legends, accent caps and the theme glow colour. No hardware.
import {expect, test} from 'bun:test';
import {DOLCH, dolchLabel, dolchLook} from '../src/utils/toffee_studio/dolch-keycaps';
import {themeColour} from '../src/utils/color-math';
import {HALO, THEMES} from '../src/utils/themes';
import {getBasicKeyDict} from '../src/utils/key-to-byte/dictionary-store';

const keys = getBasicKeyDict(12);
const label = (text: string) => ({label: text, centerLabel: text, tooltipLabel: text, key: text, size: 1, offset: [0, 0]});

test('render-style legends follow the keycode, wherever it is mapped', () => {
  expect(dolchLabel(label('Left Shift'), keys.KC_LSFT, keys)).toMatchObject({label: '⇧ Shift', centerLabel: '⇧ Shift', tooltipLabel: 'Left Shift'});
  expect(dolchLabel(label('Backspace'), keys.KC_BSPC, keys).label).toBe('← Backspace');
  expect(dolchLabel(label('Enter'), keys.KC_ENT, keys).label).toBe('↵ Enter');
  expect(dolchLabel(label('LWin'), keys.KC_LGUI, keys).label).toBe('Win');
  expect(dolchLabel(label('Left Ctrl'), keys.KC_LCTL, keys).label).toBe('Control');
  expect(dolchLabel(label('Space'), keys.KC_SPC, keys).label).toBe('');
  const layer = label('MO(1)');
  expect(dolchLabel(layer, keys.KC_A + 1000, keys)).toBe(layer);
  const alpha = {label: 'A', key: 'A', size: 1, offset: [0, 0]};
  expect(dolchLabel(alpha, keys.KC_A, keys)).toBe(alpha);
});

test('ice blue caps sit on the physical Esc and Enter', () => {
  expect(dolchLook({row: 0, col: 0})).toBe(DOLCH.accent);
  expect(dolchLook({row: 4, col: 6})).toBe(DOLCH.accent);
  expect(dolchLook({row: 4, col: 7})).toBe(DOLCH.base);
});

test('the 30% ice blue accent sits over a darker ambient light', () => {
  expect(themeColour(THEMES.OLIVIA_DARK)).toBe('#bde2ff');
  expect(HALO.ambient).toBe('#3b5c87');
  expect(HALO.base).toBe('#050308');
});
