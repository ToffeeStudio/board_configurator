import {Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {FontAwesomeIcon as Icon} from '@fortawesome/react-fontawesome';
import {faCheck, faCircle, faClock, faKeyboard, faPen, faPlay, faPlus, faStop,
  faTrashCan, faFont, faUndo} from '@fortawesome/free-solid-svg-icons';
import {DEBUG_ENABLED} from 'src/config/debug';
import {getBasicKeyToByte, getSelectedDefinition, getSelectedKeyDefinitions} from 'src/store/definitionsSlice';
import {useAppSelector, useAppDispatch} from 'src/store/hooks';
import {getSelectedKeymaps, getSelectedRawLayers, getSelectedLayerIndex, getSelectedKey,
  clearSelectedKey, setLayer} from 'src/store/keymapSlice';
import {showMacroPreview} from 'src/store/macrosSlice';
import {saveModuleLayout} from 'src/store/moduleLayout';
import {mapEvtToKeycode} from 'src/utils/key-event';
import {getCodeForByte, isMacroKeycodeByte} from 'src/utils/key';
import {RawKeycodeSequence as Sequence, RawKeycodeSequenceAction as A} from 'src/utils/macro-api/types';
import {availableSlot, findTriggers, keyName, layerShortcut, sameKey, shortcut, splitSteps,
  stepKeys, Trigger} from 'src/utils/toffee_studio/named-macros';
import {MacroDialog, StepEditor, StepLabel} from './macro-step';
import {Editor, HeaderActions, TriggerBar} from './macro-style';

type Edit = {index: number; replace: boolean};
const iconFor = (step: Sequence) => step[0]?.[0] === A.CharacterStream ? faFont :
  step[0]?.[0] === A.Delay ? faClock : faKeyboard;

export function MacroEditor() {
  const dispatch = useAppDispatch();
  const {ast, library, busy} = useAppSelector(s => s.macros);
  const {basicKeyToByte: codes, byteToKey}: {basicKeyToByte: Record<string, number>; byteToKey: Record<number, string>} = useAppSelector(getBasicKeyToByte);
  const definition = useAppSelector(getSelectedDefinition);
  const keys = useAppSelector(getSelectedKeyDefinitions);
  const maps = useAppSelector(getSelectedKeymaps)!;
  const layers = useAppSelector(getSelectedRawLayers);
  const layer = useAppSelector(getSelectedLayerIndex);
  const selectedKey = useAppSelector(getSelectedKey);
  const first = codes._QK_MACRO;
  const bindings = useMemo(() => ast.map((_, i) => findTriggers(maps, first + i)), [ast, maps, first]);
  const used = ast.map((_, i) => i).filter(i => ast[i].length || bindings[i].length);
  const free = availableSlot(ast, layers.map(l => l.keymap), first);
  const [slot, setSlot] = useState(used[0] ?? free);
  const [name, setName] = useState(library[slot].name);
  const [trigger, setTrigger] = useState<Trigger | null>(bindings[slot][0] ?? null);
  const [steps, setSteps] = useState(() => splitSteps(ast[slot]));
  const [history, remember] = useState<Sequence[][]>([]);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [debug, inspect] = useState(false);
  const [recording, record] = useState(false);
  const [delays, setDelays] = useState(true);
  const [playing, play] = useState<number | null>(null);
  const [error, report] = useState('');
  const [notice, notify] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const previous = useRef(0);
  const locked = busy || recording || playing !== null;
  const original = bindings[slot][0] ?? null;
  const moved = !sameKey(trigger, original);
  const sequence = useMemo(() => {
    // VIA reads adjacent text as one stream, even if it came from two tiles.
    const raw: Sequence = [];
    for (const [action, value] of steps.flat()) {
      const last = raw[raw.length - 1];
      if (action === A.CharacterStream && last?.[0] === action) last[1] = String(last[1]) + value;
      else raw.push([action, value]);
    }
    return raw;
  }, [steps]);
  const dirty = moved || name.trim() !== library[slot].name ||
    JSON.stringify(sequence) !== JSON.stringify(ast[slot]);
  const saved = used.includes(slot);

  const physicalKey = (key: number) => {
    const code = maps[0][key];
    if (isMacroKeycodeByte(code, codes)) {
      const displaced = library[code - first]?.displaced;
      if (displaced?.layer === 0 && displaced.key === key) return keyName(byteToKey[displaced.code] || 'Key ' + (key + 1));
      return 'Key ' + (key + 1);
    }
    if (code > codes._QK_MOMENTARY && code <= codes._QK_MOMENTARY_MAX) return 'Fn' + (code - codes._QK_MOMENTARY);
    return keyName(getCodeForByte(code, codes, byteToKey)!);
  };
  function describe(target: Trigger | null, short = false) {
    if (!target) return short ? 'Unassigned' : 'Choose a key';
    const key = physicalKey(target.key);
    if (!target.layer) return short ? key : 'Press ' + key;
    const action = layerShortcut(maps[0], target.layer, codes);
    if (!action) return short ? key + ' on layer ' + target.layer :
      'Press ' + key + ' while layer ' + target.layer + ' is active';
    const fn = physicalKey(action.key);
    return short ? fn + ' + ' + key : action.verb + ' ' + fn + (action.verb === 'Hold' ? ' + press ' : ', then press ') + key;
  }

  useLayoutEffect(() => {
    if (original) dispatch(setLayer(original.layer));
    return () => {
      dispatch(clearSelectedKey());
      dispatch(showMacroPreview(null));
    };
  }, []);

  useLayoutEffect(() => {
    if (selectedKey === null) return;
    dispatch(clearSelectedKey());
    if (locked) return;
    const code = maps[layer][selectedKey];
    const assigned = getCodeForByte(code, codes, byteToKey)!;
    notify('');
    if (isMacroKeycodeByte(code, codes) && code !== first + slot) {
      report('That key already runs another macro. Choose a different key.');
      return;
    }
    if (/^(MO|LT|TO|TG|DF|OSL|TT|LM)\(/.test(assigned) ||
        (layer && layerShortcut(maps[0], layer, codes)?.key === selectedKey)) {
      report('Keep the layer switch available. Choose another key.');
      return;
    }
    if (bindings[slot].length > 1 && code !== first + slot) {
      report('This macro has multiple triggers. Manage those assignments in Keymap.');
      return;
    }
    report('');
    if (code !== first + slot) setTrigger({layer, key: selectedKey});
    else setTrigger(original);
  }, [selectedKey, layer, locked, maps, slot]);

  useLayoutEffect(() => {
    const highlights: number[] = [];
    if (playing !== null) {
      for (const code of stepKeys(steps[playing])) {
        const index = maps[0].indexOf(codes[code]);
        if (index >= 0) highlights.push(index);
      }
    } else if (trigger) {
      highlights.push(trigger.key);
      const action = layerShortcut(maps[0], trigger.layer, codes);
      if (action) highlights.push(action.key);
    }
    dispatch(showMacroPreview({keys: highlights, dirty}));
  }, [trigger, dirty, playing, steps, maps, codes, dispatch]);

  useEffect(() => {
    if (!recording) return;
    const stop = () => record(false);
    window.addEventListener('blur', stop);
    return () => window.removeEventListener('blur', stop);
  }, [recording]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  useEffect(() => {
    if (playing === null) return;
    const tile = flow.current!.querySelector<HTMLElement>('[aria-current=true]')!;
    tile.scrollIntoView({block: 'nearest', inline: 'nearest'});
    const [kind, value] = steps[playing][0];
    const timer = window.setTimeout(() => play(playing + 1 < steps.length ? playing + 1 : null),
      kind === A.Delay ? Number(value) : 500);
    return () => clearTimeout(timer);
  }, [playing, steps]);

  function open(index: number) {
    if (dirty && !window.confirm('Discard unsaved macro changes?')) return;
    setSlot(index);
    setName(library[index].name);
    setSteps(splitSteps(ast[index]));
    remember([]);
    setTrigger(bindings[index][0] ?? null);
    if (bindings[index].length) dispatch(setLayer(bindings[index][0].layer));
    else input.current?.focus();
    notify('');
    report('');
  }
  function change(next: Sequence[]) {
    remember([...history.slice(-49), steps]);
    setSteps(next);
    notify('');
    report('');
  }

  async function save(remove: boolean) {
    const trimmed = name.trim();
    if (!remove && !trimmed) { input.current?.focus(); report('Give your macro a name.'); return; }
    if (!remove && library.some((item, i) => i !== slot && item.name.toLowerCase() === trimmed.toLowerCase())) {
      report('Choose a different name. This one is already in use.'); return;
    }
    if (!definition) throw new Error('Missing keyboard definition');
    const next = layers.map(l => [...l.keymap]);
    const actions = ast.slice();
    const info = library.slice();
    const matrixIndex = ({key}: Trigger) => keys[key].row * definition.matrix.cols + keys[key].col;
    let displaced = library[slot].displaced;
    if (remove && !window.confirm('Delete this macro and remove its key assignments from the keyboard?')) return;
    if (moved || remove) {
      for (const old of bindings[slot]) {
        const known = displaced && sameKey(displaced, old);
        if (!known && old.layer === 0) {
          report('Reassign the base key in Keymap first. Its previous assignment is unknown.');
          return;
        }
        next[old.layer][matrixIndex(old)] = known ? displaced!.code : codes.KC_TRNS;
      }
      displaced = undefined;
      if (trigger && !remove) {
        const code = maps[trigger.layer][trigger.key];
        if (code !== codes.KC_TRNS && code !== codes.KC_NO &&
          !window.confirm('Replace ' + keyName(getCodeForByte(code, codes, byteToKey)!) +
            ' on layer ' + trigger.layer + ' with “' + trimmed + '”?')) return;
        displaced = {...trigger, code};
        next[trigger.layer][matrixIndex(trigger)] = first + slot;
      }
    }
    actions[slot] = remove ? [] : sequence;
    info[slot] = remove ? {name: ''} : {name: trimmed, displaced};
    try {
      report('');
      const warning = await dispatch(saveModuleLayout({layers: next, library: info, ast: actions}));
      remember([]);
      if (remove) {
        setTrigger(null);
        setName('');
        setSteps([]);
        setSlot(availableSlot(actions, next, first));
      } else {
        setName(trimmed);
        setSteps(splitSteps(actions[slot]));
      }
      notify(warning || (remove ? 'Macro deleted' : 'Macro saved'));
    } catch (e) {
      report(e instanceof Error ? e.message : 'Unable to save. Check the connection and try again.');
    }
  }

  function capture(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {record(false); return;}
    if (e.repeat || /^(Control|Meta|Alt|Shift)(Left|Right)$/.test(e.code)) return;
    const key = mapEvtToKeycode(e.nativeEvent);
    if (!key || !(codes[key] > 0 && codes[key] < 256)) {
      report('This key cannot be recorded. Add another step instead.'); return;
    }
    const chord = [];
    if (e.ctrlKey) chord.push('KC_LCTL');
    if (e.altKey) chord.push('KC_LALT');
    if (e.shiftKey) chord.push('KC_LSFT');
    if (e.metaKey) chord.push('KC_LGUI');
    const now = performance.now();
    const added: Sequence[] = [];
    if (delays && previous.current) added.push([[A.Delay, Math.min(9999, Math.round(now - previous.current))]]);
    previous.current = now;
    change([...steps, ...added, shortcut([...chord, key])]);
    requestAnimationFrame(() => flow.current?.scrollTo({left: flow.current.scrollWidth}));
  }

  const triggerHost = document.getElementById('trigger-controls');
  const header = document.getElementById('configure-actions');
  const disabled = locked || !dirty || !steps.length;
  return <Editor data-macro-editor>
    {triggerHost && createPortal(<TriggerBar>
      <div className="name">
        <input ref={input} aria-label="Macro name" value={name} maxLength={32} placeholder="Name your macro"
          disabled={locked} onChange={e => {setName(e.target.value); notify(''); report('');}} />
        <button className="quiet" aria-label="Rename macro" disabled={locked}
          onClick={() => input.current?.select()}><Icon icon={faPen} /></button>
        {saved && <button className="quiet" aria-label="Delete macro" disabled={locked}
          onClick={() => save(true)}><Icon icon={faTrashCan} /></button>}
      </div>
      <div className="hint">
        <b>Macro trigger</b>
        <span aria-live="polite">{bindings[slot].length > 1
          ? bindings[slot].map(t => describe(t, true)).join(' · ') : describe(trigger)}</span>
        <small>Click a key on the keyboard below to {trigger ? 'change' : 'set'} the trigger on layer {layer}.</small>
      </div>
    </TriggerBar>, triggerHost)}
    {header && createPortal(<HeaderActions>
      <button className="primary" disabled={disabled} onClick={() => save(false)}>
        <Icon icon={faCheck} />{busy ? 'Saving…' : 'Save macro'}
      </button>
    </HeaderActions>, header)}
    <div className="library">
      <div className="saved">
        {used.map(i => <button key={i} aria-pressed={i === slot} disabled={locked}
          onClick={() => {if (slot !== i) open(i);}}>
          <Icon icon={iconFor(ast[i])} />
          <span><strong>{library[i].name || 'Empty assignment'}</strong>
            <small>{describe(bindings[i][0] ?? null, true)}{bindings[i].length > 1 && ' + more'}</small></span>
        </button>)}
        {!used.length && <small>Start your first macro here. Names are kept in this browser and layout backups.</small>}
      </div>
      {DEBUG_ENABLED && <button onClick={() => inspect(true)}>Debug slots</button>}
      <button disabled={locked || free < 0} onClick={() => open(free)}><Icon icon={faPlus} />
        {free < 0 ? 'Library full' : 'New macro'}</button>
    </div>
    <div className="actions">
      <div className="tools">
        <strong>Macro action</strong><small>{steps.length} {steps.length === 1 ? 'step' : 'steps'}</small>
        <label><input type="checkbox" checked={delays} disabled={locked}
          onChange={e => setDelays(e.target.checked)} />Capture delays</label>
        <div className="buttons">
          <button className="record" aria-pressed={recording} disabled={busy || playing !== null}
            onClick={e => { e.currentTarget.focus(); previous.current = 0; record(!recording); notify(''); }}
            onBlur={() => record(false)} onKeyDown={capture}>
            <Icon icon={recording ? faStop : faCircle} />{recording ? 'Stop recording' : 'Record actions'}</button>
          <button disabled={busy || recording || !steps.length} aria-pressed={playing !== null}
            onClick={() => play(playing === null ? 0 : null)}>
            <Icon icon={playing === null ? faPlay : faStop} />{playing === null ? 'Preview' : 'Stop preview'}</button>
          <button className="quiet" disabled={locked || !history.length} onClick={() => {
            setSteps(history[history.length - 1]); remember(history.slice(0, -1)); notify(''); report('');
          }}><Icon icon={faUndo} /> Undo</button>
          <button className="quiet" disabled={locked || !steps.length} onClick={() => change([])}>
            <Icon icon={faTrashCan} /> Clear</button>
        </div>
      </div>
      <div className="flow" ref={flow}>
        {!steps.length && <div className="empty">
          {recording ? 'Press the keys you want this macro to play. Esc stops recording.' :
            <>Record what the macro should do, or add a step.
              <button disabled={locked} onClick={() => setEdit({index: 0, replace: false})}>
                <Icon icon={faPlus} />Add step</button></>}
        </div>}
        {steps.length > 0 && steps.concat([[]]).map((step, i) => <Fragment key={i}>
          <button className="gap" aria-label={'Insert step at position ' + (i + 1)}
            disabled={locked} onClick={() => setEdit({index: i, replace: false})}><span>+</span></button>
          {step.length > 0 && <div className="step">
            <button className={'tile' + (step[0][0] === A.Delay ? ' delay' : '')} disabled={locked}
              aria-current={playing === i} onClick={() => setEdit({index: i, replace: true})}>
              <StepLabel step={step} />
            </button>
            <button className="remove" disabled={locked} aria-label={'Remove step ' + (i + 1)}
              onClick={() => change(steps.filter((_, index) => i !== index))}>−</button>
          </div>}
        </Fragment>)}
      </div>
      <small className="feedback" role={error ? 'alert' : 'status'}>
        {error || (recording ? 'Recording · Esc to stop' : notice || (dirty ? 'Unsaved changes' : ''))}
      </small>
    </div>
    {edit && <StepEditor step={edit.replace ? steps[edit.index] : undefined}
      close={() => setEdit(null)} apply={step => {
        const next = steps.slice();
        next.splice(edit.index, edit.replace ? 1 : 0, step);
        change(next);
        setEdit(null);
      }} />}
    {DEBUG_ENABLED && debug && <MacroDialog title="Firmware slots" close={() => inspect(false)}>
      <table><thead><tr><th>Slot</th><th>Saved macro</th><th>Trigger</th></tr></thead>
        <tbody>{library.map((info, i) => <tr key={i} aria-current={i === slot && saved}>
          <td>M{i}</td><td>{info.name || 'Empty'}</td>
          <td>{bindings[i].map(t => describe(t, true)).join(', ') || '—'}</td>
        </tr>)}</tbody></table>
      <footer><button onClick={() => inspect(false)}>Close</button></footer>
    </MacroDialog>}
  </Editor>;
}
