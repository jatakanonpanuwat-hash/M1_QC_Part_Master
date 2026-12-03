import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, ChevronDown } from 'lucide-react';

export interface PartNameSource {
  part_no: string;
  group_no: string;
  part_name: string;
}

interface NameOption {
  name: string;
  groups: string[]; // กลุ่มที่มีชื่อนี้อยู่แล้ว
  takenBy: string | null; // เลข Part ที่ใช้ชื่อนี้ในกลุ่มปัจจุบัน (ซ้ำไม่ได้)
}

const MAX_SHOW = 50;
const norm = (s: string) => s.trim().toLowerCase();

// ช่อง Part Name — เลือกจากชื่อที่เคยใช้ (ทุกกลุ่ม) หรือพิมพ์ชื่อใหม่ได้
// กฎเดียวกับ backend (partNameTaken): ชื่อซ้ำในกลุ่มเดียวกันไม่ได้ (ไม่สนตัวพิมพ์เล็ก-ใหญ่/ช่องว่างหัวท้าย)
// portal = วาดรายการลอยเหนือหน้าเว็บ (ใช้บนกระดาษที่มีสกรอลล์ — dropdown ปกติจะโดนตัด)
// bare = ช่องพื้นฟ้าอ่อนบนกระดาษ (เห็นว่ากรอกได้ — ชื่อซ้ำจะขึ้นตัวแดงแทนข้อความเตือน)
export function PartNameCombobox({
  value,
  onChange,
  parts,
  group,
  excludePartNo,
  placeholder,
  portal = false,
  bare = false,
}: {
  value: string;
  onChange: (v: string) => void;
  parts: PartNameSource[];
  group: string;
  excludePartNo?: string; // หน้าแก้ไข: ไม่นับตัวเอง
  placeholder?: string;
  portal?: boolean;
  bare?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(0);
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
  const navigated = useRef(false); // Enter เลือกได้เฉพาะหลังกดลูกศร (กันทับชื่อใหม่ที่พิมพ์)

  const g = group.trim().toUpperCase();
  const ex = (excludePartNo || '').toUpperCase();

  // รวมชื่อไม่ซ้ำ (ไม่สนตัวพิมพ์) พร้อมกลุ่มที่ใช้อยู่
  const allOptions = useMemo<NameOption[]>(() => {
    const map = new Map<string, NameOption>();
    for (const p of parts) {
      if (p.part_no.toUpperCase() === ex) continue;
      const key = norm(p.part_name);
      if (!key) continue;
      let o = map.get(key);
      if (!o) {
        o = { name: p.part_name.trim(), groups: [], takenBy: null };
        map.set(key, o);
      }
      if (!o.groups.includes(p.group_no)) o.groups.push(p.group_no);
      if (p.group_no.toUpperCase() === g) o.takenBy = p.part_no;
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [parts, g, ex]);

  const q = norm(value);
  const options = useMemo(() => {
    const list = typing && q ? allOptions.filter((o) => norm(o.name).includes(q)) : allOptions;
    return list.slice(0, MAX_SHOW);
  }, [allOptions, q, typing]);
  const matchCount = typing && q ? allOptions.filter((o) => norm(o.name).includes(q)).length : allOptions.length;

  // ชื่อที่พิมพ์อยู่ซ้ำกับ Part อื่นในกลุ่มนี้หรือไม่
  const duplicate = q ? allOptions.find((o) => norm(o.name) === q && o.takenBy) : undefined;

  const firstPickable = (list: NameOption[]) => Math.max(0, list.findIndex((o) => !o.takenBy));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current?.contains(e.target as Node)) return;
      if (portalRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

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
    setActive(firstPickable(allOptions));
    setOpen(true);
  };

  const pick = (o: NameOption) => {
    if (o.takenBy) return;
    onChange(o.name);
    setOpen(false);
    setTyping(false);
  };

  // เลื่อนข้ามตัวที่เลือกไม่ได้
  const move = (step: number) => {
    if (options.length === 0) return;
    let i = active;
    for (let n = 0; n < options.length; n++) {
      i = (i + step + options.length) % options.length;
      if (!options[i].takenBy) break;
    }
    setActive(i);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      navigated.current = true;
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      if (open) {
        e.preventDefault();
        const o = options[active];
        if (o && !o.takenBy && navigated.current) pick(o);
        else setOpen(false);
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  const dropdownInner = (
    <>
      <div className="border-b border-[#E5E7EB] px-3 py-1.5 text-[11px] text-[#9CA3AF]">
        {typing && q ? `ตรงกับ "${value.trim()}" ${matchCount} ชื่อ` : `ชื่อที่เคยใช้ ${allOptions.length} ชื่อ`}
        {matchCount > MAX_SHOW && ` · แสดง ${MAX_SHOW} ชื่อแรก พิมพ์เพิ่มเพื่อกรอง`}
      </div>
      <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto py-1">
        {options.map((o, i) => (
          <li
            key={o.name}
            data-index={i}
            role="option"
            aria-disabled={!!o.takenBy}
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => !o.takenBy && setActive(i)}
            onClick={() => pick(o)}
            className={`flex items-center justify-between gap-3 px-3 py-1.5 text-sm ${
              o.takenBy ? 'cursor-not-allowed text-[#9CA3AF]' : 'cursor-pointer'
            } ${i === active && !o.takenBy ? 'bg-[#EFF6FF]' : ''}`}
          >
            <span className="truncate">{o.name}</span>
            {o.takenBy ? (
              <span className="flex shrink-0 items-center gap-1 text-[11px]">
                <Ban size={12} /> ใช้แล้วใน {o.takenBy}
              </span>
            ) : (
              <span className="shrink-0 font-mono text-[11px] text-[#9CA3AF]">{o.groups.join(', ')}</span>
            )}
          </li>
        ))}
        {options.length === 0 && (
          <li className="px-3 py-2 text-xs text-[#0066B3]">ชื่อใหม่ — ใช้ "{value.trim()}" ได้เลย</li>
        )}
      </ul>
    </>
  );

  const showList = open && (options.length > 0 || (typing && q));

  return (
    <div ref={boxRef} className="relative">
      <input
        ref={inputRef}
        value={value}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          navigated.current = false;
          setTyping(true);
          const qq = norm(e.target.value);
          const list = qq ? allOptions.filter((o) => norm(o.name).includes(qq)) : allOptions;
          setActive(firstPickable(list));
          setOpen(true);
        }}
        onFocus={openList}
        onKeyDown={onKeyDown}
        title={bare && duplicate ? `ชื่อนี้มีในกลุ่ม ${g} แล้ว (${duplicate.takenBy})` : undefined}
        className={
          bare
            ? `flex h-9 w-full bg-[#EFF6FF]/50 py-1 pl-1 pr-7 placeholder:text-[#9CA3AF] focus:bg-[#EFF6FF] focus:outline-none ${
                duplicate ? 'text-[#DC2626]' : 'text-inherit'
              }`
            : `pm-input flex h-9 w-full rounded-md border bg-white py-1 pl-3 pr-8 text-sm shadow-sm placeholder:text-slate-400 ${
                duplicate ? 'border-[#DC2626]' : 'border-slate-300'
              }`
        }
      />
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (open) setOpen(false);
          else {
            inputRef.current?.focus();
            openList();
          }
        }}
        className="absolute right-0 top-0 flex h-9 w-8 items-center justify-center text-[#6B7280] hover:text-[#0066B3]"
        title="เลือกจากชื่อที่เคยใช้"
      >
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {duplicate && !bare && (
        <p className="mt-1 text-xs text-[#DC2626]">
          ชื่อนี้มีอยู่ในกลุ่ม {g} แล้ว ({duplicate.takenBy}) — ใช้ชื่อซ้ำในกลุ่มเดียวกันไม่ได้
        </p>
      )}

      {showList && !portal && (
        <div className="absolute left-0 z-30 mt-1 w-full overflow-hidden rounded-md border border-[#E5E7EB] bg-white shadow-lg">
          {dropdownInner}
        </div>
      )}
      {showList && portal && anchor &&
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
