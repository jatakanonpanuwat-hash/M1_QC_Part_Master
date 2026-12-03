import { Link } from 'react-router';
import { BookOpen, ClipboardList, Clock, Info, ListChecks, Printer, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import logoUrl from '../../assets/minebeamitsumi-logo.png';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { buttonVariants } from '../components/ui/button';

// ความสามารถหลัก 4 กลุ่ม — สรุปจากเมนูจริง (รายละเอียดเต็มอยู่หน้าคู่มือ)
const FEATURES: { icon: ReactNode; title: string; points: string[] }[] = [
  {
    icon: <Clock size={18} />,
    title: 'ติดตามอายุ',
    points: [
      'แดชบอร์ดบอก Part ที่หมดอายุแล้ว และที่ใกล้หมดใน 30 วัน',
      'ทำสำเนาขึ้นตัวใหม่ได้ในคลิกเดียว',
    ],
  },
  {
    icon: <ClipboardList size={18} />,
    title: 'จัดการข้อมูล',
    points: [
      'สร้าง แก้ไข ทำสำเนา ค้นหา กรอง ส่งออก Excel',
      'นำเข้าข้อมูลจากไฟล์ Excel ต้นฉบับ',
    ],
  },
  {
    icon: <Printer size={18} />,
    title: 'พิมพ์เอกสาร',
    points: [
      'ฟอร์ม Part Master (1 หรือ 8 ใบ/หน้า) และใบสรุปรายการ',
      'เก็บประวัติการพิมพ์ และพิมพ์ซ้ำได้',
    ],
  },
  {
    icon: <ShieldCheck size={18} />,
    title: 'ความปลอดภัยของข้อมูล',
    points: [
      'ล็อกอินแยกสิทธิ์ Admin / Editor',
      'ลบแล้วกู้คืนได้ภายใน 30 วัน · Log บันทึกว่าใครทำอะไร',
    ],
  },
];

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex justify-center">
        <img src={logoUrl} alt="MinebeaMitsumi" className="h-20 w-auto max-w-full" />
      </div>

      <Card>
        <CardHeader title="ระบบนี้คืออะไร" icon={<Info size={16} />} />
        <CardContent className="text-sm leading-relaxed">
          <p>
            Part Master คือระบบจัดการใบ Part Master ของงาน Gauge Control
            เก็บข้อมูลทุกกลุ่มไว้ที่เดียวแทนไฟล์ Excel แยกกลุ่ม
            ช่วยติดตามว่า Part ไหนใกล้หมดอายุ และพิมพ์ฟอร์มได้ทันที
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <Card key={f.title}>
            <CardContent className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#EFF6FF] text-[#0066B3]">
                  {f.icon}
                </span>
                {f.title}
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#374151]">
                {f.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="กติกาหลักที่ระบบดูแลให้" icon={<ListChecks size={16} />} />
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
            <li>
              เลข Part <span className="font-mono">G{'{กลุ่ม}'}-{'{รัน}'}</span> (เช่น{' '}
              <span className="font-mono">G1-5</span>, <span className="font-mono">G2-12</span>)
              รันอัตโนมัติแยกตามกลุ่ม
            </li>
            <li>วันหมดอายุ = Start + 180 วัน (เหลือไม่เกิน 30 วัน = ใกล้หมดอายุ)</li>
            <li>Part Name ห้ามซ้ำในกลุ่มเดียวกัน</li>
          </ul>
        </CardContent>
      </Card>

      <div className="flex justify-center">
        <Link to="/manual" className={buttonVariants()}>
          <BookOpen size={16} /> เปิดคู่มือใช้งาน
        </Link>
      </div>

      <p className="text-center text-xs text-[#9CA3AF]">Pastmaster Web v0.0.1</p>
    </div>
  );
}
