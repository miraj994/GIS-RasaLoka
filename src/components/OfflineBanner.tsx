import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Palette } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

export function OfflineBanner() {
  const { isOnline, isUsingLiveSupabase } = useApp();

  if (isOnline && isUsingLiveSupabase) return null;

  if (!isOnline) {
    return (
      <View style={styles.offlineBanner}>
        <MaterialIcons name="wifi-off" size={16} color={Palette.white} />
        <Text style={styles.offlineText}>
          Mode Offline: Menampilkan data cache lokal. Transaksi baru ditahan hingga koneksi pulih.
        </Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.statusError,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  offlineText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Palette.white,
  },
});
