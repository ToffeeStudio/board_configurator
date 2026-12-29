import {describe, expect, test} from 'bun:test';
import {getBasicKeyDict} from '../src/utils/key-to-byte/dictionary-store';
import {availableSlot, findTriggers, layerShortcut, shortcut, splitSteps, validateActions} from '../src/utils/toffee_studio/named-macros';
import {RawKeycodeSequence as Sequence, RawKeycodeSequenceAction as A} from '../src/utils/macro-api/types';

const codes = getBasicKeyDict(12);
const first = codes._QK_MACRO;
const copy = shortcut(['KC_LCTL', 'KC_C']);
describe('Module macro library', () => {
  test('skips assigned empty slots and preserves indices across gaps and a full board', () => {
    const slots: Sequence[] = Array(16).fill(copy);
    expect(availableSlot(slots, [[]], first)).toBe(-1);
    slots[0] = [];
    slots[5] = [];
    expect(availableSlot(slots, [[first], [1, first + 10]], first)).toBe(5);
    expect(findTriggers([[first], [1, first]], first)).toEqual([{key: 0, layer: 0}, {key: 1, layer: 1}]);
  });
  test('derives hold and tap activators from the current base map', () => {
    const base = [codes.KC_SPC, codes._QK_TOGGLE_LAYER + 2, codes._QK_MOMENTARY + 1];
    expect(layerShortcut(base, 1, codes)).toEqual({key: 2, verb: 'Hold'});
    expect(layerShortcut(base, 2, codes)).toEqual({key: 1, verb: 'Tap'});
    expect(layerShortcut(base, 3, codes)).toBeNull();
  });
  test('round trips taps, text, delays, chords and unmatched holds without optimising the other slots', () => {
    const raw: Sequence = [...copy, [A.Delay, 120], [A.CharacterStream, '{x}'],
      [A.Down, 'KC_A'], [A.Down, 'KC_B'], [A.Up, 'KC_A'], [A.Up, 'KC_B']];
    expect(splitSteps(raw)[0]).toEqual(copy);
    expect(splitSteps(raw).flat()).toEqual(raw);
    expect(() => validateActions(raw, codes, true)).not.toThrow();
  });
  test('rejects invalid input before rewriting the shared buffer', () => {
    expect(() => validateActions([[A.Delay, 10000]], codes, true)).toThrow();
    expect(() => validateActions([[A.Delay, 100]], codes, false)).toThrow();
    expect(() => validateActions([[A.CharacterStream, 'a\0b']], codes, true)).toThrow();
    expect(() => validateActions([[A.Tap, 'MO(1)']], codes, true)).toThrow();
  });
});
