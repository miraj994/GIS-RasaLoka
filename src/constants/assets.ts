export const UNLA_COORDS = {
  latitude: -6.917464,
  longitude: 107.619123,
  label: 'Universitas Langlangbuana (UNLA)',
  address: 'Jl. Karapitan No. 116, Bandung',
};

export const RESTAURANT_CATEGORIES = [
  'Nasi & Sunda',
  'Mie & Bakso',
  'Kopi & Minuman',
  'Cemilan & Roti',
] as const;

export const FOOD_CATEGORIES = ['Makanan', 'Minuman', 'Cemilan'] as const;

export const RESTAURANT_IMAGE_MAP: Record<string, string> = {
  'bakso-soun-lodaya': '/images/restaurants/bakso-soun-lodaya.png',
  'bahagia-kopi': '/images/restaurants/bahagia-kopi.jpg',
  'kopi-toko-djawa': '/images/restaurants/kopi-toko-djawa.jpg',
  'golden-black-coffee': '/images/restaurants/golden-black-coffee.jpg',
  'bumi-aki-heritage': '/images/restaurants/bumi-aki-heritage.jpg',
  'bakso-cuanki-serayu': '/images/restaurants/bakso-cuanki-serayu.jpg',
  'alas-daun': '/images/restaurants/alas-daun.jpg',
  'warung-kopi-purnama': '/images/restaurants/warung-kopi-purnama.jpg',
  'boemi-mitoha': '/images/restaurants/boemi-mitoha.jpg',
  'mie-bakso-akung': '/images/restaurants/mie-bakso-akung.jpg',
  'alam-sunda-otista': '/images/restaurants/alam-sunda-otista.jpg',
  'pesona-kampung-sunda': '/images/restaurants/pesona-kampung-sunda.jpg',
};

export const IMAGE_KEY_OPTIONS: { key: string; label: string }[] = [
  { key: 'bakso-soun-lodaya', label: "Bakso So'un Lodaya" },
  { key: 'bahagia-kopi', label: 'Bahagia Kopi' },
  { key: 'kopi-toko-djawa', label: 'Kopi Toko Djawa' },
  { key: 'golden-black-coffee', label: 'Golden Black Coffee' },
  { key: 'bumi-aki-heritage', label: 'Bumi Aki Heritage' },
  { key: 'bakso-cuanki-serayu', label: 'Cuanki & Batagor Serayu' },
  { key: 'alas-daun', label: 'Alas Daun Resto' },
  { key: 'warung-kopi-purnama', label: 'Warung Kopi Purnama' },
  { key: 'boemi-mitoha', label: 'RM Boemi Mitoha' },
  { key: 'mie-bakso-akung', label: 'Mie Baso Akung' },
  { key: 'alam-sunda-otista', label: 'Warung Nasi Alam Sunda' },
  { key: 'pesona-kampung-sunda', label: 'Pesona Kampung Sunda' },
];

export function resolveImageUrl(keyOrUrl?: string | null, fallbackKey = 'alas-daun'): string {
  if (keyOrUrl) {
    if (RESTAURANT_IMAGE_MAP[keyOrUrl]) {
      return RESTAURANT_IMAGE_MAP[keyOrUrl];
    }
    if (keyOrUrl.startsWith('http://') || keyOrUrl.startsWith('https://') || keyOrUrl.startsWith('/')) {
      return keyOrUrl;
    }
  }
  return RESTAURANT_IMAGE_MAP[fallbackKey] ?? '/images/restaurants/alas-daun.jpg';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
