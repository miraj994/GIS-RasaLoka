import type { ImageSourcePropType } from 'react-native';

export const RESTAURANT_IMAGES: Record<string, ImageSourcePropType> = {
  'bakso-soun-lodaya': require('@/assets/images/restaurants/bakso-soun-lodaya.png'),
  'bahagia-kopi': require('@/assets/images/restaurants/bahagia-kopi.jpg'),
  'kopi-toko-djawa': require('@/assets/images/restaurants/kopi-toko-djawa.jpg'),
  'golden-black-coffee': require('@/assets/images/restaurants/golden-black-coffee.jpg'),
  'bumi-aki-heritage': require('@/assets/images/restaurants/bumi-aki-heritage.jpg'),
  'bakso-cuanki-serayu': require('@/assets/images/restaurants/bakso-cuanki-serayu.jpg'),
  'alas-daun': require('@/assets/images/restaurants/alas-daun.jpg'),
  'warung-kopi-purnama': require('@/assets/images/restaurants/warung-kopi-purnama.jpg'),
  'boemi-mitoha': require('@/assets/images/restaurants/boemi-mitoha.jpg'),
  'mie-bakso-akung': require('@/assets/images/restaurants/mie-bakso-akung.jpg'),
  'alam-sunda-otista': require('@/assets/images/restaurants/alam-sunda-otista.jpg'),
  'pesona-kampung-sunda': require('@/assets/images/restaurants/pesona-kampung-sunda.jpg'),
};

export function getFoodImageSource(key?: string | null): ImageSourcePropType {
  if (key && RESTAURANT_IMAGES[key]) {
    return RESTAURANT_IMAGES[key];
  }
  if (key && (key.startsWith('http://') || key.startsWith('https://'))) {
    return { uri: key };
  }
  return RESTAURANT_IMAGES['alas-daun'];
}
