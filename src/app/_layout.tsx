import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Palette } from '@/constants/theme';
import { AppProvider } from '@/context/AppContext';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Palette.bgCanvas },
          }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="(customer)" />
          <Stack.Screen name="(admin)" />
          <Stack.Screen name="restaurant/[id]" />
          <Stack.Screen name="cart" />
          <Stack.Screen name="invoice/[orderId]" />
          <Stack.Screen name="tracking/[orderId]" />
          <Stack.Screen name="admin/restaurant-form" />
        </Stack>
      </AppProvider>
    </SafeAreaProvider>
  );
}
