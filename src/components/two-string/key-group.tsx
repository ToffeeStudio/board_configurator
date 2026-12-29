import {useContext, useMemo} from 'react';
import {FrontCanvas} from '../toffee_studio/halo/front-canvas';
import {getBasicKeyToByte} from 'src/store/definitionsSlice';
import {useAppDispatch, useAppSelector} from 'src/store/hooks';
import {getSelectedKey} from 'src/store/keymapSlice';
import {getExpressions, getMacroNames, getModuleEditorEnabled} from 'src/store/macrosSlice';
import {getToffeeLighting} from 'src/store/toffeeLightingSlice';
import {getSelectedTheme} from 'src/store/settingsSlice';
import {DisplayMode, KeyGroupProps, KeysKeys} from 'src/types/keyboard-rendering';
import {getRGB, themeColour} from 'src/utils/color-math';
import {
  calculateKeyboardFrameDimensions,
  CSSVarObject,
  getComboKeyProps,
} from 'src/utils/keyboard-rendering';
import {dolchLabel, keycapLook} from 'src/utils/toffee_studio/dolch-keycaps';
import {useSkipFontCheck} from 'src/utils/use-skip-font-check';
import styled from 'styled-components';
import {Color} from 'three';
import {
  getKeycapSharedProps,
  getKeysKeys,
  getLabels,
} from '../n-links/key-group';
import {CaseInsideBorder} from './case';
import {Keycap} from './unit-key/keycap';

const KeyGroupContainer = styled.div<{height: number; width: number}>`
  position: absolute;
  top: ${(p) => CaseInsideBorder * 1.5}px;
  left: ${(p) => CaseInsideBorder * 1.5}px;
`;

const getPosition = (x: number, y: number): [number, number, number] => [
  x - CSSVarObject.keyWidth / 2,
  y - CSSVarObject.keyHeight / 2,
  0,
];
const getRGBArray = (keyColors: number[][]) => {
  return keyColors.map(([hue, sat]) => {
    const rgbStr = getRGB({
      hue: Math.round((255 * hue) / 360),
      sat: Math.round(255 * sat),
    });
    const srgbStr = `#${new Color(rgbStr).getHexString()}`;
    const keyColor = {c: srgbStr, t: srgbStr};
    return keyColor;
  });
};

export const KeyGroup: React.FC<KeyGroupProps<React.MouseEvent>> = (props) => {
  const frontCanvas = useContext(FrontCanvas);
  const dispatch = useAppDispatch();
  const selectedKey = useAppSelector(getSelectedKey);
  const edition = useAppSelector(state => getToffeeLighting(state).capabilities?.edition);
  const selectedTheme = useAppSelector(getSelectedTheme);
  const macroExpressions = useAppSelector(getExpressions);
  const skipFontCheck = useSkipFontCheck();
  const keyColorPalette = props.keyColors
    ? getRGBArray(props.keyColors)
    : selectedTheme;
  const {basicKeyToByte, byteToKey} = useAppSelector(getBasicKeyToByte);
  const trigger = useAppSelector(state => state.macros.preview);
  const names = useAppSelector(getMacroNames);
  const moduleEditor = useAppSelector(getModuleEditorEnabled);
  const {keys, selectedKey: externalSelectedKey} = props;
  // Lighting accepts visual hover only. Selection stays on Configure.
  const preview = frontCanvas && !props.keyColors;
  const selectedKeyIndex = preview ? null : (externalSelectedKey ?? selectedKey);
  const keysKeys: KeysKeys<React.MouseEvent> = useMemo(() => {
    return getKeysKeys(props, keyColorPalette, dispatch, getPosition);
  }, [
    keys,
    keyColorPalette,
    props.onKeycapPointerDown,
    props.onKeycapPointerOver,
  ]);
  const labels = useMemo(() => {
    return getLabels(props, macroExpressions, basicKeyToByte, byteToKey).map(
      (label, i) => {
        const code = props.matrixKeycodes[i];
        if (moduleEditor && code >= basicKeyToByte._QK_MACRO && code <= basicKeyToByte._QK_MACRO_MAX) {
          const name = names[code - basicKeyToByte._QK_MACRO] || 'Empty macro';
          const short = name.length > 7 ? name.slice(0, 6) + '…' : name;
          return {label: short, centerLabel: short, size: .86, key: name, macroExpression: name};
        }
        if (trigger && code > basicKeyToByte._QK_MOMENTARY && code <= basicKeyToByte._QK_MOMENTARY_MAX) {
          const fn = 'Fn' + (code - basicKeyToByte._QK_MOMENTARY);
          return {label: fn, centerLabel: fn, key: fn, size: 1};
        }
        return dolchLabel(label, code, basicKeyToByte);
      },
    );
  }, [keys, props.matrixKeycodes, names, moduleEditor, !!trigger, macroExpressions, props.definition, basicKeyToByte]);
  const {width, height} = calculateKeyboardFrameDimensions(keys);
  const elems = useMemo(() => {
    return props.keys.map((k, i) => {
      return k.d ? null : (
        <Keycap
          {...getComboKeyProps(k)}
          {...getKeycapSharedProps(
            k,
            i,
            props,
            keysKeys,
            trigger ? trigger.keys.includes(i) ? i : null : selectedKeyIndex,
            labels,
            skipFontCheck,
          )}
          // VIA's per-key colour painter keeps its painted colours.
          look={props.keyColors ? undefined : keycapLook(k, edition)}
        />
      );
    });
  }, [
    keys,
    selectedKeyIndex,
    trigger,
    edition,
    labels,
    props.pressedKeys,
    props.selectable,
    keyColorPalette,
    props.definition.vendorProductId,
    skipFontCheck,
  ]);
  return (
    <KeyGroupContainer
      data-keycap-edition={props.keyColors ? undefined : edition}
      height={height}
      width={width}
      style={
        {
          pointerEvents: props.selectable || preview ? 'all' : 'none',
          '--key-glow': themeColour(selectedTheme),
        } as React.CSSProperties
      }
    >
      {elems}
      {/* Lighting releases the ref on exit. Keep its last frame for the fade back to Configure. */}
      {props.mode === DisplayMode.Configure && (
        <canvas
          ref={frontCanvas?.[1]}
          data-board-light="front"
          aria-hidden={!preview}
          aria-label="Front lighting preview"
          width={width * CSSVarObject.keyXPos}
          height={height * CSSVarObject.keyYPos}
          style={{position: 'absolute', top: 0, left: 0, pointerEvents: 'none',
            zIndex: 3, mixBlendMode: 'screen'}}
        />
      )}
    </KeyGroupContainer>
  );
};
