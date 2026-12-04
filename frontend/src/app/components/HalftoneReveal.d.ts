import type { CSSProperties } from 'react';

// Type declarations for the vendored HalftoneReveal.jsx (React Bits) — the JS source
// stays untouched; TypeScript resolves this file for imports of './HalftoneReveal'.
export interface HalftoneRevealProps {
  src?: string;
  fit?: 'contain' | 'cover';
  mode?: 'mono' | 'duotone' | 'color';
  shape?: 'dot' | 'ellipse' | 'square' | 'diamond' | 'line' | 'cross';
  cellSize?: number;
  angle?: number;
  dotScale?: number;
  inkColor?: string;
  accentColor?: string;
  paperColor?: string;
  contrast?: number;
  brightness?: number;
  invert?: boolean;
  roughness?: number;
  misregistration?: number;
  revealRadius?: number;
  softness?: number;
  linger?: number;
  reverse?: boolean;
  wander?: boolean;
  clickBurst?: boolean;
  intro?: boolean;
  className?: string;
  style?: CSSProperties;
}

declare const HalftoneReveal: (props: HalftoneRevealProps) => JSX.Element;

export default HalftoneReveal;
