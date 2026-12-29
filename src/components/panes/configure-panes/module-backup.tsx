import {useRef, useState} from 'react';
import {FontAwesomeIcon as Icon} from '@fortawesome/react-fontawesome';
import {faDownload, faUpload} from '@fortawesome/free-solid-svg-icons';
import styled from 'styled-components';
import {useAppSelector, useAppDispatch} from 'src/store/hooks';
import {getSelectedConnectedDevice, getSelectedKeyboardAPI} from 'src/store/devicesSlice';
import {getSelectedDefinition, getBasicKeyToByte, getSelectedKeyDefinitions} from 'src/store/definitionsSlice';
import {getSelectedRawLayers} from 'src/store/keymapSlice';
import {ModuleLayout, saveModuleLayout} from 'src/store/moduleLayout';
import {getByteForCode, getCodeForByte} from 'src/utils/key';
import deprecatedKeycodes from 'src/utils/key-to-byte/deprecated-keycodes';
import {getMacroAPI, getMacroValidator} from 'src/utils/macro-api';
import {expressionToSequence, optimizedSequenceToRawSequence, sequenceToExpression} from 'src/utils/macro-api/macro-api.common';
import {MacroInfo, validateActions} from 'src/utils/toffee_studio/named-macros';
import {controls} from './macro-style';
import {MacroDialog} from './macro-step';

const Panel = styled.div`
  ${controls}
  padding: 20px 24px;
  max-width: 900px;
  margin: auto;
  h2 { margin: 0 0 8px; font-size: 18px; }
  p { font-size: 13px; margin: 6px 0 12px; color: #b3c2d2; line-height: 1.55; }
  button { margin: 0 8px 6px 0; }
`;

type Backup = {
  vendorProductId: number;
  name: string;
  layers: string[][];
  macros?: string[];
  macroNames?: string[];
  displacedKeys?: MacroInfo['displaced'][];
  encoders?: unknown[];
};

