// A lighting zone's colour on screen. Display only.
import chroma from 'chroma-js';

// The board's hue and saturation (0–255 each) at full value.
export const zoneHex = (hue: number, saturation: number) =>
  chroma.hsv((hue / 255) * 360, saturation / 255, 1).hex();
