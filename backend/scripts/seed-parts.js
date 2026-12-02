// นำเข้า Part Master ผ่าน API — รัน backend ไว้ก่อน แล้วเปิดอีกหน้าต่าง:
//   npm run seed:sample            ใช้ข้อมูลตัวอย่าง 2 รายการในไฟล์นี้ (โฟลเดอร์ scripts/)
//   npm run seed -- --file <path>  ใช้ไฟล์ part_master_seed.json ของจริง (230 รายการ)
//   เพิ่ม --clear เพื่อลบของเดิมทั้งหมดก่อนนำเข้า
// ถ้าตั้ง ADMIN_SECRET ใน .env สคริปต์จะอ่านค่าเอง; ถ้า backend ไม่ได้รันที่ port 5000 ให้ส่ง --url http://host:port
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const BASE_URL = (opt('--url') || 'http://localhost:5000').replace(/\/$/, '');
const ADMIN_SECRET = process.env.ADMIN_SECRET || '';
const headers = { 'Content-Type': 'application/json', ...(ADMIN_SECRET ? { 'x-admin-secret': ADMIN_SECRET } : {}) };

async function api(method, apiPath, body) {
  const res = await fetch(`${BASE_URL}${apiPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${apiPath}: ${data.error || res.status}`);
  return data;
}

// ล้างข้อมูลตามสเปกข้อ 4.4: trim ชื่อ, ทิ้ง #REF!, ทิ้งจุดวัดที่ไม่มี spec
function cleanRecord(r) {
  const partName = String(r.part_name || '').trim();
  if (!partName || partName.includes('#REF!')) return null;
  const items = (r.items || [])
    .map((it) => ({
      item_no: String(it.item ?? it.item_no ?? '').trim(),
      spec_text: String(it.spec ?? it.spec_text ?? '').trim(),
      measuring_value: String(it.measuring ?? it.measuring_value ?? '').trim(),
    }))
    .filter((it) => it.spec_text && !it.spec_text.includes('#REF!'));
  if (items.length === 0) return null;
  const code = String(r.part_no || r.g1_no || r.g1 || '').trim().toUpperCase();
  return {
    part_no: code,
    group_no: String(r.group_no || (code.split('-')[0] || '')).trim().toUpperCase(),
    part_name: partName,
    machine: r.machine || 'Auto sorting',
    process: r.process || 'Sorting 100%',
    start_date: String(r.start_date || '').slice(0, 10),
    operator_name: String(r.operator_name || '').trim(),
    check_by: String(r.check_by || '').trim(),
    items,
  };
}

async function main() {
  const file = opt('--file') || (args.includes('--sample')
    ? path.join(__dirname, 'part_master_seed.sample.json')
    : path.join(__dirname, '..', 'data', 'part_master_seed.json'));
  if (!fs.existsSync(file)) {
    console.error(`ไม่พบไฟล์ ${file}`);
    console.error('ใช้ --sample สำหรับข้อมูลตัวอย่าง หรือ --file <path> สำหรับไฟล์จริง 230 รายการ');
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const records = (Array.isArray(raw) ? raw : [raw]).map(cleanRecord).filter(Boolean);
  console.log(`อ่าน ${records.length} รายการจาก ${file}`);

  if (args.includes('--clear')) {
    // ลบถาวรทีละตัว (ย้ายลงถังขยะแล้วทำลาย — ไม่งั้นชื่อที่ลบจะจองอยู่แล้ว seed ชน)
    const existing = await api('GET', '/api/parts');
    for (const p of existing) {
      const code = encodeURIComponent(p.part_no || p.g1_no);
      await api('DELETE', `/api/parts/${code}`);
      await api('DELETE', `/api/parts/trash/${code}`);
    }
    console.log(`ลบของเดิม ${existing.length} รายการ`);
  }

  let ok = 0;
  for (const r of records) {
    try {
      await api('POST', '/api/parts', r);
      ok++;
    } catch (err) {
      console.error(`ข้าม ${r.part_no || r.part_name}: ${err.message}`);
    }
  }
  console.log(`นำเข้าสำเร็จ ${ok}/${records.length} รายการ`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { cleanRecord };
