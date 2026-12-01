import { LoaderCircle } from 'lucide-react';

// วงล้อหมุนเล็กๆ สำหรับใส่ในปุ่มตอน busy — หยุดหมุนเองถ้า OS เปิดลดแอนิเมชัน
export function Spinner({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <LoaderCircle size={size} className={`shrink-0 motion-safe:animate-spin ${className}`} aria-hidden="true" />
  );
}
