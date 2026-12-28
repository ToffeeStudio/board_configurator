import {EDITIONS, type Edition} from '../../utils/toffee_studio/edition';
import {DEBUG_ENABLED} from '../../config/debug';
import {CommandID, PowerStatus, ToffeeHIDDevice, ToffeeLightingAPI} from '../../utils/toffee_studio/hid';
import {isEmulatedBoardConnected, isEmulatedDevice} from '../../utils/toffee_studio/emulated-board';
import {availableModules, ModuleConnection, selectModule} from '../../utils/toffee_studio/module-via';
export {MODULE_FILTER} from '../../utils/toffee_studio/module-via';

export type FirmwareChoice = {
  edition?: Edition; // Missing on the measurement image and in pre-edition recovery records.
  id: string; name: string; description: string; file: string; sha256: string;
  profile: number; mode: 'normal' | 'manual' | 'current-unlimited'; testBuild: number | null;
  lightingProtocol: number;
  qmkUnderglow?: true; // Absent in recovery records created before the RGBLight release.
};
export function validFirmwareFile(choice: FirmwareChoice) {
  return (choice.edition === undefined || (choice.id !== 'manual' && EDITIONS.includes(choice.edition))) &&
    choice.file === choice.id + (choice.edition ? '-' + choice.edition : '') + '.uf2' &&
    /^[0-9a-f]{64}$/.test(choice.sha256);
}

// One visible option per profile, with a different verified image for each case.
export function firmwareCatalogue(entries: FirmwareChoice[], debug: boolean) {
  const profiles = [
    ['usb-500ma', 18, 'normal'], ['normal', 19, 'normal'],
    ['manual', 0x8006, 'manual'], ['current-unlimited', 20, 'current-unlimited'],
  ] as const;
  const choices: FirmwareChoice[] = [];
  for (const [id, profile, mode] of profiles.slice(0, debug ? 4 : 1)) {
    for (const edition of id === 'manual' ? [undefined] : EDITIONS) {
      const choice = entries.find(v => v.id === id && v.edition === edition);
      if (!choice || !validFirmwareFile(choice) || choice.profile !== profile || choice.mode !== mode ||
          choice.testBuild !== (id === 'manual' ? 0x26122801 : null) ||
          choice.qmkUnderglow !== true || choice.lightingProtocol !== 3)
        throw new Error('Missing or invalid firmware image for ' + id + ' ' + (edition ?? 'measurement'));
      choices.push(choice);
    }
  }
  if (choices.length !== entries.length || new Set(entries.map(v => v.sha256)).size !== entries.length)
    throw new Error('Invalid firmware catalogue.');
  return choices;
}

export function matchFirmware(choices: FirmwareChoice[], id: string, edition: Edition | undefined) {
  const choice = choices.find(v => v.id === id && v.edition === (id === 'manual' ? undefined : edition));
  if (!choice) throw new Error('No matching firmware for this keyboard colour. No firmware written.');
  return choice;
}

