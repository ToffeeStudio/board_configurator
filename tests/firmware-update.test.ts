import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {FirmwareConnection, FirmwareChoice, firmwareCatalogue, matchFirmware, validateFirmware, validateSettings} from '../src/features/firmware-installer/firmware-update';
import {FirmwareFakeDevice} from './firmware-fake-device';
import {ToffeeHIDDevice, ToffeeLightingAPI} from '../src/utils/toffee_studio/hid';
const manifest: FirmwareChoice[] = JSON.parse(readFileSync('firmware-downloads/manifest.json', 'utf8'));
const connection = (device: FirmwareFakeDevice) => new FirmwareConnection(device as unknown as HIDDevice);
test('all ten complete bundled UF2s match their release hashes', async () => {
  for (const entry of manifest) await validateFirmware(new Uint8Array(readFileSync('firmware-downloads/' + entry.file)), entry.sha256);
  expect(manifest.map(v => v.profile)).toEqual([19, 0x8006, 20, 18, 19, 20, 18, 19, 20, 18]);
  expect(manifest[1].sha256).toBe('a0b850cb3c2eb80ebde45594e39ade2b8d0ced27188cec8768392f3e40d0ec49');
  expect(manifest.every(v => v.lightingProtocol === 3 && v.qmkUnderglow)).toBe(true);
  expect(manifest[1].testBuild).toBe(0x26122801);
});
test('truncation, invalid blocks and changed image hashes fail closed', async () => {
  const image = new Uint8Array(readFileSync('firmware-downloads/normal-white.uf2'));
  await expect(validateFirmware(image.slice(1), manifest[0].sha256)).rejects.toThrow('Incomplete');
  const invalid = image.slice(); invalid[12]++;
  await expect(validateFirmware(invalid, manifest[0].sha256)).rejects.toThrow('sequential');
  const changed = image.slice(); changed[64]++;
  await expect(validateFirmware(changed, manifest[0].sha256)).rejects.toThrow('SHA-256');
});
test('private VIA backup validates all required fields', async () => {
  const saved = await connection(new FirmwareFakeDevice()).readSettings();
  expect(validateSettings(saved)).toEqual(saved);
  for (const bad of [null, {}, {...saved, layers: 0}, {...saved, keymap: 'aa'}, {...saved, macros: 'z'}, {...saved, macros: 11}, {...saved, layout: ''}])
    expect(() => validateSettings(bad as any)).toThrow('Invalid Module VIA backup');
});
test('unchanged VIA settings require no writes; changed buffers restore with readback', async () => {
  const device = new FirmwareFakeDevice(), c = connection(device), saved = await c.readSettings();
  device.packets = []; await c.restoreSettings(saved);
  expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
  device.keymap.fill(0); device.macros.fill(0); device.layout.fill(0);
  await c.restoreSettings(saved); expect(await c.readSettings()).toEqual(saved);
  expect(device.packets.some(p => p[0] === 0x13)).toBe(true);
});
test('changed capacity refuses restoration before any writes', async () => {
  const device = new FirmwareFakeDevice(), c = connection(device), saved = await c.readSettings();
  device.macros = new Uint8Array(28); device.packets = [];
  await expect(c.restoreSettings(saved)).rejects.toThrow('capacity differs');
  expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
});
test('timeout requires new connection and cannot leak into a subsequent command', async () => {
  const device = new FirmwareFakeDevice(), c = connection(device); device.timeout = true;
  await expect(c.via(1)).rejects.toThrow('timed out');
  await expect(c.via(1)).rejects.toThrow('Reconnect');
  await expect(c.enterBootloader()).rejects.toThrow('Reconnect');
  expect(device.packets.length).toBe(1);
});
test('only explicit boot action sends a single native-equivalent boot packet', async () => {
  const device = new FirmwareFakeDevice(), c = connection(device);
  await c.readSettings(); expect(device.booted).toBe(false);
  await c.enterBootloader();
  expect(device.packets.at(-1)).toEqual([9, 0x79, ...Array(30).fill(0)]);
  expect(device.booted).toBe(true);
});
test('all builds finish verification promptly when startup is already complete', async () => {
  for (const choice of manifest) {
    const device = new FirmwareFakeDevice();
    device.editionId = ['white', 'blue', 'black'].indexOf(choice.edition!) + 1;
    device.profile = choice.profile; device.mode = choice.mode;
    if (choice.id === 'usb-500ma') device.boardLimitMa = 485;
    await connection(device).verify(choice);
    expect(device.packets.filter(p => p[0] === 2 && p[1] === 1)).toHaveLength(2);
    expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
  }
}, 3000);
test('waits for USB, a valid LED frame and the completed fade before VIA restoration', async () => {
  const device = new FirmwareFakeDevice(), c = connection(device), saved = await c.readSettings();
  device.keymap.fill(0);
  const send = device.sendReport.bind(device);
  let samples = 0;
  device.sendReport = async (id, packet) => {
    if (packet[0] === 9 && packet[1] === 0x88) {
      samples++;
      device.usbConfigured = samples !== 2;
      device.frameValid = samples !== 3;
      device.startupPermille = samples === 1 ? 0 : samples === 4 ? 800 : 1000;
    }
    if (packet[0] === 0x13) expect(samples).toBe(5);
    await send(id, packet);
  };
  await c.verify(manifest[0]);
  expect(samples).toBe(5);
  await c.restoreSettings(saved);
  expect(await c.readSettings()).toEqual(saved);
});
test('dark-start and unlimited builds can reconnect before the first LED frame', async () => {
  for (const choice of manifest.filter(entry => entry.mode !== 'normal')) {
    const device = new FirmwareFakeDevice();
    device.editionId = ['white', 'blue', 'black'].indexOf(choice.edition!) + 1;
    device.mode = choice.mode; device.profile = choice.profile;
    device.frameValid = false; device.startupPermille = 0;
    const send = device.sendReport.bind(device);
    device.sendReport = async (id, packet) => {
      await send(id, packet);
      if (packet[0] === 9 && packet[1] === 0x88) {
        device.frameValid = true; device.startupPermille = 1000;
      }
    };
    await connection(device).verify(choice);
    expect(device.packets.filter(p => p[0] === 9 && p[1] === 0x88)).toHaveLength(2);
  }
});
test('a stalled startup fails without a write even when VIA remains responsive', async () => {
  const device = new FirmwareFakeDevice();
  device.startupPermille = 999;
  await expect(connection(device).verify(manifest[0])).rejects.toThrow('startup did not finish');
  expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
}, 8000);
test('profile or mode mismatch prevents verification/restoration', async () => {
  for (const entry of manifest.slice(1)) {
    const device = new FirmwareFakeDevice();
    await expect(connection(device).verify(entry)).rejects.toThrow('does not match');
    expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
  }
});
test('released profile14 and older recovery profiles require their matching output caps', async () => {
  for (const [profile, baseMa, cap] of [[10, 103, 200], [12, 75, 200], [14, 75, 190]]) {
    const device = new FirmwareFakeDevice(); device.mode = 'current-unlimited'; device.profile = profile; device.baseMa = baseMa;
    device.frontBadgeMax = cap;
    const value = await new ToffeeLightingAPI(new ToffeeHIDDevice(device as unknown as HIDDevice)).getPowerStatus();
    expect(value.currentUnlimited).toBe(true); expect(value.manualMeasurement).toBe(false);
    expect(value.modelRevision).toBe(profile); expect(value.baseMa).toBe(baseMa);
    expect(value.frontBadgeMax).toBe(cap); expect(value.effectiveLedMa).toBeGreaterThan(value.ledBudgetMa);
  }
  for (const profile of [9, 11, 13, 15, 17]) {
    const device = new FirmwareFakeDevice(); device.mode = 'current-unlimited'; device.profile = profile;
    await expect(new ToffeeLightingAPI(new ToffeeHIDDevice(device as unknown as HIDDevice)).getPowerStatus()).rejects.toThrow('Inconsistent');
  }
  for (const [profile, cap] of [[12, 190], [14, 200]]) {
    const device = new FirmwareFakeDevice(); device.mode = 'current-unlimited'; device.profile = profile; device.frontBadgeMax = cap;
    await expect(new ToffeeLightingAPI(new ToffeeHIDDevice(device as unknown as HIDDevice)).getPowerStatus()).rejects.toThrow('Inconsistent');
  }
});
test('older normal recovery retains cap200 and new normal refuses a cap200 image', async () => {
  const legacy = new FirmwareFakeDevice(); legacy.profile = 11; legacy.frontBadgeMax = 200; legacy.restarted = true;
  await expect(connection(legacy).verify({...manifest[0], profile: 11})).rejects.toThrow('restarted');
  const wrong = new FirmwareFakeDevice(); wrong.profile = 13; wrong.frontBadgeMax = 200;
  await expect(connection(wrong).verify(manifest[0])).rejects.toThrow('does not match');
});
test('500 mA USB profile requires the 485 mA whole-board cap before settings restoration', async () => {
  const choice = manifest.find(entry => entry.id === 'usb-500ma')!;
  const wrong = new FirmwareFakeDevice(); wrong.profile = 18; wrong.boardLimitMa = 450;
  await expect(connection(wrong).verify(choice)).rejects.toThrow('does not match');
  expect(wrong.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
  const matching = new FirmwareFakeDevice(); matching.profile = 18; matching.boardLimitMa = 485;
  const power = await new ToffeeLightingAPI(new ToffeeHIDDevice(matching as unknown as HIDDevice)).getPowerStatus();
  expect(power.boardLimitMa).toBe(485); expect(power.ledBudgetMa).toBe(410);
  expect(power.currentUnlimited).toBe(false);
  // Reach uptime verification only after the real profile/budget checks accept it.
  matching.restarted = true;
  await expect(connection(matching).verify(choice)).rejects.toThrow('restarted');
});
test('each new image must advertise RGBLight before VIA restore', async () => {
  for (const choice of manifest) {
    const device = new FirmwareFakeDevice();
    device.editionId = ['white', 'blue', 'black'].indexOf(choice.edition!) + 1;
    device.profile = choice.profile;
    device.mode = choice.mode;
    if (choice.id === 'usb-500ma') device.boardLimitMa = 485;
    device.underglowCount = 0;
    await expect(connection(device).verify(choice)).rejects.toThrow('43 underglow');
    expect(device.packets.some(p => [3,0x13,0x0f].includes(p[0]))).toBe(false);
  }
});
test('previous 450 mA and protocol 2 manual recoveries retain their original requirements', async () => {
  const device = new FirmwareFakeDevice();
  device.profile = 15; device.boardLimitMa = 450; device.underglowCount = 0; device.restarted = true;
  const {qmkUnderglow, edition, ...oldUsb} = manifest[3];
  await expect(connection(device).verify({...oldUsb, profile: 15})).rejects.toThrow('restarted');
  await expect(connection(device).verify(manifest[3])).rejects.toThrow('does not match');
  device.mode = 'manual'; device.profile = 0x8006; device.lightingProtocol = 2; device.build = 0x26101002;
  const oldManual = {...manifest[1], testBuild: device.build, lightingProtocol: 2, qmkUnderglow: undefined};
  await expect(connection(device).verify(oldManual)).rejects.toThrow('restarted');
  await expect(connection(device).verify(manifest[1])).rejects.toThrow('Wrong manual test build');
});
test('old normal firmware cannot masquerade as the new animation build', async () => {
  const device = new FirmwareFakeDevice(); device.lightingProtocol = 2;
  await expect(connection(device).verify(manifest[0])).rejects.toThrow('lighting protocol');
  expect(device.packets.some(p => [3,0x13,0x0f].includes(p[0]))).toBe(false);
});
test('wrong manual build and mid-verification restart are rejected', async () => {
  const device = new FirmwareFakeDevice(); device.mode = 'manual'; device.profile = 0x8006; device.build = 0;
  await expect(connection(device).verify(manifest[1])).rejects.toThrow('Wrong manual test build');
  device.mode = 'normal'; device.profile = 19; device.restarted = true;
  await expect(connection(device).verify(manifest[0])).rejects.toThrow('restarted');
});
test('settings recovery rereads and repairs interruption after first/middle/last keymap chunk', async () => {
  for (const stopAfter of [1, 3, 6]) {
    const device = new FirmwareFakeDevice(), c = connection(device), saved = await c.readSettings();
    device.keymap.fill(0); device.macros.fill(0); device.layout.fill(0);
    const send = device.sendReport.bind(device); let chunks = 0;
    device.sendReport = async (id, packet) => {
      await send(id, packet);
      if (packet[0] === 0x13 && ++chunks === stopAfter) throw new Error('Simulated unplug during settings restore.');
    };
    await expect(c.restoreSettings(saved)).rejects.toThrow('unplug');
    await expect(c.restoreSettings(saved)).rejects.toThrow('Reconnect');
    device.sendReport = send;
    await connection(device).restoreSettings(saved);
    expect(await connection(device).readSettings()).toEqual(saved);
    expect(device.packets.some(p => p[0] === 9 && p[1] === 0x79)).toBe(false);
  }
});

test('match the connected edition for every profile and never guess unknown editions', async () => {
  const debug = firmwareCatalogue(manifest, true);
  const regular = firmwareCatalogue(manifest.filter(v => v.id === 'usb-500ma'), false);
  expect(regular.map(v => v.edition)).toEqual(['white', 'blue', 'black']);
  for (const [id, edition] of ['white', 'blue', 'black'].entries()) {
    const device = new FirmwareFakeDevice();
    device.editionId = id + 1;
    const reported = await connection(device).readEdition();
    expect(reported).toBe(edition);
    for (const profile of ['usb-500ma', 'normal', 'current-unlimited'])
      expect(matchFirmware(debug, profile, reported).file).toBe(profile + '-' + edition + '.uf2');
    expect(matchFirmware(debug, 'manual', reported).file).toBe('manual.uf2');
  }
  expect(() => matchFirmware(regular, 'usb-500ma', undefined)).toThrow('No matching firmware');
  expect(() => matchFirmware(regular, 'normal', 'blue')).toThrow('No matching firmware');
  expect(() => firmwareCatalogue(manifest.slice(1), true)).toThrow('Missing');
  expect(() => firmwareCatalogue(manifest, false)).toThrow('Invalid firmware catalogue');
  const device = new FirmwareFakeDevice();
  device.editionId = 0;
  expect(await connection(device).readEdition()).toBeUndefined();
  device.editionId = 255;
  await expect(connection(device).readEdition()).rejects.toThrow('Unknown Module colour');
  device.editionId = 3;
  await expect(connection(device).verify(manifest[0])).rejects.toThrow('colour does not match');
  expect(device.packets.some(p => [3, 0x13, 0x0f].includes(p[0]))).toBe(false);
});
