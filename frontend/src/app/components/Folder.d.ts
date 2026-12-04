import type { CSSProperties, ReactNode } from 'react';

// Type declarations for the vendored Folder.jsx (React Bits) — the JS source
// stays untouched; TypeScript resolves this file for imports of './Folder'.
export type FolderItemData = {
  title?: string;
  description?: string;
  image?: string;
  alt?: string;
  content?: ReactNode;
};

export type FolderItem = string | number | FolderItemData;

export interface FolderProps {
  items?: FolderItem[];
  children?: ReactNode;
  mode?: 'flap' | 'book';
  variant?: 'solid' | 'glass' | 'matte';
  color?: string;
  paperColor?: string;
  label?: string;
  tabPosition?: 'left' | 'center' | 'right';
  layout?: 'spread' | 'stack' | 'row';
  size?: number;
  openOn?: 'click' | 'hover';
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onItemClick?: (item: FolderItem, index: number) => void;
  onItemDrop?: (item: FolderItem, index: number, inside: boolean) => void;
  draggable?: boolean;
  zoomOnClick?: boolean;
  peek?: boolean;
  intro?: boolean;
  tilt?: number;
  bounce?: number;
  speed?: number;
  frost?: number;
  closeOnOutsideClick?: boolean;
  theme?: 'dark' | 'light';
  className?: string;
  style?: CSSProperties;
}

declare const Folder: (props: FolderProps) => JSX.Element;

export default Folder;
