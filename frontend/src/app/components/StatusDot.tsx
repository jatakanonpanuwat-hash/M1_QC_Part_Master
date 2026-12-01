import type { PartStatus } from '../types/part';

// สถานะแสดงเป็น "จุดสีเล็กๆ + ข้อความ" เท่านั้น ห้ามใช้ badge พื้นสี (ตามสเปกข้อ 8)
const CONFIG: Record<PartStatus, { dot: string; label: string }> = {
  Active: { dot: 'bg-[#0066B3]', label: 'Active' },
  Expiring: { dot: 'bg-[#D97706]', label: 'ใกล้หมดอายุ' },
  Expired: { dot: 'bg-[#DC2626]', label: 'หมดอายุแล้ว' },
};

export function StatusDot({ status }: { status: PartStatus }) {
  const c = CONFIG[status];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
      <span className={`inline-block h-2 w-2 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
}

export function statusLabel(status: PartStatus): string {
  return CONFIG[status].label;
}
