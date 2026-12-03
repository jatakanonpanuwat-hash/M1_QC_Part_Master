import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Trash2, Undo2 } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { rowMotion } from '../lib/motion';
import { CountUp } from '../components/CountUp';
import { destroyPart, emptyTrash, getTrash, restorePart, type TrashPart } from '../utils/apiClient';
import { comparePartNo, formatDateThai, trashDaysLeft, TRASH_RETENTION_DAYS } from '../lib/dates';
import { useShiftSelect } from '../lib/useShiftSelect';
import { useDeleteKey } from '../lib/useDeleteKey';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Confirm } from '../components/Confirm';
import { PageLoader } from '../components/PageLoader';
import { toast } from '../components/Toast';

function TrashDaysLeft({ deletedAt }: { deletedAt: string }) {
  const left = trashDaysLeft(deletedAt);
  return (
    <span className={left <= 7 ? 'font-bold text-[#DC2626]' : 'text-[#6B7280]'}>
      {left <= 0 ? 'ครบกำหนดแล้ว' : `เหลือ ${left} วัน`}
    </span>
  );
}

function formatTimestamp(s: string): string {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const date = formatDateThai(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  );
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} ${time}`;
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


// หน้าถังขยะ — รายการที่ลบแล้ว กู้คืนหรือลบถาวรได้
export function TrashPage() {
  const [items, setItems] = useState<TrashPart[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<TrashPart | null>(null);
  const [destroyTarget, setDestroyTarget] = useState<TrashPart | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmBulkRestore, setConfirmBulkRestore] = useState(false);
  const [confirmBulkDestroy, setConfirmBulkDestroy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    setSelected(new Set());
    getTrash()
      .then(setItems)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

  // เปลี่ยนตัวกรอง/ข้อมูลมาใหม่ → กลับหน้า 1
  useEffect(() => {
    setPage(1);
  }, [query, items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((p) =>
      p.part_no.toLowerCase().includes(q) ||
      p.part_name.toLowerCase().includes(q) ||
      p.group_no.toLowerCase().includes(q) ||
      (p.deleted_by || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  // แบ่งหน้า — ติ๊กเลือกทั้งหมด = ทั้งหน้าที่เห็น, รายการที่ติ๊กไว้ไม่หายเมื่อเปลี่ยนหน้า
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);

  // ติ๊กเลือกทีละแถว / ทั้งหมดที่เห็น (กู้คืนหรือลบถาวรหลายรายการ) — กด Shift ค้าง = เลือกเป็นช่วงถึงแถวนี้
  const [trackShift, resetShift] = useShiftSelect();
  const shiftDown = useRef(false);
  const toggleOne = (partNo: string, index: number, shift: boolean) => {
    const range = trackShift(index, shift);
    setSelected((prev) => {
      const next = new Set(prev);
      if (range) range.forEach((i) => next.add(pageRows[i].part_no));
      else if (next.has(partNo)) next.delete(partNo);
      else next.add(partNo);
      return next;
    });
  };
  const toggleAll = (selectAll: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (selectAll) pageRows.forEach((p) => next.add(p.part_no));
      else pageRows.forEach((p) => next.delete(p.part_no));
      return next;
    });
  const sortedSelected = [...selected].sort(comparePartNo);
  const allChecked = pageRows.length > 0 && pageRows.every((p) => selected.has(p.part_no));
  const someChecked = pageRows.some((p) => selected.has(p.part_no));

  // เปลี่ยนหน้า/ข้อมูล → ลืมจุดเริ่มช่วง (index อ้างถึงแถวที่เห็นเท่านั้น)
  useEffect(() => {
    resetShift();
  }, [safePage, pageSize, filtered, resetShift]);

  // กด Delete = เปิดยืนยันลบถาวรรายการที่ติ๊กไว้ (เฉพาะตอนไม่มีหน้าต่างอื่นเปิดอยู่)
  const anyDialog =
    confirmEmpty || confirmBulkRestore || confirmBulkDestroy || !!restoreTarget || !!destroyTarget;
  useDeleteKey(selected.size > 0 && !busy && !anyDialog, () => setConfirmBulkDestroy(true));

  const onRestore = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    try {
      await restorePart(restoreTarget.part_no);
      toast(`กู้คืน ${restoreTarget.part_no} แล้ว`);
      setRestoreTarget(null);
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'กู้คืนไม่ได้');
    } finally {
      setBusy(false);
    }
  };

  const onDestroy = async () => {
    if (!destroyTarget) return;
    setBusy(true);
    try {
      await destroyPart(destroyTarget.part_no);
      toast(`ลบถาวร ${destroyTarget.part_no} แล้ว`);
      setDestroyTarget(null);
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ลบไม่ได้');
    } finally {
      setBusy(false);
    }
  };

  const onEmpty = async () => {
    setBusy(true);
    try {
      const count = await emptyTrash();
      toast(count > 0 ? `ล้างถังขยะแล้ว (${count} รายการ)` : 'ถังขยะว่างอยู่แล้ว');
      setConfirmEmpty(false);
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ล้างไม่ได้');
    } finally {
      setBusy(false);
    }
  };

  const runBulk = async (
    op: (partNo: string) => Promise<unknown>,
    done: (n: number) => void,
    verb: string
  ) => {
    setBusy(true);
    const failed: string[] = [];
    for (const no of sortedSelected) {
      try {
        await op(no);
      } catch (err) {
        failed.push(`${no} (${err instanceof Error ? err.message : 'ผิดพลาด'})`);
      }
    }
    setBusy(false);
    done(sortedSelected.length);
    setSelected(new Set());
    reload();
    if (failed.length === 0) toast(`${verb} ${sortedSelected.length} รายการแล้ว`);
    else
      toast(
        `${verb}แล้ว ${sortedSelected.length - failed.length} รายการ ไม่สำเร็จ ${failed.length}: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}`
      );
  };

  const onBulkRestore = () =>
    runBulk(restorePart, () => setConfirmBulkRestore(false), 'กู้คืน');

  const onBulkDestroy = () =>
    runBulk(destroyPart, () => setConfirmBulkDestroy(false), 'ลบถาวร');

  if (loading) return <PageLoader columns={['Part No', 'กลุ่ม', 'Part Name', 'ลบเมื่อ', 'ลบโดย', 'เหลืออีก', 'จัดการ']} checkbox />;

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

  return (
    <MotionConfig reducedMotion="user">
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Trash2 size={16} className="text-[#0066B3]" />
          ถังขยะ <span className="text-[#0066B3]"><CountUp value={filtered.length} /></span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหา Part No / ชื่อ / คนลบ"
              className="pl-8"
            />
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setConfirmEmpty(true)}
            disabled={items.length === 0 || busy}
          >
            <Trash2 size={14} /> ล้างถังขยะ
          </Button>
          {selected.size > 0 && (
            <>
              <Button size="sm" variant="outline" onClick={() => setConfirmBulkRestore(true)} disabled={busy}>
                <Undo2 size={14} /> กู้คืนที่เลือก ({selected.size})
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setConfirmBulkDestroy(true)} disabled={busy}>
                <Trash2 size={14} /> ลบถาวรที่เลือก ({selected.size})
              </Button>
            </>
          )}
        </div>
      </div>

      <p className="border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs text-[#6B7280]">
        รายการในถังขยะจะถูกลบถาวรอัตโนมัติหลังครบ {TRASH_RETENTION_DAYS} วัน — กู้คืนก่อนได้ด้วยปุ่มกู้คืน
      </p>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#6B7280]">
          {items.length === 0 ? 'ถังขยะว่าง' : 'ไม่พบรายการที่ค้นหา'}
        </p>
      ) : (
        <div className="max-h-[calc(100vh-15rem)] overflow-auto">
          <table className="w-full min-w-200 text-left text-sm">
            <thead>
              <tr className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-white text-xs text-[#6B7280]">
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = !allChecked && someChecked;
                    }}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="h-4 w-4 align-middle accent-[#0066B3]"
                    aria-label="เลือกทุกรายการที่เห็น"
                  />
                </th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">Part No</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">กลุ่ม</th>
                <th className="px-4 py-2.5 font-medium">Part Name</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ลบเมื่อ</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ลบโดย</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">เหลืออีก</th>
                <th className="px-4 py-2.5 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((p, i) => (
                <motion.tr
                  key={p.part_no}
                  {...rowMotion(i)}
                  className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"
                >
                  <td className="px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(p.part_no)}
                      onClick={(e) => {
                        shiftDown.current = e.shiftKey;
                      }}
                      onChange={() => toggleOne(p.part_no, i, shiftDown.current)}
                      className="h-4 w-4 align-middle accent-[#0066B3]"
                      aria-label={`เลือก ${p.part_no}`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px]">{p.part_no}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs">{p.group_no}</span>
                  </td>
                  <td className="px-4 py-2.5">{p.part_name}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px]">
                    {formatTimestamp(p.deleted_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">{p.deleted_by || '—'}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <TrashDaysLeft deletedAt={p.deleted_at} />
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(p)}
                        disabled={busy}
                        title="กู้คืน"
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3] disabled:opacity-30"
                      >
                        <Undo2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDestroyTarget(p)}
                        disabled={busy}
                        title="ลบถาวร"
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-30"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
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
              className="pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]"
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

      {restoreTarget && (
        <Confirm
          title={`กู้คืน ${restoreTarget.part_no}?`}
          message={`${restoreTarget.part_name} จะกลับไปอยู่ในรายการ Part Master`}
          confirmLabel="กู้คืน"
          tone="default"
          onConfirm={onRestore}
          onCancel={() => setRestoreTarget(null)}
          busy={busy}
        />
      )}

      {destroyTarget && (
        <Confirm
          title={`ลบถาวร ${destroyTarget.part_no}?`}
          message={`${destroyTarget.part_name} จะหายไปตลอดกาล กู้คืนไม่ได้`}
          confirmLabel="ลบถาวร"
          onConfirm={onDestroy}
          onCancel={() => setDestroyTarget(null)}
          busy={busy}
        />
      )}

      {confirmEmpty && (
        <Confirm
          title={`ล้างถังขยะ (${items.length} รายการ)?`}
          message="ทุกรายการในถังขยะจะหายไปตลอดกาล กู้คืนไม่ได้"
          confirmLabel="ล้างถังขยะ"
          onConfirm={onEmpty}
          onCancel={() => setConfirmEmpty(false)}
          busy={busy}
        />
      )}

      {confirmBulkRestore && (
        <Confirm
          title={`กู้คืน ${sortedSelected.length} รายการที่เลือก?`}
          message={`รายการที่จะกู้คืน: ${sortedSelected.slice(0, 8).join(', ')}${sortedSelected.length > 8 ? ` และอีก ${sortedSelected.length - 8} รายการ` : ''} — กลับไปอยู่ในรายการ Part Master`}
          confirmLabel="กู้คืนทั้งหมด"
          tone="default"
          onConfirm={onBulkRestore}
          onCancel={() => setConfirmBulkRestore(false)}
          busy={busy}
        />
      )}

      {confirmBulkDestroy && (
        <Confirm
          title={`ลบถาวร ${sortedSelected.length} รายการที่เลือก?`}
          message={`รายการที่จะลบ: ${sortedSelected.slice(0, 8).join(', ')}${sortedSelected.length > 8 ? ` และอีก ${sortedSelected.length - 8} รายการ` : ''} — หายไปตลอดกาล กู้คืนไม่ได้`}
          confirmLabel="ลบถาวรทั้งหมด"
          onConfirm={onBulkDestroy}
          onCancel={() => setConfirmBulkDestroy(false)}
          busy={busy}
        />
      )}
    </Card>
    </MotionConfig>
  );
}
