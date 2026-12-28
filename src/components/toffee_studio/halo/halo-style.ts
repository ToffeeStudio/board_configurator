// Halo Stage surfaces and interaction states.
import {css} from 'styled-components';
import {HALO} from 'src/utils/themes';

export {HALO};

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
