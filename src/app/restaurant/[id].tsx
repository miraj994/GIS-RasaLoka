import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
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

import { getFoodImageSource } from '@/constants/assets';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { estimateDeliveryMinutes, formatDistance, formatRupiah } from '@/lib/gis';
import type { FoodItem } from '@/types/models';

const MENU_TABS = ['Semua', 'Makanan', 'Minuman', 'Cemilan'] as const;

export default function RestaurantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { restaurants, foods, cart, cartCount, cartSubtotal, addToCart, updateCartQty } = useApp();

  const [selectedTab, setSelectedTab] = useState<(typeof MENU_TABS)[number]>('Semua');
  const [favorite, setFavorite] = useState(false);
  const [detailFood, setDetailFood] = useState<FoodItem | null>(null);
  const [noteInput, setNoteInput] = useState('');

  const restaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === id) ?? restaurants[0],
    [restaurants, id]
  );

  const menuItems = useMemo(() => {
    if (!restaurant) return [];
    return foods.filter((f) => {
      if (f.restaurant_id !== restaurant.restaurant_id) return false;
      if (selectedTab === 'Semua') return true;
      return f.kategori === selectedTab;
    });
  }, [foods, restaurant, selectedTab]);

  const getQtyInCart = (foodId: string) =>
    cart.find((c) => c.food.food_id === foodId)?.quantity ?? 0;

  if (!restaurant) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={styles.notFound}>Restoran tidak ditemukan.</Text>
      </SafeAreaView>
    );
  }

  const km = restaurant.jarak_km ?? 0.8;
  const eta = estimateDeliveryMinutes(km);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: cartCount > 0 ? 96 : 28 }}
        showsVerticalScrollIndicator={false}>
        {/* Hero Image Header */}
        <View style={styles.heroWrap}>
          <Image
            source={getFoodImageSource(restaurant.image_key)}
            style={styles.heroImg}
            resizeMode="cover"
          />
          <SafeAreaView edges={['top']} style={styles.heroTopActions}>
            <Pressable onPress={() => router.back()} style={styles.circleBtn}>
              <MaterialIcons name="arrow-back" size={20} color={Palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => setFavorite((f) => !f)}
              style={styles.circleBtn}>
              <MaterialIcons
                name={favorite ? 'favorite' : 'favorite-border'}
                size={20}
                color={favorite ? Palette.accentAppetite : Palette.textPrimary}
              />
            </Pressable>
          </SafeAreaView>
        </View>

        <View style={styles.bodyWrap}>
          {/* Overlapping Restaurant Info Card */}
          <View style={styles.infoCard}>
            <View style={styles.infoTopRow}>
              <View style={styles.infoText}>
                <Text style={styles.restoName}>{restaurant.nama}</Text>
                <Text style={styles.restoAddr}>{restaurant.alamat}</Text>
              </View>
              <View style={styles.ratingPill}>
                <MaterialIcons name="star" size={15} color={Palette.accentAppetite} />
                <Text style={styles.ratingVal}>{restaurant.rating.toFixed(1)}</Text>
              </View>
            </View>

            <View style={styles.infoDivider} />

            <View style={styles.infoMetaRow}>
              <View style={styles.distanceBadge}>
                <MaterialIcons name="near-me" size={14} color={Palette.brandPrimary} />
                <Text style={styles.distanceText}>
                  {formatDistance(km)} dari posisi Anda • {eta} mnt
                </Text>
              </View>
              <Text
                style={[
                  styles.openText,
                  { color: restaurant.is_open ? Palette.brandSecondary : Palette.statusError },
                ]}>
                {restaurant.is_open ? `Buka • ${restaurant.jam_buka}` : 'Sedang Tutup'}
              </Text>
            </View>
          </View>

          {/* Menu Category Tabs */}
          <View style={styles.tabRow}>
            {MENU_TABS.map((tab) => {
              const active = selectedTab === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setSelectedTab(tab)}
                  style={[styles.tabItem, active && styles.tabItemActive]}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Menu List */}
          <View style={styles.menuList}>
            {menuItems.map((food) => {
              const qty = getQtyInCart(food.food_id);
              return (
                <Pressable
                  key={food.food_id}
                  onPress={() => {
                    setDetailFood(food);
                    setNoteInput('');
                  }}
                  style={styles.menuCard}>
                  <Image
                    source={getFoodImageSource(food.foto || restaurant.image_key)}
                    style={styles.menuThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.menuInfo}>
                    <View style={styles.menuTop}>
                      <Text style={styles.menuName} numberOfLines={1}>
                        {food.nama_makanan}
                      </Text>
                      <Text style={styles.menuDesc} numberOfLines={2}>
                        {food.deskripsi}
                      </Text>
                    </View>
                    <View style={styles.menuBottom}>
                      <Text style={styles.menuPrice}>{formatRupiah(food.harga)}</Text>
                      {!food.is_available ? (
                        <View style={styles.soldOutBadge}>
                          <Text style={styles.soldOutText}>Habis</Text>
                        </View>
                      ) : qty > 0 ? (
                        <View style={styles.stepper}>
                          <Pressable
                            onPress={() => updateCartQty(food.food_id, -1)}
                            hitSlop={6}>
                            <MaterialIcons name="remove" size={16} color={Palette.white} />
                          </Pressable>
                          <Text style={styles.stepperVal}>{qty}</Text>
                          <Pressable
                            onPress={() => updateCartQty(food.food_id, 1)}
                            hitSlop={6}>
                            <MaterialIcons name="add" size={16} color={Palette.white} />
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => addToCart(food)}
                          style={styles.addBtn}>
                          <Text style={styles.addBtnText}>+ Tambah</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Floating Cart Bar */}
      {cartCount > 0 && (
        <View style={styles.cartBarWrap}>
          <Pressable onPress={() => router.push('/cart')} style={styles.cartBar}>
            <View style={styles.cartBarLeft}>
              <MaterialIcons name="shopping-bag" size={20} color={Palette.white} />
              <Text style={styles.cartBarSummary}>
                {cartCount} Item • {formatRupiah(cartSubtotal)}
              </Text>
            </View>
            <Text style={styles.cartBarAction}>Lihat Keranjang →</Text>
          </Pressable>
        </View>
      )}

      {/* Detail Food Modal */}
      <Modal
        visible={Boolean(detailFood)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailFood(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {detailFood && (
              <>
                <View style={styles.sheetHandle} />
                <Image
                  source={getFoodImageSource(detailFood.foto || restaurant.image_key)}
                  style={styles.modalImage}
                  resizeMode="cover"
                />
                <View style={styles.modalHeaderRow}>
                  <Text style={styles.modalTitle}>{detailFood.nama_makanan}</Text>
                  <Text style={styles.modalPrice}>{formatRupiah(detailFood.harga)}</Text>
                </View>
                <Text style={styles.modalDesc}>{detailFood.deskripsi}</Text>

                <Text style={styles.noteLabel}>Catatan Pesanan (Opsional)</Text>
                <TextInput
                  value={noteInput}
                  onChangeText={setNoteInput}
                  placeholder="Contoh: Sambal dipisah, sedikit es..."
                  placeholderTextColor={Palette.textSecondary}
                  style={styles.noteInput}
                />

                <View style={styles.modalBtns}>
                  <Pressable
                    onPress={() => setDetailFood(null)}
                    style={styles.modalCancelBtn}>
                    <Text style={styles.modalCancelText}>Tutup</Text>
                  </Pressable>
                  <Pressable
                    disabled={!detailFood.is_available}
                    onPress={() => {
                      addToCart(detailFood, noteInput.trim() || undefined);
                      setDetailFood(null);
                    }}
                    style={[
                      styles.modalAddBtn,
                      !detailFood.is_available && { opacity: 0.5 },
                    ]}>
                    <Text style={styles.modalAddText}>
                      {detailFood.is_available ? 'Tambah ke Keranjang' : 'Menu Habis'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  notFound: { padding: 24, fontSize: 16, color: Palette.textPrimary },
  heroWrap: { position: 'relative' },
  heroImg: { width: '100%', height: 196 },
  heroTopActions: {
    position: 'absolute',
    top: 8,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  bodyWrap: {
    paddingHorizontal: 16,
    marginTop: -24,
    gap: 18,
  },
  infoCard: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 10,
  },
  infoTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoText: { flex: 1, gap: 2 },
  restoName: {
    fontSize: 19,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  restoAddr: {
    fontSize: 12,
    color: Palette.textSecondary,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  ratingVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  infoDivider: {
    height: 1,
    backgroundColor: Palette.borderSand,
  },
  infoMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  openText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  tabItem: {
    flex: 1,
    paddingBottom: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: Palette.brandPrimary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  tabTextActive: {
    color: Palette.brandPrimary,
    fontWeight: '700',
  },
  menuList: { gap: 12 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
  },
  menuThumb: {
    width: 86,
    height: 86,
    borderRadius: Radius.md,
  },
  menuInfo: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 8,
  },
  menuTop: { gap: 3 },
  menuName: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  menuDesc: {
    fontSize: 12,
    color: Palette.textSecondary,
    lineHeight: 16,
  },
  menuBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.brandPrimary,
    backgroundColor: Palette.bgSurface,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: Palette.brandPrimary,
  },
  stepperVal: {
    fontSize: 13,
    fontWeight: '700',
    color: Palette.white,
  },
  soldOutBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  soldOutText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.statusError,
  },
  cartBarWrap: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
  },
  cartBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.brandPrimary,
    borderRadius: Radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
    elevation: 6,
  },
  cartBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cartBarSummary: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.white,
  },
  cartBarAction: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.white,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 35, 31, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Palette.bgSurface,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: 20,
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.borderSand,
    alignSelf: 'center',
  },
  modalImage: {
    width: '100%',
    height: 170,
    borderRadius: Radius.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: Palette.textPrimary,
  },
  modalPrice: {
    fontSize: 16,
    fontWeight: '700',
    color: Palette.brandPrimary,
  },
  modalDesc: {
    fontSize: 13,
    color: Palette.textSecondary,
    lineHeight: 19,
  },
  noteLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  noteInput: {
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Palette.textPrimary,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  modalAddBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: Palette.brandPrimary,
    alignItems: 'center',
  },
  modalAddText: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.white,
  },
});
