import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiAssignCourierToOrder,
  apiCreateFood,
  apiCreateRestaurant,
  apiDeleteFood,
  apiDeleteRestaurant,
  apiFetchAdminSnapshot,
  apiInsertDeliveryLocation,
  apiLoginAdmin,
  apiSubscribeAdminRealtime,
  apiUpdateFood,
  apiUpdateOrderStatus,
  apiUpdateRestaurant,
} from '../lib/api';
import type { Coordinates } from '../lib/gis';
import type {
  Courier,
  DeliveryLocation,
  FoodInput,
  FoodItem,
  Order,
  OrderStatus,
  Restaurant,
  RestaurantInput,
  UserProfile,
} from '../types/models';

const SESSION_KEY = 'rasaloka_admin_session_v1';

export interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface AdminContextValue {
  adminUser: UserProfile | null;
  restaurants: Restaurant[];
  foods: FoodItem[];
  couriers: Courier[];
  orders: Order[];
  deliveryLocations: DeliveryLocation[];
  loading: boolean;
  error: string | null;
  realtimeStatus: 'connected' | 'connecting' | 'offline';
  pendingOrderCount: number;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  login: (email: string, remember: boolean) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  refreshAll: () => Promise<void>;
  createRestaurant: (input: RestaurantInput) => Promise<Restaurant>;
  updateRestaurant: (id: string, input: Partial<RestaurantInput>) => Promise<Restaurant>;
  deleteRestaurant: (id: string) => Promise<void>;
  createFood: (input: FoodInput) => Promise<FoodItem>;
  updateFood: (id: string, input: Partial<FoodInput>) => Promise<FoodItem>;
  deleteFood: (id: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  assignCourier: (orderId: string, courierId: string) => Promise<void>;
  pushCourierPosition: (orderId: string, coords: Coordinates) => Promise<void>;
  getLatestCourierLocation: (orderId: string) => DeliveryLocation | undefined;
}

const AdminContext = createContext<AdminContextValue | null>(null);

function loadStoredAdmin(): UserProfile | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed?.role === 'admin' && parsed?.email) return parsed;
    return null;
  } catch {
    return null;
  }
}

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<UserProfile | null>(() => loadStoredAdmin());
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveryLocations, setDeliveryLocations] = useState<DeliveryLocation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'offline'>(
    'connecting'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastCounterRef = useRef(1);
  const refreshTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = toastCounterRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    try {
      const snapshot = await apiFetchAdminSnapshot();
      setRestaurants(snapshot.restaurants);
      setFoods(snapshot.foods);
      setCouriers(snapshot.couriers);
      setOrders(snapshot.orders);
      setDeliveryLocations(snapshot.deliveryLocations);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data Supabase.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  // Muat snapshot awal (termasuk saat di halaman login untuk live counter)
  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Subscribe Realtime ke Supabase (order baru dari mobile, lokasi kurir, dll.)
  useEffect(() => {
    const unsubscribe = apiSubscribeAdminRealtime({
      onStatusChange: setRealtimeStatus,
      onAnyDatabaseChange: () => {
        if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = window.setTimeout(() => {
          void refreshAll();
        }, 250);
      },
      onDeliveryLocation: (loc) => {
        setDeliveryLocations((prev) => {
          if (prev.some((p) => p.delivery_id === loc.delivery_id)) return prev;
          return [loc, ...prev];
        });
      },
    });

    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      unsubscribe();
    };
  }, [refreshAll]);

  const login = useCallback(
    async (email: string, remember: boolean): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiLoginAdmin(email);
      if (!res.user) {
        return { ok: false, error: res.error ?? 'Gagal masuk.' };
      }
      setAdminUser(res.user);
      const serialized = JSON.stringify(res.user);
      if (remember) {
        localStorage.setItem(SESSION_KEY, serialized);
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, serialized);
        localStorage.removeItem(SESSION_KEY);
      }
      showToast(`Selamat datang kembali, ${res.user.nama}.`);
      return { ok: true };
    },
    [showToast]
  );

  const logout = useCallback(() => {
    setAdminUser(null);
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    showToast('Sesi administrator berhasil ditutup.', 'info');
  }, [showToast]);

  const createRestaurant = useCallback(
    async (input: RestaurantInput) => {
      const created = await apiCreateRestaurant(input);
      setRestaurants((prev) => [...prev, created].sort((a, b) => a.nama.localeCompare(b.nama)));
      showToast(`Restoran "${created.nama}" berhasil disimpan ke PostGIS.`);
      return created;
    },
    [showToast]
  );

  const updateRestaurant = useCallback(
    async (id: string, input: Partial<RestaurantInput>) => {
      const updated = await apiUpdateRestaurant(id, input);
      setRestaurants((prev) =>
        prev.map((r) => (r.restaurant_id === id ? updated : r))
      );
      showToast(`Perubahan "${updated.nama}" disinkronkan ke PostGIS & mobile.`);
      return updated;
    },
    [showToast]
  );

  const deleteRestaurant = useCallback(
    async (id: string) => {
      const target = restaurants.find((r) => r.restaurant_id === id);
      await apiDeleteRestaurant(id);
      setRestaurants((prev) => prev.filter((r) => r.restaurant_id !== id));
      setFoods((prev) => prev.filter((f) => f.restaurant_id !== id));
      showToast(`Restoran "${target?.nama ?? 'terpilih'}" telah dihapus.`, 'info');
    },
    [restaurants, showToast]
  );

  const createFood = useCallback(
    async (input: FoodInput) => {
      const created = await apiCreateFood(input);
      setFoods((prev) => [created, ...prev]);
      showToast(`Menu "${created.nama_makanan}" ditambahkan & langsung tampil di mobile.`);
      return created;
    },
    [showToast]
  );

  const updateFood = useCallback(
    async (id: string, input: Partial<FoodInput>) => {
      const updated = await apiUpdateFood(id, input);
      setFoods((prev) => prev.map((f) => (f.food_id === id ? updated : f)));
      showToast(`Menu "${updated.nama_makanan}" diperbarui.`);
      return updated;
    },
    [showToast]
  );

  const deleteFood = useCallback(
    async (id: string) => {
      const target = foods.find((f) => f.food_id === id);
      await apiDeleteFood(id);
      setFoods((prev) => prev.filter((f) => f.food_id !== id));
      showToast(`Menu "${target?.nama_makanan ?? 'terpilih'}" dihapus.`, 'info');
    },
    [foods, showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const target = orders.find((o) => o.order_id === orderId);
      await apiUpdateOrderStatus(orderId, status, target?.courier_id);
      setOrders((prev) =>
        prev.map((o) => (o.order_id === orderId ? { ...o, status } : o))
      );
      if (target?.courier_id && (status === 'Selesai' || status === 'Dibatalkan')) {
        setCouriers((prev) =>
          prev.map((c) =>
            c.courier_id === target.courier_id ? { ...c, is_available: true } : c
          )
        );
      }
      showToast(`Status pesanan ${target?.order_code ?? ''} diubah ke "${status}".`);
    },
    [orders, showToast]
  );

  const assignCourier = useCallback(
    async (orderId: string, courierId: string) => {
      const order = orders.find((o) => o.order_id === orderId);
      const resto = restaurants.find((r) => r.restaurant_id === order?.restaurant_id);
      const courier = couriers.find((c) => c.courier_id === courierId);

      const startCoords = resto
        ? { latitude: resto.latitude, longitude: resto.longitude }
        : undefined;

      await apiAssignCourierToOrder(orderId, courierId, startCoords);
      setOrders((prev) =>
        prev.map((o) =>
          o.order_id === orderId
            ? { ...o, courier_id: courierId, status: 'Dalam Pengantaran' }
            : o
        )
      );
      setCouriers((prev) =>
        prev.map((c) => (c.courier_id === courierId ? { ...c, is_available: false } : c))
      );
      showToast(
        `${courier?.nama ?? 'Kurir'} ditugaskan untuk ${order?.order_code ?? 'pesanan'} • Pengantaran dimulai.`
      );
    },
    [orders, restaurants, couriers, showToast]
  );

  const pushCourierPosition = useCallback(async (orderId: string, coords: Coordinates) => {
    await apiInsertDeliveryLocation(orderId, coords);
    const localPoint: DeliveryLocation = {
      delivery_id: `local-${Date.now()}`,
      order_id: orderId,
      latitude: coords.latitude,
      longitude: coords.longitude,
      timestamp: new Date().toISOString(),
    };
    setDeliveryLocations((prev) => [localPoint, ...prev]);
  }, []);

  const getLatestCourierLocation = useCallback(
    (orderId: string) => deliveryLocations.find((loc) => loc.order_id === orderId),
    [deliveryLocations]
  );

  const pendingOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'Menunggu Konfirmasi').length,
    [orders]
  );

  const value = useMemo<AdminContextValue>(
    () => ({
      adminUser,
      restaurants,
      foods,
      couriers,
      orders,
      deliveryLocations,
      loading,
      error,
      realtimeStatus,
      pendingOrderCount,
      toasts,
      dismissToast,
      showToast,
      login,
      logout,
      refreshAll,
      createRestaurant,
      updateRestaurant,
      deleteRestaurant,
      createFood,
      updateFood,
      deleteFood,
      updateOrderStatus,
      assignCourier,
      pushCourierPosition,
      getLatestCourierLocation,
    }),
    [
      adminUser,
      restaurants,
      foods,
      couriers,
      orders,
      deliveryLocations,
      loading,
      error,
      realtimeStatus,
      pendingOrderCount,
      toasts,
      dismissToast,
      showToast,
      login,
      logout,
      refreshAll,
      createRestaurant,
      updateRestaurant,
      deleteRestaurant,
      createFood,
      updateFood,
      deleteFood,
      updateOrderStatus,
      assignCourier,
      pushCourierPosition,
      getLatestCourierLocation,
    ]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
};

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin harus digunakan di dalam AdminProvider.');
  return ctx;
}
