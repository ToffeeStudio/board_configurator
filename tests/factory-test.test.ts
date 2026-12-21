import {expect, test} from 'bun:test';
import {checkProtocol, readMatrix, rows, SwitchTest, total} from '../src/features/factory-test/matrix';
import {ModuleConnection} from '../src/utils/toffee_studio/module-via';

// Default physical order from the production QMK LAYOUT, excluding split Backspace and Shift.
const sockets = [
  [0, 8, 5, 13, 4, 12, 3, 11, 2, 10, 1, 9, 6, 14],
  [16, 24, 17, 25, 18, 26, 19, 27, 20, 28, 21, 29, 22, 30, 23],
  [32, 40, 33, 41, 34, 42, 35, 43, 36, 44, 37, 45, 38, 39],
  [56, 49, 57, 50, 58, 51, 59, 60, 52, 61, 53, 54, 62, 55],
  [64, 65, 66, 67, 68, 69, 70, 46, 63],
];

class MatrixDevice extends EventTarget {
  held: number[] = [];
  version = 12;
  offset = 0;
  silent = false;
  link = new ModuleConnection(this as unknown as HIDDevice);
  async sendReport(reportId: number, packet: Uint8Array) {
    expect(reportId).toBe(0);
    expect(packet.length).toBe(32);
    const reply = new Uint8Array(32);
    if (packet[0] === 1) {
      expect(packet.slice(1).some(Boolean)).toBe(false);
      reply.set([1, 0, this.version]);
    } else {
      expect([...packet.slice(0, 3)]).toEqual([2, 3, 0]);
      expect(packet.slice(3).some(Boolean)).toBe(false);
      reply.set([2, 3, this.offset]);
      for (const id of this.held) reply[3 + (id >> 3)] |= 1 << (id & 7);
    }
    const send = (data: Uint8Array) => this.dispatchEvent(Object.assign(new Event('inputreport'),
      {device: this, data: new DataView(data.buffer)}));
    send(new Uint8Array(8));
    if (packet[0] === 2) send(new Uint8Array([2, 1, ...new Array(30).fill(0)]));
    if (!this.silent) send(reply); // Reply before sendReport resolves, as on fast USB hosts.
  }
}

test('factory diagram matches all 66 QMK positions, including Fn and both Win keys', () => {
  expect(rows.map(row => row.map(key => key.id))).toEqual(sockets);
  expect(rows.map(row => row.reduce((sum, key) => sum + key.width + key.gap, 0))).toEqual([15,16,16,16,16]);
  expect(rows[4][5]).toMatchObject({label: 'Fn', id: 69});
  expect(rows.flat().every(key => !!key.label)).toBe(true);
  expect(total).toBe(66);
});

test('reads only protocol and matrix reports, counting a full cycle per switch', async () => {
  const usb = new MatrixDevice();
  const state = new SwitchTest();
  await checkProtocol(usb.link);
  state.update(await readMatrix(usb.link));
  for (const [index, id] of sockets.flat().entries()) {
    usb.held = [id];
    const sample = await readMatrix(usb.link);
    expect([...sample]).toEqual([id]);
    state.update(sample);
    expect(state.update(sample)).toBe(false);
    expect(state.passed).toBe(false);
    expect(state.tested.size).toBe(index);
    usb.held = [];
    state.update(await readMatrix(usb.link));
    expect(state.tested.size).toBe(index + 1);
  }
  expect(state.passed).toBe(true);
  state.update(new Set([69]));
  expect(state.passed).toBe(false);
  state.update(new Set());
  expect(state.tested.size).toBe(66);
  state.update(new Set([0, 8]));
  state.update(new Set());
  expect(state.passed).toBe(false);
  expect(state.tested.size).toBe(64);
});

test('initial held, reset while held, repeated, bridged and split keys never inflate the count', () => {
  const state = new SwitchTest();
  for (const ids of [[0], [], [0,8], [0], [], [0], [8], [], [7], [], [48], []])
    state.update(new Set(ids));
  expect(state.tested.size).toBe(0);
  for (const ids of [[8], [], [8], []]) state.update(new Set(ids));
  expect([...state.tested]).toEqual([8]);
  const reset = new SwitchTest();
  reset.update(new Set([8]));
  reset.update(new Set());
  expect(reset.tested.size).toBe(0);
});

test('rejects old firmware and incorrect row offsets', async () => {
  const usb = new MatrixDevice();
  usb.version = 11;
  await expect(checkProtocol(usb.link)).rejects.toThrow('factory firmware');
  usb.offset = 1;
  await expect(readMatrix(usb.link)).rejects.toThrow('matrix offset');
});

test('no matching reply stops the session and requires reconnect', async () => {
  const usb = new MatrixDevice();
  usb.silent = true;
  await expect(readMatrix(usb.link)).rejects.toThrow('timed out');
  await expect(readMatrix(usb.link)).rejects.toThrow('Reconnect');
});
