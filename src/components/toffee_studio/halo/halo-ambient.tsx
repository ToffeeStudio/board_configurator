// The Halo Stage background: soft light in the configurator's theme colour. The underglow area
// glows from below, the top is washed lightly and the badge corner glints. It does not follow the
// board's lighting; Ethan asked for one fixed colour (2 Nov). Display only.
import type {CSSProperties} from 'react';
import styled from 'styled-components';
import {useAppSelector} from 'src/store/hooks';
import {getSelectedTheme} from 'src/store/settingsSlice';
import {themeColour} from 'src/utils/color-math';

const BLOBS: {zone: string; opacity: number; place: CSSProperties}[] = [
  {zone: 'rear', opacity: 0.3, place: {left: '22%', right: '6%', bottom: '-22%', height: '62%'}},
  {zone: 'front', opacity: 0.15, place: {left: '30%', right: '18%', top: '-30%', height: '46%'}},
  {zone: 'badge', opacity: 0.12, place: {right: '-8%', top: '-12%', width: '26%', height: '34%'}},
];

const Layer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background: #050308;
`;

const Blob = styled.div`
  position: absolute;
  border-radius: 50%;
  filter: blur(110px);
`;

export function HaloAmbient() {
  const colour = themeColour(useAppSelector(getSelectedTheme));
  return (
    <Layer aria-hidden="true" data-testid="halo-ambient">
      {BLOBS.map(({zone, opacity, place}) => (
        <Blob key={zone} data-zone={zone} style={{...place, opacity, backgroundColor: colour}} />
      ))}
    </Layer>
  );
}
