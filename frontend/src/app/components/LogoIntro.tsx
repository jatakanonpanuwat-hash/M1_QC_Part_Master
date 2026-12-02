import { useCallback, useEffect, useRef, useState } from 'react';
import logoUrl from '../../assets/part-master-logo.png';

const HOLD_MS = 1500;
const FADE_MS = 500;

// จอ intro โลโก้ตอนเปิดเว็บ: โลโก้จางขึ้น ค้างไว้ แล้วจางหายเข้าเว็บ
// กดตรงไหนก็ได้เพื่อข้าม — ถ้า OS เปิดลดแอนิเมชันจะแสดงนิ่งๆ สั้นๆ แทน
export function LogoIntro() {
  const [show, setShow] = useState(true);
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const doneRef = useRef(false);
  const [holdMs] = useState(() =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 400 : HOLD_MS
  );

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFading(true);
    window.setTimeout(() => setShow(false), FADE_MS);
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    const t = window.setTimeout(dismiss, holdMs);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [dismiss, holdMs]);

  // ล็อกสกอลล์พื้นหลังระหว่างที่ intro แสดงอยู่
  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [show]);

  if (!show) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white transition-opacity duration-500 motion-reduce:transition-none ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      onClick={dismiss}
      role="presentation"
    >
      <img
        src={logoUrl}
        alt="Part Master"
        className={`w-64 transition-all duration-700 motion-reduce:transition-none sm:w-80 ${
          visible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
      />
    </div>
  );
}
