import {createContext, RefCallback} from 'react';

// The key group owns the canvas so it follows the keyboard's transform.
// Only the front tray paints into it. Preview state never enters the HID store.
export const FrontCanvas = createContext<
  [HTMLCanvasElement | null, RefCallback<HTMLCanvasElement>] | null
>(null);
