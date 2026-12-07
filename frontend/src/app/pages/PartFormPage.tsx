import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Printer, Save } from 'lucide-react';
import { motion } from 'motion/react';
import { DURATION, EASE_OUT } from '../lib/motion';
import {
  createPart,
  getGroups,
  getNextPartNumber,
  getPart,
  getParts,
  updatePart,
  type PartPayload,
} from '../utils/apiClient';
import { calcExpireDate, todayISO, toISODate } from '../lib/dates';
import { validatePartForm, type PartFormItem } from '../lib/validation';
import { Button } from '../components/ui/button';
import { AdminSecretField, useAdminSecret } from '../components/AdminSecret';
import { toast } from '../components/Toast';
import { Confirm } from '../components/Confirm';
import { GroupCombobox } from '../components/GroupCombobox';
import { PartSheetForm } from '../components/PartSheetForm';
import { Spinner } from '../components/Spinner';
import { suggestFrom } from '../components/SuggestCombobox';
import type { PartGroup, PartMaster } from '../types/part';

// ค่าที่ระบบรับ (ตรงกับ lib/validation.ts และ backend)
const PROCESSES = ['Sorting 100%', 'Inspection'] as const;

const EMPTY_ITEM: PartFormItem = { item_no: '', spec_text: '', measuring_value: '' };

