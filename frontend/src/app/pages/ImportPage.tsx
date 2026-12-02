import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, FileSpreadsheet, RotateCw, Upload, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { DURATION, EASE_IN, EASE_OUT, fadeUp } from '../lib/motion';
import { CountUp } from '../components/CountUp';
import { getParts, importParts, previewImport } from '../utils/apiClient';
import type { ImportMode, ImportPreview, ImportSummary } from '../types/part';
import { Button } from '../components/ui/button';
import { Card, CardHeader } from '../components/ui/card';
import { AdminSecretField, useAdminSecret } from '../components/AdminSecret';
import { Confirm } from '../components/Confirm';
import { Spinner } from '../components/Spinner';
import { toast } from '../components/Toast';

const MODES: { key: ImportMode; title: string; desc: string }[] = [
  {
    key: 'skip',
    title: 'ข้ามตัวที่มีอยู่แล้ว',
    desc: 'นำเข้าเฉพาะเลข Part ที่ยังไม่มี ข้อมูลเดิมไม่ถูกแตะ (ปลอดภัยสุด)',
  },
  {
    key: 'update',
    title: 'อัปเดตทับตัวที่มีอยู่แล้ว',
    desc: 'เลขที่ตรงกับข้อมูลเดิมจะถูกเขียนทับด้วยค่าจาก Excel',
  },
  {
    key: 'clear',
    title: 'ล้างข้อมูลทั้งหมดก่อนนำเข้า',
    desc: 'ลบ Part ทั้งหมดก่อน แล้วนำเข้าใหม่ (กู้คืนไม่ได้)',
  },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// เมนูนำเข้า — อัปโหลดไฟล์ Excel ต้นฉบับ (.xlsx หลายไฟล์ได้) แล้วดึงข้อมูลเข้าเว็บ
export function ImportPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<ImportMode>('skip');
  const [existingCount, setExistingCount] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewRetry, setPreviewRetry] = useState(0);
  const [secret, adminRequired, setSecret] = useAdminSecret();
  const inputRef = useRef<HTMLInputElement>(null);
  const previewReq = useRef(0);

  useEffect(() => {
    getParts()
      .then((p) => setExistingCount(p.length))
      .catch(() => setExistingCount(null));
  }, []);

  // เปลี่ยนชุดไฟล์ -> ขอตัวอย่างเปรียบเทียบใหม่ (กัน response เก่าทับของใหม่ด้วยเลขลำดับ)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (files.length === 0) {
      setPreview(null);
      setPreviewLoading(false);
      setPreviewError(null);
      return;
    }
    const id = ++previewReq.current;
    setPreview(null);
    setPreviewLoading(true);
    setPreviewError(null);
    previewImport(files, secret)
      .then((p) => {
        if (id !== previewReq.current) return;
        setPreview(p);
        setPreviewLoading(false);
      })
      .catch((err) => {
        if (id !== previewReq.current) return;
        setPreview(null);
        setPreviewLoading(false);
        setPreviewError(err instanceof Error ? err.message : 'อ่านไฟล์ไม่ได้');
      });
  }, [files, previewRetry]);

  const addFiles = (list: FileList | File[]) => {
    const picked = [...list].filter((f) => f.name.toLowerCase().endsWith('.xlsx'));
    const bad = [...list].length - picked.length;
    if (bad > 0) {
      setError(`ข้าม ${bad} ไฟล์ที่ไม่ใช่ .xlsx`);
    } else {
      setError(null);
    }
    if (picked.length > 0) {
      setFiles((prev) => {
        const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
        return [...prev, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))];
      });
      setResult(null);
    }
  };

  const doImport = async () => {
    setBusy(true);
    setError(null);
    try {
      const summary = await importParts(files, mode, secret);
      setResult(summary);
      setConfirmOpen(false);
      toast(`นำเข้าแล้ว: สร้าง ${summary.created} อัปเดต ${summary.updated} ข้าม ${summary.skipped}`);
      getParts()
        .then((p) => setExistingCount(p.length))
        .catch(() => undefined);
      setPreviewRetry((c) => c + 1); // โหลดตัวอย่างใหม่ให้ตรงข้อมูลล่าสุด
    } catch (err) {
      setError(err instanceof Error ? err.message : 'นำเข้าไม่ได้');
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const resetBatch = () => {
    setFiles([]);
    setResult(null);
    setError(null);
  };

  const modeDesc =
    mode === 'clear'
      ? `ข้อมูลเดิมทั้งหมด${existingCount !== null ? ` ${existingCount} รายการ` : ''}จะถูกลบก่อน แล้วนำเข้าใหม่ (กู้คืนไม่ได้)`
      : MODES.find((m) => m.key === mode)?.desc || '';

  return (
    <MotionConfig reducedMotion="user">
    <div className="mx-auto w-full max-w-4xl space-y-6">
      {/* เลือกไฟล์ */}
      <Card>
        <CardHeader
          icon={<FileSpreadsheet size={16} />}
          title="ไฟล์ Excel ต้นฉบับ (.xlsx)"
          actions={
            existingCount !== null && (
              <span className="text-xs text-[#6B7280]">ข้อมูลปัจจุบัน {existingCount} รายการ</span>
            )
          }
        />
        <div className="space-y-3 p-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center ${
              dragging ? 'border-[#0066B3] bg-[#EFF6FF]' : 'border-[#E5E7EB] hover:bg-[#F9FAFB]'
            }`}
          >
            <Upload size={24} className="text-[#0066B3]" />
            <p className="text-sm font-medium">ลากไฟล์มาวางที่นี่ หรือกดเพื่อเลือกไฟล์</p>
            <p className="text-xs text-[#6B7280]">ไฟล์ GROUP 1, GROUP 2, … เลือกทีละหลายไฟล์ได้ (ไม่เกิน 10 ไฟล์ ไฟล์ละ 25MB)</p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files || []);
                e.target.value = '';
              }}
            />
          </div>
          <AnimatePresence initial={false}>
            {files.length > 0 && (
              <motion.ul
                key="file-list"
                {...fadeUp}
                className="divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]"
              >
              {files.map((f) => (
                <motion.li
                  key={`${f.name}:${f.size}`}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8, transition: { duration: DURATION.fast, ease: EASE_IN } }}
                  transition={{ duration: DURATION.base, ease: EASE_OUT }}
                  className="flex items-center gap-3 px-3 py-2 text-sm"
                >
                  <FileSpreadsheet size={16} className="shrink-0 text-[#0066B3]" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-xs text-[#6B7280]">{formatSize(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((x) => x !== f))}
                    className="shrink-0 rounded-md p-1 text-[#6B7280] hover:bg-[#F9FAFB]"
                    title="เอาไฟล์นี้ออก"
                  >
                    <X size={16} />
                  </button>
                </motion.li>
              ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </Card>

      {/* ตัวอย่างเปรียบเทียบก่อนนำเข้า */}
      <AnimatePresence initial={false}>
      {files.length > 0 && (
        <motion.div
          key="preview-card"
          {...fadeUp}
        >
        <Card>
          <CardHeader
            icon={<ArrowLeftRight size={16} />}
            title="ตัวอย่างเปรียบเทียบก่อนนำเข้า"
            actions={
              previewLoading ? (
                <span className="text-xs text-[#6B7280]">กำลังอ่านไฟล์…</span>
              ) : preview ? (
                <span className="text-xs text-[#6B7280]">อ่านได้ {preview.parsed} รายการ</span>
              ) : null
            }
          />
          <div className="space-y-4 p-4">
            {previewLoading && (
              <p className="py-6 text-center text-sm text-[#6B7280]">
                กำลังอ่านไฟล์ Excel และเทียบกับข้อมูลเดิม…
              </p>
            )}
            {previewError && (
              <div className="space-y-2 rounded-md border border-[#DC2626] bg-red-50 px-3 py-2 text-sm text-[#DC2626]">
                <p>{previewError}</p>
                {adminRequired && <p>ถ้ามีรหัสผู้ดูแล ให้กรอกด้านล่างแล้วกดลองใหม่</p>}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewRetry((c) => c + 1)}
                >
                  <RotateCw size={14} /> ลองใหม่
                </Button>
              </div>
            )}
            {preview && !previewLoading && (
              <>
                {mode === 'clear' && (
                  <p className="rounded-md border border-[#D97706] bg-amber-50 px-3 py-2 text-sm text-[#92400E]">
                    โหมดล้างข้อมูล: ข้อมูลเดิมทั้งหมดจะถูกลบก่อน
                    แล้วนำเข้าทั้ง {preview.parsed} รายการนี้ใหม่
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'ของใหม่', value: preview.newTotal, color: 'text-[#0066B3]' },
                    { label: 'เปลี่ยน', value: preview.changedTotal, color: 'text-[#2563EB]' },
                    { label: 'ไม่เปลี่ยน', value: preview.unchanged, color: 'text-[#6B7280]' },
                    { label: 'จะบันทึกไม่ได้', value: preview.errors.length, color: 'text-[#DC2626]' },
                  ].map((c) => (
                    <div
                      key={c.label}
                      className="rounded-md border border-[#E5E7EB] px-3 py-2 text-center"
                    >
                      <div className={`text-2xl font-bold ${c.color}`}>
                        <CountUp value={c.value} />
                      </div>
                      <div className="text-xs text-[#6B7280]">{c.label}</div>
                    </div>
                  ))}
                </div>

                {preview.newTotal > 0 && (
                  <div>
                    <p className="mb-1 text-sm font-medium text-[#0066B3]">
                      ของใหม่ ({preview.newTotal})
                    </p>
                    <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-xs">
                      {preview.newParts.map((p) => (
                        <li key={p.part_no} className="flex gap-2">
                          <span className="shrink-0 font-mono font-medium">{p.part_no}</span>
                          <span className="min-w-0 flex-1 truncate">{p.part_name}</span>
                          <span className="shrink-0 text-[#6B7280]">
                            {p.group_no} · {p.items} จุดวัด
                          </span>
                        </li>
                      ))}
                      {preview.newTotal > preview.newParts.length && (
                        <li className="text-[#6B7280]">
                          และอีก {preview.newTotal - preview.newParts.length} รายการ…
                        </li>
                      )}
                    </ul>
                  </div>
                )}

                {preview.changedTotal > 0 && (
                  <div>
                    <p className="mb-1 text-sm font-medium text-[#2563EB]">
                      เปลี่ยน ({preview.changedTotal}) — กดที่รายการเพื่อดูรายละเอียด
                    </p>
                    <div className="max-h-96 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2">
                      {preview.changed.map((p) => (
                        <details key={p.part_no} className="rounded bg-white px-2 py-1 text-xs">
                          <summary className="cursor-pointer">
                            <span className="font-mono font-medium">{p.part_no}</span>{' '}
                            <span className="text-[#6B7280]">
                              {p.part_name} ({p.totalChanges} จุดที่เปลี่ยน)
                            </span>
                          </summary>
                          <ul className="mt-1 space-y-1 border-t border-[#E5E7EB] pt-1">
                            {p.changes.map((c, i) => (
                              <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span className="shrink-0 font-medium">{c.field}:</span>
                                <span className="break-all text-[#DC2626] line-through">
                                  {c.old || '(ว่าง)'}
                                </span>
                                <span aria-hidden>→</span>
                                <span className="break-all font-medium text-[#0066B3]">
                                  {c.new || '(ว่าง)'}
                                </span>
                              </li>
                            ))}
                            {p.totalChanges > p.changes.length && (
                              <li className="text-[#6B7280]">
                                และอีก {p.totalChanges - p.changes.length} จุด…
                              </li>
                            )}
                          </ul>
                        </details>
                      ))}
                      {preview.changedTotal > preview.changed.length && (
                        <p className="p-1 text-xs text-[#6B7280]">
                          และอีก {preview.changedTotal - preview.changed.length} รายการ…
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {preview.unchanged > 0 && (
                  <p className="text-sm text-[#6B7280]">
                    ไม่เปลี่ยนแปลง {preview.unchanged} รายการ
                  </p>
                )}

                {preview.errors.length > 0 && (
                  <div>
                    <p className="mb-1 flex items-center gap-1 text-sm font-medium text-[#DC2626]">
                      <AlertTriangle size={14} /> จะบันทึกไม่ได้ ({preview.errors.length})
                    </p>
                    <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-xs">
                      {preview.errors.map((e, i) => (
                        <li key={i} className="font-mono">
                          {e.part_no}: <span className="font-sans">{e.error}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {preview.warnings.length > 0 && (
                  <div>
                    <p className="mb-1 text-sm font-medium text-[#D97706]">
                      คำเตือนจากไฟล์ ({preview.warnings.length})
                    </p>
                    <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-xs">
                      {preview.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>
        </motion.div>
      )}
      </AnimatePresence>

      {/* โหมด + ปุ่มนำเข้า */}
      <Card>
        <div className="space-y-4 p-4">
          {error && (
            <p className="rounded-md border border-[#DC2626] bg-red-50 px-3 py-2 text-sm text-[#DC2626]">
              {error}
            </p>
          )}
          <div className="space-y-2">
            {MODES.map((m) => (
              <label
                key={m.key}
                className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 ${
                  mode === m.key
                    ? 'border-[#0066B3] bg-[#EFF6FF]'
                    : 'border-[#E5E7EB] hover:bg-[#F9FAFB]'
                }`}
              >
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === m.key}
                  onChange={() => setMode(m.key)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#0066B3]"
                />
                <span>
                  <span className="block text-sm font-medium">{m.title}</span>
                  <span className="block text-xs text-[#6B7280]">
                    {m.key === 'clear' && existingCount !== null
                      ? `ลบ Part ทั้งหมด ${existingCount} รายการก่อน แล้วนำเข้าใหม่ (กู้คืนไม่ได้)`
                      : m.desc}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AdminSecretField secret={secret} required={adminRequired} onChange={setSecret} />
            <div className="ml-auto">
              <Button onClick={() => setConfirmOpen(true)} disabled={files.length === 0 || busy}>
                {busy ? (
                  <>
                    <Spinner size={16} />
                    กำลังนำเข้า…
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    นำเข้า {files.length} ไฟล์
                  </>
                )}
              </Button>
            </div>
          </div>
          <p className="text-xs text-[#6B7280]">
            ระบบอ่าน tab DB กับ tab ฟอร์มแบบเดียวกับสคริปต์นำเข้าต้นฉบับ
            (รหัส/ชื่อ/วันที่จาก DB, จุดวัดจากฟอร์ม, วันหมดอายุคำนวณ Start+180 เอง)
          </p>
        </div>
      </Card>

      {/* ผลลัพธ์ */}
      <AnimatePresence initial={false}>
      {result && (
        <motion.div
          key="result-card"
          {...fadeUp}
        >
        <Card>
          <CardHeader
            icon={<CheckCircle2 size={16} />}
            title={`นำเข้าสำเร็จ — ${result.files.length} ไฟล์`}
            actions={
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={resetBatch}>
                  นำเข้าชุดใหม่
                </Button>
                <Link to="/parts">
                  <Button variant="outline" size="sm">
                    ไปดูรายการ
                  </Button>
                </Link>
              </div>
            }
          />
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'อ่านได้', value: result.parsed, color: 'text-[#111111]' },
                { label: 'สร้างใหม่', value: result.created, color: 'text-[#0066B3]' },
                { label: 'อัปเดต', value: result.updated, color: 'text-[#2563EB]' },
                { label: 'ข้าม', value: result.skipped, color: 'text-[#D97706]' },
                ...(result.mode === 'clear'
                  ? [{ label: 'ล้างเดิม', value: result.cleared, color: 'text-[#DC2626]' }]
                  : []),
              ].map((c) => (
                <div key={c.label} className="rounded-md border border-[#E5E7EB] px-3 py-2 text-center">
                  <div className={`text-2xl font-bold ${c.color}`}>
                    <CountUp value={c.value} />
                  </div>
                  <div className="text-xs text-[#6B7280]">{c.label}</div>
                </div>
              ))}
            </div>
            {Object.keys(result.byGroup).length > 0 && (
              <p className="text-sm text-[#6B7280]">
                แยกตามกลุ่ม:{' '}
                {Object.entries(result.byGroup)
                  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
                  .map(([g, n]) => `${g} ${n}`)
                  .join(' · ')}
              </p>
            )}
            {result.errors.length > 0 && (
              <div>
                <p className="mb-1 flex items-center gap-1 text-sm font-medium text-[#DC2626]">
                  <AlertTriangle size={14} /> บันทึกไม่ได้ ({result.errors.length})
                </p>
                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-xs">
                  {result.errors.map((e, i) => (
                    <li key={i} className="font-mono">
                      {e.part_no}: <span className="font-sans">{e.error}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.warnings.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-medium text-[#D97706]">
                  คำเตือนจากไฟล์ ({result.warnings.length})
                </p>
                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-xs">
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
        </motion.div>
      )}
      </AnimatePresence>

      {confirmOpen && (
        <Confirm
          title={`นำเข้า ${files.length} ไฟล์?`}
          message={`${modeDesc} ไฟล์: ${files
            .slice(0, 3)
            .map((f) => f.name)
            .join(', ')}${files.length > 3 ? ` และอีก ${files.length - 3} ไฟล์` : ''}`}
          confirmLabel="นำเข้า"
          tone={mode === 'clear' ? 'destructive' : 'default'}
          busy={busy}
          onConfirm={doImport}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
    </MotionConfig>
  );
}
