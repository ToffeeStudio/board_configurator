import {useLayoutEffect, useRef} from 'react';
import {useAppSelector} from 'src/store/hooks';
import {getToffeeLighting} from 'src/store/toffeeLightingSlice';
import {REAR_EFFECTS} from 'src/utils/toffee_studio/lighting-effects';
import {rearPositions, staticUnderglow, underglowFrame} from 'src/utils/toffee_studio/underglow-preview';

// Case footprint in the Soft Spill study at the configurator's default 95% scale.
const width = 1160, height = 580;
const left = 150, right = 1010, top = 130, bottom = 446;

// The light falls off quickly at the lip, then more slowly across the desk.
// Bake this distance field once. The colour pass never touches the key faces.
function softSpill() {
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const ctx = mask.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  const spillScale = 0.49;
  const intensity = Array.from({length: Math.ceil(130 * spillScale)}, (_, px) => {
    const d = px / spillScale;
    const fade = Math.min(1, (129 - d) / 32);
    return (.86 * Math.exp(-d / 14) + .54 * Math.exp(-d / 39) + .13 * Math.exp(-((d / 76) ** 2))) * fade;
  });
  for (let y = 0; y < height; y++) {
    const dy = Math.max(top - y, y - bottom);
    const radius = y < height / 2 ? 10 : 4;
    for (let x = 0; x < width; x++) {
      const dx = Math.max(left - x, x - right);
      if (dx < -radius && dy < -radius) continue;
      const distance = Math.hypot(Math.max(0, dx + radius), Math.max(0, dy + radius)) - radius;
      if (distance < -1 || distance >= intensity.length) continue;
      image.data[(y * width + x) * 4 + 3] = 127.5 * intensity[Math.max(0, Math.floor(distance))];
    }
  }
  ctx.putImageData(image, 0, 0);
  return mask;
}

function draw(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement, colours: string[]) {
  const north = ctx.createLinearGradient(left, 0, right, 0);
  const east = ctx.createLinearGradient(0, top, 0, bottom);
  const south = ctx.createLinearGradient(left, 0, right, 0);
  const west = ctx.createLinearGradient(0, top, 0, bottom);
  rearPositions.forEach(([x, y], i) => {
    if (y === 8) north.addColorStop((x - 10) / 230, colours[i]);
    if (y === 190) south.addColorStop((x - 10) / 230, colours[i]);
    if (x === 10) west.addColorStop((y - 8) / 182, colours[i]);
    if (x === 240) east.addColorStop((y - 8) / 182, colours[i]);
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = north;
  ctx.fillRect(0, 0, width, top + 1);
  ctx.fillStyle = south;
  ctx.fillRect(0, bottom - 1, width, height - bottom + 1);
  ctx.fillStyle = west;
  ctx.fillRect(0, top + 1, width / 2, bottom - top - 2);
  ctx.fillStyle = east;
  ctx.fillRect(width / 2, top + 1, width / 2, bottom - top - 2);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  // The half-strength mask keeps highlights over 1.0 until the final addition.
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(ctx.canvas, 0, 0);
}

export function UnderglowPreview({scale, lighting}: {scale: number; lighting: boolean}) {
  const rear = useAppSelector(state => getToffeeLighting(state).zones?.rear);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mask = useRef<HTMLCanvasElement>();
  const start = useRef(performance.now());

  useLayoutEffect(() => {
    if (!lighting) return;
    const ctx = canvas.current!.getContext('2d')!;
    if (!rear || !rear.brightness || rear.effect === REAR_EFFECTS.length) {
      ctx.clearRect(0, 0, width, height);
      return;
    }
    const field = mask.current ??= softSpill();
    const moving = !staticUnderglow(rear);
    let request = 0;
    let last = -Infinity;
    let previous = '';
    const render = (now: number) => {
      if (now - last >= 1000 / 30 - 1) {
        const colours = underglowFrame(rear, now - start.current);
        const frame = colours.join('');
        if (frame !== previous) draw(ctx, field, colours);
        previous = frame;
        last = now;
      }
      if (moving) request = requestAnimationFrame(render);
    };
    render(performance.now());
    return () => cancelAnimationFrame(request);
  }, [rear, lighting]);

  return <canvas ref={canvas} width={width} height={height} aria-label="Underglow preview"
    data-board-light="rear" aria-hidden={!lighting}
    style={{position: 'absolute', pointerEvents: 'none', mixBlendMode: 'screen', zIndex: 1,
      maskImage: 'linear-gradient(transparent 9%, black 20%, black 88%, transparent)',
      top: '50%', left: '50%', width: width * scale, height: height * scale, transform: 'translate(-50%, -50%)'}} />;
}
