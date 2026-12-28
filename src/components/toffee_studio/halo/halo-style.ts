// Halo Stage surfaces and interaction states.
import {css, keyframes} from 'styled-components';
import {HALO} from 'src/utils/themes';

export {HALO};

// Soft lift, shared by the tray, in-page tabs and menus.
export const lift = {
  easing: 'cubic-bezier(0.18, 0.78, 0.18, 1)',
  gallery: 260,
  tab: 170,
  menu: 150,
};

const rise = keyframes`
  from { opacity: 0; transform: translateY(var(--lift-distance)); }
  to { opacity: 1; transform: translateY(0); }
`;

export const tabLift = css`
  @media (prefers-reduced-motion: no-preference) {
    --lift-distance: 9px;
    animation: ${rise} ${lift.tab}ms ${lift.easing};
  }
`;

export const menuLift = css`
  @media (prefers-reduced-motion: no-preference) {
    --lift-distance: 6px;
    animation: ${rise} ${lift.menu}ms ${lift.easing};
  }
`;

// Keep native selection, focus and keyboard navigation, including type-ahead.
export const pickerLift = css`
  @supports (appearance: base-select) {
    &, &::picker(select) { appearance: base-select; }
    align-items: center;
    &::picker(select) {
      ${menuLift}
      margin-block: 6px;
      padding: 5px;
      border: 1px solid ${HALO.tone}4a;
      border-radius: 13px;
      color: ${HALO.text};
      background: #101722;
      box-shadow: 0 15px 44px #0009;
      max-height: min(320px, 40vh);
    }
    option { min-height: 29px; box-sizing: border-box; padding: 5px 9px; border-radius: 7px; }
    option:checked, option:hover, option:focus-visible {
      background: ${HALO.accent}17;
      color: ${HALO.accent};
    }
  }
`;

export const glass = css`
  background: ${HALO.surface}80;
  -webkit-backdrop-filter: blur(20px) saturate(130%);
  backdrop-filter: blur(20px) saturate(130%);
  border: 1px solid ${HALO.tone}2b;
  box-shadow: inset 0 1px 0 #ffffff0e, 0 24px 60px #0005;
`;

export const glowEdge = css`
  color: #fff;
  border-color: transparent;
  background: linear-gradient(${HALO.selected}, #0c1017) padding-box,
    linear-gradient(95deg, ${HALO.edge}, ${HALO.accent}) border-box;
  box-shadow: 0 0 22px ${HALO.edge}3d;
`;

export const eyebrow = css`
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${HALO.label};
`;

export const focusRing = css`
  &:focus-visible {
    outline: 2px solid ${HALO.accent};
    outline-offset: 2px;
  }
`;
