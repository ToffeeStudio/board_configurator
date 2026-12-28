import React from 'react';
import { ToggleWrapper, ToggleKnob } from './GlowToggleStyledComponents';
import { useAppSelector } from 'src/store/hooks';
import { getSelectedTheme } from 'src/store/settingsSlice';

interface GlowToggleProps {
  value: boolean;
  onChange: (newValue: boolean) => void;
  className?: string;
  style?: React.CSSProperties;
}

const GlowToggle: React.FC<GlowToggleProps> = ({ value, onChange, className, style }) => {
  const theme = useAppSelector(getSelectedTheme);

  const knobBg = theme.glow[5];
  const structureColor = theme.glow[4];
  const glowColor = theme.glow[0];

  return (
    <ToggleWrapper
      className={className}
      style={style}
      $trackColor={structureColor}
      onClick={(e) => {
        e.preventDefault();
        onChange(!value);
      }}
    >
      <ToggleKnob 
        $active={value} 
        $knobBg={knobBg}
        $knobBorderInactive={structureColor}
        $glowColor={glowColor}
      />
    </ToggleWrapper>
  );
};

export default GlowToggle;
