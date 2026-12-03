import { useEffect, useRef } from 'react';

// กดปุ่ม Delete เพื่อสั่งลบ — ไม่ทำงานตอนพิมพ์ในช่องกรอก หรือตอนปิดด้วย enabled
// (ไม่ดัก Backspace เพราะเบราว์เซอร์ใช้ย้อนกลับ/ลบตัวอักษรอยู่แล้ว)
export function useDeleteKey(enabled: boolean, onDelete: () => void) {
  const cb = useRef(onDelete);
  cb.current = onDelete;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === 'function' && t.closest('input, textarea, select, [contenteditable]')) {
        return;
      }
      e.preventDefault();
      cb.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
