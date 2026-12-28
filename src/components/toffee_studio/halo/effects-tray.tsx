import {useEffect, useRef, useState} from 'react';
import {FontAwesomeIcon as Icon} from '@fortawesome/react-fontawesome';
import {
  faCheck, faChevronLeft, faChevronRight, faMagnifyingGlass, faPause, faPlay, faTableCellsLarge, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import styled from 'styled-components';
import {useSize} from 'src/utils/use-size';
import type {LightingZone} from 'src/store/toffeeLightingSlice';
import {badgeSize} from 'src/utils/toffee_studio/badge-preview';
import {FRONT_EFFECTS, REAR_EFFECTS, QMK_UNDERGLOW, BADGE_EFFECTS} from 'src/utils/toffee_studio/lighting-effects';
import {reactiveFront} from 'src/utils/toffee_studio/front-preview';
import type {LightingCapabilities, LightingState} from 'src/utils/toffee_studio/hid';
import {eyebrow, focusRing, HALO, pickerLift} from './halo-style';
import {useEffectThumbnails} from './use-front-preview';

// Gallery order is independent of firmware IDs. Keep the complete supported
// list available even if an effect hasn't been featured or categorised.
const featured = [4, 31, 8, 2, 32, 23, 20, 1, 28, 7, 16, 18, 27, 37, 22, 30, 41, 6, 25, 36, 9, 12, 21, 17];
const order = [...new Set([...featured, ...FRONT_EFFECTS.map(e => e.value)])];
const frontFamilies: Record<string, number[]> = {
  'Basics': [0, 1, 2, 9],
  'Gradients': [6, 7],
  'Cycle': [3, 4, 5, 17, 18, 19, 20],
  'Bands & shapes': [10, 11, 12, 13, 14, 15],
  'Beacons': [8, 16, 21, 22],
  'Hue': [25, 26, 27],
  'Rain & pixels': [23, 24, 28, 29, 30, 32],
  'Reactive': [31, 33, 34, 35, 36, 37, 38, 39, 40],
  'Splash': [41, 42, 43, 44],
};

const rearEffects = [...REAR_EFFECTS, ...QMK_UNDERGLOW];
const labels = {front: FRONT_EFFECTS, badge: BADGE_EFFECTS, rear: rearEffects};
const titles = {front: 'Front', badge: 'Badge', rear: 'Underglow'};
const sizes = {front: [320, 100], rear: [240, 132], badge: [badgeSize, badgeSize]};
const rearFamilies: Record<string, number[]> = {};
for (const {label, value} of QMK_UNDERGLOW) {
  const name = label.replace(/ [0-9]+$/, '');
  (rearFamilies[name] ??= []).push(value);
}
const rearOrder = [...new Set([19, 25, 41, 51, 34, ...QMK_UNDERGLOW.map(e => e.value)])];

const Tray = styled.div`
  container-type: inline-size;
  display: grid;
  gap: 12px;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  button, input, select {
    font: inherit;
    color: inherit;
    border: 1px solid ${HALO.tone}33;
    background: ${HALO.entry}a8;
    border-radius: 10px;
    cursor: pointer;
    ${focusRing}
  }
  button {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: 7px;
    transition: background 150ms, border-color 150ms;
    &:disabled { opacity: 0.35; cursor: default; }
    &:enabled:hover { border-color: ${HALO.accent}; background: ${HALO.selected}; }
  }
  button.round {
    width: 32px;
    height: 32px;
    flex: none;
    padding: 0;
    border-radius: 50%;
    color: ${HALO.accent};
    background: rgba(255, 255, 255, 0.04);
  }
  button.link { color: ${HALO.accent}; background: none; border: none; padding: 4px; }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .push { margin-left: auto; }
  .compact { min-height: 28px; gap: 6px; }
  .compact button.round { width: 28px; height: 28px; }
  .eyebrow { ${eyebrow} }
  .heading { font-size: 20px; font-weight: 700; letter-spacing: -0.03em; }
  .search { position: relative; flex: 1 1 145px; max-width: 265px; }
  .search svg { position: absolute; left: 14px; top: 12px; color: ${HALO.muted}; }
  input, select { height: 38px; padding: 0 10px; color-scheme: dark; }
  input { width: 100%; padding-left: 36px; cursor: text; box-sizing: border-box; }
  input::placeholder { color: ${HALO.muted}; }
  select { min-width: 150px; ${pickerLift} }
  .footer {
    border-top: 1px solid ${HALO.tone}1f;
    margin: 2px -22px -4px;
    padding: 10px 22px 0;
    font-size: 13px;
    color: ${HALO.muted};
  }
  .range {
    min-width: 10ch;
    text-align: center;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .empty { grid-column: 1 / -1; grid-row: 1 / 3; place-self: center; }
  .preview {
    flex: 1 1 145px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    flex-wrap: wrap;
    gap: 2px 8px;
  }
  .sample { font-size: 12px; color: ${HALO.muted}; font-weight: 500; }
  @container (max-width: 540px) {
    .preview { order: -1; flex-basis: 100%; }
    .heading { flex-basis: 100%; }
    select { min-width: 0; width: 120px; }
    .search { max-width: none; }
  }
`;

const Tiles = styled.div<{$expanded: boolean; $columns: number}>`
  display: grid;
  gap: ${p => p.$expanded ? 10 : 7}px;
  grid-template-columns: repeat(${p => p.$columns}, minmax(0, 1fr));
  grid-template-rows: ${p => p.$expanded ? 'repeat(2, var(--tile-row, 74px))' : '50px'};
  button {
    position: relative;
    min-width: 0;
    flex-direction: column;
    gap: 7px;
    padding: 4px;
    border-radius: ${p => p.$expanded ? 13 : 8}px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.18;
    color: ${HALO.text};
    background: linear-gradient(145deg, #ffffff09, ${HALO.entry}a8);
    &[aria-pressed=true] {
      border-color: ${HALO.accent};
      background: linear-gradient(145deg, ${HALO.tone}2e, ${HALO.edge}14);
      box-shadow: 0 0 12px ${HALO.edge}1f;
      color: white;
    }
  }
  @media (max-height: 804px) {
    button { gap: 3px; font-size: 11px; }
    button canvas { max-height: 22px; width: auto; max-width: 100%; }
  }
  canvas { display: block; width: 100%; max-width: 104px; filter: drop-shadow(0 0 6px ${HALO.accent}1c); }
  canvas[data-zone=badge] {width: auto; max-width: 100%; height: 34px;}
  canvas[data-zone=rear] {width: auto; max-width: 100%; height: 39px;}
  .tick {
    position: absolute;
    right: 5px;
    top: 5px;
    background: ${HALO.accent};
    color: ${HALO.onAccent};
    width: 16px;
    height: 16px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 10px;
  }
`;

type Props = {
  state: LightingState;
  zone: LightingZone;
  capabilities: LightingCapabilities;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  apply: (effect: number) => void;
};

const searchable = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function EffectsTray({state, zone, capabilities, expanded, setExpanded, apply}: Props) {
  const tray = useRef<HTMLDivElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState('');
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const size = useSize(tray);
  const effect = state.effect;
  const name = titles[zone];
  const effects = labels[zone];
  const [width, height] = sizes[zone];
  const qmk = zone === 'rear' && capabilities.qmkUnderglow;
  const supported = zone === 'front' ? order.filter(id => id < capabilities.frontEffects) :
    zone === 'badge' ? [4, 3, 2, 5, 1, 0] : qmk ? rearOrder : REAR_EFFECTS.map(e => e.value);
  const families: Record<string, number[]> = zone === 'front' ? frontFamilies : qmk ? rearFamilies : {};
  const count = supported.length;
  const results = supported.filter(id => (!family || families[family].includes(id))
    && searchable(effects[id].label).includes(searchable(query)));
  const columns = size ? Math.min(6, Math.max(2, Math.floor((size.width + 10) / 151))) : 6;
  const perPage = columns * 2;
  const start = Math.floor(position / perPage) * perPage;
  const end = Math.min(start + perPage, results.length);
  // Don't rearrange the other shortcuts under the pointer during selection.
  const initial = useRef(state.effect);
  const first = supported.includes(initial.current) || initial.current === effect ? initial.current : supported[0];
  const shortcuts = [first, ...supported.filter(id => id !== first)].slice(0, zone === 'badge' ? 6 : 5);
  if (!shortcuts.includes(effect)) shortcuts[shortcuts.length - 1] = effect;
  const visible = expanded ? results.slice(start, end) : shortcuts;

  useEffectThumbnails(tray, zone, state, capabilities.edition, playing);

  function open() {
    setQuery('');
    setFamily('');
    setPosition(Math.max(0, supported.indexOf(effect)));
    setExpanded(true);
  }

  function close() {
    setExpanded(false);
    requestAnimationFrame(() => expandButton.current?.focus({preventScroll: true}));
  }

  useEffect(() => {
    if (!expanded) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        // The open native picker handles Escape before the gallery does.
        if (event.target instanceof HTMLOptionElement) return;
        event.preventDefault();
        close();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const label = effects[effect].label;
  const pauseLabel = playing ? 'Pause thumbnails' : 'Play thumbnails';
  const pause = (
    <button type="button" className="round" aria-label={pauseLabel} title={pauseLabel}
      onClick={() => setPlaying(!playing)}>
      <Icon icon={playing ? faPause : faPlay} />
    </button>
  );
  const previous = (Math.max(0, supported.indexOf(effect)) + count - 1) % count;
  const next = (supported.indexOf(effect) + 1) % count;
  return (
    <Tray ref={tray}>
      {expanded ? (
        <div className="row">
          <span className="heading">{name} effects</span>
          <label className="search push">
            <Icon icon={faMagnifyingGlass} />
            <input type="search" aria-label={`Search ${name.toLowerCase()} effects`} autoFocus
              placeholder={`Search ${count} effects`} value={query}
              onChange={event => {setQuery(event.target.value); setPosition(0);}} />
          </label>
          {Object.keys(families).length > 0 && <select aria-label="Effect family" value={family}
            onChange={event => {setFamily(event.target.value); setPosition(0);}}>
            <option value="">All effects</option>
            {Object.entries(families).filter(([, ids]) => ids.some(id => supported.includes(id)))
              .map(([name]) => <option key={name}>{name}</option>)}
          </select>}
          {pause}
          <button type="button" className="round" aria-label="Close gallery" onClick={close}>
            <Icon icon={faXmark} />
          </button>
        </div>
      ) : (
        <div className="row compact">
          <span className="eyebrow">{name} effect</span>
          <button type="button" className="link push" ref={expandButton} onClick={open}>
            <Icon icon={faTableCellsLarge} /> Expand gallery
          </button>
        </div>
      )}
      <Tiles $expanded={expanded} $columns={expanded ? columns : visible.length}
        role="group" aria-label={name + " effect"}>
        {visible.map(id => (
          <button type="button" key={id} aria-pressed={id === effect} aria-label={effects[id].label}
            title={effects[id].label} onClick={() => {
              if (expanded) setPosition(results.indexOf(id));
              if (id !== effect) apply(id);
            }}>
            <canvas width={width} height={height} data-zone={zone} data-effect={id} aria-hidden="true" />
            {expanded && <span>{effects[id].label}</span>}
            {expanded && id === effect && <span className="tick"><Icon icon={faCheck} /></span>}
          </button>
        ))}
        {!visible.length && (
          <div className="empty">
            No matching effects. <button type="button" className="link"
              onClick={() => {setQuery(''); setFamily(''); setPosition(0);}}>Clear filters</button>
          </div>
        )}
      </Tiles>
      {expanded ? (
        <div className="row footer">
          <button type="button" aria-label="Previous page" className="round" disabled={start === 0}
            onClick={() => setPosition(start - perPage)}><Icon icon={faChevronLeft} /></button>
          <span className="range" aria-live="polite">
            {results.length ? `${start + 1}–${end} of ${results.length}` : '0 results'}
          </span>
          <button type="button" aria-label="Next page" className="round" disabled={end >= results.length}
            onClick={() => setPosition(end)}><Icon icon={faChevronRight} /></button>
          <span className="preview" aria-live="polite">
            <span className="eyebrow">Selected</span>{label}
            {(zone === 'front' && reactiveFront(effect) || zone === 'badge' && effect === 5) && <span className="sample">Sample keystrokes</span>}
            {effect !== 0 && state.brightness === 0 && <span className="sample">Brightness is zero</span>}
            {effect !== 0 && state.saturation === 0 && zone === 'front' && <span className="sample">White hides hue changes</span>}
          </span>
          <button type="button" className="link push" onClick={close}>Done</button>
        </div>
      ) : (
        <div className="row">
          <strong aria-live="polite">{label}</strong>
          <div className="push">{pause}</div>
          <button type="button" className="round" aria-label="Previous effect"
            onClick={() => apply(supported[previous])}><Icon icon={faChevronLeft} /></button>
          <button type="button" className="round" aria-label="Next effect"
            onClick={() => apply(supported[next])}><Icon icon={faChevronRight} /></button>
        </div>
      )}
    </Tray>
  );
}
