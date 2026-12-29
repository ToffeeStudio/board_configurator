import styled, {css} from 'styled-components';
import {HALO, focusRing, glass, menuLift} from '../../toffee_studio/halo/halo-style';

export const controls = css`
  color: ${HALO.text};
  font-size: 13px;
  line-height: 1.35;
  *, & { box-sizing: border-box; }
  button, input, select, textarea {
    ${focusRing}
    font: inherit;
    font-weight: 500;
    color: inherit;
    background: #111b29;
    border: 1px solid #334861;
    border-radius: 9px;
    min-height: 34px;
    padding: 6px 12px;
  }
  button {
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    transition: border-color .16s, background .16s, color .16s;
    white-space: nowrap;
    svg { margin-right: 6px; }
    &:disabled { opacity: .45; cursor: default; }
    &:enabled:hover, &[aria-pressed=true] { border-color: ${HALO.accent}; background: #1b3046; }
    &.quiet { color: ${HALO.muted}; background: transparent; border-color: transparent; padding: 4px 6px; }
    &.quiet svg { margin-right: 0; }
    &.primary { color: #102135; background: ${HALO.accent}; border-color: ${HALO.accent}; }
    &.primary:hover:enabled { background: #e2f4ff; }
    &.record, &.danger { color: #ffc0ca; border-color: #874356; background: #2b1b28; }
    &.record:hover:enabled, &.record[aria-pressed=true], &.danger:hover:enabled { background: #652a39; }
    &.record svg { color: #ff7889; font-size: 10px; }
  }
  small { color: ${HALO.muted}; font-size: 12px; }
  [role=alert] { color: #ffa9b7; }
  kbd {
    font: inherit;
    font-weight: 600;
    display: inline-block;
    background: linear-gradient(#26394f,#172437);
    color: #d9edff;
    border: 1px solid #41617e;
    border-radius: 6px;
    padding: 4px 8px;
    box-shadow: 0 2px 2px #0005;
  }
`;

export const HeaderActions = styled.div`
  ${controls}
  display: flex; gap: 8px; align-items: center; pointer-events: auto;
  @media(max-width: 680px) { gap: 4px; button { padding: 4px 8px; } }
`;

export const TriggerBar = styled.div`
  ${controls}
  ${menuLift}
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  .name { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .name input {
    min-width: 0;
    font-size: 17px;
    font-weight: 650;
    width: clamp(120px, 16vw, 256px);
    max-width: 100%;
    background: transparent;
    border-color: transparent;
    text-overflow: ellipsis;
    padding: 5px;
    &:hover, &:focus { border-color: #35506b; }
  }
  .hint { text-align: right; }
  .hint b { margin-right: 10px; }
  .hint span { color: ${HALO.accent}; font-weight: 500; }
  .hint small { display: block; margin-top: 3px; }
  @media(max-width: 820px) { .name input {font-size: 14px;} }
  @media(max-width: 540px) {
    flex-direction: column; gap: 2px;
    .name input { width: 190px; }
    .hint { text-align: center; font-size: 12px; }
    .hint small { font-size: 11px; }
  }
`;

