import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, History, RotateCw, Search } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { rowMotion } from '../lib/motion';
import { getLogs } from '../utils/apiClient';
import type { LogEntry } from '../types/part';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { PageLoader } from '../components/PageLoader';
import { formatTimestamp } from './PrintHistoryPage';

type ActionFilter = 'all' | LogEntry['action'];

const ACTION_TH: Record<string, string> = {
  created: 'สร้าง',
  updated: 'แก้ไข',
  deleted: 'ลบ',
  restored: 'กู้คืน',
  import: 'นำเข้า',
  'auto-deleted': 'ลบอัตโนมัติ',
};

const ACTION_BADGE: Record<string, string> = {
  created: 'bg-[#EFF6FF] text-[#0066B3]',
  updated: 'bg-slate-100 text-slate-600',
  deleted: 'bg-red-50 text-[#DC2626]',
  restored: 'bg-amber-50 text-amber-800',
  import: 'bg-[#F3F4F6] text-[#374151]',
  'auto-deleted': 'bg-red-50 text-[#DC2626]',
};

function ActionBadge({ action }: { action: string }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
        ACTION_BADGE[action] || 'bg-slate-100 text-slate-600'
      }`}
    >
      {ACTION_TH[action] || action}
    </span>
  );
}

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

// หน้าประวัติการใช้งาน — ใครทำอะไรกับ Part ไหน (200 รายการล่าสุด อ่านอย่างเดียว)
export function LogsPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<ActionFilter>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    getLogs(200)
      .then(setLogs)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

  // เปลี่ยนตัวกรอง/ข้อมูลมาใหม่ → กลับหน้า 1
  useEffect(() => {
    setPage(1);
  }, [query, action, logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter(
      (l) =>
        (action === 'all' || l.action === action) &&
        (!q ||
          (l.details || '').toLowerCase().includes(q) ||
          (l.employee_name || '').toLowerCase().includes(q) ||
          (l.employee_id || '').toLowerCase().includes(q) ||
          (l.item_id || '').toLowerCase().includes(q) ||
          (l.item_name || '').toLowerCase().includes(q))
    );
  }, [logs, query, action]);

  // แบ่งหน้า
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);

  if (loading)
    return <PageLoader columns={['วันเวลา', 'ผู้ทำ', 'การกระทำ', 'Part', 'รายละเอียด']} />;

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
            <History size={16} className="text-[#0066B3]" />
            Log <span className="text-[#0066B3]">{filtered.length}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as ActionFilter)}
              className={selectClass}
            >
              <option value="all">การกระทำ: ทั้งหมด</option>
              {Object.keys(ACTION_TH).map((a) => (
                <option key={a} value={a}>
                  {ACTION_TH[a]}
                </option>
              ))}
            </select>
            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาคนทำ / Part / รายละเอียด"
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
            {logs.length === 0 ? 'ยังไม่มีประวัติการใช้งาน' : 'ไม่พบรายการที่ค้นหา'}
          </p>
        ) : (
          <div className="max-h-[calc(100vh-15rem)] overflow-auto">
            <table className="w-full min-w-200 text-left text-sm">
              <thead>
                <tr className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-white text-xs text-[#6B7280]">
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">วันเวลา</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">ผู้ทำ</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">การกระทำ</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Part</th>
                  <th className="px-4 py-2.5 font-medium">รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((l, i) => (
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
                      <ActionBadge action={l.action} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {l.item_id ? (
                        <span>
                          <Link
                            to={`/parts/${encodeURIComponent(l.item_id)}`}
                            className="font-mono text-[13px] text-[#0066B3] hover:underline"
                          >
                            {l.item_id}
                          </Link>{' '}
                          <span className="text-xs text-[#6B7280]">{l.item_name}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">{l.details || '—'}</td>
                  </motion.tr>
                ))}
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
      </Card>
    </MotionConfig>
  );
}
