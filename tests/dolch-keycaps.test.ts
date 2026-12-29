// C02 Dolch keycaps on the 2D board: legends, accent caps and the theme glow colour. No hardware.
import {expect, test} from 'bun:test';
import {DOLCH, dolchLabel, keycapLook} from '../src/utils/toffee_studio/dolch-keycaps';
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

test('unidentified boards retain the original Dolch caps', () => {
  expect(keycapLook({row: 0, col: 0}, undefined)).toBe(DOLCH.accent);
  expect(keycapLook({row: 4, col: 6}, undefined)).toBe(DOLCH.accent);
  expect(keycapLook({row: 4, col: 7}, undefined)).toBe(DOLCH.base);
});

test('the white and blue sets share white caps with distinct ink and accents', () => {
  const q = {row: 3, col: 0};
  expect(keycapLook(q, 'blue')).toMatchObject({legend: '#507999', lightFace: true});
  expect(keycapLook(q, 'white')).toEqual({...keycapLook(q, 'blue'), legend: '#151c24'});
  for (const key of [{row: 0, col: 0}, {row: 4, col: 6}]) {
    expect(keycapLook(key, 'white').top).toContain('#353940');
    expect(keycapLook(key, 'blue').top).toContain('#a3c1d7');
    expect(keycapLook(key, 'blue')).toBe(keycapLook(key, 'black'));
    for (const edition of ['blue', 'white', 'black'] as const) {
      expect(keycapLook(key, edition).legend).toBe('#ffffff');
    }
  }
});

test('Black uses charcoal alphas and space with darker modifiers', () => {
  const alpha = keycapLook({row: 3, col: 0}, 'black');
  const tab = keycapLook({row: 2, col: 0}, 'black');
  expect(alpha.top).not.toEqual(tab.top);
  expect(alpha.legend).toBe('#ffffff');
  expect(tab.legend).toBe('#ffffff');
  expect(keycapLook({row: 8, col: 3}, 'black')).toBe(alpha);
  expect(keycapLook({row: 8, col: 4}, 'black')).toBe(tab);
});

test('the 30% ice blue accent sits over a darker ambient light', () => {
  expect(themeColour(THEMES.OLIVIA_DARK)).toBe('#bde2ff');
  expect(HALO.ambient).toBe('#3b5c87');
  expect(HALO.base).toBe('#050308');
});
