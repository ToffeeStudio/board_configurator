import {createSelector, createSlice, PayloadAction} from '@reduxjs/toolkit';
import {MODULE_FILTER} from 'src/utils/toffee_studio/module-via';
import {MacroInfo, readLibrary} from 'src/utils/toffee_studio/named-macros';
import {KeyboardAPI} from 'src/utils/keyboard-api';
import {getMacroAPI, isDelaySupported} from 'src/utils/macro-api';
import {
  expressionToSequence,
  optimizedSequenceToRawSequence,
  rawSequenceToOptimizedSequence,
  sequenceToExpression,
} from 'src/utils/macro-api/macro-api.common';
import {RawKeycodeSequence} from 'src/utils/macro-api/types';
import type {ConnectedDevice} from '../types/types';
import {
  getSelectedConnectedDevice,
  getSelectedKeyboardAPI,
} from './devicesSlice';
import type {AppThunk, RootState} from './index';

type MacrosState = {
  library: MacroInfo[];
  preview: {keys: number[]; dirty: boolean} | null;
  busy: boolean;
  ast: RawKeycodeSequence[];
  macroBufferSize: number;
  macroCount: number;
  isFeatureSupported: boolean;
};

const macrosInitialState: MacrosState = {
  ast: [],
  library: [],
  preview: null,
  busy: false,
  macroBufferSize: 0,
  macroCount: 0,
  isFeatureSupported: true,
};

const macrosSlice = createSlice({
  name: 'macros',
  initialState: macrosInitialState,
  reducers: {
    showMacroPreview(state, action: PayloadAction<MacrosState['preview']>) {
      state.preview = action.payload;
    },
    setLayoutBusy(state, action: PayloadAction<boolean>) {
      state.busy = action.payload;
    },
    loadMacrosSuccess: (
      state,
      action: PayloadAction<{
        library: MacroInfo[];
        ast: RawKeycodeSequence[];
        macroBufferSize: number;
        macroCount: number;
      }>,
    ) => {
      state.isFeatureSupported = true;
      state.library = action.payload.library;
      state.ast = action.payload.ast;
      state.macroBufferSize = action.payload.macroBufferSize;
      state.macroCount = action.payload.macroCount;
    },
    saveMacrosSuccess: (
      state,
      action: PayloadAction<{ast: RawKeycodeSequence[]; library: MacroInfo[]}>,
    ) => {
      state.ast = action.payload.ast;
      state.library = action.payload.library;
    },
    setMacrosNotSupported: () => {
      return {...macrosInitialState, isFeatureSupported: false};
    },
  },
});

export const {showMacroPreview, setLayoutBusy, loadMacrosSuccess, saveMacrosSuccess, setMacrosNotSupported} =
  macrosSlice.actions;

export default macrosSlice.reducer;

export const loadMacros =
  (connectedDevice: ConnectedDevice): AppThunk =>
  async (dispatch, getState) => {
    const {protocol} = connectedDevice;
    if (protocol < 8) {
      dispatch(setMacrosNotSupported());
    } else {
      try {
        const state = getState();
        const api = getSelectedKeyboardAPI(state) as KeyboardAPI;
        const macroApi = getMacroAPI(protocol, api);
        if (macroApi) {
          const sequences = await macroApi.readRawKeycodeSequences();
          const macroBufferSize = await api.getMacroBufferSize();
          const macroCount = await api.getMacroCount();
          if (sequences.length !== macroCount) throw new Error('Incomplete macro data');
          const library = await readLibrary(connectedDevice, sequences);
          if (getSelectedKeyboardAPI(getState()) !== api) return;
          dispatch(
            loadMacrosSuccess({ast: sequences, macroBufferSize, macroCount, library}),
          );
        }
      } catch (err) {
        const active = getSelectedConnectedDevice(getState());
        if (active && active.path === connectedDevice.path) dispatch(setMacrosNotSupported());
      }
    }
  };

export const saveMacros =
  (connectedDevice: ConnectedDevice, macros: string[]): AppThunk =>
  async (dispatch, getState) => {
    const state = getState();
    const api = getSelectedKeyboardAPI(state) as KeyboardAPI;
    const {protocol} = connectedDevice;
    const macroApi = getMacroAPI(protocol, api);
    if (macroApi) {
      const sequences = macros.map((expression) => {
        const optimizedSequence = expressionToSequence(expression);
        const rawSequence = optimizedSequenceToRawSequence(optimizedSequence);
        return rawSequence;
      });
      await macroApi.writeRawKeycodeSequences(sequences);
      const library = await readLibrary(connectedDevice, sequences);
      dispatch(saveMacrosSuccess({ast: sequences, library}));
    }
  };

export const getIsMacroFeatureSupported = (state: RootState) =>
  state.macros.isFeatureSupported;

export const getMacroNames = createSelector(
  (state: RootState) => state.macros.library,
  library => library.map(info => info.name),
);
export const getAST = (state: RootState) => state.macros.ast;
export const getMacroBufferSize = (state: RootState) =>
  state.macros.macroBufferSize;
export const getMacroCount = (state: RootState) => state.macros.macroCount;

export const getExpressions = createSelector(getAST, (sequences) =>
  sequences.map((sequence) => {
    const optimizedSequence = rawSequenceToOptimizedSequence(sequence);
    const expression = sequenceToExpression(optimizedSequence);
    return expression;
  }),
);

export const getIsDelaySupported = createSelector(
  getSelectedConnectedDevice,
  (device) => !!device && isDelaySupported(device.protocol),
);

export const getModuleEditorEnabled = createSelector(getSelectedConnectedDevice,
  device => !!device && device.vendorId === MODULE_FILTER.vendorId &&
    device.productId === MODULE_FILTER.productId && device.protocol >= 11,
);

export function canLeaveLayout({busy, preview}: MacrosState) {
  return !busy && (!preview?.dirty || window.confirm('Discard unsaved macro changes?'));
}
