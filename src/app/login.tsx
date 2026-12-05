import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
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
import type { UserRole } from '@/types/models';

const ROLE_OPTIONS: { key: UserRole; label: string }[] = [
  { key: 'customer', label: 'Pelanggan' },
  { key: 'admin', label: 'Admin / Mitra Resto' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { login, register, restaurants } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('mahasiswa@unla.ac.id');
  const [password, setPassword] = useState('kampus2026');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('customer');
  const [submitting, setSubmitting] = useState(false);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    if (mode === 'login') {
      if (role === 'admin') setEmail('admin@rasaloka.id');
      else setEmail('mahasiswa@unla.ac.id');
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const result =
        mode === 'login'
          ? await login(email, password, selectedRole)
          : await register(nama, email, password, selectedRole);

      if (!result.ok) {
        Alert.alert('Perhatian', result.error ?? 'Gagal memproses autentikasi.');
        return;
      }

      if (selectedRole === 'admin') {
        router.replace('/(admin)');
      } else {
        router.replace('/(customer)');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.main}>
            {/* Brand Header */}
            <View style={styles.brandHeader}>
              <View style={styles.logoBadge}>
                <MaterialIcons name="eco" size={26} color={Palette.brandPrimary} />
              </View>
              <Text style={styles.brandTitle}>RasaLoka</Text>
              <Text style={styles.brandSubtitle}>
                Kuliner Sekitar Kampus UNLA Berbasis Lokasi
              </Text>
            </View>

            {/* Editorial Food Hero Card */}
            <View style={styles.heroCard}>
              <Image
                source={getFoodImageSource('alas-daun')}
                style={styles.heroImage}
                resizeMode="cover"
              />
              <View style={styles.heroFooter}>
                <View style={styles.heroFooterLeft}>
                  <MaterialIcons name="location-on" size={16} color={Palette.brandPrimary} />
                  <Text style={styles.heroFooterText}>
                    {restaurants.length} Resto Aktif di Sekitar UNLA
                  </Text>
                </View>
                <View style={styles.distancePill}>
                  <Text style={styles.distancePillText}>0.5–5 km</Text>
                </View>
              </View>
            </View>

            {/* Segmented Auth Toggle */}
            <View style={styles.segmentedTrack}>
              <Pressable
                onPress={() => setMode('login')}
                style={[styles.segmentedBtn, mode === 'login' && styles.segmentedBtnActive]}>
                <Text
                  style={[
                    styles.segmentedLabel,
                    mode === 'login' && styles.segmentedLabelActive,
                  ]}>
                  Masuk
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('register')}
                style={[styles.segmentedBtn, mode === 'register' && styles.segmentedBtnActive]}>
                <Text
                  style={[
                    styles.segmentedLabel,
                    mode === 'register' && styles.segmentedLabelActive,
                  ]}>
                  Daftar
                </Text>
              </Pressable>
            </View>

            {/* Auth Form */}
            <View style={styles.form}>
              {mode === 'register' && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Nama Lengkap</Text>
                  <View style={styles.inputWrap}>
                    <MaterialIcons name="person" size={20} color={Palette.textSecondary} />
                    <TextInput
                      value={nama}
                      onChangeText={setNama}
                      placeholder="Nadia Kusuma"
                      placeholderTextColor={Palette.textSecondary}
                      style={styles.input}
                    />
                  </View>
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Email Kampus</Text>
                <View style={styles.inputWrap}>
                  <MaterialIcons name="mail-outline" size={20} color={Palette.textSecondary} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="nama@unla.ac.id"
                    placeholderTextColor={Palette.textSecondary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Kata Sandi</Text>
                <View style={styles.inputWrap}>
                  <MaterialIcons name="lock-outline" size={20} color={Palette.textSecondary} />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Masukkan kata sandi"
                    placeholderTextColor={Palette.textSecondary}
                    secureTextEntry={!showPassword}
                    style={styles.input}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={8}
                    accessibilityLabel="Lihat atau sembunyikan kata sandi">
                    <MaterialIcons
                      name={showPassword ? 'visibility-off' : 'visibility'}
                      size={20}
                      color={Palette.textSecondary}
                    />
                  </Pressable>
                </View>
              </View>

              {/* Role Selector Pills */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Peran Pengguna (Hak Akses)</Text>
                <View style={styles.roleRow}>
                  {ROLE_OPTIONS.map((item) => {
                    const active = selectedRole === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => handleSelectRole(item.key)}
                        style={[styles.rolePill, active && styles.rolePillActive]}>
                        <Text style={[styles.roleText, active && styles.roleTextActive]}>
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Primary CTA */}
              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.submitBtn,
                  pressed && { backgroundColor: Palette.brandSecondary },
                ]}>
                {submitting ? (
                  <ActivityIndicator color={Palette.white} />
                ) : (
                  <Text style={styles.submitLabel}>
                    {mode === 'login' ? 'Masuk ke Aplikasi' : 'Buat Akun Sekarang'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>

          {/* Bottom GPS Helper Note */}
          <View style={styles.gpsFooter}>
            <MaterialIcons name="my-location" size={18} color={Palette.brandPrimary} />
            <Text style={styles.gpsFooterText}>
              Aktifkan GPS di langkah berikutnya untuk menemukan kuliner sekitar kampus UNLA.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: Palette.bgCanvas,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 20,
  },
  main: {
    gap: 18,
  },
  brandHeader: {
    alignItems: 'center',
    gap: 6,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: Radius.lg,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: Palette.textPrimary,
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 12,
    color: Palette.textSecondary,
    textAlign: 'center',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    backgroundColor: Palette.bgSurface,
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: 136,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSand,
  },
  heroFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroFooterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  distancePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Palette.brandTint,
  },
  distancePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Palette.brandPrimary,
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  segmentedBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.full,
    alignItems: 'center',
  },
  segmentedBtnActive: {
    backgroundColor: Palette.brandPrimary,
  },
  segmentedLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  segmentedLabelActive: {
    color: Palette.white,
  },
  form: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Palette.bgSurface,
    borderWidth: 1,
    borderColor: Palette.borderSand,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 4,
    minHeight: 48,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: Palette.textPrimary,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  rolePill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.bgBeige,
    alignItems: 'center',
  },
  rolePillActive: {
    backgroundColor: Palette.brandPrimary,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.textPrimary,
  },
  roleTextActive: {
    color: Palette.white,
  },
  submitBtn: {
    marginTop: 4,
    backgroundColor: Palette.brandPrimary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.white,
  },
  gpsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.lg,
    backgroundColor: Palette.brandTint,
    borderWidth: 1,
    borderColor: Palette.borderSand,
  },
  gpsFooterText: {
    flex: 1,
    fontSize: 12,
    color: Palette.brandPrimary,
    lineHeight: 17,
  },
});
