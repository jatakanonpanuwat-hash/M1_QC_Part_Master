import { FolderOpen } from 'lucide-react';
import logoUrl from '../../assets/minebeamitsumi-logo.png';
import team1Url from '../../assets/team-p8.jpg';
import team2Url from '../../assets/team-p3.jpg';
import team3Url from '../../assets/team-p11.jpg';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import Folder from '../components/Folder';

// รูปทีมในแฟ้ม (แฟ้มจุได้สูงสุด 6 ชิ้น)
const TEAM = [
  { image: team1Url, title: 'สมาชิกในทีมคนที่ 1' },
  { image: team2Url, title: 'สมาชิกในทีมคนที่ 2' },
  { image: team3Url, title: 'สมาชิกในทีมคนที่ 3' },
];

export function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* ฮีโร่ — โลโก้คู่คำอธิบาย */}
      <Card>
        <CardContent className="flex flex-col items-center gap-6 p-6 sm:flex-row">
          <img src={logoUrl} alt="MinebeaMitsumi" className="h-20 w-auto max-w-full shrink-0 sm:h-24" />
          <div>
            <h2 className="text-xl font-bold">Part Master</h2>
            <p className="mt-1 text-sm leading-relaxed">
              ระบบจัดการใบ Part Master ของงาน Gauge Control
              เก็บข้อมูลทุกกลุ่มไว้ที่เดียวแทนไฟล์ Excel แยกกลุ่ม
              ช่วยติดตามว่า Part ไหนใกล้หมดอายุ และพิมพ์ฟอร์มได้ทันที
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ทีมงาน */}
      <Card>
        <CardHeader title="ทีมพัฒนา" icon={<FolderOpen size={16} />} />
        <CardContent className="flex flex-col items-center gap-1 py-2">
          <p className="text-xs text-[#6B7280]">กดเพื่อเปิดแฟ้ม แล้วกดรูปเพื่อขยายดู</p>
          <Folder
            label="ทีมพัฒนา"
            color="#0066B3"
            theme="light"
            items={TEAM.map((t) => ({ image: t.image, title: t.title, alt: t.title }))}
          />
        </CardContent>
      </Card>

      <p className="text-center text-xs text-[#9CA3AF]">Pastmaster Web v0.0.1</p>
    </div>
  );
}
