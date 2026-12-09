import React, { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@athx/core';
import { AuthProvider, AuthScreen, DevicesProvider, Icon, TabBar, useAuth } from '@athx/mobile-kit';
import { BandScreen } from './src/screens/BandScreen';
import { SprintScreen } from './src/screens/SprintScreen';
import { ActivityScreen } from './src/screens/ActivityScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { RunsProvider } from './src/runs';

type Tab = 'band' | 'sprint' | 'activity' | 'history';

function Shell() {
  const { user, ready } = useAuth();
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<Tab>('band');
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!user && !demo) return <AuthScreen appName="ATHX Wear" tagline="Every stride counts. Time your sprints and earn ATHX." onSkip={() => setDemo(true)} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {tab === 'band' && <BandScreen onReady={() => setTab('sprint')} onSignOut={() => setDemo(false)} />}
      {tab === 'sprint' && <SprintScreen goBand={() => setTab('band')} />}
      {tab === 'activity' && <ActivityScreen goBand={() => setTab('band')} />}
      {tab === 'history' && <HistoryScreen />}
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'band', label: 'Band', icon: (c) => <Icon.bluetooth color={c} /> },
          { key: 'sprint', label: 'Sprint', icon: (c) => <Icon.run color={c} /> },
          { key: 'activity', label: 'Activity', icon: (c) => <Icon.steps color={c} /> },
          { key: 'history', label: 'History', icon: (c) => <Icon.history color={c} /> },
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
          <RunsProvider>
            <Shell />
          </RunsProvider>
        </DevicesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
