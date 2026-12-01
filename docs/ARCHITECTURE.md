# Pastmaster — สถาปัตยกรรม

โครงสร้างลอกแบบมาจากโปรเจกต์ Monitoring Device: แยก `frontend` (React + Vite + Tailwind)
กับ `backend` (Node/Express + MariaDB) และมี `gas/Code.gs` สำหรับเชื่อม Google Apps Script

## โครงสร้าง

```
pastmaster/
├── backend/                 Node.js + Express API
│   ├── index.js             จุดเริ่ม → src/server.js
│   ├── src/
│   │   ├── server.js, app.js, config.js, auth.js
│   │   ├── db/              MariaDB / โหมดไฟล์ / สร้างตาราง
│   │   ├── models/          อ่าน-เขียนข้อมูล (parts, logs, settings)
│   │   ├── services/        งานเบื้องหลัง (network)
│   │   ├── routes/          HTTP API แยกตามกลุ่ม
│   │   └── lib/             รับไฟล์อัปโหลด
│   ├── scripts/             seed ข้อมูล Part Master (npm run seed / seed:sample)
│   └── .env.example         ค่าตั้งทั้งหมดพร้อมคำอธิบาย
├── frontend/                React + Vite + TypeScript + Tailwind
│   └── src/app/
│       ├── pages/           Dashboard / Parts / PartForm / PartDetail / Print / Import
│       ├── components/      Layout / PartsTable / PartSheet / Toast / ...
│       ├── components/ui/   ปุ่ม/การ์ด/ช่องกรอกที่ใช้ซ้ำ
│       ├── lib/             dates / validation / sheet (logic ห้ามเปลี่ยน)
│       ├── types/part.ts    type ของข้อมูลจาก API
│       └── utils/apiClient.ts  ฟังก์ชันเรียก API
├── docs/ARCHITECTURE.md     ไฟล์นี้ — อ่านก่อนแก้โค้ด
└── gas/Code.gs              Google Apps Script template (log ลง Sheet)
```

โดเมนหลักคือ Part Master หลายกลุ่ม: `part_masters` (1 แถว/Part) + `part_master_items`
(1 แถว/จุดวัด) — รหัส Part คือ `G{กลุ่ม}-{รัน}` (เช่น `G1-5`, `G2-12`) API ส่งออกเป็น
`part_no` + `group_no` (กลุ่มใหม่ใช้ได้เลยไม่ต้องแก้โค้ด) ส่วนคอลัมน์/คีย์ `g1_no`
เป็นชื่อเดิมที่เก็บรหัสทุกกลุ่ม — ห้ามเปลี่ยนชื่อ (FK + ข้อมูลเดิมผูกอยู่)
สถานะคำนวณจาก `expire_date` ในโค้ดทั้ง backend (`models/parts.js`)
และ frontend (`lib/dates.ts`) ต้องแก้ทั้ง 2 ที่พร้อมกันเสมอ
Part Name ซ้ำได้ข้ามกลุ่ม แต่ในกลุ่มเดียวกันห้ามซ้ำ (`UNIQUE(group_no, part_name)`)

Base path ของเว็บคือ `/pastmaster/` — ถ้าจะเปลี่ยนต้องเปลี่ยน 3 ที่พร้อมกัน:

1. `frontend/vite.config.ts` (`base` + proxy)
2. `frontend/src/app/routes.tsx` (`basename`)
3. `backend/src/config.js` (`BASE` — ใช้ตัด prefix + เสิร์ฟ build)

## Backend

- `src/server.js` — จุดเริ่ม: เตรียม store → ต่อ DB/สร้างตาราง → เปิด port
- `src/app.js` — ประกอบ Express app; เพิ่มกลุ่ม API ใหม่โดยสร้างไฟล์ใน
  `src/routes/` แล้วเพิ่มในรายการ `ROUTES`
- `src/config.js` — ที่เดียวที่อ่าน `process.env`
- `src/auth.js` — login + บัญชีผู้ใช้ (Admin/Editor) + สร้างตาราง `users`
  - ทุกคนดูได้; แก้ไขต้อง login (`requireEditor`) หรือเป็น Admin (`requireAdmin`)
  - ยังไม่มีผู้ใช้ + ไม่ตั้ง `ADMIN_SECRET` = โหมดเปิด (ทุกคนแก้ได้)
  - header `x-admin-secret` ที่ตรงกับ `ADMIN_SECRET` = สิทธิ์ admin (ให้สคริปต์ใช้)
- `src/db/memory.js` — โหมดไม่มี DB: เก็บใน RAM + บันทึกลง `data/store.json`
  ทุก 3 วินาที (เฉพาะเมื่อมีการเปลี่ยน)
- `src/db/schema.js` — สร้างตาราง MariaDB ตอนเริ่ม server (รันซ้ำได้ปลอดภัย)
- `src/models/` — ฟังก์ชันอ่าน-เขียนข้อมูล รองรับทั้ง 2 โหมด (`USE_DB` สลับเอง)
- `src/routes/` — แต่ละไฟล์ export ฟังก์ชันรับ `{ requireAdmin, requireEditor, auth }`
  แล้วคืน `express.Router`

## Frontend

- `src/app/routes.tsx` — กำหนด route ทั้งหมด (เพิ่มหน้าใหม่ตรงนี้)
- `src/app/utils/apiClient.ts` — ฟังก์ชันเรียก API ทุกตัวอยู่ตรงนี้ที่เดียว;
  เพิ่ม endpoint ใหม่ให้เพิ่มฟังก์ชันตรงนี้ + type ใน `types/app.ts`
- `BASE_URL` มาจาก `vite.config.ts` (`base`) — ทุก request ผ่าน `request()` จะต่อ
  base + แนบ token ให้เอง
- `npm run build` เขียนไฟล์ไปที่ `backend/build/` — backend เสิร์ฟเองที่ `/pastmaster/`

## วิธีเพิ่มฟีเจอร์ (ตัวอย่าง: ตารางใหม่ `orders`)

1. Backend: เพิ่มตารางใน `src/db/schema.js` + key ใน `src/db/memory.js`
2. Backend: สร้าง `src/models/orders.js` (list/get/create/update/delete ทั้ง 2 โหมด)
3. Backend: สร้าง `src/routes/orders.js` แล้วเพิ่มใน `ROUTES` ของ `src/app.js`
4. Frontend: เพิ่ม type ใน `src/app/types/` + ฟังก์ชันใน `utils/apiClient.ts`
5. Frontend: สร้างหน้าใน `src/app/pages/` + เพิ่ม route ใน `routes.tsx`
