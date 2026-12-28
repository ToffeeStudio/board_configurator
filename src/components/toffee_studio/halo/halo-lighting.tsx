// Halo Stage lighting controls: zone tabs for the page header, and one glass control bar with the
// zone's effect chips, brightness and speed sliders and a hue/saturation picker.
import {CSSProperties, useEffect, useLayoutEffect, useRef, useState} from 'react';
import styled from 'styled-components';
import {createPortal} from 'react-dom';
import {useAppDispatch, useAppSelector} from 'src/store/hooks';
import {getSelectedKeyboardAPI} from 'src/store/devicesSlice';
import {getSelectedTheme} from 'src/store/settingsSlice';
import {
  getToffeeLighting, LightingZone, loadToffeeLighting, selectLightingTab, updateLightingZone,
} from 'src/store/toffeeLightingSlice';
import {DEBUG_ENABLED} from 'src/config/debug';
import type {KeyboardAPI} from 'src/utils/keyboard-api';
import {BADGE_EFFECTS, REAR_EFFECTS, QMK_UNDERGLOW} from 'src/utils/toffee_studio/lighting-effects';
import {themeColour} from 'src/utils/color-math';
import {useFrontBoard} from './use-front-preview';
import {FrontEffectsTray} from './front-effects-tray';
import {FrontLedMenu} from '../front-led-menu';
import {colourName, HueSatPicker} from './hue-sat-picker';
import {eyebrow, focusRing, glass, glowEdge, HALO, lift, pickerLift, tabLift} from './halo-style';

const TABS: {id: LightingZone; label: string}[] = [
  {id: 'rear', label: 'Underglow'},
  {id: 'front', label: 'Front Lighting'},
  {id: 'badge', label: 'Badge'},
];
// Accessible names keep the original menus' wording ("Underglow brightness", "Front effect", ...).
const NAMES: Record<LightingZone, string> = {rear: 'Underglow', front: 'Front', badge: 'Badge'};

const Tabs = styled.nav`
  display: flex;
  gap: 24px;
  @media (max-width: 960px) { gap: 10px; button { font-size: 13px; } }
  @media (max-width: 360px) { gap: 6px; button { gap: 4px; font-size: 12px; } }
  position: relative;
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: var(--tab-left);
    width: var(--tab-width);
    height: 2px;
    border-radius: 2px;
    background: var(--glow);
    box-shadow: 0 0 10px ${HALO.edge}, 0 0 3px ${HALO.edge};
    @media (prefers-reduced-motion: no-preference) {
      transition: left ${lift.tab}ms ${lift.easing}, width ${lift.tab}ms ${lift.easing};
    }
  }
`;

const Tab = styled.button<{$on: boolean}>`
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 44px;
  padding: 8px 4px 12px;
  border: 0;
  background: none;
  color: ${(props) => (props.$on ? '#fff' : 'rgba(255, 255, 255, 0.55)')};
  font-size: 16px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: color ${lift.tab}ms;
  ${focusRing}
  &:hover {
    color: #fff;
  }
`;

const Dot = styled.span`
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: ${HALO.tone};
  box-shadow: 0 0 9px ${HALO.edge};
`;

/** Zone tabs; they sit in the page header on the Lighting page. They glow in the theme colour. */
export function LightingZoneTabs() {
  const dispatch = useAppDispatch();
  const {tab} = useAppSelector(getToffeeLighting);
  const colour = themeColour(useAppSelector(getSelectedTheme));
  const tabs = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = tabs.current!;
    if (tab === 'per-key') {
      nav.style.setProperty('--tab-width', '0px');
      return;
    }
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]')!;
    function align() {
      nav.style.setProperty('--tab-left', active.offsetLeft + 'px');
      nav.style.setProperty('--tab-width', active.offsetWidth + 'px');
    }
    align();
    const resize = new ResizeObserver(align);
    resize.observe(nav);
    return () => resize.disconnect();
  }, [tab]);
  return (
    <Tabs ref={tabs} aria-label="Lighting zones" style={{'--glow': colour} as CSSProperties}>
      {TABS.map((item) => (
        <Tab
          key={item.id}
          type="button"
          $on={item.id === tab}
          aria-current={item.id === tab ? 'page' : undefined}
          onClick={() => dispatch(selectLightingTab(item.id))}
        >
          <Dot />
          {item.label}
        </Tab>
      ))}
    </Tabs>
  );
}

