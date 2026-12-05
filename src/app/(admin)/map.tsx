import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LeafletMap, type MapMarkerItem } from '@/components/LeafletMap';
import { OfflineBanner } from '@/components/OfflineBanner';
import { getFoodImageSource } from '@/constants/assets';
import { CAMPUS_CENTER, Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

type LayerFilter = 'all' | 'open' | 'couriers' | 'closed';

export default function AdminSpatialMapScreen() {
  const router = useRouter();
  const { restaurants, foods, orders, couriers, deliveryLocations } = useApp();

  const [layer, setLayer] = useState<LayerFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(restaurants[0]?.restaurant_id ?? '');

  const activeDeliveries = useMemo(
    () => orders.filter((o) => o.status === 'Dalam Pengantaran'),
    [orders]
  );

  const openCount = useMemo(() => restaurants.filter((r) => r.is_open).length, [restaurants]);
  const closedCount = restaurants.length - openCount;

  const markers: MapMarkerItem[] = useMemo(() => {
    const items: MapMarkerItem[] = [];

    if (layer === 'all' || layer === 'open' || layer === 'closed') {
      restaurants.forEach((r) => {
        if (layer === 'open' && !r.is_open) return;
        if (layer === 'closed' && r.is_open) return;
        items.push({
          id: r.restaurant_id,
          latitude: r.latitude,
          longitude: r.longitude,
          title: r.nama.split(' ').slice(0, 2).join(' '),
          variant: !r.is_open
            ? 'restaurant-closed'
            : selectedId === r.restaurant_id
            ? 'restaurant-selected'
            : 'restaurant-open',
        });
      });
    }

    if (layer === 'all' || layer === 'couriers') {
      activeDeliveries.forEach((ord) => {
        const loc = deliveryLocations.find((d) => d.order_id === ord.order_id);
        const courier = couriers.find((c) => c.courier_id === ord.courier_id);
        items.push({
          id: `courier-${ord.order_id}`,
          latitude: loc?.latitude ?? -6.9196,
          longitude: loc?.longitude ?? 107.6179,
          title: courier?.nama.split(' ')[0] ?? 'Kurir',
          subtitle: ord.order_code,
          variant: 'courier',
        });
      });
    }

    return items;
  }, [layer, restaurants, selectedId, activeDeliveries, deliveryLocations, couriers]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === selectedId) ?? restaurants[0],
    [restaurants, selectedId]
  );

  const menuCount = useMemo(
    () => foods.filter((f) => f.restaurant_id === selectedRestaurant?.restaurant_id).length,
    [foods, selectedRestaurant]
  );

  const todayOrderCount = useMemo(
    () => orders.filter((o) => o.restaurant_id === selectedRestaurant?.restaurant_id).length,
    [orders, selectedRestaurant]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />
      <View style={styles.mapContainer}>
        <LeafletMap
          center={
            selectedRestaurant
              ? { latitude: selectedRestaurant.latitude, longitude: selectedRestaurant.longitude }
              : CAMPUS_CENTER
          }
          zoom={14}
          userLocation={CAMPUS_CENTER}
          radiusKm={3}
          markers={markers}
          onSelectMarker={(id) => {
            if (!id.startsWith('courier-')) setSelectedId(id);
          }}
        />

        {/* Floating Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          style={styles.filterScroll}>
          {[
            { key: 'all' as const, label: 'Semua' },
            { key: 'open' as const, label: `Restoran (${openCount})` },
            { key: 'couriers' as const, label: `Kurir Aktif (${activeDeliveries.length})` },
            { key: 'closed' as const, label: `Tutup (${closedCount})` },
          ].map((item) => {
            const active = layer === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setLayer(item.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}>
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Compact Floating Legend */}
        <View style={styles.legendBox}>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Palette.brandPrimary }]} />
            <Text style={styles.legendText}>Restoran Buka</Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Palette.textSecondary }]} />
            <Text style={styles.legendText}>Restoran Tutup</Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Palette.accentAppetite }]} />
            <Text style={styles.legendText}>Kurir Mengantar</Text>
          </View>
        </View>

        {/* Bottom Inspector Card */}
        {selectedRestaurant && (
          <View style={styles.inspectorWrap}>
            <View style={styles.inspectorCard}>
              <View style={styles.inspectorTop}>
                <Image
                  source={getFoodImageSource(selectedRestaurant.image_key)}
                  style={styles.inspectorImg}
                  resizeMode="cover"
                />
                <View style={styles.inspectorInfo}>
                  <View style={styles.inspectorTitleRow}>
                    <Text style={styles.inspectorTitle} numberOfLines={1}>
                      {selectedRestaurant.nama}
                    </Text>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusPillText}>
                        {selectedRestaurant.is_open ? 'Buka' : 'Tutup'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.coordPill}>
                    <Text style={styles.coordText}>
                      {selectedRestaurant.latitude.toFixed(6)},{' '}
                      {selectedRestaurant.longitude.toFixed(6)}
                    </Text>
                  </View>
                  <Text style={styles.inspectorMeta}>
                    {todayOrderCount} Order Tercatat • {menuCount} Menu Aktif
                  </Text>
                </View>
              </View>

              <View style={styles.inspectorBtns}>
                <Pressable
                  onPress={() =>
                    router.push(`/admin/restaurant-form?id=${selectedRestaurant.restaurant_id}`)
                  }
                  style={styles.primaryBtn}>
                  <MaterialIcons name="edit-location-alt" size={16} color={Palette.white} />
                  <Text style={styles.primaryBtnText}>Edit Lokasi</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/(admin)/orders')}
                  style={styles.secondaryBtn}>
                  <MaterialIcons name="two-wheeler" size={16} color={Palette.textPrimary} />
                  <Text style={styles.secondaryBtnText}>Lihat Kurir</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  mapContainer: { flex: 1, position: 'relative' },
  filterScroll: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
  },
  filterRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    elevation: 2,
  },
  filterPillActive: {
    backgroundColor: Palette.brandPrimary,
    borderColor: Palette.brandPrimary,
  },
  filterText: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  filterTextActive: { color: Palette.white },
  legendBox: {
    position: 'absolute',
    bottom: 186,
    left: 16,
    backgroundColor: 'rgba(250, 247, 242, 0.94)',
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
    elevation: 3,
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: Radius.full },
  legendText: { fontSize: 10, fontWeight: '600', color: Palette.textPrimary },
  inspectorWrap: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
  },
  inspectorCard: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.xl,
    padding: 14,
    gap: 12,
    elevation: 5,
  },
  inspectorTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inspectorImg: { width: 64, height: 64, borderRadius: Radius.md },
  inspectorInfo: { flex: 1, gap: 4 },
  inspectorTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  inspectorTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: Palette.textPrimary },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  statusPillText: { fontSize: 10, fontWeight: '700', color: Palette.brandPrimary },
  coordPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    backgroundColor: Palette.bgBeige,
  },
  coordText: { fontSize: 11, fontWeight: '600', color: Palette.textPrimary },
  inspectorMeta: { fontSize: 11, color: Palette.textSecondary },
  inspectorBtns: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.brandPrimary,
    borderRadius: 12,
    paddingVertical: 10,
  },
  primaryBtnText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '700', color: Palette.textPrimary },
});
