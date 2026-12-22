import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { getInitials } from '../constants/assets';
import { useAdmin } from '../context/AdminContext';

interface AdminLayoutProps {
  title: string;
  breadcrumb: string;
  children: React.ReactNode;
  noPadding?: boolean;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/gis-map', label: 'Peta Sebaran GIS', icon: 'map' },
  { to: '/restaurants', label: 'Data Restoran', icon: 'storefront' },
  { to: '/menus', label: 'Menu Makanan', icon: 'restaurant_menu' },
  { to: '/orders', label: 'Pesanan & Kurir', icon: 'local_shipping', showPendingBadge: true },
] as const;

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  breadcrumb,
  children,
  noPadding = false,
}) => {
  const { adminUser, logout, pendingOrderCount, realtimeStatus, refreshAll, loading } = useAdmin();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const realtimeBadge =
    realtimeStatus === 'connected'
      ? {
          bg: 'bg-primary-tint text-on-primary-tint',
          dot: 'bg-secondary',
          label: 'Supabase PostGIS • Realtime Aktif',
        }
      : realtimeStatus === 'connecting'
        ? {
            bg: 'bg-warning-tint text-on-warning-tint',
            dot: 'bg-warning',
            label: 'Menghubungkan Supabase Realtime...',
          }
        : {
            bg: 'bg-error-tint text-on-error-tint',
            dot: 'bg-error',
            label: 'Koneksi Terputus • Klik Refresh',
          };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-canvas text-on-canvas">
      {/* Mobile Top Toggle Bar */}
      <div className="lg:hidden bg-primary text-on-primary px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-secondary flex items-center justify-center text-on-secondary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              eco
            </span>
          </div>
          <div>
            <p className="font-title text-title-md leading-tight">RasaLoka Admin</p>
            <p className="font-label text-[11px] text-primary-tint">GIS Backoffice</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Buka menu navigasi"
          className="p-2 rounded-md bg-secondary/70 text-on-secondary"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {mobileMenuOpen ? 'close' : 'menu'}
          </span>
        </button>
      </div>

      {/* Fixed Left Sidebar (248px, #1B4332) */}
      <aside
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden'
        } lg:flex w-full lg:w-sidebar-width shrink-0 bg-primary text-on-primary flex-col justify-between p-gutter-md lg:sticky lg:top-0 lg:h-screen overflow-y-auto`}
      >
        <div className="flex flex-col gap-gutter-lg">
          {/* Brand Logo */}
          <div className="hidden lg:flex items-center gap-3 px-2 pt-2">
            <div className="w-9 h-9 rounded-md bg-secondary flex items-center justify-center text-on-secondary shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                eco
              </span>
            </div>
            <div>
              <p className="font-title text-title-md text-on-primary">RasaLoka Admin</p>
              <p className="font-label text-label-sm text-primary-tint">GIS Backoffice</p>
            </div>
          </div>

          {/* 5 Navigation Items */}
          <nav aria-label="Navigasi utama" className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 px-3 py-2.5 rounded-md transition-colors duration-state-change ${
                    isActive
                      ? 'bg-secondary text-on-secondary'
                      : 'text-primary-tint hover:bg-secondary/60'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="font-label text-label-lg">{item.label}</span>
                </div>
                {'showPendingBadge' in item && item.showPendingBadge && pendingOrderCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-accent text-on-primary font-label text-label-sm tabular-nums">
                    {pendingOrderCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Admin Profile & Logout */}
        <div className="mt-gutter-lg pt-gutter-md border-t border-secondary flex flex-col gap-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center font-label text-label-md text-on-secondary shrink-0">
              {getInitials(adminUser?.nama ?? 'Admin RasaLoka')}
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-on-primary truncate">
                {adminUser?.nama ?? 'Admin RasaLoka'}
              </p>
              <p className="font-label text-label-sm text-primary-tint truncate">
                {adminUser?.email ?? 'admin@rasaloka.id'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2.5 px-3 py-2 rounded-md text-primary-tint hover:bg-secondary/60 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span className="font-label text-label-md">Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar (64px) */}
        <header className="min-h-[64px] bg-canvas border-b border-outline px-gutter-lg lg:px-gutter-xl py-3 flex flex-wrap items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex flex-col">
            <h1 className="font-headline text-headline-md text-on-canvas">{title}</h1>
            <p className="font-label text-label-sm text-surface-muted">{breadcrumb}</p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => void refreshAll()}
              title="Segarkan data dari Supabase"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm transition-opacity hover:opacity-90 ${realtimeBadge.bg}`}
            >
              <span className={`w-2 h-2 rounded-full ${realtimeBadge.dot}`} aria-hidden="true" />
              <span>{loading ? 'Menyinkronkan data...' : realtimeBadge.label}</span>
              <span className="material-symbols-outlined text-[14px] ml-0.5" aria-hidden="true">
                sync
              </span>
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-beige text-on-surface-beige font-label text-label-sm">
              <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
                location_on
              </span>
              <span>Kampus UNLA Bandung</span>
            </span>
          </div>
        </header>

        {/* Page Content */}
        {noPadding ? (
          <div className="flex-1 flex flex-col min-w-0">{children}</div>
        ) : (
          <main className="flex-1 p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg min-w-0">
            {children}
          </main>
        )}
      </div>
    </div>
  );
};
