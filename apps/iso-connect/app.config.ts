import type { ExpoConfig } from 'expo/config';

// Set EXPO_PUBLIC_API_URL to your deployed rewards server (e.g. https://athx-rewards.onrender.com).
// Without it the app runs in offline / demo mode.
const config: ExpoConfig = {
  name: 'ISO Connect',
  slug: 'iso-connect',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0A0A09',
  ios: {
    bundleIdentifier: 'com.athletecoin.isoconnect',
    supportsTablet: true,
    infoPlist: { NSBluetoothAlwaysUsageDescription: 'Connects to your AthleteCoin machine and wearable to track training and earn ATHX.' },
  },
  android: {
    package: 'com.athletecoin.isoconnect',
    adaptiveIcon: { backgroundColor: '#0A0A09' },
    permissions: ['android.permission.BLUETOOTH_SCAN', 'android.permission.BLUETOOTH_CONNECT', 'android.permission.ACCESS_FINE_LOCATION'],
  },
  plugins: [
    'expo-secure-store',
    [
      'react-native-ble-plx',
      {
        isBackgroundEnabled: false,
        neverForLocation: true,
        bluetoothAlwaysPermission: 'Connects to your AthleteCoin machine and wearable to track training and earn ATHX.',
      },
    ],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://athx-rewards.onrender.com',
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
