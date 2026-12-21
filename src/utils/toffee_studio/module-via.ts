import {usbStep} from './usb-step';

export const MODULE_FILTER = {vendorId: 0x1067, productId: 0x626d, usagePage: 0xff60, usage: 0x61};

export async function selectModule(): Promise<HIDDevice> {
  const selected = await navigator.hid.requestDevice({filters: [MODULE_FILTER]});
  if (!selected.length) throw new Error('Select Module in the browser window to connect.');
  const modules = await availableModules();
  if (selected.length !== 1 || modules.length !== 1 || modules[0] !== selected[0])
    throw new Error('Plug in one Module at a time and select Module.');
  if (!selected[0].opened) await usbStep(selected[0].open(), 'keyboard open');
  return selected[0];
}
export async function availableModules(): Promise<HIDDevice[]> {
  return (await navigator.hid.getDevices()).filter(d =>
    d.vendorId === MODULE_FILTER.vendorId && d.productId === MODULE_FILTER.productId &&
    d.collections.some(c => c.usagePage === MODULE_FILTER.usagePage && c.usage === MODULE_FILTER.usage));
}

// Dedicated page only: never share this reader with VIA's normal polling loop.
export class ModuleConnection {
  protected busy = false;
  protected failed = false;
  constructor(readonly device: HIDDevice) {}
  async via(code: number, payload = new Uint8Array()): Promise<Uint8Array> {
    if (this.busy || this.failed) throw new Error('Reconnect before starting another USB operation.');
    this.busy = true;
    const packet = new Uint8Array(32); packet[0] = code; packet.set(payload, 1);
    let timer: ReturnType<typeof setTimeout>;
    let listener: (event: HIDInputReportEvent) => void;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('VIA timed out. Close other board tabs and reconnect.')), 2000);
    });
    const response = new Promise<Uint8Array>((resolve) => {
      listener = event => {
        if (event.device !== this.device || event.data.byteLength !== 32) return;
        const bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, 32);
        if (bytes[26] === 0xa5 || bytes[0] !== code) return;
        // Match buffer offsets/counts and keyboard-value IDs as well as opcode.
        const echoed = [0x12, 0x13, 0x0e, 0x0f].includes(code) ? 3 : [2, 3].includes(code) ? 1 : 0;
        if (bytes.slice(1, 1 + echoed).some((b, i) => b !== payload[i])) return;
        resolve(bytes.slice());
      };
      this.device.addEventListener('inputreport', listener);
    });
    try {
      // Observe response rejection immediately, including a hung sendReport.
      return await Promise.race([Promise.all([this.device.sendReport(0, packet), response]).then(results => results[1]), deadline]);
    } catch (error) {
      this.failed = true;
      throw error;
    } finally {
      clearTimeout(timer!); this.device.removeEventListener('inputreport', listener!); this.busy = false;
    }
  }
}
