// C02 Dolch Doubleshot · Archivo keycaps for the 2D board (Ethan, 2 Nov). Colours and legends come
// from AUTORESEARCH/18-10-2026 Keycap Mockup Variations/tools/build_keycaps.py, variant 02.
export type KeycapLook = {top: string; skirt: string; legend: string};

export const DOLCH: Record<'base' | 'accent', KeycapLook> = {
  base: {
    top: 'linear-gradient(180deg, #2b2940, #232133)',
    skirt: 'linear-gradient(90deg, #2b2939 0%, #1e1c2a 12%, #1b1926 88%, #131220 100%)',
    legend: '#cbc4e6',
  },
  accent: {
    top: 'linear-gradient(180deg, #a194e4, #8a7dd0)',
    skirt: 'linear-gradient(90deg, #8d7fd2 0%, #7668bb 12%, #6e61b0 88%, #5d519c 100%)',
    legend: '#1e1a33',
  },
};

// The lavender doubleshots sit on the physical Esc and Enter keys (Module matrix row,col),
// whatever those keys are mapped to.
const ACCENT_KEYS = ['0,0', '4,6'];
export const dolchLook = (key: {row: number; col: number}) =>
  ACCENT_KEYS.includes(`${key.row},${key.col}`) ? DOLCH.accent : DOLCH.base;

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
