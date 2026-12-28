// Run: bun tests/glow-button-browser.ts <directory containing playwright-core> <local URL>
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';

const [dependencies, base] = process.argv.slice(2);
assert.equal(new URL(base).hostname, '127.0.0.1');
const {chromium} = createRequire(path.resolve(dependencies, 'package.json'))('playwright-core');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
try {
  const page = await browser.newPage({viewport: {width: 460, height: 376}});
  await page.addInitScript(() => {
    const hid = Object.assign(new EventTarget(), {getDevices: async () => []});
    Object.defineProperty(navigator, 'hid', {value: hid});
  });
  await page.route('https://**/*', (route: any) => route.abort());
  await page.goto(new URL('/?debug=0', base).href);
  const button = page.locator('.glow-button').filter({hasText: 'Connect Keyboard'});
  await button.evaluate((element: HTMLElement) => {
    // At 80% scale, moving the centred button half a pixel used to hide both horizontal edges.
    document.documentElement.style.zoom = '0.8';
    Object.assign(element.parentElement!.style, {width: '125vw', height: '125vh'});
  });
  for (const height of [376, 377]) {
    await page.setViewportSize({width: 460, height});
    await button.hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.glow-button .gradient')!).opacity === '1');
    const png = await button.screenshot();
    // Check rendered pixels. Computed border widths were correct even when edges disappeared.
    const edges = await page.evaluate(async (data: string) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const {width, height} = image;
      const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const blue = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[2];
      const band = [0, 1, 2, 3];
      return [
        band.some(i => blue(width / 2, i) > 95),
        band.some(i => blue(width / 2, height - 1 - i) > 95),
        band.some(i => blue(i, height / 2) > 95),
        band.some(i => blue(width - 1 - i, height / 2) > 95),
      ];
    }, png.toString('base64'));
    assert.deepEqual(edges, [true, true, true, true], `Glow border at 460 × ${height}`);
  }
} finally {
  await browser.close();
}
