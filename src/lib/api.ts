import { UNLA_COORDS } from '../constants/assets';
import {
  calculateHaversineKm,
  estimateDeliveryMinutes,
  type Coordinates,
  type RouteResult,
} from './gis';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  Courier,
  DeliveryLocation,
  FoodInput,
  FoodItem,
  Order,
  OrderDetail,
  OrderStatus,
  Restaurant,
  RestaurantInput,
  UserProfile,
  UserRole,
} from '../types/models';

export const API_CONFIG = {
  supabaseConfigured: isSupabaseConfigured,
  osrmBaseUrl: 'https://router.project-osrm.org/route/v1/driving',
};

// ============================================================================
// 1. AUTENTIKASI KHUSUS ADMIN (public.users WHERE role = 'admin')
// ============================================================================

export async function apiLoginAdmin(
  email: string
): Promise<{ user: UserProfile | null; error?: string }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { user: null, error: 'Masukkan alamat email administrator.' };
  }
  if (!supabase) {
    return {
      user: null,
      error: 'Konfigurasi Supabase belum tersedia di file .env.',
    };
  }

  const { data, error } = await supabase
    .from('users')
    .select('user_id, nama, email, role')
    .ilike('email', normalized)
    .maybeSingle();

  if (error) {
    return { user: null, error: `Gagal terhubung ke database: ${error.message}` };
  }

  if (!data) {
    return {
      user: null,
      error: 'Email tidak ditemukan di database. Gunakan akun admin (contoh: admin@rasaloka.id).',
    };
  }

  if (data.role !== 'admin') {
    return {
      user: null,
      error:
        'Akses ditolak. Akun ini terdaftar sebagai Customer — silakan gunakan aplikasi mobile RasaLoka.',
    };
  }

  return {
    user: {
      user_id: String(data.user_id),
      nama: String(data.nama),
      email: String(data.email),
      role: data.role as UserRole,
    },
  };
}

// ============================================================================
// 2. FETCH DATASET UTAMA & KUERI SPASIAL POSTGIS
// ============================================================================

