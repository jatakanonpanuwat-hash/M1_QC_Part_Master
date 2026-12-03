import { useCallback, useRef } from 'react';

// จำตำแหน่งที่ติ๊กล่าสุด — ทำ shift+click เลือกเป็นช่วงแบบ Gmail
// (ช่วงที่ได้ = เลือกเพิ่ม ไม่ใช่สลับ; ใช้กับแถวที่เห็นในหน้านั้น เรียก reset เมื่อเปลี่ยนหน้า/ตัวกรอง)
export function useShiftSelect() {
  const anchor = useRef<number | null>(null);

  // คืนช่วง index ที่ต้องเลือกเพิ่ม หรือ null = ติ๊กเดี่ยวตามปกติ (จำตำแหน่งใหม่ทุกครั้ง)
  const track = useCallback((index: number, shift: boolean): number[] | null => {
    const prev = anchor.current;
    anchor.current = index;
    if (!shift || prev === null || prev === index) return null;
    const [a, b] = prev < index ? [prev, index] : [index, prev];
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }, []);

  const reset = useCallback(() => {
    anchor.current = null;
  }, []);

  return [track, reset] as const;
}
