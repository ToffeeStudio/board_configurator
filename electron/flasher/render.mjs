import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import {build} from 'vite';

const root = new URL('./', import.meta.url);
const downloads = new URL('../../firmware-downloads/', root);

export async function buildFactoryRenderer(output) {
  const catalogue = JSON.parse(await readFile(new URL('manifest.json', downloads), 'utf8'));
  const entries = catalogue.filter(entry => entry.id === 'usb-500ma');
  if (entries.length !== 3) throw new Error('Missing USB edition firmware.');
  const files = [];
  for (const edition of ['white', 'blue', 'black']) {
    const firmware = entries.find(entry => entry.edition === edition);
    if (firmware?.file !== 'usb-500ma-' + edition + '.uf2' || firmware.profile !== 18 || firmware.mode !== 'normal')
      throw new Error('Invalid factory image for ' + edition);
    const image = await readFile(new URL(firmware.file, downloads));
    if (createHash('sha256').update(image).digest('hex') !== firmware.sha256)
      throw new Error('Factory firmware checksum mismatch for ' + edition);
    files.push([firmware.file, image]);
  }
  await build({
    configFile: false,
    root: fileURLToPath(root),
    publicDir: false,
    plugins: [react()],
    build: {outDir: fileURLToPath(output), emptyOutDir: true},
  });
  await mkdir(new URL('toffee-firmware/', output));
  await rename(new URL('index.html', output), new URL('toffee-firmware/index.html', output));
  const assets = new URL('firmware-downloads/', output);
  await mkdir(assets);
  for (const [name, image] of files) await writeFile(new URL(name, assets), image);
  await writeFile(new URL('manifest.json', assets), JSON.stringify(entries));
}
