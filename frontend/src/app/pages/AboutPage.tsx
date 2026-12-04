import { Users } from 'lucide-react';
import logoUrl from '../../assets/minebeamitsumi-logo.png';
import team1Url from '../../assets/team-p8.jpg';
import team2Url from '../../assets/team-p3.jpg';
import team3Url from '../../assets/team-p11.jpg';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import FlipCard from '../components/FlipCard';

// รูปทีมในแฟ้ม (แฟ้มจุได้สูงสุด 6 ชิ้น)
const TEAM = [
  { image: team2Url, title: 'MR. KORN TAWONPHON', sub: 'LE355 · PRODUCTION ENGINEER' },
  { image: team3Url, title: 'MISS KETAPAT TUSNGAM', sub: 'LE500 · PRODUCTION ENGINEER' },
  { image: team1Url, title: 'MR. PANUWAT JATAKANON', sub: '931K8 · PRODUCTION ENGINEER' },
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
        <CardHeader title="ทีมพัฒนา" icon={<Users size={16} />} />
        <CardContent className="flex flex-col items-center gap-3 py-4">
          <p className="text-xs text-[#6B7280]">กดที่การ์ดเพื่อพลิกดูรูป</p>
          <div className="flex flex-wrap justify-center gap-5">
            {TEAM.map((t) => (
              <FlipCard
                key={t.title}
                front={
                  <div className="flex h-full flex-col items-center justify-center gap-1 p-6 text-center">
                    <p className="text-base font-semibold">{t.title}</p>
                    <p className="text-xs opacity-70">{t.sub}</p>
                  </div>
                }
                back={
                  <img
                    src={t.image}
                    alt={t.title}
                    draggable={false}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                }
                width={240}
                height={320}
                radius={16}
                background="#0066B3"
                color="#ffffff"
                ariaLabel={t.title}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-[#9CA3AF]">Pastmaster Web v0.0.1</p>
    </div>
  );
}
