import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, FileText, ListChecks, Plus, Save, Trash2 } from 'lucide-react';
import {
  createPart,
  getGroups,
  getNextPartNumber,
  getPart,
  getParts,
  updatePart,
  type PartPayload,
} from '../utils/apiClient';
import { calcExpireDate, formatDateThai, todayISO, toISODate } from '../lib/dates';
import { filterMeasuringInput, validatePartForm, type PartFormItem } from '../lib/validation';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Card, CardHeader } from '../components/ui/card';
import { AdminSecretField, useAdminSecret } from '../components/AdminSecret';
import { toast } from '../components/Toast';
import { Confirm } from '../components/Confirm';
import { GroupCombobox } from '../components/GroupCombobox';
import { PartNameCombobox } from '../components/PartNameCombobox';
import { SuggestCombobox, suggestFrom } from '../components/SuggestCombobox';
import { SheetPreview } from '../components/SheetPreview';
import { Spinner } from '../components/Spinner';
import { StartExpireField } from '../components/StartExpireField';
import type { PartGroup, PartMaster } from '../types/part';

// ค่าที่ระบบรับ (ตรงกับ lib/validation.ts และ backend)
const PROCESSES = ['Sorting 100%', 'Inspection'] as const;

const EMPTY_ITEM: PartFormItem = { item_no: '', spec_text: '', measuring_value: '' };

