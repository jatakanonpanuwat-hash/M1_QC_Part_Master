// type ของ Part Master — ตรงกับ backend/src/models/parts.js
// part_no = รหัส G{กลุ่ม}-{รัน} (G1-5, G2-12, ...) / group_no = กลุ่ม (G1, G2, ...)
export type PartStatus = 'Active' | 'Expiring' | 'Expired';
export type ProcessType = 'Sorting 100%' | 'Inspection';

export interface PartItem {
  item_no: string;
  spec_text: string;
  measuring_value: string;
}

export interface PartMaster {
  id: string;
  part_no: string;
  /** @deprecated ชื่อเดิม — ค่าเดียวกับ part_no */
  g1_no: string;
  group_no: string;
  part_name: string;
  machine: string;
  process: ProcessType;
  start_date: string; // YYYY-MM-DD
  expire_date: string; // YYYY-MM-DD (= start + 180 วัน)
  operator_name: string;
  check_by: string;
  status: PartStatus;
  days_left: number;
  created_at: string | null;
  updated_at: string | null;
  items: PartItem[];
}

export interface PartGroup {
  group_no: string;
  count: number;
}

export interface LogEntry {
  id: number;
  timestamp: string;
  employee_id: string | null;
  employee_name: string | null;
  action: string;
  item_id: string | null; // เก็บเลข Part (G1-5, G2-12, ...)
  item_name: string | null; // เก็บ Part Name
  details: string | null;
}

export interface Health {
  ok: boolean;
  db: boolean;
  mode: 'mariadb' | 'memory';
}

// โหมดนำเข้า Excel: skip = ข้ามตัวที่มีแล้ว, update = ทับตัวที่มีแล้ว, clear = ล้างทั้งหมดก่อน
export type ImportMode = 'skip' | 'update' | 'clear';

export interface ImportErrorItem {
  part_no: string;
  error: string;
}

export interface ImportSummary {
  files: string[];
  mode: ImportMode;
  parsed: number;
  created: number;
  updated: number;
  skipped: number;
  cleared: number;
  byGroup: Record<string, number>;
  errors: ImportErrorItem[];
  warnings: string[];
}

// ตัวอย่างเปรียบเทียบก่อนนำเข้า (ไม่เขียนข้อมูล)
export interface PreviewChange {
  field: string;
  old: string;
  new: string;
}

export interface PreviewNewPart {
  part_no: string;
  part_name: string;
  group_no: string;
  items: number;
}

export interface PreviewChangedPart {
  part_no: string;
  part_name: string;
  changes: PreviewChange[];
  totalChanges: number;
}

export interface ImportPreview {
  files: string[];
  parsed: number;
  newParts: PreviewNewPart[];
  newTotal: number;
  changed: PreviewChangedPart[];
  changedTotal: number;
  unchanged: number;
  errors: ImportErrorItem[];
  warnings: string[];
}
