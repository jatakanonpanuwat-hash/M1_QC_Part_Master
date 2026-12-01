#!/usr/bin/env python3
# นำเข้า Part Master ทุกกลุ่มจาก Excel ต้นฉบับ -> part_master_seed.json
#   python scripts/import-from-xlsx.py --file "<path to>6).PART MASTER GROUP 1 (Exp 04-27).xlsx"
#   python scripts/import-from-xlsx.py --dir "<path to>Partmaster/data"   (ทุกไฟล์ Group 1-7+ ในโฟลเดอร์)
#   python scripts/import-from-xlsx.py --file <path> --out <seed.json>
# แล้ว: npm run seed -- --file <seed.json> [--clear]
#
# กฎการดึง (ตามสเปก PART-MASTER-GROUP1 ข้อ 4.4 + ขยายหลายกลุ่ม):
# - รหัส / Part Name / Start / Operator / Check by มาจาก tab DB
#   (หาแถว header + คอลัมน์จากชื่ออัตโนมัติ — แต่ละไฟล์อยู่ไม่ตรงกัน, G5/G6 ไม่มี Check by)
# - Item / Spec / Measuring / M/C / Process มาจาก tab ฟอร์ม (1-8 ถึง ...)
# - รหัสเป็น G{กลุ่ม}-{รัน} (G1-.., G2-.., ...) — ไฟล์กลุ่มใหม่อนาคตใช้ได้เลย
# - วันหมดอายุใน Excel เป็นสูตร TODAY() (เลื่อนทุกครั้งที่เปิด) จึงไม่ใช้ — backend คำนวณ Start+180 เอง
# - นำเข้าเฉพาะรายการที่มีทั้งแถว DB และฟอร์มที่กรอกแล้ว
# - ชื่อ Part ซ้ำในกลุ่มเดียวกัน: เก็บตัวแรก ข้ามตัวหลัง (ข้อมูลสกปรก) / ซ้ำข้ามกลุ่ม: เก็บทั้งคู่
# ต้องการ: pip install openpyxl
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("ไม่พบ openpyxl — ติดตั้งก่อน: pip install openpyxl")

CODE_RE = re.compile(r"^G(\d+)-(\d+)$", re.IGNORECASE)
FORM_SHEET_RE = re.compile(r"^\d+-\d+$")
GROUP_IN_NAME_RE = re.compile(r"GROUP\s*(\d+)", re.IGNORECASE)

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = HERE / "part_master_seed.json"


def is_number(s):
    try:
        float(s.replace(",", ""))
        return True
    except ValueError:
        return False


def norm_code(raw):
    """'g2-05' -> 'G2-5' — ใช้ไม่ได้คืน None"""
    m = CODE_RE.match(str(raw or "").strip())
    if not m:
        return None
    return "G%d-%d" % (int(m.group(1)), int(m.group(2)))


def find_db_layout(ws):
    """คืน (header_row_idx, col_start, col_operator, col_check) — หาจากชื่อ header"""
    grid = list(ws.iter_rows(values_only=True))
    for idx in range(min(10, len(grid))):
        headers = [str(c or "").strip().lower() for c in grid[idx]]
        if not any("part name" in h for h in headers):
            continue
        def find(*keys):
            for i, h in enumerate(headers):
                if any(k in h for k in keys):
                    return i
            return None
        return idx, find("start"), find("operator"), find("check by"), grid
    raise ValueError("หาแถว header (Part Name) ใน tab DB ไม่เจอ")


