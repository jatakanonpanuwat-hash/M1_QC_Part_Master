// ประวัติการสั่งพิมพ์ใบเอกสาร (แยกจาก LOG)
const express = require('express');
const { addPrintHistory, listPrintHistory } = require('../models/printHistory');

module.exports = ({ requireEditor }) => {
  const router = express.Router();
  const by = (req) => (req.user
    ? { employee_id: req.user.employee_id || req.user.username, employee_name: req.user.display_name }
    : { employee_name: req.viaSecret ? 'admin-secret' : null });

  router.get('/api/print-history', async (req, res) => {
    try {
      res.json(await listPrintHistory({ limit: req.query.limit, kind: req.query.kind }));
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // บันทึกการสั่งพิมพ์ 1 ครั้ง (หน้า /print ยิงหลังสั่งพิมพ์)
  router.post('/api/print-history', requireEditor, async (req, res) => {
    try {
      const details = String(req.body?.details || '').trim().slice(0, 500);
      if (!details) return res.status(400).json({ error: 'ต้องระบุ details' });
      const params = req.body?.params;
      if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) {
        return res.status(400).json({ error: 'params ต้องเป็น object' });
      }
      await addPrintHistory({ ...by(req), kind: req.body?.kind, details, part_count: req.body?.part_count, params: params || null });
      res.status(201).json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  return router;
};
