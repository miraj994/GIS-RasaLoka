import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { CAMPUS_CENTER } from '@/constants/theme';
import {
  SEED_COURIERS,
  SEED_DELIVERY_LOCATIONS,
  SEED_FOODS,
  SEED_ORDERS,
  SEED_RESTAURANTS,
  SEED_USERS,
} from '@/data/seed';
import { calculateHaversineKm, type Coordinates } from '@/lib/gis';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  CartItem,
  Courier,
  DeliveryLocation,
  FoodItem,
  Order,
  OrderStatus,
  Restaurant,
  UserProfile,
  UserRole,
} from '@/types/models';

const STORAGE_KEYS = {
  user: '@rasaloka/user',
  cart: '@rasaloka/cart',
  restaurants: '@rasaloka/restaurants',
  foods: '@rasaloka/foods',
  orders: '@rasaloka/orders',
  deliveryLocations: '@rasaloka/delivery_locations',
};

interface DeliveryPoint extends Coordinates {
  address: string;
}

interface AppContextValue {
  user: UserProfile | null;
  isHydrated: boolean;
  isOnline: boolean;
  isUsingLiveSupabase: boolean;
  gpsStatus: 'idle' | 'loading' | 'active' | 'fallback';
  userLocation: Coordinates;
  locationAddress: string;
  deliveryPoint: DeliveryPoint;
  setDeliveryPoint: (point: DeliveryPoint) => void;
  refreshLocation: () => Promise<void>;
  useCampusPresetLocation: () => void;
  restaurants: Restaurant[];
  foods: FoodItem[];
  couriers: Courier[];
  orders: Order[];
  deliveryLocations: DeliveryLocation[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartRestaurant: Restaurant | null;
  login: (email: string, password: string, role: UserRole) => Promise<{ ok: boolean; error?: string }>;
  register: (
    nama: string,
    email: string,
    password: string,
    role: UserRole
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  switchRoleDemo: (role: UserRole) => void;
  addToCart: (food: FoodItem, note?: string) => void;
  updateCartQty: (foodId: string, delta: number) => void;
  clearCart: () => void;
  createOrder: (params: {
    alamatPengiriman: string;
    deliveryLat: number;
    deliveryLng: number;
    jarakKm: number;
    ongkir: number;
    metodePembayaran: string;
  }) => Promise<{ ok: boolean; order?: Order; error?: string }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  assignCourier: (orderId: string, courierId: string) => Promise<void>;
  recordDeliveryLocation: (orderId: string, coords: Coordinates) => Promise<void>;
  saveRestaurant: (input: Omit<Restaurant, 'restaurant_id'> & { restaurant_id?: string }) => Promise<void>;
  toggleRestaurantOpen: (restaurantId: string) => Promise<void>;
  saveFood: (input: Omit<FoodItem, 'food_id'> & { food_id?: string }) => Promise<void>;
  toggleFoodAvailable: (foodId: string) => Promise<void>;
  refreshData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'active' | 'fallback'>('idle');
  const [userLocation, setUserLocation] = useState<Coordinates>({
    latitude: CAMPUS_CENTER.latitude,
    longitude: CAMPUS_CENTER.longitude,
  });
  const [locationAddress, setLocationAddress] = useState<string>(CAMPUS_CENTER.address);
  const [deliveryPoint, setDeliveryPoint] = useState<DeliveryPoint>({
    latitude: CAMPUS_CENTER.latitude,
    longitude: CAMPUS_CENTER.longitude,
    address: CAMPUS_CENTER.address,
  });

  const [rawRestaurants, setRawRestaurants] = useState<Restaurant[]>(SEED_RESTAURANTS);
  const [foods, setFoods] = useState<FoodItem[]>(SEED_FOODS);
  const [couriers, setCouriers] = useState<Courier[]>(SEED_COURIERS);
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [deliveryLocations, setDeliveryLocations] =
    useState<DeliveryLocation[]>(SEED_DELIVERY_LOCATIONS);
  const [cart, setCart] = useState<CartItem[]>([]);

  // Deteksi status koneksi jaringan untuk penanganan mode offline
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected ?? true));
    });
    return () => unsubscribe();
  }, []);

  // Ambil koordinat GPS nyata melalui expo-location dengan fallback Kampus UNLA
  const refreshLocation = useCallback(async () => {
    setGpsStatus('loading');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('fallback');
        setUserLocation({ latitude: CAMPUS_CENTER.latitude, longitude: CAMPUS_CENTER.longitude });
        setLocationAddress(CAMPUS_CENTER.address);
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const coords: Coordinates = {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      };
      setUserLocation(coords);
      setGpsStatus('active');

      try {
        const places = await Location.reverseGeocodeAsync(coords);
        if (places.length > 0) {
          const p = places[0];
          const formatted = [p.street, p.district ?? p.subregion, p.city]
            .filter(Boolean)
            .join(', ');
          if (formatted) {
            setLocationAddress(formatted);
            setDeliveryPoint({ ...coords, address: formatted });
            return;
          }
        }
      } catch {
        // Reverse geocoding dapat gagal di emulator atau offline
      }

      const coordText = `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
      setLocationAddress(coordText);
      setDeliveryPoint({ ...coords, address: coordText });
    } catch {
      setGpsStatus('fallback');
      setUserLocation({ latitude: CAMPUS_CENTER.latitude, longitude: CAMPUS_CENTER.longitude });
      setLocationAddress(CAMPUS_CENTER.address);
    }
  }, []);

  const useCampusPresetLocation = useCallback(() => {
    const coords = {
      latitude: CAMPUS_CENTER.latitude,
      longitude: CAMPUS_CENTER.longitude,
    };
    setUserLocation(coords);
    setLocationAddress(CAMPUS_CENTER.address);
    setDeliveryPoint({ ...coords, address: CAMPUS_CENTER.address });
    setGpsStatus('fallback');
  }, []);

  // Muat data dari Supabase (PostGIS) jika terkonfigurasi & online, atau fallback cache lokal
  const refreshData = useCallback(async () => {
    if (!supabase || !isOnline) return;
    try {
      const { data: rpcRestos, error: rpcErr } = await supabase.rpc('get_nearest_restaurants', {
        user_lat: userLocation.latitude,
        user_lng: userLocation.longitude,
        radius_meters: 10000,
      });

      if (!rpcErr && Array.isArray(rpcRestos) && rpcRestos.length > 0) {
        const normalized: Restaurant[] = rpcRestos.map((r: Record<string, unknown>) => ({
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
        setRawRestaurants(normalized);
        await AsyncStorage.setItem(STORAGE_KEYS.restaurants, JSON.stringify(normalized));
      }

      const [foodsRes, couriersRes, ordersRes, detailsRes, locRes] = await Promise.all([
        supabase.from('foods').select('*'),
        supabase.from('couriers').select('*'),
        supabase.from('orders').select('*').order('tanggal', { ascending: false }),
        supabase.from('order_details').select('*'),
        supabase.from('delivery_locations').select('*').order('timestamp', { ascending: false }),
      ]);

      if (!foodsRes.error && foodsRes.data?.length) {
        setFoods(foodsRes.data as FoodItem[]);
        await AsyncStorage.setItem(STORAGE_KEYS.foods, JSON.stringify(foodsRes.data));
      }
      if (!couriersRes.error && couriersRes.data?.length) {
        setCouriers(couriersRes.data as Courier[]);
      }
      if (!ordersRes.error && ordersRes.data?.length) {
        const detailsMap = new Map<string, Order['items']>();
        for (const d of (detailsRes.data ?? []) as NonNullable<Order['items']>) {
          const list = detailsMap.get(d.order_id) ?? [];
          list.push(d);
          detailsMap.set(d.order_id, list);
        }
        const mergedOrders = (ordersRes.data as Order[]).map((o) => ({
          ...o,
          items: detailsMap.get(o.order_id) ?? [],
        }));
        setOrders(mergedOrders);
        await AsyncStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(mergedOrders));
      }
      if (!locRes.error && locRes.data?.length) {
        setDeliveryLocations(locRes.data as DeliveryLocation[]);
      }
    } catch {
      // Tetap gunakan data cache/seed jika request gagal
    }
  }, [isOnline, userLocation.latitude, userLocation.longitude]);

  // Hydrate sesi & cache lokal saat startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedUser, savedCart, savedRestos, savedFoods, savedOrders] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.user),
          AsyncStorage.getItem(STORAGE_KEYS.cart),
          AsyncStorage.getItem(STORAGE_KEYS.restaurants),
          AsyncStorage.getItem(STORAGE_KEYS.foods),
          AsyncStorage.getItem(STORAGE_KEYS.orders),
        ]);
        if (!mounted) return;
        if (savedUser) setUser(JSON.parse(savedUser));
        if (savedCart) setCart(JSON.parse(savedCart));
        if (savedRestos) setRawRestaurants(JSON.parse(savedRestos));
        if (savedFoods) setFoods(JSON.parse(savedFoods));
        if (savedOrders) setOrders(JSON.parse(savedOrders));
      } catch {
        // Abaikan error parse cache lama
      } finally {
        if (mounted) setIsHydrated(true);
      }
    })();
    Promise.resolve().then(() => refreshLocation());
    return () => {
      mounted = false;
    };
  }, [refreshLocation]);

  useEffect(() => {
    if (isHydrated && isSupabaseConfigured && isOnline) {
      Promise.resolve().then(() => refreshData());
    }
  }, [isHydrated, isOnline, refreshData]);

  // Realtime subscription untuk update posisi kurir & status pesanan dari Supabase
  useEffect(() => {
    if (!supabase || !isOnline) return;
    const channel = supabase
      .channel('rasaloka-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_locations' },
        (payload) => {
          const row = payload.new as DeliveryLocation | undefined;
          if (!row?.delivery_id) return;
          setDeliveryLocations((prev) => [row, ...prev.filter((d) => d.delivery_id !== row.delivery_id)]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const updated = payload.new as Order | undefined;
          if (!updated?.order_id) return;
          setOrders((prev) =>
            prev.map((o) => (o.order_id === updated.order_id ? { ...o, ...updated } : o))
          );
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [isOnline]);

  // Hitung jarak Haversine & urutkan restoran terdekat secara reaktif
  const restaurants = useMemo(() => {
    return rawRestaurants
      .map((r) => ({
        ...r,
        jarak_km: calculateHaversineKm(userLocation, {
          latitude: r.latitude,
          longitude: r.longitude,
        }),
      }))
      .sort((a, b) => (a.jarak_km ?? 99) - (b.jarak_km ?? 99));
  }, [rawRestaurants, userLocation]);

  const login = useCallback(async (email: string, password: string, role: UserRole) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      return { ok: false, error: 'Email dan kata sandi wajib diisi.' };
    }

    if (supabase && isOnline) {
      const { data } = await supabase
        .from('users')
        .select('user_id, nama, email, role')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (data) {
        const profile: UserProfile = {
          user_id: data.user_id,
          nama: data.nama,
          email: data.email,
          role,
        };
        setUser(profile);
        await AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));
        return { ok: true };
      }
    }

    const existing = SEED_USERS.find((u) => u.email.toLowerCase() === cleanEmail);
    const profile: UserProfile = existing
      ? { ...existing, role }
      : {
          user_id: makeLocalId('usr'),
          nama: cleanEmail.split('@')[0].replace(/[._]/g, ' '),
          email: cleanEmail,
          role,
        };

    setUser(profile);
    await AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));
    return { ok: true };
  }, [isOnline]);

  const register = useCallback(
    async (nama: string, email: string, password: string, role: UserRole) => {
      const cleanName = nama.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanName || !cleanEmail || !password.trim()) {
        return { ok: false, error: 'Nama lengkap, email, dan kata sandi wajib diisi.' };
      }

      const newUser: UserProfile = {
        user_id: makeLocalId('usr'),
        nama: cleanName,
        email: cleanEmail,
        role,
      };

      if (supabase && isOnline) {
        try {
          const { data } = await supabase
            .from('users')
            .upsert(
              {
                nama: cleanName,
                email: cleanEmail,
                password_hash: 'demo_hashed',
                role,
              },
              { onConflict: 'email' }
            )
            .select('user_id, nama, email, role')
            .single();
          if (data) {
            newUser.user_id = data.user_id;
          }
        } catch {
          // Gunakan user lokal jika insert gagal
        }
      }

      setUser(newUser);
      await AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(newUser));
      return { ok: true };
    },
    [isOnline]
  );

  const logout = useCallback(async () => {
    setUser(null);
    await AsyncStorage.removeItem(STORAGE_KEYS.user);
  }, []);

  const switchRoleDemo = useCallback(
    (role: UserRole) => {
      if (!user) return;
      const updated = { ...user, role };
      setUser(updated);
      AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(updated));
    },
    [user]
  );

  const persistCart = useCallback((next: CartItem[]) => {
    setCart(next);
    AsyncStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(next));
  }, []);

  const addToCart = useCallback(
    (food: FoodItem, note?: string) => {
      const existingRestoId = cart[0]?.restaurant_id;
      const baseCart =
        existingRestoId && existingRestoId !== food.restaurant_id ? [] : [...cart];
      const idx = baseCart.findIndex((c) => c.food.food_id === food.food_id);
      if (idx >= 0) {
        baseCart[idx] = {
          ...baseCart[idx],
          quantity: baseCart[idx].quantity + 1,
          note: note ?? baseCart[idx].note,
        };
      } else {
        baseCart.push({ food, restaurant_id: food.restaurant_id, quantity: 1, note });
      }
      persistCart(baseCart);
    },
    [cart, persistCart]
  );

  const updateCartQty = useCallback(
    (foodId: string, delta: number) => {
      const next = cart
        .map((item) =>
          item.food.food_id === foodId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0);
      persistCart(next);
    },
    [cart, persistCart]
  );

  const clearCart = useCallback(() => {
    persistCart([]);
  }, [persistCart]);

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.food.harga * item.quantity, 0),
    [cart]
  );

  const cartRestaurant = useMemo(() => {
    const restoId = cart[0]?.restaurant_id;
    return restaurants.find((r) => r.restaurant_id === restoId) ?? null;
  }, [cart, restaurants]);

  const createOrder = useCallback(
    async (params: {
      alamatPengiriman: string;
      deliveryLat: number;
      deliveryLng: number;
      jarakKm: number;
      ongkir: number;
      metodePembayaran: string;
    }) => {
      if (!isOnline) {
        return {
          ok: false,
          error: 'Koneksi internet terputus. Pesanan Anda aman di keranjang, coba lagi saat online.',
        };
      }
      if (cart.length === 0 || !cartRestaurant) {
        return { ok: false, error: 'Keranjang masih kosong.' };
      }

      const orderCode = `#ORD-${Math.floor(2050 + Math.random() * 8900)}`;
      const localOrderId = makeLocalId('ord');
      const total = cartSubtotal + params.ongkir + 2000;

      const items = cart.map((c, idx) => ({
        detail_id: makeLocalId(`dtl-${idx}`),
        order_id: localOrderId,
        food_id: c.food.food_id,
        nama_makanan: c.food.nama_makanan,
        jumlah: c.quantity,
        harga: c.food.harga,
      }));

      const newOrder: Order = {
        order_id: localOrderId,
        order_code: orderCode,
        user_id: user?.user_id ?? null,
        customer_name: user?.nama ?? 'Mahasiswa UNLA',
        restaurant_id: cartRestaurant.restaurant_id,
        courier_id: couriers[0]?.courier_id ?? null,
        tanggal: new Date().toISOString(),
        subtotal: cartSubtotal,
        ongkir: params.ongkir,
        total,
        jarak_km: params.jarakKm,
        alamat_pengiriman: params.alamatPengiriman,
        delivery_lat: params.deliveryLat,
        delivery_lng: params.deliveryLng,
        metode_pembayaran: params.metodePembayaran,
        status: 'Menunggu Konfirmasi',
        items,
      };

      if (supabase) {
        try {
          const { data: insertedOrder } = await supabase
            .from('orders')
            .insert({
              order_code: newOrder.order_code,
              customer_name: newOrder.customer_name,
              restaurant_id: newOrder.restaurant_id,
              courier_id: newOrder.courier_id,
              subtotal: newOrder.subtotal,
              ongkir: newOrder.ongkir,
              total: newOrder.total,
              jarak_km: newOrder.jarak_km,
              alamat_pengiriman: newOrder.alamat_pengiriman,
              delivery_lat: newOrder.delivery_lat,
              delivery_lng: newOrder.delivery_lng,
              metode_pembayaran: newOrder.metode_pembayaran,
              status: newOrder.status,
            })
            .select()
            .single();

          if (insertedOrder?.order_id) {
            newOrder.order_id = insertedOrder.order_id;
            await supabase.from('order_details').insert(
              items.map((it) => ({
                order_id: insertedOrder.order_id,
                food_id: it.food_id,
                nama_makanan: it.nama_makanan,
                jumlah: it.jumlah,
                harga: it.harga,
              }))
            );
          }
        } catch {
          // Tetap simpan order ke state lokal untuk kelancaran demo
        }
      }

      const nextOrders = [newOrder, ...orders];
      setOrders(nextOrders);
      await AsyncStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(nextOrders));
      clearCart();
      return { ok: true, order: newOrder };
    },
    [isOnline, cart, cartRestaurant, cartSubtotal, user, couriers, orders, clearCart]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const next = orders.map((o) => (o.order_id === orderId ? { ...o, status } : o));
      setOrders(next);
      await AsyncStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(next));
      if (supabase && isOnline) {
        await supabase.from('orders').update({ status }).eq('order_id', orderId);
      }
    },
    [orders, isOnline]
  );

  const assignCourier = useCallback(
    async (orderId: string, courierId: string) => {
      const next = orders.map((o) =>
        o.order_id === orderId
          ? { ...o, courier_id: courierId, status: 'Dalam Pengantaran' as OrderStatus }
          : o
      );
      setOrders(next);
      await AsyncStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(next));
      if (supabase && isOnline) {
        await supabase
          .from('orders')
          .update({ courier_id: courierId, status: 'Dalam Pengantaran' })
          .eq('order_id', orderId);
      }
    },
    [orders, isOnline]
  );

  const recordDeliveryLocation = useCallback(
    async (orderId: string, coords: Coordinates) => {
      const loc: DeliveryLocation = {
        delivery_id: makeLocalId('del'),
        order_id: orderId,
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp: new Date().toISOString(),
      };
      setDeliveryLocations((prev) => [loc, ...prev]);
      if (supabase && isOnline) {
        await supabase.from('delivery_locations').insert({
          order_id: orderId,
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      }
    },
    [isOnline]
  );

  const saveRestaurant = useCallback(
    async (input: Omit<Restaurant, 'restaurant_id'> & { restaurant_id?: string }) => {
      const isEdit = Boolean(input.restaurant_id);
      const id = input.restaurant_id ?? makeLocalId('res');
      const record: Restaurant = { ...input, restaurant_id: id };

      const next = isEdit
        ? rawRestaurants.map((r) => (r.restaurant_id === id ? record : r))
        : [record, ...rawRestaurants];
      setRawRestaurants(next);
      await AsyncStorage.setItem(STORAGE_KEYS.restaurants, JSON.stringify(next));

      if (supabase && isOnline) {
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
            .eq('restaurant_id', id);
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
    },
    [rawRestaurants, isOnline]
  );

  const toggleRestaurantOpen = useCallback(
    async (restaurantId: string) => {
      const target = rawRestaurants.find((r) => r.restaurant_id === restaurantId);
      if (!target) return;
      const nextVal = !target.is_open;
      const next = rawRestaurants.map((r) =>
        r.restaurant_id === restaurantId ? { ...r, is_open: nextVal } : r
      );
      setRawRestaurants(next);
      await AsyncStorage.setItem(STORAGE_KEYS.restaurants, JSON.stringify(next));
      if (supabase && isOnline) {
        await supabase
          .from('restaurants')
          .update({ is_open: nextVal })
          .eq('restaurant_id', restaurantId);
      }
    },
    [rawRestaurants, isOnline]
  );

  const saveFood = useCallback(
    async (input: Omit<FoodItem, 'food_id'> & { food_id?: string }) => {
      const isEdit = Boolean(input.food_id);
      const id = input.food_id ?? makeLocalId('food');
      const record: FoodItem = { ...input, food_id: id };

      const next = isEdit
        ? foods.map((f) => (f.food_id === id ? record : f))
        : [record, ...foods];
      setFoods(next);
      await AsyncStorage.setItem(STORAGE_KEYS.foods, JSON.stringify(next));

      if (supabase && isOnline) {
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
            .eq('food_id', id);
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
    },
    [foods, isOnline]
  );

  const toggleFoodAvailable = useCallback(
    async (foodId: string) => {
      const target = foods.find((f) => f.food_id === foodId);
      if (!target) return;
      const nextVal = !target.is_available;
      const next = foods.map((f) =>
        f.food_id === foodId ? { ...f, is_available: nextVal } : f
      );
      setFoods(next);
      await AsyncStorage.setItem(STORAGE_KEYS.foods, JSON.stringify(next));
      if (supabase && isOnline) {
        await supabase
          .from('foods')
          .update({ is_available: nextVal })
          .eq('food_id', foodId);
      }
    },
    [foods, isOnline]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        isHydrated,
        isOnline,
        isUsingLiveSupabase: isSupabaseConfigured,
        gpsStatus,
        userLocation,
        locationAddress,
        deliveryPoint,
        setDeliveryPoint,
        refreshLocation,
        useCampusPresetLocation,
        restaurants,
        foods,
        couriers,
        orders,
        deliveryLocations,
        cart,
        cartCount,
        cartSubtotal,
        cartRestaurant,
        login,
        register,
        logout,
        switchRoleDemo,
        addToCart,
        updateCartQty,
        clearCart,
        createOrder,
        updateOrderStatus,
        assignCourier,
        recordDeliveryLocation,
        saveRestaurant,
        toggleRestaurantOpen,
        saveFood,
        toggleFoodAvailable,
        refreshData,
      }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
