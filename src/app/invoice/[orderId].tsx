import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatDistance, formatRupiah } from '@/lib/gis';

export default function InvoiceScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const { orders, restaurants } = useApp();

  const order = useMemo(
    () => orders.find((o) => o.order_id === orderId) ?? orders[0],
    [orders, orderId]
  );

  const restaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === order?.restaurant_id),
    [restaurants, order?.restaurant_id]
  );

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={styles.notFound}>Invoice pesanan tidak ditemukan.</Text>
      </SafeAreaView>
    );
  }

  const invoiceNo = `INV-${order.order_code.replace('#', '')}`;
  const formattedDate = new Date(order.tanggal).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.replace('/(customer)')} style={styles.iconBtn}>
          <MaterialIcons name="close" size={20} color={Palette.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Bukti Pembayaran</Text>
        <View style={styles.paidPill}>
          <Text style={styles.paidPillText}>LUNAS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Confirmation Hero */}
        <View style={styles.successBanner}>
          <View style={styles.checkCircle}>
            <MaterialIcons name="check" size={28} color={Palette.white} />
          </View>
          <Text style={styles.successTitle}>Pembayaran Simulasi Berhasil</Text>
          <Text style={styles.successSub}>
            Pesanan Anda telah dicatat dengan status <Text style={styles.bold}>{order.status}</Text>.
          </Text>
        </View>

        {/* Editorial Invoice Card */}
        <View style={styles.invoiceCard}>
          <View style={styles.invoiceHeader}>
            <View>
              <Text style={styles.metaLabel}>Nomor Invoice</Text>
              <Text style={styles.invoiceCode}>{invoiceNo}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.metaLabel}>Metode Bayar</Text>
              <Text style={styles.methodVal}>{order.metode_pembayaran} (Simulasi)</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.metaLabel}>Waktu Transaksi</Text>
              <Text style={styles.infoVal}>{formattedDate}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.metaLabel}>Pelanggan</Text>
              <Text style={styles.infoVal}>{order.customer_name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.metaLabel}>Restoran Asal</Text>
              <Text style={styles.infoVal}>{restaurant?.nama ?? 'Mitra Kampus UNLA'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.metaLabel}>Alamat Antar ({formatDistance(order.jarak_km)})</Text>
              <Text style={styles.infoVal}>{order.alamat_pengiriman}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Items Breakdown */}
          <View style={styles.itemsSection}>
            <Text style={styles.sectionTitle}>Rincian Pesanan</Text>
            {(order.items ?? []).map((item) => (
              <View key={item.detail_id} style={styles.itemLine}>
                <Text style={styles.itemName}>
                  {item.jumlah}× {item.nama_makanan}
                </Text>
                <Text style={styles.itemPrice}>
                  {formatRupiah(item.harga * item.jumlah)}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.costBox}>
            <View style={styles.costLine}>
              <Text style={styles.costLabel}>Subtotal Makanan</Text>
              <Text style={styles.costVal}>{formatRupiah(order.subtotal)}</Text>
            </View>
            <View style={styles.costLine}>
              <Text style={styles.costLabel}>Ongkos Kirim GIS ({formatDistance(order.jarak_km)})</Text>
              <Text style={styles.costVal}>
                {order.ongkir === 0 ? 'Gratis' : formatRupiah(order.ongkir)}
              </Text>
            </View>
            <View style={styles.costLine}>
              <Text style={styles.costLabel}>Biaya Layanan</Text>
              <Text style={styles.costVal}>
                {formatRupiah(Math.max(0, order.total - order.subtotal - order.ongkir))}
              </Text>
            </View>
            <View style={styles.totalLine}>
              <Text style={styles.totalLabel}>Total Pembayaran</Text>
              <Text style={styles.totalVal}>{formatRupiah(order.total)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Action Buttons (User chooses when to open tracking) */}
      <View style={styles.footer}>
        <Pressable
          onPress={() => router.replace('/(customer)')}
          style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Beranda</Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace(`/tracking/${order.order_id}`)}
          style={styles.primaryBtn}>
          <MaterialIcons name="map" size={18} color={Palette.white} />
          <Text style={styles.primaryBtnText}>Lacak Pesanan</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  notFound: { padding: 24, fontSize: 15, color: Palette.textPrimary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Palette.textPrimary },
  paidPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  paidPillText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  scrollContent: { padding: 16, gap: 16, paddingBottom: 96 },
  successBanner: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 18,
  },
  checkCircle: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { fontSize: 17, fontWeight: '700', color: Palette.brandPrimary },
  successSub: { fontSize: 12, color: Palette.textSecondary, textAlign: 'center', lineHeight: 18 },
  bold: { fontWeight: '700', color: Palette.textPrimary },
  invoiceCard: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 14,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  metaLabel: { fontSize: 11, color: Palette.textSecondary },
  invoiceCode: { fontSize: 15, fontWeight: '700', color: Palette.textPrimary, marginTop: 2 },
  methodVal: { fontSize: 13, fontWeight: '700', color: Palette.brandPrimary, marginTop: 2 },
  divider: { height: 1, backgroundColor: Palette.borderSand },
  infoGrid: { gap: 10 },
  infoRow: { gap: 2 },
  infoVal: { fontSize: 13, fontWeight: '600', color: Palette.textPrimary },
  itemsSection: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: Palette.textPrimary },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 13, color: Palette.textPrimary },
  itemPrice: { fontSize: 13, fontWeight: '600', color: Palette.textPrimary },
  costBox: {
    backgroundColor: Palette.bgBeige,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    padding: 12,
    gap: 8,
  },
  costLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  costLabel: { fontSize: 12, color: Palette.textSecondary },
  costVal: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  totalLine: {
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  totalVal: { fontSize: 17, fontWeight: '700', color: Palette.brandPrimary },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: Palette.bgSurface,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    padding: 14,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  primaryBtn: {
    flex: 1.6,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: Palette.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700', color: Palette.white },
});
