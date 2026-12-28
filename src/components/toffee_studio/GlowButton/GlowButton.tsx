import { useState, type PointerEvent } from 'react';
import { gsap } from 'gsap';
import chroma from 'chroma-js';
import { GlowButton, GlowButtonInner, GlowButtonGradient } from './GlowButtonStyledComponents'
import { useAppSelector } from 'src/store/hooks';
import { getSelectedTheme } from 'src/store/settingsSlice';

const brightenColor = (hex: any, percent: any) => {
  // Convert hex to RGB
  let r = parseInt(hex.substring(1, 3), 16);
  let g = parseInt(hex.substring(3, 5), 16);
  let b = parseInt(hex.substring(5, 7), 16);

  // Increase brightness by the given percentage
  r = Math.min(255, Math.floor(r * (1 + percent / 100)));
  g = Math.min(255, Math.floor(g * (1 + percent / 100)));
  b = Math.min(255, Math.floor(b * (1 + percent / 100)));

  // Convert RGB back to hex
  const newHex = `#${((1 << 24) + (r << 16) + (g << 8) + b)
    .toString(16)
    .slice(1)
    .toUpperCase()}`;

  return newHex;
}

export default ({onClick, children, forceOn, sx, square, basic}: any) => {

  const theme = useAppSelector(getSelectedTheme);

  const [hovered, setHovered] = useState(false);
  const glowing = forceOn || hovered;

  const moveGlow = (event: PointerEvent<HTMLDivElement>) => {
    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    gsap.to(button, {
      '--pointer-x': `${x}px`,
      '--pointer-y': `${y}px`,
      duration: 0.6,
    });
    gsap.to(button, {
      '--button-glow': chroma.mix(theme.glow[2], theme.glow[3], x / rect.width).hex(),
      duration: 0.2,
    });
  };

  const borderColor = theme.glow?.[4] || '#fff';
  const borderStyle = basic 
    ? `1px solid ${borderColor}${hovered ? 'FF' : '6D'}`
    : glowing ? `1px solid ${borderColor}00` : `1px solid ${borderColor}FF`;

  return (
    <GlowButton
      className="glow-button"
      style={{
        border: borderStyle,
      }}
      onClick={onClick}
      onPointerMove={basic ? undefined : moveGlow}
      onMouseEnter={()=>setHovered(true)}
      onMouseLeave={()=>setHovered(false)}
      $buttonShineLeft={theme.glow[0]}
      $buttonShineRight={theme.glow[1]}
      $buttonBackground={theme.glow[6]}
      $buttonShadow={theme.glow[7]}
      $square={square}
      $basic={basic}
    >
      <GlowButtonInner
        className="inner"
        $forceOn={forceOn}
        $buttonBrightenedBackground={brightenColor(theme.glow[6], 35)}
        $square={square}
        $basic={basic}
        style={sx}
      >
        {children}
      </GlowButtonInner>
      {!basic && (
        <GlowButtonGradient className="gradient" style={{opacity: glowing ? 1 : 0}} />
      )}
    </GlowButton>
  );
};
