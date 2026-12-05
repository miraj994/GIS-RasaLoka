import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/gis';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const { user, restaurants, orders, logout, isUsingLiveSupabase } = useApp();

  const avgDistance = useMemo(() => {
    if (restaurants.length === 0) return '0.9 km';
    const avg =
      restaurants.reduce((acc, r) => acc + (r.jarak_km ?? 1), 0) / restaurants.length;
    return `${avg.toFixed(1)} km`;
  }, [restaurants]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of restaurants) {
      counts.set(r.kategori, (counts.get(r.kategori) ?? 0) + 1);
    }
    const total = Math.max(1, restaurants.length);
    return Array.from(counts.entries())
      .map(([cat, count]) => ({
        cat,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [restaurants]);

  const latestOrder = orders[0];

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profil &amp; Spasial</Text>
        <Pressable onPress={handleLogout} style={styles.logoutBtn}>
          <MaterialIcons name="logout" size={16} color={Palette.statusError} />
          <Text style={styles.logoutText}>Keluar</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Identity Card */}
        <View style={styles.identityCard}>
          <View style={styles.avatar}>
            <MaterialIcons name="person" size={30} color={Palette.brandPrimary} />
          </View>
          <View style={styles.identityInfo}>
            <Text style={styles.userName}>{user?.nama ?? 'Mahasiswa UNLA'}</Text>
            <Text style={styles.userEmail}>{user?.email ?? 'mahasiswa@unla.ac.id'}</Text>
            <View style={styles.roleBadgeRow}>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>Pelanggan Kampus UNLA</Text>
              </View>
              <View style={styles.dbBadge}>
                <Text style={styles.dbBadgeText}>
                  {isUsingLiveSupabase ? 'PostGIS Live' : 'Seed Bandung'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Info Ganti Akun */}
        <View style={styles.accountNotice}>
          <MaterialIcons name="info-outline" size={17} color={Palette.brandPrimary} />
          <Text style={styles.accountNoticeText}>
            Untuk masuk sebagai Admin atau ganti akun, silakan tekan tombol Keluar terlebih dahulu.
          </Text>
        </View>

        {/* Mini-Dashboard Statistik Spasial Kampus */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Statistik Spasial Sekitar UNLA</Text>
            <Text style={styles.radiusText}>Radius 5 km</Text>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <MaterialIcons name="storefront" size={20} color={Palette.brandPrimary} />
              <Text style={styles.kpiVal}>{restaurants.length}</Text>
              <Text style={styles.kpiLabel}>Mitra Aktif</Text>
            </View>
            <View style={styles.kpiCard}>
              <MaterialIcons name="receipt-long" size={20} color={Palette.accentAppetite} />
              <Text style={styles.kpiVal}>{orders.length}</Text>
              <Text style={styles.kpiLabel}>Transaksi</Text>
            </View>
            <View style={styles.kpiCard}>
              <MaterialIcons name="near-me" size={20} color={Palette.brandSecondary} />
              <Text style={styles.kpiVal}>{avgDistance}</Text>
              <Text style={styles.kpiLabel}>Rata Jarak</Text>
            </View>
          </View>

          {/* Category Distribution Card */}
          <View style={styles.distCard}>
            <View style={styles.distHeader}>
              <Text style={styles.distTitle}>Sebaran Kategori Terdekat</Text>
              <MaterialIcons name="trending-up" size={18} color={Palette.brandPrimary} />
            </View>
            {categoryBreakdown.map((item, idx) => (
              <View key={item.cat} style={styles.distRow}>
                <Text style={styles.distCat} numberOfLines={1}>
                  {item.cat}
                </Text>
                <View style={styles.distTrack}>
                  <View
                    style={[
                      styles.distFill,
                      {
                        width: `${item.pct}%`,
                        backgroundColor:
                          idx === 0
                            ? Palette.brandPrimary
                            : idx === 1
                            ? Palette.brandSecondary
                            : Palette.accentAppetite,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.distPct}>{item.pct}%</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Recent Order History */}
        {latestOrder && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Riwayat Pesanan Terbaru</Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/invoice/[orderId]',
                  params: { orderId: latestOrder.order_id },
                })
              }
              style={styles.recentCard}>
              <View style={styles.recentInfo}>
                <Text style={styles.recentTitle}>{latestOrder.order_code}</Text>
                <Text style={styles.recentSub}>
                  {latestOrder.items?.length ?? 1} Item • {formatRupiah(latestOrder.total)}
                </Text>
              </View>
              <View style={styles.recentBadge}>
                <Text style={styles.recentBadgeText}>{latestOrder.status}</Text>
              </View>
            </Pressable>
          </View>
        )}

        {/* Full-Width Logout CTA */}
        <Pressable onPress={handleLogout} style={styles.logoutFullBtn}>
          <MaterialIcons name="logout" size={18} color={Palette.statusError} />
          <Text style={styles.logoutFullText}>Keluar dari Akun</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: Palette.textPrimary },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#FBEAE8',
  },
  logoutText: { fontSize: 12, fontWeight: '700', color: Palette.statusError },
  scrollContent: { padding: 16, gap: 18, paddingBottom: 28 },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityInfo: { flex: 1, gap: 4 },
  userName: { fontSize: 17, fontWeight: '700', color: Palette.textPrimary },
  userEmail: { fontSize: 12, color: Palette.textSecondary },
  roleBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  roleBadgeText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  dbBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  dbBadgeText: { fontSize: 11, fontWeight: '600', color: Palette.textPrimary },
  accountNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  accountNoticeText: {
    flex: 1,
    fontSize: 12,
    color: Palette.brandPrimary,
    lineHeight: 17,
  },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  radiusText: { fontSize: 11, fontWeight: '700', color: Palette.brandSecondary },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
    gap: 4,
  },
  kpiVal: { fontSize: 19, fontWeight: '700', color: Palette.textPrimary },
  kpiLabel: { fontSize: 11, color: Palette.textSecondary },
  distCard: {
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  distHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  distTitle: { fontSize: 13, fontWeight: '700', color: Palette.textPrimary },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  distCat: { width: 96, fontSize: 12, color: Palette.textPrimary },
  distTrack: {
    flex: 1,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    overflow: 'hidden',
  },
  distFill: { height: '100%', borderRadius: Radius.full },
  distPct: { width: 34, textAlign: 'right', fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  recentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
  },
  recentInfo: { flex: 1, gap: 2 },
  recentTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  recentSub: { fontSize: 12, color: Palette.textSecondary },
  recentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  recentBadgeText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  logoutFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.statusError,
  },
  logoutFullText: { fontSize: 14, fontWeight: '700', color: Palette.statusError },
});
