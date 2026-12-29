import React, {useState, useEffect, useMemo} from 'react';
import styled from 'styled-components';
import ChippyLoader from '../chippy-loader';
import {ConfigureBasePane} from './pane';
import {
  CustomFeaturesV2,
  getLightingDefinition,
  isVIADefinitionV2,
  isVIADefinitionV3,
  VIADefinitionV2,
  VIADefinitionV3,
} from '@the-via/reader';
import {Grid, IconContainer, MenuCell, ConfigureFlexCell, SubmenuRow} from './grid';
import * as Keycode from './configure-panes/keycode';
import * as Macros from './configure-panes/macros';
import * as Layouts from './configure-panes/layouts';
import * as Lighting from './configure-panes/lighting';
import * as SaveLoad from './configure-panes/save-load';
import * as RotaryEncoder from './configure-panes/custom/satisfaction75';
import {makeCustomMenus} from './configure-panes/custom/menu-generator';
import GlowTooltip from '../toffee_studio/GlowTooltip/GlowTooltip';
import {useAppSelector} from 'src/store/hooks';
import {getSelectedDefinition} from 'src/store/definitionsSlice';
import {
  clearSelectedKey,
  getLoadProgress,
  getNumberOfLayers,
  setConfigureKeyboardIsSelectable,
} from 'src/store/keymapSlice';
import {useDispatch} from 'react-redux';
import {getV3MenuComponents} from 'src/store/menusSlice';
import {createPortal} from 'react-dom';
import {ModuleBackup} from './configure-panes/module-backup';
import {HeaderActions} from './configure-panes/macro-style';
import {MacroEditor} from './configure-panes/macro-editor';
import {getSelectedDevicePath} from 'src/store/devicesSlice';
import {canLeaveLayout, getModuleEditorEnabled, getIsMacroFeatureSupported} from 'src/store/macrosSlice';
import {useAppDispatch} from 'src/store/hooks';
import { GlowingMenu } from '../toffee_studio/GlowingMenu/GlowingMenu';
import {glass, tabLift} from '../toffee_studio/halo/halo-style';

// --- STYLED COMPONENTS MOVED OUTSIDE ---

const HorizontalMenuContainer = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: center;
  padding: 10px 0;
  background: transparent;
  pointer-events: all;
  flex-wrap: wrap;
  position: relative;
  z-index: 1;
`;

// Halo Stage glass panel around the selected menu.
const ContentPanel = styled.div`
  ${glass}
  flex: 1;
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: #44566c transparent;
  &:has([data-macro-editor]) { border-radius: 0; background: none; border: 0; box-shadow: none; backdrop-filter: none; }
  pointer-events: all;
  position: relative;
  border-radius: 20px;
`;

// We extend Grid here to preserve the "display: grid" context for children
// like SubmenuCell and OverflowCell, while applying the animation to the container.
const PaneAnimationGrid = styled(Grid)`
  grid-template-columns: min-content minmax(0, 1fr);
  height: 100%;
  width: 100%;
  ${tabLift}
