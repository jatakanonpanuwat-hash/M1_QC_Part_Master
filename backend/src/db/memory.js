// โหมดไม่มีฐานข้อมูล: เก็บข้อมูลใน RAM แล้วบันทึกลงไฟล์ JSON (config.STORE_FILE) อัตโนมัติ
// restart แล้วข้อมูลยังอยู่ — ทุกไฟล์ใน src/models/ อ่าน/เขียน `mem` เมื่อ config.USE_DB = false
const fs = require('fs');
const path = require('path');
const { STORE_FILE } = require('../config');

const mem = {
  parts: [], // Part Master — แต่ละตัวฝัง items ไว้ข้างใน { ..., items: [{ item_no, spec_text, measuring_value }] }
  logs: [],
  print_history: [], // ประวัติการสั่งพิมพ์ใบเอกสาร (แยกจาก LOG)
  settings: {},
  users: [], // บัญชีผู้ใช้ (src/auth.js)
};

let lastSaved = '';

function storeSnapshot() {
  return JSON.stringify({
    parts: mem.parts, logs: mem.logs, print_history: mem.print_history, settings: mem.settings, users: mem.users,
  });
}

function loadStore() {
  if (!STORE_FILE || !fs.existsSync(STORE_FILE)) return;
  try {
    const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    mem.parts.push(...(data.parts || []));
    mem.logs.push(...(data.logs || []));
    mem.print_history.push(...(data.print_history || []));
    Object.assign(mem.settings, data.settings || {});
    mem.users.push(...(data.users || []));
    lastSaved = storeSnapshot();
    console.log(`[store] โหลดข้อมูลจาก ${STORE_FILE}: Part ${mem.parts.length}, ประวัติ ${mem.logs.length}`);
  } catch (err) {
    // ไฟล์เสีย — เก็บสำรองไว้ ไม่เขียนทับ แล้วเริ่มจากว่าง
    const backup = `${STORE_FILE}.broken-${Date.now()}`;
    fs.copyFileSync(STORE_FILE, backup);
    console.error(`[store] อ่าน ${STORE_FILE} ไม่ได้ (${err.message}) — สำรองไว้ที่ ${backup}`);
  }
}

// เขียนเมื่อข้อมูลเปลี่ยนเท่านั้น — เขียนไฟล์ชั่วคราวแล้ว rename กันไฟล์เสียถ้าปิดกลางคัน
function saveStore() {
  if (!STORE_FILE) return;
  const text = storeSnapshot();
  if (text === lastSaved) return;
  try {
    fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, STORE_FILE);
    lastSaved = text;
  } catch (err) {
    console.error('[store] บันทึกไม่สำเร็จ:', err.message);
  }
}

// เรียกครั้งเดียวตอนเริ่ม server (src/server.js) เมื่อไม่ได้ใช้ MariaDB
function initMemoryStore() {
  if (STORE_FILE) {
    console.warn(`[config] ไม่พบค่า DB (.env) — เก็บข้อมูลในไฟล์ ${STORE_FILE}`);
    loadStore();
    setInterval(saveStore, 3000).unref(); // บันทึกทุก 3 วินาที (เฉพาะเมื่อมีการเปลี่ยน)
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGUSR2']) {
      process.once(sig, () => {
        saveStore();
        process.kill(process.pid, sig);
      });
    }
  } else {
    console.warn('[config] ไม่พบค่า DB (.env) และปิด STORE_FILE — ข้อมูลจะหายเมื่อ restart');
  }
}

module.exports = { mem, initMemoryStore, saveStore };
