import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { PinPickerMap } from '../components/PinPickerMap';
import {
  IMAGE_KEY_OPTIONS,
  resolveImageUrl,
  RESTAURANT_CATEGORIES,
  UNLA_COORDS,
} from '../constants/assets';
import { useAdmin } from '../context/AdminContext';
import { formatDistance } from '../lib/gis';
import type { Restaurant, RestaurantInput } from '../types/models';

const EMPTY_FORM: RestaurantInput = {
  nama: '',
  alamat: '',
  kategori: 'Nasi & Sunda',
  jam_buka: '09:00 - 21:00',
  rating: 4.8,
  latitude: UNLA_COORDS.latitude,
  longitude: UNLA_COORDS.longitude,
  image_key: 'alas-daun',
  foto_url: '',
  is_open: true,
};

export const RestaurantsPage: React.FC = () => {
  const {
    restaurants,
    createRestaurant,
    updateRestaurant,
    deleteRestaurant,
    showToast,
  } = useAdmin();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua Kategori');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingResto, setEditingResto] = useState<Restaurant | null>(null);
  const [form, setForm] = useState<RestaurantInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Restaurant | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Support deep link from GIS Map page: /restaurants?edit={restaurant_id}
  const editParam = searchParams.get('edit');
  useEffect(() => {
    if (!editParam || restaurants.length === 0) return;
    const found = restaurants.find((r) => r.restaurant_id === editParam);
    if (found) {
      setEditingResto(found);
      setForm({
        nama: found.nama,
        alamat: found.alamat,
        kategori: found.kategori,
        jam_buka: found.jam_buka,
        rating: found.rating,
        latitude: found.latitude,
        longitude: found.longitude,
        image_key: found.image_key,
        foto_url: found.foto_url ?? '',
        is_open: found.is_open,
      });
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [editParam, restaurants, setSearchParams]);

  const filteredRestaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (categoryFilter !== 'Semua Kategori' && r.kategori !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.nama.toLowerCase().includes(q) ||
        r.alamat.toLowerCase().includes(q) ||
        r.kategori.toLowerCase().includes(q)
      );
    });
  }, [restaurants, query, categoryFilter]);

  const openCreateModal = () => {
    setEditingResto(null);
    setForm({
      ...EMPTY_FORM,
      latitude: UNLA_COORDS.latitude,
      longitude: UNLA_COORDS.longitude,
    });
    setModalOpen(true);
  };

  const openEditModal = (resto: Restaurant) => {
    setEditingResto(resto);
    setForm({
      nama: resto.nama,
      alamat: resto.alamat,
      kategori: resto.kategori,
      jam_buka: resto.jam_buka,
      rating: resto.rating,
      latitude: resto.latitude,
      longitude: resto.longitude,
      image_key: resto.image_key,
      foto_url: resto.foto_url ?? '',
      is_open: resto.is_open,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim() || !form.alamat.trim()) {
      showToast('Nama restoran dan alamat lengkap wajib diisi.', 'error');
      return;
    }
    if (Number.isNaN(form.latitude) || Number.isNaN(form.longitude)) {
      showToast('Koordinat Latitude & Longitude tidak valid.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload: RestaurantInput = {
        ...form,
        foto_url: form.foto_url?.trim() || null,
      };
      if (editingResto) {
        await updateRestaurant(editingResto.restaurant_id, payload);
      } else {
        await createRestaurant(payload);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data restoran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleStatus = async (resto: Restaurant) => {
    try {
      await updateRestaurant(resto.restaurant_id, { is_open: !resto.is_open });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRestaurant(deleteTarget.restaurant_id);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus restoran.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Data Restoran & Pin Spasial"
      breadcrumb="RasaLoka Admin / Manajemen Mitra Restoran"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-sm flex-1 min-w-[260px]">
          <div className="relative flex items-center w-full max-w-sm">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] text-surface-muted absolute left-3.5"
            >
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari restoran atau alamat..."
              className="w-full rounded-md border border-outline bg-surface-beige pl-10 pr-3.5 py-2 text-body-md text-on-surface-beige placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <select
            aria-label="Filter kategori restoran"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="Semua Kategori">Semua Kategori</option>
            {RESTAURANT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-lg transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Tambah Restoran</span>
        </button>
      </div>

      {/* Restaurant Table */}
      <div className="bg-surface border border-outline rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-beige border-b border-outline">
              <tr>
                <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                  Restoran
                </th>
                <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                  Kategori
                </th>
                <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                  Koordinat PostGIS
                </th>
                <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                  Jam Buka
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
              {filteredRestaurants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-gutter-md py-10 text-center text-body-sm text-surface-muted">
                    Tidak ada restoran yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              ) : (
                filteredRestaurants.map((resto) => (
                  <tr
                    key={resto.restaurant_id}
                    className="hover:bg-canvas transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveImageUrl(resto.foto_url || resto.image_key, resto.image_key)}
                          alt={resto.nama}
                          className="w-11 h-11 rounded-md object-cover border border-outline shrink-0 bg-surface-beige"
                        />
                        <div>
                          <p className="font-body text-body-md font-medium text-on-surface">
                            {resto.nama}
                          </p>
                          <p className="font-body text-body-sm text-surface-muted">
                            {resto.alamat}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <span className="font-body text-body-sm text-on-surface">
                        {resto.kategori}
                      </span>
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <span className="font-mono text-mono-sm bg-surface-beige text-on-surface-beige px-2.5 py-1 rounded-sm tabular-nums">
                          {resto.latitude.toFixed(6)}, {resto.longitude.toFixed(6)}
                        </span>
                        <span className="font-label text-[11px] text-secondary tabular-nums">
                          {formatDistance(resto.jarak_km ?? 0)} dari UNLA
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <span className="font-body text-body-sm text-surface-muted tabular-nums">
                        {resto.jam_buka}
                      </span>
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <button
                        type="button"
                        onClick={() => void handleQuickToggleStatus(resto)}
                        title="Klik untuk mengubah status buka/tutup"
                        className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors ${
                          resto.is_open
                            ? 'bg-primary-tint text-on-primary-tint hover:bg-secondary hover:text-on-secondary'
                            : 'bg-error-tint text-on-error-tint hover:bg-error hover:text-on-error'
                        }`}
                      >
                        {resto.is_open ? 'Buka' : 'Tutup'}
                      </button>
                    </td>
                    <td className="px-gutter-md py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(resto)}
                          aria-label={`Edit restoran ${resto.nama}`}
                          title="Edit info & pin spasial PostGIS"
                          className="p-2 rounded-md border border-outline bg-surface hover:bg-surface-beige text-on-surface transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            edit_location_alt
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(resto)}
                          aria-label={`Hapus restoran ${resto.nama}`}
                          title="Hapus restoran"
                          className="p-2 rounded-md border border-outline bg-surface hover:bg-error-tint text-error transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Centered Large Modal (960px wide): Tambah / Edit Lokasi Restoran GIS */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-40 bg-on-canvas/45 flex items-center justify-center p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-resto-title"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="w-full max-w-[960px] bg-surface border border-outline rounded-xl overflow-hidden flex flex-col shadow-xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <header className="px-gutter-lg py-gutter-md border-b border-outline flex items-center justify-between bg-canvas">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-md bg-primary-tint text-on-primary-tint inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_location_alt
                  </span>
                </span>
                <div>
                  <h2 id="modal-resto-title" className="font-headline text-headline-sm text-on-surface">
                    {editingResto ? 'Edit Lokasi Restoran GIS' : 'Tambah Lokasi Restoran GIS'}
                  </h2>
                  <p className="font-label text-label-sm text-surface-muted">
                    Geser atau klik pin peta untuk memperbarui GEOGRAPHY(POINT, 4326) di PostGIS
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="w-9 h-9 rounded-md border border-outline bg-surface hover:bg-surface-beige inline-flex items-center justify-center text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            {/* Modal Body: Split 50% Pin Picker / 50% Form */}
            <div className="p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-lg max-h-[82vh] overflow-y-auto">
              {/* Left 50%: Interactive Leaflet Pin Picker */}
              <div className="flex flex-col gap-gutter-md">
                <PinPickerMap
                  latitude={form.latitude}
                  longitude={form.longitude}
                  onChange={(lat, lng) =>
                    setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))
                  }
                  className="w-full h-[340px]"
                />

                {/* 2 Coordinate Boxes (editable + live-synced with map pin) */}
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="bg-surface-beige border border-outline rounded-md px-3 py-2 flex flex-col">
                    <span className="font-label text-label-sm text-surface-muted">Latitude</span>
                    <input
                      type="number"
                      step="0.000001"
                      value={form.latitude}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          latitude: parseFloat(e.target.value) || UNLA_COORDS.latitude,
                        }))
                      }
                      className="bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface-beige tabular-nums focus:ring-0 mt-0.5"
                    />
                  </label>
                  <label className="bg-surface-beige border border-outline rounded-md px-3 py-2 flex flex-col">
                    <span className="font-label text-label-sm text-surface-muted">Longitude</span>
                    <input
                      type="number"
                      step="0.000001"
                      value={form.longitude}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          longitude: parseFloat(e.target.value) || UNLA_COORDS.longitude,
                        }))
                      }
                      className="bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface-beige tabular-nums focus:ring-0 mt-0.5"
                    />
                  </label>
                </div>
              </div>

              {/* Right 50%: Restaurant Metadata Form */}
              <form
                className="flex flex-col justify-between gap-gutter-md"
                onSubmit={(e) => void handleSave(e)}
              >
                <div className="flex flex-col gap-3.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">Nama Restoran</span>
                    <input
                      type="text"
                      required
                      value={form.nama}
                      onChange={(e) => setForm((p) => ({ ...p, nama: e.target.value }))}
                      placeholder="Contoh: Warung Sunda Karapitan"
                      className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-on-surface">
                        Kategori Kuliner
                      </span>
                      <select
                        value={form.kategori}
                        onChange={(e) => setForm((p) => ({ ...p, kategori: e.target.value }))}
                        className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        {RESTAURANT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-on-surface">
                        Jam Operasional
                      </span>
                      <input
                        type="text"
                        value={form.jam_buka}
                        onChange={(e) => setForm((p) => ({ ...p, jam_buka: e.target.value }))}
                        placeholder="09:00 - 21:00"
                        className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">Alamat Lengkap</span>
                    <textarea
                      rows={2}
                      required
                      value={form.alamat}
                      onChange={(e) => setForm((p) => ({ ...p, alamat: e.target.value }))}
                      placeholder="Jl. Karapitan No. ..., Lengkong, Bandung"
                      className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-on-surface">
                        Foto Preset (Mobile &amp; Web)
                      </span>
                      <select
                        value={form.image_key}
                        onChange={(e) => setForm((p) => ({ ...p, image_key: e.target.value }))}
                        className="rounded-md border border-outline bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        {IMAGE_KEY_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-on-surface">
                        Rating Awal (1.0 - 5.0)
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        max="5"
                        value={form.rating}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            rating: Math.min(5, Math.max(1, parseFloat(e.target.value) || 4.7)),
                          }))
                        }
                        className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between bg-canvas border border-outline rounded-md px-3.5 py-2.5">
                    <div>
                      <p className="font-label text-label-md text-on-surface">
                        Status Buka di Aplikasi Mobile
                      </p>
                      <p className="font-label text-label-sm text-surface-muted">
                        Tampilkan restoran pada pencarian terdekat
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.is_open}
                      onClick={() => setForm((p) => ({ ...p, is_open: !p.is_open }))}
                      className={`w-10 h-5 rounded-full relative inline-flex items-center px-0.5 transition-colors ${
                        form.is_open ? 'bg-secondary' : 'bg-outline-strong'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full bg-surface transition-transform ${
                          form.is_open ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-md border border-outline bg-surface text-on-surface hover:bg-surface-beige font-label text-label-lg transition-colors duration-state-change"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan ke Database PostGIS'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-canvas/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-surface border border-outline rounded-xl p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-md bg-error-tint text-error inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  warning
                </span>
              </span>
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Hapus Mitra Restoran?
                </h3>
                <p className="font-body text-body-sm text-surface-muted mt-1">
                  Restoran <strong>{deleteTarget.nama}</strong> beserta seluruh menu makanan yang
                  terkait akan dihapus permanen dari database Supabase dan aplikasi mobile.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md border border-outline bg-surface hover:bg-surface-beige font-label text-label-md text-on-surface"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-md bg-error text-on-error hover:opacity-90 disabled:opacity-60 font-label text-label-md"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
