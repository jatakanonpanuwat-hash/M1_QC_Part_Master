# Pastmaster Web — Part Master ทุกกลุ่ม

ระบบเว็บแทนการกรอก Excel: ฟอร์ม Part Master 1 หน้า ต่อ 1 Part, เลข `G{กลุ่ม}-{รัน}`
(เช่น `G1-5`, `G2-12`) รันอัตโนมัติแยกตามกลุ่ม, วันหมดอายุ = Start + 180 วัน,
รายการ + แดชบอร์ดอัปเดตเองทันที (สเปกต้นฉบับ: `PART-MASTER-GROUP1-VSCode.md`)

โครงสร้างลอกแบบมาจากโปรเจกต์ Monitoring Device: แยก `frontend` (React + Vite + Tailwind)
กับ `backend` (Node/Express + MariaDB) และมี `gas/Code.gs` สำหรับเชื่อมต่อ
Google Apps Script แยกส่วนกัน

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
│       ├── components/      Topbar+Layout / PartsTable / PartSheet / Toast / ...
│       ├── components/ui/   ปุ่ม/การ์ด/ช่องกรอกที่ใช้ซ้ำ
│       ├── lib/             dates / validation / sheet (logic ห้ามเปลี่ยน)
│       ├── types/part.ts    type ของข้อมูลจาก API
│       └── utils/apiClient.ts  ฟังก์ชันเรียก API
├── docs/ARCHITECTURE.md     อธิบายโครงสร้างโค้ด + วิธีเพิ่มฟีเจอร์ (อ่านก่อนแก้โค้ด)
└── gas/Code.gs              Google Apps Script template (log ลง Sheet)
```

**คนในทีมที่จะแก้โค้ด เริ่มอ่านที่ [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

Base path ของเว็บคือ `/pastmaster/` (ดู `frontend/vite.config.ts` และ `routes.tsx`
ถ้าจะเปลี่ยนต้องเปลี่ยนทั้ง 2 ที่ + backend fallback)

## เริ่มใช้งาน

### Backend

```
cd backend
copy .env.example .env   # ตั้งค่า DB ของตัวเอง
npm install
npm run dev              # http://localhost:5000
```

### Frontend

```
cd frontend
npm install
npm run dev              # http://localhost:5173/pastmaster/
```

หรือดับเบิลคลิก `run-dev.bat` ที่ root เพื่อรัน frontend อย่างเดียว

### รันแบบไม่ใช้ .env

backend รันได้เลยโดยไม่ต้องสร้าง `.env` — ถ้าไม่มีค่า `DB_USER`/`DB_NAME`
จะเก็บข้อมูลในไฟล์ **`backend/data/store.json`** (บันทึกอัตโนมัติทุก 3 วินาที
เมื่อมีการเปลี่ยน, restart แล้วข้อมูลยังอยู่) และไม่ต้องใส่รหัสผู้ดูแล
(ไม่ได้ตั้ง `ADMIN_SECRET` = ปิดรหัส):

```
cd backend
npm install
npm run dev              # http://localhost:5000 (mode: memory + file)
```

- เปลี่ยนที่เก็บไฟล์ได้ด้วย env `STORE_FILE=path` หรือปิดด้วย `STORE_FILE=off`
  (กลับเป็นข้อมูลหายเมื่อ restart)
- ล้างข้อมูลทั้งหมด: ปิด backend แล้วลบ `backend/data/store.json`
- nodemon ตั้งให้ข้าม `data/` `uploads/` `build/` แล้ว (ใน `package.json`)
  ไม่งั้นจะ restart วนทุกครั้งที่บันทึก
- ไฟล์อ่านไม่ได้ (เสีย) ระบบจะสำรองเป็น `store.json.broken-<เวลา>` แล้วเริ่มจากว่าง

ถ้าต้องการใช้ฐานข้อมูล ให้สร้าง `.env` จาก `.env.example` แล้ว restart backend
จะสลับไปใช้ MariaDB เอง (ไฟล์ store.json จะไม่ถูกใช้)

### ข้อมูลตั้งต้น (seed)

รัน backend ไว้ก่อน แล้วเปิดอีกหน้าต่าง:

```
cd backend
npm run seed:sample                    # ข้อมูลตัวอย่าง 2 รายการ (G1-1, G1-180)
npm run seed -- --file <path>          # ไฟล์ part_master_seed.json ที่นำเข้าจาก Excel
npm run seed -- --file <path> --clear  # ลบของเดิมทั้งหมดก่อนนำเข้า
```

สคริปต์ล้างข้อมูลให้เอง: trim ชื่อ, ทิ้งแถว `#REF!`, ทิ้งจุดวัดที่ไม่มี spec
ถ้าตั้ง `ADMIN_SECRET` ใน `.env` สคริปต์จะอ่านค่าเอง ถ้า backend ไม่ได้รันที่
port 5000 ให้ส่ง `--url http://host:port` ไปด้วย

### นำเข้าจาก Excel ต้นฉบับ

ดึงทีเดียวทั้งโฟลเดอร์ (ต้องมี Python + `pip install openpyxl`):

```
cd backend
npm run import:xlsx -- --dir "<path ไปโฟลเดอร์ Partmaster/data>"   # ทุกกลุ่ม -> scripts/part_master_seed.json
npm run import:xlsx -- --file "<path ไปไฟล์ Excel กลุ่มเดียว>"     # ไฟล์เดียวก็ได้
```

- รหัส / Part Name / Start / Operator / Check by มาจาก tab `DB`
  (หาแถว header + คอลัมน์จากชื่ออัตโนมัติ — แต่ละไฟล์อยู่ไม่ตรงกัน, G5/G6 ไม่มี Check by)
