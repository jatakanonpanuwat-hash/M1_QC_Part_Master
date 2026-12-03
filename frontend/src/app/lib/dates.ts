// Logic วันที่ (ตามสเปก PART-MASTER-GROUP1 ข้อ 9) — Start + 180 เป็นค่าเริ่มต้น
// ตั้ง Expire เองได้ที่ฟอร์ม (ส่ง expire_date ไป backend)
// mirror กับ backend/src/models/parts.js
export function calcExpireDate(start: Date): Date {
  const d = new Date(start);
  d.setDate(d.getDate() + 180);
  return d;
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function getDaysLeft(expireDate: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(expireDate); exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp.getTime() - today.getTime()) / 86400000);
}

export function getStatus(expireDate: string): 'Active' | 'Expiring' | 'Expired' {
  const days = getDaysLeft(expireDate);
  if (days < 0) return 'Expired';
  if (days <= 30) return 'Expiring';
  return 'Active';
}

export interface ParsedCode {
  group: string; // G1, G2, ...
  num: number;
}

// 'G2-12' -> { group: 'G2', num: 12 } — ใช้ไม่ได้คืน null
export function parsePartNo(code: string): ParsedCode | null {
  const m = /^G(\d+)-(\d+)$/i.exec(code.trim());
  if (!m) return null;
  return { group: `G${parseInt(m[1], 10)}`, num: parseInt(m[2], 10) };
}

// เรียงตาม (เลขกลุ่ม, เลขรัน)
export function comparePartNo(a: string, b: string): number {
  const pa = parsePartNo(a);
  const pb = parsePartNo(b);
  if (!pa || !pb) return a.localeCompare(b);
  const ga = parseInt(pa.group.slice(1), 10);
  const gb = parseInt(pb.group.slice(1), 10);
  return ga !== gb ? ga - gb : pa.num - pb.num;
}

export function getNextPartNo(existing: string[], group: string): string {
  const g = group.trim().toUpperCase();
  const nums = existing
    .map(parsePartNo)
    .filter((p): p is ParsedCode => !!p && p.group === g)
    .map((p) => p.num);
  return `${g}-${Math.max(...nums, 0) + 1}`;
}

export function formatDateThai(d: string): string {
  // 2026-11-26 -> 26/11/2026
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

// ถังขยะลบถาวรอัตโนมัติหลังกี่วัน — ตรงกับ backend services/trashPurge.js (RETENTION_DAYS)
export const TRASH_RETENTION_DAYS = 30;

// จำนวนวันก่อนของในถังขยะโดนลบถาวร (ศูนย์หรือติดลบ = ครบกำหนดแล้ว)
export function trashDaysLeft(deletedAt: string): number {
  const deleted = new Date(deletedAt).getTime();
  if (Number.isNaN(deleted)) return TRASH_RETENTION_DAYS;
  return TRASH_RETENTION_DAYS - Math.floor((Date.now() - deleted) / 86400000);
}
