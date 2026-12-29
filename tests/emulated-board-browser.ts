// Real app, isolated browser; the only board is the Debug emulated Module. Physical WebHID is
// replaced before loading, so no USB device can be reached.
// Run: bun tests/emulated-board-browser.ts <dir with playwright-core> http://127.0.0.1:5173 <new report.json> <screenshot.png>
// CHROME_PATH and HEADLESS=1 are optional overrides for machines without the Mac Chrome path.
import assert from 'node:assert/strict';
import {FRONT_EFFECTS, QMK_UNDERGLOW} from '../src/utils/toffee_studio/lighting-effects';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const [dependencies, base, report, screenshot] = process.argv.slice(2);
if (!dependencies || !base || !report || !screenshot) throw new Error('Required: DEPENDENCIES LOCAL_URL NEW_REPORT SCREENSHOT');
assert.equal(new URL(base).hostname, '127.0.0.1');
const {chromium} = createRequire(path.join(dependencies, 'package.json'))('playwright-core');
const browser = await chromium.launch({
  headless: process.env.HEADLESS === '1',
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const checks: string[] = [], errors: string[] = [];
const context = await browser.newContext({viewport: {width: 1440, height: 900}});
await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route: any) => route.abort());
// The 3D preloads fetch the Draco decoder from gstatic; serve three's copy so this runs offline.
const draco = path.resolve('node_modules/three/examples/jsm/libs/draco');
await context.route(/https:\/\/www\.gstatic\.com\/draco\/.*\/(draco_[a-z_]+\.(js|wasm))$/, (route: any) => {
  const file = route.request().url().split('/').pop();
  route.fulfill({path: path.join(draco, file), contentType: file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'});
});
await context.addInitScript(() => {
  const hid = new EventTarget();
  const calls = {getDevices: 0, requestDevice: 0};
  Object.assign(hid, {
    getDevices: async () => {calls.getDevices++; return [];},
    requestDevice: async () => {calls.requestDevice++; throw new Error('Physical hardware forbidden.');},
  });
  Object.defineProperty(navigator, 'hid', {value: hid, configurable: true});
  (window as any).physicalHidCalls = calls;
});
const page = await context.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', (error: Error) => errors.push(error.message));
const check = (message: string) => {checks.push(message); console.info('EMULATED BOARD PASS:', message);};
const text = (value: string) => page.getByText(value, {exact: true});
const DEBUG_NAV = ['Key Tester', 'Developer', 'Lighting Debug', 'Per-Key LED'];
const nav = (name: string) => text(name).first(); // the sidebar comes first in the page
const navCount = async () => (await Promise.all(DEBUG_NAV.map(name => text(name).count()))).reduce((a, b) => a + b, 0);
const physicalCalls = () => page.evaluate(() => ({...(window as any).physicalHidCalls}));
const emulatedState = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('toffee-emulated-board') || 'null'));
const brightness = (value: number) => page.waitForFunction((value: number) =>
  document.querySelector<HTMLInputElement>('input[aria-label="Underglow brightness"]')?.value === String(value), value);
