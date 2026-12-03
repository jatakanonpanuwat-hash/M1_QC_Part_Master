import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, ListOrdered, Printer, ScrollText, Search } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '../lib/motion';
import { getGroups, getParts, logPrint } from '../utils/apiClient';
import type { PartGroup, PartMaster, PartStatus } from '../types/part';
import { comparePartNo, formatDateThai, todayISO } from '../lib/dates';
import { useShiftSelect } from '../lib/useShiftSelect';
import { daysLeftText } from '../components/PartsTable';
import { StatusDot } from '../components/StatusDot';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Card, CardHeader } from '../components/ui/card';
import { toast } from '../components/Toast';
import { PrintListDoc } from '../components/print/PrintListDoc';
import { PrintFormsDoc, type PrintFormsLayout } from '../components/print/PrintFormsDoc';
import { ZoomablePreview, clampZoom } from '../components/print/ZoomablePreview';

type Tab = 'list' | 'forms';
type StatusFilter = 'all' | PartStatus;
type SortKey = 'part' | 'expire';

// จำนวนฟอร์มสูงสุดที่แสดงตัวอย่างบนจอ (ตอนพิมพ์จริงพิมพ์ที่เลือกทั้งหมด)
const FORMS_PREVIEW_LIMIT = 8;
const FORMS_SINGLE_PREVIEW_LIMIT = 3;

// ตารางเลือก Part แบ่งหน้าละ 50 แถว (การ์ดแคบ จึงใช้ปุ่มก่อน/ถัดไปแบบกะทัดรัด)
const PICK_PAGE_SIZE = 50;

// ความกว้างตารางเลือก Part (พิกเซล) — ปรับด้วยการลาก แล้วจำค่าล่าสุดไว้ในเบราว์เซอร์
const PICKER_DEFAULT_WIDTH = 384; // 24rem
const PICKER_MIN_WIDTH = 300;
const PICKER_MAX_WIDTH = 720;
const PICKER_WIDTH_KEY = 'pm-print-picker-width';
const clampPickerWidth = (w: number) =>
  Number.isFinite(w)
    ? Math.min(PICKER_MAX_WIDTH, Math.max(PICKER_MIN_WIDTH, Math.round(w)))
    : PICKER_DEFAULT_WIDTH;

const selectClass =
  'pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

const STATUS_TH: Record<Exclude<StatusFilter, 'all'>, string> = {
  Active: 'Active',
  Expiring: 'ใกล้หมดอายุ',
  Expired: 'หมดอายุแล้ว',
};