export async function apiFetchAdminSnapshot(): Promise<{
  restaurants: Restaurant[];
  foods: FoodItem[];
  couriers: Courier[];
  orders: Order[];
  deliveryLocations: DeliveryLocation[];
}> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const [restoRes, foodsRes, couriersRes, ordersRes, detailsRes, locRes] = await Promise.all([
    supabase.from('restaurants').select('*').order('nama', { ascending: true }),
    supabase.from('foods').select('*').order('created_at', { ascending: false }),
    supabase.from('couriers').select('*').order('nama', { ascending: true }),
    supabase.from('orders').select('*').order('tanggal', { ascending: false }),
    supabase.from('order_details').select('*'),
    supabase.from('delivery_locations').select('*').order('timestamp', { ascending: false }),
  ]);

  if (restoRes.error) throw new Error(`Gagal memuat restoran: ${restoRes.error.message}`);
  if (foodsRes.error) throw new Error(`Gagal memuat katalog menu: ${foodsRes.error.message}`);
  if (couriersRes.error) throw new Error(`Gagal memuat armada kurir: ${couriersRes.error.message}`);
  if (ordersRes.error) throw new Error(`Gagal memuat daftar pesanan: ${ordersRes.error.message}`);

  const restaurants: Restaurant[] = ((restoRes.data ?? []) as Record<string, unknown>[]).map((r) => {
    const lat = Number(r.latitude);
    const lng = Number(r.longitude);
    return {
      restaurant_id: String(r.restaurant_id),
      nama: String(r.nama),
      alamat: String(r.alamat),
      kategori: String(r.kategori),
      rating: Number(r.rating ?? 4.7),
      jam_buka: String(r.jam_buka ?? '09:00 - 21:00'),
      latitude: lat,
      longitude: lng,
      image_key: String(r.image_key ?? 'alas-daun'),
      foto_url: r.foto_url ? String(r.foto_url) : null,
      is_open: Boolean(r.is_open),
      created_at: r.created_at ? String(r.created_at) : undefined,
      jarak_km: calculateHaversineKm(UNLA_COORDS, { latitude: lat, longitude: lng }),
    };
  });

  const foods: FoodItem[] = ((foodsRes.data ?? []) as Record<string, unknown>[]).map((f) => ({
    food_id: String(f.food_id),
    restaurant_id: String(f.restaurant_id),
    nama_makanan: String(f.nama_makanan),
    harga: Number(f.harga),
    foto: String(f.foto ?? ''),
    deskripsi: String(f.deskripsi ?? ''),
    kategori: String(f.kategori ?? 'Makanan'),
    is_available: Boolean(f.is_available),
    created_at: f.created_at ? String(f.created_at) : undefined,
  }));

  const couriers: Courier[] = ((couriersRes.data ?? []) as Record<string, unknown>[]).map((c) => ({
    courier_id: String(c.courier_id),
    nama: String(c.nama),
    nomor_telepon: String(c.nomor_telepon),
    kendaraan: String(c.kendaraan ?? 'Sepeda Motor'),
    plat_nomor: String(c.plat_nomor ?? '-'),
    is_available: Boolean(c.is_available),
  }));

  const detailsMap = new Map<string, OrderDetail[]>();
  for (const d of (detailsRes.data ?? []) as Record<string, unknown>[]) {
    const orderId = String(d.order_id);
    const list = detailsMap.get(orderId) ?? [];
    list.push({
      detail_id: String(d.detail_id),
      order_id: orderId,
      food_id: String(d.food_id),
      nama_makanan: String(d.nama_makanan),
      jumlah: Number(d.jumlah),
      harga: Number(d.harga),
    });
    detailsMap.set(orderId, list);
  }

  const orders: Order[] = ((ordersRes.data ?? []) as Record<string, unknown>[]).map((o) => {
    const id = String(o.order_id);
    return {
      order_id: id,
      order_code: String(o.order_code),
      user_id: o.user_id ? String(o.user_id) : null,
      customer_name: String(o.customer_name ?? 'Pelanggan UNLA'),
      restaurant_id: String(o.restaurant_id),
      courier_id: o.courier_id ? String(o.courier_id) : null,
      tanggal: String(o.tanggal),
      subtotal: Number(o.subtotal ?? 0),
      ongkir: Number(o.ongkir ?? 0),
      total: Number(o.total ?? 0),
      jarak_km: Number(o.jarak_km ?? 0),
      alamat_pengiriman: String(o.alamat_pengiriman ?? ''),
      delivery_lat: Number(o.delivery_lat ?? UNLA_COORDS.latitude),
      delivery_lng: Number(o.delivery_lng ?? UNLA_COORDS.longitude),
      metode_pembayaran: String(o.metode_pembayaran ?? 'QRIS'),
      status: o.status as OrderStatus,
      items: detailsMap.get(id) ?? [],
    };
  });

  const deliveryLocations: DeliveryLocation[] = (
    (locRes.data ?? []) as Record<string, unknown>[]
  ).map((loc) => ({
    delivery_id: String(loc.delivery_id),
    order_id: String(loc.order_id),
    latitude: Number(loc.latitude),
    longitude: Number(loc.longitude),
    timestamp: String(loc.timestamp),
  }));

  return { restaurants, foods, couriers, orders, deliveryLocations };
}

/**
 * Memanggil fungsi RPC PostGIS `get_nearest_restaurants` secara langsung
 * untuk filter radius berbasis ST_DWithin & ST_Distance di database.
 */
export async function apiFetchNearestRestaurantsPostGIS(
  centerLat: number,
  centerLng: number,
  radiusMeters: number
): Promise<Restaurant[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_nearest_restaurants', {
    user_lat: centerLat,
    user_lng: centerLng,
    radius_meters: radiusMeters,
  });

  if (error || !Array.isArray(data)) return [];
  return data.map((r: Record<string, unknown>) => ({
    restaurant_id: String(r.restaurant_id),
    nama: String(r.nama),
    alamat: String(r.alamat),
    kategori: String(r.kategori),
    rating: Number(r.rating ?? 4.7),
    jam_buka: String(r.jam_buka ?? '09:00 - 21:00'),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    image_key: String(r.image_key ?? 'alas-daun'),
    is_open: Boolean(r.is_open),
    jarak_km: Number(r.jarak_km ?? 0),
  }));
}

