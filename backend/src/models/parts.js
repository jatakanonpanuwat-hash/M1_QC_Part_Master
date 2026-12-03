// Part Master หลายกลุ่ม (ตาราง part_masters + part_master_items / mem.parts)
// รหัส Part รูปแบบ G{กลุ่ม}-{รัน} เช่น G1-5, G2-12, G8-1 — รองรับกลุ่มใหม่อัตโนมัติ
// หมายเหตุ: คอลัมน์/คีย์ `g1_no` เป็นชื่อเดิมตั้งแต่สมัยมีแค่ Group 1 ปัจจุบันเก็บรหัส
// ทุกกลุ่ม (ค่าเดียวกับ `part_no` ที่ API ส่งออก) — อย่าเปลี่ยนชื่อคอลัมน์นี้ (FK + ข้อมูลเดิม)
// Logic วันหมดอายุ + สถานะ (ตามสเปก PART-MASTER-GROUP1 ข้อ 9):
//   expire = start + 180 วัน (ค่าเริ่มต้น), เหลือ 0-30 วัน = Expiring, เลยแล้ว = Expired
//   ส่วนเพิ่ม: ส่ง expire_date มาเอง (ตั้งแบบแมนนวล) ได้ ต้องอยู่หลัง start — ไม่ส่ง = คำนวณ start + 180
const crypto = require('crypto');
const { USE_DB } = require('../config');
const { mem } = require('../db/memory');
const { query } = require('../db/mariadb');

const PART_RE = /^G(\d+)-(\d+)$/i;
const GROUP_RE = /^G\d+$/i;

// ---------- logic วันที่ (mirror กับ frontend/src/app/lib/dates.ts) ----------
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// แปลงค่าจาก DB (Date object / string) เป็น YYYY-MM-DD
function asDateStr(v) {
  if (!v) return '';
  if (v instanceof Date) return toISODate(v);
  return String(v).slice(0, 10);
}

function calcExpireDate(startStr) {
  const d = new Date(`${startStr}T00:00:00`);
  d.setDate(d.getDate() + 180);
  return toISODate(d);
}

// expire_date ที่ client ส่งมา (ตั้งเอง) — ว่าง/ไม่ส่ง = คำนวณ start + 180
function resolveExpireDate(startStr, rawExpire) {
  const v = String(rawExpire ?? '').trim().slice(0, 10);
  return v ? v : calcExpireDate(startStr);
}