// สั่งพิมพ์ — ตั้งชื่อเอกสารให้ไฟล์ PDF ที่บันทึกชื่อสื่อความ แล้วคืนชื่อเดิมหลังพิมพ์
// onPrinted ทำงานหลังกล่องพิมพ์ปิด (แยกไม่ได้ว่าพิมพ์จริงหรือกดยกเลิก)
function doPrint(title: string, onPrinted?: () => void) {
  const prev = document.title;
  document.title = title;
  const restore = () => {
    document.title = prev;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  onPrinted?.();
}

// หน้าเมนูพิมพ์ — ใบสรุปรายการ (แบบชีท G1) กับฟอร์มกระดาษ SP-QC-295B (8 ใบ/หน้า หรือ 1 ใบ/หน้า)
// ลิงก์ตรงได้: /print?tab=forms&select=G1-1,G1-2&zoom=2&layout=single
//              /print?tab=list&group=G1&status=Expiring&sort=expire (&autoprint=1 = สั่งพิมพ์เองหลังโหลด)
//              (&view=doc = แสดงแค่ตัวเอกสาร ไม่เอาส่วนควบคุม)
export function PrintPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(searchParams.get('tab') === 'list' ? 'list' : 'forms');
  const initialZoom = () => clampZoom(Number(searchParams.get('zoom')) || 1);
  const [listZoom, setListZoom] = useState(initialZoom);
  const [formsZoom, setFormsZoom] = useState(initialZoom);
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [groups, setGroups] = useState<PartGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ตัวกรองฝั่งใบสรุป — ตั้งต้นจาก URL ได้ (?group=G1&status=Expiring&sort=expire)
  const [listGroup, setListGroup] = useState(() => {
    const g = (searchParams.get('group') || 'all').toUpperCase();
    return g === 'ALL' ? 'all' : /^G\d+$/.test(g) ? g : 'all';
  });
  const [listStatus, setListStatus] = useState<StatusFilter>(() => {
    const s = searchParams.get('status');
    return s === 'Active' || s === 'Expiring' || s === 'Expired' ? s : 'all';
  });
  const [listSort, setListSort] = useState<SortKey>(() =>
    searchParams.get('sort') === 'expire' ? 'expire' : 'part'
  );

  // ตัวกรอง + ที่เลือกฝั่งฟอร์ม
  const [formsLayout, setFormsLayout] = useState<PrintFormsLayout>(
    searchParams.get('layout') === '8up' ? '8up' : 'single'
  );
  const [query, setQuery] = useState('');
  const [formGroup, setFormGroup] = useState('all');
  const [formStatus, setFormStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<Set<string>>(
    () =>
      new Set(
        (searchParams.get('select') || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      )
  );
  const [pickPage, setPickPage] = useState(1);
  const [pickerWidth, setPickerWidth] = useState(() => {
    try {
      return clampPickerWidth(Number(localStorage.getItem(PICKER_WIDTH_KEY)) || PICKER_DEFAULT_WIDTH);
    } catch {
      return PICKER_DEFAULT_WIDTH;
    }
  });
  const [pickerResizing, setPickerResizing] = useState(false);
  const pickerDrag = useRef<{ startX: number; startW: number } | null>(null);

  useEffect(() => {
    Promise.all([getParts(), getGroups()])
      .then(([p, g]) => {
        setParts(p);
        setGroups(g);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  }, []);

  // จำความกว้างล่าสุดไว้ (จำไม่ได้ก็ข้ามไป เช่น private mode)
  useEffect(() => {
    try {
      localStorage.setItem(PICKER_WIDTH_KEY, String(pickerWidth));
    } catch {
      // ไม่ต้องทำอะไร
    }
  }, [pickerWidth]);

  // เปลี่ยนตัวกรอง/ข้อมูลมาใหม่ → ตารางเลือกกลับหน้า 1
  useEffect(() => {
    setPickPage(1);
  }, [query, formGroup, formStatus, parts]);

  // ระหว่างลากปรับความกว้าง — ล็อกเคอร์เซอร์กับกันเลือกข้อความทั้งหน้า
  useEffect(() => {
    if (!pickerResizing) return;
    const root = document.documentElement;
    const prevCursor = root.style.cursor;
    const prevSelect = root.style.userSelect;
    root.style.cursor = 'col-resize';
    root.style.userSelect = 'none';
    return () => {
      root.style.cursor = prevCursor;
      root.style.userSelect = prevSelect;
    };
  }, [pickerResizing]);

  const listParts = useMemo(() => {
    const list = parts.filter(
      (p) =>
        (listGroup === 'all' || p.group_no === listGroup) &&
        (listStatus === 'all' || p.status === listStatus)
    );
    list.sort((a, b) =>
      listSort === 'expire'
        ? a.expire_date.localeCompare(b.expire_date) || comparePartNo(a.part_no, b.part_no)
        : comparePartNo(a.part_no, b.part_no)
    );
    return list;
  }, [parts, listGroup, listStatus, listSort]);

  // ตัวเลือกฝั่งฟอร์ม (เรียงตามเลข Part เสมอ)
  const formCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts
      .filter(
        (p) =>
          (!q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q)) &&
          (formGroup === 'all' || p.group_no === formGroup) &&
          (formStatus === 'all' || p.status === formStatus)
      )
      .sort((a, b) => comparePartNo(a.part_no, b.part_no));
  }, [parts, query, formGroup, formStatus]);

  // หน้าที่เห็นของตารางเลือก (ที่ติ๊กไว้ไม่หายเมื่อเปลี่ยนหน้า)
  const pickTotalPages = Math.max(1, Math.ceil(formCandidates.length / PICK_PAGE_SIZE));
  const safePickPage = Math.min(pickPage, pickTotalPages);
  const pickStart = (safePickPage - 1) * PICK_PAGE_SIZE;
  const pageCandidates = formCandidates.slice(pickStart, pickStart + PICK_PAGE_SIZE);

  // ใบที่เลือก — เรียงตามเลข Part ก่อนพิมพ์
  const selectedParts = useMemo(
    () =>
      parts
        .filter((p) => selected.has(p.part_no))
        .sort((a, b) => comparePartNo(a.part_no, b.part_no)),
    [parts, selected]
  );

  // สั่งพิมพ์ใบสรุป + บันทึกประวัติ
  const printList = () => {
    const pages = Math.ceil(listParts.length / 60);
    doPrint(`PART-MASTER-LIST-${listGroup === 'all' ? 'ALL' : listGroup}-${todayISO()}`, () => {
      const scope = listGroup === 'all' ? 'ทุกกลุ่ม' : `กลุ่ม ${listGroup}`;
      const status = listStatus === 'all' ? '' : ` · ${STATUS_TH[listStatus]}`;
      logPrint(
        'list',
        `พิมพ์ใบสรุป ${scope} (${listParts.length} รายการ, ${pages} หน้า)${status}`,
        listParts.length,
        { group: listGroup, status: listStatus, sort: listSort }
      ).catch((err) => toast(`บันทึกประวัติไม่สำเร็จ: ${err instanceof Error ? err.message : err}`));
    });
  };

  // สั่งพิมพ์ฟอร์ม + บันทึกประวัติ
  const printForms = () => {
    const title =
      formsLayout === 'single'
        ? `PART-MASTER-FORM-${selectedParts.length}-${todayISO()}`
        : `PART-MASTER-FORMS-${selectedParts.length}-${todayISO()}`;
    doPrint(title, () => {
      const nos = selectedParts.map((p) => p.part_no);
      const shown = nos.slice(0, 8).join(', ');
      const more = nos.length > 8 ? ` +อีก ${nos.length - 8} ใบ` : '';
      const layout = formsLayout === 'single' ? '1 ใบ/หน้า' : '8 ใบ/หน้า';
      logPrint('forms', `พิมพ์ฟอร์ม ${layout} (${nos.length} ใบ): ${shown}${more}`, nos.length, {
        layout: formsLayout,
        part_nos: nos,
      }).catch((err) => toast(`บันทึกประวัติไม่สำเร็จ: ${err instanceof Error ? err.message : err}`));
    });
  };

  // พิมพ์ซ้ำจากหน้าประวัติ (?autoprint=1) — โหลดเสร็จแล้วสั่งพิมพ์เองครั้งเดียว
  const autoPrinted = useRef(false);
  useEffect(() => {
    if (searchParams.get('autoprint') !== '1' || autoPrinted.current || loading || error) return;
    autoPrinted.current = true;
    if (tab === 'list') {
      if (listParts.length > 0) printList();
    } else if (selectedParts.length > 0) {
      printForms();
    }
  });

  // ติ๊กเลือก — กด Shift ค้าง = เลือกเป็นช่วงถึงแถวนี้
  const [trackShift, resetShift] = useShiftSelect();
  const shiftDown = useRef(false);
  const toggle = (partNo: string, index: number, shift: boolean) => {
    const range = trackShift(index, shift);
    setSelected((prev) => {
      const next = new Set(prev);
      if (range) range.forEach((i) => next.add(pageCandidates[i].part_no));
      else if (next.has(partNo)) next.delete(partNo);
      else next.add(partNo);
      return next;
    });
  };

  // เปลี่ยนหน้า/ข้อมูล → ลืมจุดเริ่มช่วง (index อ้างถึงแถวที่เห็นเท่านั้น)
  useEffect(() => {
    resetShift();
  }, [safePickPage, formCandidates, resetShift]);

  const selectPage = () => {
    setSelected((prev) => new Set([...prev, ...pageCandidates.map((p) => p.part_no)]));
  };

  const selectAllFiltered = () => {
    setSelected((prev) => new Set([...prev, ...formCandidates.map((p) => p.part_no)]));
  };

  // ลากแถบขอบขวาของตารางเพื่อปรับความกว้าง (ใช้ pointer capture ลากต่อได้นอกแถบ)
  const onPickerResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pickerDrag.current = { startX: e.clientX, startW: pickerWidth };
    setPickerResizing(true);
  };
  const onPickerResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = pickerDrag.current;
    if (!d) return;
    setPickerWidth(clampPickerWidth(d.startW + e.clientX - d.startX));
  };
  const onPickerResizeEnd = () => {
    pickerDrag.current = null;
    setPickerResizing(false);
  };
  // คีย์บอร์ด: ซ้าย/ขวา (ค้าง Shift = ทีละมากๆ), Home/End = แคบ/กว้างสุด
  const onPickerResizeKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft') setPickerWidth((w) => clampPickerWidth(w - step));
    else if (e.key === 'ArrowRight') setPickerWidth((w) => clampPickerWidth(w + step));
    else if (e.key === 'Home') setPickerWidth(PICKER_MIN_WIDTH);
    else if (e.key === 'End') setPickerWidth(PICKER_MAX_WIDTH);
    else return;
    e.preventDefault();
  };

  if (loading) return <p className="text-sm text-[#6B7280]">กำลังโหลด…</p>;
  if (error) {
    return (
      <p className="text-sm text-[#DC2626]">
        {error} — ตรวจว่า backend รันอยู่ที่ port 5000 แล้ว
      </p>
    );
  }

  const today = todayISO();
  const groupLabel = (g: string) => (g === 'all' ? 'รวมทุกกลุ่ม' : g);
  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'forms', label: 'ฟอร์มกระดาษ', icon: <ScrollText size={16} /> },
    { key: 'list', label: 'ใบสรุปรายการ', icon: <ListOrdered size={16} /> },
  ];

  const formsPages =
    formsLayout === 'single' ? selectedParts.length : Math.ceil(selectedParts.length / 8);
  const formsPreviewLimit =
    formsLayout === 'single' ? FORMS_SINGLE_PREVIEW_LIMIT : FORMS_PREVIEW_LIMIT;

  // โหมดดูเอกสารล้วน (?view=doc) — ซ่อนทุกอย่างเหลือแค่ตัวเอกสาร (ใช้จากปุ่มดูตัวอย่างในประวัติ)
  if (searchParams.get('view') === 'doc') {
    return (
      <div className="space-y-6">
        {tab === 'forms' && (
          <style>
            {formsLayout === 'single'
              ? '@page { size: A4 portrait; margin: 5mm; }'
              : '@page { size: A4 landscape; margin: 8mm; }'}
          </style>
        )}
        {tab === 'list' ? (
          listParts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#E5E7EB] bg-white py-10 text-center text-sm text-[#6B7280]">
              ไม่พบรายการตามเงื่อนไข
            </p>
          ) : (
            <PrintListDoc
              parts={listParts}
              groupLabel={groupLabel(listGroup)}
              printDate={formatDateThai(today)}
            />
          )
        ) : selectedParts.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E5E7EB] bg-white py-10 text-center text-sm text-[#6B7280]">
            ไม่พบเอกสาร (Part ที่เคยพิมพ์อาจถูกลบไปแล้ว)
          </p>
        ) : (
          <PrintFormsDoc parts={selectedParts} layout={formsLayout} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* แท็บฟอร์ม: 8 ใบ/หน้า = A4 นอน margin 8mm / 1 ใบ/หน้า = A4 ตั้ง margin 5mm */}
      {tab === 'forms' && (
        <style>
          {formsLayout === 'single'
            ? '@page { size: A4 portrait; margin: 5mm; }'
            : '@page { size: A4 landscape; margin: 8mm; }'}
        </style>
      )}
      {/* แถบแท็บ + ปุ่มพิมพ์ */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-[#E5E7EB] bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium ${
                tab === t.key
                  ? 'bg-[#0066B3] text-white'
                  : 'text-[#6B7280] hover:bg-[#F9FAFB]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'list' ? (
          <Button onClick={printList} disabled={listParts.length === 0}>
            <Printer size={16} />
            พิมพ์ใบสรุป ({listParts.length} รายการ · {Math.ceil(listParts.length / 60)} หน้า)
          </Button>
        ) : (
          <Button onClick={printForms} disabled={selectedParts.length === 0}>
            <Printer size={16} />
            พิมพ์ฟอร์ม ({selectedParts.length} ใบ · {formsPages} หน้า)
          </Button>
        )}
      </div>
      <p className="no-print -mt-3 text-xs text-[#6B7280]">
        {tab === 'forms' && formsLayout === 'single'
          ? 'กระดาษ A4 แนวตั้ง (1 ใบต่อแผ่นเต็มหน้า)'
          : 'กระดาษ A4 แนวนอน'}
        {tab === 'forms' && formsLayout !== 'single' ? ' (8 ใบต่อแผ่นแบบชีทเดิม)' : ''} ·
        ถ้าจะบันทึกเป็น PDF ให้เลือกปลายทางเป็น “บันทึกเป็น PDF”
        และปิดหัว-ท้ายกระดาษของเบราว์เซอร์เพื่อให้ตรงหน้า
      </p>

      {/* สลับแท็บแล้วเนื้อหาจางเปลี่ยน */}
      <MotionConfig reducedMotion="user">
      <motion.div
        key={tab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT }}
      >
      {tab === 'list' ? (
        <>
          <Card className="no-print">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <select
                value={listGroup}
                onChange={(e) => setListGroup(e.target.value)}
                className={selectClass}
              >
                <option value="all">กลุ่ม: ทั้งหมด</option>
                {groups.map((g) => (
                  <option key={g.group_no} value={g.group_no}>
                    {g.group_no} ({g.count})
                  </option>
                ))}
              </select>
              <select
                value={listStatus}
                onChange={(e) => setListStatus(e.target.value as StatusFilter)}
                className={selectClass}
              >
                <option value="all">สถานะ: ทั้งหมด</option>
                <option value="Active">Active</option>
                <option value="Expiring">ใกล้หมดอายุ</option>
                <option value="Expired">หมดอายุแล้ว</option>
              </select>
              <select
                value={listSort}
                onChange={(e) => setListSort(e.target.value as SortKey)}
                className={selectClass}
              >
                <option value="part">เรียงตาม: Part No</option>
                <option value="expire">เรียงตาม: Expire</option>
              </select>
              <span className="ml-auto text-sm text-[#6B7280]">
                {listParts.length} รายการ · {Math.ceil(listParts.length / 60)} หน้า (60 รายการ/หน้า)
              </span>
            </div>
          </Card>

          {listParts.length === 0 ? (
            <p className="no-print rounded-lg border border-dashed border-[#E5E7EB] bg-white py-10 text-center text-sm text-[#6B7280]">
              ไม่พบรายการตามเงื่อนไข
            </p>
          ) : (
            <ZoomablePreview zoom={listZoom} onZoom={setListZoom}>
              <PrintListDoc
                parts={listParts}
                groupLabel={groupLabel(listGroup)}
                printDate={formatDateThai(today)}
              />
            </ZoomablePreview>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[auto_minmax(0,1fr)]">
          <Card
            className="no-print relative xl:sticky xl:top-20 xl:w-[var(--pick-w)]"
            style={{ '--pick-w': `${pickerWidth}px` } as React.CSSProperties}
          >
            <CardHeader
              icon={<Search size={16} />}
              title={`เลือก Part ที่จะพิมพ์ฟอร์ม (เลือกแล้ว ${selectedParts.length} ใบ)`}
              actions={
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={selectPage}
                    disabled={pageCandidates.length === 0}
                  >
                    เลือกหน้านี้ ({pageCandidates.length})
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={selectAllFiltered}
                    disabled={formCandidates.length === 0}
                  >
                    เลือกทั้งหมด ({formCandidates.length})
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelected(new Set())}
                    disabled={selected.size === 0}
                  >
                    ล้าง
                  </Button>
                </>
              }
            />
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหา Part No / Part Name"
                  className="pl-8"
                />
              </div>
              <select
                value={formGroup}
                onChange={(e) => setFormGroup(e.target.value)}
                className={selectClass}
              >
                <option value="all">กลุ่ม: ทั้งหมด</option>
                {groups.map((g) => (
                  <option key={g.group_no} value={g.group_no}>
                    {g.group_no} ({g.count})
                  </option>
                ))}
              </select>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as StatusFilter)}
                className={selectClass}
              >
                <option value="all">สถานะ: ทั้งหมด</option>
                <option value="Active">Active</option>
                <option value="Expiring">ใกล้หมดอายุ</option>
                <option value="Expired">หมดอายุแล้ว</option>
              </select>
              <div
                role="group"
                aria-label="รูปแบบการพิมพ์"
                className="flex overflow-hidden rounded-md border border-slate-300 text-sm"
              >
                <button
                  type="button"
                  onClick={() => setFormsLayout('single')}
                  aria-pressed={formsLayout === 'single'}
                  className={`px-3 py-1.5 ${
                    formsLayout === 'single'
                      ? 'bg-[#0066B3] font-medium text-white'
                      : 'bg-white text-[#374151] hover:bg-[#F9FAFB]'
                  }`}
                >
                  1 ใบ/หน้าเต็มแผ่น
                </button>
                <button
                  type="button"
                  onClick={() => setFormsLayout('8up')}
                  aria-pressed={formsLayout === '8up'}
                  className={`border-l border-slate-300 px-3 py-1.5 ${
                    formsLayout === '8up'
                      ? 'bg-[#0066B3] font-medium text-white'
                      : 'bg-white text-[#374151] hover:bg-[#F9FAFB]'
                  }`}
                >
                  8 ใบ/หน้า
                </button>
              </div>
            </div>
            {formCandidates.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#6B7280]">ไม่พบรายการตามเงื่อนไข</p>
            ) : (
              <ul
                key={safePickPage}
                className="max-h-80 divide-y divide-[#E5E7EB] overflow-y-auto xl:max-h-[calc(100vh-22rem)]"
              >
                {pageCandidates.map((p, i) => (
                  <li key={p.part_no}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-[#F9FAFB]">
                      <input
                        type="checkbox"
                        checked={selected.has(p.part_no)}
                        onClick={(e) => {
                          shiftDown.current = e.shiftKey;
                        }}
                        onChange={() => toggle(p.part_no, i, shiftDown.current)}
                        className="h-4 w-4 shrink-0 accent-[#0066B3]"
                      />
                      <span className="w-20 shrink-0 font-mono text-sm">{p.part_no}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{p.part_name}</span>
                      <span className="hidden shrink-0 font-mono text-xs text-[#6B7280] sm:inline">
                        {formatDateThai(p.expire_date)} ({daysLeftText(p.days_left)})
                      </span>
                      <span className="hidden shrink-0 sm:inline">
                        <StatusDot status={p.status} />
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {pickTotalPages > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] px-4 py-2">
                <span className="text-xs text-[#6B7280]">
                  {pickStart + 1}–{Math.min(pickStart + PICK_PAGE_SIZE, formCandidates.length)} จาก{' '}
                  {formCandidates.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPickPage(safePickPage - 1)}
                    disabled={safePickPage === 1}
                    aria-label="หน้าก่อน"
                    className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#111111] hover:border-[#0066B3] hover:text-[#0066B3] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#E5E7EB] disabled:hover:text-[#111111]"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="min-w-14 text-center text-xs text-[#6B7280]">
                    {safePickPage} / {pickTotalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickPage(safePickPage + 1)}
                    disabled={safePickPage === pickTotalPages}
                    aria-label="หน้าถัดไป"
                    className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#111111] hover:border-[#0066B3] hover:text-[#0066B3] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#E5E7EB] disabled:hover:text-[#111111]"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
            {/* ที่จับลากปรับความกว้าง — แสดงเฉพาะตอนเรียง 2 คอลัมน์ (จอ xl ขึ้นไป) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="ปรับความกว้างตารางเลือก Part"
              aria-valuemin={PICKER_MIN_WIDTH}
              aria-valuemax={PICKER_MAX_WIDTH}
              aria-valuenow={Math.round(pickerWidth)}
              tabIndex={0}
              title="ลากเพื่อปรับความกว้าง (ดับเบิลคลิกเพื่อรีเซ็ต)"
              onPointerDown={onPickerResizeStart}
              onPointerMove={onPickerResizeMove}
              onPointerUp={onPickerResizeEnd}
              onPointerCancel={onPickerResizeEnd}
              onDoubleClick={() => setPickerWidth(PICKER_DEFAULT_WIDTH)}
              onKeyDown={onPickerResizeKey}
              className="group absolute -right-3 top-0 hidden h-full w-6 cursor-col-resize touch-none select-none items-center justify-center focus:outline-none xl:flex"
            >
              <span
                className={`h-20 w-1.5 rounded-full transition-colors ${
                  pickerResizing ? 'bg-[#0066B3]' : 'bg-slate-300 group-hover:bg-[#0066B3]'
                }`}
              />
            </div>
          </Card>

          <div className="min-w-0">
          {selectedParts.length === 0 ? (
            <p className="no-print rounded-lg border border-dashed border-[#E5E7EB] bg-white py-10 text-center text-sm text-[#6B7280]">
              ติ๊กเลือก Part ที่จะพิมพ์ แล้วกดปุ่มพิมพ์ฟอร์ม
            </p>
          ) : (
            <>
              {/* บนจอแสดงแค่ตัวอย่าง — ตอนพิมพ์ใช้ชุดเต็มด้านล่าง */}
              <div className="pm-screen-only space-y-6">
                <ZoomablePreview zoom={formsZoom} onZoom={setFormsZoom}>
                  <PrintFormsDoc
                    parts={selectedParts.slice(0, formsPreviewLimit)}
                    layout={formsLayout}
                  />
                </ZoomablePreview>
                {selectedParts.length > formsPreviewLimit && (
                  <p className="no-print rounded-lg border border-[#E5E7EB] bg-white py-4 text-center text-sm text-[#6B7280]">
                    แสดงตัวอย่าง {formsPreviewLimit} ใบแรกจาก {selectedParts.length} ใบ —
                    กดปุ่มพิมพ์ฟอร์มเพื่อพิมพ์ทั้งหมด
                  </p>
                )}
              </div>
              <div className="pm-print-only">
                <PrintFormsDoc parts={selectedParts} layout={formsLayout} />
              </div>
            </>
          )}
          </div>
        </div>
      )}
      </motion.div>
      </MotionConfig>
    </div>
  );
}
