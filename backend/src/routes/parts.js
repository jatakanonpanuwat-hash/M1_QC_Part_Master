// API Part Master หลายกลุ่ม — ทุกคนดูได้, สร้าง/แก้/ลบต้องเป็น editor ขึ้นไป
// รหัส Part: G{กลุ่ม}-{รัน} (G1-5, G2-12, ...) — กลุ่มใหม่ใช้ได้เลยไม่ต้องแก้โค้ด
const express = require('express');
const {
  PART_RE, GROUP_RE, parseCode,
  validatePartInput, partNameTaken, nextCode,
  listParts, listGroups, getPart, createPart, updatePart, deletePart, duplicatePart,
  getTrashPart, listTrash, restorePart, destroyPart, emptyTrash,
} = require('../models/parts');
const { addLog } = require('../models/logs');

const CODE_HINT = 'เลข Part ต้องเป็นรูปแบบ G1-123 (G ตามด้วยเลขกลุ่ม-เลขรัน)';

module.exports = ({ requireEditor }) => {
  const router = express.Router();
  const by = (req) => (req.user
    ? { employee_id: req.user.employee_id || req.user.username, employee_name: req.user.display_name }
    : { employee_name: req.viaSecret ? 'admin-secret' : null });

  // กลุ่มที่มีข้อมูล (?group= ว่าง = G1 — ค่าเริ่มต้นย้อนหลัง)
  function reqGroup(req) {
    const g = String(req.query.group || req.body?.group_no || 'G1').trim().toUpperCase();
    return GROUP_RE.test(g) ? g : null;
  }

  // เลขถัดไปของกลุ่ม (ปุ่ม "ใช้เลขถัดไป" ในฟอร์ม) — ต้องอยู่ก่อน /:code
  // รองรับทั้ง /next-g1 (ชื่อเดิม) และ /next-part (ชื่อใหม่)
  async function handleNext(req, res) {
    try {
      const g = reqGroup(req);
      if (!g) return res.status(400).json({ error: 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...' });
      const part_no = await nextCode(g);
      res.json({ part_no, g1_no: part_no, group_no: g });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  }
  router.get('/api/parts/next-g1', handleNext);
  router.get('/api/parts/next-part', handleNext);

  // รายชื่อกลุ่ม + จำนวน — ต้องอยู่ก่อน /:code
  router.get('/api/groups', async (req, res) => {
    try {
      res.json(await listGroups());
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // Export ไว้ backup (?group=G2 กรองกลุ่มเดียว) — ต้องอยู่ก่อน /:code
  router.get('/api/parts/export', async (req, res) => {
    try {
      const format = String(req.query.format || 'json').toLowerCase();
      const qGroup = req.query.group ? String(req.query.group).trim().toUpperCase() : null;
      if (qGroup && !GROUP_RE.test(qGroup)) return res.status(400).json({ error: 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...' });
      const parts = await listParts(qGroup ? { group: qGroup } : {});
      const tag = (qGroup || 'all').toLowerCase();
      if (format === 'xlsx') {
        let ExcelJS;
        try {
          ExcelJS = require('exceljs');
        } catch {
          return res.status(500).json({ error: 'Excel export ไม่พร้อมใช้ (ยังไม่ติดตั้ง exceljs)' });
        }
        const wb = new ExcelJS.Workbook();
        wb.creator = 'Pastmaster Web';
        wb.created = new Date();
        const ws = wb.addWorksheet('Part Master');
        // คอลัมน์เดียวกับ csv: 1 แถวต่อ 1 จุดวัด
        ws.columns = [
          { header: 'part_no', key: 'part_no', width: 12 },
          { header: 'group_no', key: 'group_no', width: 10 },
          { header: 'part_name', key: 'part_name', width: 22 },
          { header: 'machine', key: 'machine', width: 14 },
          { header: 'process', key: 'process', width: 14 },
          { header: 'start_date', key: 'start_date', width: 12 },
          { header: 'expire_date', key: 'expire_date', width: 12 },
          { header: 'operator_name', key: 'operator_name', width: 16 },
          { header: 'check_by', key: 'check_by', width: 16 },
          { header: 'item_no', key: 'item_no', width: 10 },
          { header: 'spec_text', key: 'spec_text', width: 34 },
          { header: 'measuring_value', key: 'measuring_value', width: 16 },
        ];
        for (const p of parts) {
          for (const it of p.items) {
            ws.addRow({
              part_no: p.part_no, group_no: p.group_no, part_name: p.part_name,
              machine: p.machine, process: p.process, start_date: p.start_date,
              expire_date: p.expire_date, operator_name: p.operator_name, check_by: p.check_by,
              item_no: it.item_no, spec_text: it.spec_text, measuring_value: it.measuring_value,
            });
          }
        }
        ws.getRow(1).font = { bold: true };
        ws.views = [{ state: 'frozen', ySplit: 1 }];
        ws.autoFilter = { from: 'A1', to: { row: Math.max(ws.rowCount, 1), column: 12 } };
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="part-master-${tag}.xlsx"`);
        await wb.xlsx.write(res);
        return res.end();
      }
      if (format === 'csv') {
        const cols = ['part_no', 'group_no', 'part_name', 'machine', 'process', 'start_date', 'expire_date', 'operator_name', 'check_by', 'item_no', 'spec_text', 'measuring_value'];
        const esc = (v) => {
          const s = String(v ?? '');
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [cols.join(',')];
        for (const p of parts) {
          for (const it of p.items) {
            lines.push([p.part_no, p.group_no, p.part_name, p.machine, p.process, p.start_date, p.expire_date,
              p.operator_name, p.check_by, it.item_no, it.spec_text, it.measuring_value].map(esc).join(','));
          }
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="part-master-${tag}.csv"`);
        return res.send(`\uFEFF${lines.join('\r\n')}`);
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="part-master-${tag}.json"`);
      res.json(parts);
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.get('/api/parts', async (req, res) => {
    try {
      const qGroup = req.query.group ? String(req.query.group).trim().toUpperCase() : null;
      if (qGroup && !GROUP_RE.test(qGroup)) return res.status(400).json({ error: 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...' });
      res.json(await listParts(qGroup ? { group: qGroup } : {}));
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // ---------- ถังขยะ — ต้องอยู่ก่อน /:code ----------
  router.get('/api/parts/trash', async (req, res) => {
    try {
      const qGroup = req.query.group ? String(req.query.group).trim().toUpperCase() : null;
      if (qGroup && !GROUP_RE.test(qGroup)) return res.status(400).json({ error: 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...' });
      res.json(await listTrash(qGroup ? { group: qGroup } : {}));
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.post('/api/parts/trash/:code/restore', requireEditor, async (req, res) => {
    try {
      const part = await restorePart(req.params.code);
      if (!part) return res.status(404).json({ error: 'ไม่พบในถังขยะ' });
      await addLog({ ...by(req), action: 'restored', item_id: part.part_no, item_name: part.part_name, details: `กู้คืน ${part.part_no}: ${part.part_name}` });
      res.json(part);
    } catch (err) {
      if (err && err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.delete('/api/parts/trash/:code', requireEditor, async (req, res) => {
    try {
      if (!(await getTrashPart(req.params.code))) return res.status(404).json({ error: 'ไม่พบในถังขยะ' });
      const old = await destroyPart(req.params.code);
      if (!old) return res.status(404).json({ error: 'ไม่พบในถังขยะ' });
      await addLog({ ...by(req), action: 'deleted', item_id: old.part_no, item_name: old.part_name, details: `ลบถาวร ${old.part_no}: ${old.part_name}` });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.delete('/api/parts/trash', requireEditor, async (req, res) => {
    try {
      const count = await emptyTrash();
      await addLog({ ...by(req), action: 'deleted', details: `ล้างถังขยะ (${count} รายการ)` });
      res.json({ ok: true, count });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.get('/api/parts/:code', async (req, res) => {
    try {
      const part = await getPart(req.params.code);
      if (!part) return res.status(404).json({ error: 'Not found' });
      res.json(part);
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.post('/api/parts', requireEditor, async (req, res) => {
    try {
      const b = req.body || {};
      const err = validatePartInput(b);
      if (err) return res.status(400).json({ error: err });
      const rawCode = String(b.part_no ?? b.g1_no ?? '').trim().toUpperCase();
      const wantGroup = String(b.group_no || '').trim().toUpperCase();
      if (wantGroup && !GROUP_RE.test(wantGroup)) {
        return res.status(400).json({ error: 'กลุ่มต้องเป็นรูปแบบ G1, G2, ...' });
      }
      if (rawCode && !PART_RE.test(rawCode)) return res.status(400).json({ error: CODE_HINT });
      const parsed = rawCode ? parseCode(rawCode) : null;
      if (parsed && wantGroup && parsed.group !== wantGroup) {
        return res.status(400).json({ error: `เลข ${rawCode} อยู่กลุ่ม ${parsed.group} ไม่ตรงกับ ${wantGroup}` });
      }
      const group = parsed ? parsed.group : (wantGroup || 'G1');
      const code = parsed ? `${parsed.group}-${parsed.num}` : (await nextCode(group));
      if (await getPart(code)) return res.status(409).json({ error: `มี ${code} อยู่แล้ว` });
      if (await getTrashPart(code)) return res.status(409).json({ error: `${code} อยู่ในถังขยะ — กู้คืนหรือลบถาวรก่อน` });
      if (await partNameTaken(b.part_name, null, group)) {
        return res.status(409).json({ error: `Part Name นี้มีอยู่ในกลุ่ม ${group} แล้ว` });
      }
      const part = await createPart({ ...b, part_no: code, group_no: group });
      await addLog({ ...by(req), action: 'created', item_id: part.part_no, item_name: part.part_name, details: `สร้าง ${part.part_no}: ${part.part_name}` });
      res.status(201).json(part);
    } catch (err) {
      if (err && (err.code === 'ER_DUP_ENTRY' || err.errno === 1062)) return res.status(409).json({ error: 'เลข Part หรือ Part Name ซ้ำ' });
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.put('/api/parts/:code', requireEditor, async (req, res) => {
    try {
      const old = await getPart(req.params.code);
      if (!old) return res.status(404).json({ error: 'Not found' });
      const b = { ...req.body, part_name: (req.body || {}).part_name ?? old.part_name, start_date: (req.body || {}).start_date ?? old.start_date };
      const err = validatePartInput(b, { isUpdate: true });
      if (err) return res.status(400).json({ error: err });
      if (await partNameTaken(b.part_name, old.part_no, old.group_no)) {
        return res.status(409).json({ error: `Part Name นี้มีอยู่ในกลุ่ม ${old.group_no} แล้ว` });
      }
      const part = await updatePart(old.part_no, req.body || {});
      await addLog({ ...by(req), action: 'updated', item_id: part.part_no, item_name: part.part_name, details: `แก้ไข ${part.part_no}: ${part.part_name}` });
      res.json(part);
    } catch (err) {
      if (err && (err.code === 'ER_DUP_ENTRY' || err.errno === 1062)) return res.status(409).json({ error: 'Part Name ซ้ำ' });
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.delete('/api/parts/:code', requireEditor, async (req, res) => {
    try {
      const who = by(req);
      const old = await deletePart(req.params.code, { by: who.employee_name });
      if (!old) return res.status(404).json({ error: 'Not found' });
      await addLog({ ...by(req), action: 'deleted', item_id: old.part_no, item_name: old.part_name, details: `ลบ ${old.part_no}: ${old.part_name} (ย้ายลงถังขยะ)` });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // ทำสำเนา — ก๊อป Spec/Measuring ไป Part ใหม่เลขถัดไปของกลุ่มเดิม
  router.post('/api/parts/:code/duplicate', requireEditor, async (req, res) => {
    try {
      const part = await duplicatePart(req.params.code);
      if (!part) return res.status(404).json({ error: 'Not found' });
      await addLog({ ...by(req), action: 'created', item_id: part.part_no, item_name: part.part_name, details: `ทำสำเนาจาก ${String(req.params.code).toUpperCase()} เป็น ${part.part_no}` });
      res.status(201).json(part);
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  return router;
};
