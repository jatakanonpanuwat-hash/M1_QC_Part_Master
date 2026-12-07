import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_IN, EASE_OUT } from '../lib/motion';

// พื้นสีฟ้าอ่อนที่จางหายหลังค่าเปลี่ยน — บอกผู้ใช้ว่า "ระบบเปลี่ยนค่านี้ให้"
export const FLASH_FROM = 'rgba(219, 234, 254, 1)';
export const FLASH_TO = 'rgba(219, 234, 254, 0)';
export const FLASH_TRANSITION = { duration: 0.9, ease: EASE_OUT };

// ค่าที่ระบบคำนวณให้ (เช่น Expire date) — ค่าเก่าเลื่อนขึ้นออก ค่าใหม่เลื่อนขึ้นเข้า + ไฮไลต์จางๆ
// ทั้ง 2 ค่าซ้อนกันในช่อง grid เดียวกัน ความกว้างเลยไม่กระตุกระหว่างสลับ
export function AnimatedValue({ value, children }: { value: string; children?: ReactNode }) {
  return (
    <span className="relative inline-grid overflow-hidden align-bottom">
      <AnimatePresence initial={false}>
        <motion.span
          key={value}
          className="[grid-area:1/1]"
          initial={{ y: '70%', opacity: 0, backgroundColor: FLASH_FROM }}
          animate={{
            y: 0,
            opacity: 1,
            backgroundColor: FLASH_TO,
            transition: {
              y: { duration: DURATION.base, ease: EASE_OUT },
              opacity: { duration: DURATION.base, ease: EASE_OUT },
              backgroundColor: FLASH_TRANSITION,
            },
          }}
          exit={{ y: '-70%', opacity: 0, transition: { duration: DURATION.fast, ease: EASE_IN } }}
        >
          {children ?? value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
