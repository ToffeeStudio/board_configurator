import {FC, useContext} from 'react';
import {FrontCanvas} from '../toffee_studio/halo/front-canvas';
import styled from 'styled-components';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faLightbulb} from '@fortawesome/free-solid-svg-icons';
import {Pane} from './pane';
import {HaloLightingControls} from '../toffee_studio/halo/halo-lighting';

// This is the title that will appear in the tooltip for the tab icon.
export const Title = 'Lighting';

// This is the icon that will be used for the tab.
export const Icon: FC = () => <FontAwesomeIcon icon={faLightbulb} />;

// The board shows above this pane (see two-string/canvas-router.tsx); the zone tabs are in the page
// header. The control bar sits at the bottom.
const LightingPane = styled(Pane)<{$front: boolean}>`
  background: transparent;
  overflow: auto;
  gap: 12px;
  padding-bottom: 4px;
  ${props => props.$front && `
    flex: 0 1 auto;
    min-height: 0;
    height: auto;
    > * { flex-shrink: 0; }
  `}
  > section:last-child {
    margin-top: auto;
  }
`;

export const ToffeeLighting: FC = () => {
  const front = useContext(FrontCanvas) !== null;
  return (
    <LightingPane $front={front}>
      <HaloLightingControls />
    </LightingPane>
  );
};

// We also need to export the main component under a `component` alias for the pane config.
export const component = ToffeeLighting;
