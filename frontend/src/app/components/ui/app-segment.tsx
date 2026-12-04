import type { ReactNode } from 'react';
import RubberSegment from '../RubberSegment';

export interface AppSegmentOption {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
}

// ปุ่มสลับแบบ RubberSegment ตั้งค่าสีตามธีมเว็บ — ใช้แทนปุ่ม toggle คู่
export function AppSegment({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: AppSegmentOption[];
  ariaLabel: string;
}) {
  return (
    <RubberSegment
      items={options}
      value={value}
      onChange={(v) => onChange(v)}
      aria-label={ariaLabel}
      size="md"
      trackColor="#F3F4F6"
      thumbColor="#0066B3"
      textColor="#4B5563"
      activeTextColor="#ffffff"
    />
  );
}
