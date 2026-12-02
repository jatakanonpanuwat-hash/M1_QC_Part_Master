import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, FileText, Maximize2, MoveHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { PartMaster } from '../types/part';
import { PartSheet } from './PartSheet';
import { backdrop, modalPanel } from '../lib/motion';
import { Card } from './ui/card';

// ความกว้างจริงของเอกสาร (ประมาณ A4 ที่ 96dpi) — ย่อลงให้พอดีช่องด้วย scale
const SHEET_WIDTH = 794;

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

// พรีวิวเอกสาร SP-QC-295B จากข้อมูลในฟอร์ม (อัปเดตทันทีที่พิมพ์)
export function SheetPreview({ part }: { part: PartMaster }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [height, setHeight] = useState(0);
  const [full, setFull] = useState(false);

  // วัดความกว้างช่อง + ความสูงเอกสาร → คำนวณ scale และความสูงที่ย่อแล้ว
  useLayoutEffect(() => {
    const box = boxRef.current;
    const sheet = sheetRef.current;
    if (!box || !sheet) return;
    const update = () => {
      const s = box.clientWidth / SHEET_WIDTH;
      setScale(s);
      setHeight(sheet.offsetHeight * s);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    ro.observe(sheet);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-2.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Eye size={16} className="text-[#0066B3]" /> ตัวอย่างเอกสาร
          </h2>
          <button
            type="button"
            onClick={() => setFull(true)}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
            title="ดูขนาดเต็ม"
          >
            <Maximize2 size={14} /> ขยาย
          </button>
        </div>
        <div className="bg-[#F3F4F6] p-3">
          {/* กดที่เอกสารเพื่อขยายได้ด้วย */}
          <div
            ref={boxRef}
            onClick={() => setFull(true)}
            className="cursor-zoom-in overflow-hidden bg-white shadow-sm"
            style={{ height: height || undefined }}
          >
            <div ref={sheetRef} style={{ width: SHEET_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
              <PartSheet part={part} />
            </div>
          </div>
        </div>
      </Card>

      {createPortal(
        <AnimatePresence>{full && <FullPreview part={part} onClose={() => setFull(false)} />}</AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** หน้าต่างดูเอกสารขนาดเต็ม — แถบเครื่องมือด้านบน + พื้นที่เอกสารซูมได้ */
function FullPreview({ part, onClose }: { part: PartMaster; onClose: () => void }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [fitZoom, setFitZoom] = useState(1);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [sheetHeight, setSheetHeight] = useState(0);

  const z = zoom === 'fit' ? fitZoom : zoom;

  // คำนวณซูมแบบ "พอดีความกว้าง" จากขนาดพื้นที่แสดงผล (ไม่ขยายเกิน 100%)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const sheet = sheetRef.current;
    if (!canvas || !sheet) return;
    const update = () => {
      const pad = window.innerWidth < 640 ? 24 : 64;
      setFitZoom(clampZoom(Math.min(1, (canvas.clientWidth - pad) / SHEET_WIDTH)));
      setSheetHeight(sheet.offsetHeight);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    ro.observe(sheet);
    return () => ro.disconnect();
  }, []);

  const zoomBy = useCallback((d: number) => setZoom((cur) => clampZoom((cur === 'fit' ? fitZoom : cur) + d)), [fitZoom]);

  // คีย์ลัด: Esc ปิด, + / - ซูม, 0 พอดีจอ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') zoomBy(ZOOM_STEP);
      else if (e.key === '-') zoomBy(-ZOOM_STEP);
      else if (e.key === '0') setZoom('fit');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, zoomBy]);

  // ล็อกสกอลล์หน้าหลักระหว่างเปิด
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const toolBtn =
    'flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#EFF6FF] hover:text-[#0066B3] disabled:pointer-events-none disabled:opacity-40';

  return (
    <motion.div
      className="no-print fixed inset-0 z-50 flex bg-black/50 p-2 sm:p-6"
      {...backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างเอกสารขนาดเต็ม"
    >
      <motion.div
        className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-white shadow-xl"
        {...modalPanel}
      >
        {/* แถบหัว + เครื่องมือ */}
        <div className="flex shrink-0 items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] sm:flex">
            <FileText size={18} className="text-[#0066B3]" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <h3 className="truncate text-sm font-semibold text-[#111111]">ตัวอย่างเอกสาร SP-QC-295B</h3>
            <div className="mt-0.5 truncate text-xs text-[#6B7280]">
              {part.part_no || 'ยังไม่มีเลข Part'}
              {part.part_name ? ` · ${part.part_name}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-0.5 rounded-lg border border-[#E5E7EB] p-0.5">
            <button type="button" className={toolBtn} onClick={() => zoomBy(-ZOOM_STEP)} disabled={z <= ZOOM_MIN} title="ย่อ (−)">
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="h-8 min-w-14 rounded-md px-1 font-mono text-xs text-[#374151] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
              title="ขนาดจริง 100%"
            >
              {Math.round(z * 100)}%
            </button>
            <button type="button" className={toolBtn} onClick={() => zoomBy(ZOOM_STEP)} disabled={z >= ZOOM_MAX} title="ขยาย (+)">
              <ZoomIn size={16} />
            </button>
            <span className="mx-0.5 hidden h-5 w-px bg-[#E5E7EB] sm:block" aria-hidden />
            <button
              type="button"
              className={`${toolBtn} hidden sm:flex ${zoom === 'fit' ? 'bg-[#EFF6FF] text-[#0066B3]' : ''}`}
              onClick={() => setZoom('fit')}
              title="พอดีความกว้าง (0)"
            >
              <MoveHorizontal size={16} />
            </button>
          </div>

          <button type="button" className={toolBtn} onClick={onClose} title="ปิด (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* พื้นที่เอกสาร */}
        <div ref={canvasRef} className="flex-1 overflow-auto bg-[#F3F4F6]">
          <div
            className="mx-auto my-6 bg-white shadow-sm ring-1 ring-black/5"
            style={{ width: SHEET_WIDTH * z, height: sheetHeight ? sheetHeight * z : undefined }}
          >
            <div ref={sheetRef} style={{ width: SHEET_WIDTH, transform: `scale(${z})`, transformOrigin: 'top left' }}>
              <PartSheet part={part} />
            </div>
          </div>
        </div>

        <div className="hidden shrink-0 border-t border-[#E5E7EB] px-4 py-2 text-center text-[11px] text-[#6B7280] sm:block">
          Esc ปิด · + / − ซูม · 0 พอดีจอ
        </div>
      </motion.div>
    </motion.div>
  );
}