export function ModuleBackup() {
  const dispatch = useAppDispatch();
  const definition = useAppSelector(getSelectedDefinition);
  const device = useAppSelector(getSelectedConnectedDevice);
  const api = useAppSelector(getSelectedKeyboardAPI);
  const {basicKeyToByte: codes, byteToKey} = useAppSelector(getBasicKeyToByte);
  const raw = useAppSelector(getSelectedRawLayers);
  const keys = useAppSelector(getSelectedKeyDefinitions);
  const {ast, library, busy, macroBufferSize, isFeatureSupported} = useAppSelector(s => s.macros);
  const [review, setReview] = useState<ModuleLayout | null>(null);
  const [message, notify] = useState('');
  const [error, report] = useState('');
  const file = useRef<HTMLInputElement>(null);
  if (!device || !definition || !api) return null;
  if (!isFeatureSupported) return <Panel>Reconnect to load all macros before backing up this layout.</Panel>;
  const {vendorProductId, name} = definition;
  const {protocol} = device;
  const current = raw.map(layer => layer.keymap);
  const encoder = getMacroAPI(protocol, api);
  const changes = review?.layers.map((map, i) => map.filter((code, k) => code !== current[i][k]).length);
  const macroChanges = review?.ast.filter((sequence, i) =>
    JSON.stringify(ast[i]) !== JSON.stringify(sequence) || review.library[i].name !== library[i].name).length;

  function download(prefix: string) {
    const data: Backup = {
      vendorProductId, name, encoders: [],
      layers: current.map(map => map.map(code => getCodeForByte(code, codes, byteToKey)!)),
      macros: ast.map(sequenceToExpression),
      macroNames: library.map(item => item.name),
      displacedKeys: library.map(item => item.displaced),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = prefix + '.layout.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function read(selected: File) {
    notify('');
    report('');
    setReview(null);
    try {
      if (selected.size > 1024 * 1024) throw new Error('Layout file is too large.');
      const data: Backup = JSON.parse(await selected.text());
      if (data.vendorProductId !== vendorProductId) throw new Error('This layout belongs to a different keyboard.');
      if (data.encoders?.length) throw new Error('This Module does not have encoders.');
      if (!Array.isArray(data.layers) || data.layers.length !== current.length)
        throw new Error('The number of layers does not match.');
      const layers = data.layers.map((map, layer) => {
        if (!Array.isArray(map) || map.length !== current[layer].length)
          throw new Error('Incorrect key count on layer ' + layer + '.');
        return map.map(key => {
          if (typeof key !== 'string') throw new Error('Invalid key assignment.');
          if (/^(MO|TG|TO|OSL|DF|MACRO)\(/.test(key) && !/^[A-Z]+\(\d+\)$/.test(key))
            throw new Error('Invalid layer or macro assignment.');
          const code = /^0x[0-9a-f]{1,4}$/i.test(key) ? parseInt(key, 16) :
            getByteForCode(deprecatedKeycodes[key] ?? key, codes);
          if (!Number.isInteger(code) || code < 0 || code > 65535 ||
              (/^MACRO\(/.test(key) && (code < codes._QK_MACRO || code >= codes._QK_MACRO + ast.length)) ||
              (/^(MO|TG|TO|OSL|DF)\(/.test(key) && Number(key.split('(')[1].slice(0, -1)) >= current.length))
            throw new Error('Invalid key assignment.');
          return code;
        });
      });
      if (data.macros === undefined) {
        setReview({layers, ast, library});
        return;
      }
      if (!Array.isArray(data.macros) || data.macros.length !== ast.length ||
          (data.displacedKeys !== undefined && (!Array.isArray(data.displacedKeys) || data.displacedKeys.length !== ast.length)) ||
          (data.macroNames !== undefined && (!Array.isArray(data.macroNames) || data.macroNames.length !== ast.length)))
        throw new Error('The macro library does not match this keyboard.');
      const validate = getMacroValidator(protocol);
      const actions = data.macros.map(expression => {
        if (typeof expression !== 'string' || !validate(expression).isValid)
          throw new Error('One or more macros are invalid.');
        const sequence = optimizedSequenceToRawSequence(expressionToSequence(expression));
        validateActions(sequence, codes, true);
        return sequence;
      });
      if (encoder.rawKeycodeSequencesToMacroBytes(actions).length > macroBufferSize)
        throw new Error('These macros exceed the keyboard’s memory.');
      const info = actions.map((sequence, i): MacroInfo => {
        if (!sequence.length) return {name: ''};
        const name = data.macroNames ? data.macroNames[i] :
          JSON.stringify(sequence) === JSON.stringify(ast[i]) ? library[i].name : 'Macro ' + (i + 1);
        if (typeof name !== 'string' || !name.trim() || name.length > 32) throw new Error('Invalid macro name.');
        const prior = data.displacedKeys?.[i];
        if (!prior) return {name};
        const {layer, key, code} = prior;
        if (!Number.isInteger(layer) || !layers[layer] || !Number.isInteger(key) || !keys[key] ||
            !Number.isInteger(code) || code < 0 || code > 65535)
          throw new Error('Invalid previous key assignment.');
        return {name, displaced: {layer, key, code}};
      });
      setReview({layers, ast: actions, library: info});
    } catch (e) {
      report(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'Choose a valid Module layout JSON file.');
    }
  }

  async function restore() {
    if (!review) return;
    try {
      download('module-before-restore');
      const warning = await dispatch(saveModuleLayout(review));
      notify(warning || 'Layout restored and verified.');
    } catch (e) {
      report(e instanceof Error ? e.message : 'Restore failed. Check your connection.');
    } finally {
      setReview(null);
    }
  }

  return <Panel>
    <h2>Backup & Restore</h2>
    <p>Save all {raw.length} layers, macro names, triggers and actions in a layout file.
      Lighting and firmware stay separate.</p>
    <button disabled={busy} className="primary" onClick={() => download('module')}>
      <Icon icon={faDownload} />Download backup</button>
    <button disabled={busy} onClick={() => file.current?.click()}>
      <Icon icon={faUpload} />Choose layout</button>
    <input hidden type="file" ref={file} accept=".json,application/json" onChange={e => {
      const selected = e.target.files?.[0];
      if (selected) read(selected);
      e.target.value = '';
    }} />
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {review && changes && <MacroDialog title="Review layout" close={() => {if (!busy) setReview(null);}}>
      <p>{name} · {changes.reduce((a, b) => a + b, 0)} key changes · {macroChanges} macro changes</p>
      <table><tbody>{changes.map((count, layer) =>
        <tr key={layer}><th>Layer {layer}</th><td>{count} changed</td></tr>)}</tbody></table>
      <p>Restoring downloads a copy of your current layout first, then writes these settings to the keyboard.</p>
      <footer>
        <button disabled={busy} onClick={() => setReview(null)}>Cancel</button>
        <button disabled={busy} className="primary" onClick={restore}>{busy ? 'Restoring…' : 'Restore layout'}</button>
      </footer>
    </MacroDialog>}
  </Panel>;
}
