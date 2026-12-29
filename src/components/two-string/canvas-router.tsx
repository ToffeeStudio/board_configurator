import {DefinitionVersionMap, KeyColorType} from '@the-via/reader';
import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {shallowEqual} from 'react-redux';
import {
  getCustomDefinitions,
  getSelectedDefinition,
  getSelectedKeyDefinitions,
} from 'src/store/definitionsSlice';
import {useAppDispatch, useAppSelector} from 'src/store/hooks';
import {
  clearSelectedKey,
  getConfigureKeyboardIsSelectable,
  getLoadProgress,
  updateSelectedKey,
} from 'src/store/keymapSlice';
import {
  getDesignDefinitionVersion,
  getSelectedTheme,
} from 'src/store/settingsSlice';
import {OVERRIDE_HID_CHECK} from 'src/utils/override';
import {useSize} from 'src/utils/use-size';
import {
  calculateKeyboardFrameDimensions,
  CSSVarObject,
} from 'src/utils/keyboard-rendering';
import styled from 'styled-components';
import {getToffeeLighting} from 'src/store/toffeeLightingSlice';
import {BadgePreview} from '../toffee_studio/halo/badge-preview';
import {UnderglowPreview} from '../toffee_studio/halo/underglow-preview';
import {tabLift} from '../toffee_studio/halo/halo-style';
import {useLocation} from 'wouter';
import {ConfigureKeyboard} from '../n-links/keyboard/configure';
import {Design} from '../n-links/keyboard/design';
import {Test} from '../n-links/keyboard/test';
import {LayerControl} from '../panes/configure-panes/layer-control';
import KeyboardCaseImg from '../../assets/images/case.webp';

// Called from the connect screen: fetch and decode the case image and load the legend fonts while
// the user connects, so the board appears whole. The image is kept so it stays in memory.
let preloadedCase: HTMLImageElement | undefined;
export function preloadBoard() {
  if (preloadedCase) return;
  preloadedCase = new Image();
  preloadedCase.src = KeyboardCaseImg;
  preloadedCase.decode().catch((error) => console.warn('Board case image preload failed:', error));
  document.fonts.load('600 16px Archivo');
  document.fonts.load('16px Symbola', '←');
}

// The board (canvas keycaps and case overlay) shows on Configure and, read-only, on Lighting.
const LIGHTING_PATH = '/toffee-lighting';
const isBoardPage = (path: string) => path === '/' || path === LIGHTING_PATH;

const Toolbar = styled.div`
  position: relative;
  z-index: 15;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 100%;
  padding: 0 8px;
  #trigger-controls { flex: 1; min-width: 0; }
  @media (max-width: 1020px) {
    padding: 0;
    gap: 6px;
    flex-direction: column;
    justify-content: center;
    #trigger-controls { flex: none; width: 100%; }
    #trigger-controls:empty { display: none; }
  }
`;

const BoardTools = styled.div`
  flex: 0 0 72px;
  @media (max-width: 1020px) { flex-basis: 102px; }
  @media (max-width: 540px) { flex-basis: 122px; }
`;

// Keep the board fixed and fade only the light. CSS reverses from the current
// opacity if the user switches pages again before the transition finishes.
const BoardStage = styled.div`
  [data-board-light], [data-case-bloom] {
    transition: opacity 460ms cubic-bezier(.32, 0, .22, 1);
  }
  [data-board-light] { opacity: 0; }
  [data-case-bloom] { opacity: 1; }
  &[data-lit="true"] {
    [data-board-light] { opacity: 1; }
    [data-case-bloom] { opacity: 0; }
  }
`;

const KeyboardBG = styled.div<{
  onClick: () => void;
  $color: string;
  $visible: boolean;
}>`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: transparent;
  opacity: ${(props) => (props.$visible ? 1 : 0)};
`;

const caseTint = {
  blue: 'hue-rotate(-45deg) saturate(.393) brightness(1.09) contrast(1.135)',
  white: 'grayscale(1) brightness(1.52) contrast(1.045)',
  black: 'grayscale(.94) brightness(.53) contrast(1.15)',
  neutral: 'grayscale(1)',
};
// Trace the case once. The inverse clip isolates the ambient light baked into the WebP.
const outline = '27.8% 44%, 28.05% 43.16%, 71.52% 43.16%, 71.79% 44%, 71.75% 70.58%, 71.62% 70.78%, 28% 70.78%, 27.86% 70.58%, 27.8% 44%';
const CaseOverlay = styled.div<{$edition: keyof typeof caseTint}>`
  position: absolute;
  z-index: 10;
  mix-blend-mode: screen;
  pointer-events: none;
  /* Tint only the case art. The separate LED overlay keeps its own colours. */
  filter: ${props => caseTint[props.$edition]};
  background-image: url(${KeyboardCaseImg});
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  clip-path: polygon(${outline});
  &[data-case-bloom] {
    clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${outline});
  }
`;

