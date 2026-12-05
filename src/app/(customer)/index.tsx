import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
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

import { OfflineBanner } from '@/components/OfflineBanner';
import { getFoodImageSource } from '@/constants/assets';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  calculateDeliveryFee,
  estimateDeliveryMinutes,
  formatDistance,
  formatRupiah,
} from '@/lib/gis';

const CATEGORIES = [
  'Semua',
  'Nasi & Sunda',
  'Mie & Bakso',
  'Kopi & Minuman',
  'Cemilan & Roti',
];

export default function CustomerHomeScreen() {
  const router = useRouter();
  const {
    restaurants,
    foods,
    locationAddress,
    gpsStatus,
    refreshLocation,
    cartCount,
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((r) => {
      const matchCat = selectedCategory === 'Semua' || r.kategori === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      const matchResto =
        r.nama.toLowerCase().includes(q) ||
        r.kategori.toLowerCase().includes(q) ||
        r.alamat.toLowerCase().includes(q);
      const matchFood = foods.some(
        (f) => f.restaurant_id === r.restaurant_id && f.nama_makanan.toLowerCase().includes(q)
      );
      return matchResto || matchFood;
    });
  }, [restaurants, foods, search, selectedCategory]);

  // Rekomendasi berdasarkan gabungan jarak terdekat & rating (fitur tantangan lanjutan)
  const recommended = useMemo(() => {
    return [...filteredRestaurants]
      .filter((r) => r.is_open)
      .sort((a, b) => {
        const scoreA = (a.jarak_km ?? 2) * 0.7 - a.rating * 0.3;
        const scoreB = (b.jarak_km ?? 2) * 0.7 - b.rating * 0.3;
        return scoreA - scoreB;
      })
      .slice(0, 5);
  }, [filteredRestaurants]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />

      {/* Top Location Header */}
      <View style={styles.header}>
        <Pressable onPress={refreshLocation} style={styles.locationBtn}>
          <View style={styles.locationIconWrap}>
            <MaterialIcons name="location-on" size={20} color={Palette.brandPrimary} />
          </View>
          <View style={styles.locationTextWrap}>
            <Text style={styles.locationLabel}>
              {gpsStatus === 'active'
                ? 'Lokasi GPS Aktif • UNLA'
                : gpsStatus === 'loading'
                ? 'Mendeteksi GPS...'
                : 'Lokasi Kampus UNLA'}
            </Text>
            <Text style={styles.locationAddress} numberOfLines={1}>
              {locationAddress}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => router.push('/cart')}
          style={styles.cartBtn}
          accessibilityLabel={`Buka keranjang pesanan, ${cartCount} item`}>
          <MaterialIcons name="shopping-bag" size={20} color={Palette.textPrimary} />
          {cartCount > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Search Bar */}
        <View style={styles.searchWrap}>
          <MaterialIcons name="search" size={20} color={Palette.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Cari bakso, kopi djawa, atau resto terdekat..."
            placeholderTextColor={Palette.textSecondary}
            style={styles.searchInput}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialIcons name="close" size={18} color={Palette.textSecondary} />
            </Pressable>
          )}
        </View>

        {/* Editorial Promo Banner */}
        <Pressable
          onPress={() => router.push('/(customer)/map')}
          style={styles.promoBanner}>
          <View style={styles.promoLeft}>
            <View style={styles.promoTag}>
              <Text style={styles.promoTagText}>Promo Kampus UNLA</Text>
            </View>
            <Text style={styles.promoTitle}>Gratis Ongkir Radius ≤ 500 m Sekitar Kampus</Text>
            <Text style={styles.promoSubtitle}>
              Temukan {restaurants.length} kuliner Bandung terdekat di peta GIS.
            </Text>
          </View>
          <Image
            source={getFoodImageSource('bakso-soun-lodaya')}
            style={styles.promoImage}
            resizeMode="cover"
          />
        </Pressable>

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[styles.catChip, active && styles.catChipActive]}>
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Rekomendasi Terdekat (Horizontal Scroll) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Rekomendasi Terdekat</Text>
            <Pressable onPress={() => router.push('/(customer)/map')}>
              <Text style={styles.sectionAction}>Lihat Peta GIS</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recRow}>
            {recommended.map((item) => {
              const km = item.jarak_km ?? 0.8;
              const eta = estimateDeliveryMinutes(km);
              const fee = calculateDeliveryFee(km);
              return (
                <Pressable
                  key={item.restaurant_id}
                  onPress={() => router.push(`/restaurant/${item.restaurant_id}`)}
                  style={styles.recCard}>
                  <View style={styles.recImageWrap}>
                    <Image
                      source={getFoodImageSource(item.image_key)}
                      style={styles.recImage}
                      resizeMode="cover"
                    />
                    <View style={styles.distanceBadge}>
                      <MaterialIcons name="near-me" size={13} color={Palette.brandPrimary} />
                      <Text style={styles.distanceBadgeText}>
                        {formatDistance(km)} • {eta} mnt
                      </Text>
                    </View>
                  </View>
                  <View style={styles.recBody}>
                    <View style={styles.recTitleRow}>
                      <Text style={styles.recTitle} numberOfLines={1}>
                        {item.nama}
                      </Text>
                      <View style={styles.ratingRow}>
                        <MaterialIcons name="star" size={14} color={Palette.accentAppetite} />
                        <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
                      </View>
                    </View>
                    <Text style={styles.recMeta} numberOfLines={1}>
                      {item.kategori} • {fee === 0 ? 'Gratis Ongkir' : `Ongkir ${formatRupiah(fee)}`}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Semua Restoran Sekitar (Vertical List) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Restoran Sekitar Anda</Text>
            <Text style={styles.sectionCount}>{filteredRestaurants.length} lokasi</Text>
          </View>

          <View style={styles.listCol}>
            {filteredRestaurants.map((item) => {
              const km = item.jarak_km ?? 1.0;
              const fee = calculateDeliveryFee(km);
              return (
                <Pressable
                  key={item.restaurant_id}
                  onPress={() => router.push(`/restaurant/${item.restaurant_id}`)}
                  style={styles.listCard}>
                  <Image
                    source={getFoodImageSource(item.image_key)}
                    style={styles.listThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.listInfo}>
                    <View style={styles.recTitleRow}>
                      <Text style={styles.listTitle} numberOfLines={1}>
                        {item.nama}
                      </Text>
                      <View style={styles.ratingRow}>
                        <MaterialIcons name="star" size={14} color={Palette.accentAppetite} />
                        <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
                      </View>
                    </View>
                    <Text style={styles.listSub} numberOfLines={1}>
                      {item.kategori} • {item.alamat}
                    </Text>
                    <View style={styles.listFooter}>
                      <View style={styles.statusRow}>
                        <View
                          style={[
                            styles.statusDot,
                            {
                              backgroundColor: item.is_open
                                ? Palette.brandSecondary
                                : Palette.statusError,
                            },
                          ]}
                        />
                        <Text
                          style={[
                            styles.statusLabel,
                            { color: item.is_open ? Palette.brandSecondary : Palette.statusError },
                          ]}>
                          {item.is_open ? 'Buka' : 'Tutup'}
                        </Text>
                      </View>
                      <Text style={styles.listDistance}>
                        {formatDistance(km)} •{' '}
                        {fee === 0 ? 'Gratis Ongkir' : `Ongkir ${formatRupiah(fee)}`}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Palette.bgCanvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
    backgroundColor: Palette.bgCanvas,
  },
  locationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locationIconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTextWrap: {
    flex: 1,
  },
  locationLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Palette.brandSecondary,
  },
  locationAddress: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  cartBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.accentAppetite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Palette.white,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 18,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Palette.textPrimary,
  },
  promoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.brandPrimary,
    borderRadius: Radius.lg,
    padding: 16,
  },
  promoLeft: {
    flex: 1,
    gap: 6,
  },
  promoTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  promoTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  promoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Palette.white,
    lineHeight: 22,
  },
  promoSubtitle: {
    fontSize: 12,
    color: Palette.brandTint,
  },
  promoImage: {
    width: 88,
    height: 88,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  catRow: {
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  catChipActive: {
    backgroundColor: Palette.brandPrimary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  catChipTextActive: {
    color: Palette.white,
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  sectionAction: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.brandSecondary,
  },
  sectionCount: {
    fontSize: 12,
    color: Palette.textSecondary,
  },
  recRow: {
    gap: 12,
  },
  recCard: {
    width: 228,
    backgroundColor: Palette.bgSurface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    overflow: 'hidden',
  },
  recImageWrap: {
    position: 'relative',
  },
  recImage: {
    width: '100%',
    height: 112,
  },
  distanceBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  distanceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  recBody: {
    padding: 12,
    gap: 4,
  },
  recTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recTitle: {
    flex: 1,
    fontSize: 14,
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
  recMeta: {
    fontSize: 12,
    color: Palette.textSecondary,
  },
  listCol: {
    gap: 12,
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
  },
  listThumb: {
    width: 78,
    height: 78,
    borderRadius: Radius.md,
  },
  listInfo: {
    flex: 1,
    gap: 4,
  },
  listTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  listSub: {
    fontSize: 12,
    color: Palette.textSecondary,
  },
  listFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  listDistance: {
    fontSize: 12,
    color: Palette.textSecondary,
    fontWeight: '500',
  },
});
