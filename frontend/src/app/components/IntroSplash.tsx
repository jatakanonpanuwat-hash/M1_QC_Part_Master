import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import introVideoUrl from '../../assets/intro-opening.mp4';

// จำว่าเล่น intro ไปแล้วในแท็บนี้ — เปิดแท็บใหม่ถึงจะเล่นอีกครั้ง
const SEEN_KEY = 'pastmaster:intro-seen';
const FADE_MS = 500;

function wasSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // sessionStorage ใช้ไม่ได้ (เช่น private mode) ก็แค่เล่นทุกครั้ง ไม่พัง
  }
}

// จอ intro เต็มจอตอนเปิดเว็บ: เล่นวิดีโอแบบปิดเสียง จบแล้วจางหายเข้าเว็บเอง
// กดตรงไหนก็ได้หรือปุ่มข้ามเพื่อเข้าเว็บทันที
export function IntroSplash() {
  const [show, setShow] = useState(() => !wasSeen());
  const [fading, setFading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    markSeen();
    setFading(true);
    window.setTimeout(() => setShow(false), FADE_MS);
  }, []);

  // ล็อกสกอลล์พื้นหลังระหว่างที่ intro แสดงอยู่
  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [show]);

  // บังคับ muted ผ่าน property + เรียก play() เอง เผื่อเบราว์เซอร์/ React
  // ไม่ apply autoplay จาก attribute อย่างเดียว
  useEffect(() => {
    if (!show) return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    const p = video.play();
    if (p) p.catch(() => dismiss());
  }, [show, dismiss]);

  if (!show) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black transition-opacity duration-500 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      onClick={dismiss}
      role="presentation"
    >
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        src={introVideoUrl}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
      />
      <button
        type="button"
        onClick={dismiss}
        aria-label="ข้าม intro"
        className="absolute right-4 bottom-4 flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-white/25"
      >
        <X size={16} />
        ข้าม
      </button>
    </div>
  );
}
