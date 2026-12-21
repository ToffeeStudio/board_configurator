import definition from '../../draft_definition.json';
import {ModuleConnection} from '../../utils/toffee_studio/module-via';

const legends = [
  'Esc 1 2 3 4 5 6 7 8 9 0 - = Backspace',
  'Tab Q W E R T Y U I O P [ ] \\ Del',
  "Caps A S D F G H J K L ; ' Enter PgUp",
  'Shift Z X C V B N M , . / Shift ↑ PgDn',
  'Ctrl Win Alt Space Win Fn ← ↓ →',
];

// Use only the factory layout (option 0), not the split or stepped alternatives.
export const rows = definition.layouts.keymap.map((row, index) => {
  const labels = legends[index].split(' ');
  const keys = [];
  let width = 1, gap = 0;
  for (const item of row) {
    if (typeof item !== 'string') {
      width = item.w ?? 1;
      gap = item.x ?? 0;
      continue;
    }
    const [position, option] = item.split('\n\n\n');
    if (!option || option.endsWith(',0')) {
      const [r, c] = position.split(',').map(Number);
      keys.push({id: r * 8 + c, label: labels[keys.length], width, gap});
    }
    width = 1;
    gap = 0;
  }
  return keys;
});
const positions = new Set(rows.flat().map(key => key.id));
export const total = positions.size;

export async function checkProtocol(link: ModuleConnection) {
  const version = await link.via(1);
  if (version[1] !== 0 || version[2] !== 12)
    throw new Error('Install the Module factory firmware before testing.');
}

export async function readMatrix(link: ModuleConnection) {
  // VIA v12 returns [get_keyboard_value, switch_matrix_state, row offset, 9 row bytes].
  const data = await link.via(2, new Uint8Array([3, 0]));
  if (data[2] !== 0) throw new Error('Unexpected matrix offset. Reconnect the keyboard.');
  const held = new Set<number>();
  for (let row = 0; row < definition.matrix.rows; row++) {
    const mask = data[row + 3];
    for (let col = 0; col < 8; col++) {
      if (mask & (1 << col)) held.add(row * 8 + col);
    }
  }
  return held;
}

export class SwitchTest {
  tested = new Set<number>();
  held = new Set<number>();
  private ready = false;
  retry = false;

  get passed() {
    return this.tested.size === total && !this.held.size;
  }

  // Require idle → one switch → idle. No credit for a held key at start,
  // overlapping presses, or transitions straight from one switch to another.
  update(next: Set<number>) {
    if (next.size === this.held.size && [...next].every(id => this.held.has(id)) && (this.ready || this.retry))
      return false;
    const [previous] = this.held;
    const [current] = next;
    if (!next.size) {
      if (this.ready && this.held.size === 1 && !this.retry) this.tested.add(previous);
      this.ready = true;
      this.retry = false;
    } else if (!this.ready || next.size !== 1 || !positions.has(current) ||
               (this.held.size && !next.has(previous))) {
      this.retry = true;
      for (const id of this.held) this.tested.delete(id);
      for (const id of next) this.tested.delete(id);
    }
    this.held = next;
    return true;
  }
}
