import {RefObject, useContext, useLayoutEffect, useMemo, useRef} from 'react';
import {getSelectedKeyDefinitions} from 'src/store/definitionsSlice';
import {useAppSelector} from 'src/store/hooks';
import {CSSVarObject} from 'src/utils/keyboard-rendering';
import {frontFrame, sampleHits, staticFront} from 'src/utils/toffee_studio/front-preview';
import type {LightingState} from 'src/utils/toffee_studio/hid';
import map from 'src/utils/toffee_studio/lighting-map.json';
import type {LightingZone} from 'src/store/toffeeLightingSlice';
import type {Edition} from 'src/utils/toffee_studio/edition';
import {rearPositions, staticUnderglow, underglowFrame} from 'src/utils/toffee_studio/underglow-preview';
import {paintBadge} from 'src/utils/toffee_studio/badge-preview';
import {FrontCanvas} from './front-canvas';
import {HALO} from './halo-style';

const {keyXPos, keyYPos, keyXSpacing, keyYSpacing} = CSSVarObject;
const ledAt = new Map(map.front.flatMap(({matrix}, led) =>
  matrix.map(([row, col]) => [row * 8 + col, led] as const)));

type KeyShape = {led: number; face: Path2D; tile: Path2D};

function paintBoard(ctx: CanvasRenderingContext2D, rims: CanvasRenderingContext2D,
  shapes: KeyShape[], colours: string[]) {
  const {width, height} = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  rims.clearRect(0, 0, width, height);
  ctx.lineWidth = 1.6;
  rims.lineWidth = 6.8;
  for (const {led, face} of shapes) {
    const colour = colours[led];
    if (colour === '#000000') continue;
    ctx.strokeStyle = ctx.fillStyle = rims.strokeStyle = colour;
    ctx.globalAlpha = 0.115;
    ctx.fill(face);
    ctx.globalAlpha = 0.28;
    ctx.stroke(face);
    rims.stroke(face);
  }

  // Diffuse only the light in the gaps. Both passes sample the same clean rims.
  ctx.globalAlpha = 0.49;
  ctx.filter = 'blur(2.8px)';
  ctx.drawImage(rims.canvas, 0, 0);
  ctx.globalAlpha = 0.56;
  ctx.filter = 'blur(8px)';
  ctx.drawImage(rims.canvas, 0, 0);
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
}

function paintTile(ctx: CanvasRenderingContext2D, shapes: KeyShape[], colours: string[]) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const {led, tile} of shapes) {
    ctx.fillStyle = colours[led] === '#000000' ? HALO.track : colours[led];
    ctx.fill(tile);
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
export function useFrontBoard(state: LightingState | undefined) {
  const board = useContext(FrontCanvas)?.[0];
  const shapes = useKeyShapes();
  const start = useRef(performance.now());
  const rims = useMemo(() => document.createElement('canvas').getContext('2d')!, []);
  useLayoutEffect(() => {
    if (!board || !state) return;
    if (rims.canvas.width !== board.width || rims.canvas.height !== board.height) {
      rims.canvas.width = board.width;
      rims.canvas.height = board.height;
    }
    const ctx = board.getContext('2d')!;
    const active = state;
    const moving = active.brightness > 0 && !staticFront(active.effect);
    let request = 0;
    let last = -Infinity;
    function draw(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        const ms = Math.floor(now - start.current) + 1080;
        paintBoard(ctx, rims, shapes, frontFrame(active, ms, sampleHits(ms)));
        last = now;
      }
      if (moving) request = requestAnimationFrame(draw);
    }
    draw(performance.now());
    return () => cancelAnimationFrame(request);
  }, [board, rims, shapes, state]);
}

const outline = rearPositions.map(([x, y]) => [31 + 178 * (x - 10) / 230, 27 + 78 * (y - 8) / 182]);

function paintRear(ctx: CanvasRenderingContext2D, shapes: KeyShape[], colours: string[]) {
  ctx.clearRect(0, 0, 240, 132);
  ctx.save();
  ctx.fillStyle = '#131f31';
  ctx.fillRect(31, 27, 178, 78);
  ctx.translate(37, 33);
  ctx.scale(166 / 320, 66 / 100);
  ctx.fillStyle = '#3d4e67';
  for (const {tile} of shapes) ctx.fill(tile);
  ctx.restore();
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  outline.forEach(([x, y], i) => {
    const next = (i + 1) % outline.length;
    const [u, v] = outline[next];
    const gradient = ctx.createLinearGradient(x, y, u, v);
    gradient.addColorStop(0, colours[i]);
    gradient.addColorStop(1, colours[next]);
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.filter = 'blur(7px)';
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
}

export function useEffectThumbnails(tray: RefObject<HTMLDivElement>, zone: LightingZone, state: LightingState,
  edition: Edition | undefined, playing: boolean) {
  const shapes = useKeyShapes();
  const tileTime = useRef(0);
  useLayoutEffect(() => {
    const tiles = Array.from(tray.current!.querySelectorAll<HTMLCanvasElement>('canvas[data-effect]'));
    const targets = tiles.map(tile => ({
      ctx: tile.getContext('2d')!, effect: Number(tile.dataset.effect),
    }));
    // Keep examples legible even on a board set to white or zero brightness.
    const sample = {...state, brightness: 255, saturation: state.saturation === 0 ? 230 : state.saturation};
    const moving = targets.filter(({effect}) => zone === 'front' ? !staticFront(effect) :
      zone === 'badge' ? effect > 1 : !staticUnderglow({...sample, effect}));
    let request = 0;
    let last = performance.now();
    function draw(views: typeof targets) {
      const ms = tileTime.current + 1080;
      for (const {ctx, effect} of views) {
        const config = {...sample, effect};
        if (zone === 'front') paintTile(ctx, shapes, frontFrame(config, ms, sampleHits(ms)));
        if (zone === 'rear') {
          const phase = [2850, 1920, 950, 460, 4100, 7500, 6000][effect - 12] ?? 1080;
          paintRear(ctx, shapes, underglowFrame(config, tileTime.current + phase));
        }
        if (zone === 'badge') {
          const period = 4000 - Math.floor(state.speed * 3500 / 255);
          const phase = [0, 0, period * .23, period * .49, period * .68, 53][effect];
          paintBadge(ctx, edition, {...state, brightness: 205, effect}, tileTime.current + phase);
        }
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
