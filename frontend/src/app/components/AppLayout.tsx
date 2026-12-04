import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  BookOpen,
  ChevronDown,
  History,
  Import,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Printer,
  ScrollText,
  Table2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { DURATION, EASE_IN, EASE_OUT, dropdown } from '../lib/motion';
import { Toaster } from './Toast';
import { NotificationBell } from './NotificationBell';
import GooeyNav from './GooeyNav';
import { AppSelect } from './ui/app-select';
import { useAuth } from '../auth/AuthContext';
import logoUrl from '../../assets/part-master-logo.png';

type MenuItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end: boolean;
  adminOnly?: boolean;
};

const MENUS: MenuItem[] = [
  { to: '/', label: 'แดชบอร์ด', icon: LayoutDashboard, end: true },
  { to: '/parts', label: 'รายการ Part Master', icon: Table2, end: false },
  { to: '/print', label: 'พิมพ์', icon: Printer, end: false },
  { to: '/print-history', label: 'ประวัติการพิมพ์', icon: ScrollText, end: false },
  { to: '/manual', label: 'คู่มือ', icon: BookOpen, end: false },
];

// เมนูรองในดรอปดาวน์ Other
const OTHER_MENUS: MenuItem[] = [
  { to: '/import', label: 'นำเข้า', icon: Import, end: false },
  { to: '/users', label: 'จัดการผู้ใช้', icon: Users, end: false, adminOnly: true },
  { to: '/trash', label: 'ถังขยะ', icon: Trash2, end: false },
  { to: '/logs', label: 'Log', icon: History, end: false },
  { to: '/about', label: 'เกี่ยวกับ', icon: Info, end: false },
];

type User = NonNullable<ReturnType<typeof useAuth>['user']>;

