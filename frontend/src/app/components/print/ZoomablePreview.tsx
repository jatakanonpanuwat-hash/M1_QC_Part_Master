// กรอบซูมตัวอย่างเอกสารก่อนพิมพ์ — ซูมมีผลเฉพาะบนจอ ตอนพิมพ์ใช้ขนาดจริงเสมอ
// ใช้ transform: scale เพื่อให้เลย์เอาต์คงเท่าเอกสารจริงทุกขนาดซูม (ตัวหนังสือไม่ถูกตัด)
// แล้ววัดความสูงจริงด้วย ResizeObserver มาตั้งกรอบนอก (transform ไม่มีผลกับเลย์เอาต์)
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
const STEP = 0.25;

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z / STEP) * STEP));
}

const zoomBtn =
  'grid h-8 w-8 place-items-center rounded-md border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:pointer-events-none disabled:opacity-40';

export function ZoomablePreview({
  zoom,
  onZoom,
  children,
}: {
  zoom: number;
  onZoom: (z: number) => void;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // วัดขนาดจริงของเอกสาร (ก่อน scale) — เอกสารกว้างเท่ากระดาษ A4 คงที่ ไม่ยืดตามจอ
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ย่อ/ขยายให้กระดาษพอดีความกว้างกรอบ
  const fitWidth = () => {
    const vp = viewportRef.current;
    if (!vp || !size.w) return;
    const cs = getComputedStyle(vp);
    const avail = vp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    onZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor((avail / size.w) * 100) / 100)));
  };

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[#6B7280]">
          ตัวอย่างเอกสาร — ซูมเพื่อตรวจความถูกต้อง (ไม่มีผลกับที่พิมพ์ออก)
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className={zoomBtn}
            title="ย่อ"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => onZoom(clampZoom(zoom - STEP))}
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="h-8 w-16 rounded-md border border-[#E5E7EB] bg-white font-mono text-xs text-[#374151] hover:bg-[#F9FAFB]"
            title="กลับขนาดจริง 100%"
            onClick={() => onZoom(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className={zoomBtn}
            title="ขยาย"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => onZoom(clampZoom(zoom + STEP))}
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className="ml-1 flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 text-xs text-[#374151] hover:bg-[#F9FAFB]"
            title="ย่อ/ขยายให้กระดาษพอดีความกว้างจอ"
            onClick={fitWidth}
          >
            <Maximize size={14} /> พอดีจอ
          </button>
        </div>
      </div>
      <div ref={viewportRef} className="pm-zoom-viewport">
        <div
          className="pm-zoom-sizer transition-[width,height] duration-200 motion-reduce:transition-none"
          style={{ width: size.w * zoom || undefined, height: size.h * zoom }}
        >
          <div
            ref={contentRef}
            className="pm-zoom-content transition-transform duration-200 motion-reduce:transition-none"
            style={{ transform: `scale(${zoom})`, width: 'max-content' }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
