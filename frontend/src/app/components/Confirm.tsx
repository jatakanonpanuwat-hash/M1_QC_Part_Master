import { motion } from 'motion/react';
import { Button } from './ui/button';
import { backdrop, modalPanel } from '../lib/motion';
import { Spinner } from './Spinner';

// หน้าต่างยืนยัน (ก่อนบันทึก/ลบ) — tone ปุ่มยืนยัน: ลบ = แดง, บันทึก = น้ำเงิน
export function Confirm({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  busy,
  tone = 'destructive',
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  tone?: 'destructive' | 'default';
}) {
  return (
    <motion.div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" {...backdrop}>
      <motion.div className="w-full max-w-sm rounded-md border border-[#E5E7EB] bg-white p-6 shadow-xl" {...modalPanel}>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-2 text-sm text-[#6B7280]">{message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            ยกเลิก
          </Button>
          <Button variant={tone} onClick={onConfirm} disabled={busy}>
            {busy ? (
              <>
                <Spinner size={14} /> กำลังทำ…
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
