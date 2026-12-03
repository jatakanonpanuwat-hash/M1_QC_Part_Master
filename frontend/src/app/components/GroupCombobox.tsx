import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { PartGroup } from '../types/part';

// ช่องเลือกกลุ่ม — กดลูกศรเลือกจากรายการ หรือพิมพ์เองได้ (พิมพ์กลุ่มใหม่ก็ได้)
export function GroupCombobox({
  value,
  groups,
  onChange,
  readOnly = false,
  placeholder = 'G1',
}: {
  value: string;
  groups: PartGroup[];
  onChange: (v: string) => void;
  readOnly?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false); // กรองตามที่พิมพ์เฉพาะตอนกำลังพิมพ์
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const q = value.trim().toUpperCase();
  const options = useMemo(
    () => (typing && q ? groups.filter((g) => g.group_no.toUpperCase().includes(q)) : groups),
    [groups, q, typing]
  );
  const isNew = /^G\d+$/.test(q) && !groups.some((g) => g.group_no.toUpperCase() === q);

  // คลิกนอกกล่อง → ปิด
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // เปิดแล้วเลื่อนไปที่ตัวที่ไฮไลต์
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const openList = () => {
    if (readOnly) return;
    setTyping(false);
    const idx = groups.findIndex((g) => g.group_no.toUpperCase() === q);
    setActive(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const pick = (g: string) => {
    onChange(g);
    setOpen(false);
    setTyping(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (readOnly) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      if (options.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + options.length) % options.length);
    } else if (e.key === 'Enter') {
      if (open && options[active]) {
        e.preventDefault();
        pick(options[active].group_no);
      } else if (open) {
        e.preventDefault();
        setOpen(false);
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <input
        ref={inputRef}
        value={value}
        readOnly={readOnly}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        onChange={(e) => {
          const v = e.target.value;
          // พิมพ์เลขล้วน → เติม G ให้เอง (1 → G1)
          onChange(/^\d+$/.test(v.trim()) ? `G${v.trim()}` : v);
          setTyping(true);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => !readOnly && openList()}
        onKeyDown={onKeyDown}
        className={`pm-input flex h-9 w-full rounded-md border border-slate-300 py-1 pl-3 pr-8 font-mono text-sm uppercase shadow-sm placeholder:text-slate-400 ${
          readOnly ? 'bg-slate-50' : 'bg-white'
        }`}
      />
      {!readOnly && (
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
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-[#6B7280] hover:text-[#0066B3]"
          title="เลือกกลุ่ม"
        >
          <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}

      {open && (
        <div className="absolute left-0 z-30 mt-1 w-full min-w-[11rem] overflow-hidden rounded-md border border-[#E5E7EB] bg-white shadow-lg">
          <ul ref={listRef} role="listbox" className="max-h-60 overflow-y-auto py-1">
            {options.map((g, i) => {
              const selected = g.group_no.toUpperCase() === q;
              return (
                <li
                  key={g.group_no}
                  data-index={i}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(g.group_no)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-sm ${
                    i === active ? 'bg-[#EFF6FF]' : ''
                  }`}
                >
                  <span className={`flex items-center gap-2 font-mono ${selected ? 'font-semibold text-[#0066B3]' : ''}`}>
                    <Check size={14} className={selected ? 'text-[#0066B3]' : 'invisible'} />
                    {g.group_no}
                  </span>
                  <span className="text-xs text-[#9CA3AF]">{g.count} Part</span>
                </li>
              );
            })}
            {options.length === 0 && !isNew && (
              <li className="px-3 py-2 text-xs text-[#9CA3AF]">ไม่พบกลุ่ม — พิมพ์รูปแบบ G ตามด้วยเลข เช่น G5</li>
            )}
          </ul>
          {isNew && (
            <div className="flex items-center gap-1.5 border-t border-[#E5E7EB] px-3 py-2 text-xs text-[#0066B3]">
              <Plus size={14} /> กลุ่มใหม่ <span className="font-mono font-semibold">{q}</span> — จะเริ่มรันเลขที่ 1
            </div>
          )}
        </div>
      )}
    </div>
  );
}
