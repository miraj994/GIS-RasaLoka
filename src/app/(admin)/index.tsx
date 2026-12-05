import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatDistance, formatRupiah } from '@/lib/gis';

const PERIODS = ['Hari Ini', '7 Hari', '30 Hari'] as const;

const CHART_BARS = [
  { day: 'Sen', pct: 42, peak: false },
  { day: 'Sel', pct: 58, peak: false },
  { day: 'Rab', pct: 50, peak: false },
  { day: 'Kam', pct: 66, peak: false },
  { day: 'Jum', pct: 95, peak: true },
  { day: 'Sab', pct: 80, peak: false },
  { day: 'Min', pct: 68, peak: false },
];

export default function AdminDashboardScreen() {
  const router = useRouter();
  const {
    restaurants,
    foods,
    orders,
    updateOrderStatus,
    logout,
    isUsingLiveSupabase,
  } = useApp();

  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Hari Ini');

  const stats = useMemo(() => {
    const openRestos = restaurants.filter((r) => r.is_open).length;
    const availFoods = foods.filter((f) => f.is_available).length;
    const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
    const revenue = validOrders.reduce((acc, o) => acc + o.total, 0);
    const avgKm =
      validOrders.length > 0
        ? validOrders.reduce((acc, o) => acc + o.jarak_km, 0) / validOrders.length
        : 1.2;
    const pending = orders.filter((o) => o.status === 'Menunggu Konfirmasi');
    return { openRestos, availFoods, totalOrders: validOrders.length, revenue, avgKm, pending };
  }, [restaurants, foods, orders]);

  const multiplier = period === 'Hari Ini' ? 1 : period === '7 Hari' ? 7 : 26;

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />

      {/* Top Compact Admin Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Panel Admin GIS</Text>
          <Text style={styles.headerSub}>Kawasan Kampus UNLA Bandung</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.postgisPill}>
            <View style={styles.greenDot} />
            <Text style={styles.postgisText}>
              {isUsingLiveSupabase ? 'PostGIS Aktif' : 'Demo Lokal'}
            </Text>
          </View>
          <Pressable
            onPress={handleLogout}
            style={styles.logoutBtn}
            accessibilityLabel="Keluar atau ganti akun">
            <MaterialIcons name="logout" size={18} color={Palette.textPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Period Segmented Pill */}
        <View style={styles.periodTrack}>
          {PERIODS.map((p) => {
            const active = period === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPeriod(p)}
                style={[styles.periodBtn, active && styles.periodBtnActive]}>
                <Text style={[styles.periodText, active && styles.periodTextActive]}>{p}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* 2x2 Bento KPI Grid */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>Restoran Aktif</Text>
              <MaterialIcons name="storefront" size={18} color={Palette.brandPrimary} />
            </View>
            <Text style={styles.kpiValue}>{restaurants.length} Lokasi</Text>
            <Text style={styles.kpiSubGreen}>{stats.openRestos} Buka • Terpetakan</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>Katalog Menu</Text>
              <MaterialIcons name="restaurant-menu" size={18} color={Palette.brandPrimary} />
            </View>
            <Text style={styles.kpiValue}>{foods.length} Item</Text>
            <Text style={styles.kpiSub}>{stats.availFoods} Tersedia</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>Total Transaksi</Text>
              <View style={styles.growthPill}>
                <Text style={styles.growthText}>+14%</Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>{stats.totalOrders * multiplier} Order</Text>
            <Text style={styles.kpiSub}>{period}</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>Pendapatan</Text>
              <MaterialIcons name="payments" size={18} color={Palette.accentAppetite} />
            </View>
            <Text style={styles.kpiValue} numberOfLines={1}>
              {formatRupiah(stats.revenue * multiplier)}
            </Text>
            <Text style={styles.kpiSub}>Rata jarak {stats.avgKm.toFixed(1)} km</Text>
          </View>
        </View>

        {/* 7-Day Order Volume Bar Chart */}
        <View style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <Text style={styles.chartTitle}>Tren Pesanan 7 Hari</Text>
            <Text style={styles.chartPeak}>Puncak: Jumat</Text>
          </View>

          <View style={styles.chartArea}>
            {CHART_BARS.map((bar) => (
              <View key={bar.day} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${bar.pct}%`,
                        backgroundColor: bar.peak
                          ? Palette.brandPrimary
                          : Palette.brandSecondary,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.barDay,
                    bar.peak && { color: Palette.brandPrimary, fontWeight: '700' },
                  ]}>
                  {bar.day}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Action Queue */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Perlu Tindakan Segera</Text>
            <View style={styles.pendingCountPill}>
              <Text style={styles.pendingCountText}>Baru ({stats.pending.length})</Text>
            </View>
          </View>

          {stats.pending.length === 0 ? (
            <View style={styles.emptyActionCard}>
              <Text style={styles.emptyActionText}>
                Semua pesanan baru sudah dikonfirmasi.
              </Text>
            </View>
          ) : (
            stats.pending.map((ord) => {
              const resto = restaurants.find((r) => r.restaurant_id === ord.restaurant_id);
              return (
                <View key={ord.order_id} style={styles.actionCard}>
                  <View style={styles.actionTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actionOrderCode}>
                        {ord.order_code} • {resto?.nama ?? 'Restoran'}
                      </Text>
                      <Text style={styles.actionMeta}>
                        {ord.items?.length ?? 1} Item • Jarak {formatDistance(ord.jarak_km)} •{' '}
                        {formatRupiah(ord.total)}
                      </Text>
                    </View>
                    <View style={styles.waitBadge}>
                      <Text style={styles.waitText}>Menunggu</Text>
                    </View>
                  </View>

                  <View style={styles.actionBtns}>
                    <Pressable
                      onPress={() => updateOrderStatus(ord.order_id, 'Sedang Disiapkan')}
                      style={styles.acceptBtn}>
                      <Text style={styles.acceptText}>Terima</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => updateOrderStatus(ord.order_id, 'Dibatalkan')}
                      style={styles.rejectBtn}>
                      <Text style={styles.rejectText}>Tolak</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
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
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  headerLeft: { flex: 1 },
  headerTitle: { fontSize: 19, fontWeight: '700', color: Palette.textPrimary },
  headerSub: { fontSize: 12, color: Palette.textSecondary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  postgisPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  greenDot: { width: 7, height: 7, borderRadius: Radius.full, backgroundColor: Palette.brandSecondary },
  postgisText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  logoutBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { padding: 16, gap: 18, paddingBottom: 28 },
  periodTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  periodBtn: { flex: 1, paddingVertical: 7, borderRadius: Radius.full, alignItems: 'center' },
  periodBtnActive: { backgroundColor: Palette.brandPrimary },
  periodText: { fontSize: 12, fontWeight: '600', color: Palette.textSecondary },
  periodTextActive: { color: Palette.white },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 5,
  },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  kpiValue: { fontSize: 18, fontWeight: '700', color: Palette.textPrimary },
  kpiSub: { fontSize: 11, color: Palette.textSecondary },
  kpiSubGreen: { fontSize: 11, fontWeight: '600', color: Palette.brandSecondary },
  growthPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  growthText: { fontSize: 10, fontWeight: '700', color: Palette.brandPrimary },
  chartCard: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 12,
  },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  chartTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  chartPeak: { fontSize: 11, fontWeight: '700', color: Palette.brandSecondary },
  chartArea: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 112 },
  barCol: { flex: 1, alignItems: 'center', gap: 6, height: '100%' },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
    paddingBottom: 4,
  },
  barFill: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barDay: { fontSize: 11, color: Palette.textSecondary },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  pendingCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.accentAppetite,
  },
  pendingCountText: { fontSize: 11, fontWeight: '700', color: Palette.white },
  emptyActionCard: {
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
  },
  emptyActionText: { fontSize: 12, color: Palette.textSecondary, textAlign: 'center' },
  actionCard: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 12,
  },
  actionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  actionOrderCode: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  actionMeta: { fontSize: 12, color: Palette.textSecondary, marginTop: 2 },
  waitBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  waitText: { fontSize: 11, fontWeight: '600', color: Palette.textPrimary },
  actionBtns: { flexDirection: 'row', gap: 10 },
  acceptBtn: {
    flex: 1,
    backgroundColor: Palette.brandPrimary,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  acceptText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  rejectBtn: {
    flex: 1,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.statusError,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  rejectText: { fontSize: 13, fontWeight: '700', color: Palette.statusError },
});
