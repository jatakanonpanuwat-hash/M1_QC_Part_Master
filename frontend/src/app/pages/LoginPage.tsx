import { useEffect, useRef, useState } from 'react';
import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Check, Eye, EyeOff, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { DURATION, EASE_OUT } from '../lib/motion';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Spinner } from '../components/Spinner';
import { register as apiRegister } from '../utils/apiClient';
import logoUrl from '../../assets/part-master-logo.png';
import panelUrl from '../../assets/login-side.jpg';
import HalftoneReveal from '../components/HalftoneReveal';

// ปลายทางหลัง login ต้องเป็น path ภายในเว็บเท่านั้น (กัน open redirect)
function safeFrom(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// แอนิเมชันเข้า: พ่อไล่จังหวะลูกทีละชิ้น (โลโก้ → หัวข้อ → ช่องกรอก → ปุ่ม)
const stagger: Variants = { hide: {}, show: { transition: { staggerChildren: 0.06 } } };
const rise: Variants = {
  hide: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <motion.label variants={rise} className="block">
      <span className="mb-1 block text-sm text-[#111111]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#6B7280]">{hint}</span>}
    </motion.label>
  );
}

// ช่องรหัสผ่านแบบมีปุ่มดวงตา — กดเพื่อดูรหัสชั่วคราว กดอีกทีเพื่อซ่อน
function PasswordInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className={className ? `${className} pr-10` : 'pr-10'} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
        title={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#6B7280] hover:text-[#0066B3]"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <img src={logoUrl} alt="Part Master" className="h-24 w-auto" />
        </div>
        <Card>
          <CardContent className="p-6">{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

// จอแบ่งครึ่ง — ซ้ายรูปโปสเตอร์เต็มแผง (จอใหญ่) ขวาฟอร์ม (มือถือเหลือแค่ฟอร์ม + โลโก้)
// (รูปมีตัวหนังสือในตัวแล้ว เลยไม่วางข้อความทับ)
function SplitShell({ children }: { children: ReactNode }) {
  // ฝั่งซ้ายเป็น halftone ที่เลื่อนเมาส์แล้วเผยรูปจริง — รูปธรรมดาอยู่ข้างใต้เป็น fallback
  // ให้เบราว์เซอร์ที่ไม่มี WebGL2, จอเล็กไม่เปิด WebGL เพื่อประหยัดแบต
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 1024px)').matches ?? true);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: DURATION.slow, ease: EASE_OUT }}
        className="relative hidden overflow-hidden bg-[#0066B3] lg:block"
      >
        <img
          src={panelUrl}
          alt="มินีแบมิซูมิ มุ่งมั่นสร้างคุณค่า เพื่อการพัฒนาอย่างยั่งยืน"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {wide && (
          <div className="absolute inset-0">
            <HalftoneReveal
              src={panelUrl}
              mode="mono"
              shape="dot"
              cellSize={6}
              angle={45}
              inkColor="#0066B3"
              paperColor="#ffffff"
              revealRadius={160}
            />
          </div>
        )}
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT }}
        className="flex items-center justify-center bg-[#F9FAFB] px-4 py-10"
      >
        <div className="w-full max-w-sm">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className="mb-6 flex justify-center"
          >
            <img src={logoUrl} alt="Part Master" className="h-16 w-auto max-w-full lg:h-20" />
          </motion.div>
          <Card>
            <CardContent className="p-6">{children}</CardContent>
          </Card>
        </div>
      </motion.div>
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
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [registered, setRegistered] = useState<string | null>(null); // ชื่อผู้ใช้ที่สมัครสำเร็จ (รอ Admin เปิดใช้)
  const [succeeded, setSucceeded] = useState(false); // ล็อกอินผ่าน — ปุ่มเป็นติ๊กถูกเขียว
  const [leaving, setLeaving] = useState(false); // จอจางออกก่อนเข้าเว็บ
  const reducedMotion = useReducedMotion();
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
  }, []);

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

  if (user && !succeeded && !leaving) return <Navigate to={from} replace />;

  // เข้าสู่ระบบสำเร็จ — ปุ่มติ๊กถูกแป๊บนึง แล้วจอล็อกอินจางออกก่อนเข้าเว็บ
  // (OS เปิดลดแอนิเมชัน = เข้าเลยไม่รอ; ออกจากหน้านี้กลางคัน = ไม่ดึงกลับ)
  const celebrateAndGo = async () => {
    if (reducedMotion || !mounted.current) {
      if (mounted.current) navigate(from, { replace: true });
      return;
    }
    setBusy(false);
    setSucceeded(true);
    await wait(650);
    if (!mounted.current) return;
    setLeaving(true);
    await wait(350);
    if (mounted.current) navigate(from, { replace: true });
  };

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      await celebrateAndGo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const onRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('รหัสผ่านสองช่องไม่ตรงกัน');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await apiRegister({
        username: username.trim(),
        password,
        display_name: username.trim(),
        ...(employeeId.trim() ? { employee_id: employeeId.trim() } : {}),
      });
      setRegistered(r.user.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สมัครสมาชิกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  // สลับระหว่างฟอร์ม login / ลงทะเบียน — ล้างรหัสกับ error ทุกครั้งกันค่าค้างข้ามฟอร์ม
  const goRegister = () => {
    setMode('register');
    setPassword('');
    setConfirm('');
    setError(null);
  };
  const goLogin = () => {
    setMode('login');
    setRegistered(null);
    setPassword('');
    setConfirm('');
    setError(null);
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
      await celebrateAndGo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างบัญชีไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const showRegister = !needsSetup && mode === 'register';

  return (
    <motion.div
      animate={{ opacity: leaving ? 0 : 1, y: leaving ? -10 : 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
    >
    <SplitShell>
      <motion.div variants={stagger} initial="hide" animate="show">
        <motion.h1 variants={rise} className="flex items-center gap-2 text-lg font-semibold text-[#111111]">
          {needsSetup || showRegister
            ? <UserPlus size={20} className="text-[#0066B3]" />
            : <LogIn size={20} className="text-[#0066B3]" />}
          {needsSetup ? 'สร้างบัญชี Admin คนแรก' : showRegister ? 'ลงทะเบียน' : 'เข้าสู่ระบบ'}
        </motion.h1>
        <motion.p variants={rise} className="mt-1 text-sm text-[#6B7280]">
          {needsSetup
            ? 'ยังไม่มีบัญชีในระบบ — สร้างบัญชีผู้ดูแลก่อนเริ่มใช้งาน'
            : showRegister
              ? 'สมัครเป็น Editor — ส่งแล้วรอ Admin เปิดใช้งานบัญชี'
              : 'กรอกชื่อผู้ใช้กับรหัสผ่านเพื่อเข้าใช้งาน Part Master'}
        </motion.p>

        {error && (
          <motion.p
            role="alert"
            variants={rise}
            className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#DC2626]"
          >
            {error}
          </motion.p>
        )}

        {needsSetup ? (
          <motion.form variants={stagger} onSubmit={onSetup} className="mt-4 flex flex-col gap-3">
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
            <motion.div variants={rise} className="mt-1">
              <Button
                type="submit"
                disabled={busy || succeeded}
                className={succeeded ? 'w-full bg-green-600 hover:bg-green-700' : 'w-full'}
              >
                {succeeded ? <Check size={16} /> : busy ? <Spinner size={16} /> : <KeyRound size={16} />}
                {succeeded ? 'สำเร็จ!' : 'สร้างบัญชีและเข้าสู่ระบบ'}
              </Button>
            </motion.div>
          </motion.form>
        ) : showRegister ? (
          registered ? (
            <div className="mt-4 flex flex-col items-center gap-3 py-2 text-center">
              <p role="status" className="w-full rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                สมัครสมาชิกสำเร็จ! บัญชี <span className="font-mono font-medium">{registered}</span> กำลังรอ
                Admin เปิดใช้งาน — แล้วค่อยกลับมาเข้าสู่ระบบ
              </p>
              <Button type="button" variant="secondary" onClick={goLogin}>
                กลับไปหน้าเข้าสู่ระบบ
              </Button>
            </div>
          ) : (
            <motion.form variants={stagger} onSubmit={onRegister} className="mt-4 flex flex-col gap-3">
              <Field label="ชื่อผู้ใช้" hint="a-z, 0-9, . _ - ยาว 3-40 ตัว">
                <Input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoFocus />
              </Field>
              <Field label="รหัสพนักงาน (ไม่บังคับ)">
                <Input value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="รหัสผ่าน" hint="อย่างน้อย 6 ตัว">
                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete="new-password" />
              </Field>
              <Field label="ยืนยันรหัสผ่าน">
                <PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={6} autoComplete="new-password" />
              </Field>
              <motion.div variants={rise} className="mt-1">
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? <Spinner size={16} /> : <UserPlus size={16} />}
                  สมัครสมาชิก
                </Button>
              </motion.div>
              <motion.p variants={rise} className="text-center text-sm text-[#6B7280]">
                มีบัญชีแล้ว?{' '}
                <button type="button" onClick={goLogin} className="font-medium text-[#0066B3] hover:underline">
                  เข้าสู่ระบบ
                </button>
              </motion.p>
            </motion.form>
          )
        ) : (
          <motion.form variants={stagger} onSubmit={onLogin} className="mt-4 flex flex-col gap-3">
            <Field label="ชื่อผู้ใช้">
              <Input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoFocus />
            </Field>
            <Field label="รหัสผ่าน">
              <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            </Field>
            <motion.div variants={rise} className="mt-1">
              <Button
                type="submit"
                disabled={busy || succeeded}
                className={succeeded ? 'w-full bg-green-600 hover:bg-green-700' : 'w-full'}
              >
                {succeeded ? <Check size={16} /> : busy ? <Spinner size={16} /> : <LogIn size={16} />}
                {succeeded ? 'สำเร็จ!' : 'เข้าสู่ระบบ'}
              </Button>
            </motion.div>
            <motion.p variants={rise} className="text-center text-sm text-[#6B7280]">
              ยังไม่มีบัญชี?{' '}
              <button type="button" onClick={goRegister} className="font-medium text-[#0066B3] hover:underline">
                ลงทะเบียน
              </button>
            </motion.p>
          </motion.form>
        )}
      </motion.div>
    </SplitShell>
    </motion.div>
  );
}
