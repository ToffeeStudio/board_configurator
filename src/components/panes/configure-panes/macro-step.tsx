import {useEffect, useRef, useState, ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useAppSelector} from 'src/store/hooks';
import {getBasicKeyToByte} from 'src/store/definitionsSlice';
import {RawKeycodeSequence as Sequence, RawKeycodeSequenceAction as A} from 'src/utils/macro-api/types';
import {keyName, shortcut, stepKeys, validateActions} from 'src/utils/toffee_studio/named-macros';
import {Sheet} from './macro-style';

export function MacroDialog({title, close, children}: {
  title: string; close: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return createPortal(<Sheet ref={dialog} aria-label={title} onCancel={close}>
    <h2>{title}</h2>
    {children}
  </Sheet>, document.body);
}

export function tileType(step: Sequence) {
  if (step.length > 1) return 'Shortcut';
  return ({[A.Tap]: 'Key press', [A.Down]: 'Key down', [A.Up]: 'Key up',
    [A.CharacterStream]: 'Type text', [A.Delay]: 'Delay'})[step[0][0]];
}

export function StepLabel({step}: {step: Sequence}) {
  const [action, value] = step[0];
  const keys = action === A.Up ? [String(value)] : stepKeys(step);
  return <>
    {action === A.Delay ? <span>◷　{value} ms</span> :
      action === A.CharacterStream ? <span className="text">“{value}”</span> :
        <span>{keys.map((key, i) => <span key={i}>{i > 0 && ' + '}<kbd>{keyName(key)}</kbd></span>)}</span>}
    <small>{tileType(step)}</small>
  </>;
}

export function StepEditor({step, close, apply}: {
  step?: Sequence; close: () => void; apply: (value: Sequence) => void;
}) {
  const {basicKeyToByte: codes, byteToKey} = useAppSelector(getBasicKeyToByte);
  const keys = step ? stepKeys(step) : [];
  const initial = step ? tileType(step) : 'Key press';
  const [kind, choose] = useState(initial);
  const [key, setKey] = useState(keys.pop() || (initial === 'Key up' ? String(step![0][1]) : 'KC_A'));
  const [mods, setMods] = useState(keys);
  const [text, setText] = useState(initial === 'Type text' ? String(step![0][1]) : '');
  const [delay, setDelay] = useState(initial === 'Delay' ? String(step![0][1]) : '120');
  const [error, report] = useState('');
  const options = Object.keys(byteToKey).map(Number).filter(n => n >= 4 && n <= 231)
    .map(n => byteToKey[n]).filter(code => code.startsWith('KC_'));
  function commit() {
    try {
      if (kind === 'Shortcut' && (!mods.length || mods.includes(key)))
        throw new Error('Choose a modifier and a different key.');
      if (kind === 'Delay' && !delay) throw new Error('Enter a delay in milliseconds.');
      const value: Sequence = kind === 'Delay' ? [[A.Delay, Number(delay)]] :
        kind === 'Type text' ? [[A.CharacterStream, text]] :
        kind === 'Shortcut' ? shortcut([...mods, key]) :
        [[kind === 'Key up' ? A.Up : kind === 'Key down' ? A.Down : A.Tap, key]];
      validateActions(value, codes, true);
      apply(value);
    } catch (e) { report(String(e instanceof Error ? e.message : e)); }
  }
  const kinds = ['Key press', 'Shortcut', 'Type text', 'Delay'];
  if (step && !kinds.includes(tileType(step))) kinds.push(tileType(step));
  return <MacroDialog title={step ? 'Edit step' : 'Add step'} close={close}>
    <form onSubmit={e => {e.preventDefault(); commit();}}>
      <div className="options">{kinds.map(option =>
        <button type="button" key={option} aria-pressed={kind === option}
          onClick={() => {choose(option); report('');}}>{option}</button>)}</div>
      {kind === 'Shortcut' && <>
        <p>Hold these modifiers while pressing the key.</p>
        <div className="options">
          {Array.from(new Set(['KC_LCTL', 'KC_LGUI', 'KC_LSFT', 'KC_LALT', ...keys])).map(code =>
            <button key={code} type="button" aria-pressed={mods.includes(code)}
              onClick={() => setMods(mods.includes(code) ? mods.filter(k => k !== code) : [...mods, code])}>
              {keyName(code)}</button>)}
        </div>
      </>}
      {kind === 'Type text' ? <label>Text to type
        <textarea rows={3} value={text} onChange={e => setText(e.target.value)} required />
        <small>Plain ASCII text. Avoid storing passwords on your keyboard.</small>
      </label> : kind === 'Delay' ? <label>Delay in milliseconds
        <input value={delay} min="0" max="9999" type="number" onChange={e => setDelay(e.target.value)} required />
      </label> : <label>Key
        <select value={key} onChange={e => setKey(e.target.value)}>
          {options.map(code => <option value={code} key={code}>{keyName(code)}</option>)}
        </select>
      </label>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" onClick={close}>Cancel</button>
        <button className="primary" type="submit">{step ? 'Update step' : 'Add step'}</button>
      </footer>
    </form>
  </MacroDialog>;
}
