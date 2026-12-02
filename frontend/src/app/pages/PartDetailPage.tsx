import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deletePart, getLogs, getPart } from '../utils/apiClient';
import type { LogEntry, PartMaster } from '../types/part';
import { formatDateThai } from '../lib/dates';
import { ArrowLeft, Copy, History, Info, Pencil, Printer, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardHeader } from '../components/ui/card';
import { StatusDot } from '../components/StatusDot';
import { PartSheet } from '../components/PartSheet';
import { Confirm } from '../components/Confirm';
import { AdminSecretField, useAdminSecret } from '../components/AdminSecret';
import { toast } from '../components/Toast';
import { daysLeftText } from '../components/PartsTable';

const ACTION_LABEL: Record<string, string> = {
  created: 'สร้าง',
  updated: 'แก้ไข',
  deleted: 'ลบ',
};

export function PartDetailPage() {
  const { partNo } = useParams();
  const navigate = useNavigate();
  const [part, setPart] = useState<PartMaster | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [secret, adminRequired, setSecret] = useAdminSecret();

  useEffect(() => {
    if (!partNo) return;
    Promise.all([getPart(partNo), getLogs(50, partNo)])
      .then(([p, l]) => {
        setPart(p);
        setLogs(l);
      })
      .catch(() => setError('ไม่พบ Part นี้'))
      .finally(() => setLoading(false));
  }, [partNo]);

  const onDelete = async () => {
    if (!part) return;
    setDeleting(true);
    try {
      await deletePart(part.part_no, secret);
      toast(`ย้าย ${part.part_no} ลงถังขยะแล้ว`);
      navigate('/parts');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ลบไม่ได้');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) return <p className="text-sm text-[#6B7280]">กำลังโหลด…</p>;
  if (error || !part) return <p className="text-sm text-[#DC2626]">{error || 'ไม่พบ Part นี้'}</p>;

  const info: [string, string][] = [
    ['กลุ่ม', part.group_no],
    ['M/C', part.machine],
    ['Process', part.process],
    ['Start date', formatDateThai(part.start_date)],
    ['Expire date', formatDateThai(part.expire_date)],
    ['เหลืออีก', daysLeftText(part.days_left)],
    ['Operator', part.operator_name || '-'],
    ['Check by', part.check_by || '-'],
  ];

  return (
    <div className="space-y-5">
      {/* หัว + ปุ่ม (อยู่นอกกระดาษ) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to="/parts" className="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#0066B3]">
            <ArrowLeft size={14} /> รายการ Part Master
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h2 className="font-mono text-2xl font-bold">{part.part_no}</h2>
            <StatusDot status={part.status} />
          </div>
          <p className="truncate text-sm text-[#6B7280]">{part.part_name}</p>
        </div>
        <div className="flex gap-2">
          <Link
            to={`/print?tab=forms&select=${encodeURIComponent(part.part_no)}&layout=single`}
          >
            <Button size="sm" variant="secondary">
              <Printer size={14} /> พิมพ์ใบเดียว
            </Button>
          </Link>
          <Link to={`/parts/${encodeURIComponent(part.part_no)}/edit`}>
            <Button size="sm">
              <Pencil size={14} /> แก้ไข
            </Button>
          </Link>
          <Link to={`/parts/new?copy=${encodeURIComponent(part.part_no)}`}>
            <Button size="sm" variant="secondary">
              <Copy size={14} /> ทำสำเนา
            </Button>
          </Link>
          <Button size="sm" variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> ลบ
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
        {/* ฟอร์มกระดาษ SP-QC-295B — ล็อกความกว้างเท่ากระดาษจริง ไม่ยืดตามจอ */}
        <div className="overflow-x-auto">
          <div className="mx-auto w-full max-w-[50rem] min-w-[32rem]">
            <PartSheet part={part} />
          </div>
        </div>

        <div className="space-y-6 lg:sticky lg:top-20">
          {/* ข้อมูลสรุป */}
          <Card>
            <CardHeader icon={<Info size={16} />} title="ข้อมูล Part" />
            {/* ตารางเส้นกรอบเต็ม — คอลัมน์หัวข้อพื้นเทาแบบฟอร์มกระดาษ */}
            <div className="p-4">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {info.map(([k, v]) => (
                    <tr key={k}>
                      <th
                        scope="row"
                        className="w-32 border border-[#D1D5DB] bg-[#F3F4F6] px-3 py-2 text-left font-medium text-[#374151]"
                      >
                        {k}
                      </th>
                      <td className="border border-[#D1D5DB] px-3 py-2">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* รายการ Spec — ดูฉบับเต็มได้ที่ฟอร์มกระดาษด้านซ้าย */}
            {part.items.length > 0 && (
              <div className="border-t border-[#E5E7EB] p-4">
                <div className="pb-2 text-xs font-medium text-[#6B7280]">
                  Spec ({part.items.length} จุดวัด)
                </div>
                <div className="max-h-48 overflow-y-auto">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="whitespace-nowrap border border-[#D1D5DB] bg-[#F3F4F6] px-3 py-1.5 text-left font-medium text-[#374151]"
                        >
                          Item
                        </th>
                        <th
                          scope="col"
                          className="border border-[#D1D5DB] bg-[#F3F4F6] px-3 py-1.5 text-left font-medium text-[#374151]"
                        >
                          Spec
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {part.items.map((it, i) => (
                        <tr key={i}>
                          <td className="whitespace-nowrap border border-[#D1D5DB] px-3 py-1.5 font-mono">
                            {it.item_no}
                          </td>
                          <td className="break-words border border-[#D1D5DB] px-3 py-1.5">{it.spec_text}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>

          <AdminSecretField secret={secret} required={adminRequired} onChange={setSecret} />

          {/* ประวัติว่าใครแก้เมื่อไหร่ */}
          <Card>
            <CardHeader icon={<History size={16} />} title="ประวัติ" />
            {logs.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-[#6B7280]">ยังไม่มีประวัติ</p>
            ) : (
              <ul className="max-h-80 divide-y divide-[#E5E7EB] overflow-y-auto text-sm">
                {logs.map((l) => (
                  <li key={l.id} className="px-4 py-2">
                    <div className="truncate">{l.details || ACTION_LABEL[l.action] || l.action}</div>
                    <div className="text-xs text-[#6B7280]">
                      {l.employee_name || '-'} · {new Date(l.timestamp).toLocaleString('th-TH')}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {confirmDelete && (
        <Confirm
          title={`ลบ ${part.part_no}?`}
          message={`${part.part_name} จะย้ายไปถังขยะ กู้คืนได้ภายหลัง`}
          confirmLabel="ลบ"
          busy={deleting}
          onConfirm={onDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
