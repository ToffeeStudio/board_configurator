import './style.css';
import {ModuleConnection, MODULE_FILTER, selectModule} from '../../utils/toffee_studio/module-via';
import {checkProtocol, readMatrix, rows, SwitchTest, total} from './matrix';

const connect = document.querySelector<HTMLButtonElement>('#connect')!;
const reset = document.querySelector<HTMLButtonElement>('#reset')!;
const status = document.getElementById('status')!;
const message = document.getElementById('message')!;
const keys = new Map<number, HTMLElement>();
for (const row of rows) {
  const line = document.createElement('div');
  for (const {id, label, width, gap} of row) {
    const key = document.createElement('span');
    key.textContent = label;
    key.style.width = width * 100 / 16 + '%';
    key.style.marginLeft = gap * 100 / 16 + '%';
    line.append(key);
    keys.set(id, key);
  }
  document.getElementById('keys')!.append(line);
}

let test = new SwitchTest();
let active: ModuleConnection | null = null;
function paint() {
  for (const [id, key] of keys) {
    key.className = test.held.has(id) ? 'pressed' : test.tested.has(id) ? 'tested' : '';
  }
  document.getElementById('count')!.textContent = test.tested.size + ' / ' + total;
  document.getElementById('bar')!.style.width = test.tested.size / total * 100 + '%';
  document.getElementById('pass')!.hidden = !test.passed;
  if (active) {
    message.textContent = test.retry ? 'Release all keys. Try again, one key at a time.'
      : test.passed ? 'All keys tested. Unplug the keyboard to test the next one.'
      : 'Press and release each key, one at a time. Include Fn.';
  }
}

function stop(reason: string) {
  const device = active?.device;
  active = null;
  if (device?.opened) device.close().catch(error => console.warn('Module close:', error));
  reset.disabled = true;
  connect.disabled = false;
  connect.textContent = 'Connect Keyboard';
  status.textContent = 'Disconnected';
  status.className = '';
  message.textContent = reason;
  test = new SwitchTest();
  paint();
}

async function poll(link: ModuleConnection) {
  await checkProtocol(link);
  while (active === link) {
    const sample = test;
    const held = await readMatrix(link);
    if (active !== link) return;
    if (sample !== test) continue; // Reset while the USB request was in flight.
    if (reset.disabled) {
      reset.disabled = false;
      connect.textContent = 'Connected';
      status.textContent = 'Module connected';
      status.className = 'online';
      console.info('Module switch test connected.');
    }
    if (test.update(held)) paint();
    await new Promise(resolve => setTimeout(resolve, 12));
  }
}

connect.onclick = async () => {
  connect.disabled = true;
  status.textContent = 'Connecting…';
  message.textContent = 'Select Module in the browser window, then click Connect.';
  let link: ModuleConnection | null = null;
  try {
    link = new ModuleConnection(await selectModule());
    active = link;
    await poll(link);
  } catch (error) {
    if (link !== active) return;
    console.warn('Module switch test stopped:', error);
    stop(error instanceof Error && error.name === 'Error' ? error.message
      : 'Close other keyboard tabs. Reconnect the keyboard and try again.');
  }
};

reset.onclick = () => {
  test = new SwitchTest();
  paint();
  reset.blur();
};

if (navigator.hid) {
  connect.disabled = false;
  navigator.hid.addEventListener('disconnect', event => {
    if (active?.device === event.device) stop('Plug in the next keyboard, then click Connect Keyboard.');
  });
  navigator.hid.addEventListener('connect', ({device}) => {
    if (active && device.vendorId === MODULE_FILTER.vendorId && device.productId === MODULE_FILTER.productId)
      stop('Plug in one Module at a time and select Module.');
  });
  // Enter and Space must not trigger Reset. Switches are read only from the selected board.
  window.addEventListener('keydown', event => {
    if (active) event.preventDefault();
  });
  window.addEventListener('pagehide', () => stop('Click Connect Keyboard to start a new test.'));
} else {
  message.textContent = 'Open this page in desktop Chrome or Edge to connect a keyboard.';
  status.textContent = 'WebHID unavailable';
}
