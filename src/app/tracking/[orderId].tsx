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

const STEP_LABELS = ['Diterima', 'Disiapkan', 'Diantar', 'Selesai'];

export default function LiveOrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const {
    orders,
    restaurants,
    couriers,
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

  const courier = useMemo(
    () => couriers.find((c) => c.courier_id === order?.courier_id) ?? couriers[0],
    [couriers, order?.courier_id]
  );

  const [route, setRoute] = useState<RouteResult | null>(null);
  const [simProgress, setSimProgress] = useState(order?.status === 'Selesai' ? 1 : 0);
  const [isPlaying, setIsPlaying] = useState(
    Boolean(order && order.status !== 'Selesai' && order.status !== 'Dibatalkan')
  );
  const lastCheckpointRef = useRef(-1);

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

  useEffect(() => {
    let mounted = true;
    fetchRoadRoute(origin, destination).then((res) => {
      if (mounted) setRoute(res);
    });
    return () => {
      mounted = false;
    };
  }, [origin, destination]);

  // Animasi otomatis seperti pemutar video dari lokasi resto (0%) ke pembeli (100%)
  useEffect(() => {
    if (!isPlaying || !order) return;

    const timer = setInterval(() => {
      setSimProgress((prev) => {
        const next = Math.min(1, Number((prev + 0.025).toFixed(3)));
        return next;
      });
    }, 450);

    return () => clearInterval(timer);
  }, [isPlaying, order]);

  // Sinkronkan checkpoint GPS kurir & status pesanan saat progress bergerak
  useEffect(() => {
    if (!order) return;

    const activeCoords = interpolateAlongRoute(
      route?.coordinates?.length ? route.coordinates : [origin, destination],
      simProgress
    );

    const bucket = Math.floor(simProgress * 5); // 0, 1, 2, 3, 4, 5
    if (bucket > lastCheckpointRef.current && simProgress > 0) {
      lastCheckpointRef.current = bucket;
      Promise.resolve().then(() => recordDeliveryLocation(order.order_id, activeCoords));
    }

    if (
      simProgress >= 0.05 &&
      simProgress < 1 &&
      (order.status === 'Menunggu Konfirmasi' || order.status === 'Sedang Disiapkan')
    ) {
      Promise.resolve().then(() => updateOrderStatus(order.order_id, 'Dalam Pengantaran'));
    } else if (simProgress >= 1 && isPlaying) {
      Promise.resolve().then(() => {
        setIsPlaying(false);
        if (order.status !== 'Selesai') {
          updateOrderStatus(order.order_id, 'Selesai');
        }
      });
    }
  }, [
    simProgress,
    isPlaying,
    order,
    route,
    origin,
    destination,
    recordDeliveryLocation,
    updateOrderStatus,
  ]);

  const courierCoords: Coordinates = useMemo(() => {
    if (route?.coordinates?.length) {
      return interpolateAlongRoute(route.coordinates, simProgress);
    }
    return interpolateAlongRoute([origin, destination], simProgress);
  }, [route, simProgress, origin, destination]);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () => [
      {
        id: 'resto-origin',
        latitude: origin.latitude,
        longitude: origin.longitude,
        title: 'Resto',
        variant: 'restaurant-open',
      },
      {
        id: 'courier-live',
        latitude: courierCoords.latitude,
        longitude: courierCoords.longitude,
        title: courier?.nama.split(' ')[0] ?? 'Kurir',
        variant: 'courier',
      },
      {
        id: 'customer-dest',
        latitude: destination.latitude,
        longitude: destination.longitude,
        title: 'Anda',
        variant: 'customer',
      },
    ],
    [origin, courierCoords, courier?.nama, destination]
  );

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={{ padding: 24 }}>Pesanan tidak ditemukan.</Text>
      </SafeAreaView>
    );
  }

  const activeStepIndex = Math.max(
    0,
    ORDER_STEPS.findIndex((s) => s === order.status)
  );
  const totalKm = route?.distanceKm ?? order.jarak_km;
  const remainingKm = Math.max(0, Number((totalKm * (1 - simProgress)).toFixed(2)));
  const totalEta = route?.durationMin ?? estimateDeliveryMinutes(order.jarak_km);
  const remainingEta = Math.max(1, Math.ceil(totalEta * (1 - simProgress)));

  const handleTogglePlay = () => {
    if (simProgress >= 1) {
      lastCheckpointRef.current = -1;
      setSimProgress(0);
      updateOrderStatus(order.order_id, 'Dalam Pengantaran');
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const handleReplay = () => {
    lastCheckpointRef.current = -1;
    setSimProgress(0);
    updateOrderStatus(order.order_id, 'Dalam Pengantaran');
    setIsPlaying(true);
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
        <View style={styles.etaBadge}>
          <Text style={styles.etaText}>
            {simProgress >= 1
              ? 'Kurir Tiba'
              : `${remainingEta} mnt • ${formatDistance(remainingKm)}`}
          </Text>
        </View>
      </View>

      {/* Upper GIS Delivery Route Map */}
      <View style={styles.mapWrap}>
        <LeafletMap
          center={courierCoords}
          zoom={15}
          fitToBounds
          skipPan
          markers={mapMarkers}
          routeCoordinates={route?.coordinates ?? [origin, destination]}
        />
        <View style={styles.routeSourcePill}>
          <Text style={styles.routeSourceText}>
            {route?.source === 'osrm' ? 'Rute OSRM' : 'Rute Haversine'} •{' '}
            {courierCoords.latitude.toFixed(4)}, {courierCoords.longitude.toFixed(4)}
          </Text>
        </View>
      </View>

      {/* Bottom Tracking Sheet */}
      <View style={styles.sheet}>
        <View style={styles.sheetHandle} />

        {/* 4-Step Progress Stepper */}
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

        {/* Video-style Courier Player Bar */}
        <View style={styles.playerBox}>
          <View style={styles.playerHeader}>
            <Text style={styles.playerTitle}>
              {simProgress >= 1
                ? 'Kurir Telah Tiba di Tujuan'
                : isPlaying
                ? 'Kurir Sedang Menuju Lokasi Anda...'
                : 'Simulasi Dijeda'}
            </Text>
            <Text style={styles.playerPct}>{Math.round(simProgress * 100)}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${simProgress * 100}%` }]} />
          </View>

          <View style={styles.playerControls}>
            <Pressable onPress={handleTogglePlay} style={styles.playBtn}>
              <MaterialIcons
                name={simProgress >= 1 ? 'replay' : isPlaying ? 'pause' : 'play-arrow'}
                size={18}
                color={Palette.white}
              />
              <Text style={styles.playBtnText}>
                {simProgress >= 1 ? 'Putar Ulang' : isPlaying ? 'Jeda' : 'Putar Simulasi'}
              </Text>
            </Pressable>
            <Pressable onPress={handleReplay} style={styles.replayBtn}>
              <MaterialIcons name="restart-alt" size={18} color={Palette.brandPrimary} />
              <Text style={styles.replayText}>Ulangi dari Resto</Text>
            </Pressable>
          </View>
        </View>

        {/* Courier Card */}
        <View style={styles.courierCard}>
          <View style={styles.courierLeft}>
            <View style={styles.courierAvatar}>
              <MaterialIcons name="two-wheeler" size={24} color={Palette.brandPrimary} />
            </View>
            <View style={styles.courierInfo}>
              <Text style={styles.courierName}>{courier?.nama ?? 'Raka Pratama'}</Text>
              <Text style={styles.courierMeta}>
                {courier?.kendaraan ?? 'Honda Beat'} • {courier?.plat_nomor ?? 'D 4821 XY'}
              </Text>
            </View>
          </View>
          <View style={styles.courierActions}>
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Chat Kurir (Simulasi)',
                  `Pesan terkirim ke ${courier?.nama}: "Mohon ditunggu di gerbang UNLA ya!"`
                )
              }
              style={styles.actionCircle}>
              <MaterialIcons name="chat" size={18} color={Palette.brandPrimary} />
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Hubungi Kurir (Simulasi)',
                  `Menghubungi ${courier?.nama} (${courier?.nomor_telepon})`
                )
              }
              style={styles.actionCircle}>
              <MaterialIcons name="call" size={18} color={Palette.brandPrimary} />
            </Pressable>
          </View>
        </View>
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
    gap: 10,
    backgroundColor: Palette.brandPrimary,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 36,
    height: 36,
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
  },
  playerTitle: { fontSize: 12, fontWeight: '700', color: Palette.brandPrimary },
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
  playerControls: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandPrimary,
  },
  playBtnText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  replayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  replayText: { fontSize: 12, fontWeight: '700', color: Palette.brandPrimary },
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
