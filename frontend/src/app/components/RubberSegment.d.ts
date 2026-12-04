import type { ReactNode } from 'react';

// Type declarations for the vendored RubberSegment.jsx (React Bits) — the JS source
// stays untouched; TypeScript resolves this file for imports of './RubberSegment'.
export interface RubberSegmentItem {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
}

export interface RubberSegmentProps {
  items: (string | RubberSegmentItem)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  trackColor?: string;
  thumbColor?: string;
  textColor?: string;
  activeTextColor?: string;
  size?: 'sm' | 'md' | 'lg';
  radius?: number;
  inset?: number;
  equalSlots?: boolean;
  stretch?: number;
  squash?: number;
  speed?: number;
  glide?: number;
  draggable?: boolean;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

declare const RubberSegment: (props: RubberSegmentProps) => JSX.Element;

export default RubberSegment;
