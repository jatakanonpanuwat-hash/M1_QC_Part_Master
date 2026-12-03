import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SuggestOption {
  value: string;
  hint?: string; // ข้อความเล็กด้านขวา เช่น "ใช้ 12 ครั้ง"
}

const norm = (s: string) => s.trim().toLowerCase();
const MAX_SHOW = 50;

// รวมค่าที่เคยใช้ (ไม่ซ้ำ ไม่สนตัวพิมพ์) เรียงตามความถี่ — ใช้ทำตัวเลือกจากข้อมูล Part ที่มีอยู่
export function suggestFrom(values: string[]): SuggestOption[] {
  const map = new Map<string, { value: string; count: number }>();
  for (const raw of values) {
    const v = (raw || '').trim();
    if (!v) continue;
    const k = norm(v);
    const o = map.get(k);
    if (o) o.count++;
    else map.set(k, { value: v, count: 1 });
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .map((o) => ({ value: o.value, hint: `${o.count} Part` }));
}

// ช่องกรอกแบบ dropdown ที่พิมพ์ได้
// strict = เลือกได้เฉพาะค่าในรายการ (พิมพ์เพื่อกรอง ออกจากช่องแล้วค่าที่ไม่ตรงจะกลับเป็นค่าเดิม)
// portal = วาดรายการลอยเหนือหน้าเว็บ (ใช้ในตารางที่มีสกรอลล์ — dropdown ปกติจะโดนตัด)
// bare = ช่องพื้นฟ้าอ่อนบนกระดาษ (เห็นว่ากรอกได้ — โฟกัสแล้วเข้มขึ้น)
export function SuggestCombobox({
  id,
  value,
  onChange,
  options,
  placeholder,
  strict = false,
  emptyText = 'ยังไม่มีค่าที่เคยใช้ — พิมพ์ได้เลย',
  portal = false,
  bare = false,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options: SuggestOption[];
  placeholder?: string;
  strict?: boolean;
  emptyText?: string;
  portal?: boolean;
  bare?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState(value); // strict: ข้อความที่กำลังพิมพ์ (ยังไม่ใช่ค่าจริง)
  const [anchor, setAnchor] = useState<{
    left: number;
    width: number;
    top: number;
    bottom: number;
    up: boolean;
  } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const navigated = useRef(false); // Enter เลือกได้เฉพาะหลังกดลูกศร (กันทับค่าที่พิมพ์เอง)

  useEffect(() => setDraft(value), [value]);

  const text = strict ? draft : value;
  const q = norm(text);
  const matches = useMemo(
    () => (typing && q ? options.filter((o) => norm(o.value).includes(q)) : options),
    [options, q, typing]
  );
  const shown = matches.slice(0, MAX_SHOW);

  const close = () => {
    setOpen(false);
    setTyping(false);
    if (strict) setDraft(value); // ค่าที่พิมพ์ไม่ตรงรายการ → กลับเป็นค่าเดิม
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current?.contains(e.target as Node)) return;
      if (portalRef.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value]);

  // โหมด portal: ยึดตำแหน่งรายการไว้ใต้ช่องกรอก (ที่ล่างไม่พอให้เปิดขึ้นบน)
  useEffect(() => {
    if (!open || !portal) return;
    const measure = () => {
      const el = inputRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = window.innerHeight - r.bottom;
      setAnchor({
        left: r.left,
        width: r.width,
        top: r.bottom + 4,
        bottom: window.innerHeight - r.top + 4,
        up: below < 250 && r.top > 260,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, portal]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const openList = () => {
    navigated.current = false;
    setTyping(false);
    const idx = options.findIndex((o) => norm(o.value) === norm(value));
    setActive(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const pick = (v: string) => {
    onChange(v);
    setDraft(v);
    setOpen(false);
    setTyping(false);
  };

  const dropdownInner = (
    <>
      <ul ref={listRef} role="listbox" className="max-h-60 overflow-y-auto py-1">
        {shown.map((o, i) => {
          const selected = norm(o.value) === norm(value);
          return (
            <li
              key={o.value}
              data-index={i}
              role="option"
              aria-selected={selected}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o.value)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm ${
                i === active ? 'bg-[#EFF6FF]' : ''
              }`}
            >
              <span className={`flex min-w-0 items-center gap-2 ${selected ? 'font-medium text-[#0066B3]' : ''}`}>
                <Check size={14} className={`shrink-0 ${selected ? 'text-[#0066B3]' : 'invisible'}`} />
                <span className="truncate">{o.value}</span>
              </span>
              {o.hint && <span className="shrink-0 text-[11px] text-[#9CA3AF]">{o.hint}</span>}
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-3 py-2 text-xs text-[#9CA3AF]">
            {strict
              ? `ไม่มี "${text.trim()}" ในรายการ — เลือกได้เฉพาะ: ${options.map((o) => o.value).join(', ')}`
              : typing && q
                ? `ค่าใหม่ — ใช้ "${text.trim()}" ได้เลย`
                : emptyText}
          </li>
        )}
      </ul>
      {matches.length > MAX_SHOW && (
        <div className="border-t border-[#E5E7EB] px-3 py-1.5 text-[11px] text-[#9CA3AF]">
          แสดง {MAX_SHOW} จาก {matches.length} รายการ — พิมพ์เพิ่มเพื่อกรอง
        </div>
      )}
    </>
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      if (shown.length === 0) return;
      navigated.current = true;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + shown.length) % shown.length);
    } else if (e.key === 'Enter') {
      if (!open) return;
      e.preventDefault();
      const o = shown[active];
      // strict: Enter เลือกตัวที่ไฮไลต์เสมอ / ปกติ: เฉพาะหลังกดลูกศร
      if (o && (strict || navigated.current)) pick(o.value);
      else close();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      close();
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <input
        id={id}
        ref={inputRef}
        value={text}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        onChange={(e) => {
          if (strict) setDraft(e.target.value);
          else onChange(e.target.value);
          navigated.current = false;
          setTyping(true);
          setActive(0);
          setOpen(true);
        }}
        onFocus={openList}
        onKeyDown={onKeyDown}
        className={
          bare
            ? 'flex h-9 w-full bg-[#EFF6FF]/50 py-1 pl-1 pr-7 text-inherit placeholder:text-[#9CA3AF] focus:bg-[#EFF6FF] focus:outline-none'
            : 'pm-input flex h-9 w-full rounded-md border border-slate-300 bg-white py-1 pl-3 pr-8 text-sm shadow-sm placeholder:text-slate-400'
        }
      />
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (open) close();
          else {
            inputRef.current?.focus();
            openList();
          }
        }}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-[#6B7280] hover:text-[#0066B3]"
        title="เลือกจากรายการ"
      >
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && !portal && (
        <div className="absolute left-0 z-30 mt-1 w-full min-w-[12rem] overflow-hidden rounded-md border border-[#E5E7EB] bg-white shadow-lg">
          {dropdownInner}
        </div>
      )}
      {open && portal && anchor &&
        createPortal(
          <div
            ref={portalRef}
            style={{
              position: 'fixed',
              left: anchor.left,
              width: Math.max(anchor.width, 192),
              maxWidth: 'calc(100vw - 16px)',
              zIndex: 50,
              ...(anchor.up ? { bottom: anchor.bottom } : { top: anchor.top }),
            }}
            className="overflow-hidden rounded-md border border-[#E5E7EB] bg-white shadow-lg"
          >
            {dropdownInner}
          </div>,
          document.body
        )}
    </div>
  );
}
