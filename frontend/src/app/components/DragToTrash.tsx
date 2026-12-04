import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { EASE_IN, SPRING_SMOOTH } from '../lib/motion';
import type { PartMaster } from '../types/part';

// ลากแถวที่ติ๊กไว้ลงถังขยะ — เมาส์: กดแล้วขยับเกิน 8px / ทัช: กดนิ่ง 350ms แล้วลาก
// (ทัชที่ขยับก่อนครบเวลา = สกรอลล์ตามปกติ ไม่เริ่มลาก)
// ระหว่างลากมีโซนถังขยะโผล่กลางล่างจอ ปล่อยบนไอคอน = การ์ดขยำพุ่งลงถัง แล้วค่อยเปิดยืนยันลบ
// การลบด้วยติ๊ก + ปุ่มแบบเดิมยังอยู่ครบ (คีย์บอร์ด/ผู้ใช้ที่ไม่ลาก)

const MOUSE_START_PX = 8;
const TOUCH_HOLD_MS = 350;
const TOUCH_MOVE_PX = 10;
const DROP_ANIM_MS = 380; // การ์ดพุ่งลงถัง — ต้องตรงกับ transition ของ DroppingGhost

export interface ActiveDrag {
  x: number;
  y: number;
  count: number;
  over: boolean;
  top: Pick<PartMaster, 'part_no' | 'part_name'> | null; // ใบแรกของชุดที่ลาก (โชว์บนการ์ดใบบน)
}

// จังหวะปล่อยลงถัง — การ์ดลอยจากจุดที่ปล่อยไปยุบที่กลางถังขยะ
export interface DroppingState {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  count: number;
  top: Pick<PartMaster, 'part_no' | 'part_name'> | null;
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
  const [dropping, setDropping] = useState<DroppingState | null>(null);
  const trashRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const droppingRef = useRef(false);
  const dragNosRef = useRef<string[]>([]);
  const dropTimer = useRef<number | null>(null);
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

  // ปล่อยลงถัง — เล่นแอนิเมชันขยำลงถังจบก่อน ค่อยส่งรายการให้ parent เปิดยืนยันลบ
  function finishDrop() {
    if (dropTimer.current) window.clearTimeout(dropTimer.current);
    dropTimer.current = null;
    droppingRef.current = false;
    const nos = dragNosRef.current;
    setDropping(null);
    boxRef.current.onDropTrash?.(nos);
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
    cleanupPress();
    if (!wasDrag) return;
    // กัน onClick ของแถวทำงานตามหลัง (click เกิดหลัง pointerup เสมอ — เคลียร์ด้วย timeout)
    justDraggedRef.current = true;
    window.setTimeout(() => (justDraggedRef.current = false), 0);
    if (!over) {
      setDragBoth(null);
      return;
    }
    // ปล่อยลงถัง — แช่แข็งตำแหน่งแล้วเล่นแอนิเมชันขยำลงถัง
    const r = trashRef.current?.getBoundingClientRect();
    const d = dragRef.current;
    setDragBoth(null);
    if (!r || !d) {
      finishDrop();
      return;
    }
    droppingRef.current = true;
    setDropping({
      fromX: d.x,
      fromY: d.y,
      toX: r.left + r.width / 2,
      toY: r.top + r.height / 2,
      count: d.count,
      top: d.top,
    });
    dropTimer.current = window.setTimeout(finishDrop, DROP_ANIM_MS);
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

  // เปลี่ยนหน้า/ถอดตารางระหว่างกดค้าง — เก็บ listener กับ timer ให้หมด
  useEffect(
    () => () => {
      cleanupPress();
      if (dropTimer.current) window.clearTimeout(dropTimer.current);
    },
    []
  );

  const onRowPointerDown = (e: ReactPointerEvent, partNo: string) => {
    if (!boxRef.current.enabled || !boxRef.current.onDropTrash) return;
    if (pendingRef.current || dragRef.current || droppingRef.current) return; // ลากอยู่แล้ว (อีกนิ้ว/ปุ่ม)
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

  return { drag, dropping, trashRef, onRowPointerDown, consumeJustDragged };
}

// การ์ดซ้อนกัน — ใบบนโชว์ Part ใบแรก ใบหลังโผล่ตามจำนวน (สูงสุด 3 ชั้น)
function DragCards({ count, top }: { count: number; top: ActiveDrag['top'] }) {
  return (
    <div className="relative -translate-x-1/2 -translate-y-full pb-4">
      {count > 2 && (
        <div className="absolute inset-x-0 top-0 bottom-4 rotate-[-5deg] rounded-lg border border-[#E5E7EB] bg-slate-50 shadow-sm" />
      )}
      {count > 1 && (
        <div className="absolute inset-x-0 top-0 bottom-4 translate-y-1.5 rotate-[4deg] rounded-lg border border-[#E5E7EB] bg-white shadow-md" />
      )}
      <div className="relative flex w-60 items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 shadow-xl">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
          <Trash2 size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-sm font-medium text-[#111111]">
            {top?.part_no ?? `${count} รายการ`}
          </span>
          {top && (
            <span className="block truncate text-xs text-[#6B7280]">{top.part_name}</span>
          )}
        </span>
        {count > 1 && (
          <span className="shrink-0 rounded-full bg-[#111111] px-2 py-0.5 text-[11px] font-medium text-white">
            {count}
          </span>
        )}
      </div>
    </div>
  );
}

// การ์ดตามนิ้ว + จังหวะขยำลงถัง + โซนถังขยะกลางล่าง (โผล่เฉพาะตอนลาก/กำลังปล่อย)
export function DragTrashOverlay({
  drag,
  dropping,
  trashRef,
}: {
  drag: ActiveDrag | null;
  dropping: DroppingState | null;
  trashRef: { current: HTMLDivElement | null };
}) {
  const hot = (drag?.over ?? false) || dropping !== null;
  const count = drag?.count ?? dropping?.count ?? 0;

  return (
    <>
      {drag && !dropping && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[70]"
          style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
        >
          <DragCards count={drag.count} top={drag.top} />
        </div>
      )}

      {dropping && (
        <motion.div
          aria-hidden
          initial={{ x: dropping.fromX, y: dropping.fromY, scale: 1, opacity: 1, rotate: 0 }}
          animate={{ x: dropping.toX, y: dropping.toY, scale: 0.12, opacity: 0.85, rotate: 10 }}
          transition={{ duration: DROP_ANIM_MS / 1000, ease: EASE_IN }}
          className="pointer-events-none fixed left-0 top-0 z-[70]"
        >
          <DragCards count={dropping.count} top={dropping.top} />
        </motion.div>
      )}

      <AnimatePresence>
        {(drag || dropping) && (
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
                  hot ? 'border-[#DC2626] bg-red-50' : 'border-slate-300 bg-white/95'
                }`}
              >
                <motion.span
                  animate={
                    dropping
                      ? { scale: [1, 1.35, 1], rotate: [0, -12, 0] }
                      : hot
                        ? { scale: 1.3, rotate: -8 }
                        : { scale: 1, rotate: 0 }
                  }
                  transition={dropping ? { duration: DROP_ANIM_MS / 1000 } : SPRING_SMOOTH}
                  className={hot ? 'text-[#DC2626]' : 'text-[#6B7280]'}
                >
                  <Trash2 size={30} />
                </motion.span>
                <span className={`text-xs font-medium ${hot ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>
                  {dropping
                    ? `กำลังลบ ${count} รายการ…`
                    : hot
                      ? `ปล่อยเพื่อลบ ${count} รายการ`
                      : 'ลากมาใส่เพื่อลบ'}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
