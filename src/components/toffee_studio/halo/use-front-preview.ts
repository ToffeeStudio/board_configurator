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

function useKeyShapes() {
  const keys = useAppSelector(getSelectedKeyDefinitions);
  return useMemo(() => keys.filter(k => !k.d).map(({x, y, w, h, row, col}) => {
    const led = ledAt.get(row * 8 + col);
    if (led === undefined) throw new Error(`Missing front LED at ${row},${col}`);
    const face = new Path2D();
    face.roundRect(x * keyXPos + 2, y * keyYPos + 2, w * keyXPos - keyXSpacing - 4,
      h * keyYPos - keyYSpacing - 4, 4);
    const tile = new Path2D();
    tile.roundRect(x * 20 + 1.5, y * 20 + 1.5, w * 20 - 3, h * 20 - 3, 2);
    return {led, face, tile};
  }), [keys]);
}

// This hook belongs to the Lighting page. Switching trays cannot restart the
// board clock, clear its pixels or inherit the thumbnails' playback setting.
export function useFrontBoard(state: LightingState | undefined, draft: number | null) {
  const board = useContext(FrontCanvas)?.[0];
  const shapes = useKeyShapes();
  const start = useRef(performance.now());
  useLayoutEffect(() => {
    if (!board || !state) return;
    const ctx = board.getContext('2d')!;
    const active = {...state, effect: draft ?? state.effect};
    const moving = active.brightness > 0 && !staticFront(active.effect);
    let request = 0;
    let last = -Infinity;
    function draw(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        const ms = Math.floor(now - start.current) + 1080;
        paint(ctx, shapes, frontFrame(active, ms, sampleHits(ms)), true);
        last = now;
      }
      if (moving) request = requestAnimationFrame(draw);
    }
    draw(performance.now());
    return () => cancelAnimationFrame(request);
  }, [board, shapes, state, draft]);
}

export function useFrontThumbnails(tray: RefObject<HTMLDivElement>, state: LightingState, playing: boolean) {
  const shapes = useKeyShapes();
  const tileTime = useRef(1080);
  useLayoutEffect(() => {
    const tiles = Array.from(tray.current!.querySelectorAll<HTMLCanvasElement>('canvas[data-effect]'));
    const targets = tiles.map(tile => ({
      ctx: tile.getContext('2d')!, effect: Number(tile.dataset.effect),
    }));
    // Keep examples legible even on a board set to white or zero brightness.
    const sample = {...state, brightness: 255, saturation: state.saturation === 0 ? 230 : state.saturation};
    const moving = targets.filter(target => !staticFront(target.effect));
    let request = 0;
    let last = performance.now();
    function draw(views: typeof targets) {
      const hits = sampleHits(tileTime.current);
      for (const {ctx, effect} of views) {
        paint(ctx, shapes, frontFrame({...sample, effect}, tileTime.current, hits), false);
      }
    }
    function animate(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        tileTime.current += Math.min(100, now - last);
        last = now;
        draw(moving);
      }
      request = requestAnimationFrame(animate);
    }
    draw(targets);
    if (playing && moving.length) request = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(request);
  });
}
