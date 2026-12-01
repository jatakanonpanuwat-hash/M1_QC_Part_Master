// ประวัติการใช้งาน (อ่านอย่างเดียว)
const express = require('express');
const { listLogs } = require('../models/logs');

module.exports = () => {
  const router = express.Router();

  router.get('/api/logs', async (req, res) => {
    try {
      res.json(await listLogs({ limit: req.query.limit, itemId: req.query.item_id }));
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  return router;
};