const PaneAnimationWrapper = styled.div<{$board: boolean}>`
  height: 100%;
  width: 100%;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  ${props => !props.$board && tabLift}
`;

// Helper to calculate scaling factors
const useKeyboardLayoutStats = (containerRect: DOMRect | null) => {
  const keys = useAppSelector(getSelectedKeyDefinitions);
  
  return useMemo(() => {
    if (!keys || !keys.length || !containerRect) return null;

    const {width, height} = calculateKeyboardFrameDimensions(keys);
    const containerHeight = containerRect.height;
    const minPadding = 35;
    
    const pxWidth = (CSSVarObject.keyWidth + CSSVarObject.keyXSpacing) * width - CSSVarObject.keyXSpacing + minPadding * 2;
    const pxHeight = (CSSVarObject.keyHeight + CSSVarObject.keyYSpacing) * height - CSSVarObject.keyYSpacing + minPadding * 2;

    const ratio = Math.min(
      Math.min(1, containerRect.width / pxWidth),
      containerHeight / pxHeight
    ) || 1;

    const finalScale = ratio * 0.95;

    return {
      scaledWidth: pxWidth * finalScale,
      scaledHeight: pxHeight * finalScale,
      ratio: finalScale,
    };
  }, [keys, containerRect]);
};

export const CanvasRouter = () => {
  const [path] = useLocation();
  const body = useRef(document.body);
  const containerRef = useRef<HTMLDivElement>(null);
  const lighting = path === LIGHTING_PATH;
  const hasLighting = useAppSelector(state => !!getToffeeLighting(state).zones);
  const edition = useAppSelector(state => getToffeeLighting(state).capabilities?.edition);
  const loadProgress = useAppSelector(getLoadProgress);
  const dispatch = useAppDispatch();
  
  const [absoluteRect, setAbsoluteRect] = useState<DOMRect | null>(null);
  
  // We keep this just to ensure the component updates if the body resizes
  const dimensions = useSize(body); 
  
  useLayoutEffect(() => {
    let animationFrameId: number;

    const updateRect = () => {
      if (containerRef.current) {
        const newRect = containerRef.current.getBoundingClientRect();
        
        setAbsoluteRect(prev => {
          if (!prev) return newRect;
          if (
            prev.x === newRect.x && 
            prev.y === newRect.y && 
            prev.width === newRect.width && 
            prev.height === newRect.height
          ) {
            return prev;
          }
          return newRect;
        });
      }
      animationFrameId = requestAnimationFrame(updateRect);
    };

    updateRect(); // Start

    return () => cancelAnimationFrame(animationFrameId); // Cleanup
  }, []);

  const localDefinitions = Object.values(useAppSelector(getCustomDefinitions));
  const selectedDefinition = useAppSelector(getSelectedDefinition);
  const definitionVersion = useAppSelector(getDesignDefinitionVersion);
  const theme = useAppSelector(getSelectedTheme);
  const accentColor = useMemo(() => theme[KeyColorType.Accent].c, [theme]);
  
  const showLoader = isBoardPage(path) && (!selectedDefinition || loadProgress !== 1);
  const versionDefinitions: DefinitionVersionMap[] = useMemo(
    () =>
      localDefinitions.filter(
        (definitionMap) => definitionMap[definitionVersion],
      ),
    [localDefinitions, definitionVersion],
  );
  
  const hideDesignScene = '/design' === path && !versionDefinitions.length;
  // Only the keymap gates the 2D board. It used to wait for the 3D loader's progress too, which only
  // the 3D models' startup download (no longer made) ever completed.
  const hideConfigureScene = isBoardPage(path) && (!selectedDefinition || loadProgress !== 1);
  const terrainOnClick = useCallback(() => {
    if (true) {
      dispatch(updateSelectedKey(null));
    }
  }, [dispatch]);
  const showAuthorizeButton = 'hid' in navigator || OVERRIDE_HID_CHECK;

  const ALLOWED_CANVAS_ROUTES = ['/', LIGHTING_PATH, '/test', '/design', '/debug'];
  const showCanvas = ALLOWED_CANVAS_ROUTES.includes(path);

  const hideCanvasScene =
    !showAuthorizeButton ||
    !showCanvas ||
    hideDesignScene ||
    hideConfigureScene;
  const configureKeyboardIsSelectable = useAppSelector(getConfigureKeyboardIsSelectable);
  const hideTerrainBG = showLoader;

  // --- OVERLAY CALCULATION START ---
  const layoutStats = useKeyboardLayoutStats(absoluteRect);
  
  let overlayStyle: React.CSSProperties = { display: 'none' };

  if (isBoardPage(path) && layoutStats && absoluteRect && !hideCanvasScene && !hideTerrainBG) {
    const offsetX = 4 * layoutStats.ratio;
    const offsetY = -86 * layoutStats.ratio;

    // Calculate center relative to the container since position is absolute
    const containerCenterX = absoluteRect.width / 2 + offsetX;
    const containerCenterY = absoluteRect.height / 2 + offsetY;

    const overlayWidth = layoutStats.scaledWidth * 2.21;
    const overlayHeight = layoutStats.scaledHeight * 3.46;

    // We calculate Top/Left explicitly to avoid using transform: translate(-50%, -50%)
    // This frees up the transform property for the tab animation.
    overlayStyle = {
      display: 'block',
      width: overlayWidth,
      height: overlayHeight,
      left: containerCenterX - overlayWidth / 2,
      top: containerCenterY - overlayHeight / 2,
    };
  }
  // --- OVERLAY CALCULATION END ---

  return (
    <>
      {isBoardPage(path) && !hideCanvasScene && (
        <BoardTools>
          {!lighting && <Toolbar><LayerControl /><div id="trigger-controls" /></Toolbar>}
        </BoardTools>
      )}
      <BoardStage
        data-lit={lighting && hasLighting}
        style={{
          height: isBoardPage(path) ? 'auto' : 430,
          flex: isBoardPage(path) ? '1 1 0' : undefined,
          minHeight: isBoardPage(path) ? 145 : undefined,
          // Space for light beyond the case. The case and keys measure this same box.
          margin: isBoardPage(path) ? '0 0 10px' : undefined,
          width: '100%',
          top: path === '/test' || isBoardPage(path) ? 0 : 50,
          transform: hideCanvasScene
            ? !hideTerrainBG
              ? 'translateY(-500px)'
              : !dimensions
              ? ''
              : `translateY(${-300 + dimensions!.height / 2}px)`
            : '',
          position: hideCanvasScene && !hideTerrainBG ? 'absolute' : 'relative',
          overflow: 'visible',
          // No z-index here: without its own stacking context, the case overlay's screen blend
          // reaches the Halo ambient light behind the page, so its black surround stays clear.
          visibility: hideCanvasScene && !hideTerrainBG ? 'hidden' : 'visible',
        }}
        onClick={(evt) => {
          if ((evt.target as any).nodeName !== 'CANVAS')
            dispatch(clearSelectedKey());
        }}
        ref={containerRef}
      >
        {hideCanvasScene ? null : (
          <>
            <KeyboardBG
              onClick={terrainOnClick}
              $color={accentColor}
              $visible={!hideTerrainBG}
            />
            {isBoardPage(path) && layoutStats && !hideTerrainBG && (
              <UnderglowPreview scale={layoutStats.ratio / 0.95} lighting={lighting} />
            )}
            <CaseOverlay $edition={edition ?? 'neutral'} data-edition={edition ?? 'neutral'} style={overlayStyle} />
            <CaseOverlay $edition={edition ?? 'neutral'} data-case-bloom aria-hidden="true" style={overlayStyle} />
            {isBoardPage(path) && <BadgePreview style={overlayStyle} lighting={lighting} />}
            
            <KeyboardGroup
              containerDimensions={absoluteRect}
              configureKeyboardIsSelectable={configureKeyboardIsSelectable}
              loadProgress={loadProgress}
            />
          </>
        )}
      </BoardStage>
    </>
  );
};

