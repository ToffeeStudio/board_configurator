import {RefObject, useContext, useLayoutEffect, useMemo, useRef} from 'react';
import {getSelectedKeyDefinitions} from 'src/store/definitionsSlice';
import {useAppSelector} from 'src/store/hooks';
import {CSSVarObject} from 'src/utils/keyboard-rendering';
import {frontFrame, sampleHits, staticFront} from 'src/utils/toffee_studio/front-preview';
import type {LightingState} from 'src/utils/toffee_studio/hid';
import map from 'src/utils/toffee_studio/lighting-map.json';
import {FrontCanvas} from './front-canvas';
import {HALO} from './halo-style';

const {keyXPos, keyYPos, keyXSpacing, keyYSpacing} = CSSVarObject;
const ledAt = new Map(map.front.flatMap(({matrix}, led) =>
  matrix.map(([row, col]) => [row * 8 + col, led] as const)));

type KeyShape = {led: number; face: Path2D; tile: Path2D};

function paint(ctx: CanvasRenderingContext2D, shapes: KeyShape[], colours: string[], large: boolean) {
  const {width, height} = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 2.3;
  for (const {led, face, tile} of shapes) {
    const colour = colours[led];
    if (large) {
      if (colour === '#000000') continue;
      ctx.strokeStyle = ctx.fillStyle = colour;
      ctx.globalAlpha = 0.095;
      ctx.fill(face);
      ctx.globalAlpha = 0.91;
      ctx.stroke(face);
    } else {
      ctx.fillStyle = colour === '#000000' ? HALO.track : colour;
      ctx.fill(tile);
    }
  }
  if (large) {
    // Soften the rims in a single pass without blurring the key legends.
    ctx.globalAlpha = 0.95;
    ctx.filter = 'blur(4px)';
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
}

export function useFrontPreview(tray: RefObject<HTMLDivElement>, state: LightingState, playThumbnails: boolean) {
  const board = useContext(FrontCanvas)?.[0];
  const keys = useAppSelector(getSelectedKeyDefinitions);
  const boardTime = useRef(1080);
  const tileTime = useRef(1080);
  const shapes = useMemo(() => keys.filter(k => !k.d).map(({x, y, w, h, row, col}) => {
    const led = ledAt.get(row * 8 + col);
    if (led === undefined) throw new Error(`Missing front LED at ${row},${col}`);
    const face = new Path2D();
    face.roundRect(x * keyXPos + 2, y * keyYPos + 2, w * keyXPos - keyXSpacing - 4,
      h * keyYPos - keyYSpacing - 4, 4);
    const tile = new Path2D();
    tile.roundRect(x * 20 + 1.5, y * 20 + 1.5, w * 20 - 3, h * 20 - 3, 2);
    return {led, face, tile};
  }), [keys]);

  // One render loop, with a separate timestamp so paused thumbnails keep
  // their frame through React updates while the keyboard continues playing.
  useLayoutEffect(() => {
    const tiles = Array.from(tray.current!.querySelectorAll<HTMLCanvasElement>('canvas[data-effect]'));
    const targets = tiles.map(tile => ({
      ctx: tile.getContext('2d')!, effect: Number(tile.dataset.effect), large: false,
    }));
    const main = board?.getContext('2d');
    if (main) targets.push({ctx: main, effect: state.effect, large: true});
    // Keep examples legible even on a board set to white or zero brightness.
    // Only the full keyboard shows the user's actual brightness and saturation.
    const sample = {...state, brightness: 255, saturation: state.saturation === 0 ? 230 : state.saturation};
    const moving = targets.filter(target =>
      (target.large || playThumbnails) && !staticFront(target.effect));
    let request = 0;
    let last = performance.now();
    function draw(views: typeof targets) {
      const tileHits = sampleHits(tileTime.current);
      for (const {ctx, effect, large} of views) {
        const colours = large
          ? frontFrame(state, boardTime.current, sampleHits(boardTime.current))
          : frontFrame({...sample, effect}, tileTime.current, tileHits);
        paint(ctx, shapes, colours, large);
      }
    }
    function animate(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        const elapsed = Math.min(100, now - last);
        boardTime.current += elapsed;
        if (playThumbnails) tileTime.current += elapsed;
        last = now;
        draw(moving);
      }
      request = requestAnimationFrame(animate);
    }
    draw(targets);
    if (moving.length) request = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(request);
      if (main) main.clearRect(0, 0, main.canvas.width, main.canvas.height);
    };
  });
}
