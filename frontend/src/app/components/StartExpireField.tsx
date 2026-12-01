import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, CalendarDays, TriangleAlert } from 'lucide-react';
import { formatDateThai, getDaysLeft, getStatus, toISODate, todayISO } from '../lib/dates';
import { StatusDot } from './StatusDot';
import { daysLeftText } from './PartsTable';

const LIFE_DAYS = 180; // อายุมาตรฐาน — ตรงกับ calcExpireDate ใน lib/dates

// วันที่แบบยาว เช่น "พฤหัสบดี 26 พ.ย. 2569"
function longThai(iso: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

function shiftDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

// ช่องวันที่แบบ วว/ดด/ปปปป ทุกเครื่อง
// (<input type="date"> แสดงลำดับตามภาษาเบราว์เซอร์ — บางเครื่องขึ้นเดือนก่อน)
// พิมพ์เองได้ หรือกดไอคอนปฏิทินเพื่อเลือกจากปฏิทินของเบราว์เซอร์
function DateInputDMY({ id, value, onChange }: { id?: string; value: string; onChange: (iso: string) => void }) {
  const [text, setText] = useState(value ? formatDateThai(value) : '');
  const pickerRef = useRef<HTMLInputElement>(null);

  // ค่าเปลี่ยนจากข้างนอก (ปุ่มลัด / ปฏิทิน) → อัปเดตข้อความ
  useEffect(() => {
    setText(value ? formatDateThai(value) : '');
  }, [value]);

  const onType = (raw: string) => {
    // เก็บแค่ตัวเลข แล้วใส่ / ให้เอง: 27112026 → 27/11/2026
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean);
    const next = parts.join('/');
    setText(next);
    if (digits.length === 0) return onChange('');
    if (digits.length === 8) {
      const [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
      const iso = `${y}-${m}-${d}`;
      const dt = new Date(`${iso}T00:00:00`);
      // ตรวจว่าเป็นวันที่มีจริง (กัน 31/02)
      if (!Number.isNaN(dt.getTime()) && toISODate(dt) === iso) onChange(iso);
    }
  };

  const openPicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="วว/ดด/ปปปป"
        value={text}
        onChange={(e) => onType(e.target.value)}
        onBlur={() => setText(value ? formatDateThai(value) : '')}
        className="w-full bg-transparent font-mono text-lg font-semibold outline-none placeholder:font-normal placeholder:text-slate-400"
      />
      <button
        type="button"
        onClick={openPicker}
        className="shrink-0 rounded-md p-1 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
        title="เลือกจากปฏิทิน"
      >
        <CalendarDays size={18} />
      </button>
      {/* ปฏิทินของเบราว์เซอร์ — ซ่อนไว้ ใช้แค่ตอนกดไอคอน */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}

// จำนวนวันระหว่าง 2 วันที่ (ISO)
function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00`).getTime();
  const b = new Date(`${toIso}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

// ช่อง Start date + Expire date
// Expire: อัตโนมัติ (Start + 180 วัน) เป็นค่าเริ่มต้น หรือสลับเป็น "ตั้งเอง" ได้
export function StartExpireField({
  startDate,
  expireDate,
  manual,
  onStartChange,
  onExpireChange,
  onManualChange,
}: {
  startDate: string;
  expireDate: string; // '' ถ้ายังไม่มี
  manual: boolean;
  onStartChange: (iso: string) => void;
  onExpireChange: (iso: string) => void;
  onManualChange: (manual: boolean) => void;
}) {
  const today = todayISO();
  const hasDates = !!startDate && !!expireDate;
  const lifeDays = hasDates ? daysBetween(startDate, expireDate) : LIFE_DAYS;
  const badOrder = hasDates && lifeDays <= 0;
  const daysLeft = hasDates ? getDaysLeft(expireDate) : 0;
  const status = hasDates ? getStatus(expireDate) : 'Active';
  const total = Math.max(1, lifeDays);
  const elapsed = Math.min(total, Math.max(0, total - daysLeft));
  const pct = hasDates && !badOrder ? (elapsed / total) * 100 : 0;
  const barColor = status === 'Expired' ? 'bg-[#DC2626]' : status === 'Expiring' ? 'bg-[#D97706]' : 'bg-[#0066B3]';

  const quick = [
    { label: 'วันนี้', value: today },
    { label: 'เมื่อวาน', value: shiftDays(-1) },
  ];

  const editBox =
    'rounded-lg border border-slate-300 bg-white p-3 focus-within:border-[#0066B3] focus-within:ring-1 focus-within:ring-[#0066B3]';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {/* Start date — กรอกได้ */}
        <div className={editBox}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="pm-start-date" className="flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
              <CalendarDays size={14} className="text-[#0066B3]" /> Start date
            </label>
            <div className="flex gap-1">
              {quick.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => onStartChange(q.value)}
                  className={`rounded-full border px-2 py-0.5 text-[11px] ${
                    startDate === q.value
                      ? 'border-[#0066B3] bg-[#EFF6FF] text-[#0066B3]'
                      : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#0066B3] hover:text-[#0066B3]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
          <DateInputDMY id="pm-start-date" value={startDate} onChange={onStartChange} />
          <div className="mt-0.5 h-4 text-xs text-[#6B7280]">{longThai(startDate) || 'เลือกวันที่เริ่มใช้'}</div>
        </div>

        <div className="hidden items-center justify-center sm:flex">
          <div className="flex flex-col items-center gap-0.5 text-[#9CA3AF]">
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                badOrder ? 'bg-red-50 text-[#DC2626]' : 'bg-[#EFF6FF] text-[#0066B3]'
              }`}
            >
              {hasDates ? `${lifeDays > 0 ? '+' : ''}${lifeDays} วัน` : `+${LIFE_DAYS} วัน`}
            </span>
            <ArrowRight size={18} />
          </div>
        </div>

        {/* Expire date — อัตโนมัติ (อ่านอย่างเดียว) หรือ ตั้งเอง */}
        <div className={manual ? editBox : 'rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3'}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="pm-expire-date" className="flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
              <CalendarClock size={14} className="text-[#0066B3]" /> Expire date
            </label>
            {/* สวิตช์ อัตโนมัติ / ตั้งเอง */}
            <div className="flex rounded-full border border-[#E5E7EB] bg-white p-0.5 text-[11px]">
              {[
                { m: false, label: 'อัตโนมัติ' },
                { m: true, label: 'ตั้งเอง' },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  onClick={() => onManualChange(o.m)}
                  className={`rounded-full px-2 py-0.5 ${
                    manual === o.m ? 'bg-[#0066B3] font-medium text-white' : 'text-[#6B7280] hover:text-[#0066B3]'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          {manual ? (
            <DateInputDMY id="pm-expire-date" value={expireDate} onChange={onExpireChange} />
          ) : (
            <div id="pm-expire-date" className="font-mono text-lg font-semibold">
              {hasDates ? formatDateThai(expireDate) : '—'}
            </div>
          )}
          <div className="mt-0.5 h-4 truncate text-xs text-[#6B7280]">
            {longThai(expireDate) || (manual ? 'เลือกวันหมดอายุ' : '')}
            {!manual && hasDates && <span className="text-[#9CA3AF]"> · Start + {LIFE_DAYS} วัน</span>}
          </div>
        </div>
      </div>

      {/* เส้นเวลา: ใช้ไปแล้วกี่วันจากอายุทั้งหมด */}
      {hasDates && !badOrder && (
        <div className="rounded-lg border border-[#E5E7EB] px-3 py-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <StatusDot status={status} />
            <span className="text-[#6B7280]">
              {startDate > today ? `เริ่มอีก ${getDaysLeft(startDate)} วัน` : daysLeftText(daysLeft)} · ใช้ไป {elapsed}/
              {lifeDays} วัน
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#F3F4F6]">
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {badOrder && (
        <p className="flex items-start gap-1.5 text-xs text-[#DC2626]">
          <TriangleAlert size={14} className="mt-px shrink-0" />
          Expire date ต้องอยู่หลัง Start date
        </p>
      )}
      {hasDates && !badOrder && status !== 'Active' && (
        <p className="flex items-start gap-1.5 text-xs text-[#D97706]">
          <TriangleAlert size={14} className="mt-px shrink-0" />
          {status === 'Expired'
            ? 'วันที่ที่เลือกทำให้ Part หมดอายุแล้ว — ตรวจว่าเลือกวันที่ถูกหรือไม่'
            : 'วันที่ที่เลือกทำให้ Part ใกล้หมดอายุ (เหลือไม่เกิน 30 วัน)'}
        </p>
      )}
      {manual && hasDates && !badOrder && lifeDays !== LIFE_DAYS && (
        <p className="text-xs text-[#6B7280]">
          ตั้งเอง: อายุ {lifeDays} วัน (ค่ามาตรฐาน {LIFE_DAYS} วัน) — กด "อัตโนมัติ" เพื่อกลับไปใช้ Start + {LIFE_DAYS}
        </p>
      )}
    </div>
  );
}
