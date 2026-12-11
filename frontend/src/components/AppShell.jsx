import { LogOut, QrCode, Shield, UserCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

const ROLE_LABELS = {
  USER: 'بوابة المواطن',
  OFFICER: 'بوابة رجل المرور',
  ADMIN: 'لوحة الإدارة الرقابية',
};

export function AppShell({ children, subtitle }) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    const currentRole = user?.role;
    logout();
    if (currentRole === 'ADMIN') navigate('/admin/login');
    else if (currentRole === 'OFFICER') navigate('/officer/login');
    else navigate('/');
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 flex flex-col">
      <header className="no-print sticky top-0 z-30 bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
              <Shield className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base tracking-tight">حقك تعرف</span>
                {user?.role && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-emerald-400 border border-zinc-700">
                    {ROLE_LABELS[user.role] || user.role}
                  </span>
                )}
              </div>
              {subtitle && <p className="text-xs text-zinc-400">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/verify"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 transition"
            >
              <QrCode className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">التحقق من إيصال</span>
            </Link>

            {user && (
              <>
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span className="font-semibold text-zinc-100">{user.name}</span>
                  {user.badgeNumber && (
                    <span className="font-mono text-zinc-400">({user.badgeNumber})</span>
                  )}
                </div>

                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600/15 text-rose-300 hover:bg-rose-600 hover:text-white border border-rose-500/30 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>خروج</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
