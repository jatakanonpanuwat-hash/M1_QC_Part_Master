import type { ReactNode } from 'react';
import GlideSelect from '../GlideSelect';

export interface AppSelectOption {
  value: string;
  label: ReactNode;
  tag?: string;
}

// Select ทรง GlideSelect ตั้งค่าสีตามธีมเว็บ — ใช้แทน <select> พื้นฐานทุกที่
// (ช่องที่ต้องพิมพ์ค่าเองยังใช้ combobox เดิม)
export function AppSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  ariaLabel,
  menuWidth,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel: string;
  menuWidth?: number;
  className?: string;
}) {
  return (
    <GlideSelect
      options={options}
      value={value}
      onChange={(v) => onChange(v)}
      placeholder={placeholder}
      disabled={disabled}
      ariaLabel={ariaLabel}
      menuWidth={menuWidth}
      className={className}
      size="md"
      surfaceColor="#ffffff"
      textColor="#111111"
      highlightColor="#EFF6FF"
      accentColor="#0066B3"
    />
  );
}
