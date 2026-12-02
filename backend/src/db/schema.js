// สร้าง/อัปเดตตารางใน MariaDB ตอนเริ่ม server (ปลอดภัยที่จะรันซ้ำทุกครั้ง)
// เพิ่มตารางใหม่: เพิ่ม CREATE TABLE ด้านล่าง แล้ว restart — ระบบสร้างให้เอง
const { query } = require('./mariadb');

// สร้าง index ถ้ายังไม่มี (กัน error ตอน restart — MariaDB ไม่มี IF NOT EXISTS ให้ทุกเวอร์ชัน)
async function ensureIndex(table, name, col) {
  try {
    await query(`CREATE INDEX ${name} ON ${table} (${col})`);
  } catch (err) {
    if (err.errno !== 1061) throw err; // 1061 = มีชื่อนี้แล้ว ข้ามไป
  }
}

// เพิ่มคอลัมน์ถ้ายังไม่มี (รันซ้ำปลอดภัย)
async function ensureColumn(table, col, ddl) {
  try {
    await query(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
  } catch (err) {
    if (err.errno !== 1060) throw err; // 1060 = มีคอลัมน์นี้แล้ว ข้ามไป
  }
}

// ลบ index ถ้ามี (รันซ้ำปลอดภัย)
async function dropIndex(table, name) {
  try {
    await query(`ALTER TABLE ${table} DROP INDEX ${name}`);
  } catch (err) {
    if (err.errno !== 1091) throw err; // 1091 = ไม่มี index ชื่อนี้ ข้ามไป
  }
}

async function initSchema() {
  // Part Master หลายกลุ่ม — 1 แถวต่อ 1 Part (สถานะคำนวณในโค้ดจาก expire_date ดู models/parts.js)
  // g1_no = ชื่อคอลัมน์เดิม เก็บรหัสทุกกลุ่ม (G1-5, G2-12, ...); group_no = คำนำหน้า (G1, G2, ...)
  await query(`
    CREATE TABLE IF NOT EXISTS part_masters (
      id            VARCHAR(36)  NOT NULL PRIMARY KEY,
      g1_no         VARCHAR(20)  NOT NULL UNIQUE,
      group_no      VARCHAR(10)  NOT NULL DEFAULT '',
      part_name     VARCHAR(200) NOT NULL,
      machine       VARCHAR(100) NOT NULL DEFAULT 'Auto sorting',
      process       VARCHAR(50)  NOT NULL DEFAULT 'Sorting 100%',
      start_date    DATE         NOT NULL,
      expire_date   DATE         NOT NULL,
      operator_name VARCHAR(200) NOT NULL DEFAULT '',
      check_by      VARCHAR(200) NOT NULL DEFAULT '',
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      deleted_at    DATETIME     NULL,
      deleted_by    VARCHAR(200)
    )
  `);
  // ถังขยะ — ตารางเดิมเติมคอลัมน์ให้ (แถวเก่า = ยังไม่ลบ)
  await ensureColumn('part_masters', 'deleted_at', 'DATETIME NULL');
  await ensureColumn('part_masters', 'deleted_by', 'VARCHAR(200)');
  // อัปเกรดตารางเดิม (สมัยมีแค่ Group 1): เติม group_no + ย้าย unique part_name → unique (group_no, part_name)
  // ชื่อซ้ำข้ามกลุ่มได้ (Part เดียวกันอยู่ได้หลายกลุ่ม) แต่ในกลุ่มเดียวกันห้ามซ้ำ
  await ensureColumn('part_masters', 'group_no', "VARCHAR(10) NOT NULL DEFAULT ''");
  await query(`UPDATE part_masters SET group_no = UPPER(SUBSTRING_INDEX(g1_no, '-', 1)) WHERE group_no = ''`);
  await dropIndex('part_masters', 'part_name'); // unique เดิมทั้งตาราง (ชื่อ index = ชื่อคอลัมน์)
  try {
    await query('ALTER TABLE part_masters ADD UNIQUE KEY uq_masters_group_part (group_no, part_name)');
  } catch (err) {
    if (err.errno !== 1061) throw err; // 1061 = มีแล้ว ข้ามไป
  }
  await ensureIndex('part_masters', 'idx_part_masters_g1', 'g1_no');
  await ensureIndex('part_masters', 'idx_part_masters_group', 'group_no');
  await ensureIndex('part_masters', 'idx_part_masters_expire', 'expire_date');
  // จุดวัด — 1 แถวต่อ 1 จุด (แต่ละ Part มีจำนวนไม่เท่ากัน ห้ามทำเป็นคอลัมน์ตายตัว)
  await query(`
    CREATE TABLE IF NOT EXISTS part_master_items (
      id              VARCHAR(36)  NOT NULL PRIMARY KEY,
      g1_no           VARCHAR(20)  NOT NULL,
      item_no         VARCHAR(20)  NOT NULL,
      spec_text       TEXT         NOT NULL,
      measuring_value VARCHAR(50)  NOT NULL,
      sort_order      INT          NOT NULL DEFAULT 0,
      FOREIGN KEY (g1_no) REFERENCES part_masters (g1_no) ON DELETE CASCADE
    )
  `);
  await ensureIndex('part_master_items', 'idx_items_g1', 'g1_no');
  await query(`
    CREATE TABLE IF NOT EXISTS logs (
      id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      timestamp     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      employee_id   VARCHAR(50),
      employee_name VARCHAR(200),
      action        VARCHAR(50)  NOT NULL,
      item_id       VARCHAR(36),
      item_name     VARCHAR(200),
      details       TEXT,
      old_values    TEXT,
      new_values    TEXT
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS print_history (
      id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      timestamp     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      employee_id   VARCHAR(50),
      employee_name VARCHAR(200),
      kind          VARCHAR(20)  NOT NULL,
      details       TEXT,
      part_count    INT UNSIGNED NOT NULL DEFAULT 0,
      params        TEXT
    )
  `);
  // ตารางที่สร้างก่อนมี params (ดูตัวอย่าง/พิมพ์ซ้ำ) — เติมคอลัมน์ให้ แถวเก่า params = null
  await ensureColumn('print_history', 'params', 'TEXT');
  await query(`
    CREATE TABLE IF NOT EXISTS settings (
      \`key\`   VARCHAR(100) NOT NULL PRIMARY KEY,
      \`value\` TEXT
    )
  `);
  // ตาราง users สร้างใน src/auth.js (auth.initDB)
}

module.exports = { initSchema };