export type ViaSettings = {layers: number; keymap: string; macros: string; layout: string};
const requireRealModule = () => {
  if (isEmulatedBoardConnected()) throw new Error('Firmware updates need a real Module. Disconnect the emulated board first.');
};
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const unhex = (value: string) => Uint8Array.from(value.match(/../g) || [], b => parseInt(b, 16));
export function validateSettings(value: ViaSettings): ViaSettings {
  if (!value || !Number.isInteger(value.layers) || value.layers < 1 || value.layers > 32 ||
      typeof value.keymap !== 'string' || typeof value.macros !== 'string' || typeof value.layout !== 'string' ||
      !/^[0-9a-f]+$/.test(value.keymap) || value.keymap.length !== value.layers * 9 * 8 * 4 ||
      !/^(?:[0-9a-f]{2})*$/.test(value.macros) || value.macros.length > 131070 ||
      !/^[0-9a-f]{8}$/.test(value.layout))
    throw new Error('Invalid Module VIA backup: require layers, keymap, macros and layout.');
  return {layers: value.layers, keymap: value.keymap, macros: value.macros, layout: value.layout};
}
export async function validateFirmware(bytes: Uint8Array, expectedHash: string) {
  if (!bytes.length || bytes.length % 512) throw new Error('Incomplete UF2 image.');
  if (bytes.length > 2 * 1024 * 1024) throw new Error('Firmware exceeds the permitted first 1 MiB.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset < bytes.length; offset += 512) {
    const u32 = (n: number) => view.getUint32(offset + n, true);
    if (u32(0) !== 0x0a324655 || u32(4) !== 0x9e5d5157 || u32(508) !== 0x0ab16f30 ||
        u32(8) !== 0x2000 || u32(12) !== 0x10000000 + offset / 2 || u32(16) !== 256 ||
        u32(20) !== offset / 512 || u32(24) !== bytes.length / 512 || u32(28) !== 0xe48bff56)
      throw new Error('Not a complete sequential RP2040 flash image.');
  }
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  if (hash !== expectedHash) throw new Error('Firmware SHA-256 does not match the release manifest.');
}
export async function fetchFirmware(choice: FirmwareChoice) {
  requireRealModule();
  if (!DEBUG_ENABLED && choice.id !== 'usb-500ma') throw new Error('Debug firmware is disabled.');
  const folder = choice.id === 'usb-500ma' ? '/firmware-downloads/' : '/firmware-downloads/debug/';
  const response = await fetch(folder + choice.file, {cache: 'no-store'});
  if (!response.ok) throw new Error('Firmware download failed.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  await validateFirmware(bytes, choice.sha256);
  return bytes;
}
export async function chooseModule(): Promise<HIDDevice> {
  requireRealModule();
  return selectModule();
}
export async function grantedModules(): Promise<HIDDevice[]> {
  requireRealModule();
  return availableModules();
}

export class FirmwareConnection extends ModuleConnection {
  constructor(device: HIDDevice) {
    super(device);
    requireRealModule();
    if (isEmulatedDevice(device)) throw new Error('Firmware updates need a real Module, not the emulated board.');
  }
  async readEdition() {
    const lighting = new ToffeeLightingAPI(new ToffeeHIDDevice(this.device));
    return (await lighting.getCapabilities()).edition;
  }
  private async buffer(code: number, size: number) {
    const bytes = new Uint8Array(size);
    for (let offset = 0; offset < size; offset += 28) {
      const count = Math.min(28, size - offset);
      const reply = await this.via(code, new Uint8Array([offset >> 8, offset & 255, count]));
      bytes.set(reply.slice(4, 4 + count), offset);
    }
    return hex(bytes);
  }
  async readSettings(): Promise<ViaSettings> {
    const version = await this.via(1);
    if (version[1] !== 0 || version[2] !== 12) throw new Error('Require VIA protocol 12.');
    const layers = (await this.via(0x11))[1];
    const capacity = await this.via(0x0d);
    if (layers < 1 || layers > 32) throw new Error('Invalid layer count; no settings written.');
    return validateSettings({
      layers, keymap: await this.buffer(0x12, layers * 9 * 8 * 2),
      macros: await this.buffer(0x0e, capacity[1] * 256 + capacity[2]),
      layout: hex((await this.via(2, new Uint8Array([2]))).slice(2, 6)),
    });
  }
  async restoreSettings(saved: ViaSettings) {
    const current = await this.readSettings();
    if (current.layers !== saved.layers || current.macros.length !== saved.macros.length)
      throw new Error('Firmware settings capacity differs. No backup was written.');
    for (const [field, code] of [['keymap', 0x13], ['macros', 0x0f]] as const) {
      if (current[field] === saved[field]) continue;
      const bytes = unhex(saved[field]);
      for (let offset = 0; offset < bytes.length; offset += 28) {
        const chunk = bytes.slice(offset, offset + 28);
        await this.via(code, new Uint8Array([offset >> 8, offset & 255, chunk.length, ...chunk]));
      }
    }
    if (current.layout !== saved.layout) await this.via(3, new Uint8Array([2, ...unhex(saved.layout)]));
    const actual = await this.readSettings();
    if (JSON.stringify(actual) !== JSON.stringify(saved)) throw new Error('VIA settings readback differs from backup.');
  }
  async enterBootloader() {
    requireRealModule();
    if (this.busy || this.failed) throw new Error('Reconnect before entering bootloader.');
    const packet = new Uint8Array(32); packet.set([9, 0x79]);
    console.info('Firmware updater: requesting RP2 bootloader.');
    let timer: ReturnType<typeof setTimeout>;
    try {
      await Promise.race([this.device.sendReport(0, packet), new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Bootloader request timed out; outcome uncertain.')), 2000);
      })]);
    } finally {clearTimeout(timer!); this.failed = true;}
  }
  private checkPowerProfile(choice: FirmwareChoice, power: PowerStatus) {
    const usbProfileMatches = [17, 18].includes(choice.profile) && power.boardLimitMa === 485 ||
      choice.profile === 15 && power.boardLimitMa === 450; // Earlier USB recovery records.
    if (power.modelRevision !== choice.profile || power.manualMeasurement !== (choice.mode === 'manual') ||
        power.currentUnlimited !== (choice.mode === 'current-unlimited') ||
        (choice.mode !== 'manual' && !(
          [9, 10, 11, 12].includes(choice.profile) && power.frontBadgeMax === 200 ||
          [13, 14, 15, 17].includes(choice.profile) && power.frontBadgeMax === 190 ||
          [18, 19, 20].includes(choice.profile) && power.frontMax === 30 && power.badgeMax === 36 &&
          power.configured && power.baseMa === 75 && power.marginMa === 0 &&
          power.boardLimitMa === (choice.profile === 18 ? 485 : 940))) ||
        (choice.id === 'usb-500ma' && (!usbProfileMatches || !power.configured ||
          power.baseMa !== 75 || power.marginMa !== 0)))
      throw new Error('Connected firmware does not match the selected profile/mode. No backup written.');
  }
  private async uptime() {
    const reply = await this.via(2, new Uint8Array([1]));
    return new DataView(reply.buffer, reply.byteOffset).getUint32(2);
  }
  async verify(choice: FirmwareChoice) {
    const hid = new ToffeeHIDDevice(this.device);
    const lighting = new ToffeeLightingAPI(hid);
    this.checkPowerProfile(choice, await lighting.getPowerStatus());
    if (choice.testBuild !== null) {
      const [status, data] = await hid.executeCommand(0x86 as CommandID);
      if (status !== 0 || new DataView(data.buffer, data.byteOffset).getUint32(8, true) !== choice.testBuild)
        throw new Error('Wrong manual test build. No backup written.');
    }
    const capabilities = await lighting.getCapabilities();
    if (capabilities.version !== choice.lightingProtocol)
      throw new Error('Connected firmware does not match the selected lighting protocol. No backup written.');
    if (choice.qmkUnderglow && !capabilities.qmkUnderglow)
      throw new Error('Connected firmware does not support all 43 underglow options. No backup written.');
    if (choice.edition && capabilities.edition !== choice.edition)
      throw new Error('Keyboard colour does not match the selected edition. No backup written.');
    // Startup is reported by the LED driver, even when all saved lighting is off.
    let previous = await this.uptime();
    const deadline = performance.now() + 5000;
    while (performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 100));
      const power = await lighting.getPowerStatus();
      this.checkPowerProfile(choice, power);
      const uptime = await this.uptime();
      if (uptime <= previous) throw new Error('Board restarted during verification.');
      previous = uptime;
      if (power.usbConfigured && power.frameValid && !power.startupActive && power.startupPermille === 1000) {
        console.info('Firmware updater: profile, lighting startup and increasing uptime verified.');
        return;
      }
    }
    throw new Error('Lighting startup did not finish. Reconnect to verify before restoring settings.');
  }
}
