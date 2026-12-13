import {
  calculateHaversineKm,
  estimateDeliveryMinutes,
  type Coordinates,
  type RouteResult,
} from '@/lib/gis';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  Courier,
  DeliveryLocation,
  FoodItem,
  Order,
  OrderDetail,
  OrderStatus,
  Restaurant,
  UserProfile,
  UserRole,
} from '@/types/models';

export const API_CONFIG = {
  supabaseConfigured: isSupabaseConfigured,
  osrmBaseUrl: 'https://router.project-osrm.org/route/v1/driving',
};

// ============================================================================
// 1. AUTENTIKASI & PENGGUNA
// ============================================================================

export async function apiFindUserByEmail(email: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('users')
    .select('user_id, nama, email, role')
    .eq('email', email)
    .maybeSingle();

  if (error || !data) return null;
  return {
    user_id: String(data.user_id),
    nama: String(data.nama),
    email: String(data.email),
    role: data.role as UserRole,
  };
}

export async function apiUpsertUser(
  nama: string,
  email: string,
  role: UserRole
): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('users')
    .upsert(
      {
        nama,
        email,
        password_hash: 'demo_hashed',
        role,
      },
      { onConflict: 'email' }
    )
    .select('user_id, nama, email, role')
    .single();

  if (error || !data) return null;
  return {
    user_id: String(data.user_id),
    nama: String(data.nama),
    email: String(data.email),
    role: data.role as UserRole,
  };
}

// ============================================================================
// 2. RESTORAN & KUERI SPASIAL POSTGIS
// ============================================================================

export async function apiFetchNearestRestaurants(
  userLat: number,
  userLng: number,
  radiusMeters = 10000
): Promise<Restaurant[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_nearest_restaurants', {
    user_lat: userLat,
    user_lng: userLng,
    radius_meters: radiusMeters,
  });

  if (error || !Array.isArray(data) || data.length === 0) return null;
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
    jarak_km: r.jarak_km !== undefined ? Number(r.jarak_km) : undefined,
  }));
}

export async function apiUpsertRestaurant(
  record: Restaurant,
  isEdit: boolean
): Promise<void> {
  if (!supabase) return;
  if (isEdit) {
    await supabase
      .from('restaurants')
      .update({
        nama: record.nama,
        alamat: record.alamat,
        kategori: record.kategori,
        jam_buka: record.jam_buka,
        latitude: record.latitude,
        longitude: record.longitude,
        is_open: record.is_open,
      })
      .eq('restaurant_id', record.restaurant_id);
  } else {
    await supabase.from('restaurants').insert({
      nama: record.nama,
      alamat: record.alamat,
      kategori: record.kategori,
      rating: record.rating,
      jam_buka: record.jam_buka,
      latitude: record.latitude,
      longitude: record.longitude,
      image_key: record.image_key,
      is_open: record.is_open,
    });
  }
}

export async function apiToggleRestaurantOpen(
  restaurantId: string,
  isOpen: boolean
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('restaurants')
    .update({ is_open: isOpen })
    .eq('restaurant_id', restaurantId);
}

// ============================================================================
// 3. MENU MAKANAN
// ============================================================================

export async function apiUpsertFood(record: FoodItem, isEdit: boolean): Promise<void> {
  if (!supabase) return;
  if (isEdit) {
    await supabase
      .from('foods')
      .update({
        nama_makanan: record.nama_makanan,
        harga: record.harga,
        deskripsi: record.deskripsi,
        kategori: record.kategori,
        is_available: record.is_available,
      })
      .eq('food_id', record.food_id);
  } else {
    await supabase.from('foods').insert({
      restaurant_id: record.restaurant_id,
      nama_makanan: record.nama_makanan,
      harga: record.harga,
      foto: record.foto,
      deskripsi: record.deskripsi,
      kategori: record.kategori,
      is_available: record.is_available,
    });
  }
}

export async function apiToggleFoodAvailable(
  foodId: string,
  isAvailable: boolean
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('foods')
    .update({ is_available: isAvailable })
    .eq('food_id', foodId);
}

// ============================================================================
// 4. DATASET UTAMA, PESANAN & KURIR
// ============================================================================

