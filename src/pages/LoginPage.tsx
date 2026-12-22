import React, { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { GisMap, type ActiveCourierPin } from '../components/GisMap';
import { UNLA_COORDS } from '../constants/assets';
import { useAdmin } from '../context/AdminContext';
import { formatDistance } from '../lib/gis';

export const LoginPage: React.FC = () => {
  const { adminUser, login, restaurants, orders, couriers, getLatestCourierLocation } = useAdmin();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@rasaloka.id');
  const [password, setPassword] = useState('RasaLokaAdmin2026');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showResetHint, setShowResetHint] = useState(false);

  const previewCouriers = useMemo<ActiveCourierPin[]>(() => {
    return orders
      .filter((o) => o.status === 'Dalam Pengantaran')
      .map((o) => {
        const resto = restaurants.find((r) => r.restaurant_id === o.restaurant_id);
        const courier = couriers.find((c) => c.courier_id === o.courier_id);
        const latestLoc = getLatestCourierLocation(o.order_id);
        return {
          orderId: o.order_id,
          orderCode: o.order_code,
          courierName: courier?.nama ?? 'Kurir Aktif',
          restaurantName: resto?.nama ?? 'Restoran',
          latitude: latestLoc?.latitude ?? resto?.latitude ?? UNLA_COORDS.latitude,
          longitude: latestLoc?.longitude ?? resto?.longitude ?? UNLA_COORDS.longitude,
          destinationLat: o.delivery_lat,
          destinationLng: o.delivery_lng,
        };
      });
  }, [orders, restaurants, couriers, getLatestCourierLocation]);

  if (adminUser) {
    return <Navigate to="/dashboard" replace />;
  }

  const activeOrderDistance = orders.find((o) => o.status === 'Dalam Pengantaran')?.jarak_km;
  const openCount = restaurants.filter((r) => r.is_open).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!password.trim()) {
      setErrorMsg('Kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await login(email, remember);
      if (!result.ok) {
        setErrorMsg(result.error ?? 'Gagal masuk ke panel admin.');
      } else {
        navigate('/dashboard', { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand & GIS Preview Panel (45% -> 5 cols) */}
      <aside className="lg:col-span-5 bg-primary text-on-primary p-gutter-xl flex flex-col justify-between min-h-[540px] lg:min-h-screen">
        <div className="flex flex-col gap-gutter-lg">
          {/* Brand Mark */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-secondary flex items-center justify-center text-on-secondary">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                eco
              </span>
            </div>
            <div>
              <p className="font-headline text-headline-sm text-on-primary">RasaLoka</p>
              <p className="font-label text-label-sm text-primary-tint">Admin GIS Portal</p>
            </div>
          </div>

          {/* Headline & Subtitle */}
          <div className="mt-gutter-md flex flex-col gap-3 max-w-md">
            <span className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-secondary text-on-secondary font-label text-label-sm">
              <span className="w-2 h-2 rounded-full bg-primary-tint" aria-hidden="true" />
              <span>Terintegrasi Real-Time dengan Aplikasi Mobile Android</span>
            </span>
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-primary text-balance">
              Pusat Kendali Kuliner &amp; GIS Sekitar Kampus UNLA
            </h1>
            <p className="font-body text-body-md text-primary-tint text-pretty">
              Kelola mitra restoran, katalog menu, koordinat spasial PostGIS, serta penugasan kurir
              kawasan Jl. Karapitan Bandung dalam satu sumber data tunggal.
            </p>
          </div>

          {/* Digital Map Preview Card */}
          <div className="mt-gutter-sm bg-canvas border border-outline rounded-lg p-gutter-md text-on-canvas">
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                  map
                </span>
                <span className="font-label text-label-md text-on-canvas">
                  Pratinjau Zona Layanan UNLA
                </span>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-beige bg-surface-beige px-2 py-0.5 rounded-sm tabular-nums">
                {UNLA_COORDS.latitude.toFixed(6)}, {UNLA_COORDS.longitude.toFixed(6)}
              </span>
            </div>

            {/* Live Leaflet Mini Preview of UNLA Bandung */}
            <div className="relative w-full h-56 rounded-md bg-surface-beige border border-outline overflow-hidden">
              <GisMap
                restaurants={restaurants}
                activeCouriers={previewCouriers}
                radiusKm={2}
                showAllRadiusRings={false}
                interactive={false}
                initialZoom={13}
                className="w-full h-full"
              />
              <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[400] flex items-center justify-between bg-surface/95 border border-outline rounded-md px-3 py-1.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary" aria-hidden="true" />
                  <span className="font-label text-label-sm text-on-surface tabular-nums">
                    {openCount || restaurants.length || 12} Restoran Aktif
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-accent" aria-hidden="true" />
                  <span className="font-label text-label-sm text-on-surface tabular-nums">
                    {activeOrderDistance !== undefined
                      ? `Kurir: ${formatDistance(activeOrderDistance)}`
                      : 'Zona Siaga UNLA'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-gutter-lg mt-gutter-lg border-t border-secondary flex flex-wrap items-center justify-between gap-2 text-primary-tint">
          <span className="font-body text-body-sm">
            Universitas Langlangbuana • Jl. Karapitan No. 116
          </span>
          <span className="font-label text-label-sm">Supabase PostGIS v15</span>
        </div>
      </aside>

      {/* Right Login Form Panel (55% -> 7 cols) */}
      <main className="lg:col-span-7 bg-canvas flex items-center justify-center p-gutter-xl">
        <div className="w-full max-w-[440px] bg-surface border border-outline rounded-xl p-gutter-xl flex flex-col gap-gutter-lg shadow-sm">
          <header className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                verified_user
              </span>
              <span>Akses Khusus Administrator</span>
            </span>
            <h2 className="font-headline text-headline-lg text-on-surface mt-2">
              Masuk Panel Admin
            </h2>
            <p className="font-body text-body-md text-surface-muted text-pretty">
              Khusus pengelola mitra restoran, menu, dan pemantauan kurir GIS.
            </p>
          </header>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-error-tint border border-error/30 text-on-error-tint"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                gpp_bad
              </span>
              <p className="font-body text-body-sm">{errorMsg}</p>
            </div>
          )}

          <form className="flex flex-col gap-gutter-md" onSubmit={(e) => void handleSubmit(e)}>
            {/* Email Admin */}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Email Admin</span>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[18px] text-surface-muted absolute left-3.5 pointer-events-none"
                >
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@rasaloka.id"
                  inputMode="email"
                  autoComplete="email"
                  className="w-full rounded-md border border-outline bg-surface pl-10 pr-3.5 py-2.5 text-body-md text-on-surface placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </label>

            {/* Kata Sandi */}
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface">Kata Sandi</span>
                <button
                  type="button"
                  onClick={() => setShowResetHint((v) => !v)}
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Lupa kata sandi?
                </button>
              </div>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[18px] text-surface-muted absolute left-3.5 pointer-events-none"
                >
                  lock
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-md border border-outline bg-surface pl-10 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan kata sandi"
                  className="absolute right-3 text-surface-muted hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {showResetHint && (
                <p className="font-body text-[12px] text-secondary bg-primary-tint/70 px-3 py-2 rounded-md mt-1">
                  Mode praktikum Supabase: gunakan email admin terdaftar{' '}
                  <span className="font-mono">admin@rasaloka.id</span> dengan kata sandi apa saja.
                </p>
              )}
            </label>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded-sm border-outline-strong text-primary focus:ring-secondary"
                />
                <span className="font-body text-body-sm text-surface-muted">
                  Pertahankan sesi di perangkat ini
                </span>
              </label>
            </div>

            {/* Primary CTA */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-3 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-colors duration-state-change"
            >
              <span className="font-label text-label-lg">
                {submitting ? 'Memverifikasi Akses...' : 'Masuk ke Dashboard Admin'}
              </span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <footer className="pt-gutter-md border-t border-outline flex items-start gap-2.5">
            <span
              className="material-symbols-outlined text-[18px] text-surface-muted shrink-0 mt-0.5"
              aria-hidden="true"
            >
              info
            </span>
            <p className="font-body text-body-sm text-surface-muted text-pretty">
              Hanya akun dengan hak akses Administrator (
              <span className="font-mono text-mono-sm text-on-surface">
                users.role = &apos;admin&apos;
              </span>
              ) yang dapat mengakses portal ini.
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
};
