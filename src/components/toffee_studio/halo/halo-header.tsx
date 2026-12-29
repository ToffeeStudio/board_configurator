// Halo Stage page header: the page title and a line about it; on Lighting, the zone tabs.
import styled from 'styled-components';
import {useLocation} from 'wouter';
import PANES from 'src/utils/pane-config';
import {LightingZoneTabs} from './halo-lighting';
import {HALO} from './halo-style';

const LIGHTING_PATH = '/toffee-lighting';
const SUBTITLES: Record<string, string> = {
  '/': 'Keymap and macros',
  [LIGHTING_PATH]: '104 LEDs in three zones',
};

// One line: the subtitle gives way to the zone tabs on narrow windows.
const Header = styled.header`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding: 0 8px;
  flex-shrink: 0;
  min-height: 58px;
  color: ${HALO.text};
  > div {
    min-width: 0;
  }
  #configure-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    @media(max-width: 680px) {
      gap: 5px;
      button { font-size: 11px; padding: 5px 6px; }
    }
  }
  @media(max-width: 480px) {
    &:has(#configure-actions > div:nth-child(2)) { gap: 4px; padding: 0; }
    &:has(#configure-actions > div:nth-child(2)) h1 { font-size: 18px !important; }
  }
  > nav {
    flex-shrink: 0;
  }
  @media (max-width: 839px) {
    &:has(> nav) {
      justify-content: center;
      padding: 0;
      > div { position: absolute; clip-path: inset(50%); }
    }
  }
  @media (max-width: 680px) { h1 { font-size: 22px !important; } p { display: none; } }
  h1 {
    margin: 0;
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  p {
    margin: 4px 0 0;
    font-size: 14px;
    color: ${HALO.muted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export function HaloHeader() {
  const [location] = useLocation();
  const subtitle = SUBTITLES[location];
  const pane = PANES.find((item) => item.path === location);
  if (!pane) return null;
  return (
    <Header>
      <div>
        <h1>{pane.title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {location === '/' && <div id="configure-actions" />}
      {location === LIGHTING_PATH && <LightingZoneTabs />}
    </Header>
  );
}
