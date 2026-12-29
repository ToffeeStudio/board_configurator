import styled from 'styled-components';
import {useLocation} from 'wouter';
import PANES from '../../utils/pane-config';
import {useAppDispatch, useAppSelector} from 'src/store/hooks';
import {getToffeeLighting, selectLightingTab} from 'src/store/toffeeLightingSlice';
import {faChevronDown, faSliders} from '@fortawesome/free-solid-svg-icons';
import {PowerDebug} from '../toffee_studio/power-debug';
import {getSelectedKeyboardAPI} from 'src/store/devicesSlice';
import {getSelectedDefinition} from 'src/store/definitionsSlice';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {ErrorLink, ErrorsPaneConfig} from '../panes/errors';
import {DEBUG_ENABLED, FIRMWARE_PATH, MEASUREMENT_PATH} from '../../config/debug';
import {canLeaveLayout} from 'src/store/macrosSlice';
import {Badge} from '../panes/configure-panes/badge';
import {EmulatedBoardStatus, useEmulatedBoardConnected} from '../toffee_studio/emulated-board';
import {focusRing, glass, glowEdge, HALO, menuLift} from '../toffee_studio/halo/halo-style';

const LIGHTING_PATH = '/toffee-lighting';

// Halo Stage sidebar: a glass panel with the brand, the real navigation list and the board status.
const Sidebar = styled.aside`
  ${glass}
  flex-shrink: 0;
  width: 256px;
  margin: 24px 0 24px 24px;
  box-sizing: border-box;
  border-radius: 18px;
  padding: 20px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: ${HALO.text};

  /* Above the board's case overlay, which extends sideways past the main area. */
  position: relative;
  z-index: 20;

  /* Free the full width for the lighting controls in a narrow window. */
  @media (max-width: 680px) {
    &:has(+ div nav[aria-label="Lighting zones"]), &:has(+ div #trigger-controls) {
      position: absolute;
      inset: 8px 8px auto;
      width: auto;
      margin: 0;
      padding: 6px;
      flex-direction: row;
      align-items: center;
      white-space: nowrap;
      overflow-x: auto;
      > div:first-child { display: none; }
      [role="status"] { flex-direction: row; align-items: center; padding: 0 6px; }
      > nav { flex-direction: row; overflow: visible; gap: 6px; }
      > * { flex: none; }
      button { min-height: 38px; width: auto; font-size: 12px; padding: 6px 10px; gap: 6px; }
      details { display: flex; border: none; padding: 0; }
      details button, > div:last-child { margin: 0; padding: 0 8px; }
      > section[aria-label="Lighting power debug"] > div {
        position: fixed;
        inset: 78px 10px auto;
        width: auto;
        max-height: calc(100vh - 90px);
        white-space: normal;
      }
    }
  }

  /* Keep the budget visible over the preview without resizing the keyboard or controls. */
  > section[aria-label="Lighting power debug"] > div {
    ${menuLift}
    position: absolute;
    top: 70px;
    left: calc(100% + 20px);
    width: min(446px, calc(100vw - 324px));
    box-sizing: border-box;
    max-height: calc(100% - 70px);
    overflow: auto;
    background: #0c131f;
    border: 1px solid ${HALO.line};
    border-radius: 16px;
    padding: 18px 20px;
    box-shadow: 0 20px 60px #0008;
    font-size: 13px;
    line-height: 1.5;
    p { font-size: inherit; }
    progress { accent-color: ${HALO.edge}; }
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 14px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.01em;
  &::before {
    content: '';
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: linear-gradient(135deg, #fff, ${HALO.accent} 36%, ${HALO.edge});
    box-shadow: 0 0 14px ${HALO.edge}87;
  }
`;

const NavList = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  padding: 2px;
  margin: -2px;
