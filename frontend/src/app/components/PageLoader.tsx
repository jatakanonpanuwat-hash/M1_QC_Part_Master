// ตัวโหลดระดับหน้า — โครงร่างกระพริบตามเลย์เอาต์จริง ลดอาการหน้ากระตุกตอนข้อมูลมา
// table = หัวการ์ด + แถวกรอง + ตาราง (หัวตารางใช้ของจริง จะได้ตรงกันเสมอ)
// dashboard = การ์ดสถิติ + การ์ดรายการตามหน้าแดชบอร์ด
// (ในปุ่มกดใช้ Spinner ตัวเล็กเหมือนเดิม)
import { Card } from './ui/card';

// แถบโครงร่างสีเทา — pulse รวมที่พ่อ ไม่ใส่ทีละแถบ
function Bar({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block bg-[#E5E7EB] ${className}`} />;
}

// ความกว้างเซลล์สลับกันตามคอลัมน์ — ดูเหมือนข้อมูลจริง ไม่ใช่แท่งเท่ากันหมด
const CELL_WIDTHS = ['w-16', 'w-10', 'w-44', 'w-24', 'w-20', 'w-28', 'w-14', 'w-24', 'w-12', 'w-20', 'w-16'];

// กระพริบเฉพาะตอน OS ไม่ได้เปิดลดแอนิเมชัน (แบบเดียวกับ Spinner)
const PULSE = 'motion-safe:animate-pulse';

function TableSkeleton({
  columns,
  rows,
  filters,
  kind,
  checkbox,
}: {
  columns: string[];
  rows: number;
  filters: number;
  kind: 'parts' | 'plain';
  checkbox: boolean;
}) {
  const dense = kind === 'parts';
  const showCheck = dense || checkbox;
  const cell = dense ? 'px-3 py-2' : 'px-4 py-2.5';
  // ไม่ส่ง columns มา = ใช้หัวเทาแทน จะได้ไม่พัง
  const heads: (string | null)[] = columns.length > 0 ? columns : [null, null, null, null, null];
  const last = heads.length - 1;

  return (
    <Card className="overflow-hidden">
      {/* หัวการ์ด: ชื่อ + ปุ่ม */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3 ${PULSE}`}>
        <Bar className="h-4 w-36 rounded" />
        <div className="flex gap-2">
          <Bar className="h-8 w-20 rounded-md" />
          <Bar className="h-8 w-28 rounded-md" />
        </div>
      </div>

      {/* แถวค้นหา + ตัวกรอง (มีเฉพาะหน้าที่ส่ง filters มา) */}
      {filters > 0 && (
        <div className={`flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 ${PULSE}`}>
          <Bar className="h-9 w-full rounded-md sm:w-64" />
          {Array.from({ length: Math.max(0, filters - 1) }).map((_, i) => (
            <Bar key={i} className="h-9 w-32 rounded-md" />
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className={dense ? 'w-full text-left text-sm' : 'w-full min-w-200 text-left text-sm'}>
          <thead>
            <tr
              className={`border-b border-[#E5E7EB] text-xs text-[#6B7280] ${
                dense ? 'shadow-[inset_0_-2px_0_#0066B3]' : ''
              }`}
            >
              {showCheck && (
                <th className={`w-10 ${cell}`}>
                  <Bar className="h-4 w-4 rounded-sm" />
                </th>
              )}
              {heads.map((h, i) => (
                <th
                  key={h ?? `s-${i}`}
                  className={`whitespace-nowrap ${cell} font-medium ${
                    i === last && !dense ? 'text-right' : ''
                  }`}
                >
                  {h ?? <Bar className="h-3 w-16 rounded" />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={PULSE}>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r} className="border-b border-[#E5E7EB] last:border-0">
                {showCheck && (
                  <td className={cell}>
                    <Bar className="h-4 w-4 rounded-sm" />
                  </td>
                )}
                {heads.map((h, i) => (
                  <td key={h ?? `s-${i}`} className={cell}>
                    <Bar
                      className={`h-4 rounded ${CELL_WIDTHS[(r * 3 + i) % CELL_WIDTHS.length]}${
                        i === last && !dense ? ' ml-auto' : ''
                      }`}
                    />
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

// การ์ดรายการแบบหน้าแดชบอร์ด — หัว + แถว (รหัส / ชื่อ ... ป้าย / ลูกศร)
function ListCardSkeleton({ rows }: { rows: number }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <Bar className="h-4 w-44 rounded" />
        <Bar className="h-8 w-56 rounded-md" />
      </div>
      <ul className="divide-y divide-[#E5E7EB]">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex min-w-0 items-center gap-3">
              <Bar className="h-4 w-16 shrink-0 rounded" />
              <Bar className="h-4 w-24 rounded sm:w-40" />
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <Bar className="h-6 w-20 rounded-full" />
              <Bar className="h-4 w-4 rounded" />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// การ์ดแยกตามกลุ่ม — แถว (ชื่อกลุ่ม / แท่ง / จำนวน)
function GroupCardSkeleton() {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <Bar className="h-4 w-32 rounded" />
      </div>
      <ul className="space-y-1 p-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 rounded-md px-2 py-1.5">
            <Bar className="h-3 w-10 shrink-0 rounded" />
            <Bar className="h-2 flex-1 rounded-full" />
            <Bar className="h-3 w-8 shrink-0 rounded" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className={`space-y-6 ${PULSE}`}>
      {/* แถวสถิติ 4 การ์ด */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="relative overflow-hidden px-5 py-4">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-[#E5E7EB]" />
            <Bar className="h-8 w-16 rounded" />
            <Bar className="mt-2 h-3 w-24 rounded" />
          </Card>
        ))}
      </div>

      <ListCardSkeleton rows={4} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ListCardSkeleton rows={6} />
        </div>
        <GroupCardSkeleton />
      </div>
    </div>
  );
}

export function PageLoader({
  message = 'กำลังโหลด…',
  variant = 'table',
  columns = [],
  rows = 8,
  filters = 0,
  table = 'plain',
  checkbox = false,
}: {
  message?: string;
  variant?: 'table' | 'dashboard';
  columns?: string[];
  rows?: number;
  filters?: number;
  table?: 'parts' | 'plain';
  checkbox?: boolean;
}) {
  return (
    <div role="status" aria-label={message}>
      <span className="sr-only">{message}</span>
      {variant === 'dashboard' ? (
        <DashboardSkeleton />
      ) : (
        <TableSkeleton columns={columns} rows={rows} filters={filters} kind={table} checkbox={checkbox} />
      )}
    </div>
  );
}
