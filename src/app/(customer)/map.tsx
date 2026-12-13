import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LeafletMap, type MapMarkerItem } from '@/components/LeafletMap';
import { OfflineBanner } from '@/components/OfflineBanner';
import { getFoodImageSource } from '@/constants/assets';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { fetchRoadRoute } from '@/lib/api';
import { formatDistance, type RouteResult } from '@/lib/gis';

const RADIUS_OPTIONS: { label: string; km: number | null }[] = [
  { label: 'Semua', km: null },
  { label: '1 km', km: 1 },
  { label: '3 km', km: 3 },
  { label: '5 km', km: 5 },
];

export default function CustomerGisMapScreen() {
  const router = useRouter();
  const { restaurants, userLocation, gpsStatus, refreshLocation, useCampusPresetLocation } = useApp();

  const [search, setSearch] = useState('');
  const [radiusKm, setRadiusKm] = useState<number | null>(3);
  const [selectedId, setSelectedId] = useState<string>(restaurants[0]?.restaurant_id ?? '');
  const [routeInfo, setRouteInfo] = useState<RouteResult | null>(null);

  const visibleRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((r) => {
      const withinRadius = radiusKm === null || (r.jarak_km ?? 99) <= radiusKm;
      if (!withinRadius) return false;
      if (!q) return true;
      return r.nama.toLowerCase().includes(q) || r.kategori.toLowerCase().includes(q);
    });
  }, [restaurants, radiusKm, search]);

  const selectedRestaurant = useMemo(() => {
    return (
      visibleRestaurants.find((r) => r.restaurant_id === selectedId) ??
      visibleRestaurants[0] ??
      null
    );
  }, [visibleRestaurants, selectedId]);

  useEffect(() => {
    if (!selectedRestaurant) return;
    let active = true;
    fetchRoadRoute(userLocation, {
      latitude: selectedRestaurant.latitude,
      longitude: selectedRestaurant.longitude,
    }).then((res) => {
      if (active) setRouteInfo(res);
    });
    return () => {
      active = false;
    };
  }, [selectedRestaurant, userLocation]);

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    return visibleRestaurants.map((r) => ({
      id: r.restaurant_id,
      latitude: r.latitude,
      longitude: r.longitude,
      title: r.nama.split(' ').slice(0, 2).join(' '),
      subtitle: formatDistance(r.jarak_km ?? 0),
      variant:
        selectedRestaurant?.restaurant_id === r.restaurant_id
          ? 'restaurant-selected'
          : r.is_open
          ? 'restaurant-open'
          : 'restaurant-closed',
    }));
  }, [visibleRestaurants, selectedRestaurant]);

  const mapCenter = selectedRestaurant
    ? { latitude: selectedRestaurant.latitude, longitude: selectedRestaurant.longitude }
    : userLocation;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />
      <View style={styles.mapContainer}>
        <LeafletMap
          center={mapCenter}
          zoom={radiusKm === 1 ? 15 : 14}
          userLocation={userLocation}
          radiusKm={radiusKm}
          markers={mapMarkers}
          routeCoordinates={selectedRestaurant && routeInfo ? routeInfo.coordinates : []}
          onSelectMarker={(id) => setSelectedId(id)}
        />

        {/* Floating Top Controls */}
        <View style={styles.topOverlay}>
          <View style={styles.searchBar}>
            <MaterialIcons name="search" size={20} color={Palette.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Cari resto di peta sekitar UNLA..."
              placeholderTextColor={Palette.textSecondary}
              style={styles.searchInput}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.radiusRow}>
            {RADIUS_OPTIONS.map((opt) => {
              const active = radiusKm === opt.km;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setRadiusKm(opt.km)}
                  style={[styles.radiusChip, active && styles.radiusChipActive]}>
                  <Text style={[styles.radiusChipText, active && styles.radiusChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
            <View style={styles.countChip}>
              <Text style={styles.countChipText}>{visibleRestaurants.length} Resto</Text>
            </View>
            <Pressable
              onPress={gpsStatus === 'active' ? useCampusPresetLocation : refreshLocation}
              style={styles.campusChip}>
              <MaterialIcons
                name={gpsStatus === 'active' ? 'school' : 'gps-fixed'}
                size={13}
                color={Palette.brandPrimary}
              />
              <Text style={styles.countChipText}>
                {gpsStatus === 'active' ? 'Pindah ke UNLA' : 'Pakai GPS Asli'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* Floating Recenter GPS Button */}
        <Pressable
          onPress={refreshLocation}
          style={[
            styles.recenterBtn,
            { bottom: selectedRestaurant ? 196 : 24 },
          ]}
          accessibilityLabel="Pusatkan ke lokasi GPS">
          <MaterialIcons name="my-location" size={22} color={Palette.brandPrimary} />
        </Pressable>

        {/* Bottom Preview Sheet */}
        {selectedRestaurant ? (
          <View style={styles.bottomCardWrap}>
            <View style={styles.bottomCard}>
              <View style={styles.cardRow}>
                <Image
                  source={getFoodImageSource(selectedRestaurant.image_key)}
                  style={styles.cardImage}
                  resizeMode="cover"
                />
                <View style={styles.cardInfo}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {selectedRestaurant.nama}
                    </Text>
                    <View style={styles.ratingRow}>
                      <MaterialIcons name="star" size={14} color={Palette.accentAppetite} />
                      <Text style={styles.ratingText}>
                        {selectedRestaurant.rating.toFixed(1)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {selectedRestaurant.kategori} • {selectedRestaurant.jam_buka}
                  </Text>
                  <View style={styles.metricRow}>
                    <View style={styles.metricGreen}>
                      <Text style={styles.metricGreenText}>
                        {formatDistance(selectedRestaurant.jarak_km ?? 0)} Garis Lurus
                      </Text>
                    </View>
                    <View style={styles.metricBeige}>
                      <Text style={styles.metricBeigeText}>
                        {routeInfo
                          ? `${formatDistance(routeInfo.distanceKm)} Rute Jalan`
                          : 'Menghitung rute...'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <Pressable
                onPress={() => router.push(`/restaurant/${selectedRestaurant.restaurant_id}`)}
                style={styles.ctaBtn}>
                <Text style={styles.ctaText}>Lihat Menu</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.bottomCardWrap}>
            <View style={styles.bottomCard}>
              <Text style={styles.cardTitle}>Tidak ada restoran dalam radius {radiusKm} km</Text>
              <Text style={styles.cardSub}>Perluas filter radius ke 3 km atau 5 km di atas.</Text>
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
  topOverlay: {
    position: 'absolute',
    top: 12,
    left: 16,
    right: 16,
    gap: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    shadowColor: Palette.brandPrimary,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Palette.textPrimary,
  },
  radiusRow: {
    gap: 8,
    alignItems: 'center',
  },
  radiusChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    elevation: 2,
  },
  radiusChipActive: {
    backgroundColor: Palette.brandPrimary,
    borderColor: Palette.brandPrimary,
  },
  radiusChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  radiusChipTextActive: {
    color: Palette.white,
  },
  countChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  campusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  countChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  recenterBtn: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  bottomCardWrap: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
  },
  bottomCard: {
    backgroundColor: Palette.bgSurface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    padding: 14,
    gap: 12,
    elevation: 5,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardImage: {
    width: 76,
    height: 76,
    borderRadius: Radius.md,
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  cardSub: {
    fontSize: 12,
    color: Palette.textSecondary,
  },
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2,
  },
  metricGreen: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  metricGreenText: {
    fontSize: 10,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  metricBeige: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  metricBeigeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  ctaBtn: {
    backgroundColor: Palette.brandPrimary,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.white,
  },
});
