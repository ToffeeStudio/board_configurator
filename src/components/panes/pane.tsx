import styled, {css} from 'styled-components';
import {tabLift} from '../toffee_studio/halo/halo-style';

export const Pane = styled.div`
  background: var(--gradient);
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: var(--gradient);
  ${tabLift}
`;

export const CenterPane = styled(Pane)`
  overflow: auto;
  display: block;
`;

// One reserved tray height keeps the board anchored across pages and zones.
export const boardTray = css`
  --tile-row: clamp(54px, calc(50vh - 330px), 74px);
  flex: 0 1 326px;
  min-height: 0;
  height: auto;
  @media (min-width: 1278px) {
    flex-basis: calc(160px + 2 * var(--tile-row));
  }
  @media (max-width: 839px) {
    flex-basis: 440px;
  }
  box-sizing: border-box;
`;

export const ConfigureBasePane = styled(Pane)`
  ${boardTray}
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  background: transparent;
  pointer-events: none;
  z-index: 3;
`;