// ============================================================================
// 3. CRUD RESTORAN (Sinkron Otomatis ke Kolom PostGIS GEOGRAPHY(POINT, 4326))
// ============================================================================

export async function apiCreateRestaurant(input: RestaurantInput): Promise<Restaurant> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase
    .from('restaurants')
    .insert({
      nama: input.nama.trim(),
      alamat: input.alamat.trim(),
      kategori: input.kategori,
      jam_buka: input.jam_buka.trim() || '09:00 - 21:00',
      rating: input.rating || 4.7,
      latitude: input.latitude,
      longitude: input.longitude,
      image_key: input.image_key || 'alas-daun',
      foto_url: input.foto_url || null,
      is_open: input.is_open,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Gagal menambah restoran baru.');
  }

  return {
    restaurant_id: String(data.restaurant_id),
    nama: String(data.nama),
    alamat: String(data.alamat),
    kategori: String(data.kategori),
    rating: Number(data.rating ?? 4.7),
    jam_buka: String(data.jam_buka),
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    image_key: String(data.image_key ?? 'alas-daun'),
    foto_url: data.foto_url ? String(data.foto_url) : null,
    is_open: Boolean(data.is_open),
    jarak_km: calculateHaversineKm(UNLA_COORDS, {
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
    }),
  };
}

export async function apiUpdateRestaurant(
  restaurantId: string,
  input: Partial<RestaurantInput>
): Promise<Restaurant> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase
    .from('restaurants')
    .update(input)
    .eq('restaurant_id', restaurantId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Gagal memperbarui data restoran.');
  }

  return {
    restaurant_id: String(data.restaurant_id),
    nama: String(data.nama),
    alamat: String(data.alamat),
    kategori: String(data.kategori),
    rating: Number(data.rating ?? 4.7),
    jam_buka: String(data.jam_buka),
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    image_key: String(data.image_key ?? 'alas-daun'),
    foto_url: data.foto_url ? String(data.foto_url) : null,
    is_open: Boolean(data.is_open),
    jarak_km: calculateHaversineKm(UNLA_COORDS, {
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
    }),
  };
}

export async function apiDeleteRestaurant(restaurantId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { error } = await supabase
    .from('restaurants')
    .delete()
    .eq('restaurant_id', restaurantId);
  if (error) throw new Error(`Gagal menghapus restoran: ${error.message}`);
}

// ============================================================================
// 4. CRUD KATALOG MENU MAKANAN (public.foods)
// ============================================================================

export async function apiCreateFood(input: FoodInput): Promise<FoodItem> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase
    .from('foods')
    .insert({
      restaurant_id: input.restaurant_id,
      nama_makanan: input.nama_makanan.trim(),
      harga: Math.max(0, Math.round(input.harga)),
      foto: input.foto || 'alas-daun',
      deskripsi: input.deskripsi.trim(),
      kategori: input.kategori,
      is_available: input.is_available,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Gagal menambah menu baru.');
  }

  return {
    food_id: String(data.food_id),
    restaurant_id: String(data.restaurant_id),
    nama_makanan: String(data.nama_makanan),
    harga: Number(data.harga),
    foto: String(data.foto ?? ''),
    deskripsi: String(data.deskripsi ?? ''),
    kategori: String(data.kategori ?? 'Makanan'),
    is_available: Boolean(data.is_available),
  };
}

export async function apiUpdateFood(
  foodId: string,
  input: Partial<FoodInput>
): Promise<FoodItem> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase
    .from('foods')
    .update(input)
    .eq('food_id', foodId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Gagal memperbarui menu.');
  }

  return {
    food_id: String(data.food_id),
    restaurant_id: String(data.restaurant_id),
    nama_makanan: String(data.nama_makanan),
    harga: Number(data.harga),
    foto: String(data.foto ?? ''),
    deskripsi: String(data.deskripsi ?? ''),
    kategori: String(data.kategori ?? 'Makanan'),
    is_available: Boolean(data.is_available),
  };
}

export async function apiDeleteFood(foodId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { error } = await supabase.from('foods').delete().eq('food_id', foodId);
  if (error) throw new Error(`Gagal menghapus menu: ${error.message}`);
}

