import {createRoot} from 'react-dom/client';
import Root from './containers/Root';
import {updateCSSVariables} from './utils/color-math';
import {getThemeModeFromStore, getThemeNameFromStore} from './utils/device-store';
import {THEMES} from './utils/themes';
import {DEBUG_ENABLED} from './config/debug';
import {startDesktopPower} from './features/usb-power/desktop-power';

if (DEBUG_ENABLED) startDesktopPower();

const elem = document.getElementById('root');
if (elem) {
  createRoot(elem).render(<Root/>);
  document.documentElement.dataset['themeMode'] = getThemeModeFromStore();
  updateCSSVariables(getThemeNameFromStore() as keyof typeof THEMES);
}
