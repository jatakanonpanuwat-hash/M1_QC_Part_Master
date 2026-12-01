import { Card } from './ui/card';
import { PARTS_COLUMNS } from './PartsTable';

// โครงทึบแทนหน้ารายการ Part ระหว่างรอข้อมูล — หัวคอลัมน์ของจริง + แถบเทาแทนเนื้อหา
// (กระพริบเฉพาะตอน motion-safe เคารพคนเปิดลดแอนิเมชันใน OS)
const BAR_WIDTHS = ['85%', '55%', '90%', '60%', '70%', '65%', '65%', '60%', '50%', '70%', '60%'];

export function PartsPageSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Card>
      {/* หัว: จำนวน + ปุ่ม */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <div className="h-5 w-40 rounded bg-[#E5E7EB]" />
        <div className="flex gap-2">
          <div className="h-8 w-20 rounded-md bg-[#E5E7EB]" />
          <div className="h-8 w-32 rounded-md bg-[#E5E7EB]" />
        </div>
      </div>

      {/* ค้นหา + กรอง */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
        <div className="h-9 w-full rounded-md bg-[#E5E7EB] sm:w-64" />
        <div className="h-9 w-32 rounded-md bg-[#E5E7EB]" />
        <div className="h-9 w-32 rounded-md bg-[#E5E7EB]" />
        <div className="h-9 w-36 rounded-md bg-[#E5E7EB]" />
      </div>

      {/* ตาราง */}
      <div
        className="max-h-[calc(100vh-15rem)] overflow-hidden motion-safe:animate-pulse"
        role="status"
        aria-label="กำลังโหลดรายการ Part"
      >
        <span className="sr-only">กำลังโหลด…</span>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-white text-left text-xs text-[#6B7280] shadow-[inset_0_-2px_0_#0066B3]">
              {PARTS_COLUMNS.map((c) => (
                <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r} className="border-b border-[#E5E7EB]">
                {PARTS_COLUMNS.map((c, i) => (
                  <td key={c} className="px-3 py-2">
                    <div className="h-4 rounded bg-[#E5E7EB]" style={{ width: BAR_WIDTHS[i % BAR_WIDTHS.length] }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