function getDaysLeft(expireStr) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expireStr}T00:00:00`); exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp.getTime() - today.getTime()) / 86400000);
}

function getStatus(expireStr) {
  const days = getDaysLeft(expireStr);
  if (days < 0) return 'Expired';
  if (days <= 30) return 'Expiring';
  return 'Active';
}

// ---------- รหัส Part / กลุ่ม ----------
// 'G2-12' -> { group: 'G2', num: 12 } — ใช้ไม่ได้คืน null
function parseCode(code) {
  const m = PART_RE.exec(String(code || '').trim());
  if (!m) return null;
  return { group: `G${parseInt(m[1], 10)}`, num: parseInt(m[2], 10) };
}

function groupOf(code) {
  const p = parseCode(code);
  return p ? p.group : '';
}

// เก็บกลุ่มของแถว (แถวเก่าใน store.json ไม่มี group_no → ดึงจากรหัส)
function rowGroup(row) {
  return String(row.group_no || '').trim().toUpperCase() || groupOf(row.g1_no ?? row.part_no);
}

// เรียงตาม (เลขกลุ่ม, เลขรัน)
function compareCodes(a, b) {
  const pa = parseCode(a);
  const pb = parseCode(b);
  if (!pa || !pb) return String(a).localeCompare(String(b));
  const ga = parseInt(pa.group.slice(1), 10);
  const gb = parseInt(pb.group.slice(1), 10);
  return ga !== gb ? ga - gb : pa.num - pb.num;
}

function codeNum(code) {
  const p = parseCode(code);
  return p ? p.num : 0;
}

// ---------- normalize ----------
function normalizeItem(r) {
  return {
    item_no: r.item_no,
    spec_text: r.spec_text,
    measuring_value: r.measuring_value,
  };
}

function normalize(row, items) {
  if (!row) return row;
  const expire = asDateStr(row.expire_date);
  const code = String(row.g1_no ?? row.part_no ?? '');
  return {
    id: row.id,
    part_no: code,
    g1_no: code, // ชื่อเดิม — ค่าเดียวกับ part_no (backward compat)
    group_no: rowGroup(row),
    part_name: row.part_name,
    machine: row.machine || 'Auto sorting',
    process: row.process || 'Sorting 100%',
    start_date: asDateStr(row.start_date),
    expire_date: expire,
    operator_name: row.operator_name || '',
    check_by: row.check_by || '',
    status: getStatus(expire),
    days_left: getDaysLeft(expire),
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
    items: (items || []).map(normalizeItem),
  };
}

// ---------- validation (mirror กับ frontend/src/app/lib/validation.ts) ----------
// คืน null = ผ่าน, string = ข้อความ error ข้อแรก
function validatePartInput(b, { isUpdate = false } = {}) {
  const name = String(b.part_name || '').trim();
  if (!name) return 'กรุณาใส่ Part Name';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.start_date || ''))) return 'วันที่เริ่มไม่ถูกต้อง';
  const d = new Date(`${b.start_date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 'วันที่เริ่มไม่ถูกต้อง';
  const exp = String(b.expire_date ?? '').trim();
  if (exp) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || Number.isNaN(new Date(`${exp}T00:00:00`).getTime())) {
      return 'วันหมดอายุไม่ถูกต้อง';
    }
    if (exp <= String(b.start_date)) return 'วันหมดอายุต้องอยู่หลังวันเริ่ม';
  }
  if (b.process !== undefined && !['Sorting 100%', 'Inspection'].includes(b.process)) return 'Process ไม่ถูกต้อง';
  const items = b.items || [];
  if (!Array.isArray(items) || items.length === 0) return 'ต้องมีอย่างน้อย 1 จุดวัด';
  for (let i = 0; i < items.length; i++) {
    const it = items[i] || {};
    if (!String(it.item_no || '').trim()) return `จุดวัดแถวที่ ${i + 1}: กรุณาใส่ Item`;
    if (!String(it.spec_text || '').trim()) return `จุดวัดแถวที่ ${i + 1}: กรุณาใส่ Spec`;
    const m = String(it.measuring_value ?? '').trim();
    if (m === '' || (m !== '-' && !Number.isFinite(Number(m)))) {
      return `จุดวัดแถวที่ ${i + 1}: Measuring ต้องเป็นตัวเลขหรือ - เท่านั้น`;
    }
  }
  return null;
}

function cleanItems(items) {
  return (items || []).map((it, i) => ({
    item_no: String(it.item_no || '').trim().slice(0, 20),
    spec_text: String(it.spec_text || '').trim().slice(0, 2000),
    measuring_value: String(it.measuring_value ?? '').trim().slice(0, 50),
    sort_order: i,
  }));
}

// ---------- อ่าน (ข้ามแถวในถังขยะ — ดูถังขยะใช้ listTrash) ----------
const isDeleted = (row) => !!row.deleted_at;

async function listParts({ group } = {}) {
  const g = group ? String(group).trim().toUpperCase() : null;
  if (!USE_DB) {
    return mem.parts
      .filter((p) => !isDeleted(p) && (!g || rowGroup(p) === g))
      .map((p) => normalize(p, p.items))
      .sort((a, b) => compareCodes(a.part_no, b.part_no));
  }
  // เรียงใน JS (รองรับเลขกลุ่มหลายหลัก เช่น G10 — SQL เรียง string เพี้ยน)
  const all = g
    ? await query('SELECT * FROM part_masters WHERE deleted_at IS NULL AND group_no = ?', [g])
    : await query('SELECT * FROM part_masters WHERE deleted_at IS NULL');
  const items = all.length
    ? await query('SELECT * FROM part_master_items WHERE g1_no IN (?) ORDER BY sort_order', [all.map((r) => r.g1_no)])
    : [];
  const byCode = new Map();
  for (const it of items) {
    if (!byCode.has(it.g1_no)) byCode.set(it.g1_no, []);
    byCode.get(it.g1_no).push(it);
  }
  return all
    .map((r) => normalize(r, byCode.get(r.g1_no) || []))
    .sort((a, b) => compareCodes(a.part_no, b.part_no));
}

