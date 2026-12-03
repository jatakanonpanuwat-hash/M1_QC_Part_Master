import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Search, Trash2 } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { deletePart, exportUrl, getGroups, getParts } from '../utils/apiClient';
import type { PartGroup, PartMaster, PartStatus } from '../types/part';
import { comparePartNo } from '../lib/dates';
import { useShiftSelect } from '../lib/useShiftSelect';
import { useDeleteKey } from '../lib/useDeleteKey';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { PARTS_COLUMNS, PartsTable } from '../components/PartsTable';
import { PageLoader } from '../components/PageLoader';
import { Confirm } from '../components/Confirm';
import { useAdminSecret } from '../components/AdminSecret';
import { toast } from '../components/Toast';
import { Card } from '../components/ui/card';

type StatusFilter = 'all' | PartStatus;
type ProcessFilter = 'all' | 'Sorting 100%' | 'Inspection';
type SortKey = 'expire' | 'part';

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

export function PartsPage() {
  const [searchParams] = useSearchParams();
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [groups, setGroups] = useState<PartGroup[]>([]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(searchParams.get('group') || 'all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [process, setProcess] = useState<ProcessFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('expire');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secret] = useAdminSecret();

  const reload = () => {
    setLoading(true);
    Promise.all([getParts(), getGroups()])
      .then(([p, g]) => {
        setParts(p);
        setGroups(g);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

  // เปลี่ยนตัวกรอง/ข้อมูลมาใหม่ → กลับหน้า 1
  useEffect(() => {
    setPage(1);
  }, [query, group, status, process, sortKey, parts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = parts.filter(
      (p) =>
        (!q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q)) &&
        (group === 'all' || p.group_no === group) &&
        (status === 'all' || p.status === status) &&
        (process === 'all' || p.process === process)
    );
    list.sort((a, b) =>
      sortKey === 'expire'
        ? a.expire_date.localeCompare(b.expire_date)
        : comparePartNo(a.part_no, b.part_no)
    );
    return list;
  }, [parts, query, group, status, process, sortKey]);

  // แบ่งหน้า — ติ๊กเลือกทั้งหมด = ทั้งหน้าที่เห็น, รายการที่ติ๊กไว้ไม่หายเมื่อเปลี่ยนหน้า
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageItems = filtered.slice(pageStart, pageStart + pageSize);

  // ติ๊กเลือกทีละแถว / ทั้งหมดที่เห็น (ลบหลายรายการ) — กด Shift ค้าง = เลือกเป็นช่วงถึงแถวนี้
  const [trackShift, resetShift] = useShiftSelect();
  const toggleOne = (partNo: string, index: number, shift: boolean) => {
    const range = trackShift(index, shift);
    setSelected((prev) => {
      const next = new Set(prev);
      if (range) range.forEach((i) => next.add(pageItems[i].part_no));
      else if (next.has(partNo)) next.delete(partNo);
      else next.add(partNo);
      return next;
    });
  };
  const toggleAll = (selectAll: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (selectAll) pageItems.forEach((p) => next.add(p.part_no));
      else pageItems.forEach((p) => next.delete(p.part_no));
      return next;
    });

  // เปลี่ยนหน้า/ข้อมูล → ลืมจุดเริ่มช่วง (index อ้างถึงแถวที่เห็นเท่านั้น)
  useEffect(() => {
    resetShift();
  }, [safePage, pageSize, filtered, resetShift]);

  // กด Delete = เปิดยืนยันลบรายการที่ติ๊กไว้
  useDeleteKey(selected.size > 0 && !busy && !confirmDelete, () => setConfirmDelete(true));
  const sortedSelected = [...selected].sort(comparePartNo);

  const onBulkDelete = async () => {
    setBusy(true);
    const failed: string[] = [];
    for (const no of sortedSelected) {
      try {
        await deletePart(no, secret);
      } catch (err) {
        failed.push(`${no} (${err instanceof Error ? err.message : 'ผิดพลาด'})`);
      }
    }
    setBusy(false);
    setConfirmDelete(false);
    setSelected(new Set());
    reload();
    if (failed.length === 0) toast(`ย้าย ${sortedSelected.length} รายการลงถังขยะแล้ว`);
    else
      toast(
        `ย้ายลงถังขยะแล้ว ${sortedSelected.length - failed.length} รายการ ไม่สำเร็จ ${failed.length}: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}`
      );
  };

  const selectClass =
    'pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

  if (loading) return <PageLoader columns={PARTS_COLUMNS} filters={5} table="parts" />;
  if (error) {
    return (
      <p className="text-sm text-[#DC2626]">
        {error} — ตรวจว่า backend รันอยู่ที่ port 5000 แล้ว
      </p>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.div>
        <Card>
      {/* หัว: จำนวน + ปุ่ม */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <h2 className="text-sm font-semibold">
          ทั้งหมด <span className="text-[#0066B3]">{filtered.length}</span>
          <span className="font-normal text-[#6B7280]"> / {parts.length} รายการ</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <a href={exportUrl('xlsx', group)} download>
            <Button variant="outline" size="sm">
              <FileSpreadsheet size={14} /> Excel
            </Button>
          </a>
          <Link to={group === 'all' ? '/parts/new' : `/parts/new?group=${encodeURIComponent(group)}`}>
            <Button size="sm">
              <Plus size={14} /> สร้าง Part ใหม่
            </Button>
          </Link>
          {selected.size > 0 && (
            <Button size="sm" variant="destructive" onClick={() => setConfirmDelete(true)} disabled={busy}>
              <Trash2 size={14} /> ลบที่เลือก ({selected.size})
            </Button>
          )}
        </div>
      </div>

      {/* ค้นหา + กรอง + เรียง */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
        <div className="relative w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหา Part No / Part Name"
            className="pl-8"
          />
        </div>
        <select value={group} onChange={(e) => setGroup(e.target.value)} className={selectClass}>
          <option value="all">กลุ่ม: ทั้งหมด</option>
          {groups.map((g) => (
            <option key={g.group_no} value={g.group_no}>
              {g.group_no} ({g.count})
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={selectClass}>
          <option value="all">สถานะ: ทั้งหมด</option>
          <option value="Active">Active</option>
          <option value="Expiring">ใกล้หมดอายุ</option>
          <option value="Expired">หมดอายุแล้ว</option>
        </select>
        <select value={process} onChange={(e) => setProcess(e.target.value as ProcessFilter)} className={selectClass}>
          <option value="all">Process: ทั้งหมด</option>
          <option value="Sorting 100%">Sorting 100%</option>
          <option value="Inspection">Inspection</option>
        </select>
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className={`${selectClass} sm:ml-auto`}>
          <option value="expire">เรียงตาม: Expire</option>
          <option value="part">เรียงตาม: Part No</option>
        </select>
      </div>

      <PartsTable
        key={`${safePage}-${pageSize}`}
        parts={pageItems}
        selected={selected}
        onToggle={toggleOne}
        onToggleAll={toggleAll}
        onDropTrash={(partNos) => {
          setSelected(new Set(partNos));
          setConfirmDelete(true);
        }}
      />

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

      {confirmDelete && (
        <Confirm
          title={`ลบ ${sortedSelected.length} รายการที่เลือก?`}
          message={`รายการที่จะลบ: ${sortedSelected.slice(0, 8).join(', ')}${sortedSelected.length > 8 ? ` และอีก ${sortedSelected.length - 8} รายการ` : ''} — ย้ายลงถังขยะ กู้คืนได้ภายหลัง`}
          confirmLabel="ลบทั้งหมด"
          onConfirm={onBulkDelete}
          onCancel={() => setConfirmDelete(false)}
          busy={busy}
        />
      )}
        </Card>
      </motion.div>
    </MotionConfig>
  );
}
