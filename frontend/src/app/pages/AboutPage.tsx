import logoUrl from '../../assets/minebeamitsumi-logo.png';
import { Card, CardContent, CardHeader } from '../components/ui/card';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex justify-center">
        <img src={logoUrl} alt="MinebeaMitsumi" className="h-20 w-auto max-w-full" />
      </div>

      <Card>
        <CardHeader title="ระบบนี้ทำอะไร" />
        <CardContent className="space-y-3 text-sm leading-relaxed">
          <p>
            Part Master คือฟอร์มใบเดียวต่อ 1 Part ใช้เลข{' '}
            <span className="font-mono">G{'{กลุ่ม}'}-{'{รัน}'}</span> (เช่น{' '}
            <span className="font-mono">G1-5</span>, <span className="font-mono">G2-12</span>)
            รันอัตโนมัติแยกตามกลุ่ม วันหมดอายุคำนวณจาก Start + 180 วัน
            รายการและแดชบอร์ดอัปเดตเองทันที
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>แดชบอร์ด — สรุปจำนวน แยกสถานะ และรายการใกล้/เกินหมดอายุ</li>
            <li>รายการ Part Master — ค้นหา กรองตามกลุ่ม สร้าง แก้ไข ทำสำเนา</li>
            <li>พิมพ์ — พิมพ์ฟอร์มใบตรวจตามแบบเดิม</li>
            <li>นำเข้า — อัปโหลดไฟล์ Excel หลายไฟล์พร้อมกัน</li>
          </ul>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-[#9CA3AF]">Pastmaster Web v0.0.1</p>
    </div>
  );
}
