import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatDistance, formatRupiah } from '@/lib/gis';
import type { Order, OrderStatus } from '@/types/models';

const STATUS_TABS: { label: string; status: OrderStatus }[] = [
  { label: 'Baru', status: 'Menunggu Konfirmasi' },
  { label: 'Disiapkan', status: 'Sedang Disiapkan' },
  { label: 'Diantar', status: 'Dalam Pengantaran' },
  { label: 'Selesai', status: 'Selesai' },
];

export default function AdminOrdersScreen() {
  const router = useRouter();
  const { orders, restaurants, couriers, updateOrderStatus, assignCourier } = useApp();

  const [activeStatus, setActiveStatus] = useState<OrderStatus>('Menunggu Konfirmasi');
  const [assignTargetOrder, setAssignTargetOrder] = useState<Order | null>(null);

  const countByStatus = useMemo(() => {
    const map = new Map<OrderStatus, number>();
    for (const o of orders) {
      map.set(o.status, (map.get(o.status) ?? 0) + 1);
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(
    () => orders.filter((o) => o.status === activeStatus),
    [orders, activeStatus]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Kelola Pesanan</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}>
          {STATUS_TABS.map((t) => {
            const active = activeStatus === t.status;
            const cnt = countByStatus.get(t.status) ?? 0;
            return (
              <Pressable
                key={t.status}
                onPress={() => setActiveStatus(t.status)}
                style={[styles.tabPill, active && styles.tabPillActive]}>
                {t.status === 'Menunggu Konfirmasi' && cnt > 0 && !active && (
                  <View style={styles.notifDot} />
                )}
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label} ({cnt})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {filteredOrders.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Belum ada pesanan pada status &ldquo;{activeStatus}&rdquo;.</Text>
          </View>
        ) : (
          filteredOrders.map((ord) => {
            const resto = restaurants.find((r) => r.restaurant_id === ord.restaurant_id);
            const courier = couriers.find((c) => c.courier_id === ord.courier_id);
            const itemsSummary =
              ord.items?.map((i) => `${i.jumlah}x ${i.nama_makanan}`).join(', ') ??
              'Paket Makanan';

            return (
              <View key={ord.order_id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.orderCode}>
                    {ord.order_code} • {ord.customer_name}
                  </Text>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{ord.status}</Text>
                  </View>
                </View>

                <View style={styles.routePill}>
                  <MaterialIcons name="near-me" size={15} color={Palette.brandPrimary} />
                  <Text style={styles.routeText} numberOfLines={1}>
                    {resto?.nama ?? 'Restoran'} → {ord.alamat_pengiriman} •{' '}
                    {formatDistance(ord.jarak_km)}
                  </Text>
                </View>

                <View style={styles.itemRow}>
                  <Text style={styles.itemsText} numberOfLines={1}>
                    {itemsSummary}
                  </Text>
                  <Text style={styles.totalText}>
                    {formatRupiah(ord.total)} • {ord.metode_pembayaran}
                  </Text>
                </View>

                {ord.status === 'Menunggu Konfirmasi' && (
                  <View style={styles.btnRow}>
                    <Pressable
                      onPress={() => updateOrderStatus(ord.order_id, 'Sedang Disiapkan')}
                      style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Terima &amp; Siapkan</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => updateOrderStatus(ord.order_id, 'Dibatalkan')}
                      style={styles.rejectBtn}>
                      <Text style={styles.rejectBtnText}>Tolak</Text>
                    </Pressable>
                  </View>
                )}

                {ord.status === 'Sedang Disiapkan' && (
                  <Pressable
                    onPress={() => setAssignTargetOrder(ord)}
                    style={styles.primaryBtn}>
                    <Text style={styles.primaryBtnText}>Tugaskan Kurir &amp; Kirim</Text>
                  </Pressable>
                )}

                {ord.status === 'Dalam Pengantaran' && (
                  <View style={styles.btnRow}>
                    <Pressable
                      onPress={() => router.push(`/tracking/${ord.order_id}`)}
                      style={styles.tintBtn}>
                      <MaterialIcons name="map" size={16} color={Palette.brandPrimary} />
                      <Text style={styles.tintBtnText}>
                        Pantau Kurir ({courier?.nama.split(' ')[0] ?? 'Raka'})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => updateOrderStatus(ord.order_id, 'Selesai')}
                      style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Tandai Selesai</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Bottom Sheet Modal: Pilih Kurir Pengantar */}
      <Modal
        visible={Boolean(assignTargetOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setAssignTargetOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Pilih Kurir Pengantar</Text>
              <Text style={styles.sheetAvail}>
                {couriers.filter((c) => c.is_available).length} Tersedia
              </Text>
            </View>

            <View style={{ gap: 8 }}>
              {couriers.map((c) => (
                <View key={c.courier_id} style={styles.courierRow}>
                  <View style={styles.courierLeft}>
                    <View style={styles.courierAvatar}>
                      <MaterialIcons name="two-wheeler" size={20} color={Palette.brandPrimary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courierName}>{c.nama}</Text>
                      <Text style={styles.courierMeta}>
                        {c.plat_nomor} • {c.is_available ? 'Tersedia' : 'Sibuk'}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={async () => {
                      if (!assignTargetOrder) return;
                      await assignCourier(assignTargetOrder.order_id, c.courier_id);
                      setAssignTargetOrder(null);
                      setActiveStatus('Dalam Pengantaran');
                    }}
                    style={[
                      styles.pickCourierBtn,
                      !c.is_available && { backgroundColor: Palette.bgBeige },
                    ]}>
                    <Text
                      style={[
                        styles.pickCourierText,
                        !c.is_available && { color: Palette.textPrimary },
                      ]}>
                      {c.is_available ? 'Pilih Kurir' : 'Tugaskan'}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>

            <Pressable onPress={() => setAssignTargetOrder(null)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>Tutup</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
    gap: 12,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: Palette.textPrimary },
  tabsRow: { gap: 8 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  tabPillActive: { backgroundColor: Palette.brandPrimary },
  notifDot: { width: 7, height: 7, borderRadius: Radius.full, backgroundColor: Palette.accentAppetite },
  tabText: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  tabTextActive: { color: Palette.white },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 28 },
  emptyBox: {
    backgroundColor: Palette.bgBeige,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: Palette.textSecondary },
  card: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderCode: { flex: 1, fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  statusText: { fontSize: 11, fontWeight: '700', color: Palette.textPrimary },
  routePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.brandTint,
  },
  routeText: { flex: 1, fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  itemsText: { flex: 1, fontSize: 12, color: Palette.textSecondary },
  totalText: { fontSize: 13, fontWeight: '700', color: Palette.textPrimary },
  btnRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    backgroundColor: Palette.brandPrimary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  rejectBtn: {
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.statusError,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rejectBtnText: { fontSize: 12, fontWeight: '700', color: Palette.statusError },
  tintBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.brandTint,
    borderRadius: 12,
    paddingVertical: 11,
  },
  tintBtnText: { fontSize: 12, fontWeight: '700', color: Palette.brandPrimary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 35, 31, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.bgSurface,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: 20,
    gap: 14,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.borderSand,
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: Palette.textPrimary },
  sheetAvail: { fontSize: 12, fontWeight: '700', color: Palette.brandSecondary },
  courierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.bgCanvas,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 10,
  },
  courierLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  courierAvatar: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courierName: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  courierMeta: { fontSize: 11, color: Palette.textSecondary },
  pickCourierBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Palette.brandPrimary,
  },
  pickCourierText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  closeBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
  },
  closeBtnText: { fontSize: 13, fontWeight: '600', color: Palette.textPrimary },
});
