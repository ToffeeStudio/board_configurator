import {createContext, RefCallback} from 'react';

// The key group owns the canvas so it follows the keyboard's transform.
// The Lighting page owns its animation. Drafts never enter the HID store.
export const FrontCanvas = createContext<
  [HTMLCanvasElement | null, RefCallback<HTMLCanvasElement>] | null
>(null);
