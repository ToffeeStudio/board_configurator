import type {AppThunk} from './index';
import {getSelectedConnectedDevice, getSelectedKeyboardAPI} from './devicesSlice';
import {getSelectedDefinition, getBasicKeyToByte} from './definitionsSlice';
import {getSelectedRawLayers, saveKeymapSuccess} from './keymapSlice';
import {saveMacrosSuccess, setLayoutBusy} from './macrosSlice';
import {getMacroAPI, isDelaySupported} from 'src/utils/macro-api';
import type {RawKeycodeSequence} from 'src/utils/macro-api/types';
import {MacroInfo, validateActions, writeLibrary} from 'src/utils/toffee_studio/named-macros';

export type ModuleLayout = {
  layers: number[][];
  ast: RawKeycodeSequence[];
  library: MacroInfo[];
};

const equal = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => b[i] === v);

// The firmware rewrites all slots together. Check for external edits before
// writing, verify readback, and restore the old values on a partial failure.
export const saveModuleLayout = (next: ModuleLayout): AppThunk<Promise<string>> =>
  async (dispatch, getState) => {
    const state = getState();
    const device = getSelectedConnectedDevice(state);
    const api = getSelectedKeyboardAPI(state);
    const definition = getSelectedDefinition(state);
    const macros = state.macros;
    if (!api || !device || !definition || macros.busy || !macros.isFeatureSupported)
      throw new Error('Connect your keyboard and wait for it to finish loading.');
    const {basicKeyToByte} = getBasicKeyToByte(state);
    const macroApi = getMacroAPI(device.protocol, api);
    const before = getSelectedRawLayers(state).map(layer => layer.keymap);
    if (next.ast.length !== macros.macroCount || next.library.length !== macros.macroCount ||
        next.layers.length !== before.length || next.layers.some((l, i) => l.length !== before[i].length))
      throw new Error('Layout does not match this keyboard.');
    next.ast.forEach(sequence => validateActions(sequence, basicKeyToByte, isDelaySupported(device.protocol)));
    const previous = macroApi.rawKeycodeSequencesToMacroBytes(macros.ast);
    const bytes = macroApi.rawKeycodeSequencesToMacroBytes(next.ast);
    if (bytes.length > macros.macroBufferSize)
      throw new Error('Macro memory is full. Remove some steps and try again.');

    const {matrix} = definition;
    const changes = next.layers.flatMap((map, layer) => map.flatMap((value, i) =>
      value === before[layer][i] ? [] : [{layer, row: Math.floor(i / matrix.cols),
        col: i % matrix.cols, old: before[layer][i], value}]));
    const readBytes = async (length: number) => (await api.getMacroBytes()).slice(0, length);
    const stale = new Error('Your keyboard changed. Reconnect before saving.');
    dispatch(setLayoutBusy(true));
    try {
      if (!equal(previous, await readBytes(previous.length))) throw stale;
      for (const layer of new Set(changes.map(change => change.layer))) {
        if (!equal(before[layer], await api.readRawMatrix(matrix, layer))) throw stale;
      }
      if (api !== getSelectedKeyboardAPI(getState())) throw stale;
      const rewrite = !equal(bytes, previous);
      let attempted = 0;
      let ast = macros.ast;
      try {
        if (rewrite) {
          await api.setMacroBytes(bytes);
          ast = await macroApi.readRawKeycodeSequences();
          if (!equal(bytes, macroApi.rawKeycodeSequencesToMacroBytes(ast))) throw new Error('Could not verify macro actions.');
        }
        for (const {layer, row, col, value} of changes) {
          attempted++;
          await api.setKey(layer, row, col, value);
          if (await api.getKey(layer, row, col) !== value) throw new Error('Could not verify the trigger.');
        }
      } catch (error) {
        try {
          for (const {layer, row, col, old} of changes.slice(0, attempted).reverse()) {
            await api.setKey(layer, row, col, old);
          }
          if (rewrite) await api.setMacroBytes(previous);
        } catch {
          throw new Error('Save interrupted. Reconnect and check your keyboard before continuing.');
        }
        throw error;
      }
      if (api !== getSelectedKeyboardAPI(getState())) throw stale;
      dispatch(saveKeymapSuccess({devicePath: device.path,
        layers: next.layers.map(keymap => ({keymap, isLoaded: true}))}));
      dispatch(saveMacrosSuccess({ast, library: next.library}));
      try {
        await writeLibrary(device, ast, next.library);
        return '';
      } catch {
        return 'Saved to keyboard. Browser storage is unavailable. Export a backup to keep names.';
      }
    } finally {
      dispatch(setLayoutBusy(false));
    }
  };
