// นำเข้า Part Master จากไฟล์ Excel ผ่านหน้าเว็บ — editor ขึ้นไป
// อัปโหลด .xlsx (หลายไฟล์ได้) -> รัน scripts/import-from-xlsx.py (ตัวเดียวกับ CLI)
//   POST /api/parts/import/preview — อ่าน + เทียบกับข้อมูลเดิม (ไม่เขียนอะไร)
//   POST /api/parts/import         — อ่าน + บันทึกตามโหมด
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { execFile } = require('child_process');
const { promisify } = require('util');
const {
  PART_RE, GROUP_RE, validatePartInput, partNameTaken,
  listParts, getPart, getTrashPart, createPart, updatePart, destroyPart,
} = require('../models/parts');
const { addLog } = require('../models/logs');
const { cleanRecord } = require('../../scripts/seed-parts');

const execFileAsync = promisify(execFile);
const IMPORT_PY = path.resolve(__dirname, '..', '..', 'scripts', 'import-from-xlsx.py');
const MAX_FILES = 10;
const MAX_MB = 25;
const MODES = ['skip', 'update', 'clear'];

const FIELD_LABELS = {
  part_name: 'Part Name',
  machine: 'M/C',
  process: 'Process',
  start_date: 'Start date',
  operator_name: 'Operator',
  check_by: 'Check by',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: MAX_FILES },
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === '.xlsx') cb(null, true);
    else cb(new Error(`ไฟล์ ${file.originalname} ไม่ใช่ .xlsx`));
  },
});

