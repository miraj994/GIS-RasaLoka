export type UserRole = 'customer' | 'admin';

export interface UserProfile {
  user_id: string;
  nama: string;
  email: string;
  role: UserRole;
}

export interface Restaurant {
  restaurant_id: string;
  nama: string;
  alamat: string;
  kategori: string;
  rating: number;
  jam_buka: string;
  latitude: number;
  longitude: number;
  image_key: string;
  foto_url?: string | null;
  is_open: boolean;
  created_at?: string;
  /** Jarak garis lurus ke Kampus UNLA (km) */
  jarak_km?: number;
}

export interface RestaurantInput {
  nama: string;
  alamat: string;
  kategori: string;
  jam_buka: string;
  rating: number;
  latitude: number;
  longitude: number;
  image_key: string;
  foto_url?: string | null;
  is_open: boolean;
}

export interface FoodItem {
  food_id: string;
  restaurant_id: string;
  nama_makanan: string;
  harga: number;
  foto: string;
  deskripsi: string;
  kategori: string;
  is_available: boolean;
  created_at?: string;
}

export interface FoodInput {
  restaurant_id: string;
  nama_makanan: string;
  harga: number;
  foto: string;
  deskripsi: string;
  kategori: string;
  is_available: boolean;
}

export interface Courier {
  courier_id: string;
  nama: string;
  nomor_telepon: string;
  kendaraan: string;
  plat_nomor: string;
  is_available: boolean;
}

export type OrderStatus =
  | 'Menunggu Konfirmasi'
  | 'Sedang Disiapkan'
  | 'Dalam Pengantaran'
  | 'Selesai'
  | 'Dibatalkan';

export interface OrderDetail {
  detail_id: string;
  order_id: string;
  food_id: string;
  nama_makanan: string;
  jumlah: number;
  harga: number;
}

export interface Order {
  order_id: string;
  order_code: string;
  user_id: string | null;
  customer_name: string;
  restaurant_id: string;
  courier_id: string | null;
  tanggal: string;
  subtotal: number;
  ongkir: number;
  total: number;
  jarak_km: number;
  alamat_pengiriman: string;
  delivery_lat: number;
  delivery_lng: number;
  metode_pembayaran: string;
  status: OrderStatus;
  items?: OrderDetail[];
}

export interface DeliveryLocation {
  delivery_id: string;
  order_id: string;
  latitude: number;
  longitude: number;
  timestamp: string;
}
