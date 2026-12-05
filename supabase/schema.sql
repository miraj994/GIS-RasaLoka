-- ============================================================================
-- RasaLoka GIS — Skema Database PostgreSQL + PostGIS (Supabase)
-- Studi Kasus: Kawasan Sekitar Kampus Universitas Langlangbuana (UNLA), Bandung
-- Mencakup 7 Tabel Wajib Tugas + Fungsi Spasial PostGIS + Seed Data Bandung
-- ============================================================================

-- 1. Aktifkan ekstensi PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Tabel Users (Memenuhi atribut wajib: user_id, nama, email, password_hash, role)
CREATE TABLE IF NOT EXISTS public.users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL DEFAULT 'managed_by_supabase_auth',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Restaurants (Memenuhi atribut wajib + GEOGRAPHY(POINT, 4326))
CREATE TABLE IF NOT EXISTS public.restaurants (
  restaurant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  alamat TEXT NOT NULL,
  kategori TEXT NOT NULL,
  rating NUMERIC(2,1) NOT NULL DEFAULT 4.7,
  jam_buka TEXT NOT NULL DEFAULT '08:00 - 21:00',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  image_key TEXT NOT NULL DEFAULT 'alas-daun',
  foto_url TEXT,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks spasial GIST untuk kueri jarak terdekat cepat
CREATE INDEX IF NOT EXISTS idx_restaurants_location
  ON public.restaurants USING GIST (location);

-- Trigger otomatis mengisi kolom PostGIS GEOGRAPHY(POINT, 4326) dari latitude & longitude
CREATE OR REPLACE FUNCTION public.sync_restaurant_geography()
RETURNS TRIGGER AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_restaurant_geography ON public.restaurants;
CREATE TRIGGER trg_sync_restaurant_geography
BEFORE INSERT OR UPDATE OF latitude, longitude ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.sync_restaurant_geography();

-- 4. Tabel Foods (Memenuhi atribut wajib: food_id, restaurant_id, nama_makanan, harga, foto)
CREATE TABLE IF NOT EXISTS public.foods (
  food_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(restaurant_id) ON DELETE CASCADE,
  nama_makanan TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK (harga >= 0),
  foto TEXT NOT NULL DEFAULT '',
  deskripsi TEXT NOT NULL DEFAULT '',
  kategori TEXT NOT NULL DEFAULT 'Makanan Utama',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabel Couriers (Memenuhi atribut wajib: courier_id, nama, nomor_telepon)
CREATE TABLE IF NOT EXISTS public.couriers (
  courier_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  nomor_telepon TEXT NOT NULL,
  kendaraan TEXT NOT NULL DEFAULT 'Sepeda Motor',
  plat_nomor TEXT NOT NULL DEFAULT 'D 4821 ABC',
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. Tabel Orders (Memenuhi atribut wajib: order_id, user_id, restaurant_id, tanggal, total, status)
CREATE TABLE IF NOT EXISTS public.orders (
  order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT 'Mahasiswa UNLA',
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(restaurant_id) ON DELETE CASCADE,
  courier_id UUID REFERENCES public.couriers(courier_id) ON DELETE SET NULL,
  tanggal TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subtotal INTEGER NOT NULL DEFAULT 0,
  ongkir INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  jarak_km DOUBLE PRECISION NOT NULL DEFAULT 0,
  alamat_pengiriman TEXT NOT NULL DEFAULT '',
  delivery_lat DOUBLE PRECISION NOT NULL DEFAULT -6.917464,
  delivery_lng DOUBLE PRECISION NOT NULL DEFAULT 107.619123,
  metode_pembayaran TEXT NOT NULL DEFAULT 'QRIS',
  status TEXT NOT NULL DEFAULT 'Menunggu Konfirmasi'
    CHECK (status IN ('Menunggu Konfirmasi', 'Sedang Disiapkan', 'Dalam Pengantaran', 'Selesai', 'Dibatalkan'))
);

-- 7. Tabel Order_Details (Memenuhi atribut wajib: detail_id, order_id, food_id, jumlah, harga)
CREATE TABLE IF NOT EXISTS public.order_details (
  detail_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
  food_id UUID NOT NULL REFERENCES public.foods(food_id) ON DELETE CASCADE,
  nama_makanan TEXT NOT NULL,
  jumlah INTEGER NOT NULL CHECK (jumlah > 0),
  harga INTEGER NOT NULL CHECK (harga >= 0)
);

-- 8. Tabel Delivery_Locations (Memenuhi atribut wajib: delivery_id, order_id, latitude, longitude, timestamp)
CREATE TABLE IF NOT EXISTS public.delivery_locations (
  delivery_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  "timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.sync_delivery_geography()
RETURNS TRIGGER AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_delivery_geography ON public.delivery_locations;
CREATE TRIGGER trg_sync_delivery_geography
BEFORE INSERT OR UPDATE OF latitude, longitude ON public.delivery_locations
FOR EACH ROW EXECUTE FUNCTION public.sync_delivery_geography();

-- 9. Fungsi RPC PostGIS: Pencarian Restoran Terdekat dalam Radius (meter)
CREATE OR REPLACE FUNCTION public.get_nearest_restaurants(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT 5000
)
RETURNS TABLE (
  restaurant_id UUID,
  nama TEXT,
  alamat TEXT,
  kategori TEXT,
  rating NUMERIC,
  jam_buka TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  image_key TEXT,
  is_open BOOLEAN,
  jarak_km DOUBLE PRECISION
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.restaurant_id,
    r.nama,
    r.alamat,
    r.kategori,
    r.rating,
    r.jam_buka,
    r.latitude,
    r.longitude,
    r.image_key,
    r.is_open,
    ROUND((ST_Distance(
      r.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) / 1000.0)::numeric, 2)::DOUBLE PRECISION AS jarak_km
  FROM public.restaurants r
  WHERE ST_DWithin(
    r.location,
    ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
    radius_meters
  )
  ORDER BY jarak_km ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- 10. Kebijakan RLS (Mode Praktikum / Demo Terbuka untuk Klien Anon & Authenticated)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['users', 'restaurants', 'foods', 'couriers', 'orders', 'order_details', 'delivery_locations']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "demo_all_%I" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "demo_all_%I" ON public.%I FOR ALL USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

-- 11. Publikasi Realtime untuk pembaruan status pesanan & koordinat kurir
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'delivery_locations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_locations;
  END IF;
END $$;

-- ============================================================================
-- 12. SEED DATA BANDUNG (Sekitar Universitas Langlangbuana - Jl. Karapitan)
-- Minimal 10 Restoran (12 data) & Minimal 20 Menu (26 item) + 3 Kurir
-- ============================================================================

INSERT INTO public.users (user_id, nama, email, password_hash, role)
VALUES
  ('11111111-1111-1111-1111-111111111101', 'Mahasiswa UNLA', 'mahasiswa@unla.ac.id', 'demo_hash_123', 'customer'),
  ('11111111-1111-1111-1111-111111111102', 'Admin Kampus UNLA', 'admin@rasaloka.id', 'demo_hash_admin', 'admin')
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.couriers (courier_id, nama, nomor_telepon, kendaraan, plat_nomor, is_available)
VALUES
  ('22222222-2222-2222-2222-222222222201', 'Raka Pratama', '0812-2345-6789', 'Honda Beat', 'D 4821 XY', TRUE),
  ('22222222-2222-2222-2222-222222222202', 'Bima Nugroho', '0813-9876-5432', 'Yamaha NMAX', 'D 2190 KL', TRUE),
  ('22222222-2222-2222-2222-222222222203', 'Sari Wulandari', '0857-1122-3344', 'Honda Vario', 'D 5512 MN', FALSE)
ON CONFLICT (courier_id) DO NOTHING;

INSERT INTO public.restaurants (restaurant_id, nama, alamat, kategori, rating, jam_buka, latitude, longitude, image_key, is_open)
VALUES
  ('33333333-3333-3333-3333-333333333301', 'Bakso So''un & Mie Ayam Lodaya', 'Jl. Veteran No. 3, Sumur Bandung', 'Mie & Bakso', 4.8, '09:00 - 21:00', -6.921800, 107.616700, 'bakso-soun-lodaya', TRUE),
  ('33333333-3333-3333-3333-333333333302', 'Bahagia Kopi', 'Jl. Banda No. 8, Merdeka, Bandung', 'Kopi & Minuman', 4.9, '07:00 - 22:00', -6.910381, 107.617751, 'bahagia-kopi', TRUE),
  ('33333333-3333-3333-3333-333333333303', 'Bumi Aki Heritage', 'Jl. L.L.R.E. Martadinata No. 51, Citarum', 'Nasi & Sunda', 4.8, '10:00 - 22:00', -6.910300, 107.623100, 'bumi-aki-heritage', TRUE),
  ('33333333-3333-3333-3333-333333333304', 'Kopi Toko Djawa', 'Jl. Braga No. 81, Sumur Bandung', 'Kopi & Minuman', 4.9, '08:00 - 22:00', -6.917452, 107.609234, 'kopi-toko-djawa', TRUE),
  ('33333333-3333-3333-3333-333333333305', 'Golden Black Coffee', 'Braga Citywalk GF, Jl. Braga No. 99', 'Kopi & Minuman', 4.7, '09:00 - 22:00', -6.917220, 107.608420, 'golden-black-coffee', TRUE),
  ('33333333-3333-3333-3333-333333333306', 'Bakso Cuanki & Batagor Serayu', 'Jl. Serayu No. 2, Cihapit, Bandung', 'Mie & Bakso', 4.8, '11:00 - 19:00', -6.909126, 107.625738, 'bakso-cuanki-serayu', TRUE),
  ('33333333-3333-3333-3333-333333333307', 'Alas Daun Resto', 'Jl. Citarum No. 34, Cihapit, Bandung', 'Nasi & Sunda', 4.7, '10:00 - 22:00', -6.906900, 107.625400, 'alas-daun', TRUE),
  ('33333333-3333-3333-3333-333333333308', 'Warung Kopi Purnama', 'Jl. Alkateri No. 22, Braga, Bandung', 'Cemilan & Roti', 4.9, '06:30 - 21:00', -6.920012, 107.605256, 'warung-kopi-purnama', TRUE),
  ('33333333-3333-3333-3333-333333333309', 'RM Boemi Mitoha', 'Jl. Ciliwung No. 15, Cihapit, Bandung', 'Nasi & Sunda', 4.8, '10:00 - 21:30', -6.907900, 107.630200, 'boemi-mitoha', TRUE),
  ('33333333-3333-3333-3333-333333333310', 'Pesona Kampung Sunda', 'Jl. Cisangkuy No. 56, Citarum, Bandung', 'Nasi & Sunda', 4.6, '09:00 - 21:00', -6.902479, 107.621879, 'pesona-kampung-sunda', TRUE),
  ('33333333-3333-3333-3333-333333333311', 'Warung Nasi Alam Sunda', 'Jl. Otto Iskandar Dinata No. 267, Bandung', 'Nasi & Sunda', 4.7, '09:00 - 22:00', -6.923809, 107.604062, 'alam-sunda-otista', TRUE),
  ('33333333-3333-3333-3333-333333333312', 'Mie Baso Akung', 'Jl. Lodaya No. 123, Lengkong, Bandung', 'Mie & Bakso', 4.8, '10:00 - 20:00', -6.932539, 107.625598, 'mie-bakso-akung', FALSE)
ON CONFLICT (restaurant_id) DO NOTHING;

INSERT INTO public.foods (food_id, restaurant_id, nama_makanan, harga, foto, deskripsi, kategori, is_available)
VALUES
  ('44444444-4444-4444-4444-444444444401', '33333333-3333-3333-3333-333333333301', 'Bakso So''un Komplit', 28000, 'bakso-soun-lodaya', 'Bakso urat lembut, so''un bening, tetelan sapi, dan kuah kaldu gurih.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444402', '33333333-3333-3333-3333-333333333301', 'Mie Ayam Jamur Spesial', 25000, 'bakso-soun-lodaya', 'Mie kenyal racikan homemade dengan topping ayam kecap dan jamur kancing.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444403', '33333333-3333-3333-3333-333333333301', 'Es Jeruk Peras Murni', 10000, 'bakso-soun-lodaya', 'Perasan jeruk manis segar tanpa pemanis buatan.', 'Minuman', TRUE),

  ('44444444-4444-4444-4444-444444444404', '33333333-3333-3333-3333-333333333302', 'Es Kopi Susu Bahagia', 22000, 'bahagia-kopi', 'Double espresso arabika Jawa Barat dengan susu segar dan gula aren.', 'Minuman', TRUE),
  ('44444444-4444-4444-4444-444444444405', '33333333-3333-3333-3333-333333333302', 'Matcha Cream Latte', 26000, 'bahagia-kopi', 'Pure ceremonial matcha dengan fresh milk creamy dan sedikit manis.', 'Minuman', TRUE),

  ('44444444-4444-4444-4444-444444444406', '33333333-3333-3333-3333-333333333303', 'Nasi Liwet Ayam Kampung', 45000, 'bumi-aki-heritage', 'Nasi liwet gurih daun salam lengkap dengan ayam bakar kampung & sambal terasi.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444407', '33333333-3333-3333-3333-333333333303', 'Gurame Goreng Kering', 58000, 'bumi-aki-heritage', 'Ikan gurame segar goreng renyah disajikan dengan sambal kecap & cobek.', 'Makanan', TRUE),

  ('44444444-4444-4444-4444-444444444408', '33333333-3333-3333-3333-333333333304', 'Es Kopi Awan', 24000, 'kopi-toko-djawa', 'Kopi susu signature Toko Djawa dengan foam manis lembut di atasnya.', 'Minuman', TRUE),
  ('44444444-4444-4444-4444-444444444409', '33333333-3333-3333-3333-333333333304', 'Brownies Cokelat Klasik', 18000, 'kopi-toko-djawa', 'Fudgy dark chocolate brownies pendamping ngopi.', 'Cemilan', TRUE),

  ('44444444-4444-4444-4444-444444444410', '33333333-3333-3333-3333-333333333305', 'Golden Caramel Macchiato', 28000, 'golden-black-coffee', 'Espresso pekat berpadu sirup karamel panggang dan susu dingin.', 'Minuman', TRUE),
  ('44444444-4444-4444-4444-444444444411', '33333333-3333-3333-3333-333333333305', 'Butter Croissant Hangat', 22000, 'golden-black-coffee', 'Pastry berlapis renyah dengan mentega Prancis.', 'Cemilan', TRUE),

  ('44444444-4444-4444-4444-444444444412', '33333333-3333-3333-3333-333333333306', 'Cuanki Serayu Porsi Komplit', 22000, 'bakso-cuanki-serayu', 'Bakso sapi, siomay kukus, tahu goreng, dan pangsit renyah berkuah kaldu ikan.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444413', '33333333-3333-3333-3333-333333333306', 'Batagor Bumbu Kacang', 22000, 'bakso-cuanki-serayu', 'Batagor ikan tenggiri goreng garing disiram saus kacang medok & jeruk limau.', 'Cemilan', TRUE),

  ('44444444-4444-4444-4444-444444444414', '33333333-3333-3333-3333-333333333307', 'Paket Nasi Alas Daun Ayam Bakar', 36000, 'alas-daun', 'Nasi hangat beralas daun pisang dengan ayam bakar madu, tahu, tempe, dan lalap.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444415', '33333333-3333-3333-3333-333333333307', 'Cumi Bakar Rica Kemangi', 42000, 'alas-daun', 'Cumi empuk dibakar dengan bumbu rica harum kemangi.', 'Makanan', TRUE),

  ('44444444-4444-4444-4444-444444444416', '33333333-3333-3333-3333-333333333308', 'Roti Bakar Selai Srikaya', 21000, 'warung-kopi-purnama', 'Roti tebal panggang mentega dengan selai srikaya homemade legendaris sejak 1930.', 'Cemilan', TRUE),
  ('44444444-4444-4444-4444-444444444417', '33333333-3333-3333-3333-333333333308', 'Kopi Susu Panas Purnama', 19000, 'warung-kopi-purnama', 'Kopi hitam khas aroma klasik dipadu susu kental manis.', 'Minuman', TRUE),

  ('44444444-4444-4444-4444-444444444418', '33333333-3333-3333-3333-333333333309', 'Paket Empal Gepuk Boemi Mitoha', 38000, 'boemi-mitoha', 'Empal daging sapi empuk manis gurih, nasi timbel, sayur asem, dan sambal dadak.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444419', '33333333-3333-3333-3333-333333333309', 'Karedok Leunca Segar', 16000, 'boemi-mitoha', 'Sayuran segar dan leunca tumbuk bumbu kencur kacang.', 'Makanan', TRUE),

  ('44444444-4444-4444-4444-444444444420', '33333333-3333-3333-3333-333333333310', 'Nasi Tutug Oncom Komplit', 30000, 'pesona-kampung-sunda', 'Nasi aduk oncom bakar wangi kencur dengan ayam goreng serundeng & sambal goang.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444421', '33333333-3333-3333-3333-333333333310', 'Es Goyobod Kelapa Muda', 15000, 'pesona-kampung-sunda', 'Minuman tradisional Bandung berisi hunkwe, alpukat, kelapa muda, dan sirup gula merah.', 'Minuman', TRUE),

  ('44444444-4444-4444-4444-444444444422', '33333333-3333-3333-3333-333333333311', 'Ayam Penyet Sambal Dadak', 27000, 'alam-sunda-otista', 'Ayam goreng bumbu kuning digoreng garing dengan kremes & sambal dadak pedas.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444423', '33333333-3333-3333-3333-333333333311', 'Bebek Goreng Kremes', 35000, 'alam-sunda-otista', 'Bebek empuk gurih tanpa amis ditemani lalapan dan sambal terasi.', 'Makanan', TRUE),

  ('44444444-4444-4444-4444-444444444424', '33333333-3333-3333-3333-333333333312', 'Mie Yamin Manis BPTSO', 42000, 'mie-bakso-akung', 'Mie yamin manis dengan kuah terpisah berisi bakso, pangsit, tahu, siomay, dan ceker.', 'Makanan', TRUE),
  ('44444444-4444-4444-4444-444444444425', '33333333-3333-3333-3333-333333333312', 'Es Teler Segar Akung', 22000, 'mie-bakso-akung', 'Alpukat mentega, nangka, kelapa muda, dan susu dingin.', 'Minuman', TRUE)
ON CONFLICT (food_id) DO NOTHING;

-- Sample order awal untuk demo Tracking & Dashboard Admin
INSERT INTO public.orders (order_id, order_code, user_id, customer_name, restaurant_id, courier_id, subtotal, ongkir, total, jarak_km, alamat_pengiriman, delivery_lat, delivery_lng, metode_pembayaran, status)
VALUES
  ('55555555-5555-5555-5555-555555555501', '#ORD-2041', '11111111-1111-1111-1111-111111111101', 'Mahasiswa UNLA', '33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222201', 53000, 3000, 56000, 0.55, 'Gerbang Utama Kampus UNLA, Jl. Karapitan No. 116', -6.917464, 107.619123, 'QRIS', 'Dalam Pengantaran'),
  ('55555555-5555-5555-5555-555555555502', '#ORD-2042', '11111111-1111-1111-1111-111111111101', 'Rizal Firdaus', '33333333-3333-3333-3333-333333333302', NULL, 48000, 3000, 51000, 0.80, 'Gedung Pascasarjana UNLA, Lengkong', -6.917800, 107.619500, 'CampusPay', 'Menunggu Konfirmasi')
ON CONFLICT (order_code) DO NOTHING;

INSERT INTO public.order_details (detail_id, order_id, food_id, nama_makanan, jumlah, harga)
VALUES
  ('66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '44444444-4444-4444-4444-444444444401', 'Bakso So''un Komplit', 1, 28000),
  ('66666666-6666-6666-6666-666666666602', '55555555-5555-5555-5555-555555555501', '44444444-4444-4444-4444-444444444402', 'Mie Ayam Jamur Spesial', 1, 25000),
  ('66666666-6666-6666-6666-666666666603', '55555555-5555-5555-5555-555555555502', '44444444-4444-4444-4444-444444444404', 'Es Kopi Susu Bahagia', 1, 22000),
  ('66666666-6666-6666-6666-666666666604', '55555555-5555-5555-5555-555555555502', '44444444-4444-4444-4444-444444444405', 'Matcha Cream Latte', 1, 26000)
ON CONFLICT (detail_id) DO NOTHING;

INSERT INTO public.delivery_locations (delivery_id, order_id, latitude, longitude)
VALUES
  ('77777777-7777-7777-7777-777777777701', '55555555-5555-5555-5555-555555555501', -6.919600, 107.617900)
ON CONFLICT (delivery_id) DO NOTHING;
