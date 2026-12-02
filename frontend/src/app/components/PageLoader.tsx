import { Spinner } from './Spinner';

// ตัวโหลดระดับหน้า — วงแหวนสีแบรนด์ + ข้อความ ใช้ตอนโหลดข้อมูลทั้งหน้า
// (ในปุ่มกดใช้ Spinner ตัวเล็กเหมือนเดิม)
export function PageLoader({ message = 'กำลังโหลด…' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16">
      <Spinner size={28} className="text-[#0066B3]" />
      <p className="text-sm text-[#6B7280]">{message}</p>
    </div>
  );
}