// ============================================================================
// 5. PESANAN, PENUGASAN KURIR & LOG LOKASI PENGANTARAN
// ============================================================================

export async function apiUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
  courierIdToRelease?: string | null
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { error } = await supabase
    .from('orders')
    .update({ status })
    .eq('order_id', orderId);
  if (error) throw new Error(`Gagal mengubah status pesanan: ${error.message}`);

  if (courierIdToRelease && (status === 'Selesai' || status === 'Dibatalkan')) {
    await supabase
      .from('couriers')
      .update({ is_available: true })
      .eq('courier_id', courierIdToRelease);
  }
}

export async function apiAssignCourierToOrder(
  orderId: string,
  courierId: string,
  startCoords?: Coordinates
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const { error: orderErr } = await supabase
    .from('orders')
    .update({
      courier_id: courierId,
      status: 'Dalam Pengantaran',
    })
    .eq('order_id', orderId);

  if (orderErr) throw new Error(`Gagal menugaskan kurir: ${orderErr.message}`);

  await supabase
    .from('couriers')
    .update({ is_available: false })
    .eq('courier_id', courierId);

  if (startCoords) {
    await supabase.from('delivery_locations').insert({
      order_id: orderId,
      latitude: startCoords.latitude,
      longitude: startCoords.longitude,
    });
  }
}

export async function apiInsertDeliveryLocation(
  orderId: string,
  coords: Coordinates
): Promise<void> {
  if (!supabase) return;
  await supabase.from('delivery_locations').insert({
    order_id: orderId,
    latitude: coords.latitude,
    longitude: coords.longitude,
  });
}

export async function apiSetCourierAvailability(
  courierId: string,
  isAvailable: boolean
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('couriers')
    .update({ is_available: isAvailable })
    .eq('courier_id', courierId);
}

// ============================================================================
// 6. REALTIME CHANNEL (SINKRONISASI DUA ARAH WEB ADMIN <-> MOBILE APK)
// ============================================================================

export function apiSubscribeAdminRealtime(handlers: {
  onStatusChange: (status: 'connected' | 'connecting' | 'offline') => void;
  onAnyDatabaseChange: () => void;
  onDeliveryLocation: (loc: DeliveryLocation) => void;
}): () => void {
  if (!supabase) {
    handlers.onStatusChange('offline');
    return () => {};
  }

  const client = supabase;
  handlers.onStatusChange('connecting');

  const channel = client
    .channel('rasaloka-web-admin-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => {
        handlers.onAnyDatabaseChange();
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'delivery_locations' },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (row?.delivery_id) {
          handlers.onDeliveryLocation({
            delivery_id: String(row.delivery_id),
            order_id: String(row.order_id),
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
            timestamp: String(row.timestamp ?? new Date().toISOString()),
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'restaurants' },
      () => {
        handlers.onAnyDatabaseChange();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'foods' },
      () => {
        handlers.onAnyDatabaseChange();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'couriers' },
      () => {
        handlers.onAnyDatabaseChange();
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        handlers.onStatusChange('connected');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        handlers.onStatusChange('offline');
      }
    });

  return () => {
    client.removeChannel(channel);
  };
}

// ============================================================================
// 7. API RUTE JALAN OSRM (OPENSTREETMAP ROUTING)
// ============================================================================

export async function fetchRoadRoute(from: Coordinates, to: Coordinates): Promise<RouteResult> {
  const haversineKm = calculateHaversineKm(from, to);
  const fallback: RouteResult = {
    distanceKm: haversineKm,
    durationMin: estimateDeliveryMinutes(haversineKm),
    coordinates: [from, to],
    source: 'haversine-fallback',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url =
      `${API_CONFIG.osrmBaseUrl}/` +
      `${from.longitude},${from.latitude};${to.longitude},${to.latitude}` +
      `?overview=full&geometries=geojson`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return fallback;
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return fallback;

    const coords: Coordinates[] = route.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => ({ latitude: lat, longitude: lng })
    );

    return {
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(3, Math.ceil(route.duration / 60) + 4),
      coordinates: coords,
      source: 'osrm',
    };
  } catch {
    return fallback;
  }
}