// กลุ่มที่มีข้อมูล + จำนวน (เรียงตามเลขกลุ่ม) — กลุ่มใหม่โผล่เองไม่ต้องแก้โค้ด
async function listGroups() {
  if (!USE_DB) {
    const counts = new Map();
    for (const p of mem.parts) {
      if (isDeleted(p)) continue;
      const g = rowGroup(p);
      if (g) counts.set(g, (counts.get(g) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([group_no, count]) => ({ group_no, count }))
      .sort((a, b) => parseInt(a.group_no.slice(1), 10) - parseInt(b.group_no.slice(1), 10));
  }
  const rows = await query('SELECT group_no, COUNT(*) AS count FROM part_masters WHERE deleted_at IS NULL GROUP BY group_no');
  return rows
    .map((r) => ({ group_no: String(r.group_no), count: Number(r.count) }))
    .sort((a, b) => parseInt(a.group_no.slice(1), 10) - parseInt(b.group_no.slice(1), 10));
}

async function getPart(code) {
  const key = String(code || '').trim().toUpperCase();
  if (!USE_DB) {
    const p = mem.parts.find((x) => !isDeleted(x) && String(x.g1_no ?? x.part_no).toUpperCase() === key);
    return normalize(p, p && p.items);
  }
  const rows = await query('SELECT * FROM part_masters WHERE deleted_at IS NULL AND UPPER(g1_no) = ?', [key]);
  if (!rows[0]) return undefined;
  const items = await query('SELECT * FROM part_master_items WHERE g1_no = ? ORDER BY sort_order', [rows[0].g1_no]);
  return normalize(rows[0], items);
}

// แถวในถังขยะ (คืน undefined ถ้าไม่มีหรือยังไม่ถูกลบ)
async function getTrashPart(code) {
  const key = String(code || '').trim().toUpperCase();
  if (!USE_DB) {
    const p = mem.parts.find((x) => isDeleted(x) && String(x.g1_no ?? x.part_no).toUpperCase() === key);
    return p ? { ...normalize(p, p.items), deleted_at: p.deleted_at, deleted_by: p.deleted_by || null } : undefined;
  }
  const rows = await query('SELECT * FROM part_masters WHERE deleted_at IS NOT NULL AND UPPER(g1_no) = ?', [key]);
  if (!rows[0]) return undefined;
  const items = await query('SELECT * FROM part_master_items WHERE g1_no = ? ORDER BY sort_order', [rows[0].g1_no]);
  return { ...normalize(rows[0], items), deleted_at: rows[0].deleted_at, deleted_by: rows[0].deleted_by || null };
}

// รายการในถังขยะ (ลบล่าสุดก่อน)
async function listTrash({ group } = {}) {
  const g = group ? String(group).trim().toUpperCase() : null;
  if (!USE_DB) {
    return mem.parts
      .filter((p) => isDeleted(p) && (!g || rowGroup(p) === g))
      .map((p) => ({ ...normalize(p, p.items), deleted_at: p.deleted_at, deleted_by: p.deleted_by || null }))
      .sort((a, b) => String(b.deleted_at).localeCompare(String(a.deleted_at)));
  }
  const rows = g
    ? await query('SELECT * FROM part_masters WHERE deleted_at IS NOT NULL AND group_no = ? ORDER BY deleted_at DESC', [g])
    : await query('SELECT * FROM part_masters WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC');
  const items = rows.length
    ? await query('SELECT * FROM part_master_items WHERE g1_no IN (?) ORDER BY sort_order', [rows.map((r) => r.g1_no)])
    : [];
  const byCode = new Map();
  for (const it of items) {
    if (!byCode.has(it.g1_no)) byCode.set(it.g1_no, []);
    byCode.get(it.g1_no).push(it);
  }
  return rows.map((r) => ({ ...normalize(r, byCode.get(r.g1_no) || []), deleted_at: r.deleted_at, deleted_by: r.deleted_by || null }));
}

// เลขถัดไปของกลุ่ม (ค่าเริ่มต้น G1 — ชื่อเดิม nextG1 ยังใช้ได้)
// นับรวมแถวในถังขยะด้วย — เลขที่เคยใช้แล้วจะไม่ถูกใช้ซ้ำ
async function nextCode(group = 'G1') {
  const g = String(group || 'G1').trim().toUpperCase();
  if (!USE_DB) {
    const max = mem.parts.reduce((m, p) => (rowGroup(p) === g ? Math.max(m, codeNum(p.g1_no ?? p.part_no)) : m), 0);
    return `${g}-${max + 1}`;
  }
  const rows = await query('SELECT g1_no FROM part_masters WHERE group_no = ?', [g]);
  const max = rows.reduce((m, r) => Math.max(m, codeNum(r.g1_no)), 0);
  return `${g}-${max + 1}`;
}

async function nextG1() {
  return nextCode('G1');
}

// ชื่อซ้ำในกลุ่มเดียวกันไหม (เทียบแบบ trim + ไม่สนตัวพิมพ์เล็กใหญ่)
// ชื่อซ้ำข้ามกลุ่มได้ (เช่น Part เดียวกันอยู่ทั้ง G2 และ G4) — excludeCode ใช้ตอนแก้ไข
// นับรวมแถวในถังขยะด้วย — ชื่อที่ถูกลบยังจองอยู่จนกว่าจะลบถาวร
async function partNameTaken(name, excludeCode, groupNo) {
  const key = String(name || '').trim().toLowerCase();
  const ex = excludeCode ? String(excludeCode).trim().toUpperCase() : null;
  const g = groupNo ? String(groupNo).trim().toUpperCase() : null;
  if (!USE_DB) {
    return mem.parts.some((p) =>
      String(p.part_name || '').trim().toLowerCase() === key &&
      (!g || rowGroup(p) === g) &&
      String(p.g1_no ?? p.part_no).toUpperCase() !== ex);
  }
  const rows = await query(
    'SELECT g1_no FROM part_masters WHERE group_no = ? AND LOWER(TRIM(part_name)) = ?',
    [g, key]
  );
  return rows.some((r) => String(r.g1_no).toUpperCase() !== ex);
}

// ---------- เขียน ----------
async function createPart(b) {
  const rawCode = String(b.part_no ?? b.g1_no ?? '').trim().toUpperCase();
  const wantGroup = String(b.group_no || '').trim().toUpperCase();
  let parsed = rawCode ? parseCode(rawCode) : null;
  if (rawCode && !parsed) throw Object.assign(new Error('CODE_FORMAT'), { statusCode: 400 });
  if (parsed && wantGroup && parsed.group !== wantGroup) {
    throw Object.assign(new Error('GROUP_MISMATCH'), { statusCode: 400 });
  }
  const group = parsed ? parsed.group : (wantGroup || 'G1');
  const code = parsed ? `${parsed.group}-${parsed.num}` : (await nextCode(group));
  const start = String(b.start_date).slice(0, 10);
  const row = {
    id: crypto.randomUUID(),
    g1_no: code, // ชื่อคอลัมน์เดิม — เก็บรหัสทุกกลุ่ม
    group_no: group,
    part_name: String(b.part_name).trim().slice(0, 200),
    machine: String(b.machine || 'Auto sorting').trim().slice(0, 100) || 'Auto sorting',
    process: b.process || 'Sorting 100%',
    start_date: start,
    expire_date: resolveExpireDate(start, b.expire_date), // ไม่ส่งมา = start + 180
    operator_name: String(b.operator_name || '').trim().slice(0, 200),
    check_by: String(b.check_by || '').trim().slice(0, 200),
  };
  const items = cleanItems(b.items);
  if (!USE_DB) {
    const now = new Date().toISOString();
    mem.parts.push({ ...row, created_at: now, updated_at: now, items });
  } else {
    const cols = Object.keys(row);
    await query(`INSERT INTO part_masters (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => row[c]));
    for (const it of items) {
      await query('INSERT INTO part_master_items (id, g1_no, item_no, spec_text, measuring_value, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), code, it.item_no, it.spec_text, it.measuring_value, it.sort_order]);
    }
  }
  return getPart(code);
}

async function updatePart(code, b) {
  const old = await getPart(code);
  if (!old) return undefined;
  const start = String(b.start_date || old.start_date).slice(0, 10);
  const patch = {
    part_name: String(b.part_name ?? old.part_name).trim().slice(0, 200),
    machine: String(b.machine ?? old.machine).trim().slice(0, 100) || 'Auto sorting',
    process: b.process ?? old.process,
    start_date: start,
    expire_date: resolveExpireDate(start, b.expire_date), // ไม่ส่งมา = คำนวณจาก Start ใหม่
    operator_name: String(b.operator_name ?? '').trim().slice(0, 200),
    check_by: String(b.check_by ?? '').trim().slice(0, 200),
  };
  const items = b.items !== undefined ? cleanItems(b.items) : null;
  if (!USE_DB) {
    const p = mem.parts.find((x) => x.id === old.id);
    Object.assign(p, patch, { updated_at: new Date().toISOString() });
    if (items) p.items = items;
  } else {
    const cols = Object.keys(patch);
    await query(`UPDATE part_masters SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE g1_no = ?`,
      [...cols.map((c) => patch[c]), old.part_no]);
    if (items) {
      await query('DELETE FROM part_master_items WHERE g1_no = ?', [old.part_no]);
      for (const it of items) {
        await query('INSERT INTO part_master_items (id, g1_no, item_no, spec_text, measuring_value, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
          [crypto.randomUUID(), old.part_no, it.item_no, it.spec_text, it.measuring_value, it.sort_order]);
      }
    }
  }
  return getPart(old.part_no);
}

// ย้ายลงถังขยะ (soft delete — กู้ได้, ลบถาวรใช้ destroyPart)
async function deletePart(code, { by } = {}) {
  const old = await getPart(code);
  if (!old) return undefined;
  if (!USE_DB) {
    const p = mem.parts.find((x) => x.id === old.id);
    Object.assign(p, { deleted_at: new Date().toISOString(), deleted_by: by || null, updated_at: new Date().toISOString() });
  } else {
    await query('UPDATE part_masters SET deleted_at = NOW(), deleted_by = ? WHERE g1_no = ?', [by || null, old.part_no]);
  }
  return old;
}

// กู้คืนจากถังขยะ — ชื่อชนกับแถวที่ใช้งานอยู่คืน 409 (กันไว้ชั้นนึง ปกติเกิดไม่ได้เพราะชื่อในถังยังจองอยู่)
async function restorePart(code) {
  const trashed = await getTrashPart(code);
  if (!trashed) return undefined;
  if (await partNameTaken(trashed.part_name, trashed.part_no, trashed.group_no)) {
    throw Object.assign(new Error(`Part Name นี้มีอยู่ในกลุ่ม ${trashed.group_no} แล้ว`), { statusCode: 409 });
  }
  if (!USE_DB) {
    const p = mem.parts.find((x) => x.id === trashed.id);
    Object.assign(p, { deleted_at: null, deleted_by: null, updated_at: new Date().toISOString() });
  } else {
    await query('UPDATE part_masters SET deleted_at = NULL, deleted_by = NULL WHERE g1_no = ?', [trashed.part_no]);
  }
  return getPart(trashed.part_no);
}

// ลบถาวร (กู้ไม่ได้) — ใช้กับแถวไหนก็ได้, route ถังขยะเช็คเองว่าต้องอยู่ในถังขยะก่อน
async function destroyPart(code) {
  const key = String(code || '').trim().toUpperCase();
  if (!USE_DB) {
    const i = mem.parts.findIndex((x) => String(x.g1_no ?? x.part_no).toUpperCase() === key);
    if (i < 0) return undefined;
    const [gone] = mem.parts.splice(i, 1);
    return normalize(gone, gone.items);
  }
  const rows = await query('SELECT * FROM part_masters WHERE UPPER(g1_no) = ?', [key]);
  if (!rows[0]) return undefined;
  await query('DELETE FROM part_masters WHERE g1_no = ?', [rows[0].g1_no]); // items ลบตามด้วย ON DELETE CASCADE
  return normalize(rows[0], []);
}

// ล้างถังขยะทั้งหมด — คืนจำนวนที่ลบ
async function emptyTrash() {
  if (!USE_DB) {
    const kept = mem.parts.filter((p) => !isDeleted(p));
    const n = mem.parts.length - kept.length;
    mem.parts.length = 0;
    mem.parts.push(...kept);
    return n;
  }
  const res = await query('DELETE FROM part_masters WHERE deleted_at IS NOT NULL');
  return Number(res.affectedRows || 0);
}

// ลบถาวรแถวที่อยู่ในถังขยะเกิน days วัน — คืน { count, items } (items = part_no ที่ลบ)
async function purgeExpiredTrash(days = 30) {
  if (!USE_DB) {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const expired = mem.parts.filter((p) => p.deleted_at && new Date(p.deleted_at).getTime() <= cutoff);
    const codes = new Set(expired.map((p) => String(p.g1_no ?? p.part_no)));
    const kept = mem.parts.filter((p) => !codes.has(String(p.g1_no ?? p.part_no)));
    mem.parts.length = 0;
    mem.parts.push(...kept);
    return { count: expired.length, items: [...codes] };
  }
  const rows = await query(
    'SELECT g1_no FROM part_masters WHERE deleted_at IS NOT NULL AND deleted_at <= DATE_SUB(NOW(), INTERVAL ? DAY)',
    [days]
  );
  if (rows.length === 0) return { count: 0, items: [] };
  await query(
    'DELETE FROM part_masters WHERE deleted_at IS NOT NULL AND deleted_at <= DATE_SUB(NOW(), INTERVAL ? DAY)',
    [days]
  ); // items ลบตามด้วย ON DELETE CASCADE
  return { count: rows.length, items: rows.map((r) => r.g1_no) };
}

// ทำสำเนา — ก๊อป Spec/Measuring ไป Part ใหม่เลขถัดไปของกลุ่มเดิม (start = วันนี้)
async function duplicatePart(code) {
  const src = await getPart(code);
  if (!src) return undefined;
  // Part Name ต้อง unique ในกลุ่ม — เติมเลขต่อท้ายจนกว่าจะไม่ซ้ำ
  let name = src.part_name;
  for (let n = 2; await partNameTaken(name, null, src.group_no); n++) name = `${src.part_name} (${n})`;
  return createPart({
    group_no: src.group_no,
    part_name: name,
    machine: src.machine,
    process: src.process,
    start_date: toISODate(new Date()),
    operator_name: src.operator_name,
    check_by: src.check_by,
    items: src.items,
  });
}

module.exports = {
  PART_RE, GROUP_RE, parseCode, groupOf, compareCodes,
  calcExpireDate, getDaysLeft, getStatus, nextCode, nextG1,
  validatePartInput, partNameTaken,
  listParts, listGroups, getPart, createPart, updatePart, deletePart, duplicatePart,
  getTrashPart, listTrash, restorePart, destroyPart, emptyTrash, purgeExpiredTrash,
};
