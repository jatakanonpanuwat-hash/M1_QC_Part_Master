import { Fragment } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { buildSheetRows } from '../lib/sheet';
import { formatDateThai } from '../lib/dates';
import { filterMeasuringInput, type PartFormItem } from '../lib/validation';
import { PartNameCombobox, type PartNameSource } from './PartNameCombobox';
import { SuggestCombobox, type SuggestOption } from './SuggestCombobox';
import { AnimatedCheckbox } from './ui/animated-checkbox';
import { AnimatedValue, FLASH_FROM, FLASH_TO, FLASH_TRANSITION } from './AnimatedValue';

// ช่องพิมพ์บนกระดาษ — พื้นฟ้าอ่อนให้เห็นว่ากรอกได้ โฟกัสแล้วเข้มขึ้น
const bareInput =
  'h-9 w-full bg-[#EFF6FF]/50 px-1 text-inherit placeholder:text-[#9CA3AF] focus:bg-[#EFF6FF] focus:outline-none';

// ฟอร์มกระดาษ SP-QC-295B แบบกรอกได้ — ใช้สไตล์ .pm-sheet ชุดเดียวกับ PartSheet เลยหน้าตาเหมือนกัน
// (แยกคอมโพเนนต์จาก PartSheet ที่ใช้อ่าน/พิมพ์ — ห้ามแตะฝั่งนั้น)
// ใช้เฉพาะจอ (ปุ่มลบแถว/เพิ่มแถว/ติ๊กตั้งเองเป็นของบนจอ ไม่มีในเอกสารพิมพ์)
export function PartSheetForm({
  partNo,
  partNoReadOnly,
  partNoAutoKey = 0,
  onPartNoChange,
  partName,
  onPartNameChange,
  partNameParts,
  partNameGroup,
  partNameExclude,
  machine,
  onMachineChange,
  machineOptions,
  process,
  onProcessChange,
  processOptions,
  startDate,
  onStartDateChange,
  expireDate,
  manualExpire,
  onManualExpireChange,
  onExpireDateChange,
  operatorName,
  onOperatorChange,
  operatorOptions,
  checkBy,
  onCheckByChange,
  checkByOptions,
  specOptions,
  items,
  onItemChange,
  onAddRow,
  onRemoveRow,
}: {
  partNo: string;
  partNoReadOnly: boolean;
  /** เพิ่มขึ้นทุกครั้งที่ระบบรันเลข Part ให้เอง → ช่องเลข Part กะพริบฟ้า (0 = ไม่กะพริบ) */
  partNoAutoKey?: number;
  onPartNoChange: (v: string) => void;
  partName: string;
  onPartNameChange: (v: string) => void;
  partNameParts: PartNameSource[];
  partNameGroup: string;
  partNameExclude?: string;
  machine: string;
  onMachineChange: (v: string) => void;
  machineOptions: SuggestOption[];
  process: string;
  onProcessChange: (v: string) => void;
  processOptions: SuggestOption[];
  startDate: string;
  onStartDateChange: (v: string) => void;
  expireDate: string;
  manualExpire: boolean;
  onManualExpireChange: (m: boolean) => void;
  onExpireDateChange: (v: string) => void;
  operatorName: string;
  onOperatorChange: (v: string) => void;
  operatorOptions: SuggestOption[];
  checkBy: string;
  onCheckByChange: (v: string) => void;
  checkByOptions: SuggestOption[];
  specOptions: SuggestOption[];
  items: PartFormItem[];
  onItemChange: (index: number, patch: Partial<PartFormItem>) => void;
  onAddRow: () => void;
  onRemoveRow: (index: number) => void;
}) {
  const rows = buildSheetRows(items, partNo.trim().toUpperCase());
  let itemIdx = -1; // แถว item ที่ n = items[n] (buildSheetRows ใส่ตามลำดับ)

  return (
    <div className="pm-sheet pm-sheet-form px-8 py-6">
      {/* หัวฟอร์ม */}
      <div className="flex items-center justify-between gap-4 text-lg">
        <span className="shrink-0 font-bold">PART MASTER</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-1">
          M/C :
          <span className="min-w-0 max-w-64 flex-1">
            <SuggestCombobox
              bare
              portal
              value={machine}
              onChange={onMachineChange}
              options={machineOptions}
              placeholder="Auto sorting"
            />
          </span>
        </span>
      </div>
      <div className="mb-4 flex items-center justify-between gap-4 text-lg">
        <span className="flex min-w-0 flex-1 items-center gap-1">
          Part Name :
          <span className="min-w-0 flex-1">
            <PartNameCombobox
              bare
              portal
              value={partName}
              onChange={onPartNameChange}
              parts={partNameParts}
              group={partNameGroup}
              excludePartNo={partNameExclude}
              placeholder="U06PA-1A420436"
            />
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          Process :
          <span className="w-44">
            <SuggestCombobox
              bare
              portal
              strict
              value={process}
              onChange={onProcessChange}
              options={processOptions}
            />
          </span>
        </span>
      </div>

      {/* ตารางหลัก — โครงเดียวกับเอกสารจริง แถวจุดวัดกรอกได้ + ปุ่มลบโผล่ตอนชี้ */}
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
              itemIdx += 1;
              const idx = itemIdx;
              const it = items[idx];
              const rowEl = (
                <tr key={i} className="group">
                  <td className="col-item align-middle">
                    <input
                      value={it.item_no}
                      onChange={(e) => onItemChange(idx, { item_no: e.target.value })}
                      placeholder="#"
                      aria-label={`Item แถวที่ ${idx + 1}`}
                      className={`${bareInput} text-center`}
                    />
                  </td>
                  <td className="col-spec align-middle">
                    <SuggestCombobox
                      bare
                      portal
                      value={it.spec_text}
                      onChange={(v) => onItemChange(idx, { spec_text: v })}
                      options={specOptions}
                      placeholder="LG 47 +/-0.2"
                    />
                  </td>
                  <td className="col-measuring relative align-middle">
                    <input
                      value={it.measuring_value}
                      onChange={(e) =>
                        onItemChange(idx, { measuring_value: filterMeasuringInput(e.target.value) })
                      }
                      placeholder="46.994"
                      inputMode="decimal"
                      aria-label={`Measuring แถวที่ ${idx + 1}`}
                      className={`${bareInput} text-center font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveRow(idx)}
                      title="ลบแถว"
                      aria-label={`ลบแถวที่ ${idx + 1}`}
                      className="absolute right-1 top-1/2 -translate-y-1/2 rounded bg-white/90 p-1 text-[#9CA3AF] hover:bg-red-50 hover:text-[#DC2626] lg:opacity-0 lg:group-hover:opacity-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
              // ปุ่มเพิ่มแถวต่อท้ายแถวกรอกข้อมูลแถวสุดท้ายทันที
              if (idx !== items.length - 1) return rowEl;
              return (
                <Fragment key={i}>
                  {rowEl}
                  <tr>
                    <td colSpan={3} className="text-center">
                      <button
                        type="button"
                        onClick={onAddRow}
                        className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-[#9CA3AF] py-1.5 text-sm text-[#0066B3] hover:bg-[#EFF6FF]"
                      >
                        <Plus size={14} /> เพิ่มแถวจุดวัด
                      </button>
                    </td>
                  </tr>
                </Fragment>
              );
            }
            if (row.kind === 'code') {
              return (
                <tr key={i}>
                  <td className="col-item" />
                  <td className="col-spec g1-cell align-middle">
                    {partNoReadOnly ? (
                      partNo.trim().toUpperCase() || ' '
                    ) : (
                      // key เปลี่ยนเมื่อระบบรันเลขให้ → เล่นไฮไลต์ใหม่ (ตอนผู้ใช้พิมพ์เอง key ไม่เปลี่ยน)
                      <motion.div
                        key={partNoAutoKey}
                        className="rounded"
                        initial={partNoAutoKey === 0 ? false : { backgroundColor: FLASH_FROM }}
                        animate={{ backgroundColor: FLASH_TO }}
                        transition={FLASH_TRANSITION}
                      >
                        <input
                          value={partNo}
                          onChange={(e) => onPartNoChange(e.target.value)}
                          placeholder="G1-1"
                          aria-label="Part No (รันอัตโนมัติตามกลุ่ม)"
                          className="w-full bg-transparent text-center placeholder:text-[#9CA3AF] focus:bg-[#EFF6FF]/60 focus:outline-none"
                        />
                      </motion.div>
                    )}
                  </td>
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

      {/* ท้ายฟอร์ม */}
      <div className="mt-6 flex items-center justify-between gap-4">
        <span className="flex items-center gap-1">
          Start date :{' '}
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            aria-label="Start date"
            className="border-b border-black bg-[#EFF6FF]/50 px-1 focus:bg-[#EFF6FF] focus:outline-none"
          />
        </span>
        <span className="flex items-center gap-1">
          Expired Date{' '}
          {manualExpire ? (
            <input
              type="date"
              value={expireDate}
              onChange={(e) => onExpireDateChange(e.target.value)}
              aria-label="Expired Date"
              className="border-b border-black bg-[#EFF6FF]/50 px-1 focus:bg-[#EFF6FF] focus:outline-none"
            />
          ) : (
            <span className="border-b border-black px-2">
              <AnimatedValue value={expireDate}>{expireDate ? formatDateThai(expireDate) : ' '}</AnimatedValue>
            </span>
          )}
          <label className="ml-1 flex items-center gap-1 text-xs text-[#6B7280]">
            <AnimatedCheckbox checked={manualExpire} onChange={onManualExpireChange} />
            ตั้งเอง
          </label>
        </span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-1">
          Operator name :{' '}
          <span className="min-w-0 flex-1 border-b border-black">
            <SuggestCombobox
              bare
              portal
              value={operatorName}
              onChange={onOperatorChange}
              options={operatorOptions}
              placeholder="ชื่อผู้กรอก"
            />
          </span>
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-1">
          Check by :{' '}
          <span className="min-w-0 flex-1 border-b border-black">
            <SuggestCombobox
              bare
              portal
              value={checkBy}
              onChange={onCheckByChange}
              options={checkByOptions}
              placeholder="ชื่อผู้ตรวจ"
            />
          </span>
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
