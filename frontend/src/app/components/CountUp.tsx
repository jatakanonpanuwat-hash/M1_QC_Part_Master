import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';

// ตัวเลขนับขึ้นจาก 0 (ถ้า OS เปิดลดแอนิเมชันแสดงเลขจริงทันที)
export function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    const controls = animate(0, value, {
      duration: 0.8,
      ease: 'easeOut',
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);
  return <>{display}</>;
}
