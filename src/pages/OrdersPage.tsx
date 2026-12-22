import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { InvoiceModal } from '../components/InvoiceModal';
import { useAdmin } from '../context/AdminContext';
import { formatDistance, formatRupiah, formatWibTime } from '../lib/gis';
import type { Order, OrderStatus } from '../types/models';

type StatusTab = 'Semua' | OrderStatus;

function getStatusBadge(status: OrderStatus): { label: string; className: string } {
  switch (status) {
    case 'Menunggu Konfirmasi':
      return { label: 'Menunggu', className: 'bg-accent-tint text-on-accent-tint' };
    case 'Sedang Disiapkan':
      return { label: 'Disiapkan', className: 'bg-warning-tint text-on-warning-tint' };
    case 'Dalam Pengantaran':
      return { label: 'Diantar', className: 'bg-primary-tint text-on-primary-tint' };
    case 'Selesai':
      return { label: 'Selesai', className: 'bg-surface-beige text-on-surface-beige' };
    case 'Dibatalkan':
      return { label: 'Dibatalkan', className: 'bg-error-tint text-on-error-tint' };
  }
}

export const OrdersPage: React.FC = () => {
  const {
    orders,
    restaurants,
    couriers,
    simulations,
    updateOrderStatus,
    assignCourier,
    isCourierBusy,
    toggleDeliverySimulation,
    showToast,
  } = useAdmin();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<StatusTab>('Semua');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  const openOrderDrawer = (orderId: string) => {
    setSelectedOrderId(orderId);
    const firstAvail = couriers.find((c) => !isCourierBusy(c.courier_id)) ?? couriers[0];
    if (firstAvail) {
      setSelectedCourierId((prev) => {
        if (prev && !isCourierBusy(prev)) return prev;
        return firstAvail.courier_id;
      });
    }
    setDrawerOpen(true);
  };

  // Support deep link /orders?order=<order_id>
  const orderParam = searchParams.get('order');
  useEffect(() => {
    if (!orderParam || orders.length === 0) return;
    const found = orders.find((o) => o.order_id === orderParam);
    if (found) {
      openOrderDrawer(found.order_id);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderParam, orders]);

  const restoMap = useMemo(
    () => new Map(restaurants.map((r) => [r.restaurant_id, r])),
    [restaurants]
  );
  const courierMap = useMemo(
    () => new Map(couriers.map((c) => [c.courier_id, c])),
    [couriers]
  );

  // Auto-select first assignable order (Sedang Disiapkan) or first available order
  const selectedOrder = useMemo<Order | null>(() => {
    if (selectedOrderId) {
      const found = orders.find((o) => o.order_id === selectedOrderId);
      if (found) return found;
    }
    return (
      orders.find((o) => o.status === 'Sedang Disiapkan') ??
      orders.find((o) => o.status === 'Menunggu Konfirmasi') ??
      orders[0] ??
      null
    );
  }, [orders, selectedOrderId]);

  // Default courier selection to first available courier
  useEffect(() => {
    if (!selectedCourierId && couriers.length > 0) {
      const firstAvail = couriers.find((c) => !isCourierBusy(c.courier_id)) ?? couriers[0];
      setSelectedCourierId(firstAvail.courier_id);
    }
  }, [couriers, selectedCourierId, isCourierBusy]);

  const counts = useMemo(() => {
    const map: Record<StatusTab, number> = {
      Semua: orders.length,
      'Menunggu Konfirmasi': 0,
      'Sedang Disiapkan': 0,
      'Dalam Pengantaran': 0,
      Selesai: 0,
      Dibatalkan: 0,
    };
    for (const o of orders) {
      map[o.status] += 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeTab === 'Semua') return orders;
    return orders.filter((o) => o.status === activeTab);
  }, [orders, activeTab]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setBusyId(orderId);
    try {
      await updateOrderStatus(orderId, status);
      if (status === 'Sedang Disiapkan') {
        openOrderDrawer(orderId);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignCourier = async () => {
    if (!selectedOrder) return;
    if (!selectedCourierId) {
      showToast('Pilih kurir terlebih dahulu.', 'error');
      return;
    }
    setAssigning(true);
    try {
      await assignCourier(selectedOrder.order_id, selectedCourierId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menugaskan kurir.', 'error');
    } finally {
      setAssigning(false);
    }
  };

  const tabs: StatusTab[] = [
    'Semua',
    'Menunggu Konfirmasi',
    'Sedang Disiapkan',
    'Dalam Pengantaran',
    'Selesai',
    'Dibatalkan',
  ];

  const selectedOrderResto = selectedOrder ? restoMap.get(selectedOrder.restaurant_id) : undefined;
  const canAssignSelectedOrder =
    selectedOrder &&
    (selectedOrder.status === 'Sedang Disiapkan' ||
      selectedOrder.status === 'Menunggu Konfirmasi');

  return (
    <AdminLayout
      title="Manajemen Pesanan & Kurir"
      breadcrumb="RasaLoka Admin / Siklus Pengantaran & Invoice"
      noPadding
    >
      <div className="flex-1 flex flex-col xl:flex-row min-w-0">
        {/* Main Orders Table */}
        <main className="flex-1 p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md min-w-0">
          {/* Status Filter Tabs */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter status pesanan"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline text-on-surface hover:bg-surface-beige'
                  }`}
                >
                  {tab === 'Menunggu Konfirmasi' && counts[tab] > 0 && !active && (
                    <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
                  )}
                  <span className="tabular-nums">
                    {tab} ({counts[tab]})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Operational Table */}
          <div className="bg-surface border border-outline rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-beige border-b border-outline">
                  <tr>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Order ID
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Pelanggan &amp; Tujuan
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Rute GIS
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Total &amp; Bayar
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Status
                    </th>
                    <th scope="col" className="px-gutter-md py-3 text-right font-label text-label-md text-on-surface-beige">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-md py-10 text-center text-body-sm text-surface-muted"
                      >
                        Tidak ada pesanan pada status &ldquo;{activeTab}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const badge = getStatusBadge(order.status);
                      const resto = restoMap.get(order.restaurant_id);
                      const isSelected = selectedOrder?.order_id === order.order_id && drawerOpen;
                      const isBusy = busyId === order.order_id;

                      return (
                        <tr
                          key={order.order_id}
                          onClick={() => openOrderDrawer(order.order_id)}
                          className={`cursor-pointer transition-colors duration-state-change ${
                            isSelected ? 'bg-primary-tint/30' : 'hover:bg-canvas'
                          }`}
                        >
                          <td className="px-gutter-md py-3.5">
                            <span className="font-mono text-mono-sm text-on-surface tabular-nums block">
                              {order.order_code}
                            </span>
                            <p className="font-label text-label-sm text-surface-muted tabular-nums">
                              {formatWibTime(order.tanggal)}
                            </p>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <p className="font-body text-body-md font-medium text-on-surface">
                              {order.customer_name}
                            </p>
                            <p className="font-body text-body-sm text-surface-muted max-w-[230px] truncate">
                              {order.alamat_pengiriman}
                            </p>
                            <p className="font-label text-[11px] text-secondary mt-0.5">
                              {resto?.nama ?? 'Restoran Mitra'}
                            </p>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums whitespace-nowrap">
                              {formatDistance(order.jarak_km)} • UNLA
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="font-label text-label-lg text-on-surface tabular-nums whitespace-nowrap">
                              {formatRupiah(order.total)}
                            </span>
                            <p className="font-label text-label-sm text-surface-muted">
                              {order.metode_pembayaran}
                            </p>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-full font-label text-label-sm whitespace-nowrap ${badge.className}`}
                            >
                              {badge.label}
                              {order.status === 'Dalam Pengantaran' && simulations[order.order_id]
                                ? ` • ${Math.round(simulations[order.order_id].progress * 100)}%`
                                : ''}
                            </span>
                          </td>
                          <td
                            className="px-gutter-md py-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                              {order.status === 'Menunggu Konfirmasi' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleStatusChange(order.order_id, 'Sedang Disiapkan')
                                    }
                                    className="px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-50 font-label text-label-sm transition-colors"
                                  >
                                    Terima
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleStatusChange(order.order_id, 'Dibatalkan')
                                    }
                                    className="px-2.5 py-1.5 rounded-md border border-error text-error hover:bg-error-tint disabled:opacity-50 font-label text-label-sm transition-colors"
                                  >
                                    Tolak
                                  </button>
                                </>
                              )}

                              {order.status === 'Sedang Disiapkan' && (
                                <button
                                  type="button"
                                  onClick={() => openOrderDrawer(order.order_id)}
                                  className="px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-sm transition-colors whitespace-nowrap shadow-sm"
                                >
                                  Tugaskan Kurir
                                </button>
                              )}

                              {order.status === 'Dalam Pengantaran' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/gis-map?order=${order.order_id}`)}
                                    className="px-3 py-1.5 rounded-md border border-outline bg-surface hover:bg-surface-beige text-on-surface font-label text-label-sm transition-colors"
                                  >
                                    Pantau
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleStatusChange(order.order_id, 'Selesai')
                                    }
                                    className="px-3 py-1.5 rounded-md bg-secondary text-on-secondary hover:bg-primary disabled:opacity-50 font-label text-label-sm transition-colors"
                                  >
                                    Selesai
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setInvoiceOrder(order)}
                                aria-label={`Lihat invoice ${order.order_code}`}
                                title="Lihat Preview Invoice"
                                className="p-1.5 rounded-md border border-outline bg-surface hover:bg-surface-beige text-on-surface"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  receipt_long
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>

        {/* Responsive Slide-Over Overlay Drawer (always visible in viewport on all screen sizes) */}
        {drawerOpen && selectedOrder && (
          <div
            className="fixed inset-0 z-40 flex justify-end bg-on-canvas/40 backdrop-blur-[1px]"
            onClick={() => !assigning && setDrawerOpen(false)}
          >
            <aside
              aria-label="Drawer penugasan kurir"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] h-full bg-surface border-l border-outline shadow-2xl flex flex-col"
            >
              {/* Fixed Drawer Header */}
              <header className="px-gutter-lg py-gutter-md border-b border-outline bg-canvas flex items-center justify-between shrink-0">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface tabular-nums">
                    {canAssignSelectedOrder
                      ? `Tugaskan Kurir • ${selectedOrder.order_code}`
                      : `Detail Pesanan • ${selectedOrder.order_code}`}
                  </h2>
                  <p className="font-label text-label-sm text-surface-muted">
                    {canAssignSelectedOrder
                      ? 'Pilih armada terdekat dari restoran'
                      : `Status: ${selectedOrder.status}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup drawer"
                  className="w-8 h-8 rounded-md border border-outline bg-surface hover:bg-surface-beige inline-flex items-center justify-center text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </header>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
                {/* Route Summary Card in #EFE8DC */}
                <div className="bg-surface-beige border border-outline rounded-md p-gutter-md flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-surface-muted">
                      Rute Pengantaran
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums">
                      {formatDistance(selectedOrder.jarak_km)}
                    </span>
                  </div>
                  <p className="font-label text-label-md text-on-surface-beige">
                    {selectedOrderResto?.nama ?? 'Restoran'} → {selectedOrder.alamat_pengiriman}
                  </p>
                  <div className="pt-2 border-t border-outline flex flex-col gap-1">
                    {(selectedOrder.items ?? []).map((item) => (
                      <div
                        key={item.detail_id}
                        className="flex items-center justify-between text-body-sm text-on-surface-beige gap-2"
                      >
                        <span className="truncate">
                          {item.jumlah}x {item.nama_makanan}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {formatRupiah(item.harga * item.jumlah)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between text-body-sm text-surface-muted">
                      <span>Ongkir GIS ({formatDistance(selectedOrder.jarak_km)})</span>
                      <span className="tabular-nums">
                        {selectedOrder.ongkir === 0 ? 'Gratis' : formatRupiah(selectedOrder.ongkir)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-label text-label-md text-on-surface pt-1">
                      <span>Total ({selectedOrder.metode_pembayaran} Lunas)</span>
                      <span className="tabular-nums">{formatRupiah(selectedOrder.total)}</span>
                    </div>
                  </div>
                </div>

                {/* Selectable Courier Cards */}
                <div className="flex flex-col gap-2.5">
                  <p className="font-label text-label-md text-on-surface">Armada Kurir Tersedia</p>

                  {couriers.map((courier) => {
                    const isAssignedHere = selectedOrder.courier_id === courier.courier_id;
                    const busy = isCourierBusy(courier.courier_id);
                    const isChosen =
                      selectedCourierId === courier.courier_id ||
                      (!canAssignSelectedOrder && isAssignedHere);

                    return (
                      <button
                        key={courier.courier_id}
                        type="button"
                        disabled={!canAssignSelectedOrder}
                        onClick={() => setSelectedCourierId(courier.courier_id)}
                        className={`text-left rounded-md p-3.5 flex items-center justify-between gap-2 transition-colors duration-state-change ${
                          isChosen
                            ? 'bg-canvas border-2 border-primary'
                            : !busy
                              ? 'bg-surface border border-outline hover:border-secondary'
                              : 'bg-surface-beige/50 border border-outline'
                        } ${!canAssignSelectedOrder ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        <div>
                          <p className="font-title text-title-md text-on-surface">{courier.nama}</p>
                          <p className="font-body text-body-sm text-surface-muted">
                            {courier.kendaraan} • {courier.plat_nomor}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                            isAssignedHere
                              ? 'bg-primary text-on-primary'
                              : !busy
                                ? 'bg-primary-tint text-on-primary-tint'
                                : 'bg-warning-tint text-on-warning-tint'
                          }`}
                        >
                          {isAssignedHere ? 'Bertugas' : !busy ? 'Tersedia' : 'Mengantar'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Live delivery progress inside drawer */}
                {selectedOrder.status === 'Dalam Pengantaran' && simulations[selectedOrder.order_id] && (
                  <div className="bg-canvas border border-outline rounded-md p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-label-sm font-label">
                      <span className="text-secondary">
                        {simulations[selectedOrder.order_id].isRunning
                          ? 'Kurir sedang bergerak otomatis...'
                          : 'Pengantaran dijeda'}
                      </span>
                      <span className="tabular-nums text-on-surface font-semibold">
                        {Math.round(simulations[selectedOrder.order_id].progress * 100)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-beige overflow-hidden">
                      <div
                        style={{
                          width: `${Math.round(simulations[selectedOrder.order_id].progress * 100)}%`,
                        }}
                        className="h-full rounded-full bg-primary transition-all duration-300"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleDeliverySimulation(selectedOrder.order_id)}
                      className="mt-1 self-start text-[12px] font-label text-secondary hover:underline"
                    >
                      {simulations[selectedOrder.order_id].isRunning
                        ? '⏸ Jeda Pergerakan Kurir'
                        : '▶ Lanjutkan Pergerakan Kurir'}
                    </button>
                  </div>
                )}
              </div>

              {/* Pinned Bottom CTA */}
              <footer className="p-gutter-lg border-t border-outline bg-surface shrink-0 flex flex-col gap-2">
                {canAssignSelectedOrder ? (
                  <button
                    type="button"
                    disabled={assigning || !selectedCourierId}
                    onClick={() => void handleAssignCourier()}
                    className="w-full py-3 px-4 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                  >
                    {assigning ? 'Menugaskan Kurir...' : 'Pilih Kurir & Mulai Pengantaran'}
                  </button>
                ) : selectedOrder.status === 'Dalam Pengantaran' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate(`/gis-map?order=${selectedOrder.order_id}`);
                    }}
                    className="w-full py-3 px-4 rounded-md bg-secondary text-on-secondary hover:bg-primary font-label text-label-lg transition-colors duration-state-change"
                  >
                    Pantau Kurir Live di Peta GIS
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setInvoiceOrder(selectedOrder);
                    }}
                    className="w-full py-3 px-4 rounded-md border border-outline bg-surface hover:bg-surface-beige text-on-surface font-label text-label-lg transition-colors duration-state-change"
                  >
                    Buka Preview Invoice
                  </button>
                )}
              </footer>
            </aside>
          </div>
        )}
      </div>

      {/* Invoice Preview Modal */}
      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          restaurant={restoMap.get(invoiceOrder.restaurant_id)}
          courier={invoiceOrder.courier_id ? courierMap.get(invoiceOrder.courier_id) : undefined}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
    </AdminLayout>
  );
};
