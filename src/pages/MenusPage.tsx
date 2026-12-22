import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { FOOD_CATEGORIES, resolveImageUrl } from '../constants/assets';
import { useAdmin } from '../context/AdminContext';
import { formatRupiah } from '../lib/gis';
import type { FoodInput, FoodItem } from '../types/models';

export const MenusPage: React.FC = () => {
  const {
    restaurants,
    foods,
    createFood,
    updateFood,
    deleteFood,
    showToast,
  } = useAdmin();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua Kategori');
  const [restaurantFilter, setRestaurantFilter] = useState<string>(
    () => searchParams.get('restaurant') ?? 'all'
  );

  // Right slide-over drawer state
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [form, setForm] = useState<FoodInput>({
    restaurant_id: '',
    nama_makanan: '',
    harga: 25000,
    foto: 'alas-daun',
    deskripsi: '',
    kategori: 'Makanan',
    is_available: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FoodItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const restoMap = useMemo(
    () => new Map(restaurants.map((r) => [r.restaurant_id, r])),
    [restaurants]
  );

  // Default form restaurant_id once restaurants load
  useEffect(() => {
    if (!form.restaurant_id && restaurants.length > 0) {
      const preferred =
        restaurantFilter !== 'all'
          ? restaurants.find((r) => r.restaurant_id === restaurantFilter) ?? restaurants[0]
          : restaurants[0];
      setForm((prev) => ({
        ...prev,
        restaurant_id: preferred.restaurant_id,
        foto: preferred.image_key,
      }));
    }
  }, [restaurants, restaurantFilter, form.restaurant_id]);

  // Keep query param sync if navigated from GIS Map "Lihat Menu"
  const restoQueryParam = searchParams.get('restaurant');
  useEffect(() => {
    if (restoQueryParam) {
      setRestaurantFilter(restoQueryParam);
    }
  }, [restoQueryParam]);

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods.filter((f) => {
      if (restaurantFilter !== 'all' && f.restaurant_id !== restaurantFilter) {
        return false;
      }
      if (categoryFilter !== 'Semua Kategori' && f.kategori !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const restoName = restoMap.get(f.restaurant_id)?.nama.toLowerCase() ?? '';
      return (
        f.nama_makanan.toLowerCase().includes(q) ||
        f.deskripsi.toLowerCase().includes(q) ||
        restoName.includes(q)
      );
    });
  }, [foods, restaurantFilter, categoryFilter, query, restoMap]);

  const startCreateNew = () => {
    const defaultResto =
      (restaurantFilter !== 'all' ? restoMap.get(restaurantFilter) : restaurants[0]) ??
      restaurants[0];
    setEditingFood(null);
    setForm({
      restaurant_id: defaultResto?.restaurant_id ?? '',
      nama_makanan: '',
      harga: 25000,
      foto: defaultResto?.image_key ?? 'alas-daun',
      deskripsi: '',
      kategori: 'Makanan',
      is_available: true,
    });
    setDrawerOpen(true);
  };

  const startEditFood = (food: FoodItem) => {
    setEditingFood(food);
    setForm({
      restaurant_id: food.restaurant_id,
      nama_makanan: food.nama_makanan,
      harga: food.harga,
      foto: food.foto,
      deskripsi: food.deskripsi,
      kategori: food.kategori,
      is_available: food.is_available,
    });
    setDrawerOpen(true);
  };

  const handleRestaurantSelectChange = (nextRestoId: string) => {
    const targetResto = restoMap.get(nextRestoId);
    setForm((prev) => ({
      ...prev,
      restaurant_id: nextRestoId,
      foto: editingFood ? prev.foto : targetResto?.image_key ?? prev.foto,
    }));
  };

  const handleSaveFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.restaurant_id) {
      showToast('Pilih restoran asal terlebih dahulu.', 'error');
      return;
    }
    if (!form.nama_makanan.trim()) {
      showToast('Nama makanan atau minuman wajib diisi.', 'error');
      return;
    }
    if (form.harga < 0 || Number.isNaN(form.harga)) {
      showToast('Harga tidak valid.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingFood) {
        await updateFood(editingFood.food_id, form);
      } else {
        await createFood(form);
      }
      startCreateNew();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan menu.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (food: FoodItem) => {
    try {
      await updateFood(food.food_id, { is_available: !food.is_available });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui stok menu.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteFood(deleteTarget.food_id);
      if (editingFood?.food_id === deleteTarget.food_id) {
        startCreateNew();
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus menu.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Manajemen Katalog Menu"
      breadcrumb="RasaLoka Admin / Sinkronisasi Katalog Mobile"
      noPadding
    >
      <div className="flex-1 flex flex-col xl:flex-row min-w-0">
        {/* Main Catalog Area */}
        <main className="flex-1 p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md min-w-0">
          {/* Top Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex items-center w-full sm:w-80">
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
                placeholder="Cari menu makanan atau restoran..."
                className="w-full rounded-md border border-outline bg-surface-beige pl-10 pr-3.5 py-2 text-body-md text-on-surface-beige placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex items-center gap-gutter-sm">
              <select
                aria-label="Filter kategori menu"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="Semua Kategori">Semua Kategori</option>
                {FOOD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={startCreateNew}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary hover:bg-secondary font-label text-label-lg transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span>Tambah Menu</span>
              </button>
            </div>
          </div>

          {/* Horizontal Restaurant Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRestaurantFilter('all')}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                restaurantFilter === 'all'
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline text-on-surface hover:bg-surface-beige'
              }`}
            >
              Semua Resto ({foods.length})
            </button>
            {restaurants.map((resto) => {
              const active = restaurantFilter === resto.restaurant_id;
              return (
                <button
                  key={resto.restaurant_id}
                  type="button"
                  onClick={() => setRestaurantFilter(resto.restaurant_id)}
                  className={`px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline text-on-surface hover:bg-surface-beige'
                  }`}
                >
                  {resto.nama}
                </button>
              );
            })}
          </div>

          {/* Menu Table Card */}
          <div className="bg-surface border border-outline rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-beige border-b border-outline">
                  <tr>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Foto &amp; Nama Menu
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Restoran Asal
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Kategori
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Harga
                    </th>
                    <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-beige">
                      Ketersediaan
                    </th>
                    <th scope="col" className="px-gutter-md py-3 text-right font-label text-label-md text-on-surface-beige">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredFoods.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-md py-10 text-center text-body-sm text-surface-muted"
                      >
                        Belum ada item menu untuk filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredFoods.map((food) => {
                      const resto = restoMap.get(food.restaurant_id);
                      const isEditingRow = editingFood?.food_id === food.food_id;
                      return (
                        <tr
                          key={food.food_id}
                          className={`transition-colors duration-state-change ${
                            isEditingRow ? 'bg-primary-tint/30' : 'hover:bg-canvas'
                          }`}
                        >
                          <td className="px-gutter-md py-3.5">
                            <div className="flex items-center gap-3">
                              <img
                                src={resolveImageUrl(food.foto, resto?.image_key ?? 'alas-daun')}
                                alt={food.nama_makanan}
                                className="w-12 h-12 rounded-md object-cover border border-outline shrink-0 bg-surface-beige"
                              />
                              <div className="min-w-0">
                                <p className="font-body text-body-md font-medium text-on-surface">
                                  {food.nama_makanan}
                                </p>
                                <p className="font-body text-body-sm text-surface-muted line-clamp-1 max-w-xs">
                                  {food.deskripsi || 'Tanpa deskripsi'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="inline-block px-2.5 py-1 rounded-full bg-surface-beige text-on-surface-beige font-label text-label-sm">
                              {resto?.nama ?? 'Restoran'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="font-body text-body-sm text-on-surface">
                              {food.kategori}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="font-label text-label-lg text-on-surface tabular-nums whitespace-nowrap">
                              {formatRupiah(food.harga)}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={food.is_available}
                              onClick={() => void handleToggleAvailable(food)}
                              className="inline-flex items-center gap-2"
                            >
                              <span
                                className={`w-9 h-5 rounded-full relative inline-flex items-center px-0.5 transition-colors ${
                                  food.is_available ? 'bg-secondary' : 'bg-outline-strong'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded-full bg-surface transition-transform ${
                                    food.is_available ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </span>
                              {food.is_available ? (
                                <span className="font-label text-label-sm text-secondary">
                                  Tersedia
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-error-tint text-on-error-tint font-label text-label-sm">
                                  Habis
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="px-gutter-md py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditFood(food)}
                                aria-label={`Edit ${food.nama_makanan}`}
                                className="p-1.5 rounded-md border border-outline bg-surface hover:bg-surface-beige text-on-surface"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(food)}
                                aria-label={`Hapus ${food.nama_makanan}`}
                                className="p-1.5 rounded-md border border-outline bg-surface hover:bg-error-tint text-error"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  delete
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

        {/* Right-side Slide-Over Drawer: Tambah / Edit Menu */}
        {drawerOpen && (
          <aside
            aria-label="Form tambah atau edit menu"
            className="w-full xl:w-[350px] shrink-0 bg-surface border-t xl:border-t-0 xl:border-l border-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg"
          >
            <div className="flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between pb-gutter-sm border-b border-outline">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    {editingFood ? 'Edit Item Menu' : 'Tambah Menu Baru'}
                  </h2>
                  <p className="font-label text-label-sm text-surface-muted">
                    Langsung tampil di katalog mobile
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup drawer"
                  className="w-8 h-8 rounded-md border border-outline hover:bg-surface-beige inline-flex items-center justify-center text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </header>

              <form
                id="menu-drawer-form"
                className="flex flex-col gap-3.5"
                onSubmit={(e) => void handleSaveFood(e)}
              >
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Pilih Restoran</span>
                  <select
                    required
                    value={form.restaurant_id}
                    onChange={(e) => handleRestaurantSelectChange(e.target.value)}
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    {restaurants.map((r) => (
                      <option key={r.restaurant_id} value={r.restaurant_id}>
                        {r.nama}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    Nama Makanan / Minuman
                  </span>
                  <input
                    type="text"
                    required
                    value={form.nama_makanan}
                    onChange={(e) => setForm((p) => ({ ...p, nama_makanan: e.target.value }))}
                    placeholder="Contoh: Matcha Oat Latte"
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Harga (Rp)</span>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={form.harga}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, harga: parseInt(e.target.value, 10) || 0 }))
                    }
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Kategori</span>
                  <div className="flex flex-wrap gap-2">
                    {FOOD_CATEGORIES.map((cat) => {
                      const active = form.kategori === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, kategori: cat }))}
                          className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                            active
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-beige text-on-surface-beige hover:bg-outline'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    Deskripsi Singkat
                  </span>
                  <textarea
                    rows={3}
                    value={form.deskripsi}
                    onChange={(e) => setForm((p) => ({ ...p, deskripsi: e.target.value }))}
                    placeholder="Jelaskan bahan utama atau porsi..."
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <div className="flex items-center justify-between bg-canvas border border-outline rounded-md px-3 py-2">
                  <span className="font-label text-label-sm text-on-surface">
                    Stok Tersedia di Mobile
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.is_available}
                    onClick={() => setForm((p) => ({ ...p, is_available: !p.is_available }))}
                    className={`w-9 h-5 rounded-full relative inline-flex items-center px-0.5 transition-colors ${
                      form.is_available ? 'bg-secondary' : 'bg-outline-strong'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-surface transition-transform ${
                        form.is_available ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </form>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                form="menu-drawer-form"
                disabled={saving}
                className="w-full py-2.5 px-4 rounded-md bg-primary text-on-primary hover:bg-secondary disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
              >
                {saving ? 'Menyimpan...' : editingFood ? 'Simpan Perubahan Menu' : 'Simpan Menu'}
              </button>
              {editingFood && (
                <button
                  type="button"
                  onClick={startCreateNew}
                  className="w-full py-2 px-4 rounded-md border border-outline text-on-surface hover:bg-surface-beige font-label text-label-md"
                >
                  Batal Edit (Buat Baru)
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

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
            <h3 className="font-headline text-headline-sm text-on-surface">Hapus Menu Makanan?</h3>
            <p className="font-body text-body-sm text-surface-muted">
              Menu <strong>{deleteTarget.nama_makanan}</strong> akan dihapus permanen dari katalog
              database &amp; aplikasi pelanggan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md border border-outline bg-surface hover:bg-surface-beige font-label text-label-md"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-md bg-error text-on-error hover:opacity-90 disabled:opacity-60 font-label text-label-md"
              >
                {deleting ? 'Menghapus...' : 'Hapus Menu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