export const Editor = styled.section`
  ${controls}
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  .library { min-width: 0; }
  @media(max-width: 540px) {
    .library { flex-wrap: wrap; }
    .library .saved { flex: 1 1 100%; }
    .library > button:last-child { margin-left: auto; }
  }
  .library, .saved, .tools, .flow, .step, .actions, .buttons { display: flex; align-items: center; }
  .library, .saved, .tools, .buttons { gap: 9px; }
  .saved { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: thin; }
  .saved button {
    display: flex; align-items: center; gap: 10px;
    flex: 0 0 clamp(151px, 18vw, 228px);
    text-align: left; padding: 6px 10px;
    background: #0d1522;
    border-radius: 12px;
    span { min-width: 0; }
    strong, small { display: block; overflow: hidden; text-overflow: ellipsis; }
    small { margin-top: 2px; font-size: 11px; font-weight: 400; }
    svg { color: ${HALO.accent}; background: #223346; padding: 8px; border-radius: 8px; margin: 0; }
    &:nth-child(3n+2) svg { color: #88e3dc; background: #153136; }
    &:nth-child(3n+3) svg { color: #efc68b; background: #30251d; }
  }
  .actions {
    ${glass}
    min-width: 0; flex-direction: column; align-items: stretch;
    border-radius: 18px;
    padding: 12px 16px 8px;
  }
  .tools, .buttons { flex-wrap: wrap; }
  .tools strong { font-size: 17px; letter-spacing: -.02em; }
  .tools small { padding-left: 10px; border-left: 1px solid #334861; margin-right: auto; }
  .tools label { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #c5d4e3; cursor: pointer; }
  input[type=checkbox] {
    appearance: none; width: 31px; min-height: 18px; padding: 2px; margin: 0;
    border: none; background: #48566a; cursor: pointer;
    &::before { content: ''; display: block; width: 14px; height: 14px; background: #0e1929; border-radius: 50%; transition: transform .15s; }
    &:checked { background: ${HALO.accent}; }
    &:checked::before { transform: translateX(13px); }
    &:disabled { opacity: .5; }
  }
  .flow {
    overflow-x: auto;
    padding: 14px 2px 6px; min-height: 98px;
    scrollbar-width: thin; scrollbar-color: #435c75 transparent;
  }
  .step {
    position: relative; flex: 1 0 133px; max-width: 230px; min-width: max-content;
    .tile {
      width: 100%; height: 74px; padding: 10px 14px;
      display: grid; justify-items: center; align-content: center; gap: 7px;
      color: #dcecff; border-radius: 12px; background: #111b29;
      &.delay { border-style: dashed; background: #0b111c; color: #accee8; }
      &[aria-current=true] { box-shadow: 0 0 16px #72baff42; border-color: #b8dfff; background: #1c3750; }
      small { font-size: 11px; font-weight: 400; }
      .text { max-width: 160px; text-overflow: ellipsis; overflow: hidden; }
    }
    .remove {
      position: absolute; z-index: 2; top: -9px; right: -7px;
      padding: 0; width: 22px; height: 22px; min-height: 0;
      background: #af3e51; color: white; border: 1px solid #ff9cab; border-radius: 50%;
      font-size: 17px; line-height: 18px; opacity: 0; transform: scale(.7);
      transition: transform .16s, opacity .16s;
      &:hover { background: #d54e62; border-color: #ffc9d0; }
    }
    &:hover .remove, &:focus-within .remove { opacity: 1; transform: none; }
  }
  .gap {
    position: relative;
    flex: 0 0 22px; transition: flex-basis .18s cubic-bezier(.18,.78,.18,1);
    padding: 0; border: none; height: 64px; background: none !important;
    &::before { content: ''; position: absolute; top: 50%; left: 0; right: 0; height: 1px; background: #38506b; }
    span {
      display: inline-block; position: relative; opacity: 0; transform: scale(.6);
      background: #203b55; border: 1px solid #7397b7; color: #c5e5ff;
      border-radius: 50%; font-size: 15px; width: 22px; line-height: 20px;
      transition: opacity .15s, transform .18s;
    }
    &:hover, &:focus-visible, &:last-child { flex-basis: 40px; span { opacity: 1; transform: none; } }
  }
  @media (hover: none) {
    .gap { flex-basis: 36px; span { opacity: 1; transform: none; } }
    .step .remove { opacity: 1; transform: none; }
  }
  .empty {
    display: flex; align-items: center; justify-content: center; gap: 16px;
    width: 100%; min-height: 74px; border-radius: 12px; border: 1px dashed #334861;
    padding: 12px; color: ${HALO.muted}; font-size: 13px;
  }
  .feedback { min-height: 16px; text-align: right; }
  @media(max-width: 1050px) {
    .buttons { gap: 4px; }
    .buttons button.quiet { padding: 4px; }
    .tools { gap: 6px; }
    .actions { padding: 10px; }
    .tools button, .library > button { padding: 5px 8px; }
  }
`;

export const Sheet = styled.dialog`
  ${controls}
  ${menuLift}
  color-scheme: dark;
  background: #0d1420;
  padding: 22px;
  width: min(440px, 94vw);
  max-height: 85vh;
  border: 1px solid #3b5270;
  border-radius: 18px;
  box-shadow: 0 24px 80px #0009;
  pointer-events: auto;
  &::backdrop { background: #02050bb5; backdrop-filter: blur(4px); }
  h2 { font-size: 19px; margin: 0 0 16px; }
  p { font-size: 13px; line-height: 1.55; color: #b1c1d1; }
  label { display: grid; gap: 6px; margin-top: 12px; }
  input, select, textarea { min-width: 0; width: 100%; }
  textarea { resize: vertical; }
  footer, .options { display: flex; flex-wrap: wrap; gap: 6px; }
  footer { margin-top: 20px; justify-content: flex-end; }
  table { width: 100%; text-align: left; border-collapse: collapse; }
  td, th { border-bottom: 1px solid #243248; padding: 7px; }
  tr[aria-current=true] { color: #bfe5ff; background: #192b42; }
`;
