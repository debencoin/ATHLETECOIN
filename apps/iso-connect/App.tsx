import React, { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@athx/core';
import { AuthProvider, AuthScreen, DevicesProvider, Icon, TabBar, useAuth } from '@athx/mobile-kit';
import { ConnectScreen } from './src/screens/ConnectScreen';
import { TrainScreen } from './src/screens/TrainScreen';
import { LabScreen } from './src/screens/LabScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ImportScreen } from './src/screens/ImportScreen';
import { SetsProvider } from './src/sets';

type Tab = 'connect' | 'train' | 'lab' | 'import' | 'profile';

function Shell() {
  const { user, ready } = useAuth();
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<Tab>('connect');
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!user && !demo)
    return <AuthScreen appName="ISO Connect" tagline="Isokinetic science in your pocket. Every watt earns ATHX." onSkip={() => setDemo(true)} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {tab === 'connect' && <ConnectScreen onReady={() => setTab('train')} />}
      {tab === 'train' && <TrainScreen goConnect={() => setTab('connect')} />}
      {tab === 'lab' && <LabScreen />}
      {tab === 'import' && <ImportScreen />}
      {tab === 'profile' && <ProfileScreen onSignOut={() => setDemo(false)} />}
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'connect', label: 'Machine', icon: (c) => <Icon.bluetooth color={c} /> },
          { key: 'train', label: 'Train', icon: (c) => <Icon.bolt color={c} /> },
          { key: 'lab', label: 'Lab', icon: (c) => <Icon.flask color={c} /> },
          { key: 'import', label: 'Import', icon: (c) => <Icon.upload color={c} /> },
          { key: 'profile', label: 'Profile', icon: (c) => <Icon.user color={c} /> },
        ]}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider apiUrl={process.env.EXPO_PUBLIC_API_URL || 'https://athx-rewards.onrender.com'}>
        <DevicesProvider>
          <SetsProvider>
            <Shell />
          </SetsProvider>
        </DevicesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
