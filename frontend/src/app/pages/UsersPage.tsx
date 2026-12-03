import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { Pencil, Plus, ShieldAlert, Trash2, UserPlus } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { backdrop, modalPanel, rowMotion } from '../lib/motion';
import { CountUp } from '../components/CountUp';
import { useAuth } from '../auth/AuthContext';
import {
  createUser,
  deleteUser,
  getUsers,
  updateUser,
  type AuthUser,
  type Role,
} from '../utils/apiClient';
import { formatDateThai } from '../lib/dates';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Confirm } from '../components/Confirm';
import { PageLoader } from '../components/PageLoader';
import { Spinner } from '../components/Spinner';
import { toast } from '../components/Toast';

function formatLogin(s: string | null): string {
  if (!s) return 'ยังไม่เคยเข้าใช้';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const date = formatDateThai(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  );
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} ${time}`;
}

function RoleBadge({ role }: { role: Role }) {
  const isAdmin = role === 'admin';
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
        isAdmin ? 'bg-[#EFF6FF] text-[#0066B3]' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {isAdmin ? 'Admin' : 'Editor'}
    </span>
  );
}


interface FormState {
  username: string;
  displayName: string;
  employeeId: string;
  role: Role;
  password: string;
  confirm: string;
  disabled: boolean;
}

const EMPTY_FORM: FormState = {
  username: '',
  displayName: '',
  employeeId: '',
  role: 'editor',
  password: '',
  confirm: '',
  disabled: false,
};

function toForm(u: AuthUser): FormState {
  return {
    username: u.username,
    displayName: u.display_name,
    employeeId: u.employee_id || '',
    role: u.role,
    password: '',
    confirm: '',
    disabled: u.disabled,
  };
}

// หน้าจัดการผู้ใช้ (Admin เท่านั้น) — เพิ่ม/แก้สิทธิ์/ปิดบัญชี/ตั้งรหัสใหม่/ลบ
export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AuthUser | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    getUsers()
      .then(setUsers)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่ได้'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

  if (me?.role !== 'admin') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <ShieldAlert size={28} className="text-[#D97706]" />
          <p className="text-sm font-medium text-[#111111]">หน้านี้สำหรับ Admin เท่านั้น</p>
          <Link to="/" className="text-sm text-[#0066B3] hover:underline">
            กลับไปหน้าแดชบอร์ด
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (loading) return <PageLoader columns={['ชื่อผู้ใช้', 'ชื่อที่แสดง', 'รหัสพนักงาน', 'สิทธิ์', 'สถานะ', 'เข้าสู่ระบบล่าสุด', 'จัดการ']} />;

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-[#DC2626]">{loadError}</p>
        <Button type="button" variant="secondary" onClick={reload}>
          ลองใหม่
        </Button>
      </div>
    );
  }

  const activeAdmins = users.filter((u) => u.role === 'admin' && !u.disabled);
  const isCreating = editing === 'new';
  const editUser = typeof editing === 'object' ? editing : null;
  const isSelf = !!editUser && !!me && editUser.id === me.id;
  // Admin ที่ใช้งานได้คนสุดท้าย — ห้ามลดสิทธิ์/ปิดบัญชี/ลบ (server กันไว้ด้วย)
  const isLastAdmin = !!editUser && editUser.role === 'admin' && !editUser.disabled && activeAdmins.length <= 1;
  const lockRole = isSelf || isLastAdmin;

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditing('new');
  };

  const openEdit = (u: AuthUser) => {
    setForm(toForm(u));
    setFormError(null);
    setEditing(u);
  };

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password && form.password !== form.confirm) {
      setFormError('รหัสผ่านสองช่องไม่ตรงกัน');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (isCreating) {
        await createUser({
          username: form.username.trim(),
          password: form.password,
          display_name: form.displayName.trim() || form.username.trim(),
          ...(form.employeeId.trim() ? { employee_id: form.employeeId.trim() } : {}),
          role: form.role,
        });
        toast(`เพิ่มผู้ใช้ ${form.username.trim()} แล้ว`);
      } else if (editUser) {
        await updateUser(editUser.id, {
          display_name: form.displayName.trim() || editUser.username,
          employee_id: form.employeeId.trim() ? form.employeeId.trim() : null,
          ...(lockRole ? {} : { role: form.role, disabled: form.disabled }),
          ...(form.password ? { password: form.password } : {}),
        });
        toast(`บันทึก ${editUser.username} แล้ว`);
      }
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteUser(deleteTarget.id);
      toast(`ลบผู้ใช้ ${deleteTarget.username} แล้ว`);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'mt-1';
  const selectClass =
    'pm-input mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-[#111111]';

  return (
    <MotionConfig reducedMotion="user">
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <UserPlus size={16} className="text-[#0066B3]" />
          ผู้ใช้ทั้งหมด <span className="text-[#0066B3]"><CountUp value={users.length} /></span>
        </h2>
        <Button size="sm" onClick={openCreate}>
          <Plus size={14} /> เพิ่มผู้ใช้
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-200 text-left text-sm">
          <thead>
            <tr className="border-b border-[#E5E7EB] text-xs text-[#6B7280]">
              <th className="px-4 py-2.5 font-medium">ชื่อผู้ใช้</th>
              <th className="px-4 py-2.5 font-medium">ชื่อที่แสดง</th>
              <th className="px-4 py-2.5 font-medium">รหัสพนักงาน</th>
              <th className="px-4 py-2.5 font-medium">สิทธิ์</th>
              <th className="px-4 py-2.5 font-medium">สถานะ</th>
              <th className="px-4 py-2.5 font-medium">เข้าสู่ระบบล่าสุด</th>
              <th className="px-4 py-2.5 text-right font-medium">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u, i) => {
              const self = !!me && u.id === me.id;
              const lastAdmin = u.role === 'admin' && !u.disabled && activeAdmins.length <= 1;
              const noDelete = self || lastAdmin;
              return (
                <motion.tr
                  key={u.id}
                  {...rowMotion(i)}
                  className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"
                >
                  <td className="px-4 py-2.5 font-mono text-[13px]">
                    {u.username}
                    {self && <span className="ml-2 text-xs text-[#6B7280]">(คุณ)</span>}
                  </td>
                  <td className="px-4 py-2.5">{u.display_name}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px]">{u.employee_id || '—'}</td>
                  <td className="px-4 py-2.5">
                    <RoleBadge role={u.role} />
                  </td>
                  <td className="px-4 py-2.5">
                    {u.disabled ? (
                      <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                        ปิดใช้งาน
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#0066B3]">
                        ใช้งาน
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-[13px] text-[#6B7280]">{formatLogin(u.last_login)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        title="แก้ไข"
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#0066B3]"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        disabled={noDelete}
                        title={self ? 'ลบบัญชีตัวเองไม่ได้' : lastAdmin ? 'ต้องมี Admin อย่างน้อย 1 คน' : 'ลบ'}
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-red-50 hover:text-[#DC2626] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#6B7280]"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ฟอร์มเพิ่ม/แก้ไข */}
      <AnimatePresence>
      {editing && (
        <motion.div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          {...backdrop}
        >
          <motion.div
            className="max-h-full w-full max-w-md overflow-y-auto rounded-md border border-[#E5E7EB] bg-white p-6"
            {...modalPanel}
          >
            <h3 className="text-base font-semibold">
              {isCreating ? 'เพิ่มผู้ใช้' : `แก้ไข ${editUser?.username}`}
            </h3>
            {isLastAdmin && (
              <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                บัญชีนี้เป็น Admin ที่ใช้งานได้คนสุดท้าย — เปลี่ยนสิทธิ์หรือปิดใช้งานไม่ได้
              </p>
            )}
            {formError && (
              <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#DC2626]">
                {formError}
              </p>
            )}
            <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
              {isCreating && (
                <label className="block text-sm text-[#111111]">
                  ชื่อผู้ใช้
                  <Input
                    value={form.username}
                    onChange={(e) => set({ username: e.target.value })}
                    required
                    minLength={3}
                    maxLength={40}
                    autoComplete="off"
                    autoFocus
                    className={inputClass}
                  />
                  <span className="mt-1 block text-xs text-[#6B7280]">a-z, 0-9, . _ - ยาว 3-40 ตัว</span>
                </label>
              )}
              <label className="block text-sm text-[#111111]">
                ชื่อที่แสดง
                <Input
                  value={form.displayName}
                  onChange={(e) => set({ displayName: e.target.value })}
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm text-[#111111]">
                รหัสพนักงาน
                <Input
                  value={form.employeeId}
                  onChange={(e) => set({ employeeId: e.target.value })}
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm text-[#111111]">
                สิทธิ์
                <select
                  value={form.role}
                  onChange={(e) => set({ role: e.target.value as Role })}
                  disabled={lockRole}
                  className={`${selectClass} disabled:opacity-50`}
                >
                  <option value="editor">Editor — เพิ่ม/แก้/ลบข้อมูล</option>
                  <option value="admin">Admin — ทุกอย่าง + จัดการผู้ใช้</option>
                </select>
                {isSelf && !isCreating && (
                  <span className="mt-1 block text-xs text-[#6B7280]">เปลี่ยนสิทธิ์บัญชีตัวเองไม่ได้</span>
                )}
              </label>
              <label className="block text-sm text-[#111111]">
                {isCreating ? 'รหัสผ่าน' : 'รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)'}
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => set({ password: e.target.value })}
                  required={isCreating}
                  minLength={isCreating || form.password ? 6 : undefined}
                  autoComplete="new-password"
                  className={inputClass}
                />
              </label>
              {(isCreating || form.password) && (
                <label className="block text-sm text-[#111111]">
                  ยืนยันรหัสผ่าน
                  <Input
                    type="password"
                    value={form.confirm}
                    onChange={(e) => set({ confirm: e.target.value })}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    className={inputClass}
                  />
                </label>
              )}
              {!isCreating && (
                <label className="flex items-center gap-2 text-sm text-[#111111]">
                  <input
                    type="checkbox"
                    checked={form.disabled}
                    onChange={(e) => set({ disabled: e.target.checked })}
                    disabled={lockRole}
                    className="h-4 w-4 shrink-0 accent-[#0066B3] disabled:opacity-50"
                  />
                  ปิดใช้งานบัญชีนี้
                </label>
              )}
              <div className="mt-1 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>
                  ยกเลิก
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy && <Spinner size={14} />}
                  {isCreating ? 'เพิ่มผู้ใช้' : 'บันทึก'}
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* ยืนยันลบ */}
      {deleteTarget && (
        <Confirm
          title={`ลบผู้ใช้ ${deleteTarget.username}?`}
          message="บัญชีจะหายไปทันทีและเข้าใช้งานไม่ได้อีก (ข้อมูล Part ที่เคยทำไว้ไม่หาย)"
          confirmLabel="ลบผู้ใช้"
          onConfirm={onDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={busy}
        />
      )}
    </Card>
    </MotionConfig>
  );
}
