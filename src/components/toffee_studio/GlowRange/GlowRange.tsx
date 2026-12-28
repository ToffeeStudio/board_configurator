import React from 'react';
import { RangeInput } from './GlowRangeStyledComponents';
import { useAppSelector } from 'src/store/hooks';
import { getSelectedTheme } from 'src/store/settingsSlice';

interface GlowRangeProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'> {
  onChange: (value: number) => void;
}

const GlowRange: React.FC<GlowRangeProps> = ({ onChange, value, min = 0, max = 100, ...props }) => {
  const theme = useAppSelector(getSelectedTheme);

  // Theme mappings for Eclipse Halo style
  const trackColor = theme.glow[4];
  const thumbBg = theme.glow[5];
  const thumbBorder = theme.glow[4];
  const glowColor = theme.glow[0];

  const curr = Number(value) || 0;
  const minVal = Number(min);
  const maxVal = Number(max);
  const percent = ((curr - minVal) * 100) / (maxVal - minVal);

  return (
    <div style={{ display: 'flex', alignItems: 'center', width: '200px' }}>
      <RangeInput
        {...props}
        min={min}
        max={max}
        value={value}
        $percent={percent}
        $trackColor={trackColor}
        $thumbBg={thumbBg}
        $thumbBorder={thumbBorder}
        $glowColor={glowColor}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
};

export default GlowRange;
