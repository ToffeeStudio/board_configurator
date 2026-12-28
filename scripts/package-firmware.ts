// Explicit input paths; no USB access. Generated releases contain no user settings.
import {readFileSync, mkdirSync, copyFileSync, writeFileSync, existsSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [normal, manual, unlimited, usb500ma, firmwareRoot, output] = process.argv.slice(2);
if (!normal || !manual || !unlimited || !usb500ma || !firmwareRoot || !output)
  throw new Error('Required: NORMAL_UF2 MANUAL_UF2 UNLIMITED_UF2 USB_500MA_UF2 FIRMWARE_ROOT NEW_OUTPUT_DIRECTORY');
if (existsSync(output)) throw new Error('Output directory already exists; never replace a release.');
mkdirSync(output, {recursive: true});
const variants = [
  {id: 'normal', name: 'Debug · 940 mA', source: normal, profile: 19, mode: 'normal', testBuild: null,
    description: 'Limits estimated whole-board current to 940 mA. New boards start with rainbow lighting. Keeps saved settings, startup fade and the both-Shift lighting reset.'},
  {id: 'manual', name: 'Unlimited measurement test', source: manual, profile: 0x8006, mode: 'manual', testBuild: 0x26122801,
    description: 'Build 0x26122801. Starts dark. Raw measurement patterns allow full 0–255 output with no current limiter or timeout. Test lighting changes are temporary. The older current estimate is informational only.'},
  {id: 'current-unlimited', name: 'Debug · no current limit', source: unlimited, profile: 20, mode: 'current-unlimited', testBuild: null,
    description: 'Disables the current limiter. Keeps separate front and badge ceilings, startup fade, saved settings and both-Shift reset. Saved high output returns after restart.'},
  {id: 'usb-500ma', name: '500 mA USB · 485 mA cap', source: usb500ma, profile: 18, mode: 'normal', testBuild: null,
    description: 'Limits estimated whole-board current to 485 mA. Only underglow adjusts as the other lights draw more power. The 15 mA headroom may be smaller than the estimation error. Actual current can exceed 500 mA. Keeps saved settings, startup fade and both-Shift reset.'},
];
const manifest = variants.map(({source, ...entry}) => {
  const data = readFileSync(source), file = entry.id + '.uf2';
  copyFileSync(source, join(output, file));
  return {...entry, lightingProtocol: 3, qmkUnderglow: true, file, sha256: createHash('sha256').update(data).digest('hex')};
});
writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const tools = join(firmwareRoot, 'keyboards/toffee_studio/module/tools');
for (const file of ['flash_module.py', 'led_discovery.py']) copyFileSync(join(tools, file), join(output, file));
copyFileSync(join(firmwareRoot, 'LICENSE'), join(output, 'LICENSE'));
copyFileSync(new URL('./firmware-download-README.txt', import.meta.url), join(output, 'README.txt'));
writeFileSync(join(output, 'requirements.txt'), 'hid==1.0.6\npyusb==1.3.1\n');
execFileSync('/usr/bin/zip', ['-q', 'module-firmware-and-updater.zip',
  'README.txt', 'LICENSE', 'requirements.txt', 'flash_module.py', 'led_discovery.py', 'manifest.json',
  ...manifest.map(v => v.file)], {cwd: resolve(output)});
console.info('Packaged four UF2s and macOS Python updater:', resolve(output));

// The public recovery bundle must not expose the three Debug images.
const standard = join(output, 'standard');
mkdirSync(standard);
const usb = manifest.find(v => v.id === 'usb-500ma')!;
writeFileSync(join(standard, 'manifest.json'), JSON.stringify([usb], null, 2) + '\n');
const readme = readFileSync(join(output, 'README.txt'), 'utf8');
writeFileSync(join(standard, 'README.txt'), 'Toffee Module · 500 mA USB\n' + usb.description +
  '\n\n' + readme.slice(readme.indexOf('After reboot,'), readme.indexOf('For the unchanged raw')) +
  readme.slice(readme.indexOf('  git clone'), readme.indexOf('  normal: make')) +
  readme.slice(readme.indexOf('  usb-500ma: make')));
execFileSync('/usr/bin/zip', ['-jq', 'module-firmware-and-updater.zip', 'README.txt', 'manifest.json',
  ...['LICENSE', 'requirements.txt', 'flash_module.py', 'led_discovery.py', usb.file].map(file => '../' + file)],
  {cwd: standard});
