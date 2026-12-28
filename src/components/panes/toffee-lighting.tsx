import {DEBUG_ENABLED} from '../../config/debug';
import {PortBudgetControl} from '../../features/usb-power/PortBudgetControl';
import {FC} from 'react';
import styled from 'styled-components';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faLightbulb} from '@fortawesome/free-solid-svg-icons';
import {Pane} from './pane';
import {HaloLightingControls} from '../toffee_studio/halo/halo-lighting';

// This is the title that will appear in the tooltip for the tab icon.
export const Title = 'Lighting';

// This is the icon that will be used for the tab.
export const Icon: FC = () => <FontAwesomeIcon icon={faLightbulb} />;

// Reserve the same space for every zone, even when an effect hides the colour picker.
// The tray grows within this space. On short screens only the controls scroll.
const LightingPane = styled(Pane)`
  background: transparent;
  --tile-row: clamp(54px, calc(50vh - 330px), 74px);
  flex: 0 1 326px;
  min-height: 0;
  height: auto;
  padding-bottom: 4px;
  overflow: auto;
  z-index: 3;
  > section { flex-shrink: 0; margin-top: auto; }
  @media (min-width: 1278px) {
    flex-basis: calc(160px + 2 * var(--tile-row));
  }
  @media (max-width: 839px) {
    flex-basis: 440px;
  }
`;

export const ToffeeLighting: FC = () => (
  <LightingPane>
    {DEBUG_ENABLED && <PortBudgetControl />}
    <HaloLightingControls />
  </LightingPane>
);

// We also need to export the main component under a `component` alias for the pane config.
export const component = ToffeeLighting;
