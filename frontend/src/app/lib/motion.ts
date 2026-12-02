// ค่าแอนิเมชันกลางของทั้งเว็บ — ใช้ easing/ระยะเวลาชุดเดียวกันทุกหน้าให้ลื่นและสม่ำเสมอ
import type { Transition } from 'motion/react';

/** ออกเร็ว-จบนุ่ม (ease-out quint) — ใช้กับของที่ "เข้ามา" */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
/** ใช้กับของที่ "ออกไป" — เร่งตอนท้ายนิดหน่อยให้หายแบบไม่ค้าง */
export const EASE_IN = [0.4, 0, 1, 1] as const;

export const DURATION = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
} as const;

/** ค่าเริ่มต้นของทุก motion component (ตั้งใน MotionConfig ที่ App) */
export const DEFAULT_TRANSITION: Transition = { duration: DURATION.base, ease: EASE_OUT };

/** สปริงนุ่ม ไม่เด้ง — ใช้กับแถบเมนูที่เลื่อนตาม */
export const SPRING_SMOOTH: Transition = { type: 'spring', stiffness: 380, damping: 36, mass: 0.8 };

/** เนื้อหาเข้ามา: จางเข้า + เลื่อนขึ้นเล็กน้อย */
export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 4, transition: { duration: DURATION.fast, ease: EASE_IN } },
  transition: { duration: DURATION.base, ease: EASE_OUT },
};

/** ดรอปดาวน์/เมนูลอย */
export const dropdown = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: EASE_IN } },
  transition: { duration: 0.18, ease: EASE_OUT },
};

/** พื้นหลังมืดของ popup */
export const backdrop = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE_IN } },
  transition: { duration: 0.2, ease: EASE_OUT },
};

/** กล่อง popup */
export const modalPanel = {
  initial: { opacity: 0, y: 12, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 8, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE_IN } },
  transition: { duration: 0.28, ease: EASE_OUT },
};

/** แถวตาราง: จางเข้า + เลื่อนขึ้นเล็กน้อย ทุกแถวจนสุดตาราง — N แถวแรกไล่ดีเลย์ตอนเปิดหน้า แถวที่เหลือเล่นตอนสกรอลล์มาถึง (แถวละครั้ง) */
export const STAGGER_ROWS = 15;
export function rowMotion(i: number) {
  const staged = i < STAGGER_ROWS;
  return {
    initial: { opacity: 0, y: 4 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: DURATION.base, ease: EASE_OUT, delay: staged ? i * 0.018 : 0 },
  } as const;
}
