import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';

// เช็คบ็อกซ์ 16px แบบมีแอนิเมชัน — กดแล้วกล่องเด้ง ติ๊กถูกวาดเส้น
// คง input จริงไว้ (คีย์บอร์ด/โปรแกรมอ่านจอเหมือนเดิม) เพิ่มแค่ติ๊ก SVG ซ้อนด้านบน
export function AnimatedCheckbox({
  checked,
  indeterminate = false,
  onChange,
  onClick,
  label,
  disabled = false,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  onClick?: (e: ReactMouseEvent<HTMLInputElement>) => void;
  label?: string;
  disabled?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLInputElement>(null);
  const filled = checked || indeterminate;

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);

  return (
    <span className="relative inline-flex h-4 w-4 shrink-0 align-middle">
      <motion.input
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        whileTap={reduceMotion || disabled ? undefined : { scale: 0.8 }}
        className={`h-4 w-4 appearance-none rounded-[4px] border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          filled
            ? 'border-[#0066B3] bg-[#0066B3]'
            : 'border-slate-300 bg-white hover:border-[#0066B3]'
        }`}
      />
      <svg viewBox="0 0 16 16" aria-hidden="true" className="pointer-events-none absolute inset-0 h-4 w-4">
        <motion.path
          d="M4.5 8.5l3 3 4.5-6"
          fill="none"
          stroke="#fff"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={checked ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 550, damping: 25 }
          }
        />
      </svg>
      {indeterminate && !checked && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="h-0.5 w-2 rounded-full bg-white" />
        </span>
      )}
    </span>
  );
}