// ฟอร์มสร้าง/แก้ไข — 1 หน้า ต่อ 1 Part (แทน tab 1-8 ถึง 233-240)
export function PartFormPage() {
  const { partNo } = useParams();
  const [searchParams] = useSearchParams();
  const copyFrom = searchParams.get('copy');
  const isEdit = !!partNo && !copyFrom; // copy = โหมดสร้างแต่กรอกข้อมูลตั้งต้นจากตัวเก่า
  const navigate = useNavigate();

  const [partNoValue, setPartNoValue] = useState('');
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
  const [confirmSave, setConfirmSave] = useState<null | { andNew: boolean }>(null);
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
      getNextPartNumber(up).then(setPartNoValue).catch(() => undefined);
    }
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
  const requestSave = (andNew: boolean) => {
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
    setConfirmSave({ andNew });
  };

  // กดยืนยันในป๊อปอัพ → บันทึกจริง (ป๊อปอัพค้างไว้พร้อมสถานะ busy ระหว่างบันทึก)
  const doSave = async () => {
    const andNew = confirmSave?.andNew ?? false;
    setSaving(true);
    setFormError(null);
    try {
      if (isEdit && partNo) {
        await updatePart(partNo, collect(), secret);
        toast(`บันทึก ${partNoValue} แล้ว`);
        navigate(`/parts/${encodeURIComponent(partNoValue)}`);
      } else {
        const created = await createPart(collect(), secret);
        toast(`บันทึก ${created.part_no} แล้ว`);
        if (andNew) {
          // บันทึกและสร้างตัวถัดไป — ล้างฟอร์มแล้วรันเลขใหม่ของกลุ่มเดิม
          setPartNoValue(await getNextPartNumber(groupNo.trim().toUpperCase()));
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

  const label = 'mb-1 block text-xs font-medium text-[#6B7280]';
  // ตัวเลือกของช่องแบบ dropdown — ดึงจากค่าที่เคยใช้ เรียงตามความถี่
  const machineOptions = suggestFrom(['Auto sorting', ...knownParts.map((p) => p.machine)]);
  const processOptions = PROCESSES.map((v) => ({
    value: v,
    hint: `${knownParts.filter((p) => p.process === v).length} Part`,
  }));
  const operatorOptions = suggestFrom(knownParts.map((p) => p.operator_name));
  const checkByOptions = suggestFrom(knownParts.map((p) => p.check_by));
  // Spec ที่เคยใช้ในทุก Part เรียงตามความถี่ (ซ่อน hint "N Part" เพราะนับเป็นครั้งที่ใช้ ไม่ใช่จำนวน Part)
  const specOptions = suggestFrom(knownParts.flatMap((p) => p.items.map((it) => it.spec_text))).map((o) => ({
    value: o.value,
  }));
  const title = isEdit ? `แก้ไข ${partNoValue}` : copyFrom ? `ทำสำเนาจาก ${copyFrom}` : 'สร้าง Part ใหม่';
  // ข้อมูลสำหรับพรีวิวเอกสาร — สร้างจากค่าในฟอร์มตอนนี้
  const previewPart: PartMaster = {
    id: '',
    part_no: partNoValue.trim().toUpperCase(),
    g1_no: partNoValue.trim().toUpperCase(),
    group_no: groupNo.trim().toUpperCase(),
    part_name: partName,
    machine,
    process: process as PartMaster['process'],
    start_date: startDate,
    expire_date: expireDate,
    operator_name: operatorName,
    check_by: checkBy,
    status: 'Active',
    days_left: 0,
    created_at: null,
    updated_at: null,
    items,
  };

  if (loading) return <p className="text-sm text-[#6B7280]">กำลังโหลด…</p>;

  return (
    <div className="space-y-5 pb-36 lg:pb-0">
      {/* หัวหน้า */}
      <div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#0066B3]"
        >
          <ArrowLeft size={14} /> ย้อนกลับ
        </button>
        <h2 className="mt-1 text-xl font-bold">{title}</h2>
        <p className="text-sm text-[#6B7280]">ช่องที่มี * ต้องกรอก · Expire date คำนวณให้อัตโนมัติ (Start + 180 วัน)</p>
      </div>

      {formError && (
        <p className="rounded-md border border-[#DC2626] bg-red-50 px-3 py-2 text-sm text-[#DC2626]">{formError}</p>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        {/* ===== คอลัมน์ซ้าย: ฟอร์ม ===== */}
        <div className="space-y-6">
          <Card>
            <CardHeader icon={<FileText size={16} />} title="ข้อมูล Part" />
            <div className="divide-y divide-[#E5E7EB]">
              {/* 1. เลข Part */}
              <section className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
                <div>
                  <label className={label}>กลุ่ม</label>
                  <GroupCombobox value={groupNo} groups={knownGroups} onChange={onGroupChange} readOnly={isEdit} />
                </div>
                <div>
                  <label className={label}>
                    Part No {!isEdit && <span className="font-normal">(รันอัตโนมัติตามกลุ่ม)</span>}
                  </label>
                  <Input
                    value={partNoValue}
                    readOnly={isEdit}
                    onChange={(e) => setPartNoValue(e.target.value)}
                    className={`font-mono ${isEdit ? 'bg-slate-50' : ''}`}
                  />
                </div>
              </section>

              {/* 2. ชิ้นงาน */}
              <section className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={label}>
                    Part Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <PartNameCombobox
                    value={partName}
                    onChange={setPartName}
                    parts={knownParts}
                    group={groupNo}
                    excludePartNo={isEdit ? partNo : undefined}
                    placeholder="U06PA-1A420436"
                  />
                </div>
                <div>
                  <label className={label}>M/C</label>
                  <SuggestCombobox value={machine} onChange={setMachine} options={machineOptions} placeholder="Auto sorting" />
                </div>
                <div>
                  <label className={label}>Process</label>
                  <SuggestCombobox value={process} onChange={setProcess} options={processOptions} strict />
                </div>
              </section>

              {/* 3. วันที่ */}
              <section className="p-4">
                <StartExpireField
                  startDate={startDate}
                  expireDate={expireDate}
                  manual={manualExpire}
                  onStartChange={setStartDate}
                  onExpireChange={setManualExpireDate}
                  onManualChange={(m) => {
                    // เปลี่ยนเป็นตั้งเอง → เริ่มจากค่าอัตโนมัติปัจจุบัน
                    if (m && !manualExpireDate) setManualExpireDate(autoExpireDate);
                    setManualExpire(m);
                  }}
                />
              </section>

              {/* 4. ผู้รับผิดชอบ */}
              <section className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Operator name</label>
                  <SuggestCombobox value={operatorName} onChange={setOperatorName} options={operatorOptions} placeholder="ชื่อผู้กรอก" />
                </div>
                <div>
                  <label className={label}>Check by</label>
                  <SuggestCombobox value={checkBy} onChange={setCheckBy} options={checkByOptions} placeholder="ชื่อผู้ตรวจ" />
                </div>
              </section>
            </div>
          </Card>

          {/* ตารางจุดวัด */}
          <Card className="overflow-hidden">
            <CardHeader
              icon={<ListChecks size={16} />}
              title={`จุดวัด (${items.length} แถว)`}
              actions={
                <Button type="button" variant="secondary" size="sm" onClick={addRow}>
                  <Plus size={14} /> เพิ่มแถว
                </Button>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <thead>
                  <tr className="bg-[#F9FAFB] text-left text-xs text-[#6B7280] shadow-[inset_0_-2px_0_#0066B3]">
                    <th className="w-10 py-2 pl-4 text-center font-medium">#</th>
                    <th className="w-24 px-2 py-2 font-medium">Item</th>
                    <th className="px-2 py-2 font-medium">Spec</th>
                    <th className="w-40 px-2 py-2 font-medium">Measuring</th>
                    <th className="w-12 pr-4" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => (
                    <tr key={i} className="border-b border-[#E5E7EB] last:border-0">
                      <td className="py-1.5 pl-4 text-center font-mono text-xs text-[#9CA3AF]">{i + 1}</td>
                      <td className="px-2 py-1.5">
                        <Input
                          value={it.item_no}
                          onChange={(e) => setItem(i, { item_no: e.target.value })}
                          className="text-center"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <SuggestCombobox
                          value={it.spec_text}
                          onChange={(v) => setItem(i, { spec_text: v })}
                          options={specOptions}
                          placeholder="LG 47 +/-0.2"
                          portal
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          value={it.measuring_value}
                          onChange={(e) => setItem(i, { measuring_value: filterMeasuringInput(e.target.value) })}
                          placeholder="46.994"
                          inputMode="decimal"
                          className="text-center font-mono"
                        />
                      </td>
                      <td className="py-1.5 pr-4 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(i)}
                          className="rounded-md p-1.5 text-[#9CA3AF] hover:bg-red-50 hover:text-[#DC2626]"
                          title="ลบแถว"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={addRow}
              className="flex w-full items-center justify-center gap-1 border-t border-dashed border-[#E5E7EB] py-2.5 text-sm text-[#0066B3] hover:bg-[#EFF6FF]"
            >
              <Plus size={14} /> เพิ่มแถว
            </button>
          </Card>
        </div>

        {/* ===== คอลัมน์ขวา: พรีวิวเอกสาร + ปุ่มบันทึก ===== */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <SheetPreview part={previewPart} />

          {/* ปุ่ม — มือถือติดล่างจอ, จอใหญ่อยู่ในคอลัมน์ขวา */}
          <div className="fixed inset-x-0 bottom-0 z-20 space-y-2 border-t border-[#E5E7EB] bg-white/95 p-3 backdrop-blur lg:static lg:rounded-lg lg:border lg:bg-white lg:p-4">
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
              {!isEdit && (
                <Button variant="secondary" onClick={() => requestSave(true)} disabled={saving} className="flex-1">
                  บันทึกและสร้างตัวถัดไป
                </Button>
              )}
              <Button variant="outline" onClick={() => navigate(-1)} disabled={saving}>
                ยกเลิก
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {confirmSave && (
        <Confirm
          title={
            isEdit
              ? `บันทึก ${partNoValue.trim().toUpperCase()}?`
              : `สร้าง ${partNoValue.trim().toUpperCase() || 'Part ใหม่'}?`
          }
          message={
            isEdit
              ? `ข้อมูล ${partName.trim()} (${items.length} จุดวัด) จะถูกอัปเดตทันที`
              : `จะสร้าง Part ใหม่ในกลุ่ม ${groupNo.trim().toUpperCase()} (${items.length} จุดวัด)${
                  copyFrom ? ` โดยสำเนาจาก ${copyFrom}` : ''
                }${confirmSave.andNew ? ' แล้วเปิดฟอร์มตัวถัดไป' : ''}`
          }
          confirmLabel={isEdit ? 'บันทึก' : 'สร้าง'}
          tone="default"
          busy={saving}
          onConfirm={doSave}
          onCancel={() => setConfirmSave(null)}
        />
      )}
    </div>
  );
}
