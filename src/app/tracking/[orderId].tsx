import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LeafletMap, type MapMarkerItem } from '@/components/LeafletMap';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { fetchRoadRoute } from '@/lib/api';
import {
  calculateHaversineKm,
  estimateDeliveryMinutes,
  formatDistance,
  interpolateAlongRoute,
  type Coordinates,
  type RouteResult,
} from '@/lib/gis';

const ORDER_STEPS = [
  'Menunggu Konfirmasi',
  'Sedang Disiapkan',
  'Dalam Pengantaran',
  'Selesai',
] as const;

const STEP_LABELS = ['Menunggu', 'Disiapkan', 'Diantar', 'Selesai'];

function projectProgressOnRoute(routeCoords: Coordinates[], point: Coordinates): number {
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
  return Math.min(1, Math.max(0, Number((bestIdx / (routeCoords.length - 1)).toFixed(3))));
}

export default function LiveOrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const {
    orders,
    restaurants,
    couriers,
    deliveryLocations,
    refreshData,
    updateOrderStatus,
    recordDeliveryLocation,
  } = useApp();

  const order = useMemo(
    () => orders.find((o) => o.order_id === orderId) ?? orders[0],
    [orders, orderId]
  );

  const restaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === order?.restaurant_id),
    [restaurants, order?.restaurant_id]
  );

  const assignedCourier = useMemo(
    () =>
      order?.courier_id
        ? couriers.find((c) => c.courier_id === order.courier_id) ?? null
        : null,
    [couriers, order]
  );

  const latestLiveLocation = useMemo(
    () => deliveryLocations.find((loc) => loc.order_id === order?.order_id),
    [deliveryLocations, order?.order_id]
  );

  const [route, setRoute] = useState<RouteResult | null>(null);
  const [displayProgress, setDisplayProgress] = useState(order?.status === 'Selesai' ? 1 : 0);
  const [manualSimActive, setManualSimActive] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lastManualBucketRef = useRef(-1);

  const origin: Coordinates = useMemo(
    () => ({
      latitude: restaurant?.latitude ?? -6.9218,
      longitude: restaurant?.longitude ?? 107.6167,
    }),
    [restaurant]
  );

  const destination: Coordinates = useMemo(
    () => ({
      latitude: order?.delivery_lat ?? -6.917464,
      longitude: order?.delivery_lng ?? 107.619123,
    }),
    [order]
  );

  const activeRouteCoords = useMemo<Coordinates[]>(
    () => (route?.coordinates?.length ? route.coordinates : [origin, destination]),
    [route, origin, destination]
  );

  useEffect(() => {
    let mounted = true;
    fetchRoadRoute(origin, destination).then((res) => {
      if (mounted) setRoute(res);
    });
    return () => {
      mounted = false;
    };
  }, [origin, destination]);

  // Hitung target progress berdasarkan status resmi dari Web Admin & titik GPS live di Supabase
  const targetProgress = useMemo(() => {
    if (!order) return 0;
    if (order.status === 'Selesai') return 1;
    if (order.status !== 'Dalam Pengantaran') return 0;
    if (!latestLiveLocation) return 0.04;
    return projectProgressOnRoute(activeRouteCoords, {
      latitude: latestLiveLocation.latitude,
      longitude: latestLiveLocation.longitude,
    });
  }, [order, latestLiveLocation, activeRouteCoords]);

  // Gerakkan pin kurir dengan mulus (interpolasi halus) mengikuti checkpoint live dari Web Admin
  useEffect(() => {
    if (!order || manualSimActive) return;

    const timer = setInterval(() => {
      setDisplayProgress((prev) => {
        if (order.status === 'Selesai') return 1;
        if (order.status !== 'Dalam Pengantaran') return 0;
        const diff = targetProgress - prev;
        if (Math.abs(diff) < 0.008) return targetProgress;
        return Number((prev + diff * 0.25).toFixed(3));
      });
    }, 120);

    return () => clearInterval(timer);
  }, [order, targetProgress, manualSimActive]);

  // Opsional: Simulasi mandiri HANYA jika status sudah 'Dalam Pengantaran' (misal saat Web Admin ditutup)
  useEffect(() => {
    if (!manualSimActive || !order || order.status !== 'Dalam Pengantaran') return;

    const timer = setInterval(() => {
      setDisplayProgress((prev) => {
        const next = Math.min(1, Number((prev + 0.025).toFixed(3)));
        const coords = interpolateAlongRoute(activeRouteCoords, next);
        const bucket = Math.floor(next * 5);
        if (bucket > lastManualBucketRef.current && next > 0) {
          lastManualBucketRef.current = bucket;
          void recordDeliveryLocation(order.order_id, coords);
        }
        if (next >= 1) {
          setManualSimActive(false);
          void updateOrderStatus(order.order_id, 'Selesai');
        }
        return next;
      });
    }, 450);

    return () => clearInterval(timer);
  }, [manualSimActive, order, activeRouteCoords, recordDeliveryLocation, updateOrderStatus]);

  const courierCoords: Coordinates = useMemo(() => {
    if (!order) return origin;
    if (order.status === 'Selesai') return destination;
    if (order.status === 'Dalam Pengantaran') {
      return interpolateAlongRoute(activeRouteCoords, displayProgress);
    }
    return origin;
  }, [order, origin, destination, activeRouteCoords, displayProgress]);

  const showCourierMarker =
    order?.status === 'Dalam Pengantaran' || order?.status === 'Selesai';

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    const list: MapMarkerItem[] = [
      {
        id: 'resto-origin',
        latitude: origin.latitude,
        longitude: origin.longitude,
        title: restaurant?.nama?.split(' ').slice(0, 2).join(' ') ?? 'Resto',
        variant: 'restaurant-open',
      },
      {
        id: 'customer-dest',
        latitude: destination.latitude,
        longitude: destination.longitude,
        title: 'Anda',
        variant: 'customer',
      },
    ];

    if (showCourierMarker) {
      list.push({
        id: 'courier-live',
        latitude: courierCoords.latitude,
        longitude: courierCoords.longitude,
        title: assignedCourier?.nama.split(' ')[0] ?? 'Kurir',
        variant: 'courier',
      });
    }

    return list;
  }, [origin, restaurant?.nama, destination, showCourierMarker, courierCoords, assignedCourier?.nama]);

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={{ padding: 24, color: Palette.white }}>Pesanan tidak ditemukan.</Text>
      </SafeAreaView>
    );
  }

  const isWaitingAdmin = order.status === 'Menunggu Konfirmasi';
  const isPreparing = order.status === 'Sedang Disiapkan';
  const isDelivering = order.status === 'Dalam Pengantaran';
  const isCompleted = order.status === 'Selesai';
  const isCancelled = order.status === 'Dibatalkan';

  const activeStepIndex = Math.max(
    0,
    ORDER_STEPS.findIndex((s) => s === order.status)
  );
  const totalKm = route?.distanceKm ?? order.jarak_km;
  const remainingKm = Math.max(0, Number((totalKm * (1 - displayProgress)).toFixed(2)));
  const totalEta = route?.durationMin ?? estimateDeliveryMinutes(order.jarak_km);
  const remainingEta = Math.max(1, Math.ceil(totalEta * (1 - displayProgress)));

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshData();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Deep Forest Green Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeft}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={20} color={Palette.white} />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.orderTitle}>Pesanan {order.order_code}</Text>
            <Text style={styles.restoSub} numberOfLines={1}>
              {restaurant?.nama ?? 'Restoran Bandung'}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.etaBadge}>
            <Text style={styles.etaText}>
              {isCancelled
                ? 'Dibatalkan'
                : isCompleted
                ? 'Kurir Tiba'
                : isDelivering
                ? `${remainingEta} mnt • ${formatDistance(remainingKm)}`
                : isPreparing
                ? 'Disiapkan'
                : 'Menunggu Admin'}
            </Text>
          </View>
          <Pressable
            onPress={() => void handleManualRefresh()}
            style={styles.refreshBtn}
            accessibilityLabel="Segarkan status pesanan">
            <MaterialIcons
              name="sync"
              size={18}
              color={refreshing ? Palette.brandTint : Palette.white}
            />
          </Pressable>
        </View>
      </View>

      {/* Upper GIS Delivery Route Map */}
      <View style={styles.mapWrap}>
        <LeafletMap
          center={showCourierMarker ? courierCoords : origin}
          zoom={15}
          fitToBounds
          skipPan
          markers={mapMarkers}
          routeCoordinates={activeRouteCoords}
        />
        <View style={styles.routeSourcePill}>
          <Text style={styles.routeSourceText}>
            {route?.source === 'osrm' ? 'Rute OSRM' : 'Rute Haversine'} •{' '}
            {showCourierMarker
              ? `${courierCoords.latitude.toFixed(4)}, ${courierCoords.longitude.toFixed(4)}`
              : `${formatDistance(totalKm)} ke tujuan`}
          </Text>
        </View>
      </View>

      {/* Bottom Tracking Sheet */}
      <View style={styles.sheet}>
        <View style={styles.sheetHandle} />

        {/* 4-Step Progress Stepper */}
        {!isCancelled && (
          <View style={styles.stepperRow}>
            {STEP_LABELS.map((label, idx) => {
              const done = idx <= activeStepIndex;
              const current = idx === activeStepIndex;
              return (
                <View key={label} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepBar,
                      {
                        backgroundColor: current
                          ? Palette.brandSecondary
                          : done
                          ? Palette.brandPrimary
                          : Palette.bgBeige,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.stepLabel,
                      {
                        color: done ? Palette.brandPrimary : Palette.textSecondary,
                        fontWeight: done ? '700' : '600',
                      },
                    ]}>
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Contextual Status Box Driven by Web Admin */}
        {isCancelled ? (
          <View style={styles.cancelledBox}>
            <MaterialIcons name="cancel" size={22} color={Palette.statusError} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cancelledTitle}>Pesanan Dibatalkan</Text>
              <Text style={styles.statusDesc}>
                Pesanan Anda ditolak atau dibatalkan oleh Admin Restoran. Silakan pilih menu lain.
              </Text>
            </View>
          </View>
        ) : isWaitingAdmin ? (
          <View style={styles.waitingBox}>
            <View style={styles.statusHeaderRow}>
              <MaterialIcons name="hourglass-top" size={18} color="#8C5B12" />
              <Text style={styles.waitingTitle}>Menunggu Konfirmasi Admin</Text>
            </View>
            <Text style={styles.statusDesc}>
              Pesanan Anda sudah masuk secara real-time ke Panel Web Admin. Status akan otomatis
              berubah begitu Admin menerima pesanan.
            </Text>
          </View>
        ) : isPreparing ? (
          <View style={styles.waitingBox}>
            <View style={styles.statusHeaderRow}>
              <MaterialIcons name="restaurant" size={18} color={Palette.brandPrimary} />
              <Text style={styles.playerTitle}>Pesanan Sedang Disiapkan Dapur</Text>
            </View>
            <Text style={styles.statusDesc}>
              Admin telah menerima pesanan Anda! Mohon tunggu sebentar sementara Admin menugaskan
              kurir terdekat untuk pengantaran.
            </Text>
          </View>
        ) : (
          <View style={styles.playerBox}>
            <View style={styles.playerHeader}>
              <Text style={styles.playerTitle}>
                {isCompleted
                  ? 'Kurir Telah Tiba di Tujuan'
                  : 'Kurir Menuju Lokasi Anda (Live Web Admin)'}
              </Text>
              <Text style={styles.playerPct}>{Math.round(displayProgress * 100)}%</Text>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(displayProgress * 100)}%` }]} />
            </View>

            {isDelivering && (
              <View style={styles.liveNoteRow}>
                <Text style={styles.liveNoteText}>
                  {manualSimActive
                    ? 'Simulasi mandiri aktif di perangkat Anda'
                    : 'Tersinkron real-time dengan pergerakan kurir dari Web Admin'}
                </Text>
                <Pressable
                  onPress={() => setManualSimActive((v) => !v)}
                  style={styles.miniSimBtn}>
                  <MaterialIcons
                    name={manualSimActive ? 'pause' : 'play-arrow'}
                    size={14}
                    color={Palette.brandPrimary}
                  />
                  <Text style={styles.miniSimText}>
                    {manualSimActive ? 'Jeda' : 'Simulasi'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* Courier Card */}
        {assignedCourier ? (
          <View style={styles.courierCard}>
            <View style={styles.courierLeft}>
              <View style={styles.courierAvatar}>
                <MaterialIcons name="two-wheeler" size={24} color={Palette.brandPrimary} />
              </View>
              <View style={styles.courierInfo}>
                <Text style={styles.courierName}>{assignedCourier.nama}</Text>
                <Text style={styles.courierMeta}>
                  {assignedCourier.kendaraan} • {assignedCourier.plat_nomor}
                </Text>
              </View>
            </View>
            <View style={styles.courierActions}>
              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Chat Kurir (Simulasi)',
                    `Pesan terkirim ke ${assignedCourier.nama}: "Mohon ditunggu di lokasi ya!"`
                  )
                }
                style={styles.actionCircle}>
                <MaterialIcons name="chat" size={18} color={Palette.brandPrimary} />
              </Pressable>
              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Hubungi Kurir (Simulasi)',
                    `Menghubungi ${assignedCourier.nama} (${assignedCourier.nomor_telepon})`
                  )
                }
                style={styles.actionCircle}>
                <MaterialIcons name="call" size={18} color={Palette.brandPrimary} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.pendingCourierCard}>
            <View style={styles.courierAvatar}>
              <MaterialIcons name="schedule" size={22} color={Palette.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.courierName}>
                {isCancelled ? 'Tidak Ada Kurir' : 'Belum Ada Kurir Ditugaskan'}
              </Text>
              <Text style={styles.courierMeta}>
                {isCancelled
                  ? 'Pengantaran dibatalkan.'
                  : 'Admin akan menugaskan kurir setelah pesanan siap diantar.'}
              </Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.brandPrimary },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Palette.brandPrimary,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  orderTitle: { fontSize: 15, fontWeight: '700', color: Palette.white },
  restoSub: { fontSize: 12, color: Palette.brandTint },
  etaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  etaText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  mapWrap: { flex: 1, position: 'relative' },
  routeSourcePill: {
    position: 'absolute',
    top: 10,
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(250, 247, 242, 0.92)',
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  routeSourceText: { fontSize: 10, fontWeight: '700', color: Palette.textPrimary },
  sheet: {
    backgroundColor: Palette.bgSurface,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.borderSand,
    alignSelf: 'center',
  },
  stepperRow: { flexDirection: 'row', gap: 6 },
  stepItem: { flex: 1, alignItems: 'center', gap: 5 },
  stepBar: { width: '100%', height: 6, borderRadius: Radius.full },
  stepLabel: { fontSize: 11 },
  waitingBox: {
    backgroundColor: '#FDF6E9',
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
    gap: 6,
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  waitingTitle: { fontSize: 13, fontWeight: '700', color: '#8C5B12' },
  statusDesc: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FBEAE8',
    borderWidth: 1,
    borderColor: '#EBC2BC',
    borderRadius: Radius.lg,
    padding: 12,
  },
  cancelledTitle: { fontSize: 13, fontWeight: '700', color: Palette.statusError, marginBottom: 2 },
  playerBox: {
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
    gap: 8,
  },
  playerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  playerTitle: { flex: 1, fontSize: 12, fontWeight: '700', color: Palette.brandPrimary },
  playerPct: { fontSize: 12, fontWeight: '700', color: Palette.brandSecondary },
  progressTrack: {
    height: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
    backgroundColor: Palette.brandPrimary,
  },
  liveNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  liveNoteText: { flex: 1, fontSize: 11, color: Palette.textSecondary },
  miniSimBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  miniSimText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  courierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 11,
  },
  pendingCourierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Palette.bgCanvas,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 11,
  },
  courierLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  courierAvatar: {
    width: 42,
    height: 42,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courierInfo: { flex: 1 },
  courierName: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  courierMeta: { fontSize: 12, color: Palette.textSecondary },
  courierActions: { flexDirection: 'row', gap: 8 },
  actionCircle: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