// ฟอร์มสร้าง/แก้ไข — กรอกข้อมูลลงบนเอกสาร SP-QC-295B ได้เลย (แทน tab 1-8 ถึง 233-240)
export function PartFormPage() {
  const { partNo } = useParams();
  const [searchParams] = useSearchParams();
  const copyFrom = searchParams.get('copy');
  const isEdit = !!partNo && !copyFrom; // copy = โหมดสร้างแต่กรอกข้อมูลตั้งต้นจากตัวเก่า
  const navigate = useNavigate();

  const [partNoValue, setPartNoValue] = useState('');
  // นับครั้งที่ระบบรันเลข Part ให้เอง (ใช้เล่นไฮไลต์ในฟอร์ม)
  const [partNoAutoKey, setPartNoAutoKey] = useState(0);
  const setAutoPartNo = (no: string) => {
    setPartNoValue(no);
    setPartNoAutoKey((k) => k + 1);
  };
  const [groupNo, setGroupNo] = useState(searchParams.get('group') || 'G1');
  const [knownGroups, setKnownGroups] = useState<PartGroup[]>([]);
  const [knownParts, setKnownParts] = useState<PartMaster[]>([]);
  const [partName, setPartName] = useState('');
  const [machine, setMachine] = useState('Auto sorting');
  const [process, setProcess] = useState('Sorting 100%');
  const [startDate, setStartDate] = useState(todayISO());
  // Expire: อัตโนมัติ (Start + 180) หรือตั้งเอง
  const [manualExpire, setManualExpire] = useState(false);
  const [manualExpireDate, setManualExpireDate] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [checkBy, setCheckBy] = useState('');
  const [items, setItems] = useState<PartFormItem[]>([{ ...EMPTY_ITEM, item_no: '1' }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isEdit || !!copyFrom);
  const [saving, setSaving] = useState(false);
  const [confirmSave, setConfirmSave] = useState<null | { andNew: boolean; andPrint?: boolean }>(null);
  const [secret, adminRequired, setSecret] = useAdminSecret();

  // วันหมดอายุคำนวณจาก Start + 180 วัน อัตโนมัติ (read-only)
  const autoExpireDate = startDate ? toISODate(calcExpireDate(new Date(`${startDate}T00:00:00`))) : '';
  const expireDate = manualExpire ? manualExpireDate : autoExpireDate;

  useEffect(() => {
    getGroups()
      .then(setKnownGroups)
      .catch(() => undefined);
    // Part ที่มีอยู่ — ใช้ทำตัวเลือกช่อง Part Name / M/C / Process / Operator / Check by / Spec
    getParts()
      .then(setKnownParts)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (isEdit && partNo) {
          const p = await getPart(partNo);
          setPartNoValue(p.part_no);
          setGroupNo(p.group_no);
          setPartName(p.part_name);
          setMachine(p.machine);
          setProcess(p.process);
          setStartDate(p.start_date);
          // วันหมดอายุไม่ตรง Start + 180 = เคยตั้งเอง
          const autoExp = toISODate(calcExpireDate(new Date(`${p.start_date}T00:00:00`)));
          setManualExpire(p.expire_date !== autoExp);
          setManualExpireDate(p.expire_date);
          setOperatorName(p.operator_name);
          setCheckBy(p.check_by);
          setItems(p.items.length ? p.items.map((it) => ({ ...it })) : [{ ...EMPTY_ITEM, item_no: '1' }]);
        } else if (copyFrom) {
          // ทำสำเนา — อยู่กลุ่มเดิม ก๊อป Spec/Measuring จากตัวเก่า รันเลขใหม่ของกลุ่มนั้น
          const p = await getPart(copyFrom);
          setGroupNo(p.group_no);
          setPartNoValue(await getNextPartNumber(p.group_no));
          setPartName(p.part_name);
          setMachine(p.machine);
          setProcess(p.process);
          setOperatorName(p.operator_name);
          setCheckBy(p.check_by);
          setItems(p.items.map((it) => ({ ...it })));
        } else {
          // สร้างใหม่ — รันเลขถัดไปของกลุ่มให้เอง
          const g = (searchParams.get('group') || 'G1').toUpperCase();
          setGroupNo(g);
          setPartNoValue(await getNextPartNumber(g));
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partNo, copyFrom]);

  // โหมดสร้าง: เปลี่ยนกลุ่ม → รันเลขใหม่ของกลุ่มนั้นให้เอง
  const onGroupChange = (g: string) => {
    const up = g.trim().toUpperCase();
    setGroupNo(g);
    if (!isEdit && /^G\d+$/.test(up)) {
      getNextPartNumber(up).then(setAutoPartNo).catch(() => undefined);
    }
  };

  // เปลี่ยนเป็นตั้งเอง → เริ่มจากค่าอัตโนมัติปัจจุบัน
  const onManualExpireChange = (m: boolean) => {
    if (m && !manualExpireDate) setManualExpireDate(autoExpireDate);
    setManualExpire(m);
  };

  const setItem = (index: number, patch: Partial<PartFormItem>) => {
    setItems((list) => list.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  };

  const addRow = () => {
    // เดาเลข Item ถัดไป (เลขจำนวนเต็มตัวสุดท้าย + 1)
    const ints = items
      .map((it) => it.item_no.trim())
      .filter((s) => /^\d+$/.test(s))
      .map(Number);
    const next = ints.length ? Math.max(...ints) + 1 : items.length + 1;
    setItems((list) => [...list, { ...EMPTY_ITEM, item_no: String(next) }]);
  };

  const removeRow = (index: number) => {
    setItems((list) => (list.length > 1 ? list.filter((_, i) => i !== index) : [{ ...EMPTY_ITEM, item_no: '1' }]));
  };

  const collect = (): PartPayload => ({
    part_no: partNoValue.trim().toUpperCase(),
    group_no: groupNo.trim().toUpperCase(),
    part_name: partName,
    machine,
    process,
    start_date: startDate,
    ...(manualExpire ? { expire_date: manualExpireDate } : {}),
    operator_name: operatorName,
    check_by: checkBy,
    items,
  });

  // กดบันทึก → ตรวจฟอร์มก่อน ถ้าผ่านค่อยเด้งป๊อปอัพยืนยัน
  // andPrint = บันทึกแล้วเปิดหน้าพิมพ์ฟอร์มของ Part นี้ (1 ใบ/หน้า) พร้อมสั่งพิมพ์เอง
  const requestSave = (andNew: boolean, andPrint = false) => {
    const err = validatePartForm({
      part_no: partNoValue,
      group_no: groupNo,
      part_name: partName,
      machine,
      process,
      start_date: startDate,
      ...(manualExpire ? { expire_date: manualExpireDate } : {}),
      operator_name: operatorName,
      check_by: checkBy,
      items,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setConfirmSave({ andNew, andPrint });
  };

  // กดยืนยันในป๊อปอัพ → บันทึกจริง (ป๊อปอัพค้างไว้พร้อมสถานะ busy ระหว่างบันทึก)
  const doSave = async () => {
    const andNew = confirmSave?.andNew ?? false;
    const andPrint = confirmSave?.andPrint ?? false;
    // หน้าพิมพ์ลิงก์ตรง + autoprint (บันทึกประวัติการพิมพ์ให้เอง)
    const printUrl = (code: string) =>
      `/print?tab=forms&layout=single&select=${encodeURIComponent(code)}&autoprint=1`;
    setSaving(true);
    setFormError(null);
    try {
      if (isEdit && partNo) {
        await updatePart(partNo, collect(), secret);
        toast(`บันทึก ${partNoValue} แล้ว`);
        navigate(andPrint ? printUrl(partNoValue) : `/parts/${encodeURIComponent(partNoValue)}`);
      } else {
        const created = await createPart(collect(), secret);
        toast(`บันทึก ${created.part_no} แล้ว`);
        if (andPrint) {
          navigate(printUrl(created.part_no));
        } else if (andNew) {
          // บันทึกและสร้างตัวถัดไป — ล้างฟอร์มแล้วรันเลขใหม่ของกลุ่มเดิม
          setAutoPartNo(await getNextPartNumber(groupNo.trim().toUpperCase()));
          setPartName('');
          setMachine('Auto sorting');
          setProcess('Sorting 100%');
          setStartDate(todayISO());
          setManualExpire(false);
          setManualExpireDate('');
          setOperatorName('');
          setCheckBy('');
          setItems([{ ...EMPTY_ITEM, item_no: '1' }]);
          setConfirmSave(null);
        } else {
          navigate('/parts');
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'บันทึกไม่ได้');
      setConfirmSave(null);
    } finally {
      setSaving(false);
    }
  };

  // ตัวเลือกของช่องแบบ dropdown — ดึงจากค่าที่เคยใช้ "ในกลุ่มที่เลือก" เรียงตามความถี่
  // (ช่อง Part Name แสดงทุกกลุ่มเหมือนเดิม เพราะมีไว้หยิบชื่อข้ามกลุ่มมาใช้ + กันชื่อซ้ำในกลุ่ม)
  const groupParts = knownParts.filter((p) => p.group_no.toUpperCase() === groupNo.trim().toUpperCase());
  const machineOptions = suggestFrom(['Auto sorting', ...groupParts.map((p) => p.machine)]);
  const processOptions = PROCESSES.map((v) => ({
    value: v,
    hint: `${groupParts.filter((p) => p.process === v).length} Part`,
  }));
  const operatorOptions = suggestFrom(groupParts.map((p) => p.operator_name));
  const checkByOptions = suggestFrom(groupParts.map((p) => p.check_by));
  // Spec ที่เคยใช้ในกลุ่มนี้ เรียงตามความถี่ (ซ่อน hint "N Part" เพราะนับเป็นครั้งที่ใช้ ไม่ใช่จำนวน Part)
  const specOptions = suggestFrom(groupParts.flatMap((p) => p.items.map((it) => it.spec_text))).map((o) => ({
    value: o.value,
  }));
  const title = isEdit ? `แก้ไข ${partNoValue}` : copyFrom ? `ทำสำเนาจาก ${copyFrom}` : 'สร้าง Part ใหม่';

  if (loading) return <p className="text-sm text-[#6B7280]">กำลังโหลด…</p>;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pb-24 lg:pb-0">
      {/* หัวหน้า */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#0066B3]"
        >
          <ArrowLeft size={14} /> ย้อนกลับ
        </button>
        <h2 className="mt-1 text-xl font-bold">{title}</h2>
        <p className="text-sm text-[#6B7280]">
          กรอกข้อมูลลงบนเอกสารได้เลย · Expire date คำนวณให้อัตโนมัติ (Start + 180 วัน)
        </p>
      </motion.div>

      {formError && (
        <p className="rounded-md border border-[#DC2626] bg-red-50 px-3 py-2 text-sm text-[#DC2626]">{formError}</p>
      )}

      {/* แถวกลุ่ม — ขับเลข Part อัตโนมัติ (กลุ่มไม่มีบนกระดาษ เลยแยกไว้ข้างนอก) */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT, delay: 0.06 }}
        className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3"
      >
        <label className="text-sm font-medium">กลุ่ม</label>
        <div className="w-36">
          <GroupCombobox value={groupNo} groups={knownGroups} onChange={onGroupChange} readOnly={isEdit} />
        </div>
        {!isEdit && (
          <span className="text-xs text-[#6B7280]">พิมพ์แค่เลขก็ได้ (1 → G1) · รันเลข Part อัตโนมัติตามกลุ่ม</span>
        )}
      </motion.div>

      {/* กระดาษแบบกรอกได้ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT, delay: 0.12 }}
        className="overflow-x-auto"
      >
        <div className="min-w-[36rem]">
          <PartSheetForm
            partNo={partNoValue}
            partNoReadOnly={isEdit}
            partNoAutoKey={partNoAutoKey}
            onPartNoChange={setPartNoValue}
            partName={partName}
            onPartNameChange={setPartName}
            partNameParts={knownParts}
            partNameGroup={groupNo}
            partNameExclude={isEdit ? partNo : undefined}
            machine={machine}
            onMachineChange={setMachine}
            machineOptions={machineOptions}
            process={process}
            onProcessChange={setProcess}
            processOptions={processOptions}
            startDate={startDate}
            onStartDateChange={setStartDate}
            expireDate={expireDate}
            manualExpire={manualExpire}
            onManualExpireChange={onManualExpireChange}
            onExpireDateChange={setManualExpireDate}
            operatorName={operatorName}
            onOperatorChange={setOperatorName}
            operatorOptions={operatorOptions}
            checkBy={checkBy}
            onCheckByChange={setCheckBy}
            checkByOptions={checkByOptions}
            specOptions={specOptions}
            items={items}
            onItemChange={setItem}
            onAddRow={addRow}
            onRemoveRow={removeRow}
          />
        </div>
      </motion.div>

      {/* ปุ่ม — มือถือติดล่างจอ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT, delay: 0.18 }}
        className="fixed inset-x-0 bottom-0 z-20 space-y-2 border-t border-[#E5E7EB] bg-white/95 p-3 backdrop-blur lg:static lg:rounded-lg lg:border lg:bg-white lg:p-4"
      >
        {formError && <p className="text-xs text-[#DC2626]">{formError}</p>}
        <AdminSecretField secret={secret} required={adminRequired} onChange={setSecret} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => requestSave(false)} disabled={saving} className="flex-1">
            {saving ? (
              <>
                <Spinner size={14} /> กำลังบันทึก…
              </>
            ) : (
              <>
                <Save size={14} /> บันทึก
              </>
            )}
          </Button>
          <Button variant="secondary" onClick={() => requestSave(false, true)} disabled={saving} className="flex-1">
            <Printer size={14} /> บันทึกและพิมพ์
          </Button>
          {!isEdit && (
            <Button variant="secondary" onClick={() => requestSave(true)} disabled={saving} className="flex-1">
              บันทึกและสร้างตัวถัดไป
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate(-1)} disabled={saving}>
            ยกเลิก
          </Button>
        </div>
      </motion.div>

      {confirmSave && (
        <Confirm
          title={
            isEdit
              ? `บันทึก ${partNoValue.trim().toUpperCase()}?`
              : `สร้าง ${partNoValue.trim().toUpperCase() || 'Part ใหม่'}?`
          }
          message={
            isEdit
              ? `ข้อมูล ${partName.trim()} (${items.length} จุดวัด) จะถูกอัปเดตทันที${
                  confirmSave.andPrint ? ' แล้วสั่งพิมพ์' : ''
                }`
              : `จะสร้าง Part ใหม่ในกลุ่ม ${groupNo.trim().toUpperCase()} (${items.length} จุดวัด)${
                  copyFrom ? ` โดยสำเนาจาก ${copyFrom}` : ''
                }${confirmSave.andNew ? ' แล้วเปิดฟอร์มตัวถัดไป' : ''}${confirmSave.andPrint ? ' แล้วสั่งพิมพ์' : ''}`
          }
          confirmLabel={confirmSave.andPrint ? (isEdit ? 'บันทึกและพิมพ์' : 'สร้างและพิมพ์') : isEdit ? 'บันทึก' : 'สร้าง'}
          tone="default"
          busy={saving}
          onConfirm={doSave}
          onCancel={() => setConfirmSave(null)}
        />
      )}
    </div>
  );
}