`;

const NavItem = styled.button<{$on: boolean}>`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 8px 16px;
  box-sizing: border-box;
  border-radius: 12px;
  border: 1px solid ${HALO.line};
  background: #090a0fcc;
  color: ${HALO.text};
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
  ${focusRing}
  &:hover {
    border-color: ${HALO.ambient};
  }
  svg {
    width: 18px;
    flex: none;
  }
  ${(props) => props.$on && glowEdge}
`;

const Status = styled.div`
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 2px 4px;
  font-size: 13px;
  color: ${HALO.muted};
`;

const StatusDot = styled.span<{$on: boolean}>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${(props) => (props.$on ? '#3ee08a' : HALO.ambient)};
  box-shadow: ${(props) => (props.$on ? '0 0 8px #3ee08a' : 'none')};
`;

function BoardStatus() {
  const emulated = useEmulatedBoardConnected();
  const definition = useAppSelector(getSelectedDefinition);
  if (DEBUG_ENABLED && emulated) return <Status><EmulatedBoardStatus /></Status>;
  return (
    <Status>
      <StatusDot $on={!!definition} />
      {definition ? <Badge /> : 'No board connected'}
    </Status>
  );
}

const Developer = styled.details`
  border-top: 1px solid ${HALO.line};
  padding-top: 6px;
  summary {
    ${focusRing}
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px;
    color: ${HALO.muted};
    font-size: 13px;
    font-weight: 600;
  }
  summary::-webkit-details-marker { display: none; }
  summary:hover, &[open] summary { color: ${HALO.accent}; }
  &[open] summary svg { transform: rotate(180deg); }
  button {
    ${menuLift}
    font-size: 13px;
    min-height: 38px;
    margin-top: 4px;
  }
`;

export const UnconnectedGlobalMenu = () => {
  const [location, navigate] = useLocation();
  const dispatch = useAppDispatch();
  const keyboard = useAppSelector(getSelectedKeyboardAPI);
  const perKey = useAppSelector(state => getToffeeLighting(state).tab === 'per-key');
  const macros = useAppSelector(state => state.macros);
  const editingKey = location === LIGHTING_PATH && perKey;

  function pageButton(pane: typeof PANES[number]) {
    const active = pane.path === location && !editingKey;
    return (
      <NavItem key={pane.key} type="button" $on={active} aria-current={active ? 'page' : undefined}
        onClick={() => {
          if (pane.path !== location && !canLeaveLayout(macros)) return;
          if (pane.path === FIRMWARE_PATH) return window.location.assign(pane.path + '/');
          if (pane.path === LIGHTING_PATH && perKey) dispatch(selectLightingTab('front'));
          navigate(pane.path);
        }}>
        <FontAwesomeIcon icon={pane.icon} />
        {pane.title}
      </NavItem>
    );
  }

  return (
    <Sidebar>
      <Brand>Toffee Studio</Brand>
      <NavList aria-label="Pages">
        <ErrorLink />
        {PANES.filter(pane => pane.key !== ErrorsPaneConfig.key && pane.path !== MEASUREMENT_PATH).map(pageButton)}
        {DEBUG_ENABLED && (
          <Developer open={location === MEASUREMENT_PATH || editingKey}>
            <summary>Developer<FontAwesomeIcon icon={faChevronDown} /></summary>
            {PANES.filter(pane => pane.path === MEASUREMENT_PATH).map(pageButton)}
            <NavItem type="button" $on={editingKey} aria-current={editingKey ? 'page' : undefined}
              onClick={() => {
                if (!canLeaveLayout(macros)) return;
                dispatch(selectLightingTab('per-key'));
                if (location !== LIGHTING_PATH) navigate(LIGHTING_PATH);
              }}>
              <FontAwesomeIcon icon={faSliders} />
              Per-Key LED
            </NavItem>
          </Developer>
        )}
      </NavList>
      {DEBUG_ENABLED && location === LIGHTING_PATH && (
        <PowerDebug device={keyboard ? keyboard.getHID()._hidDevice!._device : null} />
      )}
      <BoardStatus />
    </Sidebar>
  );
};
