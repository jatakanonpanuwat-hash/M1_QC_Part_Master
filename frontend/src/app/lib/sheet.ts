// โครงแถวของฟอร์มกระดาษ SP-QC-295B — แยกเป็น pure function เพื่อเทสได้
// ตารางมี 14 แถวรวมหัวตารางเสมอ: หัว + จุดวัดจริง + แถวว่าง + แถวรหัส Part + แถวว่างหลังรหัส 2 แถว
import type { PartItem } from '../types/part';

export type SheetRow =
  | { kind: 'header' }
  | { kind: 'item'; item: PartItem }
  | { kind: 'blank' }
  | { kind: 'code'; part_no: string };

export function buildSheetRows(items: PartItem[], part_no: string): SheetRow[] {
  const rows: SheetRow[] = [{ kind: 'header' }];
  for (const item of items) rows.push({ kind: 'item', item });
  // แถวว่างก่อนรหัส = 10 - จำนวนจุดวัดจริง (2 จุด → 8 แถว, 4 จุด → 6 แถว ตามตัวอย่างในสเปก)
  const blanksBefore = Math.max(0, 10 - items.length);
  for (let i = 0; i < blanksBefore; i++) rows.push({ kind: 'blank' });
  rows.push({ kind: 'code', part_no });
  // แถวว่างหลังรหัส — ปกติ 2 แถว แต่ถ้าจุดวัดเกิน 10 ให้ลดลงเพื่อคง 14 แถวรวม
  // (11 จุด → เหลือ 1 แถว, 12 จุด → ไม่เหลือ; เกิน 12 จุดตารางจะยาวตามข้อมูลจริง)
  const blanksAfter = Math.max(0, 2 - Math.max(0, items.length - 10));
  for (let i = 0; i < blanksAfter; i++) rows.push({ kind: 'blank' });
  return rows;
}
