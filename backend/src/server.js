// จุดเริ่มต้นของ backend: เตรียมที่เก็บข้อมูล → เปิด port
const { PORT, USE_DB, ADMIN_SECRET } = require('./config');
const { initMemoryStore } = require('./db/memory');
const { connect } = require('./db/mariadb');
const { initSchema } = require('./db/schema');
const { startTrashPurge } = require('./services/trashPurge');

if (!ADMIN_SECRET) {
  console.warn('[config] ไม่ได้ตั้ง ADMIN_SECRET — ปิดการใส่รหัสผู้ดูแล (ทุกคนแก้ข้อมูลได้)');
}
if (!USE_DB) initMemoryStore();

const { app, auth } = require('./app');

async function initDB() {
  if (!USE_DB) return;
  connect();
  await initSchema();
  await auth.initDB();
}

initDB()
  .then(() => {
    startTrashPurge();
    app.listen(PORT, () => console.log(`Pastmaster backend listening on port ${PORT} (mode: ${USE_DB ? 'mariadb' : 'memory'})`));
  })
  .catch((err) => {
    console.error('Failed to init DB:', err);
    process.exit(1);
  });
