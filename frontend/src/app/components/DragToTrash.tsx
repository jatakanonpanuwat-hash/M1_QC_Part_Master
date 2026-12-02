import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { SPRING_SMOOTH } from '../lib/motion';
import type { PartMaster } from '../types/part';

// ลากแถวที่ติ๊กไว้ลงถังขยะ — เมาส์: กดแล้วขยับเกิน 8px / ทัช: กดนิ่ง 350ms แล้วลาก
// (ทัชที่ขยับก่อนครบเวลา = สกรอลล์ตามปกติ ไม่เริ่มลาก)
// ระหว่างลากมีโซนถังขยะโผล่กลางล่างจอ ปล่อยบนไอคอน = ส่งรายการให้ parent เปิดยืนยันลบ
// การลบด้วยติ๊ก + ปุ่มแบบเดิมยังอยู่ครบ (คีย์บอร์ด/ผู้ใช้ที่ไม่ลาก)

const MOUSE_START_PX = 8;
const TOUCH_HOLD_MS = 350;
const TOUCH_MOVE_PX = 10;

export interface ActiveDrag {
  x: number;
  y: number;
  count: number;
  over: boolean;
  top: Pick<PartMaster, 'part_no' | 'part_name'> | null; // ใบแรกของชุดที่ลาก (โชว์บนการ์ดใบบน)
}

interface Pending {
  partNo: string;
  pointerId: number;
  startX: number;
  startY: number;
  touch: boolean;
  timer: number | null;
}

export function useDragToTrash(opts: {
  enabled: boolean;
  selected: Set<string> | undefined;
  parts: Pick<PartMaster, 'part_no' | 'part_name'>[];
  onDropTrash: ((partNos: string[]) => void) | undefined;
}) {
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const trashRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const dragNosRef = useRef<string[]>([]);
  const justDraggedRef = useRef(false);
  const boxRef = useRef(opts);
  boxRef.current = opts;

  const setDragBoth = (d: ActiveDrag | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  const hitTrash = (x: number, y: number) => {
    const el = trashRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  // ระหว่างลากด้วยทัช: กันสกรอลล์ (ต้อง non-passive — listener ของ React กันไม่ได้)
  function blockScroll(e: TouchEvent) {
    e.preventDefault();
  }

  function cleanupPress() {
    const p = pendingRef.current;
    if (p?.timer) window.clearTimeout(p.timer);
    pendingRef.current = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('touchmove', blockScroll);
    window.removeEventListener('keydown', onKey);
  }

  function begin(p: Pending, x: number, y: number) {
    // ลากแถวที่ติ๊กไว้ = ลากทั้งชุดที่เลือก / ลากแถวที่ไม่ได้ติ๊ก = ลากแค่แถวนั้น
    const sel = boxRef.current.selected;
    const nos = sel && sel.has(p.partNo) ? [...sel] : [p.partNo];
    dragNosRef.current = nos;
    if (p.timer) window.clearTimeout(p.timer);
    p.timer = null;
    const first = boxRef.current.parts.find((r) => r.part_no === nos[0]) ?? null;
    setDragBoth({
      x, y, count: nos.length, over: hitTrash(x, y),
      top: first ? { part_no: first.part_no, part_name: first.part_name } : null,
    });
  }

  function onMove(e: PointerEvent) {
    const p = pendingRef.current;
    if (!p || e.pointerId !== p.pointerId) return;
    if (!dragRef.current) {
      const moved = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      if (p.touch) {
        if (moved > TOUCH_MOVE_PX) cleanupPress(); // ขยับก่อนครบเวลา = สกรอลล์ตามปกติ
      } else if (moved > MOUSE_START_PX) {
        begin(p, e.clientX, e.clientY);
      }
      return;
    }
    e.preventDefault(); // กันลากคลุมข้อความระหว่างลาก
    setDragBoth({ ...dragRef.current, x: e.clientX, y: e.clientY, over: hitTrash(e.clientX, e.clientY) });
  }

  function onUp(e: PointerEvent) {
    const p = pendingRef.current;
    if (!p || e.pointerId !== p.pointerId) return;
    const wasDrag = !!dragRef.current;
    const over = wasDrag && e.type !== 'pointercancel' && hitTrash(e.clientX, e.clientY);
    const nos = dragNosRef.current;
    cleanupPress();
    setDragBoth(null);
    if (wasDrag) {
      // กัน onClick ของแถวทำงานตามหลัง (click เกิดหลัง pointerup เสมอ — เคลียร์ด้วย timeout)
      justDraggedRef.current = true;
      window.setTimeout(() => (justDraggedRef.current = false), 0);
      if (over) boxRef.current.onDropTrash?.(nos);
    }
  }

  // Esc ระหว่างลาก = ยกเลิก
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && dragRef.current) {
      cleanupPress();
      setDragBoth(null);
      justDraggedRef.current = true;
      window.setTimeout(() => (justDraggedRef.current = false), 0);
    }
  }

  // เปลี่ยนหน้า/ถอดตารางระหว่างกดค้าง — เก็บ listener ให้หมด
  useEffect(() => () => cleanupPress(), []);

  const onRowPointerDown = (e: ReactPointerEvent, partNo: string) => {
    if (!boxRef.current.enabled || !boxRef.current.onDropTrash) return;
    if (pendingRef.current || dragRef.current) return; // ลากอยู่แล้ว (อีกนิ้ว/ปุ่ม)
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // กดบน checkbox/ปุ่ม/ลิงก์ = ใช้งานปกตินั้น ไม่เริ่มลาก
    if ((e.target as HTMLElement).closest('input,button,a,select,textarea')) return;
    const touch = e.pointerType === 'touch';
    const p: Pending = {
      partNo, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, touch, timer: null,
    };
    pendingRef.current = p;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    if (touch) {
      p.timer = window.setTimeout(() => {
        if (pendingRef.current !== p) return;
        window.addEventListener('touchmove', blockScroll, { passive: false });
        begin(p, p.startX, p.startY);
      }, TOUCH_HOLD_MS);
    }
  };

  // แถวเรียกใน onClick เพื่อข้ามการเข้า detail หลังลาก (คืน true ครั้งเดียว)
  const consumeJustDragged = () => {
    const v = justDraggedRef.current;
    justDraggedRef.current = false;
    return v;
  };

  return { drag, trashRef, onRowPointerDown, consumeJustDragged };
}

