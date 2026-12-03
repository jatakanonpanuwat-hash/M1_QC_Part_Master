// กวาดถังขยะอัตโนมัติ — ลบถาวรแถวที่อยู่ในถังเกิน RETENTION_DAYS วัน
// รัน 1 ครั้งตอนเปิด server แล้วทุก 24 ชม. (เรียก startTrashPurge ใน src/server.js หลังต่อ DB)
const { purgeExpiredTrash } = require('../models/parts');
const { addLog } = require('../models/logs');

const RETENTION_DAYS = 30;
const INTERVAL_MS = 24 * 60 * 60 * 1000;

let running = false;

async function runOnce() {
  if (running) return;
  running = true;
  try {
    const { count, items } = await purgeExpiredTrash(RETENTION_DAYS);
    if (count > 0) {
      const shown = items.slice(0, 10).join(', ');
      await addLog({
        action: 'auto-deleted',
        details:
          `ลบอัตโนมัติ ${count} รายการ (อยู่ในถังขยะครบ ${RETENTION_DAYS} วัน): ${shown}` +
          (items.length > 10 ? ` และอีก ${items.length - 10} รายการ` : ''),
      });
      console.log(`[trash-purge] auto-deleted ${count} part(s): ${shown}`);
    }
  } catch (err) {
    console.error('[trash-purge] failed:', err.message || err);
  } finally {
    running = false;
  }
}

function startTrashPurge() {
  runOnce();
  const t = setInterval(runOnce, INTERVAL_MS);
  if (typeof t.unref === 'function') t.unref();
}

module.exports = { startTrashPurge, RETENTION_DAYS };
