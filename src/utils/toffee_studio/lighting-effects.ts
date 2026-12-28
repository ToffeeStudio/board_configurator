import {qmk_rgblight} from '@the-via/reader/dist/common-menus/qmk_rgblight';

// Stable wire IDs: append modes; never reorder saved effects 0–8.
export const FRONT_EFFECTS = [
  "Off",
  "Solid",
  "Breathing",
  "Cycle All",
  "Cycle Left–Right",
  "Cycle Up–Down",
  "Gradient Left–Right",
  "Gradient Up–Down",
  "Rainbow Beacon",
  "Alphas / Modifiers",
  "Band Saturation",
  "Band Brightness",
  "Pinwheel Saturation",
  "Pinwheel Brightness",
  "Spiral Saturation",
  "Spiral Brightness",
  "Moving Chevron",
  "Cycle Out–In",
  "Cycle Out–In Dual",
  "Cycle Pinwheel",
  "Cycle Spiral",
  "Dual Beacon",
  "Rainbow Pinwheels",
  "Raindrops",
  "Jellybean Raindrops",
  "Hue Breathing",
  "Hue Pendulum",
  "Hue Wave",
  "Pixel Rain",
  "Pixel Flow",
  "Pixel Fractal",
  "Typing Heatmap",
  "Digital Rain",
  "Reactive · Simple",
  "Reactive · Colour",
  "Reactive · Wide",
  "Reactive · Multi-Wide",
  "Reactive · Cross",
  "Reactive · Multi-Cross",
  "Reactive · Nexus",
  "Reactive · Multi-Nexus",
  "Splash",
  "Multi-Splash",
  "Solid Splash",
  "Solid Multi-Splash"
].map((label, value) => ({label, value}));
export const BADGE_EFFECTS = ['Off', 'Solid', 'Breathing', 'Rainbow Cycle', 'Chase', 'Typing Pulse']
  .map((label, value) => ({label, value}));
// Underglow animation IDs 0–9, as the original underglow menu listed them.
export const REAR_EFFECTS = ['Solid', 'Breathing', 'Cycle L-R', 'Cycle U-D', 'Band Sat L-R', 'Band Sat U-D',
  'Hue Breathing', 'Rainbow Vortex', 'Vortex', 'Comet Tail'].map((label, value) => ({label, value}));

// Use VIA's own order and spelling. IDs 0–9 on the Module predate RGBLight.
const viaEffect = qmk_rgblight[0].content[0].content[1];
if (!('type' in viaEffect) || viaEffect.type !== 'dropdown' || viaEffect.options.length !== 43) {
  throw new Error('Review the VIA RGBLight menu against the Module firmware.');
}
export const QMK_UNDERGLOW = viaEffect.options.map((label, mode) => {
  if (typeof label !== 'string') throw new Error('Expected indexed VIA RGBLight effects.');
  return {label, mode, value: REAR_EFFECTS.length + mode};
});
export const REAR_COUNT = REAR_EFFECTS.length + QMK_UNDERGLOW.length;