// การ์ดซ้อนกันตามนิ้ว + โซนถังขยะกลางล่าง (โผล่เฉพาะตอนลาก)
export function DragTrashOverlay({
  drag,
  trashRef,
}: {
  drag: ActiveDrag | null;
  trashRef: { current: HTMLDivElement | null };
}) {
  return (
    <>
      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[60]"
          style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
        >
          {/* การ์ดซ้อนกันตามนิ้ว — ใบบนโชว์ Part ใบแรก ใบหลังโผล่ตามจำนวน (สูงสุด 3 ชั้น) */}
          <div className="relative -translate-x-1/2 -translate-y-full pb-4">
            {drag.count > 2 && (
              <div className="absolute inset-x-0 top-0 bottom-4 rotate-[-5deg] rounded-lg border border-[#E5E7EB] bg-slate-50 shadow-sm" />
            )}
            {drag.count > 1 && (
              <div className="absolute inset-x-0 top-0 bottom-4 translate-y-1.5 rotate-[4deg] rounded-lg border border-[#E5E7EB] bg-white shadow-md" />
            )}
            <div className="relative flex w-60 items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 shadow-xl">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
                <Trash2 size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-sm font-medium text-[#111111]">
                  {drag.top?.part_no ?? `${drag.count} รายการ`}
                </span>
                {drag.top && (
                  <span className="block truncate text-xs text-[#6B7280]">{drag.top.part_name}</span>
                )}
              </span>
              {drag.count > 1 && (
                <span className="shrink-0 rounded-full bg-[#111111] px-2 py-0.5 text-[11px] font-medium text-white">
                  {drag.count}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
      <AnimatePresence>
        {drag && (
          <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.9 }}
              transition={SPRING_SMOOTH}
            >
              <div
                ref={trashRef}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-12 py-4 shadow-xl transition-colors ${
                  drag.over ? 'border-[#DC2626] bg-red-50' : 'border-slate-300 bg-white/95'
                }`}
              >
                <motion.span
                  animate={drag.over ? { scale: 1.3, rotate: -8 } : { scale: 1, rotate: 0 }}
                  transition={SPRING_SMOOTH}
                  className={drag.over ? 'text-[#DC2626]' : 'text-[#6B7280]'}
                >
                  <Trash2 size={30} />
                </motion.span>
                <span className={`text-xs font-medium ${drag.over ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>
                  {drag.over ? `ปล่อยเพื่อลบ ${drag.count} รายการ` : 'ลากมาใส่เพื่อลบ'}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
