import {useAppDispatch, useAppSelector} from 'src/store/hooks';
import {getNumberOfLayers, getSelectedLayerIndex, setLayer} from 'src/store/keymapSlice';
import styled from 'styled-components';
import {focusRing, HALO} from '../../toffee_studio/halo/halo-style';

const Layers = styled.div`
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  background: #0c111bee;
  border: 1px solid ${HALO.tone}35;
  border-radius: 12px;
  color: ${HALO.muted};
  font-size: 12px;
  font-weight: 600;
  span { padding: 0 8px; }
  button {
    ${focusRing}
    border: 0;
    border-radius: 8px;
    color: ${HALO.text};
    background: transparent;
    width: 32px;
    height: 28px;
    font: inherit;
    cursor: pointer;
    transition: color .15s, background .15s;
    &:hover { background: ${HALO.tone}26; }
    &[aria-pressed=true] { color: #102135; background: ${HALO.accent}; }
  }
`;

export const LayerControl = () => {
  const dispatch = useAppDispatch();
  const count = useAppSelector(getNumberOfLayers);
  const active = useAppSelector(getSelectedLayerIndex);
  return (
    <Layers role="group" aria-label="Keyboard layers">
      <span>Layer</span>
      {Array.from({length: count}, (_, layer) => (
        <button type="button" key={layer} aria-label={'Layer ' + layer}
          aria-pressed={layer === active} onClick={() => dispatch(setLayer(layer))}>
          {layer}
        </button>
      ))}
    </Layers>
  );
};
