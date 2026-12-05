import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LeafletMap } from '@/components/LeafletMap';
import { OfflineBanner } from '@/components/OfflineBanner';
import { getFoodImageSource } from '@/constants/assets';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  calculateDeliveryFee,
  calculateHaversineKm,
  formatDistance,
  formatRupiah,
} from '@/lib/gis';

const PAYMENT_METHODS = [
  { key: 'QRIS', label: 'QRIS', icon: 'qr-code-2' as const },
  { key: 'Tunai / COD', label: 'Tunai / COD', icon: 'payments' as const },
  { key: 'CampusPay', label: 'CampusPay', icon: 'account-balance-wallet' as const },
];

export default function CartScreen() {
  const router = useRouter();
  const {
    cart,
    cartSubtotal,
    cartRestaurant,
    deliveryPoint,
    setDeliveryPoint,
    updateCartQty,
    createOrder,
    isOnline,
  } = useApp();

  const [landmarkNote, setLandmarkNote] = useState('Gerbang Utama UNLA, Pos Satpam');
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [pickerVisible, setPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const deliveryDistanceKm = useMemo(() => {
    if (!cartRestaurant) return 0.8;
    return calculateHaversineKm(
      { latitude: cartRestaurant.latitude, longitude: cartRestaurant.longitude },
      { latitude: deliveryPoint.latitude, longitude: deliveryPoint.longitude }
    );
  }, [cartRestaurant, deliveryPoint]);

  const deliveryFee = calculateDeliveryFee(deliveryDistanceKm);
  const serviceFee = 2000;
  const grandTotal = cartSubtotal + deliveryFee + serviceFee;

  const handleCheckout = async () => {
    setSubmitting(true);
    try {
      const fullAddress = landmarkNote.trim()
        ? `${deliveryPoint.address} (${landmarkNote.trim()})`
        : deliveryPoint.address;

      const res = await createOrder({
        alamatPengiriman: fullAddress,
        deliveryLat: deliveryPoint.latitude,
        deliveryLng: deliveryPoint.longitude,
        jarakKm: deliveryDistanceKm,
        ongkir: deliveryFee,
        metodePembayaran: paymentMethod,
      });

      if (!res.ok || !res.order) {
        Alert.alert('Pemesanan Ditahan', res.error ?? 'Gagal membuat pesanan.');
        return;
      }

      router.replace({ pathname: '/invoice/[orderId]', params: { orderId: res.order.order_id } });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <OfflineBanner />

      {/* Top Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={20} color={Palette.textPrimary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Keranjang Pesanan</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {cartRestaurant ? cartRestaurant.nama : 'Belum ada restoran dipilih'}
          </Text>
        </View>
      </View>

      {cart.length === 0 ? (
        <View style={styles.emptyWrap}>
          <MaterialIcons name="shopping-bag" size={48} color={Palette.textSecondary} />
          <Text style={styles.emptyTitle}>Keranjang Masih Kosong</Text>
          <Text style={styles.emptyDesc}>
            Pilih restoran sekitar Kampus UNLA Bandung untuk mulai memesan makanan.
          </Text>
          <Pressable onPress={() => router.replace('/(customer)')} style={styles.emptyBtn}>
            <Text style={styles.emptyBtnText}>Jelajahi Restoran</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {/* GIS Delivery Address Card */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.cardTopLeft}>
                  <MaterialIcons name="location-on" size={18} color={Palette.brandPrimary} />
                  <Text style={styles.cardTitle}>Titik Pengantaran GIS</Text>
                </View>
                <Pressable onPress={() => setPickerVisible(true)}>
                  <Text style={styles.changeLink}>Ubah Titik Antar</Text>
                </Pressable>
              </View>

              <View style={styles.miniMapWrap}>
                <LeafletMap
                  center={deliveryPoint}
                  zoom={15}
                  markers={[
                    {
                      id: 'delivery-pin',
                      latitude: deliveryPoint.latitude,
                      longitude: deliveryPoint.longitude,
                      title: 'Titik Antar',
                      variant: 'customer',
                    },
                  ]}
                />
                <View style={styles.miniMapBadge}>
                  <Text style={styles.miniMapBadgeText}>
                    {formatDistance(deliveryDistanceKm)} dari resto
                  </Text>
                </View>
              </View>

              <Text style={styles.addrText}>{deliveryPoint.address}</Text>
              <TextInput
                value={landmarkNote}
                onChangeText={setLandmarkNote}
                placeholder="Detail patokan (mis. Gerbang Barat / Kos Lengkong)"
                placeholderTextColor={Palette.textSecondary}
                style={styles.landmarkInput}
              />
            </View>

            {/* Order Items */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Daftar Item</Text>
              {cart.map((item) => (
                <View key={item.food.food_id} style={styles.itemCard}>
                  <Image
                    source={getFoodImageSource(item.food.foto || cartRestaurant?.image_key)}
                    style={styles.itemImg}
                    resizeMode="cover"
                  />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.food.nama_makanan}
                    </Text>
                    <Text style={styles.itemNote} numberOfLines={1}>
                      {item.note || 'Porsi standar'}
                    </Text>
                    <View style={styles.itemFooter}>
                      <Text style={styles.itemPrice}>
                        {formatRupiah(item.food.harga * item.quantity)}
                      </Text>
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() => updateCartQty(item.food.food_id, -1)}
                          hitSlop={6}>
                          <MaterialIcons name="remove" size={15} color={Palette.textPrimary} />
                        </Pressable>
                        <Text style={styles.stepperVal}>{item.quantity}</Text>
                        <Pressable
                          onPress={() => updateCartQty(item.food.food_id, 1)}
                          hitSlop={6}>
                          <MaterialIcons name="add" size={15} color={Palette.textPrimary} />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {/* Cost Breakdown Card */}
            <View style={styles.summaryCard}>
              <Text style={styles.sectionTitle}>Ringkasan Biaya</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal Makanan</Text>
                <Text style={styles.summaryVal}>{formatRupiah(cartSubtotal)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Ongkos Kirim GIS ({formatDistance(deliveryDistanceKm)})
                </Text>
                <Text style={styles.summaryVal}>
                  {deliveryFee === 0 ? 'Gratis' : formatRupiah(deliveryFee)}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Biaya Layanan</Text>
                <Text style={styles.summaryVal}>{formatRupiah(serviceFee)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total Pembayaran</Text>
                <Text style={styles.totalVal}>{formatRupiah(grandTotal)}</Text>
              </View>
            </View>

            {/* Payment Method */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Metode Pembayaran (Simulasi)</Text>
              <View style={styles.payRow}>
                {PAYMENT_METHODS.map((pm) => {
                  const active = paymentMethod === pm.key;
                  return (
                    <Pressable
                      key={pm.key}
                      onPress={() => setPaymentMethod(pm.key)}
                      style={[styles.payCard, active && styles.payCardActive]}>
                      <MaterialIcons
                        name={pm.icon}
                        size={20}
                        color={active ? Palette.brandPrimary : Palette.textPrimary}
                      />
                      <Text style={[styles.payText, active && styles.payTextActive]}>
                        {pm.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Sticky Bottom CTA */}
          <View style={styles.checkoutWrap}>
            <Pressable
              onPress={handleCheckout}
              disabled={submitting || !isOnline}
              style={[
                styles.checkoutBtn,
                !isOnline && { backgroundColor: Palette.textSecondary },
              ]}>
              {submitting ? (
                <ActivityIndicator color={Palette.white} />
              ) : (
                <Text style={styles.checkoutText}>
                  {isOnline
                    ? `Pesan Sekarang • ${formatRupiah(grandTotal)}`
                    : 'Offline • Menunggu Koneksi'}
                </Text>
              )}
            </Pressable>
          </View>
        </>
      )}

      {/* Map Pin Picker Modal */}
      <Modal
        visible={pickerVisible}
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}>
        <SafeAreaView style={styles.pickerSafe}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Ketuk Peta untuk Ubah Titik Antar</Text>
            <Pressable onPress={() => setPickerVisible(false)} style={styles.pickerDoneBtn}>
              <Text style={styles.pickerDoneText}>Selesai</Text>
            </Pressable>
          </View>
          <LeafletMap
            center={deliveryPoint}
            zoom={15}
            interactivePicker
            onPickLocation={(coords) =>
              setDeliveryPoint({
                ...coords,
                address: `Titik Antar (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`,
              })
            }
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: Palette.textPrimary },
  headerSub: { fontSize: 12, color: Palette.textSecondary },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: Palette.textPrimary },
  emptyDesc: { fontSize: 13, color: Palette.textSecondary, textAlign: 'center' },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: Palette.brandPrimary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
  },
  emptyBtnText: { fontSize: 14, fontWeight: '700', color: Palette.white },
  scrollContent: { padding: 16, gap: 16, paddingBottom: 96 },
  card: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTopLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  changeLink: { fontSize: 12, fontWeight: '700', color: Palette.brandSecondary },
  miniMapWrap: {
    height: 112,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    overflow: 'hidden',
    position: 'relative',
  },
  miniMapBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  miniMapBadgeText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  addrText: { fontSize: 12, color: Palette.textPrimary, fontWeight: '500' },
  landmarkInput: {
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12,
    color: Palette.textPrimary,
  },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
  },
  itemImg: { width: 64, height: 64, borderRadius: Radius.md },
  itemInfo: { flex: 1, gap: 4 },
  itemName: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  itemNote: { fontSize: 12, color: Palette.textSecondary },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  itemPrice: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  stepperVal: { fontSize: 13, fontWeight: '700', color: Palette.textPrimary },
  summaryCard: {
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 10,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 12, color: Palette.textSecondary },
  summaryVal: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    paddingTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 15, fontWeight: '700', color: Palette.textPrimary },
  totalVal: { fontSize: 18, fontWeight: '700', color: Palette.brandPrimary },
  payRow: { flexDirection: 'row', gap: 8 },
  payCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: Radius.lg,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    gap: 4,
  },
  payCardActive: {
    backgroundColor: Palette.brandTint,
    borderColor: Palette.brandPrimary,
  },
  payText: { fontSize: 11, fontWeight: '600', color: Palette.textPrimary },
  payTextActive: { color: Palette.brandPrimary, fontWeight: '700' },
  checkoutWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Palette.bgSurface,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    padding: 14,
  },
  checkoutBtn: {
    backgroundColor: Palette.brandPrimary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  checkoutText: { fontSize: 14, fontWeight: '700', color: Palette.white },
  pickerSafe: { flex: 1, backgroundColor: Palette.bgCanvas },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  pickerTitle: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  pickerDoneBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandPrimary,
  },
  pickerDoneText: { fontSize: 12, fontWeight: '700', color: Palette.white },
});
