// ฟอร์มกระดาษสำหรับพิมพ์ — ใช้ PartSheet เดิม (SP-QC-295B)
// 8 ใบต่อ 1 หน้า (A4 แนวนอน 4x2 แบบชีท 1-8) หรือ 1 ใบเต็มแผ่น (A4 แนวตั้ง)
import type { PartMaster } from '../../types/part';
import { PartSheet } from '../PartSheet';

export type PrintFormsLayout = '8up' | 'single';

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function PrintFormsDoc({ parts, layout = '8up' }: { parts: PartMaster[]; layout?: PrintFormsLayout }) {
  if (layout === 'single') {
    return (
      <div className="pm-print-doc">
        {parts.map((p) => (
          <section key={p.part_no} className="pm-print-page pm-pf1-page">
            <PartSheet part={p} />
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="pm-print-doc">
      {chunk(parts, 8).map((page, i) => (
        <section key={i} className="pm-print-page pm-pf8-page">
          <div className="pm-pf8-grid">
            {page.map((p) => (
              <div key={p.part_no} className="pm-pf8-cell">
                <div className="pm-pf8-scale">
                  <PartSheet part={p} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
