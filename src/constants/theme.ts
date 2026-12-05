import { Platform } from 'react-native';

/**
 * Token desain visual RasaLoka ("Botanical Forest, Warm Sand & Terracotta")
 * Diselaraskan 100% dengan desain Stitch dan PRD.
 */
export const Palette = {
  bgCanvas: '#FAF7F2',
  bgSurface: '#FFFFFF',
  bgBeige: '#EFE8DC',
  borderSand: '#E2D9C8',
  brandPrimary: '#1B4332',
  brandSecondary: '#2D6A4F',
  brandTint: '#E7F0EB',
  accentAppetite: '#C86D51',
  textPrimary: '#1C231F',
  textSecondary: '#5E6862',
  statusWarning: '#D49A3A',
  statusError: '#B84A39',
  white: '#FFFFFF',
} as const;

/**
 * Titik pusat studi kasus: Universitas Langlangbuana (UNLA), Jl. Karapitan No. 116, Bandung
 */
export const CAMPUS_CENTER = {
  name: 'Universitas Langlangbuana (UNLA)',
  address: 'Jl. Karapitan No. 116, Lengkong, Bandung',
  latitude: -6.917464,
  longitude: 107.619123,
} as const;

export const Colors = {
  light: {
    text: Palette.textPrimary,
    background: Palette.bgCanvas,
    backgroundElement: Palette.bgBeige,
    backgroundSelected: Palette.brandTint,
    textSecondary: Palette.textSecondary,
  },
  dark: {
    text: Palette.textPrimary,
    background: Palette.bgCanvas,
    backgroundElement: Palette.bgBeige,
    backgroundSelected: Palette.brandTint,
    textSecondary: Palette.textSecondary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    serif: 'Georgia',
    rounded: 'System',
    mono: 'Menlo',
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    rounded: 'sans-serif',
    mono: 'monospace',
  },
  web: {
    sans: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
    serif: 'Georgia, serif',
    rounded: '"Plus Jakarta Sans", sans-serif',
    mono: 'monospace',
  },
});

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  sheet: 24,
  full: 9999,
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  md: 12,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 76 }) ?? 0;
export const MaxContentWidth = 480;