`;

// ---------------------------------------

const Rows = [
  Keycode,
  Macros,
  Layouts,
  Lighting,
  SaveLoad,
  RotaryEncoder,
  ...makeCustomMenus([]),
];
function getCustomPanes(customFeatures: CustomFeaturesV2[]) {
  if (
    customFeatures.find((feature) => feature === CustomFeaturesV2.RotaryEncoder)
  ) {
    return [RotaryEncoder];
  }
  return [];
}

const getRowsForKeyboard = (): typeof Rows => {
  const showMacros = useAppSelector(getIsMacroFeatureSupported);
  const v3Menus = useAppSelector(getV3MenuComponents);
  const selectedDefinition = useAppSelector(getSelectedDefinition);
  const numberOfLayers = useAppSelector(getNumberOfLayers);

  if (!selectedDefinition) {
    return [];
  } else if (isVIADefinitionV2(selectedDefinition)) {
    return getRowsForKeyboardV2(selectedDefinition, showMacros, numberOfLayers);
  } else if (isVIADefinitionV3(selectedDefinition)) {
    return [
      ...filterInferredRows(selectedDefinition, showMacros, numberOfLayers, [
        Keycode,
        Layouts,
        Macros,
        SaveLoad,
      ]),
      ...v3Menus,
    ];
  } else {
    return [];
  }
};

const filterInferredRows = (
  selectedDefinition: VIADefinitionV3 | VIADefinitionV2,
  showMacros: boolean,
  numberOfLayers: number,
  rows: typeof Rows,
): typeof Rows => {
  const {layouts} = selectedDefinition;
  let removeList: typeof Rows = [];
  // LAYOUTS IS INFERRED, filter out if doesn't exist
  if (
    !(layouts.optionKeys && Object.entries(layouts.optionKeys).length !== 0)
  ) {
    removeList = [...removeList, Layouts];
  }

  if (numberOfLayers === 0) {
    removeList = [...removeList, Keycode, SaveLoad];
  }

  if (!showMacros) {
    removeList = [...removeList, Macros];
  }
  let filteredRows = rows.filter(
    (row) => !removeList.includes(row),
  ) as typeof Rows;
  return filteredRows;
};

const getRowsForKeyboardV2 = (
  selectedDefinition: VIADefinitionV2,
  showMacros: boolean,
  numberOfLayers: number,
): typeof Rows => {
  let rows: typeof Rows = [Keycode, Layouts, Macros, SaveLoad];
  if (isVIADefinitionV2(selectedDefinition)) {
    const {lighting, customFeatures} = selectedDefinition;
    const {supportedLightingValues} = getLightingDefinition(lighting);
    if (supportedLightingValues.length !== 0) {
      rows = [...rows, Lighting];
    }
    if (customFeatures) {
      rows = [...rows, ...getCustomPanes(customFeatures)];
    }
  }
  return filterInferredRows(
    selectedDefinition,
    showMacros,
    numberOfLayers,
    rows,
  );
};

export const ConfigurePane = () => {
  const selectedDefinition = useAppSelector(getSelectedDefinition);
  const loadProgress = useAppSelector(getLoadProgress);

  const showLoader = !selectedDefinition || loadProgress !== 1;
  if (showLoader) {
    return null; // The global loader overlay will be visible
  }

  return (
    <ConfigureBasePane>
      <ConfigureGrid />
    </ConfigureBasePane>
  );
};

const ConfigureGrid = () => {
  const dispatch = useAppDispatch();

  const [selectedRow, setRow] = useState(0);
  const KeyboardRows = getRowsForKeyboard();
  const moduleEditor = useAppSelector(getModuleEditorEnabled);
  const devicePath = useAppSelector(getSelectedDevicePath);
  const macros = useAppSelector(state => state.macros);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  React.useLayoutEffect(() => setActions(document.getElementById('configure-actions')), []);
  const backup = KeyboardRows.indexOf(SaveLoad);
  function selectRow(idx: number) {
    if (idx !== selectedRow && canLeaveLayout(macros)) {
      dispatch(clearSelectedKey());
      setRow(idx);
    }
  }
  const SelectedPane = KeyboardRows[selectedRow]?.Pane;
  const selectedTitle = KeyboardRows[selectedRow]?.Title;

  useEffect(() => {
    if (selectedTitle !== 'Keymap' && !(moduleEditor && selectedTitle === Macros.Title)) {
      dispatch(setConfigureKeyboardIsSelectable(false));
    } else {
      dispatch(setConfigureKeyboardIsSelectable(true));
    }
  }, [selectedTitle, moduleEditor, dispatch]);

  // Memoize menu items to prevent array reference changes on re-renders
  const menuItems = useMemo(() => 
    (KeyboardRows || []).map((row) => (row.Title as string) || 'Unknown'),
  [KeyboardRows]);

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', pointerEvents: 'none' }}>
        {moduleEditor && actions && backup >= 0 && createPortal(
          <HeaderActions>
            <button onClick={() => selectRow(backup)} aria-pressed={selectedRow === backup}>
              Backup &amp; Restore
            </button>
          </HeaderActions>, actions)}
        <HorizontalMenuContainer>
          <GlowingMenu 
            items={menuItems} 
            selectedIndex={selectedRow}
            onChange={selectRow}
          />
        </HorizontalMenuContainer>

        <ContentPanel>
          {SelectedPane && (
            <PaneAnimationWrapper key={selectedRow}>
              {moduleEditor && selectedTitle === Macros.Title
                ? <MacroEditor key={devicePath} />
                : moduleEditor && selectedRow === backup
                ? <ModuleBackup key={devicePath} />
                : <SelectedPane />}
            </PaneAnimationWrapper>
          )}
        </ContentPanel>
      </div>
    </>
  );
};

// Re-using the animation wrapper from design.tsx/others for consistent transition
const PaneAnimationWrapper = styled.div`
  height: 100%;
  width: 100%;
  ${tabLift}
`;
