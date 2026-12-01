import { useEffect, useState } from 'react';
import { getAdminMode } from '../utils/apiClient';
import { useAuth } from '../auth/AuthContext';
import { Input } from './ui/input';

// รหัสผู้ดูแล — แสดงช่องกรอกเฉพาะตอน server ต้องใช้ (ตั้ง ADMIN_SECRET หรือมีบัญชีผู้ใช้แล้ว)
// จำไว้ใน sessionStorage จนกว่าจะปิดแท็บ
const KEY = 'pastmaster:admin-secret';

export function loadAdminSecret(): string {
  try {
    return sessionStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
}

export function useAdminSecret(): [string, boolean, (v: string) => void] {
  const { user } = useAuth();
  const [secret, setSecret] = useState(loadAdminSecret);
  const [required, setRequired] = useState(false);

  useEffect(() => {
    getAdminMode()
      .then((m) => setRequired(m.required))
      .catch(() => setRequired(false));
  }, []);

  const save = (v: string) => {
    setSecret(v);
    try {
      sessionStorage.setItem(KEY, v);
    } catch {
      /* จำไม่ได้ ใช้ได้จนเปลี่ยนหน้า */
    }
  };

  // login แล้วใช้ token แทนรหัส — ซ่อนช่องกรอก (ยังส่ง header เดิมไป เผื่อ server ตั้ง ADMIN_SECRET)
  return [secret, required && !user, save];
}

export function AdminSecretField({
  secret,
  required,
  onChange,
}: {
  secret: string;
  required: boolean;
  onChange: (v: string) => void;
}) {
  if (!required) return null;
  return (
    <div className="flex items-center gap-2">
      <label className="shrink-0 text-sm text-[#6B7280]">รหัสผู้ดูแล:</label>
      <Input
        type="password"
        value={secret}
        onChange={(e) => onChange(e.target.value)}
        placeholder="ใส่รหัสก่อนบันทึก"
        className="w-48"
      />
    </div>
  );
}