export async function apiFetchDatasets(): Promise<{
  foods: FoodItem[] | null;
  couriers: Courier[] | null;
  orders: Order[] | null;
  deliveryLocations: DeliveryLocation[] | null;
}> {
  if (!supabase) {
    return { foods: null, couriers: null, orders: null, deliveryLocations: null };
  }

  const [foodsRes, couriersRes, ordersRes, detailsRes, locRes] = await Promise.all([
    supabase.from('foods').select('*'),
    supabase.from('couriers').select('*'),
    supabase.from('orders').select('*').order('tanggal', { ascending: false }),
    supabase.from('order_details').select('*'),
    supabase.from('delivery_locations').select('*').order('timestamp', { ascending: false }),
  ]);

  let mergedOrders: Order[] | null = null;
  if (!ordersRes.error && ordersRes.data?.length) {
    const detailsMap = new Map<string, OrderDetail[]>();
    for (const d of (detailsRes.data ?? []) as OrderDetail[]) {
      const list = detailsMap.get(d.order_id) ?? [];
      list.push(d);
      detailsMap.set(d.order_id, list);
    }
    mergedOrders = (ordersRes.data as Order[]).map((o) => ({
      ...o,
      items: detailsMap.get(o.order_id) ?? [],
    }));
  }

  return {
    foods: !foodsRes.error && foodsRes.data?.length ? (foodsRes.data as FoodItem[]) : null,
    couriers:
      !couriersRes.error && couriersRes.data?.length ? (couriersRes.data as Courier[]) : null,
    orders: mergedOrders,
    deliveryLocations:
      !locRes.error && locRes.data?.length ? (locRes.data as DeliveryLocation[]) : null,
  };
}

export async function apiCreateOrder(
  order: Order,
  items: OrderDetail[]
): Promise<string | null> {
  if (!supabase) return null;
  const { data: insertedOrder, error } = await supabase
    .from('orders')
    .insert({
      order_code: order.order_code,
      customer_name: order.customer_name,
      restaurant_id: order.restaurant_id,
      courier_id: order.courier_id,
      subtotal: order.subtotal,
      ongkir: order.ongkir,
      total: order.total,
      jarak_km: order.jarak_km,
      alamat_pengiriman: order.alamat_pengiriman,
      delivery_lat: order.delivery_lat,
      delivery_lng: order.delivery_lng,
      metode_pembayaran: order.metode_pembayaran,
      status: order.status,
    })
    .select('order_id')
    .single();

  if (error || !insertedOrder?.order_id) return null;

  await supabase.from('order_details').insert(
    items.map((it) => ({
      order_id: insertedOrder.order_id,
      food_id: it.food_id,
      nama_makanan: it.nama_makanan,
      jumlah: it.jumlah,
      harga: it.harga,
    }))
  );

  return String(insertedOrder.order_id);
}

export async function apiUpdateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  if (!supabase) return;
  await supabase.from('orders').update({ status }).eq('order_id', orderId);
}

export async function apiAssignCourier(
  orderId: string,
  courierId: string
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('orders')
    .update({ courier_id: courierId, status: 'Dalam Pengantaran' })
    .eq('order_id', orderId);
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

// ============================================================================
// 5. REALTIME CHANNEL (LOKASI KURIR & STATUS ORDER)
// ============================================================================

export function apiSubscribeRealtime(handlers: {
  onDeliveryLocation: (row: DeliveryLocation) => void;
  onOrderUpdate: (row: Order) => void;
}): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  const channel = client
    .channel('rasaloka-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'delivery_locations' },
      (payload) => {
        const row = payload.new as DeliveryLocation | undefined;
        if (row?.delivery_id) handlers.onDeliveryLocation(row);
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders' },
      (payload) => {
        const updated = payload.new as Order | undefined;
        if (updated?.order_id) handlers.onOrderUpdate(updated);
      }
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

// ============================================================================
// 6. API RUTE JALAN OSRM (OPENSTREETMAP ROUTING)
// ============================================================================

/**
 * Mengambil rute jaringan jalan nyata dari REST API OSRM.
 * Jika OSRM tidak terjangkau atau offline, fallback otomatis ke garis lurus Haversine.
 */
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