try {
  await page.goto(new URL('/?debug=0', base).href);
  await text('Connect Keyboard').waitFor();
  await page.waitForTimeout(500);
  assert.equal(await text('Connect emulated board').count(), 0);
  assert.equal(await navCount(), 0);
  assert.equal(await text('Firmware Update').count(), 1);
  assert.equal((await physicalCalls()).requestDevice, 0);
  await page.evaluate(() => {
    const filters: HIDDeviceFilter[][] = [];
    (window as any).pickerFilters = filters;
    Object.assign(navigator.hid, {
      requestDevice: async (options: HIDDeviceRequestOptions) => {
        filters.push(options.filters);
        return filters.length === 1 ? [{vendorId: 0xffff, productId: 0x1234}] : [];
      },
    });
  });
  const connect = text('Connect Keyboard');
  const warning = page.getByRole('alert').filter({hasText: "This keyboard isn't supported. Please connect a Toffee Studio device."});
  const buttonBounds = await connect.boundingBox();
  await connect.click();
  await warning.waitFor();
  assert.deepEqual(await connect.boundingBox(), buttonBounds);
  await connect.click();
  await warning.waitFor({state: 'detached'});
  const filter = [{usagePage: 0xff60, usage: 0x61}];
  assert.deepEqual(await page.evaluate(() => (window as any).pickerFilters), [filter, filter]);
  check('The picker stays open to other keyboards. Unsupported selection shows a notice and cancelling a retry clears it');
  await page.goto(new URL('/', base).href);
  await text('Connect Keyboard').waitFor();
  assert.equal(await text('Connect emulated board').count(), 0);
  check('Debug off (?debug=0, then no parameter): no emulated-board button and no Debug navigation; Firmware Update stays');

  await page.goto(new URL('/?debug=1', base).href);
  await text('Connect emulated board').waitFor();
  assert.equal(await navCount(), DEBUG_NAV.length);
  assert.equal(await page.getByText(/Toffee Test/).count(), 0);
  check('?debug=1 shows "Connect emulated board" under "Connect Keyboard" and the Debug navigation');

  await text('Connect emulated board').click();
  await text('Emulated board · no hardware').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('canvas').length >= 66);
  assert.equal(await text('Connect Keyboard').count(), 0);
  const caps = page.locator('[data-keycap-edition="blue"] [data-soft-lift]');
  await caps.first().waitFor();
  assert.equal(await caps.count(), 66);
  await page.screenshot({path: screenshot});
  check('Emulated board loads the Configure page with the real board graphic (66 keys) and a visible status');

  // The Module has one fixed layout and no screen (Ethan, 8 Nov).
  assert.equal(await text('Layouts').count(), 0);
  assert.equal(await text('Display').count(), 0);
  assert.equal(await text('Keymap').locator('..').getByText('Lighting', {exact: true}).count(), 0);
  assert.equal(await text('Basic').locator('..').getByText('Lighting', {exact: true}).count(), 1);
  check('Configure omits the legacy Lighting tab and keeps the Keymap lighting shortcuts');
  const caseImage = await page.evaluate(() => [...document.querySelectorAll('div')]
    .map((element) => getComputedStyle(element))
    .find((style) => style.mixBlendMode === 'screen' && style.backgroundImage !== 'none')?.backgroundImage);
  assert.match(caseImage!, /\/case[\w-]*\.webp/);
  assert.ok(await page.evaluate(() => performance.getEntriesByType('resource')
    .some((entry) => /\/case[\w-]*\.webp/.test(entry.name) && entry.initiatorType === 'img')));
  check('No Layouts tab or Display page; the case overlay is the WebP, which the connect screen preloaded');

  // The same three canvases must crossfade with the case glow in both directions.
  const lights = await page.locator('[data-board-light]').elementHandles();
  assert.equal(lights.length, 3);
  const caseBounds = await page.locator('[data-edition="blue"]').boundingBox();
  for (const target of [1, 0]) {
    await nav(target ? 'Lighting' : 'Configure').click();
    await page.waitForFunction((layers: HTMLCanvasElement[]) => {
      const ambient = Number(getComputedStyle(document.querySelector('[data-case-bloom]')!).opacity);
      return ambient > 0 && ambient < 1 && layers.every(layer =>
        layer.isConnected && Math.abs(Number(getComputedStyle(layer).opacity) + ambient - 1) < 0.01);
    }, lights);
    await page.waitForFunction(({layers, target}: {layers: HTMLCanvasElement[]; target: number}) =>
      layers.every(layer => layer.isConnected && Number(getComputedStyle(layer).opacity) === target),
      {layers: lights, target});
    assert.deepEqual(await page.locator('[data-edition="blue"]').boundingBox(), caseBounds);
  }
  check('Front, underglow and badge fade in and out together without moving the board');

  await nav('Lighting').click();
  await page.waitForURL(url => url.pathname === '/toffee-lighting' && url.searchParams.get('debug') === '1');
  assert.equal(await nav('Key Tester').isVisible(), true);
  assert.equal(await nav('Lighting Debug').isVisible(), false);
  assert.equal(await nav('Per-Key LED').isVisible(), false);
  for (const tab of ['Underglow', 'Front Lighting', 'Badge']) await text(tab).waitFor();
  await page.getByRole('button', {name: 'Debug: current budget'}).waitFor();
  await brightness(101);
  const firstKey = page.locator('canvas:not([aria-label]):not([aria-hidden]):not([data-zone])').first();
  const beforeBudget = await firstKey.boundingBox();
  const previousState = await emulatedState();
  await page.getByRole('button', {name: 'Debug: current budget'}).click();
  await page.getByTestId('power-budget-status').waitFor();
  assert.deepEqual(await firstKey.boundingBox(), beforeBudget);
  assert.deepEqual(await emulatedState(), previousState);
  await page.getByRole('button', {name: 'Hide Debug'}).click();
  check('Current budget is one click away and leaves keyboard position and lighting unchanged');
  await page.waitForFunction(() => document.querySelectorAll('canvas').length >= 66);
  // Keep the darker ambient blue independent of the emulated LED values.
  const ambient = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid=halo-ambient] [data-zone]')].map((blob) => getComputedStyle(blob).backgroundColor));
  assert.equal(await page.getByTestId('halo-ambient').evaluate((el: HTMLElement) =>
    getComputedStyle(el).backgroundColor), 'rgb(5, 3, 8)');
  assert.deepEqual(ambient, ['rgb(59, 92, 135)', 'rgb(59, 92, 135)', 'rgb(59, 92, 135)']);
  // The emulated board reports Blue. Both board views should use the same set.
  assert.equal(await caps.count(), 66);
  const faces: string[] = await caps.locator('canvas').evaluateAll((canvases: HTMLCanvasElement[]) =>
    canvases.map(canvas => getComputedStyle(canvas.parentElement!).backgroundImage));
  assert.equal(faces.filter(face => face.includes('rgb(163, 193, 215)')).length, 2);
  assert.equal(faces.filter(face => face.includes('rgb(252, 253, 253)')).length, 64);
  assert.equal(await caps.first().evaluate((el: HTMLElement) =>
    getComputedStyle(el).getPropertyValue('--key-glow').trim()), '#bde2ff');
  check('Blue edition shows white caps and two ice-blue accents on Lighting');

  // Sample the solid effect from the left rim of the 1 key inwards.
  const [edge, near, middle, centre] = await page.getByLabel('Front lighting preview')
    .evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d')!;
      return [2, 8, 14, 26].map(x => ctx.getImageData(54 + x, 26, 1, 1).data[3]);
    });
  assert.ok(edge > near && near > middle && middle > centre && centre > 0);
  check('Front light diffuses across the key and leaves its centre dim');

  const cap = caps.nth(16);
  const rest = await cap.boundingBox();
  await cap.hover();
  const timing = () => cap.evaluate((el: HTMLElement) => [
    getComputedStyle(el, '::before').transitionDuration,
    getComputedStyle(el.querySelector('canvas')!).transitionDuration,
    getComputedStyle(el, '::after').transitionDuration,
  ]);
  assert.deepEqual(await timing(), ['0.12s', '0.18s', '0.22s']);
  await cap.click();
  assert.deepEqual(await cap.boundingBox(), rest);
  await page.mouse.move(1, 1);
  assert.deepEqual(await timing(), ['0.28s', '0.28s', '0.28s']);
  assert.deepEqual(await emulatedState(), previousState);
  check('Soft Lift lights the rim, legend and halo without moving the key or changing the board');

  const rear = page.locator('canvas[aria-label="Underglow preview"]');
  const rearCanvas = await rear.elementHandle();
  const spill = () => rear.evaluate((c: HTMLCanvasElement) => {
    const ctx = c.getContext('2d')!;
    return [[580, 120], [1020, 288], [580, 456], [140, 288], [580, 288]]
      .map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
  });
  const initial = await spill();
  assert.ok(initial.slice(0, 4).every(pixel => pixel[3] > 0));
  assert.equal(initial[4][3], 0);
  await page.waitForTimeout(350);
  assert.notDeepEqual(await spill(), initial);
  check('Soft spill wraps all four edges, animates and stays outside the keys');

  const button = (name: string) => page.getByRole('button', {name, exact: true});
  const selectRear = async (label: string) => {
    await button('Expand gallery').click();
    await page.getByRole('searchbox').fill(label);
    await button(label).click();
    await button('Done').click();
  };
  for (const {mode, value, label} of QMK_UNDERGLOW) {
    await selectRear(label);
    await page.waitForFunction(id => JSON.parse(sessionStorage.getItem('toffee-emulated-board')!).rear[0] === id, value);
    if (mode === 0) assert.ok((await spill()).every(pixel => pixel[3] === 0));
    if (mode === 1) {
      const solid = await spill();
      assert.ok(solid.slice(0, 4).every(pixel => pixel[3] && pixel[2] > pixel[1]));
      assert.deepEqual(solid[0], solid[1]);
    }
    assert.equal(await page.locator('[aria-label="Underglow speed"]').count(), Number(mode !== 0));
    assert.equal(await page.locator('[aria-label="Underglow colour"]').count(), Number(mode !== 0 && mode !== 35 && (mode < 6 || mode > 14)));
  }
  check('All 43 VIA entries apply immediately with the expected speed and colour controls');
  await selectRear(QMK_UNDERGLOW[9].label);
  const beforeSwitch = await rear.boundingBox();
  const beforeFrame = await spill();
  await button('Front Lighting').click();
  await page.waitForTimeout(340);
  assert.equal(await rear.evaluate((canvas, original) => canvas === original, rearCanvas), true);
  assert.deepEqual(await rear.boundingBox(), beforeSwitch);
  assert.notDeepEqual(await spill(), beforeFrame);
  const original = await emulatedState();
  const board = page.locator('canvas[aria-label="Front lighting preview"]');
  const cycle = page.locator('canvas[data-effect="4"]');
  const solid = page.locator('canvas[data-effect="1"]');
  const frame = (canvas: any) => canvas.evaluate((c: HTMLCanvasElement) =>
    Array.from(c.getContext('2d')!.getImageData(0, Math.floor(c.height / 10), c.width, 1).data));
  assert.equal(await page.getByText(/one-second pause|Normal firmware saves changes/).count(), 0);
  await button('Cycle Left–Right').click();
  assert.equal(await button('Expand gallery').count(), 1);
  assert.equal(await page.getByRole('searchbox').count(), 0);
  assert.equal(await button('Cancel preview').count(), 0);
  const first = await Promise.all([frame(board), frame(cycle), frame(solid)]);
  await page.waitForTimeout(300);
  assert.notDeepEqual(await frame(board), first[0]);
  assert.deepEqual(await frame(cycle), first[1]);
  await button('Play thumbnails').click();
  await page.waitForTimeout(300);
  assert.notDeepEqual(await frame(cycle), first[1]);
  assert.deepEqual(await frame(solid), first[2]);
  await button('Pause thumbnails').click();
  const frozen = await Promise.all([frame(board), frame(cycle)]);
  await button('Expand gallery').click();
  await page.getByText('1–12 of 45', {exact: true}).waitFor();
  assert.equal(await button('Cycle Left–Right').getAttribute('aria-pressed'), 'true');
  await page.waitForTimeout(250);
  assert.notDeepEqual(await frame(board), frozen[0]);
  assert.deepEqual(await frame(cycle), frozen[1]);
  await button('Play thumbnails').click();
  await page.waitForTimeout(250);
  assert.notDeepEqual(await frame(cycle), frozen[1]);
  assert.deepEqual(await emulatedState(), {...original, front: [4, ...original.front.slice(1)]});
  check('Compact selection applies immediately. The keyboard keeps playing while thumbnails start still, play and pause independently across both views');

  const panel = page.locator('section[aria-label="Front Lighting settings"]');
  const family = page.getByRole('combobox', {name: 'Effect family'});
  await family.click();
  await page.keyboard.press('Escape');
  assert.equal(await button('Close gallery').count(), 1);
  assert.equal(await panel.locator('[inert]').count(), 0);
  check('Escape closes the effect family menu first. The gallery stays open and the outgoing controls have been removed');

  const ids: number[] = [];
  for (;;) {
    ids.push(...await page.locator('canvas[data-effect]').evaluateAll((elements: HTMLCanvasElement[]) =>
      elements.map(c => Number(c.dataset.effect))));
    if (await button('Next page').isDisabled()) break;
    await button('Next page').click();
  }
  assert.deepEqual(ids.sort((a, b) => a - b), FRONT_EFFECTS.map(e => e.value));
  await family.selectOption('Reactive');
  await button('Typing Heatmap').click();
  await text('Sample keystrokes').waitFor();
  await page.getByRole('searchbox').fill('no such effect');
  assert.equal(await button('Use effect').count(), 0);
  await button('Clear filters').click();
  await page.keyboard.press('Escape');
  assert.equal(await button('Typing Heatmap').getAttribute('aria-pressed'), 'true');
  assert.equal((await emulatedState()).front[0], 31);
  check('The gallery covers all 45 effects and keeps the applied selection after Escape');
  await button('Cycle Left–Right').click();
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('toffee-emulated-board')!).front[0] === 4);
  assert.deepEqual(await emulatedState(), {...original, front: [4, ...original.front.slice(1)]});
  const originalCanvas = await board.elementHandle();
  const originalBounds = await board.boundingBox();
  await button('Underglow').click();
  await page.waitForTimeout(280);
  assert.equal(await board.evaluate((c, original) => c === original, originalCanvas), true);
  assert.deepEqual(await board.boundingBox(), originalBounds);
  const rearTabFrame = await frame(board);
  await page.waitForTimeout(250);
  assert.notDeepEqual(await frame(board), rearTabFrame);
  check('Changing zones preserves the front canvas, dimensions, position and playback');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await button('Front Lighting').click();
  await button('Play thumbnails').waitFor();
  const reduced = await Promise.all([frame(board), frame(cycle)]);
  await page.waitForTimeout(300);
  assert.notDeepEqual(await frame(board), reduced[0]);
  assert.deepEqual(await frame(cycle), reduced[1]);
  for (const label of ['Expand gallery', 'Done']) {
    await button(label).click();
    const heights = await panel.evaluate(async (el: HTMLElement) => {
      const size = el.getAnimations().find(animation =>
        (animation.effect as KeyframeEffect).getKeyframes().some(frame => frame.height));
      if (!size) return [];
      const frames = (size.effect as KeyframeEffect).getKeyframes();
      await size.finished;
      return frames.map(frame => parseFloat(String(frame.height)));
    });
    assert.equal(heights.length, 2);
    assert.ok(label === 'Expand gallery' ? heights[1] > heights[0] : heights[1] < heights[0]);
    assert.equal(await panel.locator('[inert]').count(), 0);
  }
  assert.equal(await button('Play thumbnails').count(), 1);
  check('Soft Lift expands and closes the gallery with system Reduce Motion on, leaving thumbnail play paused');
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await button('Underglow').click();
  check('Compact selection changes only the front effect. The main preview runs even with reduced motion, thumbnails start paused and the board keeps playing across zones');

  const beforeDebug = await emulatedState();
  for (const viewport of [{width: 1440, height: 900}, {width: 1366, height: 768}, {width: 1280, height: 720}]) {
    await page.setViewportSize(viewport);
    // A visible button can still be covered by the board preview. Use real pointer clicks.
    await page.getByRole('button', {name: 'Debug: current budget', exact: true}).click();
    await page.getByTestId('power-requested').waitFor();
    await page.getByRole('button', {name: 'Hide Debug', exact: true}).click();
    assert.equal(await page.getByTestId('power-requested').count(), 0);
  }
  assert.deepEqual(await emulatedState(), beforeDebug);
  await page.setViewportSize({width: 1440, height: 900});
  check('Debug opens and closes by mouse at three desktop sizes without changing lighting settings');

  await page.locator('input[aria-label="Underglow brightness"]').evaluate((input: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '61');
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
  });
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('toffee-emulated-board') || 'null')?.rear?.[2] === 61);
  await page.reload();
  await text('Emulated board · no hardware').waitFor();
  await brightness(61);
  assert.equal((await emulatedState()).rear[2], 61);
  assert.equal(await button(QMK_UNDERGLOW[9].label).getAttribute('aria-pressed'), 'true');
  assert.equal(new URL(page.url()).searchParams.get('debug'), '1');
  check('A lighting change reaches the emulated board, and a reload reconnects it with the change kept');

  await nav('Developer').click();
  await nav('Per-Key LED').click();
  await page.getByRole('slider', {name: 'Key brightness'}).waitFor();
  await nav('Lighting').click();
  await button('Expand gallery').waitFor();
  await nav('Developer').click();
  await nav('Lighting Debug').click();
  await text('Lighting measurements need a real Module. Disconnect the emulated board first.').waitFor();
  check('Lighting Debug measurements refuse the emulated board');

  // The counters restarted with the reload, which reconnected the emulated board before any scan.
  assert.deepEqual(await physicalCalls(), {getDevices: 0, requestDevice: 0});
  check('No physical WebHID call while the emulated board is connected, including the reload');

  await nav('Configure').click();
  await page.getByRole('button', {name: 'Disconnect'}).click();
  await text('Connect Keyboard').waitFor();
  await text('Connect emulated board').waitFor();
  assert.equal(await text('Emulated board · no hardware').count(), 0);
  await page.reload();
  await text('Connect emulated board').waitFor();
  assert.equal(await text('Emulated board · no hardware').count(), 0);
  check('Disconnect returns to the connect screen and stays disconnected after a reload');

  await page.goto(new URL('/?debug=0', base).href);
  await text('Connect Keyboard').waitFor();
  assert.equal(await text('Connect emulated board').count(), 0);
  assert.equal(await navCount(), 0);
  await page.goto(new URL('/toffee-lighting', base).href); // the Lighting tabs render behind the connect screen
  await text('Underglow').waitFor({state: 'attached'});
  assert.equal(await text('Per-Key LED').count(), 0);
  check('?debug=0 turns Debug off again, including the Per-Key LED tab');
  assert.deepEqual(errors, []);
} catch (failure) {
  await page.screenshot({path: screenshot.replace(/\.png$/, '') + '.failure.png'}).catch(() => {});
  throw failure;
} finally {
  await writeFile(report, JSON.stringify({scope: 'Emulated board only; physical WebHID replaced', checks, errors}, null, 2), {flag: 'wx'});
  await browser.close();
}
