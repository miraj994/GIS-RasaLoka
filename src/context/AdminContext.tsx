import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { UNLA_COORDS } from '../constants/assets';
import {
  apiAssignCourierToOrder,
  apiCreateFood,
  apiCreateRestaurant,
  apiDeleteFood,
  apiDeleteRestaurant,
  apiFetchAdminSnapshot,
  apiInsertDeliveryLocation,
  apiLoginAdmin,
  apiSetCourierAvailability,
  apiSubscribeAdminRealtime,
  apiUpdateFood,
  apiUpdateOrderStatus,
  apiUpdateRestaurant,
  fetchRoadRoute,
} from '../lib/api';
import {
  calculateHaversineKm,
  interpolateAlongRoute,
  type Coordinates,
} from '../lib/gis';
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

export interface ActiveDeliverySim {
  orderId: string;
  routeCoords: Coordinates[];
  routeSource: 'osrm' | 'haversine-fallback';
  distanceKm: number;
  durationMin: number;
  progress: number;
  currentCoords: Coordinates;
  isRunning: boolean;
  speed: 1 | 2;
}

interface AdminContextValue {
  adminUser: UserProfile | null;
  restaurants: Restaurant[];
  foods: FoodItem[];
  couriers: Courier[];
  orders: Order[];
  deliveryLocations: DeliveryLocation[];
  simulations: Record<string, ActiveDeliverySim>;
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
  getCourierEffectiveCoords: (order: Order) => Coordinates;
  isCourierBusy: (courierId: string) => boolean;
  toggleDeliverySimulation: (orderId: string) => void;
  setDeliverySpeed: (orderId: string, speed: 1 | 2) => void;
  restartDeliverySimulation: (orderId: string) => void;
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

/** Estimasi progress (0..0.95) berdasarkan titik koordinat terakhir di rute OSRM */
function estimateProgressOnRoute(routeCoords: Coordinates[], point: Coordinates): number {
  if (routeCoords.length < 2) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < routeCoords.length; i++) {
    const d = calculateHaversineKm(routeCoords[i], point);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const raw = bestIdx / (routeCoords.length - 1);
  return Math.min(0.92, Math.max(0, Number(raw.toFixed(3))));
}

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<UserProfile | null>(() => loadStoredAdmin());
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveryLocations, setDeliveryLocations] = useState<DeliveryLocation[]>([]);
  const [simulations, setSimulations] = useState<Record<string, ActiveDeliverySim>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'offline'>(
    'connecting'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toastCounterRef = useRef(1);
  const refreshTimerRef = useRef<number | null>(null);
  const initializingSimRef = useRef<Set<string>>(new Set());
  const lastBucketRef = useRef<Record<string, number>>({});
  const finishingOrderRef = useRef<Set<string>>(new Set());
  const ordersRef = useRef<Order[]>([]);
  const restaurantsRef = useRef<Restaurant[]>([]);
  const deliveryLocationsRef = useRef<DeliveryLocation[]>([]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    restaurantsRef.current = restaurants;
  }, [restaurants]);

  useEffect(() => {
    deliveryLocationsRef.current = deliveryLocations;
  }, [deliveryLocations]);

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
      setOrders(snapshot.orders);
      setDeliveryLocations(snapshot.deliveryLocations);

      // Pastikan kurir yang tidak sedang mengantar order aktif tidak nyangkut status Sibuk
      const busyCourierIds = new Set(
        snapshot.orders
          .filter((o) => o.status === 'Dalam Pengantaran' && o.courier_id)
          .map((o) => o.courier_id as string)
      );

      const reconciledCouriers = snapshot.couriers.map((c) => {
        const shouldBeAvailable = !busyCourierIds.has(c.courier_id);
        if (c.is_available !== shouldBeAvailable) {
          void apiSetCourierAvailability(c.courier_id, shouldBeAvailable);
        }
        return { ...c, is_available: shouldBeAvailable };
      });

      setCouriers(reconciledCouriers);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data Supabase.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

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

  // Inisialisasi otomatis mesin simulasi OSRM untuk setiap pesanan 'Dalam Pengantaran'
  useEffect(() => {
    const activeOrders = orders.filter((o) => o.status === 'Dalam Pengantaran');
    const activeIds = new Set(activeOrders.map((o) => o.order_id));

    // Bersihkan simulasi untuk order yang sudah selesai / dibatalkan
    setSimulations((prev) => {
      let changed = false;
      const next: Record<string, ActiveDeliverySim> = {};
      for (const [id, sim] of Object.entries(prev)) {
        if (activeIds.has(id)) {
          next[id] = sim;
        } else {
          changed = true;
          delete lastBucketRef.current[id];
          finishingOrderRef.current.delete(id);
        }
      }
      return changed ? next : prev;
    });

    for (const order of activeOrders) {
      if (simulations[order.order_id] || initializingSimRef.current.has(order.order_id)) {
        continue;
      }
      const resto = restaurants.find((r) => r.restaurant_id === order.restaurant_id);
      if (!resto) continue;

      initializingSimRef.current.add(order.order_id);
      const from: Coordinates = { latitude: resto.latitude, longitude: resto.longitude };
      const to: Coordinates = { latitude: order.delivery_lat, longitude: order.delivery_lng };

      void fetchRoadRoute(from, to)
        .then((routeRes) => {
          const coordsList =
            routeRes.coordinates.length >= 2 ? routeRes.coordinates : [from, to];
          const latestLoc = deliveryLocationsRef.current.find(
            (d) => d.order_id === order.order_id
          );
          const startProgress = latestLoc
            ? estimateProgressOnRoute(coordsList, {
                latitude: latestLoc.latitude,
                longitude: latestLoc.longitude,
              })
            : 0;
          const startCoords = interpolateAlongRoute(coordsList, startProgress);

          lastBucketRef.current[order.order_id] = Math.floor(startProgress * 10);

          setSimulations((prev) => {
            if (prev[order.order_id]) return prev;
            return {
              ...prev,
              [order.order_id]: {
                orderId: order.order_id,
                routeCoords: coordsList,
                routeSource: routeRes.source,
                distanceKm: routeRes.distanceKm,
                durationMin: routeRes.durationMin,
                progress: startProgress,
                currentCoords: startCoords,
                isRunning: true,
                speed: 1,
              },
            };
          });
        })
        .finally(() => {
          initializingSimRef.current.delete(order.order_id);
        });
    }
  }, [orders, restaurants, simulations]);

  // Mesin penggerak otomatis kurir setiap 400ms (anti-stuck, berjalan konsisten di semua tab)
  useEffect(() => {
    const hasRunning = Object.values(simulations).some((s) => s.isRunning && s.progress < 1);
    if (!hasRunning) return;

    const timer = window.setInterval(() => {
      setSimulations((prev) => {
        let anyChanged = false;
        const next: Record<string, ActiveDeliverySim> = { ...prev };

        for (const [orderId, sim] of Object.entries(prev)) {
          if (!sim.isRunning || sim.progress >= 1) continue;

          anyChanged = true;
          const step = 0.02 * sim.speed; // ~20 detik total pada 1x, ~10 detik pada 2x
          const nextProgress = Math.min(1, Number((sim.progress + step).toFixed(3)));
          const nextCoords = interpolateAlongRoute(sim.routeCoords, nextProgress);

          next[orderId] = {
            ...sim,
            progress: nextProgress,
            currentCoords: nextCoords,
            isRunning: nextProgress < 1,
          };

          // Kirim checkpoint GPS ke Supabase setiap ~10% progress agar HP Customer ikut bergerak real-time
          const bucket = Math.floor(nextProgress * 10);
          const prevBucket = lastBucketRef.current[orderId] ?? -1;
          if (bucket > prevBucket || nextProgress >= 1) {
            lastBucketRef.current[orderId] = bucket;
            void apiInsertDeliveryLocation(orderId, nextCoords);
            const localPoint: DeliveryLocation = {
              delivery_id: `sim-${orderId}-${Date.now()}`,
              order_id: orderId,
              latitude: nextCoords.latitude,
              longitude: nextCoords.longitude,
              timestamp: new Date().toISOString(),
            };
            setDeliveryLocations((dlPrev) => [localPoint, ...dlPrev]);
          }

          // Otomatis selesaikan pesanan & bebaskan kurir saat kurir tiba (100%)
          if (nextProgress >= 1 && !finishingOrderRef.current.has(orderId)) {
            finishingOrderRef.current.add(orderId);
            const targetOrder = ordersRef.current.find((o) => o.order_id === orderId);
            if (targetOrder && targetOrder.status === 'Dalam Pengantaran') {
              void apiUpdateOrderStatus(orderId, 'Selesai', targetOrder.courier_id).then(() => {
                setOrders((ordPrev) =>
                  ordPrev.map((o) =>
                    o.order_id === orderId ? { ...o, status: 'Selesai' } : o
                  )
                );
                if (targetOrder.courier_id) {
                  setCouriers((cPrev) =>
                    cPrev.map((c) =>
                      c.courier_id === targetOrder.courier_id
                        ? { ...c, is_available: true }
                        : c
                    )
                  );
                }
                showToast(
                  `Kurir telah tiba! Pesanan ${targetOrder.order_code} otomatis diselesaikan.`
                );
              });
            }
          }
        }

        return anyChanged ? next : prev;
      });
    }, 400);

    return () => window.clearInterval(timer);
  }, [simulations, showToast]);

  const toggleDeliverySimulation = useCallback((orderId: string) => {
    setSimulations((prev) => {
      const sim = prev[orderId];
      if (!sim) return prev;
      return {
        ...prev,
        [orderId]: { ...sim, isRunning: !sim.isRunning },
      };
    });
  }, []);

  const setDeliverySpeed = useCallback((orderId: string, speed: 1 | 2) => {
    setSimulations((prev) => {
      const sim = prev[orderId];
      if (!sim) return prev;
      return {
        ...prev,
        [orderId]: { ...sim, speed },
      };
    });
  }, []);

  const restartDeliverySimulation = useCallback((orderId: string) => {
    lastBucketRef.current[orderId] = 0;
    finishingOrderRef.current.delete(orderId);
    setSimulations((prev) => {
      const sim = prev[orderId];
      if (!sim) return prev;
      const startCoords = sim.routeCoords[0] ?? sim.currentCoords;
      void apiInsertDeliveryLocation(orderId, startCoords);
      return {
        ...prev,
        [orderId]: {
          ...sim,
          progress: 0,
          currentCoords: startCoords,
          isRunning: true,
        },
      };
    });
  }, []);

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
      setRestaurants((prev) => prev.map((r) => (r.restaurant_id === id ? updated : r)));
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
      lastBucketRef.current[orderId] = 0;
      finishingOrderRef.current.delete(orderId);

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
        `${courier?.nama ?? 'Kurir'} ditugaskan untuk ${order?.order_code ?? 'pesanan'} • Pengantaran otomatis dimulai!`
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

  const getCourierEffectiveCoords = useCallback(
    (order: Order): Coordinates => {
      const sim = simulations[order.order_id];
      if (sim) return sim.currentCoords;
      const latest = deliveryLocations.find((loc) => loc.order_id === order.order_id);
      if (latest) return { latitude: latest.latitude, longitude: latest.longitude };
      const resto = restaurantsRef.current.find((r) => r.restaurant_id === order.restaurant_id);
      if (resto) return { latitude: resto.latitude, longitude: resto.longitude };
      return { latitude: UNLA_COORDS.latitude, longitude: UNLA_COORDS.longitude };
    },
    [simulations, deliveryLocations]
  );

  const isCourierBusy = useCallback(
    (courierId: string) =>
      orders.some(
        (o) => o.courier_id === courierId && o.status === 'Dalam Pengantaran'
      ),
    [orders]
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
      simulations,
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
      getCourierEffectiveCoords,
      isCourierBusy,
      toggleDeliverySimulation,
      setDeliverySpeed,
      restartDeliverySimulation,
    }),
    [
      adminUser,
      restaurants,
      foods,
      couriers,
      orders,
      deliveryLocations,
      simulations,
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
      getCourierEffectiveCoords,
      isCourierBusy,
      toggleDeliverySimulation,
      setDeliverySpeed,
      restartDeliverySimulation,
    ]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
};

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin harus digunakan di dalam AdminProvider.');
  return ctx;
}
