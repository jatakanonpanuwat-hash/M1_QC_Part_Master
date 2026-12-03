import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import HTMLFlipBook from 'react-pageflip';
import { Button } from '../components/ui/button';

// คู่มือแบบมีภาพประกอบ — 1 รูป = 1 หน้า (A4 1240×1754) อยู่ที่ src/assets/manual/page-NN.jpg
// แก้คู่มือ = เปลี่ยนรูปในโฟลเดอร์นั้น แล้วแก้ชื่อบทด้านล่างให้ตรงลำดับรูป
const IMAGES = Object.entries(
  import.meta.glob('../../assets/manual/page-*.jpg', { eager: true, import: 'default' }) as Record<string, string>
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

// บทที่ i อยู่หน้า i (หน้า 0 = ปก) — id ใช้กับ ?c= เปิดข้ามบทได้ เช่น /manual?c=trash
const CHAPTERS = [
  { id: 'start', label: 'เข้าสู่ระบบ / ออกจากระบบ' },
  { id: 'menu', label: 'เมนูหลัก' },
  { id: 'dashboard', label: 'แดชบอร์ด' },
  { id: 'parts', label: 'รายการ Part Master' },
  { id: 'part-detail', label: 'หน้ารายละเอียด Part' },
  { id: 'part-form', label: 'สร้าง / แก้ไข Part' },
  { id: 'print', label: 'พิมพ์' },
  { id: 'print-history', label: 'ประวัติการพิมพ์' },
  { id: 'import', label: 'นำเข้าจาก Excel' },
  { id: 'trash', label: 'ถังขยะ' },
  { id: 'logs', label: 'Log' },
  { id: 'users', label: 'จัดการผู้ใช้ (Admin)' },
  { id: 'rules', label: 'กฎข้อมูลที่ควรรู้' },
];

const TOTAL_PAGES = IMAGES.length;
const PAGE_W = 500;
const PAGE_H = Math.round((PAGE_W * 1754) / 1240);

const selectClass =
  'pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

// กระดาษ 1 หน้า — ต้อง forwardRef ให้ div นอกสุด (ไลบรารีเกาะ ref เพื่อยึดหน้าเข้าเล่ม)
const BookPage = forwardRef<HTMLDivElement, { src: string; index: number }>(function BookPage({ src, index }, ref) {
  const left = index % 2 === 0;
  return (
    <div ref={ref} className="relative h-full overflow-hidden border border-[#E5E7EB] bg-white">
      <img
        src={src}
        alt={index === 0 ? 'ปกคู่มือ' : `คู่มือบทที่ ${index}: ${CHAPTERS[index - 1]?.label ?? ''}`}
        className="h-full w-full select-none object-contain"
        draggable={false}
        loading={index < 4 ? 'eager' : 'lazy'}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 w-8 ${
          left
            ? 'right-0 bg-gradient-to-l from-[#00000014] to-transparent'
            : 'left-0 bg-gradient-to-r from-[#00000014] to-transparent'
        }`}
      />
    </div>
  );
});

// คู่มือแบบสมุด — เปิดคู่สองหน้า ลากมุมพลิกได้ · ปุ่มขยายเปิดหน้าเต็มจอให้อ่านตัวหนังสือชัด
// จอแคบเหลือทีละหน้าเอง, OS เปิดลดแอนิเมชัน = พลิกทันทีไม่ม้วน
export function ManualPage() {
  const [searchParams] = useSearchParams();
  const bookRef = useRef<any>(null);
  const [page, setPage] = useState(() => {
    const i = CHAPTERS.findIndex((c) => c.id === searchParams.get('c'));
    return i >= 0 ? i + 1 : 0;
  });
  const [zoom, setZoom] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(
    () => window.matchMedia?.('(max-width: 860px)').matches ?? false
  );
  const [reduced] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const onChange = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const flip = useCallback(() => bookRef.current?.pageFlip(), []);
  const goTo = useCallback(
    (p: number) => flip()?.turnToPage(Math.min(TOTAL_PAGES - 1, Math.max(0, p))),
    [flip]
  );

  // คีย์บอร์ด: ← → พลิกหน้า (หรือเลื่อนหน้าในโหมดขยาย), Esc ปิดโหมดขยาย
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (zoom !== null) {
        if (e.key === 'Escape') setZoom(null);
        else if (e.key === 'ArrowRight') setZoom((z) => Math.min(TOTAL_PAGES - 1, (z ?? 0) + 1));
        else if (e.key === 'ArrowLeft') setZoom((z) => Math.max(0, (z ?? 0) - 1));
        return;
      }
      if (e.key === 'ArrowRight') flip()?.flipNext();
      else if (e.key === 'ArrowLeft') flip()?.flipPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flip, zoom]);

  // ปิดโหมดขยายแล้วพาสมุดไปหน้าที่อ่านค้างไว้
  const closeZoom = () => {
    if (zoom !== null && zoom !== page) goTo(zoom);
    setZoom(null);
  };

  const chapter = Math.max(0, Math.min(CHAPTERS.length - 1, page - 1));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen size={22} className="shrink-0 text-[#0066B3]" />
          <h2 className="text-xl font-bold">คู่มือใช้งาน</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={chapter}
            onChange={(e) => goTo(Number(e.target.value) + 1)}
            className={selectClass}
            aria-label="ข้ามไปบท"
          >
            {CHAPTERS.map((c, i) => (
              <option key={c.id} value={i}>
                บทที่ {i + 1}: {c.label}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => setZoom(page)}>
            <Maximize2 size={16} /> ขยาย
          </Button>
        </div>
      </div>

      <div className={narrow ? 'mx-auto w-full max-w-[560px]' : ''}>
        <HTMLFlipBook
          key={narrow ? 'portrait' : 'landscape'}
          ref={bookRef}
          className=""
          style={{}}
          startPage={page}
          size="stretch"
          width={PAGE_W}
          height={PAGE_H}
          minWidth={280}
          maxWidth={620}
          minHeight={Math.round((280 * 1754) / 1240)}
          maxHeight={Math.round((620 * 1754) / 1240)}
          drawShadow
          flippingTime={reduced ? 1 : 800}
          usePortrait={narrow}
          startZIndex={0}
          autoSize
          maxShadowOpacity={0.5}
          showCover={false}
          mobileScrollSupport
          clickEventForward
          useMouseEvents
          swipeDistance={30}
          showPageCorners={!reduced}
          disableFlipByClick={false}
          renderOnlyPageLengthChange
          onFlip={(e) => {
            if (typeof e?.data === 'number') setPage(e.data);
          }}
        >
          {IMAGES.map((src, i) => (
            <BookPage key={src} src={src} index={i} />
          ))}
        </HTMLFlipBook>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" onClick={() => flip()?.flipPrev()} disabled={page === 0}>
          <ChevronLeft size={16} /> ก่อนหน้า
        </Button>
        <p className="text-xs text-[#6B7280]">
          หน้า {page + 1} / {TOTAL_PAGES}
        </p>
        <Button onClick={() => flip()?.flipNext()} disabled={page === TOTAL_PAGES - 1}>
          ถัดไป <ChevronRight size={16} />
        </Button>
      </div>
      <p className="text-center text-xs text-[#9CA3AF]">
        ลากมุมกระดาษ หรือกด ← → บนคีย์บอร์ดเพื่อพลิกหน้า · กด ขยาย เพื่ออ่านตัวหนังสือชัด ๆ
      </p>

      {zoom !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="คู่มือแบบขยาย"
          className="fixed inset-0 z-50 flex flex-col bg-black/80"
          onClick={closeZoom}
        >
          <div
            className="flex items-center justify-between gap-2 bg-white px-4 py-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Button variant="outline" onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0}>
              <ChevronLeft size={16} /> ก่อนหน้า
            </Button>
            <p className="truncate text-sm font-medium">
              {zoom === 0 ? 'ปก' : `บทที่ ${zoom}: ${CHAPTERS[zoom - 1]?.label ?? ''}`}
              <span className="ml-2 text-xs text-[#6B7280]">
                หน้า {zoom + 1} / {TOTAL_PAGES}
              </span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setZoom(Math.min(TOTAL_PAGES - 1, zoom + 1))}
                disabled={zoom === TOTAL_PAGES - 1}
              >
                ถัดไป <ChevronRight size={16} />
              </Button>
              <Button variant="outline" onClick={closeZoom} aria-label="ปิด">
                <X size={16} />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <img
              key={zoom}
              src={IMAGES[zoom]}
              alt=""
              className="mx-auto w-full max-w-[1000px] rounded bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