def read_db(wb, fname):
    """tab DB: รหัส (col B) / Part Name (col C) / Start / Operator / Check by"""
    ws = wb["DB"]
    hidx, c_start, c_op, c_check, grid = find_db_layout(ws)
    exp_group = GROUP_IN_NAME_RE.search(fname)
    exp_group = "G" + exp_group.group(1) if exp_group else None
    db = {}
    groups = set()
    for row in grid[hidx + 1:]:
        r = list(row)
        if len(r) < 3:
            continue
        code = norm_code(r[1])
        part = str(r[2] or "").strip()
        if not code or not part or "#REF!" in part:
            continue
        groups.add(code.split("-")[0])
        start = r[c_start] if c_start is not None and c_start < len(r) else None
        if isinstance(start, datetime):
            start_s = start.strftime("%Y-%m-%d")
        else:
            start_s = str(start or "")[:10]
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", start_s):
            print("  [warn] %s: Start date ใช้ไม่ได้ (%r) — ข้าม" % (code, r[c_start] if c_start else None), flush=True)
            continue
        if code in db:
            print("  [warn] %s ซ้ำใน DB — ใช้แถวแรก" % code, flush=True)
            continue
        db[code] = {
            "part_name": part,
            "start_date": start_s,
            "operator_name": str(r[c_op] or "").strip() if c_op is not None and c_op < len(r) else "",
            "check_by": str(r[c_check] or "").strip() if c_check is not None and c_check < len(r) else "",
        }
    if exp_group and groups and groups != {exp_group}:
        print("  [warn] ชื่อไฟล์บอก %s แต่เจอรหัสกลุ่ม %s" % (exp_group, sorted(groups)), flush=True)
    return db


