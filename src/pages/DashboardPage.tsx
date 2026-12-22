import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { GisMap, type ActiveCourierPin } from '../components/GisMap';
import { getInitials } from '../constants/assets';
import { useAdmin } from '../context/AdminContext';
import {
  formatCompactRupiah,
  formatDistance,
  formatRelativeTime,
  formatRupiah,
} from '../lib/gis';

type PeriodKey = 'today' | '7d' | '30d';

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const DashboardPage: React.FC = () => {
  const {
    restaurants,
    foods,
    couriers,
    orders,
    simulations,
    updateOrderStatus,
    getCourierEffectiveCoords,
    isCourierBusy,
    showToast,
  } = useAdmin();

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const periodOrders = useMemo(() => {
    const now = Date.now();
    const msMap: Record<PeriodKey, number> = {
      today: 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
    };
    const cutoff = now - msMap[period];
    const filtered = orders.filter((o) => {
      const t = new Date(o.tanggal).getTime();
      return Number.isNaN(t) ? true : t >= cutoff;
    });
    return filtered;
  }, [orders, period]);

  const stats = useMemo(() => {
    const openRestos = restaurants.filter((r) => r.is_open).length;
    const closedRestos = restaurants.length - openRestos;
    const availFoods = foods.filter((f) => f.is_available).length;
    const outFoods = foods.length - availFoods;
    const validOrders = periodOrders.filter((o) => o.status !== 'Dibatalkan');
    const revenue = validOrders.reduce((acc, o) => acc + o.total, 0);
    const avgDist =
      validOrders.length > 0
        ? validOrders.reduce((acc, o) => acc + o.jarak_km, 0) / validOrders.length
        : 0;

    return {
      openRestos,
      closedRestos,
      availFoods,
      outFoods,
      totalTx: periodOrders.length,
      revenue,
      avgDist: Number(avgDist.toFixed(2)),
    };
  }, [restaurants, foods, periodOrders]);

  // 7-day daily bar chart computed from actual orders
  const weeklyChart = useMemo(() => {
    const today = new Date();
    const buckets: { key: string; label: string; count: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const isoDay = d.toISOString().slice(0, 10);
      buckets.push({
        key: isoDay,
        label: DAY_LABELS[d.getDay()],
        count: 0,
      });
    }

    for (const order of orders) {
      const isoDay = new Date(order.tanggal).toISOString().slice(0, 10);
      const bucket = buckets.find((b) => b.key === isoDay);
      if (bucket) bucket.count += 1;
    }

    const maxCount = Math.max(...buckets.map((b) => b.count), 1);
    const peak = buckets.reduce((best, cur) => (cur.count >= best.count ? cur : best), buckets[0]);
    return { buckets, maxCount, peak };
  }, [orders]);

  // Category distribution across restaurants/orders
  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      'Nasi & Sunda': 0,
      'Kopi & Minuman': 0,
      'Mie & Bakso': 0,
    };

    const restoById = new Map(restaurants.map((r) => [r.restaurant_id, r]));
    if (orders.length > 0) {
      for (const o of orders) {
        const cat = restoById.get(o.restaurant_id)?.kategori ?? '';
        if (cat in counts) counts[cat] += 1;
      }
    }

    const totalOrdersMatched = Object.values(counts).reduce((a, b) => a + b, 0);
    if (totalOrdersMatched === 0) {
      for (const r of restaurants) {
        if (r.kategori in counts) counts[r.kategori] += 1;
      }
    }

    const grandTotal = Math.max(
      Object.values(counts).reduce((a, b) => a + b, 0),
      1
    );

    return [
      {
        label: 'Nasi & Sunda',
        pct: Math.round((counts['Nasi & Sunda'] / grandTotal) * 100),
        barClass: 'bg-primary',
      },
      {
        label: 'Kopi & Minuman',
        pct: Math.round((counts['Kopi & Minuman'] / grandTotal) * 100),
        barClass: 'bg-secondary',
      },
      {
        label: 'Mie & Bakso',
        pct: Math.round((counts['Mie & Bakso'] / grandTotal) * 100),
        barClass: 'bg-accent',
      },
    ];
  }, [orders, restaurants]);

  const activeCourierPins = useMemo<ActiveCourierPin[]>(() => {
    return orders
      .filter((o) => o.status === 'Dalam Pengantaran')
      .map((o) => {
        const resto = restaurants.find((r) => r.restaurant_id === o.restaurant_id);
        const courier = couriers.find((c) => c.courier_id === o.courier_id);
        const coords = getCourierEffectiveCoords(o);
        const sim = simulations[o.order_id];
        return {
          orderId: o.order_id,
          orderCode: o.order_code,
          courierName: courier?.nama ?? 'Kurir',
          restaurantName: resto?.nama ?? 'Restoran',
          latitude: coords.latitude,
          longitude: coords.longitude,
          destinationLat: o.delivery_lat,
          destinationLng: o.delivery_lng,
          routeCoords: sim?.routeCoords,
        };
      });
  }, [orders, restaurants, couriers, simulations, getCourierEffectiveCoords]);

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'Menunggu Konfirmasi' || o.status === 'Sedang Disiapkan'
      ),
    [orders]
  );

  const restoMap = useMemo(
    () => new Map(restaurants.map((r) => [r.restaurant_id, r])),
    [restaurants]
  );

  const handleQuickAction = async (orderId: string, nextStatus: 'Sedang Disiapkan' | 'Dibatalkan') => {
    setBusyOrderId(orderId);
    try {
      await updateOrderStatus(orderId, nextStatus);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <AdminLayout
      title="Dashboard Operasional"
      breadcrumb="RasaLoka Admin / Ringkasan Real-Time"
    >
      {/* Subheader + Period Segmented Pill */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <p className="font-body text-body-md text-surface-muted">
          Ringkasan transaksi mobile pelanggan, sebaran restoran PostGIS, dan antrean pesanan baru.
        </p>
        <div
          className="inline-flex items-center p-1 rounded-full bg-surface-beige border border-outline"
          role="tablist"
          aria-label="Filter periode"
        >
          {(
            [
              { key: 'today', label: 'Hari Ini' },
              { key: '7d', label: '7 Hari' },
              { key: '30d', label: '30 Hari' },
            ] as const
          ).map((tab) => {
            const active = period === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(tab.key)}
                className={`px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-beige hover:bg-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 1: 4-Column Bento KPI Grid */}
      <section
        aria-label="Metrik utama"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-surface-muted">Restoran Terpetakan</h2>
            <span className="w-8 h-8 rounded-md bg-primary-tint text-on-primary-tint inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                storefront
              </span>
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {restaurants.length} Lokasi
            </p>
            <p className="font-body text-body-sm text-surface-muted mt-1 tabular-nums">
              {stats.openRestos} Buka • {stats.closedRestos} Tutup
            </p>
          </div>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-surface-muted">Katalog Menu Aktif</h2>
            <span className="w-8 h-8 rounded-md bg-primary-tint text-on-primary-tint inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                restaurant_menu
              </span>
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {foods.length} Item
            </p>
            <p className="font-body text-body-sm text-surface-muted mt-1 tabular-nums">
              {stats.availFoods} Tersedia • {stats.outFoods} Habis
            </p>
          </div>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-surface-muted">Total Transaksi</h2>
            <span className="px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums">
              Live DB
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {stats.totalTx} Order
            </p>
            <p className="font-body text-body-sm text-surface-muted mt-1">
              Dari aplikasi mobile pelanggan
            </p>
          </div>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-surface-muted">Total Pendapatan</h2>
            <span className="w-8 h-8 rounded-md bg-surface-beige text-on-surface-beige inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                payments
              </span>
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatCompactRupiah(stats.revenue)}
            </p>
            <p className="font-body text-body-sm text-surface-muted mt-1">
              Rata jarak antar{' '}
              <span className="tabular-nums font-medium text-on-surface">
                {stats.avgDist > 0 ? formatDistance(stats.avgDist) : '-'}
              </span>
            </p>
          </div>
        </article>
      </section>

      {/* Row 2: Split 60% / 40% */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        {/* Left 60% (7 cols): Tren Pesanan 7 Hari & Distribusi Kategori */}
        <article className="lg:col-span-7 bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-lg">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Tren Pesanan 7 Hari
              </h2>
              <p className="font-body text-body-sm text-surface-muted">
                Volume transaksi harian kawasan UNLA Bandung
              </p>
            </div>
            <span className="font-label text-label-sm px-2.5 py-1 rounded-full bg-surface-beige text-on-surface-beige tabular-nums">
              Puncak: {weeklyChart.peak.count} Order ({weeklyChart.peak.label})
            </span>
          </header>

          {/* Vertical Bar Chart */}
          <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4 border-b border-outline pb-3">
            {weeklyChart.buckets.map((bucket) => {
              const heightPct =
                bucket.count === 0
                  ? 10
                  : Math.max(22, Math.round((bucket.count / weeklyChart.maxCount) * 94));
              const isPeak = bucket.key === weeklyChart.peak.key && bucket.count > 0;
              return (
                <div
                  key={bucket.key}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <span
                    className={`font-label text-label-sm tabular-nums ${
                      isPeak ? 'text-on-surface font-semibold' : 'text-surface-muted'
                    }`}
                  >
                    {bucket.count}
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full max-w-[36px] rounded-t-md transition-all duration-surface-enter ${
                      bucket.count === 0
                        ? 'bg-surface-beige'
                        : isPeak
                          ? 'bg-primary'
                          : 'bg-secondary'
                    }`}
                  />
                  <span
                    className={`font-label text-label-sm ${
                      isPeak ? 'text-on-surface font-semibold' : 'text-surface-muted'
                    }`}
                  >
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 3 Category Distribution Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            {categoryBreakdown.map((item) => (
              <div key={item.label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface">{item.label}</span>
                  <span className="font-label text-label-sm text-surface-muted tabular-nums">
                    {item.pct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-beige overflow-hidden">
                  <div
                    style={{ width: `${item.pct}%` }}
                    className={`h-full rounded-full ${item.barClass}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Right 40% (5 cols): Mini-Map Kampus UNLA & Status Kurir */}
        <article className="lg:col-span-5 bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Mini-Map UNLA &amp; Kurir
              </h2>
              <p className="font-body text-body-sm text-surface-muted">
                Jl. Karapitan • Radius 3 km
              </p>
            </div>
            <Link
              to="/gis-map"
              className="font-label text-label-md text-secondary hover:underline"
            >
              Buka Peta
            </Link>
          </header>

          {/* Real Leaflet Compact Mini Map */}
          <div className="relative w-full h-36 rounded-md bg-surface-beige border border-outline overflow-hidden">
            <GisMap
              restaurants={restaurants}
              activeCouriers={activeCourierPins}
              radiusKm={3}
              showAllRadiusRings={false}
              interactive={false}
              initialZoom={13}
              className="w-full h-full"
            />
          </div>

          {/* Live Courier Availability List */}
          <div className="flex flex-col divide-y divide-outline">
            {couriers.map((courier) => {
              const activeOrder = orders.find(
                (o) => o.courier_id === courier.courier_id && o.status === 'Dalam Pengantaran'
              );
              const isDelivering = isCourierBusy(courier.courier_id);
              const sim = activeOrder ? simulations[activeOrder.order_id] : undefined;
              const pct = sim ? Math.round(sim.progress * 100) : null;

              return (
                <div
                  key={courier.courier_id}
                  className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full font-label text-label-sm inline-flex items-center justify-center shrink-0 ${
                        isDelivering
                          ? 'bg-accent-tint text-on-accent-tint'
                          : 'bg-surface-beige text-on-surface-beige'
                      }`}
                    >
                      {getInitials(courier.nama)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-on-surface truncate">
                        {courier.nama}
                      </p>
                      <p className="font-label text-label-sm text-surface-muted truncate tabular-nums">
                        {activeOrder
                          ? `${activeOrder.order_code} • ${formatDistance(activeOrder.jarak_km)}${pct !== null ? ` (${pct}%)` : ''}`
                          : `${courier.kendaraan} • ${courier.plat_nomor}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                      isDelivering
                        ? 'bg-warning-tint text-on-warning-tint'
                        : 'bg-primary-tint text-on-primary-tint'
                    }`}
                  >
                    {isDelivering ? 'Mengantar' : 'Tersedia'}
                  </span>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      {/* Row 3: Full-width Table "Pesanan Masuk Perlu Tindakan" */}
      <section aria-label="Pesanan masuk perlu tindakan" className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-headline-sm text-on-canvas">
            Pesanan Masuk Perlu Tindakan
          </h2>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-tint text-on-accent-tint font-label text-label-sm tabular-nums">
              <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
              <span>{pendingOrders.length} Perlu Diproses</span>
            </span>
            <Link
              to="/orders"
              className="font-label text-label-sm text-secondary hover:underline"
            >
              Kelola Semua →
            </Link>
          </div>
        </div>

        <div className="bg-surface border border-outline rounded-lg overflow-hidden">
          {pendingOrders.length === 0 ? (
            <div className="px-gutter-lg py-10 text-center flex flex-col items-center gap-2">
              <span className="w-10 h-10 rounded-full bg-primary-tint text-primary inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  task_alt
                </span>
              </span>
              <p className="font-label text-label-lg text-on-surface">
                Semua pesanan baru sudah ditangani
              </p>
              <p className="font-body text-body-sm text-surface-muted max-w-md">
                Pesanan baru yang dibuat pelanggan dari aplikasi Android RasaLoka akan muncul di
                sini secara otomatis lewat Supabase Realtime.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-beige border-b border-outline">
                  <tr>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Kode Order
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Pelanggan
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Restoran
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Jarak GIS
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Total &amp; Bayar
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Status
                    </th>
                    <th scope="col" className="px-gutter-md py-3 text-right font-label text-label-md text-on-surface-beige">
                      Aksi Cepat
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {pendingOrders.map((order) => {
                    const resto = restoMap.get(order.restaurant_id);
                    const isBusy = busyOrderId === order.order_id;
                    return (
                      <tr
                        key={order.order_id}
                        className="hover:bg-canvas transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-3.5">
                          <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                            {order.order_code}
                          </span>
                          <p className="font-label text-label-sm text-surface-muted">
                            {formatRelativeTime(order.tanggal)}
                          </p>
                        </td>
                        <td className="px-gutter-md py-3.5">
                          <p className="font-body text-body-md text-on-surface font-medium">
                            {order.customer_name}
                          </p>
                          <p className="font-body text-body-sm text-surface-muted max-w-[220px] truncate">
                            {order.alamat_pengiriman}
                          </p>
                        </td>
                        <td className="px-gutter-md py-3.5">
                          <span className="font-body text-body-md text-on-surface">
                            {resto?.nama ?? 'Mitra Restoran'}
                          </span>
                        </td>
                        <td className="px-gutter-md py-3.5">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums">
                            {formatDistance(order.jarak_km)}
                          </span>
                        </td>
                        <td className="px-gutter-md py-3.5">
                          <span className="font-label text-label-lg text-on-surface tabular-nums">
                            {formatRupiah(order.total)}
                          </span>
                          <p className="font-label text-label-sm text-surface-muted">
                            {order.metode_pembayaran}
                          </p>
                        </td>
                        <td className="px-gutter-md py-3.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-label-sm ${
                              order.status === 'Sedang Disiapkan'
                                ? 'bg-primary-tint text-on-primary-tint'
                                : 'bg-warning-tint text-on-warning-tint'
                            }`}
                          >
                            {order.status === 'Sedang Disiapkan' ? 'Disiapkan' : 'Menunggu'}
                          </span>
                        </td>
                        <td className="px-gutter-md py-3.5 text-right">
                          {order.status === 'Sedang Disiapkan' ? (
                            <Link
                              to={`/orders?order=${order.order_id}`}
                              className="inline-flex items-center px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-md transition-colors duration-state-change"
                            >
                              Tugaskan Kurir
                            </Link>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickAction(order.order_id, 'Sedang Disiapkan')}
                                className="px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-50 font-label text-label-md transition-colors duration-state-change"
                              >
                                Terima
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickAction(order.order_id, 'Dibatalkan')}
                                className="px-3 py-1.5 rounded-md bg-surface border border-error text-error hover:bg-error-tint disabled:opacity-50 font-label text-label-md transition-colors duration-state-change"
                              >
                                Tolak
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </AdminLayout>
  );
};
