import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Plugin} from 'vite';
const files = new Map<string, string>();
for (const file of ['manifest.json', 'module-firmware-and-updater.zip', 'README.txt']) {
  files.set(file, 'standard/' + file);
  files.set('debug/' + file, file);
}
for (const file of ['normal.uf2', 'manual.uf2', 'current-unlimited.uf2']) files.set('debug/' + file, file);
for (const file of ['usb-500ma.uf2', 'toffee-windows-setup-v1.exe', 'flash_module.py', 'led_discovery.py', 'requirements.txt', 'LICENSE'])
  files.set(file, file);
// Not public/: only the listed release files are served, never the rest of firmware-downloads/.
export function debugFirmwareAssets(): Plugin {
  const root = resolve('firmware-downloads');
  return {
    name: 'debug-firmware-downloads',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url!, 'http://localhost');
        if (!url.pathname.startsWith('/firmware-downloads/')) return next();
        const file = url.pathname.slice('/firmware-downloads/'.length);
        const asset = files.get(file);
        if (!asset) {res.statusCode = 404; res.end('Not found'); return;}
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readFileSync(resolve(root, asset)));
      });
    },
    generateBundle() {
      for (const [file, asset] of files) this.emitFile({type: 'asset', fileName: 'firmware-downloads/' + file, source: readFileSync(resolve(root, asset))});
    },
  };
}
