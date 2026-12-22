import React from 'react';
import { formatDistance, formatFullDateWib, formatRupiah } from '../lib/gis';
import type { Courier, Order, Restaurant } from '../types/models';

interface InvoiceModalProps {
  order: Order;
  restaurant?: Restaurant;
  courier?: Courier;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  restaurant,
  courier,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-on-canvas/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-outline rounded-xl overflow-hidden shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-gutter-lg py-gutter-md bg-primary text-on-primary flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-md bg-secondary inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                receipt_long
              </span>
            </span>
            <div>
              <h2 id="invoice-modal-title" className="font-headline text-headline-sm">
                Invoice Pesanan {order.order_code}
              </h2>
              <p className="font-label text-label-sm text-primary-tint">
                {formatFullDateWib(order.tanggal)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup invoice"
            className="w-8 h-8 rounded-md bg-secondary/70 hover:bg-secondary inline-flex items-center justify-center text-on-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Body */}
        <div className="p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto">
          {/* Status & Payment */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-primary-tint/70 border border-outline rounded-md px-3.5 py-2.5">
            <div>
              <p className="font-label text-label-sm text-surface-muted">Status Pesanan</p>
              <p className="font-label text-label-lg text-primary">{order.status}</p>
            </div>
            <div className="text-right">
              <p className="font-label text-label-sm text-surface-muted">Metode Pembayaran</p>
              <p className="font-label text-label-lg text-on-surface">
                {order.metode_pembayaran} • Lunas
              </p>
            </div>
          </div>

          {/* Parties & GIS Route */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-sm">
            <div className="bg-canvas border border-outline rounded-md p-3">
              <p className="font-label text-label-sm text-surface-muted">Pelanggan & Tujuan</p>
              <p className="font-label text-label-md text-on-surface mt-1">{order.customer_name}</p>
              <p className="text-surface-muted mt-0.5">{order.alamat_pengiriman}</p>
              <p className="font-mono text-[11px] text-secondary mt-1.5 tabular-nums">
                {order.delivery_lat.toFixed(5)}, {order.delivery_lng.toFixed(5)}
              </p>
            </div>
            <div className="bg-canvas border border-outline rounded-md p-3">
              <p className="font-label text-label-sm text-surface-muted">Mitra Restoran & Kurir</p>
              <p className="font-label text-label-md text-on-surface mt-1">
                {restaurant?.nama ?? 'Restoran Mitra'}
              </p>
              <p className="text-surface-muted mt-0.5">
                Jarak GIS: <strong className="text-on-surface">{formatDistance(order.jarak_km)}</strong>
              </p>
              <p className="text-surface-muted mt-1">
                Kurir:{' '}
                <strong className="text-on-surface">
                  {courier ? `${courier.nama} (${courier.plat_nomor})` : 'Belum ditugaskan'}
                </strong>
              </p>
            </div>
          </div>

          {/* Itemized list */}
          <div className="border border-outline rounded-md overflow-hidden">
            <div className="bg-surface-beige px-3.5 py-2 font-label text-label-md text-on-surface-beige border-b border-outline">
              Rincian Pesanan
            </div>
            <div className="divide-y divide-outline">
              {(order.items ?? []).length > 0 ? (
                (order.items ?? []).map((item) => (
                  <div
                    key={item.detail_id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-body-sm"
                  >
                    <div>
                      <span className="font-label text-on-surface">{item.jumlah}x</span>{' '}
                      <span className="text-on-surface">{item.nama_makanan}</span>
                    </div>
                    <span className="font-label text-on-surface tabular-nums">
                      {formatRupiah(item.harga * item.jumlah)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-3.5 py-3 text-body-sm text-surface-muted">
                  Detail item tidak tersedia.
                </div>
              )}
            </div>
          </div>

          {/* Totals */}
          <div className="bg-surface-beige/70 border border-outline rounded-md p-3.5 flex flex-col gap-1.5 text-body-sm">
            <div className="flex items-center justify-between text-surface-muted">
              <span>Subtotal Menu</span>
              <span className="tabular-nums text-on-surface">{formatRupiah(order.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-surface-muted">
              <span>Ongkos Kirim GIS ({formatDistance(order.jarak_km)})</span>
              <span className="tabular-nums text-on-surface">
                {order.ongkir === 0 ? 'Gratis' : formatRupiah(order.ongkir)}
              </span>
            </div>
            <div className="pt-2 mt-1 border-t border-outline flex items-center justify-between font-headline text-title-md text-primary">
              <span>Total Dibayar</span>
              <span className="tabular-nums">{formatRupiah(order.total)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="px-gutter-lg py-gutter-md bg-canvas border-t border-outline flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-outline bg-surface hover:bg-surface-beige font-label text-label-md text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              print
            </span>
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-md transition-colors"
          >
            Tutup Invoice
          </button>
        </footer>
      </div>
    </div>
  );
};
