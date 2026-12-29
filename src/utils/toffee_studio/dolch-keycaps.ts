import type {Edition} from './edition';

// The original C02 theme is still used for keyboards with no reported edition.
export type KeycapLook = {top: string; skirt: string; legend: string; lightFace?: boolean};

export const DOLCH: Record<'base' | 'accent', KeycapLook> = {
  base: {
    top: 'linear-gradient(180deg, #1c242a, #131b1e)',
    skirt: 'linear-gradient(90deg, #1e2228 0%, #0e1316 12%, #0b0f13 88%, #02060b 100%)',
    legend: '#dce7f0',
  },
  accent: {
    top: 'linear-gradient(180deg, #99b4ca, #7b97af)',
    skirt: 'linear-gradient(90deg, #7e9ab2 0%, #627d95 12%, #59748a 88%, #466074 100%)',
    legend: '#0b1319',
  },
};

const WHITE: KeycapLook = {
  top: 'linear-gradient(165deg, #fcfdfd, #e6eaef)',
  skirt: 'linear-gradient(90deg, #adb9c3, #c8d1d7 10%, #a8b1b9 22%, #9ca6af 80%, #848f9c 99%)',
  legend: '#151c24',
  lightFace: true,
};
const FROST = {...WHITE, legend: '#507999'};
const ICE: KeycapLook = {
  top: 'linear-gradient(168deg, #a3c1d7, #7d9fb9)',
  skirt: 'linear-gradient(95deg, #a9c8de, #7498b4 18%, #698ca8 85%, #527390)',
  legend: '#ffffff',
};
const BLACK: KeycapLook = {
  top: 'linear-gradient(170deg, #353940, #23272d)',
  skirt: 'linear-gradient(90deg, #282e36, #13171b 12%, #0a0c11 88%, #02060b)',
  legend: '#ffffff',
};
const CHARCOAL: KeycapLook = {
  top: 'linear-gradient(165deg, #4b535d, #343d47)',
  skirt: 'linear-gradient(95deg, #47505b, #2c343d 14%, #202832 85%, #0c1015)',
  legend: '#ffffff',
};
const MODIFIER: KeycapLook = {
  top: 'linear-gradient(165deg, #252d36, #151c24)',
  skirt: DOLCH.base.skirt,
  legend: '#ffffff',
};

// Colour follows the physical switch, even on a remapped layer.
const ACCENT_KEYS = new Set(['0,0', '4,6']); // Esc, Enter
const DARK_KEYS = new Set([
  '1,6', '2,0', '2,7', '4,0', '4,7', '6,7', // Backspace, Tab, Del, Caps, PgUp, PgDn
  '6,0', '7,0', '6,6', // Shift positions
  '8,0', '8,1', '8,2', '8,4', '8,5', // Bottom modifiers
]);

export function keycapLook(key: {row: number; col: number}, edition: Edition | undefined): KeycapLook {
  const position = `${key.row},${key.col}`;
  const accent = ACCENT_KEYS.has(position);
  if (!edition) return accent ? DOLCH.accent : DOLCH.base;
  if (accent) return edition === 'white' ? BLACK : ICE;
  if (edition === 'blue') return FROST;
  if (edition === 'white') return WHITE;
  return DARK_KEYS.has(position) ? MODIFIER : CHARCOAL;
}

// The render's legends for these keycodes. Every other keycode keeps its usual name.
const LEGENDS: Record<string, string> = {
  KC_BSPC: '← Backspace',
  KC_TAB: '⇥ Tab',
  KC_ENT: '↵ Enter',
  KC_LSFT: '⇧ Shift',
  KC_RSFT: '⇧ Shift',
  KC_LCTL: 'Control',
  KC_RCTL: 'Control',
  KC_LALT: 'Alt',
  KC_RALT: 'Alt',
  KC_LGUI: 'Win',
  KC_RGUI: 'Win',
  KC_SPC: '',
};
// Keycap labels as built by getLabel; the tooltip keeps the full name.
export function dolchLabel(label: any, keycode: number, basicKeyToByte: Record<string, number>) {
  const code = Object.keys(LEGENDS).find((name) => basicKeyToByte[name] === keycode);
  if (code === undefined) return label;
  return {...label, label: LEGENDS[code], centerLabel: LEGENDS[code], key: LEGENDS[code]};
}
