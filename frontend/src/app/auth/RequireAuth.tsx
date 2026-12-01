import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from './AuthContext';
import { setUnauthorizedHandler } from '../utils/apiClient';
import { Spinner } from '../components/Spinner';
import { toast } from '../components/Toast';
import { Button } from '../components/ui/button';

// useLocation() คืน path รวม basename (/pastmaster/...) — ตัดออกก่อนเก็บเป็นปลายทางหลัง login
function appPath(pathname: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (base && pathname.startsWith(base)) {
    const rest = pathname.slice(base.length);
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  return pathname;
}

// กันทั้งเว็บ: ยังไม่ login → เด้งไป /login (จำหน้าเดิมไว้ให้กลับมาหลัง login)
export function RequireAuth() {
  const { user, loading, needsSetup, loadError, retry, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = appPath(location.pathname);

  // token หมดอายุ/ถูกปิดบัญชี/เปลี่ยนรหัสระหว่างใช้งาน → เด้งไป login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      toast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      navigate('/login', { replace: true, state: { from } });
    });
    return () => setUnauthorizedHandler(null);
  }, [logout, navigate, from]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB]">
        <Spinner size={28} className="text-[#0066B3]" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F9FAFB] px-4 text-center">
        <p className="text-sm text-[#111111]">เชื่อมต่อ server ไม่ได้ ({loadError})</p>
        <Button type="button" variant="secondary" onClick={retry}>
          ลองใหม่
        </Button>
      </div>
    );
  }

  if (needsSetup || !user) {
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <Outlet />;
}
