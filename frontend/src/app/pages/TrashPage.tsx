import { useEffect, useMemo, useState } from 'react';
import { Search, Trash2, Undo2 } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { rowMotion } from '../lib/motion';
import { CountUp } from '../components/CountUp';
import { destroyPart, emptyTrash, getTrash, restorePart, type TrashPart } from '../utils/apiClient';
import { formatDateThai } from '../lib/dates';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Confirm } from '../components/Confirm';
import { PageLoader } from '../components/PageLoader';
import { toast } from '../components/Toast';

function formatTimestamp(s: string): string {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const date = formatDateThai(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  );
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} ${time}`;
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

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    getTrash()
      .then(setItems)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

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

  if (loading) return <PageLoader />;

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
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#6B7280]">
          {items.length === 0 ? 'ถังขยะว่าง' : 'ไม่พบรายการที่ค้นหา'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-200 text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-xs text-[#6B7280]">
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">Part No</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">กลุ่ม</th>
                <th className="px-4 py-2.5 font-medium">Part Name</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ลบเมื่อ</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">ลบโดย</th>
                <th className="px-4 py-2.5 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => (
                <motion.tr
                  key={p.part_no}
                  {...rowMotion(i)}
                  className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px]">{p.part_no}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs">{p.group_no}</span>
                  </td>
                  <td className="px-4 py-2.5">{p.part_name}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px]">
                    {formatTimestamp(p.deleted_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">{p.deleted_by || '—'}</td>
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
    </Card>
    </MotionConfig>
  );
}
