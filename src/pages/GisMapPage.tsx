import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { GisMap, type ActiveCourierPin } from '../components/GisMap';
import { getInitials, resolveImageUrl, UNLA_COORDS } from '../constants/assets';
import { useAdmin } from '../context/AdminContext';
import { fetchRoadRoute } from '../lib/api';
import {
  estimateDeliveryMinutes,
  formatDistance,
  interpolateAlongRoute,
  type Coordinates,
} from '../lib/gis';
import type { Restaurant } from '../types/models';

type MapFilter = 'all' | 'open' | 'couriers' | 'closed';

export const GisMapPage: React.FC = () => {
  const {
    restaurants,
    orders,
    couriers,
    updateRestaurant,
    pushCourierPosition,
    getLatestCourierLocation,
    showToast,
  } = useAdmin();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [filterMode, setFilterMode] = useState<MapFilter>('all');
  const [radiusKm, setRadiusKm] = useState<1 | 3 | 5>(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [togglingOpen, setTogglingOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{
    latitude: number;
    longitude: number;
    zoom?: number;
    nonce: number;
  } | null>(null);
  const [routesByOrder, setRoutesByOrder] = useState<Record<string, Coordinates[]>>({});
  const [simulatingOrderId, setSimulatingOrderId] = useState<string | null>(null);
  const simProgressRef = useRef<Record<string, number>>({});

  const activeDeliveryOrders = useMemo(
    () => orders.filter((o) => o.status === 'Dalam Pengantaran'),
    [orders]
  );

  // Fetch OSRM road route for active deliveries
  useEffect(() => {
    let cancelled = false;
    const loadRoutes = async () => {
      for (const order of activeDeliveryOrders) {
        if (routesByOrder[order.order_id]) continue;
        const resto = restaurants.find((r) => r.restaurant_id === order.restaurant_id);
        if (!resto) continue;
        const res = await fetchRoadRoute(
          { latitude: resto.latitude, longitude: resto.longitude },
          { latitude: order.delivery_lat, longitude: order.delivery_lng }
        );
        if (!cancelled) {
          setRoutesByOrder((prev) => ({ ...prev, [order.order_id]: res.coordinates }));
        }
      }
    };
    void loadRoutes();
    return () => {
      cancelled = true;
    };
  }, [activeDeliveryOrders, restaurants, routesByOrder]);

  // Auto-select first restaurant or handle query param (?order=... or ?restaurant=...)
  const focusOrderParam = searchParams.get('order');
  const focusRestoParam = searchParams.get('restaurant');

  const selectedRestaurant = useMemo<Restaurant | null>(() => {
    if (selectedId) {
      const found = restaurants.find((r) => r.restaurant_id === selectedId);
      if (found) return found;
    }
    if (focusRestoParam) {
      const found = restaurants.find((r) => r.restaurant_id === focusRestoParam);
      if (found) return found;
    }
    return restaurants[0] ?? null;
  }, [restaurants, selectedId, focusRestoParam]);

  useEffect(() => {
    if (!focusOrderParam) return;
    const targetOrder = orders.find((o) => o.order_id === focusOrderParam);
    if (!targetOrder) return;
    const loc = getLatestCourierLocation(targetOrder.order_id);
    const resto = restaurants.find((r) => r.restaurant_id === targetOrder.restaurant_id);
    const lat = loc?.latitude ?? resto?.latitude ?? UNLA_COORDS.latitude;
    const lng = loc?.longitude ?? resto?.longitude ?? UNLA_COORDS.longitude;
    setFocusTarget({ latitude: lat, longitude: lng, zoom: 16, nonce: Date.now() });
  }, [focusOrderParam, orders, restaurants, getLatestCourierLocation]);

  const openRestoCount = restaurants.filter((r) => r.is_open).length;
  const closedRestoCount = restaurants.length - openRestoCount;

  const visibleRestaurants = useMemo(() => {
    if (filterMode === 'couriers') return [];
    return restaurants.filter((r) => {
      const withinRadius = (r.jarak_km ?? 0) <= radiusKm;
      if (!withinRadius) return false;
      if (filterMode === 'open') return r.is_open;
      if (filterMode === 'closed') return !r.is_open;
      return true;
    });
  }, [restaurants, filterMode, radiusKm]);

  const visibleCourierPins = useMemo<ActiveCourierPin[]>(() => {
    if (filterMode === 'open' || filterMode === 'closed') return [];
    return activeDeliveryOrders.map((o) => {
      const resto = restaurants.find((r) => r.restaurant_id === o.restaurant_id);
      const courier = couriers.find((c) => c.courier_id === o.courier_id);
      const latestLoc = getLatestCourierLocation(o.order_id);
      return {
        orderId: o.order_id,
        orderCode: o.order_code,
        courierName: courier?.nama ?? 'Kurir Aktif',
        restaurantName: resto?.nama ?? 'Mitra Resto',
        latitude: latestLoc?.latitude ?? resto?.latitude ?? UNLA_COORDS.latitude,
        longitude: latestLoc?.longitude ?? resto?.longitude ?? UNLA_COORDS.longitude,
        destinationLat: o.delivery_lat,
        destinationLng: o.delivery_lng,
        routeCoords: routesByOrder[o.order_id],
      };
    });
  }, [activeDeliveryOrders, restaurants, couriers, getLatestCourierLocation, routesByOrder, filterMode]);

  const handleToggleOpen = async (resto: Restaurant) => {
    setTogglingOpen(true);
    try {
      await updateRestaurant(resto.restaurant_id, { is_open: !resto.is_open });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status operasional.', 'error');
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleStepCourier = async (orderId: string) => {
    const order = activeDeliveryOrders.find((o) => o.order_id === orderId);
    if (!order) return;
    const resto = restaurants.find((r) => r.restaurant_id === order.restaurant_id);
    const route =
      routesByOrder[orderId] ??
      [
        {
          latitude: resto?.latitude ?? UNLA_COORDS.latitude,
          longitude: resto?.longitude ?? UNLA_COORDS.longitude,
        },
        { latitude: order.delivery_lat, longitude: order.delivery_lng },
      ];

    const currentProgress = simProgressRef.current[orderId] ?? 0.2;
    const nextProgress = currentProgress >= 0.95 ? 0.15 : Math.min(1, currentProgress + 0.2);
    simProgressRef.current[orderId] = nextProgress;

    const nextCoord = interpolateAlongRoute(route, nextProgress);
    setSimulatingOrderId(orderId);
    try {
      await pushCourierPosition(orderId, nextCoord);
      setFocusTarget({
        latitude: nextCoord.latitude,
        longitude: nextCoord.longitude,
        zoom: 15,
        nonce: Date.now(),
      });
      showToast(
        `Titik kurir ${order.order_code} diperbarui (${Math.round(nextProgress * 100)}%) & tersinkron ke HP.`
      );
    } finally {
      setSimulatingOrderId(null);
    }
  };

  return (
    <AdminLayout
      title="Peta Sebaran GIS & Monitoring Kurir"
      breadcrumb="RasaLoka Admin / Spasial PostGIS"
    >
      {/* 68% Map / 32% Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Left 68% (8 cols): Interactive Leaflet GIS Map */}
        <section
          aria-label="Peta sebaran spasial"
          className="lg:col-span-8 relative min-h-[640px] lg:min-h-[700px] bg-surface-beige border border-outline rounded-lg overflow-hidden flex flex-col justify-between"
        >
          {/* Floating Top Filter & Radius Bar */}
          <div className="relative z-[400] p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-surface/95 border border-outline rounded-full p-1 shadow-sm">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'open', label: `Restoran Buka (${openRestoCount})` },
                  { key: 'couriers', label: `Kurir Aktif (${activeDeliveryOrders.length})` },
                  { key: 'closed', label: `Tutup (${closedRestoCount})` },
                ] as const
              ).map((chip) => {
                const active = filterMode === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setFilterMode(chip.key)}
                    className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface hover:bg-surface-beige'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-auto flex items-center gap-1 bg-surface/95 border border-outline rounded-full p-1 shadow-sm">
              <span className="font-label text-label-sm text-surface-muted pl-2.5 pr-1">
                Radius:
              </span>
              {([1, 3, 5] as const).map((km) => {
                const active = radiusKm === km;
                return (
                  <button
                    key={km}
                    type="button"
                    onClick={() => {
                      setRadiusKm(km);
                      setFocusTarget({
                        latitude: UNLA_COORDS.latitude,
                        longitude: UNLA_COORDS.longitude,
                        zoom: km === 1 ? 15 : km === 3 ? 14 : 13,
                        nonce: Date.now(),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                      active
                        ? 'bg-secondary text-on-secondary'
                        : 'text-on-surface hover:bg-surface-beige'
                    }`}
                  >
                    {km} km
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Leaflet Map Canvas */}
          <div className="absolute inset-0 z-0">
            <GisMap
              restaurants={visibleRestaurants}
              selectedRestaurantId={selectedRestaurant?.restaurant_id ?? null}
              onSelectRestaurant={(resto) => {
                setSelectedId(resto.restaurant_id);
                setFocusTarget({
                  latitude: resto.latitude,
                  longitude: resto.longitude,
                  zoom: 15,
                  nonce: Date.now(),
                });
              }}
              activeCouriers={visibleCourierPins}
              radiusKm={radiusKm}
              showAllRadiusRings
              focusTarget={focusTarget}
              interactive
              initialZoom={14}
              className="w-full h-full"
            />
          </div>

          {/* Bottom-left Compact Legend */}
          <div className="relative z-[400] p-gutter-md flex items-end justify-between pointer-events-none">
            <div className="pointer-events-auto bg-surface/95 border border-outline rounded-md px-3.5 py-2.5 flex flex-wrap items-center gap-gutter-md shadow-sm">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-primary inline-block" aria-hidden="true" />
                <span className="font-label text-label-sm text-on-surface">Restoran Buka</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-full bg-surface-muted inline-block"
                  aria-hidden="true"
                />
                <span className="font-label text-label-sm text-on-surface">Tutup</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-accent inline-block" aria-hidden="true" />
                <span className="font-label text-label-sm text-on-surface">Terpilih</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-full bg-surface border-2 border-secondary inline-block"
                  aria-hidden="true"
                />
                <span className="font-label text-label-sm text-on-surface">Kurir Aktif</span>
              </div>
              <span className="text-[11px] font-label text-surface-muted border-l border-outline pl-3 tabular-nums">
                {visibleRestaurants.length} resto dalam {radiusKm} km
              </span>
            </div>
          </div>
        </section>

        {/* Right 32% (4 cols): Inspector Panel & Active Courier */}
        <aside aria-label="Inspektor lokasi terpilih" className="lg:col-span-4 flex flex-col gap-gutter-md">
          {/* Selected Restaurant Inspector Card */}
          {selectedRestaurant ? (
            <article className="bg-surface border border-outline rounded-lg overflow-hidden flex flex-col">
              <img
                src={resolveImageUrl(
                  selectedRestaurant.foto_url || selectedRestaurant.image_key,
                  selectedRestaurant.image_key
                )}
                alt={selectedRestaurant.nama}
                className="w-full h-44 object-cover bg-surface-beige"
              />
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <header>
                  <span className="font-label text-label-sm text-secondary tabular-nums">
                    {selectedRestaurant.kategori} •{' '}
                    {formatDistance(selectedRestaurant.jarak_km ?? 0)} dari UNLA
                  </span>
                  <h2 className="font-headline text-headline-sm text-on-surface mt-0.5">
                    {selectedRestaurant.nama}
                  </h2>
                  <p className="font-body text-body-sm text-surface-muted mt-1">
                    {selectedRestaurant.alamat}
                  </p>
                </header>

                {/* Exact PostGIS Coordinates */}
                <div className="bg-surface-beige rounded-md px-3 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-surface-muted">PostGIS Point</span>
                  <span className="font-mono text-mono-sm text-on-surface-beige tabular-nums">
                    {selectedRestaurant.latitude.toFixed(6)}, {selectedRestaurant.longitude.toFixed(6)}
                  </span>
                </div>

                {/* Operational Status Switch */}
                <div className="flex items-center justify-between py-2 border-y border-outline">
                  <span className="font-label text-label-md text-on-surface">
                    Status Operasional Restoran
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedRestaurant.is_open}
                    disabled={togglingOpen}
                    onClick={() => void handleToggleOpen(selectedRestaurant)}
                    className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <span
                      className={`w-10 h-5 rounded-full relative inline-flex items-center px-0.5 transition-colors ${
                        selectedRestaurant.is_open ? 'bg-secondary' : 'bg-outline-strong'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full bg-surface transition-transform ${
                          selectedRestaurant.is_open ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        selectedRestaurant.is_open ? 'text-secondary' : 'text-surface-muted'
                      }`}
                    >
                      {selectedRestaurant.is_open ? 'Buka' : 'Tutup'}
                    </span>
                  </button>
                </div>

                <footer className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/restaurants?edit=${selectedRestaurant.restaurant_id}`)
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-md transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      edit_location_alt
                    </span>
                    <span>Edit Pin Lokasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/menus?restaurant=${selectedRestaurant.restaurant_id}`)
                    }
                    className="px-3 py-2.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-beige font-label text-label-md transition-colors duration-state-change"
                  >
                    Lihat Menu
                  </button>
                </footer>
              </div>
            </article>
          ) : (
            <div className="bg-surface border border-outline rounded-lg p-gutter-lg text-center text-surface-muted text-body-sm">
              Klik pin restoran pada peta untuk melihat inspektor detail PostGIS.
            </div>
          )}

          {/* Active Courier Card */}
          <article className="bg-surface border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Armada Kurir Aktif</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-accent-tint text-on-accent-tint font-label text-label-sm tabular-nums">
                {activeDeliveryOrders.length} Mengantar
              </span>
            </header>

            {activeDeliveryOrders.length === 0 ? (
              <div className="bg-canvas border border-outline rounded-md p-gutter-md text-body-sm text-surface-muted">
                Belum ada pengantaran aktif saat ini. Tugaskan kurir di halaman{' '}
                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  className="text-secondary font-medium hover:underline"
                >
                  Pesanan &amp; Kurir
                </button>
                .
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {activeDeliveryOrders.map((order) => {
                  const resto = restaurants.find((r) => r.restaurant_id === order.restaurant_id);
                  const courier = couriers.find((c) => c.courier_id === order.courier_id);
                  const latestLoc = getLatestCourierLocation(order.order_id);
                  const pinLat = latestLoc?.latitude ?? resto?.latitude ?? UNLA_COORDS.latitude;
                  const pinLng = latestLoc?.longitude ?? resto?.longitude ?? UNLA_COORDS.longitude;

                  return (
                    <div
                      key={order.order_id}
                      className="bg-canvas border border-outline rounded-md p-gutter-md flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                          {order.order_code}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums">
                          {formatDistance(order.jarak_km)} • ~
                          {estimateDeliveryMinutes(order.jarak_km)} mnt
                        </span>
                      </div>
                      <p className="font-label text-label-md text-on-surface text-balance">
                        {resto?.nama ?? 'Restoran'} → {order.alamat_pengiriman}
                      </p>
                      <div className="flex items-center justify-between pt-2 border-t border-outline mt-1 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-primary text-on-primary font-label text-label-sm inline-flex items-center justify-center shrink-0">
                            {getInitials(courier?.nama ?? 'KR')}
                          </span>
                          <div className="min-w-0">
                            <p className="font-label text-label-sm text-on-surface truncate">
                              {courier?.nama ?? 'Kurir Terjadwal'}
                            </p>
                            <p className="font-label text-[11px] text-surface-muted truncate">
                              {courier
                                ? `${courier.kendaraan} • ${courier.plat_nomor}`
                                : 'Dalam perjalanan'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={simulatingOrderId === order.order_id}
                            onClick={() => void handleStepCourier(order.order_id)}
                            title="Majukan koordinat kurir di sepanjang rute OSRM (Realtime ke HP)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-primary-tint text-on-primary-tint hover:bg-secondary hover:text-on-secondary disabled:opacity-50 font-label text-label-sm transition-colors duration-state-change"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              near_me
                            </span>
                            <span>Majukan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFocusTarget({
                                latitude: pinLat,
                                longitude: pinLng,
                                zoom: 16,
                                nonce: Date.now(),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-beige font-label text-label-sm transition-colors duration-state-change"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              my_location
                            </span>
                            <span>Fokus</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </aside>
      </div>
    </AdminLayout>
  );
};