def read_forms(wb):
    """tab ฟอร์ม: บล็อกละ 5 คอลัมน์ (A-E, F-J, ...) x 2 ช่วง (แถว 1-23, 24-46) = 8 ฟอร์มต่อ tab"""
    forms = {}
    stats = {"blank_measuring": 0, "blank_item_no": 0, "bad_measuring": []}
    for name in wb.sheetnames:
        if not FORM_SHEET_RE.match(name.strip()):
            continue
        grid = list(wb[name].iter_rows(values_only=True))
        nrows = len(grid)
        ncols = max(len(r) for r in grid)
        for band in range((nrows + 22) // 23):
            r0 = band * 23
            if r0 >= nrows:
                break
            for c0 in range(0, ncols, 5):
                def cell(rr, cc):
                    rr2, cc2 = r0 + rr, c0 + cc
                    if rr2 < nrows and cc2 < len(grid[rr2]):
                        return grid[rr2][cc2]
                    return None

                if str(cell(0, 0) or "").strip() != "PART MASTER":
                    continue
                raw_part = str(cell(1, 0) or "")
                part = raw_part.split("Part Name :")[-1].strip() if "Part Name :" in raw_part else ""
                if not part or "#REF!" in part:
                    continue  # ช่องฟอร์มว่าง — ข้าม
                raw_mc = str(cell(0, 3) or "")
                machine = raw_mc.split("M/C :")[-1].strip() if "M/C :" in raw_mc else ""
                raw_proc = str(cell(1, 4) or "")
                process = raw_proc.split("Process :")[-1].strip() if "Process :" in raw_proc else ""
                code = norm_code(cell(14, 1))
                if not code:
                    print("  [warn] tab %s: ฟอร์ม %s ไม่มีเลขรหัส — ข้าม" % (name, part), flush=True)
                    continue
                items = []
                for rr in range(3, 14):
                    ino = str(cell(rr, 0) or "").strip()
                    spec = str(cell(rr, 1) or "").strip()
                    if not ino and not spec:
                        continue
                    if not spec or "#REF!" in spec:
                        continue
                    meas_raw = cell(rr, 3)
                    meas = "" if meas_raw is None else str(meas_raw).strip()
                    if meas == "":
                        meas = "-"  # มี spec แต่ไม่กรอกค่าวัด = ไม่ได้วัด (ตามธรรมเนียม Excel)
                        stats["blank_measuring"] += 1
                    if meas != "-" and not is_number(meas):
                        stats["bad_measuring"].append((name, code, ino, spec, meas))
                        continue
                    if not ino:
                        ino = str(len(items) + 1)  # ไม่มีเลข Item — ใส่เลขลำดับชั่วคราว
                        stats["blank_item_no"] += 1
                    items.append({"item": ino, "spec": spec, "measuring": meas})
                forms[code] = {
                    "part": part, "machine": machine or "Auto sorting",
                    "process": process or "Sorting 100%", "items": items, "tab": name,
                }
    return forms, stats


def import_file(path):
    fname = os.path.basename(path)
    print("=" * 70, flush=True)
    print(fname, flush=True)
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    form_tabs = [s for s in wb.sheetnames if FORM_SHEET_RE.match(s.strip())]
    print("tab DB + ฟอร์ม: %d tab %s" % (len(form_tabs), form_tabs[:6]), flush=True)

    db = read_db(wb, fname)
    forms, stats = read_forms(wb)
    print("DB: %d รายการ, ฟอร์มที่กรอกแล้ว: %d" % (len(db), len(forms)), flush=True)

    def sort_key(c):
        g, n = c.split("-")
        return (int(g[1:]), int(n))

    records, skipped, seen_names = [], [], set()
    for code in sorted(db, key=sort_key):
        if code not in forms:
            skipped.append(code)  # มีแถว DB แต่ไม่มีฟอร์ม — ไม่นำเข้า
            continue
        f = forms[code]
        if not f["items"]:
            skipped.append(code + " (ฟอร์มไม่มีจุดวัด)")
            continue
        if db[code]["part_name"] != f["part"]:
            print("  [warn] %s: ชื่อใน DB (%s) กับฟอร์ม (%s) ไม่ตรงกัน — ใช้ชื่อจาก DB"
                  % (code, db[code]["part_name"], f["part"]), flush=True)
        lname = db[code]["part_name"].lower()
        if lname in seen_names:
            print("  [warn] %s: ชื่อซ้ำในกลุ่ม (%s) — ข้าม (เก็บตัวแรก)" % (code, db[code]["part_name"]), flush=True)
            skipped.append(code + " (ชื่อซ้ำในกลุ่ม)")
            continue
        seen_names.add(lname)
        records.append({
            "part_no": code,
            "g1_no": code,  # ชื่อเดิม — ค่าเดียวกัน
            "group_no": code.split("-")[0],
            "part_name": db[code]["part_name"],
            "machine": f["machine"],
            "process": f["process"],
            "start_date": db[code]["start_date"],
            "operator_name": db[code]["operator_name"],
            "check_by": db[code]["check_by"],
            "items": f["items"],
        })

    print("นำเข้า: %d รายการ, ข้าม (ไม่มีฟอร์ม/ซ้ำ): %d %s" % (len(records), len(skipped), skipped), flush=True)
    print("ค่าวัดว่าง -> '-': %d จุด, Item ไม่มีเลข -> ใส่เลขลำดับ: %d จุด" % (stats["blank_measuring"], stats["blank_item_no"]), flush=True)
    for name, code, ino, spec, meas in stats["bad_measuring"]:
        print("  [warn] %s %s item=%s: measuring ใช้ไม่ได้ (%r) — ตัดจุดนี้ทิ้ง" % (name, code, ino, meas), flush=True)
    return records


def main():
    ap = argparse.ArgumentParser(description="นำเข้า Part Master ทุกกลุ่มจาก Excel")
    ap.add_argument("--file", help="ไฟล์ Excel กลุ่มเดียว")
    ap.add_argument("--dir", help="โฟลเดอร์ที่มีไฟล์ Excel หลายกลุ่ม (อ่านทุกไฟล์ *.xlsx)")
    ap.add_argument("--out", default=str(DEFAULT_OUT), help="ไฟล์ seed JSON ที่จะเขียน (default: scripts/part_master_seed.json)")
    args = ap.parse_args()

    if bool(args.file) == bool(args.dir):
        ap.error("ต้องระบุ --file หรือ --dir อย่างใดอย่างหนึ่ง")

    files = [args.file] if args.file else sorted(
        p for p in glob.glob(os.path.join(args.dir, "*.xlsx")) if not os.path.basename(p).startswith("~$")
    )
    if not files:
        sys.exit("ไม่พบไฟล์ *.xlsx ใน %s" % args.dir)

    all_records = []
    for path in files:
        all_records.extend(import_file(path))

    def sort_key(r):
        g, n = r["part_no"].split("-")
        return (int(g[1:]), int(n))
    all_records.sort(key=sort_key)

    out = Path(args.out)
    out.write_text(json.dumps(all_records, ensure_ascii=False, indent=2), encoding="utf-8")
    by_group = {}
    for r in all_records:
        by_group[r["group_no"]] = by_group.get(r["group_no"], 0) + 1
    print("=" * 70, flush=True)
    print("รวม %d รายการ %s" % (len(all_records), dict(sorted(by_group.items()))), flush=True)
    print("เขียน %s (%d bytes)" % (out, out.stat().st_size), flush=True)


if __name__ == "__main__":
    main()
