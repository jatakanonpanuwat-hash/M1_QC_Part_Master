// ประวัติการสั่งพิมพ์ใบเอกสาร (ตาราง print_history / mem.print_history) — แยกจาก LOG
const { USE_DB } = require('../config');
const { mem } = require('../db/memory');
const { query } = require('../db/mariadb');

let nextId = 1;

function parseParams(v) {
  if (!v) return null;
  if (typeof v !== 'string') return v;
  try {
    const o = JSON.parse(v);
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
}

async function addPrintHistory(entry) {
  const params = entry.params && typeof entry.params === 'object' ? entry.params : null;
  const row = {
    employee_id: entry.employee_id || null,
    employee_name: entry.employee_name || null,
    kind: entry.kind === 'forms' ? 'forms' : 'list',
    details: entry.details || null,
    part_count: Number.isFinite(+entry.part_count) ? Math.max(0, Math.floor(+entry.part_count)) : 0,
    params: USE_DB ? (params ? JSON.stringify(params) : null) : params,
  };
  if (!USE_DB) {
    mem.print_history.push({ id: nextId++, timestamp: new Date().toISOString(), ...row });
    return;
  }
  const cols = Object.keys(row);
  await query(`INSERT INTO print_history (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
}

async function listPrintHistory({ limit = 200, kind } = {}) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 1000);
  const k = kind === 'forms' || kind === 'list' ? kind : null;
  if (!USE_DB) {
    const rows = k ? mem.print_history.filter((l) => l.kind === k) : mem.print_history;
    return rows.slice(-n).reverse();
  }
  const dbRows = k
    ? await query('SELECT * FROM print_history WHERE kind = ? ORDER BY id DESC LIMIT ?', [k, n])
    : await query('SELECT * FROM print_history ORDER BY id DESC LIMIT ?', [n]);
  return dbRows.map((r) => ({ ...r, params: parseParams(r.params) }));
}

module.exports = { addPrintHistory, listPrintHistory };
