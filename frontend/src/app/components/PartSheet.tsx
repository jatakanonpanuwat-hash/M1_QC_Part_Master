import type { PartMaster } from '../types/part';
import { buildSheetRows } from '../lib/sheet';
import { formatDateThai } from '../lib/dates';

// ฟอร์มกระดาษขาว SP-QC-295B — ตามสเปกข้อ 7 เป๊ะๆ
// กระดาษขาวล้วน ตัวหนังสือดำ เส้นดำ 1.5px ไม่มีปุ่มหรือไอคอนข้างใน
export function PartSheet({ part }: { part: PartMaster }) {
  const rows = buildSheetRows(part.items, part.part_no);

  return (
    <div className="pm-sheet px-8 py-6">
      {/* หัวฟอร์ม (ไม่มีเส้นตาราง) */}
      <div className="flex items-baseline justify-between text-lg">
        <span className="font-bold">PART MASTER</span>
        <span>
          M/C :<span className="font-medium">{part.machine}</span>
        </span>
      </div>
      <div className="mb-4 flex items-baseline justify-between text-lg">
        <span>
          Part Name :<span className="font-medium">{part.part_name}</span>
        </span>
        <span>
          Process : <span className="font-medium">{part.process}</span>
        </span>
      </div>

      {/* ตารางหลัก — 14 แถวรวมหัวตาราง */}
      <table>
        <colgroup>
          <col style={{ width: '12%' }} />
          <col style={{ width: '44%' }} />
          <col style={{ width: '44%' }} />
        </colgroup>
        <tbody>
          {rows.map((row, i) => {
            if (row.kind === 'header') {
              return (
                <tr key={i}>
                  <th className="col-item">Item</th>
                  <th className="col-spec" style={{ textAlign: 'center' }}>
                    Spec
                  </th>
                  <th className="col-measuring">Measuring</th>
                </tr>
              );
            }
            if (row.kind === 'item') {
              return (
                <tr key={i}>
                  <td className="col-item">{row.item.item_no}</td>
                  <td className="col-spec">{row.item.spec_text}</td>
                  <td className="col-measuring">{row.item.measuring_value}</td>
                </tr>
              );
            }
            if (row.kind === 'code') {
              return (
                <tr key={i}>
                  <td className="col-item" />
                  <td className="col-spec g1-cell">{row.part_no}</td>
                  <td className="col-measuring" />
                </tr>
              );
            }
            return (
              <tr key={i}>
                <td className="col-item">&nbsp;</td>
                <td className="col-spec">&nbsp;</td>
                <td className="col-measuring">&nbsp;</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* ท้ายฟอร์ม (ไม่มีเส้นตาราง) */}
      <div className="mt-6 flex items-baseline justify-between">
        <span>
          Start date :{' '}
          <span className="border-b border-black px-2">{part.start_date ? formatDateThai(part.start_date) : ' '}</span>
        </span>
        <span>
          Expired Date <span className="border-b border-black px-2">{part.expire_date ? formatDateThai(part.expire_date) : ' '}</span>
        </span>
      </div>
      <div className="mt-4 flex items-baseline justify-between">
        <span>
          Operator name :{' '}
          <span className="border-b border-black px-2">{part.operator_name || ' '}</span>
        </span>
        <span>
          Check by : <span className="border-b border-black px-2">{part.check_by || ' '}</span>
        </span>
      </div>

      {/* หมายเหตุ — ตรงกลาง 3 บรรทัด ตัวหนา */}
      <div className="mt-8 text-center font-bold leading-relaxed">
        <div>หมายเหตุ : ทาง Gauge Control กำหนดให้ Usage การใช้งาน</div>
        <div>ของ Part Master ควบคุมที่ 6 เดือน ถ้าพบว่า Part ถูกใช้เกิน</div>
        <div>วันหมดอายุ กรุณาแจ้งหน่วยงาน Gauge Control</div>
      </div>

      {/* มุมขวาล่าง */}
      <div className="mt-6 text-right">SP-QC-295B</div>
    </div>
  );
}
