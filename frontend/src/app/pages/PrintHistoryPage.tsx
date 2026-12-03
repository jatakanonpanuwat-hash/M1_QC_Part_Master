import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Eye, Printer, RotateCw, ScrollText, Search } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { rowMotion } from '../lib/motion';
import { getPrintHistory, type PrintHistoryEntry, type PrintKind } from '../utils/apiClient';
import { formatDateThai } from '../lib/dates';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { PrintPreviewModal } from '../components/PrintPreviewModal';
import { PageLoader } from '../components/PageLoader';

type KindFilter = 'all' | PrintKind;

const KIND_TH: Record<PrintKind, string> = {
  list: 'ใบสรุป',
  forms: 'ฟอร์ม',
};

// ปุ่มเลขหน้าแบบย่อ (1 2 … 5 6 7 … 19 20) — เกิน 7 หน้าค่อยย่อ
function pageWindow(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const nums = [...new Set([1, 2, current - 1, current, current + 1, total - 1, total])]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}


// ลิงก์เปิดหน้า print ตามที่เคยพิมพ์ไว้ (แถวเก่าไม่มี params = null = ปุ่มใช้ไม่ได้)
function printUrl(l: PrintHistoryEntry, autoprint: boolean): string | null {
  const p = l.params;
  if (!p) return null;
  if (l.kind === 'forms') {
    const nos = (p.part_nos || []).map((n) => encodeURIComponent(n)).join(',');
    if (!nos) return null;
    const layout = p.layout === '8up' ? '8up' : 'single';
    return `/print?tab=forms&layout=${layout}&select=${nos}${autoprint ? '&autoprint=1' : '&view=doc'}`;
  }
  const q = new URLSearchParams({ tab: 'list' });
  if (p.group && p.group !== 'all') q.set('group', p.group);
  if (p.status && p.status !== 'all') q.set('status', p.status);
  if (p.sort && p.sort !== 'part') q.set('sort', p.sort);
  if (autoprint) q.set('autoprint', '1');
  else q.set('view', 'doc');
  return `/print?${q.toString()}`;
}

