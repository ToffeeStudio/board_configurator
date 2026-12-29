import {RawKeycodeSequence as Sequence, RawKeycodeSequenceAction as A} from '../macro-api/types';
import type {ConnectedDevice} from '../../types/types';

export type Trigger = {layer: number; key: number};
export type MacroInfo = {name: string; displaced?: Trigger & {code: number}};
type Codes = Record<string, number>;

export const sameKey = (a: Trigger | null, b: Trigger | null) =>
  a?.layer === b?.layer && a?.key === b?.key;

export function findTriggers(maps: number[][], code: number): Trigger[] {
  return maps.flatMap((map, layer) => map.flatMap((value, key) =>
    value === code ? [{layer, key}] : []));
}

export function availableSlot(actions: Sequence[], maps: number[][], first: number) {
  return actions.findIndex((steps, index) =>
    !steps.length && !maps.some(map => map.includes(first + index)));
}

export function layerShortcut(base: number[], layer: number, codes: Codes) {
  if (!layer) return null;
  for (const [prefix, verb] of [
    ['_QK_MOMENTARY', 'Hold'], ['_QK_TOGGLE_LAYER', 'Tap'],
    ['_QK_ONE_SHOT_LAYER', 'Tap'], ['_QK_TO', 'Tap'],
  ]) {
    const key = base.indexOf(codes[prefix] + layer);
    if (key >= 0) return {key, verb};
  }
  return null;
}

export function shortcut(keys: string[]): Sequence {
  const mods = keys.slice(0, -1);
  return [
    ...mods.map<Sequence[number]>(key => [A.Down, key]),
    [A.Tap, keys[keys.length - 1]],
    ...mods.reverse().map<Sequence[number]>(key => [A.Up, key]),
  ];
}

// Only collapse a complete, mirrored chord. A tile always retains the exact
// events from the board, including standalone releases and overlapping holds.
export function splitSteps(sequence: Sequence): Sequence[] {
  const steps: Sequence[] = [];
  for (let i = 0; i < sequence.length;) {
    let end = i;
    while (sequence[end]?.[0] === A.Down) end++;
    const down = end - i;
    if (sequence[end]?.[0] === A.Tap) end++;
    const paired = down > 0 && sequence.slice(i, i + down).every(([, code], j) => {
      const release = sequence[end + down - 1 - j];
      return release?.[0] === A.Up && release[1] === code;
    });
    const next = paired ? end + down : i + 1;
    steps.push(sequence.slice(i, next));
    i = next;
  }
  return steps;
}

export const stepKeys = (step: Sequence) => step
  .filter(([action]) => action === A.Tap || action === A.Down)
  .map(([, key]) => String(key));

const names: Record<string, string> = {
  LCTL: 'Ctrl', RCTL: 'Right Ctrl', LGUI: 'Cmd / Win', RGUI: 'Right Cmd / Win',
  LALT: 'Alt', RALT: 'Right Alt', LSFT: 'Shift', RSFT: 'Right Shift',
  SPC: 'Space', BSPC: 'Backspace', ENT: 'Enter', ESC: 'Esc', DEL: 'Delete',
  MINS: '-', EQL: '=', SCLN: ';', LBRC: '[', RBRC: ']', DOT: '.', COMM: ',',
  SLSH: '/', GRV: 'Grave', QUOT: "'", BSLS: '\\', RGHT: 'Right',
};
export function keyName(code: string) {
  const key = code.replace(/^KC_/, '');
  return names[key] ?? key;
}

export function validateActions(sequence: Sequence, codes: Codes, delays: boolean) {
  for (const [action, value] of sequence) {
    if (action === A.CharacterStream) {
      if (typeof value !== 'string' || !/^[\x20-\x7e\r\n\t]+$/.test(value))
        throw new Error('Use plain ASCII text for this keyboard.');
    } else if (action === A.Delay) {
      if (!delays || !Number.isInteger(value) || Number(value) < 0 || Number(value) > 9999)
        throw new Error('Use a delay between 0 and 9999 ms.');
    } else if (![A.Tap, A.Down, A.Up].includes(action) ||
        !(codes[value] > 0 && codes[value] <= 255)) {
      throw new Error('This macro includes an unsupported key.');
    }
  }
}

// WebHID exposes a device model, not a stable serial number. Associate names
// with the model, slot and exact actions. Never persist recorded text here.
const storageKey = (device: ConnectedDevice) =>
  'toffee:macro-library:' + device.vendorProductId + ':' + device.productName;

async function fingerprint(sequence: Sequence) {
  const data = new TextEncoder().encode(JSON.stringify(sequence));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).join('.');
}

export async function readLibrary(device: ConnectedDevice, ast: Sequence[]) {
  const library: MacroInfo[] = ast.map((sequence, index) => ({
    name: sequence.length ? 'Macro ' + (index + 1) : '',
  }));
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(device)) ?? '[]');
    await Promise.all(ast.map(async (sequence, i) => {
      if (sequence.length && saved[i]?.name && saved[i].hash === await fingerprint(sequence)) {
        library[i] = {name: saved[i].name, displaced: saved[i].displaced};
      }
    }));
  } catch {
    console.warn('Unable to read local macro names.');
  }
  return library;
}

export async function writeLibrary(device: ConnectedDevice, ast: Sequence[], info: MacroInfo[]) {
  const records = await Promise.all(ast.map(async (actions, i) =>
    actions.length ? {...info[i], hash: await fingerprint(actions)} : null));
  localStorage.setItem(storageKey(device), JSON.stringify(records));
}
