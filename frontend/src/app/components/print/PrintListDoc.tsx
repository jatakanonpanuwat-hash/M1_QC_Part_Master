// ใบสรุปรายการสำหรับพิมพ์ — เลย์เอาต์เดียวกับชีท G1(1-60) : หน้าละ 60 รายการ (ซ้าย 30 ขวา 30)
import type { PartMaster } from '../../types/part';
import { formatDateThai } from '../../lib/dates';

const PER_PAGE = 60;
const PER_COL = 30;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function rowClass(p: PartMaster): string {
  if (p.status === 'Expired') return 'pm-pl-expired';
  if (p.status === 'Expiring') return 'pm-pl-expiring';
  return '';
}

function ListTable({ rows }: { rows: PartMaster[] }) {
  return (
    <table className="pm-pl-table">
      <colgroup>
        <col className="c-no" />
        <col className="c-name" />
        <col className="c-date" />
        <col className="c-date" />
        <col className="c-person" />
        <col className="c-person" />
      </colgroup>
      <thead>
        <tr>
          <th>No.</th>
          <th>Part Name</th>
          <th>Start</th>
          <th>Expire</th>
          <th>Operator</th>
          <th>Check by</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.part_no} className={rowClass(p)}>
            <td className="c-no">{p.part_no}</td>
            <td className="c-name">{p.part_name.trim()}</td>
            <td className="c-date">{formatDateThai(p.start_date)}</td>
            <td className="c-date">{formatDateThai(p.expire_date)}</td>
            <td className="c-person">{p.operator_name.trim() || '-'}</td>
            <td className="c-person">{p.check_by.trim() || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PrintListDoc({
  parts,
  groupLabel,
  printDate,
}: {
  parts: PartMaster[];
  groupLabel: string;
  printDate: string; // DD/MM/YYYY
}) {
  const pages = chunk(parts, PER_PAGE);
  return (
    <div className="pm-print-doc">
      {pages.map((page, i) => {
        const right = page.slice(PER_COL);
        return (
          <section key={i} className="pm-print-page pm-pl-page">
            <div className="pm-pl-head">
              <div className="pm-pl-title">LIST PART MASTER FOR GROUP {groupLabel}</div>
              <div className="pm-pl-meta">
                วันที่พิมพ์ {printDate} · หน้า {i + 1}/{pages.length}
              </div>
            </div>
            <div className="pm-pl-legend">ช่อง Expire ตัวหนา = เหลือไม่เกิน 30 วัน · ตัวหนาขีดเส้นใต้ = หมดอายุแล้ว</div>
            <div className="pm-pl-cols">
              <ListTable rows={page.slice(0, PER_COL)} />
              {right.length > 0 ? <ListTable rows={right} /> : <div />}
            </div>
            <div className="pm-pl-foot">Mecha Parts Lopburi 1 Division (MECHA1)</div>
          </section>
        );
      })}
    </div>
  );
}
