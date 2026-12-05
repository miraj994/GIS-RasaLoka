import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LeafletMap } from '@/components/LeafletMap';
import { CAMPUS_CENTER, Palette, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

const CATEGORIES = ['Nasi & Sunda', 'Mie & Bakso', 'Kopi & Minuman', 'Cemilan & Roti'];

export default function AdminRestaurantFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { restaurants, userLocation, refreshLocation, saveRestaurant } = useApp();

  const existing = useMemo(
    () => (id ? restaurants.find((r) => r.restaurant_id === id) : undefined),
    [id, restaurants]
  );

  const [nama, setNama] = useState(existing?.nama ?? '');
  const [kategori, setKategori] = useState(existing?.kategori ?? 'Nasi & Sunda');
  const [jamBuka, setJamBuka] = useState(existing?.jam_buka ?? '09:00 - 21:00');
  const [alamat, setAlamat] = useState(existing?.alamat ?? 'Jl. Karapitan, Lengkong, Bandung');
  const [pinCoords, setPinCoords] = useState({
    latitude: existing?.latitude ?? CAMPUS_CENTER.latitude,
    longitude: existing?.longitude ?? CAMPUS_CENTER.longitude,
  });

  const handleUseCurrentGps = async () => {
    await refreshLocation();
    setPinCoords(userLocation);
  };

  const handleSave = async () => {
    if (!nama.trim() || !alamat.trim()) {
      Alert.alert('Perhatian', 'Nama restoran dan alamat wajib diisi.');
      return;
    }

    await saveRestaurant({
      restaurant_id: existing?.restaurant_id,
      nama: nama.trim(),
      alamat: alamat.trim(),
      kategori,
      rating: existing?.rating ?? 4.7,
      jam_buka: jamBuka.trim() || '09:00 - 21:00',
      latitude: pinCoords.latitude,
      longitude: pinCoords.longitude,
      image_key: existing?.image_key ?? 'alas-daun',
      is_open: existing?.is_open ?? true,
    });

    Alert.alert('Tersimpan', 'Koordinat restoran berhasil disimpan ke database spasial.', [
      { text: 'OK', onPress: () => router.back() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={20} color={Palette.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {existing ? 'Edit Lokasi Restoran' : 'Tambah Restoran GIS'}
          </Text>
        </View>
        <View style={styles.pinBadge}>
          <Text style={styles.pinBadgeText}>Pin Spasial</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Interactive Map Pin Picker (220px) */}
        <View style={styles.mapBlock}>
          <View style={styles.mapWrap}>
            <LeafletMap
              center={pinCoords}
              zoom={15}
              interactivePicker
              onPickLocation={(coords) => setPinCoords(coords)}
            />
            <Pressable onPress={handleUseCurrentGps} style={styles.gpsBtn}>
              <MaterialIcons name="my-location" size={16} color={Palette.brandPrimary} />
              <Text style={styles.gpsBtnText}>Gunakan GPS Saat Ini</Text>
            </Pressable>
          </View>
          <Text style={styles.mapHint}>Ketuk titik mana saja pada peta untuk memindahkan pin restoran.</Text>

          {/* Read-Only Coordinates Preview */}
          <View style={styles.coordRow}>
            <View style={styles.coordBox}>
              <Text style={styles.coordLabel}>Lat</Text>
              <Text style={styles.coordVal}>{pinCoords.latitude.toFixed(6)}</Text>
            </View>
            <View style={styles.coordBox}>
              <Text style={styles.coordLabel}>Lng</Text>
              <Text style={styles.coordVal}>{pinCoords.longitude.toFixed(6)}</Text>
            </View>
          </View>
        </View>

        {/* Form Fields */}
        <View style={styles.field}>
          <Text style={styles.label}>Nama Restoran</Text>
          <TextInput
            value={nama}
            onChangeText={setNama}
            placeholder="Contoh: Warung Sunda Karapitan"
            placeholderTextColor={Palette.textSecondary}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Kategori Kuliner</Text>
          <View style={styles.catGrid}>
            {CATEGORIES.map((cat) => {
              const active = kategori === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setKategori(cat)}
                  style={[styles.catPill, active && styles.catPillActive]}>
                  <Text style={[styles.catText, active && styles.catTextActive]}>{cat}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Jam Operasional</Text>
          <TextInput
            value={jamBuka}
            onChangeText={setJamBuka}
            placeholder="09:00 - 21:00"
            placeholderTextColor={Palette.textSecondary}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Alamat Lengkap</Text>
          <TextInput
            value={alamat}
            onChangeText={setAlamat}
            placeholder="Jl. Karapitan No. 116, Lengkong, Bandung"
            placeholderTextColor={Palette.textSecondary}
            multiline
            style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable onPress={handleSave} style={styles.saveBtn}>
          <Text style={styles.saveText}>Simpan ke Database Spasial</Text>
        </Pressable>
      </View>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSand,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  headerTitle: { fontSize: 17, fontWeight: '700', color: Palette.textPrimary },
  pinBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  pinBadgeText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 92 },
  mapBlock: { gap: 8 },
  mapWrap: {
    height: 220,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    overflow: 'hidden',
    position: 'relative',
  },
  gpsBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    elevation: 4,
  },
  gpsBtnText: { fontSize: 11, fontWeight: '700', color: Palette.brandPrimary },
  mapHint: { fontSize: 11, color: Palette.textSecondary },
  coordRow: { flexDirection: 'row', gap: 10 },
  coordBox: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  coordLabel: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  coordVal: { fontSize: 12, fontWeight: '700', color: Palette.textPrimary },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  input: {
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: Palette.textPrimary,
  },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
  },
  catPillActive: { backgroundColor: Palette.brandPrimary },
  catText: { fontSize: 12, fontWeight: '600', color: Palette.textPrimary },
  catTextActive: { color: Palette.white },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Palette.bgSurface,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
    padding: 14,
  },
  saveBtn: {
    backgroundColor: Palette.brandPrimary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveText: { fontSize: 14, fontWeight: '700', color: Palette.white },
});
