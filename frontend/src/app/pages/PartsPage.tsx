import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { FileSpreadsheet, Plus, Search } from 'lucide-react';
import { exportUrl, getGroups, getParts } from '../utils/apiClient';
import type { PartGroup, PartMaster, PartStatus } from '../types/part';
import { comparePartNo } from '../lib/dates';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { PartsTable } from '../components/PartsTable';
import { PartsPageSkeleton } from '../components/PartsPageSkeleton';
import { Card } from '../components/ui/card';

type StatusFilter = 'all' | PartStatus;
type ProcessFilter = 'all' | 'Sorting 100%' | 'Inspection';
type SortKey = 'expire' | 'part';

export function PartsPage() {
  const [searchParams] = useSearchParams();
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [groups, setGroups] = useState<PartGroup[]>([]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(searchParams.get('group') || 'all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [process, setProcess] = useState<ProcessFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('expire');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getParts(), getGroups()])
      .then(([p, g]) => {
        setParts(p);
        setGroups(g);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = parts.filter(
      (p) =>
        (!q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q)) &&
        (group === 'all' || p.group_no === group) &&
        (status === 'all' || p.status === status) &&
        (process === 'all' || p.process === process)
    );
    list.sort((a, b) =>
      sortKey === 'expire'
        ? a.expire_date.localeCompare(b.expire_date)
        : comparePartNo(a.part_no, b.part_no)
    );
    return list;
  }, [parts, query, group, status, process, sortKey]);

  const selectClass =
    'pm-input h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

  if (loading) return <PartsPageSkeleton />;
  if (error) {
    return (
      <p className="text-sm text-[#DC2626]">
        {error} — ตรวจว่า backend รันอยู่ที่ port 5000 แล้ว
      </p>
    );
  }

  return (
    <Card>
      {/* หัว: จำนวน + ปุ่ม */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <h2 className="text-sm font-semibold">
          ทั้งหมด <span className="text-[#0066B3]">{filtered.length}</span>
          <span className="font-normal text-[#6B7280]"> / {parts.length} รายการ</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <a href={exportUrl('xlsx', group)} download>
            <Button variant="outline" size="sm">
              <FileSpreadsheet size={14} /> Excel
            </Button>
          </a>
          <Link to={group === 'all' ? '/parts/new' : `/parts/new?group=${encodeURIComponent(group)}`}>
            <Button size="sm">
              <Plus size={14} /> สร้าง Part ใหม่
            </Button>
          </Link>
        </div>
      </div>

      {/* ค้นหา + กรอง + เรียง */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
        <div className="relative w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหา Part No / Part Name"
            className="pl-8"
          />
        </div>
        <select value={group} onChange={(e) => setGroup(e.target.value)} className={selectClass}>
          <option value="all">กลุ่ม: ทั้งหมด</option>
          {groups.map((g) => (
            <option key={g.group_no} value={g.group_no}>
              {g.group_no} ({g.count})
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={selectClass}>
          <option value="all">สถานะ: ทั้งหมด</option>
          <option value="Active">Active</option>
          <option value="Expiring">ใกล้หมดอายุ</option>
          <option value="Expired">หมดอายุแล้ว</option>
        </select>
        <select value={process} onChange={(e) => setProcess(e.target.value as ProcessFilter)} className={selectClass}>
          <option value="all">Process: ทั้งหมด</option>
          <option value="Sorting 100%">Sorting 100%</option>
          <option value="Inspection">Inspection</option>
        </select>
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className={`${selectClass} sm:ml-auto`}>
          <option value="expire">เรียงตาม: Expire</option>
          <option value="part">เรียงตาม: Part No</option>
        </select>
      </div>

      <PartsTable parts={filtered} />
    </Card>
  );
}