function RoleBadge({ role }: { role: User['role'] }) {
  const isAdmin = role === 'admin';
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 ${
        isAdmin ? 'bg-[#EFF6FF] text-[#0066B3]' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {isAdmin ? 'Admin' : 'Editor'}
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0066B3] text-sm font-semibold text-white">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** ปุ่มโปรไฟล์ + ดรอปดาวน์ (ชื่อ, สิทธิ์, ออกจากระบบ) */
function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-md pl-1 pr-2 hover:bg-[#F9FAFB]"
      >
        <Avatar name={user.display_name} />
        <span className="hidden max-w-32 truncate text-sm font-medium text-[#111111] xl:block">
          {user.display_name}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-[#6B7280] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            {...dropdown}
            className="absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-lg border border-[#E5E7EB] bg-white shadow-lg"
          >
            <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
              <Avatar name={user.display_name} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-[#111111]">{user.display_name}</div>
                <div className="truncate text-xs text-[#6B7280]">{user.username}</div>
              </div>
              <RoleBadge role={user.role} />
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={onLogout}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#DC2626]"
            >
              <LogOut size={16} className="shrink-0" />
              ออกจากระบบ
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  // เปลี่ยนหน้าแล้วปิดเมนูมือถือ
  useEffect(() => setMobileOpen(false), [pathname]);

  // เมนูจัดการผู้ใช้เห็นเฉพาะ Admin
  const show = (items: MenuItem[]) =>
    user?.role === 'admin' ? items : items.filter((m) => !m.adminOnly);
  const visibleMenus = show(MENUS);
  const visibleOther = show(OTHER_MENUS);

  // GooeyNav ชี้เมนูหลักตาม path (ตรรกะเดียวกับ NavLink end) — อยู่เมนูรอง = ซ่อนเม็ดสี
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const appPath = base && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname;
  const gooIndex = visibleMenus.findIndex((m) =>
    m.end ? appPath === m.to : appPath === m.to || appPath.startsWith(`${m.to}/`)
  );
  const gooMatched = gooIndex >= 0;
  // เมนูรองที่ตรงกับ path ปัจจุบัน (ไม่ตรงเลย = โชว์คำว่า Other)
  const otherMatch = visibleOther.find((m) => appPath === m.to || appPath.startsWith(`${m.to}/`));
  const otherTo = otherMatch?.to ?? '';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#111111]">
      {/* แถบบน — [โลโก้ | เมนู] ........ [สร้าง Part ใหม่] [โปรไฟล์] */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          {/* ซ้าย: โลโก้ */}
          <Link to="/" className="flex shrink-0 items-center">
            <img src={logoUrl} alt="Part Master" className="h-7 w-auto sm:h-8" />
          </Link>

          <span className="hidden h-6 w-px bg-[#E5E7EB] lg:block" aria-hidden />

          {/* กลาง: เมนูหลัก — แถบพื้นหลังเลื่อนตามเมนูที่เลือก */}
          <MotionConfig reducedMotion="user">
            <nav className="hidden items-center gap-1 lg:flex" aria-label="เมนูหลัก">
              <GooeyNav
                size="sm"
                items={visibleMenus.map((m) => ({
                  label: m.label,
                  icon: <m.icon size={14} />,
                }))}
                initialActiveIndex={Math.max(0, gooIndex)}
                activeIndex={gooMatched ? gooIndex : 0}
                onChange={(index) => navigate(visibleMenus[index].to)}
                theme="light"
                color={gooMatched ? '#0066B3' : 'rgba(0,0,0,0)'}
                activeTextColor={gooMatched ? '#ffffff' : '#4B5563'}
              />
              {visibleOther.length > 0 && (
                <AppSelect
                  value={otherTo}
                  onChange={(v) => navigate(v)}
                  ariaLabel="เมนูรอง"
                  placeholder="Other"
                  menuWidth={208}
                  options={visibleOther.map((m) => ({
                    value: m.to,
                    label: (
                      <span className="flex items-center gap-2">
                        <m.icon size={14} />
                        {m.label}
                      </span>
                    ),
                  }))}
                />
              )}
            </nav>
          </MotionConfig>

          {/* ขวา: ปุ่มสร้าง + โปรไฟล์ */}
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/parts/new"
              title="สร้าง Part ใหม่"
              className="hidden h-9 items-center gap-1 whitespace-nowrap rounded-md bg-[#0066B3] px-3 text-sm font-medium text-white shadow-sm transition-transform hover:bg-[#005494] active:scale-[0.97] sm:inline-flex"
            >
              <Plus size={16} className="shrink-0" />
              <span className="hidden xl:inline">สร้าง Part ใหม่</span>
            </Link>

            {user && <NotificationBell />}

            {user && (
              <div className="hidden lg:block">
                <UserMenu user={user} onLogout={handleLogout} />
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="rounded-md p-2 text-[#6B7280] hover:bg-[#F9FAFB] lg:hidden"
              aria-expanded={mobileOpen}
              title={mobileOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* เมนูมือถือ/แท็บเล็ต — แผงดรอปดาวน์ใต้แถบบน */}
        <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.div
            key="mobile-menu"
            className="overflow-hidden border-t border-[#E5E7EB] bg-white lg:hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1, transition: { duration: DURATION.base, ease: EASE_OUT } }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: EASE_IN } }}
          >
          <div className="px-4 pb-3 pt-2">
            {user && (
              <div className="mb-2 flex items-center gap-3 rounded-md bg-[#F9FAFB] px-3 py-2.5">
                <Avatar name={user.display_name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{user.display_name}</div>
                  <div className="truncate text-xs text-[#6B7280]">{user.username}</div>
                </div>
                <RoleBadge role={user.role} />
              </div>
            )}

            <nav className="flex flex-col gap-0.5">
              {visibleMenus.map((m) => (
                <NavLink
                  key={m.to}
                  to={m.to}
                  end={m.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm ${
                      isActive
                        ? 'bg-[#EFF6FF] font-medium text-[#0066B3]'
                        : 'text-[#111111] hover:bg-[#F9FAFB]'
                    }`
                  }
                >
                  <m.icon size={18} className="shrink-0" />
                  {m.label}
                </NavLink>
              ))}
            </nav>

            {visibleOther.length > 0 && (
              <div className="mt-2 border-t border-[#E5E7EB] pt-2">
                <p className="px-3 pb-1 text-xs text-[#6B7280]">Other</p>
                <nav className="flex flex-col gap-0.5">
                  {visibleOther.map((m) => (
                    <NavLink
                      key={m.to}
                      to={m.to}
                      end={m.end}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm ${
                          isActive
                            ? 'bg-[#EFF6FF] font-medium text-[#0066B3]'
                            : 'text-[#111111] hover:bg-[#F9FAFB]'
                        }`
                      }
                    >
                      <m.icon size={18} className="shrink-0" />
                      {m.label}
                    </NavLink>
                  ))}
                </nav>
              </div>
            )}

            <div className="mt-2 flex flex-col gap-1 border-t border-[#E5E7EB] pt-2">
              <Link
                to="/parts/new"
                className="flex h-10 items-center justify-center gap-1 rounded-md bg-[#0066B3] px-3 text-sm font-medium text-white transition-transform hover:bg-[#005494] active:scale-[0.97] sm:hidden"
              >
                <Plus size={16} className="shrink-0" />
                สร้าง Part ใหม่
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#DC2626]"
                >
                  <LogOut size={18} className="shrink-0" />
                  ออกจากระบบ
                </button>
              )}
            </div>
          </div>
          </motion.div>
        )}
        </AnimatePresence>
      </header>

      <main className="w-full flex-1 px-4 py-6 sm:px-6">
        {/* เปลี่ยนหน้าแล้วเนื้อหาจางเข้า (opacity อย่างเดียว — ไม่ใช้ transform เพื่อไม่ให้ popup/ปุ่มที่ fixed ในหน้าเพี้ยน) */}
        <motion.div
          key={pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
        >
          <Outlet />
        </motion.div>
      </main>

      <Toaster />
    </div>
  );
}