- Item / Spec / Measuring / M/C / Process มาจาก tab ฟอร์ม (`1-8` ถึง ...)
- วันหมดอายุใน Excel เป็นสูตร `TODAY()` จึงไม่ใช้ — backend คำนวณ Start+180 เอง
- ชื่อ Part ซ้ำในกลุ่มเดียวกันเก็บตัวแรก ซ้ำข้ามกลุ่มเก็บทั้งคู่ (เช่น มีทั้ง G2 และ G4)
- รอบล่าสุด: นำเข้า 766 รายการ (G1: 205, G2: 232, G3: 59, G4: 150, G5: 39, G6: 18, G7: 63)
  ข้ามรายการที่ไม่มีฟอร์มกรอกใน Excel (เช่น `G1-14..16`, `G2-11`, `G4-140`)
- ไฟล์กลุ่มใหม่ในอนาคต (Group 8, 9, ...) วางในโฟลเดอร์แล้วรัน `--dir` ได้เลยไม่ต้องแก้โค้ด

## API (backend)

สิทธิ์: ว่าง = ทุกคน, **editor** = login แล้ว (Editor หรือ Admin),
**admin** = Admin เท่านั้น — คอลัมน์ "ไฟล์" คือไฟล์ใน `backend/src/routes/`

| Method | Path | สิทธิ์ | หมายเหตุ | ไฟล์ |
| ------ | ---- | ---- | -------- | ---- |
| GET | `/api/health` | | ตรวจสถานะ + เชื่อม DB | system |
| GET | `/api/network` | | อินเทอร์เน็ต / WiFi / IP ของเครื่อง server + IP ผู้เปิดเว็บ | system |
| GET | `/api/admin/check` | admin | ตรวจรหัสผู้ดูแล (`x-admin-secret`) | system |
| GET | `/api/admin/mode` | | หน้าเว็บต้องแสดงช่องรหัส/login ไหม | system |
| GET | `/api/auth/me` | | ผู้ใช้ปัจจุบัน + ต้องสร้าง Admin คนแรกไหม | auth.js |
| POST | `/api/auth/setup` | | สร้าง Admin คนแรก (ใช้ได้เฉพาะตอนยังไม่มีผู้ใช้) | auth.js |
| POST | `/api/auth/login` | | เข้าสู่ระบบ → token (ผิด 5 ครั้ง = รอ 5 นาที) | auth.js |
| POST | `/api/auth/password` | login | เปลี่ยนรหัสผ่านตัวเอง | auth.js |
| GET/POST | `/api/users` | admin | รายชื่อ / เพิ่มผู้ใช้ | auth.js |
| PUT/DELETE | `/api/users/:id` | admin | แก้ / ลบผู้ใช้ | auth.js |
| GET | `/api/parts` | | รายการ Part ทั้งหมด (พร้อมจุดวัด, `?group=G2` กรองกลุ่ม) | parts |
| GET | `/api/groups` | | รายชื่อกลุ่ม + จำนวน | parts |
| GET | `/api/parts/next-part?group=G2` | | เลขถัดไปของกลุ่ม (`/next-g1` ชื่อเดิมยังใช้ได้) | parts |
| GET | `/api/parts/export?format=xlsx\|csv\|json` | | ดาวน์โหลด backup (`&group=G2` เฉพาะกลุ่ม) | parts |
| POST | `/api/parts/import` | editor | อัปโหลด .xlsx หลายไฟล์ + `mode=skip\|update\|clear` | import |
| POST | `/api/parts/import/preview` | editor | ตัวอย่างเปรียบเทียบก่อนนำเข้า (ไม่เขียนข้อมูล) | import |
| GET | `/api/parts/:code` | | Part ตัวเดียว (`G1-5`, `G2-12`, ...) | parts |
| POST | `/api/parts` | editor | สร้าง Part + log (expire คำนวณเอง, ชื่อซ้ำได้ข้ามกลุ่ม) | parts |
| PUT | `/api/parts/:code` | editor | แก้ไข Part + log | parts |
| DELETE | `/api/parts/:code` | editor | ย้าย Part ลงถังขยะ + log | parts |
| GET | `/api/parts/trash` | | รายการในถังขยะ (`?group=`) | parts |
| POST | `/api/parts/trash/:code/restore` | editor | กู้คืนจากถังขยะ + log | parts |
| DELETE | `/api/parts/trash/:code` | editor | ลบถาวร (กู้ไม่ได้) + log | parts |
| DELETE | `/api/parts/trash` | editor | ล้างถังขยะทั้งหมด + log | parts |
| POST | `/api/parts/:code/duplicate` | editor | ทำสำเนาเป็นเลขใหม่ในกลุ่มเดิม + log | parts |
| GET | `/api/logs` | | ประวัติ (`?limit=`, `?item_id=` = เลข Part) | logs |
| GET | `/api/print-history` | | ประวัติการสั่งพิมพ์ (`?limit=`, `?kind=` = list/forms) | printHistory |
| POST | `/api/print-history` | editor | บันทึกการสั่งพิมพ์ 1 ครั้ง (`kind`, `details`, `part_count`, `params`) | printHistory |
| GET | `/api/settings` | | ค่าตั้งระบบ | settings |
| POST | `/api/settings` | admin | บันทึกการตั้งค่า | settings |

ยังไม่มีผู้ใช้และไม่ได้ตั้ง `ADMIN_SECRET` = โหมดเปิด (ทุกคนแก้ได้) — header
`x-admin-secret` ที่ตรงกับ `ADMIN_SECRET` ได้สิทธิ์ admin เสมอ (สคริปต์ seed ใช้วิธีนี้)
