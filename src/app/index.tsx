import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Palette } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

export default function IndexGate() {
  const { user, isHydrated } = useApp();

  if (!isHydrated) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Palette.brandPrimary} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (user.role === 'admin') {
    return <Redirect href="/(admin)" />;
  }

  return <Redirect href="/(customer)" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.bgCanvas,
  },
});
