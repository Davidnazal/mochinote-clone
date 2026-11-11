import { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useDevice } from '../../context/DeviceContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { deviceState, isOnline, isDemoMode } = useDevice();
  const { theme, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const location = useLocation();

  const isLoginPage = location.pathname === '/login';

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
  };

  const navLinks = [
    {
      to: '/',
      label: 'Beranda',
      icon: 'dashboard',
    },
    {
      to: '/meeting/live',
      label: 'Rapat Berlangsung',
      icon: 'radio_button_checked',
    },
  ];

  const getStatusBadge = () => {
    if (!isOnline) {
      return {
        label: 'Alat Terputus',
        color: 'text-outline',
        dotColor: 'bg-outline',
        pingColor: 'bg-outline/50',
      };
    }
    switch (deviceState) {
      case 'listening':
        return {
          label: 'Sedang Merekam',
          color: 'text-secondary',
          dotColor: 'bg-secondary',
          pingColor: 'bg-secondary',
        };
      case 'processing':
        return {
          label: 'Membuat Ringkasan...',
          color: 'text-tertiary',
          dotColor: 'bg-tertiary',
          pingColor: 'bg-tertiary',
        };
      case 'muted':
        return {
          label: 'Mikrofon Mati',
          color: 'text-error',
          dotColor: 'bg-error',
          pingColor: 'bg-error',
        };
      case 'idle':
      default:
        return {
          label: 'Alat Siap',
          color: 'text-emerald-500 dark:text-emerald-400',
          dotColor: 'bg-emerald-500 dark:bg-emerald-400',
          pingColor: 'bg-emerald-500 dark:bg-emerald-400',
        };
    }
  };

  const status = getStatusBadge();

  return (
    <header className="sticky top-0 w-full z-50 glass-nav transition-colors duration-200">
      <div className="max-w-[1520px] mx-auto h-16 w-full px-margin md:px-margin-lg lg:px-gutter-lg flex items-center justify-between">
        {/* Brand & Desktop Navigation */}
        <div className="flex items-center gap-space-lg">
          <Link
            to="/"
            className="flex items-center gap-space-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl p-1"
          >
            <div className="w-9 h-9 rounded-xl glass-subtle flex items-center justify-center group-hover:scale-105 transition-transform shadow-sm">
              <span className="material-symbols-outlined text-primary text-[20px]">graphic_eq</span>
            </div>
            <span className="font-title-md text-title-md text-on-surface font-bold tracking-tight">
              Mochi
            </span>
          </Link>

          {/* Desktop Nav */}
          {!isLoginPage && (
            <nav className="hidden md:flex items-center gap-1 md:gap-space-xs" aria-label="Navigasi Utama">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  className={({ isActive }) =>
                    `px-3.5 py-1.5 md:px-space-md md:py-space-xs rounded-lg font-body-semibold text-body-semibold transition-all ${
                      isActive
                        ? 'glass-panel text-on-surface font-semibold shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-white/40 dark:hover:bg-white/5'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {/* Status and Controls */}
        <div className="flex items-center gap-space-sm sm:gap-space-md">
          {!isLoginPage && (
            <>
              {/* Live Indicator Pill */}
              <div className="flex items-center gap-space-xs px-space-md py-1 rounded-full glass-subtle relative">
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full ${status.pingColor} opacity-75`}
                  ></span>
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${status.dotColor}`}></span>
                </span>
                <span className={`font-label-sm text-label-sm ${status.color} font-medium`}>
                  {status.label}
                </span>
              </div>

              {/* Demo Mode Badge */}
              {isDemoMode && (
                <div className="hidden sm:flex items-center gap-space-xs px-space-sm py-1 rounded-full glass-subtle">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary"></span>
                  <span className="font-caption-mono text-[11px] text-tertiary tracking-wider font-semibold">
                    MODE SIMULASI
                  </span>
                </div>
              )}
            </>
          )}

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 min-h-[36px] min-w-[36px] rounded-full glass-subtle flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:scale-105 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 shadow-sm"
            title={theme === 'dark' ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
            aria-label={theme === 'dark' ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
          >
            <span className="material-symbols-outlined text-[20px] transition-transform duration-300 hover:rotate-45">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          {!isLoginPage && (
            <>
              {/* User Account Controls */}
              {user ? (
                <>
                  {/* Desktop Account Badge */}
                  <div className="hidden md:flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-full glass-subtle border border-white/40 dark:border-white/10 shadow-sm">
                    <div
                      className="w-7 h-7 min-w-[28px] min-h-[28px] rounded-full bg-primary text-on-primary font-bold text-xs flex items-center justify-center shadow-sm select-none"
                      title={user.email || 'Akun Pengguna'}
                    >
                      {user.email?.charAt(0).toUpperCase() || 'U'}
                    </div>
                    <span
                      className="max-w-[120px] truncate text-xs font-medium text-on-surface-variant"
                      title={user.email || ''}
                    >
                      {user.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-7 h-7 min-w-[28px] min-h-[28px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      title="Keluar"
                      aria-label="Keluar dari akun"
                    >
                      <span className="material-symbols-outlined text-[18px]">logout</span>
                    </button>
                  </div>

                  {/* Mobile Avatar Circle */}
                  <div
                    className="md:hidden w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-primary text-on-primary font-bold text-xs flex items-center justify-center shadow-sm select-none"
                    title={user.email || 'Akun Pengguna'}
                  >
                    {user.email?.charAt(0).toUpperCase() || 'U'}
                  </div>
                </>
              ) : (
                <div className="w-9 h-9 min-h-[36px] min-w-[36px] rounded-full bg-primary/90 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-sm">
                  <span className="material-symbols-outlined text-on-primary text-[20px]">person</span>
                </div>
              )}

              {/* Mobile menu trigger */}
              <button
                type="button"
                className="md:hidden p-2 min-h-[40px] min-w-[40px] rounded-lg text-on-surface-variant hover:text-on-surface glass-subtle flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label="Toggle Menu"
              >
                <span className="material-symbols-outlined text-[24px]">
                  {mobileMenuOpen ? 'close' : 'menu'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {!isLoginPage && mobileMenuOpen && (
        <div className="md:hidden border-t border-white/40 dark:border-white/10 glass-panel px-4 py-3 space-y-1">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-container-high text-on-surface font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`
              }
            >
              <span className="material-symbols-outlined text-[18px]">{link.icon}</span>
              <span>{link.label}</span>
            </NavLink>
          ))}
          {isDemoMode && (
            <div className="px-3 py-2 text-xs font-mono text-tertiary flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-tertiary"></span>
              <span>Demo Mode Aktif (Tombol D)</span>
            </div>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
              <span>Tema: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </div>
            <span className="text-xs px-2 py-0.5 rounded bg-surface-container-high text-primary font-medium">
              Ubah
            </span>
          </button>

          {user && (
            <div className="pt-2 mt-2 border-t border-white/40 dark:border-white/10 space-y-2">
              <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-on-surface-variant">
                <div
                  className="w-6 h-6 rounded-full bg-primary text-on-primary font-bold text-xs flex items-center justify-center shadow-sm select-none shrink-0"
                >
                  {user.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <span className="truncate font-medium">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-error hover:bg-error/10 transition-colors"
                aria-label="Keluar dari akun"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                <span>Keluar (Logout)</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
