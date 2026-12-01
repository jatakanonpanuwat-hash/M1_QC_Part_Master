// รับไฟล์อัปโหลด (multer) + บันทึกลง backend/uploads/ — ไฟล์ถูกเสิร์ฟที่ /api/uploads/<ชื่อไฟล์> (ดู src/app.js)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { UPLOADS_DIR } = require('../config');

// สร้าง middleware รับไฟล์ 1 ไฟล์ — error (ไฟล์ผิดชนิด/ใหญ่เกิน) ตอบเป็น JSON 400 ให้หน้าเว็บแสดงข้อความได้
function singleFileField({ field, exts, maxBytes, typeError, sizeError }) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes },
    fileFilter: (req, file, cb) => {
      if (exts.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
      else cb(new Error(typeError));
    }
  });
  return (req, res, next) => {
    upload.single(field)(req, res, (err) => {
      if (!err) return next();
      res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? sizeError : err.message });
    });
  };
}

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
const IMAGE_MAX_MB = 10;

// รูปภาพทั่วไป (field "image") — ตัวอย่างตั้งต้น
const uploadImageField = singleFileField({
  field: 'image', exts: IMAGE_EXTS, maxBytes: IMAGE_MAX_MB * 1024 * 1024,
  typeError: 'รองรับเฉพาะไฟล์รูปภาพ .jpg .jpeg .png .gif .webp เท่านั้น',
  sizeError: `ไฟล์ใหญ่เกิน ${IMAGE_MAX_MB}MB`,
});

// บันทึกไฟล์เป็น <prefix>-<uuid><ext> — คืน { filename, url }
function saveUpload(prefix, ext, buffer) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `${prefix}-${crypto.randomUUID()}${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
  return { filename, url: `/api/uploads/${filename}` };
}

// ลบไฟล์ที่อยู่ใน uploads ของเรา (url ขึ้นต้น /api/uploads/) — URL ภายนอก/ลบไม่ได้ ข้ามไป
function removeUpload(url, keepFilename) {
  if (!url || !url.startsWith('/api/uploads/')) return;
  const p = path.join(UPLOADS_DIR, path.basename(url));
  if (keepFilename && p === path.join(UPLOADS_DIR, keepFilename)) return;
  try {
    fs.rmSync(p, { force: true });
  } catch {
    /* ลบไม่ได้ก็ข้ามไป */
  }
}

module.exports = { uploadImageField, saveUpload, removeUpload };