const KeyboardGroupContainer = styled.div`
  z-index: 2;
  display: block;
  white-space: nowrap;
  height: 100%;
  width: 100%;
  position: absolute;
  top: 0;
  left: 0;
`;

const KeyboardGroup = React.memo((props: any) => {
  const {configureKeyboardIsSelectable, containerDimensions} = props;
  const [path] = useLocation();

  let ComponentToRender = null;

  switch (path) {
    case '/':
      ComponentToRender = (
        <ConfigureKeyboard
          dimensions={containerDimensions}
          selectable={configureKeyboardIsSelectable}
          nDimension={'2D'}
        />
      );
      break;
    case LIGHTING_PATH:
      ComponentToRender = (
        <ConfigureKeyboard dimensions={containerDimensions} selectable={false} nDimension={'2D'} />
      );
      break;
    case '/test':
      ComponentToRender = (
        <Test dimensions={containerDimensions} nDimension={'2D'} />
      );
      break;
    case '/design':
      ComponentToRender = (
        <Design dimensions={containerDimensions} nDimension={'2D'} />
      );
      break;
    default:
      ComponentToRender = null;
  }

  return (
    <KeyboardGroupContainer>
      {ComponentToRender && (
        <PaneAnimationWrapper $board={isBoardPage(path)}>
          {ComponentToRender}
        </PaneAnimationWrapper>
      )}
    </KeyboardGroupContainer>
  );
}, shallowEqual);
