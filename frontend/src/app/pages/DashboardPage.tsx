import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ChevronRight, Clock, Copy, Layers } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '../lib/motion';
import { getParts } from '../utils/apiClient';
import type { PartMaster } from '../types/part';
import { Input } from '../components/ui/input';
import { Card, CardHeader } from '../components/ui/card';
import { CountUp } from '../components/CountUp';
import { PageLoader } from '../components/PageLoader';
import { StatusDot } from '../components/StatusDot';
import { daysLeftText } from '../components/PartsTable';

export function DashboardPage() {
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [query, setQuery] = useState('');
  const [expiredQuery, setExpiredQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getParts()
      .then(setParts)
      .catch((err) => setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => {
    return {
      total: parts.length,
      active: parts.filter((p) => p.status === 'Active').length,
      expiring: parts.filter((p) => p.status === 'Expiring').length,
      expired: parts.filter((p) => p.status === 'Expired').length,
    };
  }, [parts]);

  // จำนวนแยกตามกลุ่ม (เรียงตามเลขกลุ่ม)
  const byGroup = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of parts) counts.set(p.group_no, (counts.get(p.group_no) || 0) + 1);
    return [...counts.entries()]
      .map(([group_no, count]) => ({ group_no, count }))
      .sort((a, b) => parseInt(a.group_no.slice(1), 10) - parseInt(b.group_no.slice(1), 10));
  }, [parts]);

  // ตัวใกล้หมดอายุใน 30 วัน เรียงตามวันหมดอายุ + กรองด้วยช่องค้นหา
  const expiringList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts
      .filter((p) => p.status === 'Expiring')
      .filter((p) => !q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q))
      .sort((a, b) => a.expire_date.localeCompare(b.expire_date));
  }, [parts, query]);

  // ตัวหมดอายุแล้ว — ค้างนานสุดขึ้นก่อน + กรองด้วยช่องค้นหา
  const expiredList = useMemo(() => {
    const q = expiredQuery.trim().toLowerCase();
    return parts
      .filter((p) => p.status === 'Expired')
      .filter((p) => !q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q))
      .sort((a, b) => a.expire_date.localeCompare(b.expire_date));
  }, [parts, expiredQuery]);

  if (loading) return <PageLoader variant="dashboard" />;
  if (error) {
    return (
      <p className="text-sm text-[#DC2626]">
        {error} — ตรวจว่า backend รันอยู่ที่ port 5000 แล้ว
      </p>
    );
  }

  const cells = [
    { label: 'Part ทั้งหมด', value: stats.total, color: 'text-[#111111]', bar: 'bg-[#111111]' },
    { label: 'Active', value: stats.active, color: 'text-[#0066B3]', bar: 'bg-[#0066B3]' },
    { label: 'ใกล้หมดอายุ (≤30 วัน)', value: stats.expiring, color: 'text-[#D97706]', bar: 'bg-[#D97706]' },
    { label: 'หมดอายุแล้ว', value: stats.expired, color: 'text-[#DC2626]', bar: 'bg-[#DC2626]' },
  ];
  const maxGroup = Math.max(1, ...byGroup.map((g) => g.count));

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
      {/* แถวสถิติ 4 การ์ด — ไล่กันเข้ามาทีละใบ + ตัวเลขนับขึ้น */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cells.map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: DURATION.slow, ease: EASE_OUT }}
          >
            <Card className="relative overflow-hidden px-5 py-4">
              <span className={`absolute inset-x-0 top-0 h-0.5 ${c.bar}`} />
              <div className={`text-3xl font-bold ${c.color}`}>
                <CountUp value={c.value} />
              </div>
              <div className="mt-1 text-xs text-[#6B7280]">{c.label}</div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* หมดอายุแล้ว — งานด่วนสุด กดทำสำเนาเพื่อขึ้นตัวใหม่ได้ทันที */}
      <Card>
        <CardHeader
          icon={<AlertTriangle size={16} />}
          title={`หมดอายุแล้ว (${expiredList.length})`}
          actions={
            <Input
              value={expiredQuery}
              onChange={(e) => setExpiredQuery(e.target.value)}
              placeholder="ค้นหา Part No / Part Name"
              className="h-8 w-56"
            />
          }
        />
        {expiredList.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-[#6B7280]">ไม่มี Part ที่หมดอายุ</p>
        ) : (
          <ul className="max-h-[24rem] divide-y divide-[#E5E7EB] overflow-y-auto">
            {expiredList.map((p) => (
              <li key={p.part_no} className="flex items-center gap-2 px-4 py-2.5 hover:bg-[#F9FAFB]">
                <Link
                  to={`/parts/${encodeURIComponent(p.part_no)}`}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="w-16 shrink-0 font-mono text-sm">{p.part_no}</span>
                    <span className="truncate text-sm">{p.part_name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="hidden sm:inline">
                      <StatusDot status={p.status} />
                    </span>
                    <span className="rounded-full border border-[#DC2626] px-2.5 py-0.5 text-xs text-[#DC2626]">
                      {daysLeftText(p.days_left)}
                    </span>
                    <ChevronRight size={16} className="text-[#9CA3AF]" />
                  </span>
                </Link>
                <Link
                  to={`/parts/new?copy=${encodeURIComponent(p.part_no)}`}
                  title={`ทำสำเนา ${p.part_no} เป็นตัวใหม่`}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-[#0066B3] px-2.5 py-1.5 text-xs font-medium text-[#0066B3] hover:bg-[#EFF6FF]"
                >
                  <Copy size={14} />
                  <span className="hidden sm:inline">ทำสำเนา</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ใกล้หมดอายุ — 2 ใน 3 ของความกว้าง */}
        <Card className="lg:col-span-2">
          <CardHeader
            icon={<Clock size={16} />}
            title={`ใกล้หมดอายุใน 30 วัน (${expiringList.length})`}
            actions={
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหา Part No / Part Name"
                className="h-8 w-56"
              />
            }
          />
          {expiringList.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-[#6B7280]">ไม่มี Part ที่ใกล้หมดอายุ</p>
          ) : (
            <ul className="max-h-[32rem] divide-y divide-[#E5E7EB] overflow-y-auto">
              {expiringList.map((p) => (
                <li key={p.part_no}>
                  <Link
                    to={`/parts/${encodeURIComponent(p.part_no)}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F9FAFB]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="w-16 shrink-0 font-mono text-sm">{p.part_no}</span>
                      <span className="truncate text-sm">{p.part_name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="hidden sm:inline">
                        <StatusDot status={p.status} />
                      </span>
                      <span className="rounded-full border border-[#D97706] px-2.5 py-0.5 text-xs text-[#D97706]">
                        เหลือ {p.days_left} วัน
                      </span>
                      <ChevronRight size={16} className="text-[#9CA3AF]" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* จำนวนแยกตามกลุ่ม — กดเพื่อดูรายการกลุ่มนั้น */}
        <Card>
          <CardHeader icon={<Layers size={16} />} title={`แยกตามกลุ่ม (${byGroup.length})`} />
          {byGroup.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-[#6B7280]">ยังไม่มีข้อมูล</p>
          ) : (
            <ul className="max-h-[32rem] space-y-1 overflow-y-auto p-2">
              {byGroup.map((g) => (
                <li key={g.group_no}>
                  <Link
                    to={`/parts?group=${encodeURIComponent(g.group_no)}`}
                    className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-[#EFF6FF]"
                  >
                    <span className="w-10 shrink-0 font-mono text-xs group-hover:text-[#0066B3]">{g.group_no}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F3F4F6]">
                      <motion.span
                        className="block h-full rounded-full bg-[#0066B3]"
                        initial={{ width: 0 }}
                        animate={{ width: `${(g.count / maxGroup) * 100}%` }}
                        transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.15 }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right font-mono text-xs text-[#6B7280]">{g.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      </div>
    </MotionConfig>
  );
}
