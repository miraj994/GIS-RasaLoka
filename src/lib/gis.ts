export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  coordinates: Coordinates[];
  source: 'osrm' | 'haversine-fallback';
}

const EARTH_RADIUS_KM = 6371;

const toRadians = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Menghitung jarak garis lurus di permukaan lengkung bumi menggunakan rumus Haversine.
 * Mengembalikan jarak dalam kilometer (km).
 */
export function calculateHaversineKm(from: Coordinates, to: Coordinates): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

/**
 * Format jarak menjadi teks ramah pengguna ("450 m" atau "1.4 km").
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.max(50, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(2).replace(/\.?0+$/, '')} km`;
}

/**
 * Estimasi waktu tempuh kurir (menit) berdasarkan jarak.
 */
export function estimateDeliveryMinutes(km: number): number {
  const prepMinutes = 5;
  const travelMinutes = Math.ceil((km / 22) * 60); // rata-rata 22 km/jam di dalam kota Bandung
  return prepMinutes + Math.max(2, travelMinutes);
}

/**
 * Kalkulasi ongkos kirim berbasis jarak GIS:
 * Gratis ongkir untuk <= 0.6 km, atau Rp 2.500/km (minimum Rp 3.000).
 */
export function calculateDeliveryFee(km: number): number {
  if (km <= 0.5) return 0;
  const raw = Math.ceil(km * 2500 / 500) * 500;
  return Math.max(3000, raw);
}

export function formatRupiah(amount: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(amount));
}

/**
 * Mengambil rute jaringan jalan nyata dari layanan OSRM (berbasis OpenStreetMap).
 * Jika API OSRM sedang tidak terjangkau / offline, otomatis fallback ke garis lurus Haversine.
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
      `https://router.project-osrm.org/route/v1/driving/` +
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

/**
 * Mengambil titik koordinat sepanjang rute berdasarkan progress (0..1) untuk simulasi pergerakan kurir.
 */
export function interpolateAlongRoute(routeCoords: Coordinates[], progress: number): Coordinates {
  if (routeCoords.length === 0) return { latitude: -6.917464, longitude: 107.619123 };
  if (routeCoords.length === 1 || progress <= 0) return routeCoords[0];
  if (progress >= 1) return routeCoords[routeCoords.length - 1];

  const clamped = Math.min(1, Math.max(0, progress));
  const exactIndex = clamped * (routeCoords.length - 1);
  const idx = Math.floor(exactIndex);
  const frac = exactIndex - idx;

  const p1 = routeCoords[idx];
  const p2 = routeCoords[Math.min(idx + 1, routeCoords.length - 1)];

  return {
    latitude: Number((p1.latitude + (p2.latitude - p1.latitude) * frac).toFixed(6)),
    longitude: Number((p1.longitude + (p2.longitude - p1.longitude) * frac).toFixed(6)),
  };
}
