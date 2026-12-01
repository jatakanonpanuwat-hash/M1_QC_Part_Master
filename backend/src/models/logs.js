// ประวัติการใช้งาน (ตาราง logs / mem.logs) — เขียนอย่างเดียว + อ่าน (ไม่มีแก้/ลบ)
const { USE_DB } = require('../config');
const { mem } = require('../db/memory');
const { query } = require('../db/mariadb');

let nextId = 1;

async function addLog(entry) {
  const row = {
    employee_id: entry.employee_id || null,
    employee_name: entry.employee_name || null,
    action: entry.action || 'updated',
    item_id: entry.item_id || null,
    item_name: entry.item_name || null,
    details: entry.details || null,
    old_values: entry.old_values || null,
    new_values: entry.new_values || null,
  };
  if (!USE_DB) {
    mem.logs.push({ id: nextId++, timestamp: new Date().toISOString(), ...row });
    return;
  }
  const cols = Object.keys(row);
  await query(`INSERT INTO logs (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
}

async function listLogs({ limit = 200, itemId } = {}) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 1000);
  if (!USE_DB) {
    const rows = itemId ? mem.logs.filter((l) => l.item_id === itemId) : mem.logs;
    return rows.slice(-n).reverse();
  }
  if (itemId) return query('SELECT * FROM logs WHERE item_id = ? ORDER BY id DESC LIMIT ?', [itemId, n]);
  return query('SELECT * FROM logs ORDER BY id DESC LIMIT ?', [n]);
}

module.exports = { addLog, listLogs };