export function formatTimestamp(s: string): string {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const date = formatDateThai(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  );
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} ${time}`;
}

// หน้าประวัติการสั่งพิมพ์ใบเอกสาร — 200 ครั้งล่าสุด (เริ่มบันทึกตั้งแต่เปิดใช้ฟีเจอร์นี้)
export function PrintHistoryPage() {
  const [logs, setLogs] = useState<PrintHistoryEntry[]>([]);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<PrintHistoryEntry | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    getPrintHistory(200, kind === 'all' ? undefined : kind)
      .then(setLogs)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, [kind]);

  // เปลี่ยนตัวกรอง/ข้อมูลมาใหม่ → กลับหน้า 1
  useEffect(() => {
    setPage(1);
  }, [query, kind, logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      (l.details || '').toLowerCase().includes(q) ||
      (l.employee_name || '').toLowerCase().includes(q) ||
      (l.employee_id || '').toLowerCase().includes(q)
    );
  }, [logs, query]);

  // แบ่งหน้า
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);

  if (loading) return <PageLoader columns={['วันเวลา', 'ผู้พิมพ์', 'ประเภท', 'รายละเอียด', 'จัดการ']} />;

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-[#DC2626]">{loadError}</p>
        <Button type="button" variant="secondary" onClick={reload}>
          ลองใหม่
        </Button>
      </div>
    );
  }

  const selectClass =
    'pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

  return (
    <MotionConfig reducedMotion="user">
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ScrollText size={16} className="text-[#0066B3]" />
          ประวัติการพิมพ์ <span className="text-[#0066B3]">{filtered.length}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as KindFilter)} className={selectClass}>
            <option value="all">ประเภท: ทั้งหมด</option>
            <option value="list">ใบสรุป</option>
            <option value="forms">ฟอร์ม</option>
          </select>
          <div className="relative w-full sm:w-64">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาคนพิมพ์ / รายละเอียด"
              className="pl-8"
            />
          </div>
          <Button variant="outline" size="sm" onClick={reload} title="โหลดใหม่">
            <RotateCw size={14} /> โหลดใหม่
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#6B7280]">
          {logs.length === 0 ? 'ยังไม่มีประวัติการพิมพ์' : 'ไม่พบรายการที่ค้นหา'}
        </p>
      ) : (
        <div className="max-h-[calc(100vh-15rem)] overflow-auto">
          <table className="w-full min-w-200 text-left text-sm">
            <thead>
              <tr className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-white text-xs text-[#6B7280]">
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">วันเวลา</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ผู้พิมพ์</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ประเภท</th>
                <th className="px-4 py-2.5 font-medium">รายละเอียด</th>
                <th className="px-4 py-2.5 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((l, i) => {
                const canPreview = printUrl(l, false) !== null;
                const reprint = printUrl(l, true);
                return (
                  <motion.tr
                    key={l.id}
                    {...rowMotion(i)}
                    className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px]">
                      {formatTimestamp(l.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {l.employee_name || l.employee_id || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className="inline-block rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#0066B3]">
                        {KIND_TH[l.kind] || l.kind}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{l.details || '—'}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {canPreview ? (
                          <button
                            type="button"
                            onClick={() => setPreviewEntry(l)}
                            title="ดูตัวอย่างเอกสาร"
                            className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
                          >
                            <Eye size={16} />
                          </button>
                        ) : (
                          <span
                            title="แถวเก่าไม่มีข้อมูลสำหรับดูตัวอย่าง"
                            className="rounded-md p-1.5 text-[#6B7280] opacity-30"
                          >
                            <Eye size={16} />
                          </span>
                        )}
                        {reprint ? (
                          <Link
                            to={reprint}
                            title="พิมพ์ซ้ำ"
                            className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
                          >
                            <Printer size={16} />
                          </Link>
                        ) : (
                          <span
                            title="แถวเก่าไม่มีข้อมูลสำหรับพิมพ์ซ้ำ"
                            className="rounded-md p-1.5 text-[#6B7280] opacity-30"
                          >
                            <Printer size={16} />
                          </span>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-[#6B7280]">
            <span>
              แสดง {pageStart + 1}–{Math.min(pageStart + pageSize, filtered.length)} จาก{' '}
              {filtered.length} รายการ
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className={selectClass}
              aria-label="จำนวนต่อหน้า"
            >
              {[50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {n} / หน้า
                </option>
              ))}
            </select>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage === 1}
                aria-label="หน้าก่อน"
                className="rounded-md border border-[#E5E7EB] bg-white p-1.5 text-[#111111] hover:border-[#0066B3] hover:text-[#0066B3] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#E5E7EB] disabled:hover:text-[#111111]"
              >
                <ChevronLeft size={16} />
              </button>
              {pageWindow(safePage, totalPages).map((n, i) =>
                n === '…' ? (
                  <span key={`gap-${i}`} className="px-1 text-sm text-[#9CA3AF]">
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    aria-label={`หน้า ${n}`}
                    aria-current={n === safePage ? 'page' : undefined}
                    className={`h-8 min-w-8 rounded-md border px-2 text-sm ${
                      n === safePage
                        ? 'border-[#0066B3] bg-[#0066B3] font-medium text-white'
                        : 'border-[#E5E7EB] bg-white text-[#111111] hover:border-[#0066B3] hover:text-[#0066B3]'
                    }`}
                  >
                    {n}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage === totalPages}
                aria-label="หน้าถัดไป"
                className="rounded-md border border-[#E5E7EB] bg-white p-1.5 text-[#111111] hover:border-[#0066B3] hover:text-[#0066B3] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#E5E7EB] disabled:hover:text-[#111111]"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {previewEntry && (
          <PrintPreviewModal entry={previewEntry} onClose={() => setPreviewEntry(null)} />
        )}
      </AnimatePresence>
    </Card>
    </MotionConfig>
  );
}
