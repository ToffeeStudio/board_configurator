import {useLayoutEffect, useRef} from 'react';
import styled from 'styled-components';
import {useAppSelector} from 'src/store/hooks';
import {getToffeeLighting} from 'src/store/toffeeLightingSlice';
import {badgeMaterial, badgeSize, paintBadge} from 'src/utils/toffee_studio/badge-preview';
import {tabLift} from './halo-style';

// Same coordinate system as the case WebP, independent of the key canvas.
const Housing = styled.div<{$lighting: boolean}>`
  pointer-events: none;
  position: absolute;
  z-index: 11;
  ${props => !props.$lighting && tabLift}
  .socket {
    position: absolute;
    left: 68.73%;
    top: 44.98%;
    width: 2.58%;
    height: 4.45%;
    border-radius: 10%;
    box-sizing: border-box;
    background: linear-gradient(135deg, #192331, #04070d 48%, #435569);
    box-shadow: 0 1px 1px #e9f6ff88, 0 -1px 2px #0c1c2ccc;
  }
  canvas {
    position: absolute; inset: 6%;
    width: 88%; height: 88%;
    filter: drop-shadow(0 1px 1px #01040a);
  }
`;

export function BadgePreview({style, lighting}: {style: React.CSSProperties; lighting: boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const {zones, capabilities} = useAppSelector(getToffeeLighting);
  const edition = capabilities?.edition;
  const state = zones?.badge;
  const start = useRef(performance.now());
  useLayoutEffect(() => {
    if (!state) return;
    const ctx = canvas.current!.getContext('2d')!;
    let request = 0;
    let last = -Infinity;
    const draw = (now: number) => {
      if (now - last >= 1000 / 30 - 1) {
        paintBadge(ctx, edition, state, now - start.current);
        last = now;
      }
      if (state.effect > 1 && state.brightness) request = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(request);
  }, [state, edition]);
  return <Housing $lighting={lighting} style={style}>
    <div className="socket">
      <canvas ref={canvas} width={badgeSize} height={badgeSize}
        aria-label={edition ? badgeMaterial[edition] + ' badge' : 'Badge preview'} />
    </div>
  </Housing>;
}
