// Validation ฝั่งฟอร์ม — mirror กับ backend validatePartInput (+ ตรวจรหัส/กลุ่มแบบเดียวกับ routes)
// คืน null = ผ่าน, string = ข้อความ error ข้อแรก
export interface PartFormItem {
  item_no: string;
  spec_text: string;
  measuring_value: string;
}

export interface PartFormData {
  part_no: string;
  group_no: string;
  part_name: string;
  machine: string;
  process: string;
  start_date: string;
  expire_date?: string; // มีค่าเฉพาะตอนตั้งเอง
  operator_name: string;
  check_by: string;
  items: PartFormItem[];
}

export function isValidMeasuring(v: string): boolean {
  const m = v.trim();
  return m !== '' && (m === '-' || Number.isFinite(Number(m)));
}

// กรองข้อความระหว่างพิมพ์ในช่อง Measuring — เก็บเฉพาะตัวเลข จุดทศนิยมจุดเดียว และ - นำหน้า
export function filterMeasuringInput(v: string): string {
  let out = '';
  let hasDot = false;
  for (const ch of v) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (ch === '.' && !hasDot) {
      out += ch;
      hasDot = true;
    } else if (ch === '-' && out === '') out += ch;
  }
  return out;
}

export function validatePartForm(b: PartFormData): string | null {
  const group = b.group_no.trim().toUpperCase();
  if (!/^G\d+$/.test(group)) return 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...';
  const m = /^G(\d+)-(\d+)$/i.exec(b.part_no.trim());
  if (!m) return 'เลข Part ต้องเป็นรูปแบบ G1-123 (G ตามด้วยเลขกลุ่ม-เลขรัน)';
  if (`G${parseInt(m[1], 10)}` !== group) return `เลข ${b.part_no.trim()} ไม่ตรงกับกลุ่ม ${group}`;
  if (!b.part_name.trim()) return 'กรุณาใส่ Part Name';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.start_date || '')) return 'วันที่เริ่มไม่ถูกต้อง';
  if (b.expire_date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.expire_date)) return 'วันหมดอายุไม่ถูกต้อง';
    if (b.expire_date <= b.start_date) return 'วันหมดอายุต้องอยู่หลังวันเริ่ม';
  }
  if (!['Sorting 100%', 'Inspection'].includes(b.process)) return 'Process ไม่ถูกต้อง';
  if (!Array.isArray(b.items) || b.items.length === 0) return 'ต้องมีอย่างน้อย 1 จุดวัด';
  for (let i = 0; i < b.items.length; i++) {
    const it = b.items[i];
    if (!it.item_no.trim()) return `จุดวัดแถวที่ ${i + 1}: กรุณาใส่ Item`;
    if (!it.spec_text.trim()) return `จุดวัดแถวที่ ${i + 1}: กรุณาใส่ Spec`;
    if (!isValidMeasuring(it.measuring_value)) {
      return `จุดวัดแถวที่ ${i + 1}: Measuring ต้องเป็นตัวเลขหรือ - เท่านั้น`;
    }
  }
  return null;
}