// error อัปโหลด (ผิดชนิด/ใหญ่เกิน/เยอะเกิน) ตอบเป็น JSON 400 ให้หน้าเว็บแสดงข้อความได้
function uploadFields(req, res, next) {
  upload.array('files', MAX_FILES)(req, res, (err) => {
    if (!err) return next();
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `ไฟล์ใหญ่เกิน ${MAX_MB}MB`
      : err.code === 'LIMIT_FILE_COUNT' ? `อัปโหลดได้ครั้งละไม่เกิน ${MAX_FILES} ไฟล์`
      : err.message;
    res.status(400).json({ error: msg });
  });
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

// เขียนไฟล์ลงโฟลเดอร์ชั่วคราว -> รันสคริปต์อ่าน -> คืน records + warnings (ลบโฟลเดอร์ทิ้งเสมอ)
async function parseUploads(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-import-'));
  try {
    for (const f of files) {
      const safe = path.basename(f.originalname) || 'upload.xlsx';
      fs.writeFileSync(path.join(dir, `${crypto.randomUUID()}-${safe}`), f.buffer);
    }
    const outJson = path.join(dir, 'seed.json');
    let stdout = '';
    try {
      // PYTHONUTF8: บังคับให้ print() ภาษาไทยของสคริปต์ออกมาเป็น UTF-8 (ไม่งั้น Windows ให้มาเป็น ANSI แล้วเพี้ยน)
      ({ stdout } = await execFileAsync('python', [IMPORT_PY, '--dir', dir, '--out', outJson],
        {
          timeout: 180000, maxBuffer: 10 * 1024 * 1024,
          env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
        }));
    } catch (err) {
      if (err.code === 'ENOENT') {
        throw httpError(500, 'ไม่พบ Python บน server — ติดตั้ง Python + openpyxl ก่อน');
      }
      const tail = String(err.stderr || err.stdout || err.message).split('\n').slice(-8).join('\n');
      throw httpError(400, `อ่านไฟล์ Excel ไม่ได้:\n${tail}`);
    }
    const warnings = String(stdout || '').split('\n').filter((l) => l.includes('[warn]')).slice(0, 30);
    const raw = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    const records = (Array.isArray(raw) ? raw : [raw]).map(cleanRecord).filter(Boolean);
    return { records, warnings };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ตรวจ 1 รายการก่อนบันทึก — คืนข้อความผิดพลาด หรือ null = ผ่าน
async function checkRecord(r, old) {
  if (old) {
    const err = validatePartInput(r, { isUpdate: true });
    if (err) return err;
    if (await partNameTaken(r.part_name, old.part_no, old.group_no)) {
      return `Part Name นี้มีอยู่ในกลุ่ม ${old.group_no} แล้ว`;
    }
    return null;
  }
  if (await getTrashPart(r.part_no)) return `เลข ${r.part_no} อยู่ในถังขยะ — กู้คืนหรือลบถาวรก่อนนำเข้า`;
  if (!PART_RE.test(r.part_no || '')) return `เลข Part ใช้ไม่ได้: ${r.part_no}`;
  if (!GROUP_RE.test(r.group_no || '')) return `กลุ่มใช้ไม่ได้: ${r.group_no}`;
  const err = validatePartInput(r);
  if (err) return err;
  if (await partNameTaken(r.part_name, null, r.group_no)) {
    return `Part Name นี้มีอยู่ในกลุ่ม ${r.group_no} แล้ว`;
  }
  return null;
}

// เทียบข้อมูลเดิมกับข้อมูลจาก Excel — คืน [{ field, old, new }] (ข้อความเปล่า = เพิ่มใหม่/ลบออก)
function diffPart(old, rec) {
  const changes = [];
  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    const a = String(old[key] ?? '').trim();
    const b = String(rec[key] ?? '').trim();
    if (a !== b) changes.push({ field: label, old: a, new: b });
  }
  const fmt = (it) => `${it.spec_text} | ${it.measuring_value}`;
  const oldItems = new Map((old.items || []).map((it) => [String(it.item_no).trim(), it]));
  const newItems = new Map((rec.items || []).map((it) => [String(it.item_no).trim(), it]));
  for (const [ino, nit] of newItems) {
    const oit = oldItems.get(ino);
    const label = `จุดวัด ${ino || '(ไม่มีเลข)'}`;
    if (!oit) changes.push({ field: label, old: '', new: fmt(nit) });
    else if (oit.spec_text !== nit.spec_text || oit.measuring_value !== nit.measuring_value) {
      changes.push({ field: label, old: fmt(oit), new: fmt(nit) });
    }
  }
  for (const [ino, oit] of oldItems) {
    if (!newItems.has(ino)) changes.push({ field: `จุดวัด ${ino}`, old: fmt(oit), new: '' });
  }
  return changes;
}

module.exports = ({ requireEditor }) => {
  const router = express.Router();
  const by = (req) => (req.user
    ? { employee_id: req.user.employee_id || req.user.username, employee_name: req.user.display_name }
    : { employee_name: req.viaSecret ? 'admin-secret' : null });

  // ตัวอย่างเปรียบเทียบ — อ่านไฟล์ + เทียบกับข้อมูลเดิม โดยไม่เขียนอะไรเลย
  router.post('/api/parts/import/preview', requireEditor, uploadFields, async (req, res) => {
    try {
      const files = req.files || [];
      if (files.length === 0) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ .xlsx อย่างน้อย 1 ไฟล์' });
      const { records, warnings } = await parseUploads(files);
      const newParts = [];
      const changed = [];
      let unchanged = 0;
      const errors = [];
      for (const r of records) {
        const old = await getPart(r.part_no);
        const err = await checkRecord(r, old);
        if (err) {
          errors.push({ part_no: r.part_no || r.part_name, error: err });
          continue;
        }
        if (!old) {
          newParts.push({
            part_no: r.part_no, part_name: r.part_name,
            group_no: r.group_no, items: r.items.length,
          });
          continue;
        }
        const changes = diffPart(old, r);
        if (changes.length === 0) unchanged++;
        else changed.push({ part_no: r.part_no, part_name: r.part_name, changes: changes.slice(0, 20), totalChanges: changes.length });
      }
      res.json({
        files: files.map((f) => f.originalname),
        parsed: records.length,
        newParts: newParts.slice(0, 500),
        newTotal: newParts.length,
        changed: changed.slice(0, 200),
        changedTotal: changed.length,
        unchanged,
        errors: errors.slice(0, 100),
        warnings,
      });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Database error' });
    }
  });

  // นำเข้าจริง (?mode=skip|update|clear ใน body)
  router.post('/api/parts/import', requireEditor, uploadFields, async (req, res) => {
    try {
      const mode = String(req.body?.mode || 'skip').toLowerCase();
      if (!MODES.includes(mode)) return res.status(400).json({ error: 'mode ต้องเป็น skip, update หรือ clear' });
      const files = req.files || [];
      if (files.length === 0) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ .xlsx อย่างน้อย 1 ไฟล์' });
      const { records, warnings } = await parseUploads(files);

      // ล้างของเดิมก่อน (หลังอ่านไฟล์สำเร็จแล้วเท่านั้น — ไฟล์เสียจะไม่ลบข้อมูล)
      let cleared = 0;
      if (mode === 'clear') {
        // ลบถาวรโดยตรง (ไม่ผ่านถังขยะ) — ไม่งั้นชื่อที่ถูกลบจะจองอยู่แล้วสร้างใหม่ชน
        const existing = await listParts({});
        for (const p of existing) await destroyPart(p.part_no);
        cleared = existing.length;
      }

      let created = 0;
      let updated = 0;
      let skipped = 0;
      const errors = [];
      const byGroup = {};
      const bump = (g) => { byGroup[g] = (byGroup[g] || 0) + 1; };
      for (const r of records) {
        try {
          const old = await getPart(r.part_no);
          if (old && mode !== 'update') { skipped++; continue; }
          const err = await checkRecord(r, old);
          if (err) throw new Error(err);
          if (old) {
            await updatePart(old.part_no, r);
            updated++;
            bump(r.group_no);
          } else {
            await createPart(r);
            created++;
            bump(r.group_no);
          }
        } catch (err) {
          errors.push({ part_no: r.part_no || r.part_name, error: err.message || 'บันทึกไม่ได้' });
        }
      }

      await addLog({
        ...by(req),
        action: 'import',
        details: `นำเข้า Excel ${files.length} ไฟล์ (โหมด ${mode}): สร้าง ${created} อัปเดต ${updated} ข้าม ${skipped}` +
          (mode === 'clear' ? ` ล้างเดิม ${cleared}` : ''),
      });
      res.json({
        files: files.map((f) => f.originalname),
        mode,
        parsed: records.length,
        created,
        updated,
        skipped,
        cleared,
        byGroup,
        errors: errors.slice(0, 100),
        warnings,
      });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Database error' });
    }
  });

  return router;
};
