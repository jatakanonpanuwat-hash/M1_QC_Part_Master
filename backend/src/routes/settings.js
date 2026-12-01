// ค่าตั้งระบบ — ทุกคนอ่านได้, แก้ไขต้องเป็น Admin
// เพิ่มค่าตั้งที่ให้หน้าเว็บแก้ได้: ใส่ key ใน PUBLIC_SETTINGS (และค่าเริ่มต้นใน models/settings.js)
const express = require('express');
const { getSetting, setSetting } = require('../models/settings');

const PUBLIC_SETTINGS = ['APP_TITLE'];

module.exports = ({ requireAdmin }) => {
  const router = express.Router();

  router.get('/api/settings', async (req, res) => {
    try {
      const out = {};
      for (const k of PUBLIC_SETTINGS) out[k] = await getSetting(k);
      res.json(out);
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  router.post('/api/settings', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      for (const k of PUBLIC_SETTINGS) {
        if (b[k] !== undefined) await setSetting(k, String(b[k]).slice(0, 2000));
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  return router;
};
