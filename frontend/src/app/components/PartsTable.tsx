import { useRef } from 'react';
import { useNavigate } from 'react-router';
import { MotionConfig, motion } from 'motion/react';
import { rowMotion } from '../lib/motion';
import type { PartMaster, PartStatus } from '../types/part';
import { StatusDot } from './StatusDot';
import { DragTrashOverlay, useDragToTrash } from './DragToTrash';
import { formatDateThai } from '../lib/dates';


export function daysLeftText(days: number): string {
  return days >= 0 ? `เหลือ ${days} วัน` : `เกิน ${-days} วัน`;
}

// โทนสีแถวตามความเร่งด่วน — แถบสีด้านซ้าย + พื้นหลังจาง (คอลัมน์สถานะยังเป็นจุดสี+ข้อความตามสเปกข้อ 8)
const ROW_TONE: Record<PartStatus, string> = {
  Active: 'hover:bg-[#F9FAFB]',
  Expiring: 'bg-amber-50 shadow-[inset_4px_0_0_#D97706] hover:bg-amber-100/70',
  Expired: 'bg-red-50 shadow-[inset_4px_0_0_#DC2626] hover:bg-red-100/70',
};

// หัวคอลัมน์ตารางรายการ — ใช้ร่วมกับ skeleton ตอนโหลด จะได้ตรงกันเสมอ
export const PARTS_COLUMNS = [
  'Part No',
  'กลุ่ม',
  'Part Name',
  'M/C',
  'Process',
  'Start',
  'Expire',
  'เหลืออีกกี่วัน',
  'สถานะ',
  'Operator',
  'Check by',
];

// ตารางรายการ Part Master — แทน tab G(1-60) ถึง G(421-) กับ DB
// ส่ง selected/onToggle/onToggleAll มา = เปิดคอลัมน์ติ๊กเลือก (สำหรับลบหลายรายการ)
// ส่ง onDropTrash มาด้วย = ลากแถวที่ติ๊กไว้ลงถังขยะกลางล่างเพื่อลบได้
export function PartsTable({
  parts,
  selected,
  onToggle,
  onToggleAll,
  onDropTrash,
}: {
  parts: PartMaster[];
  selected?: Set<string>;
  onToggle?: (partNo: string, index: number, shift: boolean) => void;
  onToggleAll?: (selectAll: boolean) => void;
  onDropTrash?: (partNos: string[]) => void;
}) {
  const navigate = useNavigate();
  const allChecked = !!selected && parts.length > 0 && parts.every((p) => selected.has(p.part_no));
  const someChecked = !!selected && parts.some((p) => selected.has(p.part_no));
  const dragCtl = useDragToTrash({ enabled: !!selected && !!onToggle && !!onDropTrash, selected, parts, onDropTrash });

  // จำว่าตอนคลิกกด Shift ค้างไหม (onChange ไม่มี shiftKey ให้ — click เกิดก่อน change เสมอ)
  const shiftDown = useRef(false);

  if (parts.length === 0) {
    return <p className="py-8 text-center text-sm text-[#6B7280]">ไม่พบรายการ</p>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="max-h-[calc(100vh-15rem)] overflow-auto">
      <table
        className={`w-full text-sm ${dragCtl.drag ? 'select-none' : ''}`}
        onContextMenu={(e) => {
          if (dragCtl.drag) e.preventDefault();
        }}
      >
        <thead>
          <tr className="sticky top-0 z-10 bg-white text-left text-xs text-[#6B7280] shadow-[inset_0_-2px_0_#0066B3]">
            {selected && onToggleAll && (
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = !allChecked && someChecked;
                  }}
                  onChange={(e) => onToggleAll(e.target.checked)}
                  className="h-4 w-4 align-middle accent-[#0066B3]"
                  aria-label="เลือกทุกรายการที่เห็น"
                />
              </th>
            )}
            {PARTS_COLUMNS.map((c) => (
              <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody style={dragCtl.drag ? { cursor: 'grabbing' } : undefined}>
          {parts.map((p, i) => (
            <motion.tr
              key={p.part_no}
              {...rowMotion(i)}
              onPointerDown={(e) => dragCtl.onRowPointerDown(e, p.part_no)}
              onClick={() => {
                if (dragCtl.consumeJustDragged()) return;
                navigate(`/parts/${encodeURIComponent(p.part_no)}`);
              }}
              className={`cursor-pointer border-b border-[#E5E7EB] ${ROW_TONE[p.status]}`}
            >
              {selected && onToggle && (
                <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selected.has(p.part_no)}
                    onClick={(e) => {
                      shiftDown.current = e.shiftKey;
                    }}
                    onChange={() => onToggle(p.part_no, i, shiftDown.current)}
                    className="h-4 w-4 align-middle accent-[#0066B3]"
                    aria-label={`เลือก ${p.part_no}`}
                  />
                </td>
              )}
              <td className="whitespace-nowrap px-3 py-2 font-mono">{p.part_no}</td>
              <td className="whitespace-nowrap px-3 py-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs">{p.group_no}</span>
              </td>
              <td className="whitespace-nowrap px-3 py-2">{p.part_name}</td>
              <td className="whitespace-nowrap px-3 py-2">{p.machine}</td>
              <td className="whitespace-nowrap px-3 py-2">{p.process}</td>
              <td className="whitespace-nowrap px-3 py-2 font-mono">{formatDateThai(p.start_date)}</td>
              <td className="whitespace-nowrap px-3 py-2 font-mono">{formatDateThai(p.expire_date)}</td>
              <td className="whitespace-nowrap px-3 py-2">{daysLeftText(p.days_left)}</td>
              <td className="whitespace-nowrap px-3 py-2">
                <StatusDot status={p.status} />
              </td>
              <td className="whitespace-nowrap px-3 py-2">{p.operator_name || '-'}</td>
              <td className="whitespace-nowrap px-3 py-2">{p.check_by || '-'}</td>
            </motion.tr>
          ))}
        </tbody>
      </table>
      </div>
      <DragTrashOverlay drag={dragCtl.drag} dropping={dragCtl.dropping} trashRef={dragCtl.trashRef} />
    </MotionConfig>
  );
}
