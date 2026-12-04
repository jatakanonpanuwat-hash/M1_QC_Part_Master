import type { ReactNode } from 'react';

// Type declarations for the vendored GlideSelect.jsx (React Bits) — the JS source
// stays untouched (lucide icons swapped in for Hugeicons); TypeScript resolves
// this file for imports of './GlideSelect'.
export interface GlideSelectOption {
  value: string;
  label: ReactNode;
  tag?: string;
}

export interface GlideSelectProps {
  options?: (string | GlideSelectOption)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, option: GlideSelectOption) => void;
  placeholder?: string;
  showTags?: boolean;
  accentColor?: string;
  surfaceColor?: string;
  highlightColor?: string;
  textColor?: string;
  size?: 'sm' | 'md' | 'lg';
  radius?: number;
  menuWidth?: number;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'right';
  popDuration?: number;
  glideDuration?: number;
  rememberPosition?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

declare const GlideSelect: (props: GlideSelectProps) => JSX.Element;

export default GlideSelect;
