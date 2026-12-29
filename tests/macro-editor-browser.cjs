// NODE_PATH=<directory containing playwright-core> node tests/macro-editor-browser.cjs <url> <screenshots>
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const [url, dir] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch({headless: true,
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport:{width:1440, height:850}});
  const errors = [];
  page.on('pageerror', err => { console.error(err); errors.push(err.message); });
  page.on('dialog', async dialog => { console.log(dialog.message()); await dialog.accept(); });
  page.setDefaultTimeout(7000);
  const button = name => page.getByRole('button',{name,exact:true});
  const click = name => button(name).click();
  const text = value => page.getByText(value,{exact:true});
  const board = page.locator('[data-edition=blue]');
  const shot = async name => {
    await page.waitForTimeout(360);
    await page.screenshot({path:dir+'/'+name+'.png'});
  };
  const state = () => page.evaluate(() => {
    const saved = sessionStorage.getItem('toffee-emulated-board');
    if (!saved) return null;
    const {macros,keymap}=JSON.parse(saved);
    return {macros,keymap};
  });
  const restore = async () => {
    await board.waitFor();
    await text('Macros').click();
    await button('Save macro').waitFor();
  };
  try {
    await page.addInitScript(() => {
      for (const api of ['hid','usb']) Object.defineProperty(navigator,api,{value:
        Object.assign(new EventTarget(),{getDevices:async()=>[], requestDevice:async()=>{throw Error('Hardware disabled');}})});
    });
    await page.goto(url+'/?debug=1',{waitUntil:'domcontentloaded'});
    await text('Connect emulated board').click();
    await restore();
    const baseline = await state();
    assert.equal(await page.getByRole('group',{name:'Keyboard layers'}).getByRole('button').count(),4);
    await page.getByLabel('Macro name',{exact:true}).fill('Copy & Search');
    await click('Layer 1');
    const key = index => page.locator('[data-keycap-edition] [data-key-index="'+index+'"]').first();
    await key(33).click();
    console.log('Trigger',await page.locator('#trigger-controls').innerText());
    await page.getByText('Capture delays').click();
    await click('Record actions');
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+f');
    await page.keyboard.press('Control+v');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.tile').count(),3);
    const gap = button('Insert step at position 2');
    await gap.hover();
    await page.waitForTimeout(220);
    assert.ok((await gap.boundingBox()).width > 30);
    await gap.click();
    await click('Delay');
    await click('Add step');
    await click('Insert step at position 4');
    await click('Delay');
    await click('Add step');
    await page.locator('.step').first().hover();
    await click('Remove step 1');
    await click('Undo');
    assert.equal(await page.locator('.tile').count(),5);
    await click('Preview');
    await page.locator('.tile[aria-current=true]').waitFor();
    await click('Stop preview');
    assert.deepEqual(await state(),baseline);
    await click('Save macro');
    await text('Macro saved').waitFor();
    const saved=await state();
    assert.equal(saved.keymap.filter(k=>k===0x7700).length,1);
    assert.ok(saved.keymap.slice(72,144).includes(0x7700));
    assert.ok(saved.macros.some(v=>v));
    await shot('saved');
    await click('Debug slots');
    await text('M15').waitFor();
    await shot('slots');
    await click('Close');
    await page.reload({waitUntil:'domcontentloaded'});
    await restore();
    assert.equal(await page.getByLabel('Macro name',{exact:true}).inputValue(),'Copy & Search');
    assert.equal(await page.locator('.tile').count(),5);
    await text('Keymap').click();
    await text('Macro').click();
    await text('Copy & Search').first().waitFor();
    await text('Macros').click();
    await click('New macro');
    await click('Layer 2');
    await key(32).click();
    await page.getByLabel('Macro name',{exact:true}).fill('Signature');
    await click('Add step');
    await click('Type text');
    await page.getByLabel('Text to type').fill('Toffee Studio');
    await page.getByRole('dialog').getByRole('button',{name:'Add step'}).click();
    await click('Save macro');
    await text('Macro saved').waitFor();
    await page.locator('.saved button').first().click();
    await shot('library');
    for (const width of [1024,830,390]) {
      await page.setViewportSize({width,height:830});
      await shot('width-'+width);
    }
    await page.setViewportSize({width:1440,height:850});
    await click('Delete macro');
    await text('Macro deleted').waitFor();
    const deleted = await state();
    assert.ok(deleted.keymap.includes(0x7701));
    assert.equal(deleted.macros[0],0);
    assert.ok(!deleted.keymap.includes(0x7700));
    assert.deepEqual(errors,[]);
    console.log('Macro editor checks passed');
  } catch (err) {
    await shot('failed');
    console.log((await page.locator('body').innerText()).slice(-620));
    throw err;
  } finally {await browser.close();}
})();
