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
 * Menghitung jarak garis lurus di permukaan bumi dengan rumus Haversine (km).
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

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.max(50, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(2).replace(/\.?0+$/, '')} km`;
}

export function estimateDeliveryMinutes(km: number): number {
  const prepMinutes = 5;
  const travelMinutes = Math.ceil((km / 22) * 60);
  return prepMinutes + Math.max(2, travelMinutes);
}

export function formatRupiah(amount: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(amount));
}

export function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(2).replace('.', ',')} Jt`;
  }
  return formatRupiah(amount);
}

export function formatWibTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(date) + ' WIB'
  );
}

export function formatFullDateWib(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(date) + ' WIB'
  );
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}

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
