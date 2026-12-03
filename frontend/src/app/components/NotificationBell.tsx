import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Bell, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { dropdown } from '../lib/motion';
import { getParts, getTrash, type TrashPart } from '../utils/apiClient';
import type { PartMaster } from '../types/part';
import { trashDaysLeft } from '../lib/dates';
import { daysLeftText } from './PartsTable';

// เตือนล่วงหน้ากี่วัน (ตัวหมดอายุแล้วกับของครบกำหนดลบเตือนเสมอไม่สนค่านี้)
const URGENCY_DAYS = 7;
const TRASH_URGENCY_DAYS = 7;

function NotifyRow({
  to,
  code,
  name,
  meta,
  tone,
  onNavigate,
}: {
  to: string;
  code: string;
  name: string;
  meta: string;
  tone: 'red' | 'amber';
  onNavigate: () => void;
}) {
  const pill =
    tone === 'red'
      ? 'border-[#DC2626] text-[#DC2626]'
      : 'border-[#D97706] text-[#D97706]';
  return (
    <Link to={to} onClick={onNavigate} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F9FAFB]">
      <span className="w-16 shrink-0 font-mono text-xs">{code}</span>
      <span className="min-w-0 flex-1 truncate text-xs">{name}</span>
      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${pill}`}>{meta}</span>
    </Link>
  );
}

// กระดิ่งแจ้งเตือน — ตัวหมดอายุแล้ว + ตัวเหลือไม่เกิน 7 วัน + ของในถังขยะใกล้โดนลบถาวร
// (โหลดตอนเปิดเว็บ + ทุกครั้งที่กดเปิดดู)
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [expired, setExpired] = useState<PartMaster[]>([]);
  const [urgent, setUrgent] = useState<PartMaster[]>([]);
  const [trashSoon, setTrashSoon] = useState<TrashPart[]>([]);
  const [loading, setLoading] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  const reload = useCallback(() => {
    setLoading(true);
    Promise.all([getParts(), getTrash()])
      .then(([parts, trash]) => {
        const byExpire = (a: PartMaster, b: PartMaster) => a.expire_date.localeCompare(b.expire_date);
        setExpired(parts.filter((p) => p.status === 'Expired').sort(byExpire));
        setUrgent(
          parts.filter((p) => p.status === 'Expiring' && p.days_left <= URGENCY_DAYS).sort(byExpire)
        );
        setTrashSoon(
          trash
            .filter((p) => trashDaysLeft(p.deleted_at) <= TRASH_URGENCY_DAYS)
            .sort((a, b) => trashDaysLeft(a.deleted_at) - trashDaysLeft(b.deleted_at))
        );
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  useEffect(reload, [reload]);

  useEffect(() => {
    if (!open) return;
    reload();
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, reload]);

  const total = expired.length + urgent.length + trashSoon.length;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={total > 0 ? `การแจ้งเตือน (${total} รายการด่วน)` : 'การแจ้งเตือน (ไม่มีรายการด่วน)'}
        title="การแจ้งเตือน"
        className="relative rounded-md p-2 text-[#6B7280] hover:bg-[#F9FAFB]"
      >
        <Bell size={20} />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-semibold text-white">
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            {...dropdown}
            className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-lg border border-[#E5E7EB] bg-white shadow-lg sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-2.5">
              <h2 className="text-sm font-semibold">รายการด่วน</h2>
              <Link
                to="/"
                onClick={() => setOpen(false)}
                className="text-xs text-[#0066B3] hover:underline"
              >
                เปิดแดชบอร์ด
              </Link>
            </div>

            {loading ? (
              <p className="px-4 py-6 text-center text-xs text-[#6B7280]">กำลังโหลด…</p>
            ) : total === 0 ? (
              <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
                <CheckCircle2 size={24} className="text-[#0066B3]" />
                <p className="text-sm font-medium">ไม่มีรายการด่วน</p>
                <p className="text-xs text-[#6B7280]">
                  ไม่มีตัวหมดอายุ ตัวใกล้หมดอายุ และของในถังขยะใกล้ครบกำหนด
                </p>
              </div>
            ) : (
              <div className="max-h-[24rem] overflow-y-auto py-1">
                {expired.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-xs font-semibold text-[#DC2626]">
                      <AlertTriangle size={14} /> หมดอายุแล้ว ({expired.length})
                    </p>
                    {expired.map((p) => (
                      <NotifyRow
                        key={p.part_no}
                        to={`/parts/${encodeURIComponent(p.part_no)}`}
                        code={p.part_no}
                        name={p.part_name}
                        meta={daysLeftText(p.days_left)}
                        tone="red"
                        onNavigate={() => setOpen(false)}
                      />
                    ))}
                  </div>
                )}
                {urgent.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-xs font-semibold text-[#D97706]">
                      <Clock size={14} /> เหลือไม่เกิน {URGENCY_DAYS} วัน ({urgent.length})
                    </p>
                    {urgent.map((p) => (
                      <NotifyRow
                        key={p.part_no}
                        to={`/parts/${encodeURIComponent(p.part_no)}`}
                        code={p.part_no}
                        name={p.part_name}
                        meta={daysLeftText(p.days_left)}
                        tone="amber"
                        onNavigate={() => setOpen(false)}
                      />
                    ))}
                  </div>
                )}
                {trashSoon.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-xs font-semibold text-[#D97706]">
                      <Trash2 size={14} /> ถังขยะใกล้โดนลบถาวร ({trashSoon.length})
                    </p>
                    {trashSoon.map((p) => {
                      const left = trashDaysLeft(p.deleted_at);
                      return (
                        <NotifyRow
                          key={p.part_no}
                          to="/trash"
                          code={p.part_no}
                          name={p.part_name}
                          meta={left <= 0 ? 'ครบกำหนดแล้ว' : `เหลือ ${left} วัน`}
                          tone="amber"
                          onNavigate={() => setOpen(false)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
