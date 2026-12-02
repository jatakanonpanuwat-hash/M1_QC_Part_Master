import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FileText, List, MoveHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react';
import { motion } from 'motion/react';
import { getParts, type PrintHistoryEntry } from '../utils/apiClient';
import type { PartMaster } from '../types/part';
import { comparePartNo, formatDateThai } from '../lib/dates';
import { formatTimestamp } from '../pages/PrintHistoryPage';
import { PrintListDoc } from './print/PrintListDoc';
import { PrintFormsDoc } from './print/PrintFormsDoc';
import { Spinner } from './Spinner';
import { DURATION, EASE_OUT, backdrop, modalPanel } from '../lib/motion';

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

// popup ดูตัวอย่างเอกสารจากประวัติการพิมพ์ — สร้างเอกสารชุดเดิมจาก params ที่บันทึกไว้
export function PrintPreviewModal({
  entry,
  onClose,
}: {
  entry: PrintHistoryEntry;
  onClose: () => void;
}) {
  const [parts, setParts] = useState<PartMaster[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getParts()
      .then(setParts)
      .catch((err) => setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'));
  }, []);

  // สร้างเอกสารชุดเดิมจากเงื่อนไขที่บันทึกไว้
  const p = entry.params;
  const doc = useMemo<{ node: ReactNode; count: number } | { message: string } | null>(() => {
    if (!parts) return null;
    if (!p) return { message: 'แถวเก่าไม่มีข้อมูลสำหรับดูตัวอย่าง' };
    if (entry.kind === 'forms') {
      const nos = p.part_nos || [];
      const docs = parts
        .filter((part) => nos.includes(part.part_no))
        .sort((a, b) => comparePartNo(a.part_no, b.part_no));
      if (docs.length === 0) return { message: 'ไม่พบเอกสาร (Part ที่เคยพิมพ์อาจถูกลบไปแล้ว)' };
      return {
        node: <PrintFormsDoc parts={docs} layout={p.layout === '8up' ? '8up' : 'single'} />,
        count: docs.length,
      };
    }
    const group = p.group || 'all';
    const status = p.status || 'all';
    const docs = parts
      .filter(
        (part) =>
          (group === 'all' || part.group_no === group) &&
          (status === 'all' || part.status === status)
      )
      .sort((a, b) =>
        p.sort === 'expire'
          ? a.expire_date.localeCompare(b.expire_date) || comparePartNo(a.part_no, b.part_no)
          : comparePartNo(a.part_no, b.part_no)
      );
    if (docs.length === 0) return { message: 'ไม่พบรายการตามเงื่อนไข' };
    return {
      node: (
        <PrintListDoc
          parts={docs}
          groupLabel={group === 'all' ? 'รวมทุกกลุ่ม' : group}
          printDate={formatDateThai(entry.timestamp.slice(0, 10))}
        />
      ),
      count: docs.length,
    };
  }, [parts, p, entry.kind, entry.timestamp]);

  // ---------- ซูม ----------
  const canvasRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pageCount, setPageCount] = useState(0);
  const [fitZoom, setFitZoom] = useState(1);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const z = zoom === 'fit' ? fitZoom : zoom;
  const hasDoc = !!doc && 'node' in doc;

  // วัดขนาดเอกสารจริง (ก่อน scale) + ความกว้างพื้นที่ → ซูมแบบพอดีความกว้าง (ไม่เกิน 100%)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    if (!hasDoc || !canvas || !content) return;
    const update = () => {
      const w = content.offsetWidth;
      const h = content.offsetHeight;
      setSize({ w, h });
      setPageCount(content.querySelectorAll('.pm-print-page').length);
      const pad = window.innerWidth < 640 ? 24 : 64;
      if (w) setFitZoom(clampZoom(Math.min(1, (canvas.clientWidth - pad) / w)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    ro.observe(content);
    return () => ro.disconnect();
  }, [hasDoc]);

  const zoomBy = useCallback(
    (d: number) => setZoom((cur) => clampZoom((cur === 'fit' ? fitZoom : cur) + d)),
    [fitZoom]
  );

  // คีย์ลัด: Esc ปิด, + / - ซูม, 0 พอดีจอ  + ล็อกสกอลล์พื้นหลัง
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

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // ---------- ข้อความหัวเรื่อง ----------
  const kindLabel =
    entry.kind === 'forms'
      ? p?.layout === '8up'
        ? 'ฟอร์ม Part Master (8 ใบ/หน้า)'
        : 'ฟอร์ม Part Master (1 ใบ/หน้า)'
      : 'ใบสรุปรายการ Part';
  const meta = [
    formatTimestamp(entry.timestamp),
    entry.employee_name ? `พิมพ์โดย ${entry.employee_name}` : null,
    hasDoc ? `${doc.count} Part` : null,
    hasDoc && pageCount ? `${pageCount} หน้า` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const toolBtn =
    'flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#EFF6FF] hover:text-[#0066B3] disabled:pointer-events-none disabled:opacity-40';
  const KindIcon = entry.kind === 'forms' ? FileText : List;

  return createPortal(
    <motion.div
      className="no-print fixed inset-0 z-50 flex bg-black/50 p-2 sm:p-6"
      {...backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างเอกสารจากประวัติการพิมพ์"
    >
      <motion.div
        className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-white shadow-xl"
        {...modalPanel}
      >
        {/* แถบหัว + เครื่องมือ */}
        <div className="flex shrink-0 items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] sm:flex">
            <KindIcon size={18} className="text-[#0066B3]" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <h3 className="truncate text-sm font-semibold text-[#111111]" title={entry.details || ''}>
              {kindLabel}
              {entry.details ? <span className="font-normal text-[#6B7280]"> — {entry.details}</span> : null}
            </h3>
            <div className="mt-0.5 truncate text-xs text-[#6B7280]">{meta}</div>
          </div>

          {hasDoc && (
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
          )}

          <button type="button" className={toolBtn} onClick={onClose} title="ปิด (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* พื้นที่เอกสาร */}
        <div ref={canvasRef} className="flex-1 overflow-auto bg-[#F3F4F6]">
          {error ? (
            <StateCard tone="error">{error}</StateCard>
          ) : !doc ? (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-[#6B7280]">
                <Spinner size={28} className="text-[#0066B3]" />
                <span className="text-sm">กำลังสร้างเอกสาร…</span>
              </div>
            </div>
          ) : 'message' in doc ? (
            <StateCard>{doc.message}</StateCard>
          ) : (
            <motion.div
              className="mx-auto my-6"
              style={{ width: size.w ? size.w * z : undefined, height: size.h ? size.h * z : undefined }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: DURATION.slow, ease: EASE_OUT }}
            >
              <div
                ref={contentRef}
                style={{ width: 'max-content', transform: `scale(${z})`, transformOrigin: 'top left' }}
              >
                {doc.node}
              </div>
            </motion.div>
          )}
        </div>

        <div className="hidden shrink-0 border-t border-[#E5E7EB] px-4 py-2 text-center text-[11px] text-[#6B7280] sm:block">
          Esc ปิด · + / − ซูม · 0 พอดีจอ
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function StateCard({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div
        className={`max-w-sm rounded-lg border border-[#E5E7EB] bg-white px-6 py-5 text-center text-sm shadow-sm ${
          tone === 'error' ? 'text-[#DC2626]' : 'text-[#6B7280]'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