const Bar = styled.section`
  ${glass}
  ${tabLift}
  box-sizing: border-box;
  position: relative;
  align-content: flex-end;
  background: #0a0c138c;
  border-radius: 20px;
  padding: 16px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 14px 32px;
  @media (max-width: 839px) {
    padding: 10px 22px;
    row-gap: 10px;
  }
  @media (max-width: 680px) {
    padding: 12px;
  }
  @media (min-width: 840px) and (max-width: 1277px) {
    column-gap: 12px;
    > div:first-child { flex-basis: 100%; }
    > div:nth-child(2) { flex-basis: 174px; }
  }
  color: ${HALO.text};
  /* The global 24px paragraph is too loud here (the Debug Per-Key LED menu uses plain <p>). */
  p {
    margin: 0;
    font-size: 13px;
    color: ${HALO.muted};
  }
`;

const Column = styled.div<{$grow: string}>`
  flex: ${(props) => props.$grow};
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Eyebrow = styled.span`
  ${eyebrow}
  display: flex;
  justify-content: space-between;
  gap: 12px;
  output {
    color: ${HALO.text};
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
`;

const EffectSelect = styled.select`
  ${focusRing}
  ${glowEdge}
  ${pickerLift}
  width: 100%;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid ${HALO.line};
  border-radius: 12px;
  color-scheme: dark;
  font: inherit;
  font-size: 15px;
  cursor: pointer;
  &:hover { border-color: ${HALO.accent}; }
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-height: 128px;
  overflow-y: auto;
  padding: 2px;
`;

const Chip = styled.button<{$on: boolean}>`
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid ${HALO.tone}33;
  background: rgba(255, 255, 255, 0.03);
  color: ${HALO.accent};
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  ${focusRing}
  &:hover {
    border-color: ${HALO.tone}66;
    color: #fff;
  }
  ${(props) => props.$on && glowEdge}
`;

const Range = styled.input`
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 26px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  ${focusRing}
  &::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 4px;
    background: linear-gradient(90deg, ${HALO.tone} 0, ${HALO.tone} var(--pct), ${HALO.track} var(--pct));
  }
  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 20px;
    height: 20px;
    margin-top: -8px;
    border-radius: 50%;
    background: #03050a;
    border: 1.5px solid var(--glow);
    box-shadow: 0 0 12px ${HALO.edge}87;
  }
  &::-moz-range-track {
    height: 4px;
    border-radius: 4px;
    background: ${HALO.track};
  }
  &::-moz-range-progress {
    height: 4px;
    border-radius: 4px;
    background: ${HALO.tone};
  }
  &::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #03050a;
    border: 1.5px solid var(--glow);
  }
`;

const Note = styled.p`
  flex-basis: 100%;
`;

const Message = styled.div`
  font-size: 15px;
  button {
    margin-left: 12px;
  }
`;

const SliderTrack = styled.div`
  position: relative;
  display: flex;
  /* The centre of the thumb travels between the two 10px insets. */
  input {width: calc(20px + (100% - 20px) * var(--available)); z-index: 1;}
  input:focus-visible {outline: 2px solid ${HALO.tone}; outline-offset: 2px;}
