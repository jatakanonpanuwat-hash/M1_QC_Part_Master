import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Spinner } from '../components/Spinner';
import logoUrl from '../../assets/minebeamitsumi-logo.png';

// ปลายทางหลัง login ต้องเป็น path ภายในเว็บเท่านั้น (กัน open redirect)
function safeFrom(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-[#111111]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#6B7280]">{hint}</span>}
    </label>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <img src={logoUrl} alt="MinebeaMitsumi" className="h-9 w-auto" />
        </div>
        <Card>
          <CardContent className="p-6">{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

// หน้า login — ถ้ายังไม่มีบัญชีในระบบเลยจะกลายเป็นฟอร์มสร้าง Admin คนแรกแทน
export function LoginPage() {
  const { user, loading, needsSetup, setupNeedsSecret, loadError, retry, login, setup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = safeFrom((location.state as { from?: string } | null)?.from);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adminSecret, setAdminSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <Centered>
        <div className="flex items-center justify-center py-8">
          <Spinner size={28} className="text-[#0066B3]" />
        </div>
      </Centered>
    );
  }

  if (loadError) {
    return (
      <Centered>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p className="text-sm text-[#111111]">เชื่อมต่อ server ไม่ได้ ({loadError})</p>
          <Button type="button" variant="secondary" onClick={retry}>
            ลองใหม่
          </Button>
        </div>
      </Centered>
    );
  }

  if (user) return <Navigate to={from} replace />;

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const onSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('รหัสผ่านสองช่องไม่ตรงกัน');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setup({
        username: username.trim(),
        password,
        display_name: displayName.trim() || username.trim(),
        ...(employeeId.trim() ? { employee_id: employeeId.trim() } : {}),
        ...(setupNeedsSecret ? { admin_secret: adminSecret } : {}),
      });
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างบัญชีไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centered>
      <h1 className="flex items-center gap-2 text-lg font-semibold text-[#111111]">
        {needsSetup ? <UserPlus size={20} className="text-[#0066B3]" /> : <LogIn size={20} className="text-[#0066B3]" />}
        {needsSetup ? 'สร้างบัญชี Admin คนแรก' : 'เข้าสู่ระบบ'}
      </h1>
      <p className="mt-1 text-sm text-[#6B7280]">
        {needsSetup ? 'ยังไม่มีบัญชีในระบบ — สร้างบัญชีผู้ดูแลก่อนเริ่มใช้งาน' : 'กรอกชื่อผู้ใช้กับรหัสผ่านเพื่อเข้าใช้งาน Part Master'}
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#DC2626]">
          {error}
        </p>
      )}

      {needsSetup ? (
        <form onSubmit={onSetup} className="mt-4 flex flex-col gap-3">
          <Field label="ชื่อผู้ใช้" hint="a-z, 0-9, . _ - ยาว 3-40 ตัว">
            <Input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoFocus />
          </Field>
          <Field label="ชื่อที่แสดง">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="เช่น สมชาย ใจดี" autoComplete="nickname" />
          </Field>
          <Field label="รหัสพนักงาน (ไม่บังคับ)">
            <Input value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="รหัสผ่าน" hint="อย่างน้อย 6 ตัว">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete="new-password" />
          </Field>
          <Field label="ยืนยันรหัสผ่าน">
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={6} autoComplete="new-password" />
          </Field>
          {setupNeedsSecret && (
            <Field label="รหัสผู้ดูแล (ADMIN_SECRET)" hint="server ตั้งรหัสนี้ไว้ — ต้องกรอกให้ตรง">
              <Input type="password" value={adminSecret} onChange={(e) => setAdminSecret(e.target.value)} required autoComplete="off" />
            </Field>
          )}
          <Button type="submit" disabled={busy} className="mt-1 w-full">
            {busy ? <Spinner size={16} /> : <KeyRound size={16} />}
            สร้างบัญชีและเข้าสู่ระบบ
          </Button>
        </form>
      ) : (
        <form onSubmit={onLogin} className="mt-4 flex flex-col gap-3">
          <Field label="ชื่อผู้ใช้">
            <Input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoFocus />
          </Field>
          <Field label="รหัสผ่าน">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          <Button type="submit" disabled={busy} className="mt-1 w-full">
            {busy ? <Spinner size={16} /> : <LogIn size={16} />}
            เข้าสู่ระบบ
          </Button>
        </form>
      )}
    </Centered>
  );
}
