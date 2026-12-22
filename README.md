# RasaLoka Web Admin — GIS Backoffice (Kampus UNLA Bandung)

Portal Web Admin berbasis **React + Vite + TypeScript + Tailwind CSS + Leaflet** yang terintegrasi secara **real-time** dengan aplikasi mobile Android (**RasaLoka Expo**) melalui satu database **Supabase PostgreSQL + PostGIS**.

## Fitur Utama

1. **Login Khusus Administrator** (`/login`)
   - Memverifikasi akun pada tabel `public.users` dengan `role = 'admin'` (akun `customer` otomatis ditolak dan diarahkan ke aplikasi mobile).
   - Akun demo seed: `admin@rasaloka.id`.
2. **Dashboard Operasional** (`/dashboard`)
   - KPI real-time (Restoran Terpetakan, Katalog Menu Aktif, Total Transaksi, Total Pendapatan & Rata-rata Jarak GIS).
   - Filter periode (`Hari Ini`, `7 Hari`, `30 Hari`), grafik tren pesanan 7 hari, distribusi kategori kuliner, Mini-Map UNLA & armada kurir, serta antrean pesanan baru (`Terima` / `Tolak`).
3. **Peta Sebaran GIS & Monitoring Kurir** (`/gis-map`)
   - Peta **Leaflet** interaktif (Esri World Street Map + OpenStreetMap fallback) berpusat di Kampus UNLA (`-6.917464, 107.619123`).
   - Filter pin (`Semua`, `Restoran Buka`, `Kurir Aktif`, `Tutup`) dan ring radius layanan (`1 km`, `3 km`, `5 km`).
   - Inspektor lokasi kanan (toggle status buka/tutup live, edit pin, lihat menu), rute jalan **OSRM**, serta tombol `Fokus` & `Majukan` untuk memperbarui koordinat kurir ke `delivery_locations` secara real-time.
4. **Data Restoran & Pin Spasial** (`/restaurants`)
   - CRUD penuh mitra restoran + modal **Pin Picker peta interaktif** (klik peta atau geser pin untuk memperbarui `latitude` & `longitude` → otomatis memicu trigger PostGIS `GEOGRAPHY(POINT, 4326)`).
5. **Manajemen Katalog Menu** (`/menus`)
   - CRUD penuh menu makanan/minuman, filter restoran & kategori, drawer kanan untuk tambah/edit cepat, dan toggle ketersediaan stok (`Tersedia` / `Habis`) yang langsung sinkron ke mobile.
6. **Manajemen Pesanan & Penugasan Kurir** (`/orders`)
   - Filter tab status pesanan, alur operasional lengkap (`Terima / Tolak` → `Tugaskan Kurir` via drawer kanan → `Pantau di Peta` → `Selesai`), serta **Preview & Cetak Invoice**.

## Menjalankan Secara Lokal

1. Pastikan file `.env` berisi kredensial Supabase yang sama dengan aplikasi mobile:
   ```env
   VITE_SUPABASE_URL=https://fgfwwuuxgkhruzsfymjm.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   ```
2. Install dependensi dan jalankan dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Buka browser di `http://localhost:5173`.