`;

const Unavailable = styled.button`
  position: absolute;
  right: 0;
  height: 30px;
  top: -2px;
  width: calc((100% - 20px) * (1 - var(--available)));
  border: 0;
  padding: 0;
  cursor: help;
  background: transparent;
  color: ${HALO.muted};
  &::after {
    content: '';
    position: absolute;
    left: -10px;
    right: 10px;
    top: 13px;
    height: 4px;
    border-radius: 0 4px 4px 0;
    background: repeating-linear-gradient(120deg, #293342 0 4px, #768398 4.5px 6px);
  }
  &::before {
    content: '';
    position: absolute;
    left: -10px;
    top: 9px;
    height: 12px;
    border-left: 1px solid #9fb2ca;
  }
  &:hover::after, &:focus-visible::after {filter: brightness(1.4);}
  ${focusRing}
`;

const Explanation = styled.span`
  position: fixed;
  z-index: 100;
  box-sizing: border-box;
  width: min(265px, calc(100vw - 24px));
  padding: 14px 16px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.55;
  border-radius: 13px;
  color: #d2dce9;
  background: linear-gradient(140deg, #1b2738, #101721);
  border: 1px solid #435b74;
  box-shadow: 0 14px 40px #0009;
  pointer-events: none;
  strong {display: block; font-size: 13px; color: ${HALO.tone}; margin-bottom: 5px;}
`;

function percent(value: number) {
  const result = value * 100 / 255;
  return (value === 1 || value === 254 ? result.toFixed(1) : Math.round(result)) + '%';
}

function Slider({label, name, value, colour, onChange, maximum = 255, outputMax = 255, reason}: {
  label: string; name: string; value: number; colour: string; onChange: (value: number) => void;
  maximum?: number; outputMax?: number; reason?: string;
}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const target = useRef<HTMLButtonElement>(null);
  const hide = () => setAnchor(null);
  const show = () => setAnchor(target.current!.getBoundingClientRect());
  useEffect(() => {
    if (!anchor) return;
    const outside = (event: PointerEvent) => {if (event.target !== target.current) hide();};
    const escape = (event: KeyboardEvent) => {if (event.key === 'Escape') hide();};
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('resize', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, [anchor]);
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      <Eyebrow>{label}<output>{DEBUG_ENABLED && label === 'Brightness' &&
        <>{Math.floor(value * outputMax / 255)} / 255 · </>}{percent(value)}</output></Eyebrow>
      <SliderTrack style={{'--available': maximum / 255} as CSSProperties}>
        <Range
          type="range" aria-label={name} min={0} max={maximum} value={value}
          aria-valuetext={percent(value) + (maximum < 255 ? ', maximum ' + percent(maximum) : '')}
          style={{'--glow': colour, '--pct': `${maximum ? (value / maximum) * 100 : 0}%`} as CSSProperties}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {maximum < 255 && <>
          <Unavailable ref={target} type="button" aria-label={`Why is underglow limited to ${percent(maximum)}?`}
            aria-describedby={anchor ? 'underglow-limit' : undefined}
            onPointerEnter={show} onPointerLeave={e => {if (e.pointerType !== 'touch') hide();}}
            onClick={show} onFocus={show} onBlur={hide} />
          {anchor && createPortal(
            <Explanation id="underglow-limit" role="tooltip" style={{
              left: Math.max(12, Math.min(anchor.left + anchor.width / 2 - 132, innerWidth - 277)),
              ...(anchor.top > 165 ? {bottom: innerHeight - anchor.top + 28} : {top: anchor.bottom + 7}),
            }}><strong>Underglow limited to {percent(maximum)}</strong>{reason}</Explanation>, document.body)}
        </>}
      </SliderTrack>
    </div>
  );
}

// Fade the old controls out without mounting a second interactive tray or
// running its preview loop. Cloning a canvas alone does not copy its pixels.
function outgoingControls(bar: HTMLElement) {
  const copy = bar.cloneNode(true) as HTMLElement;
  copy.querySelector('[inert]')?.remove();
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('aria-label');
  copy.style.cssText = `
    position: absolute; inset: auto 0 0; border: none; background: transparent;
    animation: none; box-shadow: none; backdrop-filter: none; pointer-events: none;
  `;
  const tiles = bar.querySelectorAll<HTMLCanvasElement>('canvas[data-effect]');
  copy.querySelectorAll('canvas').forEach((canvas, index) => {
    canvas.removeAttribute('data-effect');
    canvas.getContext('2d')!.drawImage(tiles[index], 0, 0);
  });
  return copy;
}

function useGalleryLift() {
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const origin = useRef<{height: number; controls: HTMLElement} | null>(null);
  function toggleGallery(next: boolean) {
    if (expanded === next) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const bar = panel.current!;
      origin.current = {height: bar.getBoundingClientRect().height, controls: outgoingControls(bar)};
    }
    setExpanded(next);
  }
  // Measure both layouts. Animating the actual height lets the keyboard's
  // existing layout logic keep the case, keycaps and live LED canvas aligned.
  useLayoutEffect(() => {
    const from = origin.current;
    origin.current = null;
    if (!from) return;
    const bar = panel.current!;
    const to = bar.getBoundingClientRect().height;
    const size = bar.animate(
      [{height: from.height + 'px', overflow: 'clip'}, {height: to + 'px', overflow: 'clip'}],
      {duration: lift.gallery, easing: lift.easing},
    );
    const distance = expanded ? 14 : -14;
    const content = Array.from(bar.children, column => column.animate(
      [{opacity: 0, transform: `translateY(${distance}px)`}, {opacity: 1, transform: 'none'}],
      {delay: 55, duration: lift.gallery - 55, easing: lift.easing, fill: 'backwards'},
    ));
    bar.append(from.controls);
    const exit = from.controls.animate(
      [{opacity: 1, transform: 'none'}, {opacity: 0, transform: `translateY(${-distance}px)`}],
      {duration: 127, easing: 'ease-in', fill: 'forwards'},
    );
    exit.onfinish = () => from.controls.remove();
    return () => {
      exit.cancel();
      from.controls.remove();
      size.cancel();
      content.forEach(animation => animation.cancel());
    };
  }, [expanded]);
  return {expanded, panel, toggleGallery};
}

type ZoneProps = {
  keyboard: KeyboardAPI;
  zone: LightingZone;
  draft: number | null;
  setDraft: (value: number | null) => void;
};

function ZoneControls({keyboard, zone, draft, setDraft}: ZoneProps) {
  const dispatch = useAppDispatch();
  const {capabilities, zones} = useAppSelector(getToffeeLighting);
  const {expanded, panel, toggleGallery} = useGalleryLift();
  const state = zones![zone];
  const name = NAMES[zone];
  const limits = capabilities!.limits;
  const active = [zones!.front.effect && zones!.front.brightness && 'front lighting',
    zones!.badge.effect && zones!.badge.brightness && 'the badge'].filter(Boolean);
  const reason = active.length
    ? 'The lights share USB power. Dim ' + active.join(' or ') + ' to raise the underglow limit.'
    : 'This effect uses the available USB power on its own. Try another colour or effect.';
  const colour = themeColour(useAppSelector(getSelectedTheme));
  const animated = zone !== 'badge' || capabilities!.version === 3;
  const qmk = zone === 'rear' && capabilities!.qmkUnderglow;
  const mode = state.effect - REAR_EFFECTS.length;
  // Stock qmk_rgblight showIf rules. An old saved Module effect stays active
  // until the user chooses a new one. Reading a board never rewrites it.
  const showSpeed = animated && !(qmk && mode === 0);
  const showColour = !(qmk && (mode === 0 || mode === 35));
  const effects = zone === 'rear' ? REAR_EFFECTS : BADGE_EFFECTS;
  const update = (change: Parameters<typeof updateLightingZone>[2]) =>
    dispatch(updateLightingZone(keyboard, zone, change));
  return (
    <Bar ref={panel} aria-label={`${TABS.find((item) => item.id === zone)!.label} settings`}>
      <Column $grow={expanded ? '1 1 100%' : '2 1 340px'}>
        {zone === 'front' ? (
          <FrontEffectsTray draft={draft} setDraft={setDraft} state={state} count={capabilities!.frontEffects} expanded={expanded}
            setExpanded={toggleGallery} apply={effect => update({effect})} />
        ) : qmk ? (
          <>
            <Eyebrow as="label" htmlFor="rear-effect">Underglow effect</Eyebrow>
            <EffectSelect id="rear-effect" value={state.effect}
              onChange={event => update({effect: Number(event.target.value)})}>
              {mode < 0 && <option hidden disabled value={state.effect}>{REAR_EFFECTS[state.effect].label} (saved)</option>}
              {QMK_UNDERGLOW.map(({label, value}) => <option key={value} value={value}>{label}</option>)}
            </EffectSelect>
          </>
        ) : animated ? (
          <>
            <Eyebrow>{name} effect<output>{effects[state.effect].label}</output></Eyebrow>
            <Chips role="group" aria-label={`${name} effect`}>
              {effects.map((effect) => (
                <Chip
                  key={effect.value}
                  type="button"
                  $on={effect.value === state.effect}
                  aria-pressed={effect.value === state.effect}
                  onClick={() => update({effect: effect.value})}
                >
                  {effect.label}
                </Chip>
              ))}
            </Chips>
          </>
        ) : (
          <label style={{display: 'flex', alignItems: 'center', gap: 10, fontSize: 15}}>
            <input
              type="checkbox"
              aria-label="Badge lighting enabled"
              checked={state.effect === 1}
              onChange={(event) => update({effect: Number(event.target.checked)})}
            />
            Badge on
          </label>
        )}
      </Column>
      {!expanded && (
        <>
          <Column $grow="1 1 220px">
            <Slider label="Brightness" name={`${name} brightness`} value={state.brightness} colour={colour}
              maximum={zone === 'rear' ? limits?.rear : 255}
              outputMax={zone === 'rear' ? 255 : limits?.[zone]} reason={reason}
              onChange={(brightness) => update({brightness})} />
            {showSpeed && (
              <Slider label="Speed" name={`${name} speed`} value={state.speed} colour={colour}
                onChange={(speed) => update({speed})} />
            )}
          </Column>
          {showColour && (
            <Column $grow="0 1 auto">
              <Eyebrow>Colour<output>{colourName(state.hue, state.saturation)}</output></Eyebrow>
              <HueSatPicker label={`${name} colour`} hue={state.hue} saturation={state.saturation}
                onChange={(hue, saturation) => update({hue, saturation})} />
            </Column>
          )}
          {capabilities!.version === 2 && (
            <Note>Update firmware to unlock reactive front effects and badge animations.</Note>
          )}
        </>
      )}
    </Bar>
  );
}

/** The Lighting page's control bar for the selected tab. */
export function HaloLightingControls() {
  const dispatch = useAppDispatch();
  const keyboard = useAppSelector(getSelectedKeyboardAPI);
  const {tab, status, error, zones} = useAppSelector(getToffeeLighting);
  const [draft, setDraft] = useState<number | null>(null);
  useFrontBoard(zones?.front, tab === 'front' ? draft : null);
  useLayoutEffect(() => {
    if (tab !== 'front' || status !== 'ready') setDraft(null);
  }, [tab, status]);

  // Per-key trims can change the power available for underglow.
  const perKey = tab === 'per-key';
  useEffect(() => {
    if (keyboard && !perKey) dispatch(loadToffeeLighting(keyboard));
  }, [keyboard, dispatch, perKey]);

  if (!keyboard) return <Bar><Message>Connect and select your board to configure lighting.</Message></Bar>;
  if (tab === 'per-key') {
    if (!DEBUG_ENABLED) throw new Error('Per-Key LED requires Debug mode.');
    return <Bar key={tab} aria-label="Per-Key LED settings">
      <Column $grow="1 1 auto"><Eyebrow>Per-Key LED</Eyebrow><FrontLedMenu /></Column>
    </Bar>;
  }
  if (status === 'error') {
    return (
      <Bar>
        <Message role="alert">
          Unable to configure lighting: {error}
          <button type="button" onClick={() => dispatch(loadToffeeLighting(keyboard))}>Retry</button>
        </Message>
      </Bar>
    );
  }
  if (status !== 'ready') return <Bar><Message>Loading lighting…</Message></Bar>;
  return <ZoneControls key={tab} keyboard={keyboard} zone={tab} draft={draft} setDraft={setDraft} />;
}
