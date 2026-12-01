import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Eye, Maximize2, X } from 'lucide-react';
import type { PartMaster } from '../types/part';
import { PartSheet } from './PartSheet';
import { Card } from './ui/card';

// ความกว้างจริงของเอกสาร (ประมาณ A4 ที่ 96dpi) — ย่อลงให้พอดีช่องด้วย scale
const SHEET_WIDTH = 794;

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

  // Esc ปิดหน้าต่างขยาย
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [full]);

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

      {/* หน้าต่างดูขนาดเต็ม */}
      {full && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 sm:p-8"
          onClick={() => setFull(false)}
          role="dialog"
          aria-modal="true"
          aria-label="ตัวอย่างเอกสารขนาดเต็ม"
        >
          <div className="mx-auto max-w-[50rem]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <span className="text-sm font-medium">ตัวอย่างเอกสาร — {part.part_no || 'ยังไม่มีเลข Part'}</span>
              <button
                type="button"
                onClick={() => setFull(false)}
                className="rounded-md p-1.5 hover:bg-white/10"
                title="ปิด (Esc)"
              >
                <X size={20} />
              </button>
            </div>
            <div className="overflow-x-auto bg-white">
              <div style={{ minWidth: SHEET_WIDTH }}>
                <PartSheet part={part} />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
