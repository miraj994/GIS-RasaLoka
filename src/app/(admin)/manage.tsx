import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { getFoodImageSource } from '@/constants/assets';
import { Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/gis';

export default function AdminManageScreen() {
  const router = useRouter();
  const {
    restaurants,
    foods,
    toggleRestaurantOpen,
    toggleFoodAvailable,
    saveFood,
  } = useApp();

  const [tab, setTab] = useState<'restaurants' | 'foods'>('foods');
  const [search, setSearch] = useState('');
  const [restoFilterId, setRestoFilterId] = useState<string>('all');

  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [menuName, setMenuName] = useState('');
  const [menuPrice, setMenuPrice] = useState('22000');
  const [menuDesc, setMenuDesc] = useState('');
  const [menuCategory, setMenuCategory] = useState('Makanan');
  const [menuRestoId, setMenuRestoId] = useState(restaurants[0]?.restaurant_id ?? '');

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter(
      (r) =>
        !q ||
        r.nama.toLowerCase().includes(q) ||
        r.alamat.toLowerCase().includes(q) ||
        r.kategori.toLowerCase().includes(q)
    );
  }, [restaurants, search]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((f) => {
      const matchResto = restoFilterId === 'all' || f.restaurant_id === restoFilterId;
      if (!matchResto) return false;
      if (!q) return true;
      return f.nama_makanan.toLowerCase().includes(q) || f.kategori.toLowerCase().includes(q);
    });
  }, [foods, restoFilterId, search]);

  const handleCreateMenu = async () => {
    const parsedPrice = Number(menuPrice);
    if (!menuName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      Alert.alert('Perhatian', 'Nama makanan dan harga valid wajib diisi.');
      return;
    }
    const targetResto = restaurants.find((r) => r.restaurant_id === menuRestoId) ?? restaurants[0];
    await saveFood({
      restaurant_id: targetResto.restaurant_id,
      nama_makanan: menuName.trim(),
      harga: parsedPrice,
      foto: targetResto.image_key,
      deskripsi: menuDesc.trim() || 'Menu pilihan segar sekitar Kampus UNLA.',
      kategori: menuCategory,
      is_available: true,
    });
    setMenuName('');
    setMenuDesc('');
    setMenuModalOpen(false);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <OfflineBanner />

      {/* Top Segmented Switch & + Tambah */}
      <View style={styles.header}>
        <View style={styles.segTrack}>
          <Pressable
            onPress={() => setTab('restaurants')}
            style={[styles.segBtn, tab === 'restaurants' && styles.segBtnActive]}>
            <Text style={[styles.segText, tab === 'restaurants' && styles.segTextActive]}>
              Restoran ({restaurants.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('foods')}
            style={[styles.segBtn, tab === 'foods' && styles.segBtnActive]}>
            <Text style={[styles.segText, tab === 'foods' && styles.segTextActive]}>
              Menu ({foods.length})
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => {
            if (tab === 'restaurants') {
              router.push('/admin/restaurant-form');
            } else {
              setMenuRestoId(restaurants[0]?.restaurant_id ?? '');
              setMenuModalOpen(true);
            }
          }}
          style={styles.addPill}>
          <MaterialIcons name="add" size={16} color={Palette.white} />
          <Text style={styles.addPillText}>Tambah</Text>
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
            placeholder={
              tab === 'restaurants'
                ? 'Cari restoran atau alamat...'
                : 'Cari nama menu makanan...'
            }
            placeholderTextColor={Palette.textSecondary}
            style={styles.searchInput}
          />
        </View>

        {tab === 'foods' && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}>
            <Pressable
              onPress={() => setRestoFilterId('all')}
              style={[styles.filterChip, restoFilterId === 'all' && styles.filterChipActive]}>
              <Text
                style={[
                  styles.filterChipText,
                  restoFilterId === 'all' && styles.filterChipTextActive,
                ]}>
                Semua Resto
              </Text>
            </Pressable>
            {restaurants.map((r) => {
              const active = restoFilterId === r.restaurant_id;
              return (
                <Pressable
                  key={r.restaurant_id}
                  onPress={() => setRestoFilterId(r.restaurant_id)}
                  style={[styles.filterChip, active && styles.filterChipActive]}>
                  <Text
                    style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {r.nama.split(' ').slice(0, 2).join(' ')}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {tab === 'restaurants' ? (
          <View style={styles.listCol}>
            {filteredRestaurants.map((r) => (
              <View key={r.restaurant_id} style={styles.card}>
                <Image
                  source={getFoodImageSource(r.image_key)}
                  style={styles.thumb}
                  resizeMode="cover"
                />
                <View style={styles.cardBody}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {r.nama}
                    </Text>
                    <Pressable
                      onPress={() => router.push(`/admin/restaurant-form?id=${r.restaurant_id}`)}
                      hitSlop={6}>
                      <MaterialIcons name="edit-location-alt" size={19} color={Palette.brandPrimary} />
                    </Pressable>
                  </View>
                  <View style={styles.coordTag}>
                    <Text style={styles.coordTagText}>
                      {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)}
                    </Text>
                  </View>
                  <View style={styles.cardBottomRow}>
                    <Text style={styles.metaText}>{r.kategori}</Text>
                    <View style={styles.switchWrap}>
                      <Text
                        style={[
                          styles.switchLabel,
                          { color: r.is_open ? Palette.brandSecondary : Palette.statusError },
                        ]}>
                        {r.is_open ? 'Buka' : 'Tutup'}
                      </Text>
                      <Switch
                        value={r.is_open}
                        onValueChange={() => toggleRestaurantOpen(r.restaurant_id)}
                        trackColor={{ false: Palette.borderSand, true: Palette.brandTint }}
                        thumbColor={r.is_open ? Palette.brandPrimary : Palette.textSecondary}
                      />
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.listCol}>
            {filteredFoods.map((f) => {
              const resto = restaurants.find((r) => r.restaurant_id === f.restaurant_id);
              return (
                <View key={f.food_id} style={styles.card}>
                  <Image
                    source={getFoodImageSource(f.foto || resto?.image_key)}
                    style={styles.thumb}
                    resizeMode="cover"
                  />
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {f.nama_makanan}
                    </Text>
                    <View style={styles.coordTag}>
                      <Text style={styles.coordTagText} numberOfLines={1}>
                        {resto?.nama ?? 'Restoran'}
                      </Text>
                    </View>
                    <View style={styles.cardBottomRow}>
                      <Text style={styles.priceText}>{formatRupiah(f.harga)}</Text>
                      <Pressable
                        onPress={() => toggleFoodAvailable(f.food_id)}
                        style={[
                          styles.availPill,
                          !f.is_available && styles.availPillOff,
                        ]}>
                        <View
                          style={[
                            styles.availDot,
                            {
                              backgroundColor: f.is_available
                                ? Palette.brandSecondary
                                : Palette.statusError,
                            },
                          ]}
                        />
                        <Text
                          style={[
                            styles.availText,
                            {
                              color: f.is_available
                                ? Palette.brandPrimary
                                : Palette.statusError,
                            },
                          ]}>
                          {f.is_available ? 'Tersedia' : 'Habis'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Modal Tambah Menu Makanan */}
      <Modal
        visible={menuModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Tambah Menu Makanan Baru</Text>

            <Text style={styles.fieldLabel}>Pilih Restoran</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {restaurants.map((r) => {
                const active = menuRestoId === r.restaurant_id;
                return (
                  <Pressable
                    key={r.restaurant_id}
                    onPress={() => setMenuRestoId(r.restaurant_id)}
                    style={[styles.filterChip, active && styles.filterChipActive]}>
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {r.nama.split(' ').slice(0, 2).join(' ')}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.fieldLabel}>Nama Makanan</Text>
            <TextInput
              value={menuName}
              onChangeText={setMenuName}
              placeholder="Contoh: Nasi Bakar Ayam Kemangi"
              placeholderTextColor={Palette.textSecondary}
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>Harga (Rp)</Text>
            <TextInput
              value={menuPrice}
              onChangeText={setMenuPrice}
              keyboardType="numeric"
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>Kategori</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {['Makanan', 'Minuman', 'Cemilan'].map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setMenuCategory(cat)}
                  style={[styles.filterChip, menuCategory === cat && styles.filterChipActive]}>
                  <Text
                    style={[
                      styles.filterChipText,
                      menuCategory === cat && styles.filterChipTextActive,
                    ]}>
                    {cat}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Deskripsi Singkat</Text>
            <TextInput
              value={menuDesc}
              onChangeText={setMenuDesc}
              placeholder="Deskripsi porsi dan rasa..."
              placeholderTextColor={Palette.textSecondary}
              style={styles.modalInput}
            />

            <View style={styles.modalBtns}>
              <Pressable onPress={() => setMenuModalOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </Pressable>
              <Pressable onPress={handleCreateMenu} style={styles.saveBtn}>
                <Text style={styles.saveBtnText}>Simpan Menu</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.bgCanvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  segTrack: {
    flex: 1,
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: Radius.full, alignItems: 'center' },
  segBtnActive: { backgroundColor: Palette.brandPrimary },
  segText: { fontSize: 12, fontWeight: '600', color: Palette.textSecondary },
  segTextActive: { color: Palette.white },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandPrimary,
  },
  addPillText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 28 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 13, color: Palette.textPrimary },
  filterRow: { gap: 8 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  filterChipActive: { backgroundColor: Palette.brandPrimary },
  filterChipText: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  filterChipTextActive: { color: Palette.white },
  listCol: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: Radius.lg,
    padding: 12,
  },
  thumb: { width: 64, height: 64, borderRadius: Radius.md },
  cardBody: { flex: 1, gap: 5 },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  coordTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    backgroundColor: Palette.bgBeige,
  },
  coordTagText: { fontSize: 11, color: Palette.textSecondary, fontWeight: '600' },
  cardBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontSize: 12, color: Palette.textSecondary },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  switchLabel: { fontSize: 11, fontWeight: '700' },
  priceText: { fontSize: 14, fontWeight: '700', color: Palette.textPrimary },
  availPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  availPillOff: { backgroundColor: Palette.bgBeige },
  availDot: { width: 7, height: 7, borderRadius: Radius.full },
  availText: { fontSize: 11, fontWeight: '700' },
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
    gap: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.borderSand,
    alignSelf: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: Palette.textPrimary },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  modalInput: {
    backgroundColor: Palette.bgCanvas,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Palette.textPrimary,
  },
  modalBtns: { flexDirection: 'row', gap: 10, paddingTop: 6 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '600', color: Palette.textPrimary },
  saveBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Palette.brandPrimary,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
});
