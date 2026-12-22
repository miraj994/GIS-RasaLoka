import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatDistance, formatRupiah } from '@/lib/gis';
import type { OrderStatus } from '@/types/models';

function statusBadgeStyle(status: OrderStatus) {
  switch (status) {
    case 'Dalam Pengantaran':
      return { bg: Palette.brandTint, text: Palette.brandPrimary };
    case 'Sedang Disiapkan':
    case 'Menunggu Konfirmasi':
      return { bg: '#FDF3E1', text: '#8C5B12' };
    case 'Selesai':
      return { bg: Palette.bgBeige, text: Palette.brandSecondary };
    case 'Dibatalkan':
      return { bg: '#FBEAE8', text: Palette.statusError };
  }
}

export default function CustomerOrdersScreen() {
  const router = useRouter();
  const { orders, restaurants, couriers, refreshData } = useApp();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshData();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />
      <View style={styles.header}>
        <Text style={styles.title}>Pesanan Saya</Text>
        <Text style={styles.subtitle}>Status tersinkron real-time dengan Panel Web Admin</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={Palette.brandPrimary}
          />
        }>
        {orders.map((order) => {
          const resto = restaurants.find((r) => r.restaurant_id === order.restaurant_id);
          const assignedCourier = order.courier_id
            ? couriers.find((c) => c.courier_id === order.courier_id)
            : null;
          const badge = statusBadgeStyle(order.status);
          return (
            <View key={order.order_id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.orderCode}>{order.order_code}</Text>
                <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.badgeText, { color: badge.text }]}>{order.status}</Text>
                </View>
              </View>

              <Text style={styles.restoName}>{resto?.nama ?? 'Restoran Bandung'}</Text>
              <View style={styles.routePill}>
                <MaterialIcons name="near-me" size={14} color={Palette.brandPrimary} />
                <Text style={styles.routeText} numberOfLines={1}>
                  {formatDistance(order.jarak_km)} • {order.alamat_pengiriman}
                </Text>
              </View>
              <Text style={styles.courierLine}>
                {assignedCourier
                  ? `Kurir: ${assignedCourier.nama} (${assignedCourier.plat_nomor})`
                  : order.status === 'Dibatalkan'
                  ? 'Pesanan dibatalkan oleh Admin'
                  : 'Menunggu konfirmasi & penugasan kurir oleh Admin'}
              </Text>

              <View style={styles.cardBottom}>
                <Text style={styles.totalText}>
                  {order.items?.length ?? 1} Item • {formatRupiah(order.total)}
                </Text>
                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/invoice/[orderId]', params: { orderId: order.order_id } })
                    }
                    style={styles.invoiceBtn}>
                    <MaterialIcons name="receipt" size={15} color={Palette.brandPrimary} />
                    <Text style={styles.invoiceBtnText}>Invoice</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push(`/tracking/${order.order_id}`)}
                    style={styles.trackBtn}>
                    <MaterialIcons name="map" size={15} color={Palette.white} />
                    <Text style={styles.trackBtnText}>Lacak</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
    gap: 2,
  },
  title: { fontSize: 20, fontWeight: '700', color: Palette.textPrimary },
  subtitle: { fontSize: 12, color: Palette.textSecondary },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 28 },
  card: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderCode: { fontSize: 13, fontWeight: '700', color: Palette.textSecondary },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  restoName: { fontSize: 16, fontWeight: '700', color: Palette.textPrimary },
  routePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.brandTint,
  },
  routeText: { flex: 1, fontSize: 12, fontWeight: '600', color: Palette.brandPrimary },
  courierLine: { fontSize: 11, color: Palette.textSecondary, fontWeight: '500' },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    paddingTop: 10,
    gap: 8,
  },
  totalText: { fontSize: 13, fontWeight: '700', color: Palette.textPrimary },
  actionsRow: { flexDirection: 'row', gap: 8 },
  invoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  invoiceBtnText: { fontSize: 12, fontWeight: '700', color: Palette.brandPrimary },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandPrimary,
  },
  trackBtnText: { fontSize: 12, fontWeight: '700', color: Palette.white },
});
