import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '@athx/core';
import { AuthProvider, AuthScreen, DevicesProvider, Icon, useAuth } from '@athx/mobile-kit';
import { Onboarding } from './src/screens/Onboarding';
import { HomeScreen } from './src/screens/HomeScreen';
import { PlayScreen } from './src/screens/PlayScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

type Tab = 'home' | 'play' | 'discover' | 'wallet' | 'profile';
const ONBOARDED = 'athx.onboarded.v1';

function TabBar({ tabs, active, onChange }: {
  tabs: { key: Tab; label: string; icon: (color: string) => React.ReactNode }[];
  active: Tab;
  onChange: (key: Tab) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#121314', borderTopWidth: 1, borderColor: '#303133', paddingBottom: Math.max(8, bottom) }}>
      {tabs.map(({ key, label, icon }) => {
        const selected = active === key;
        const color = selected ? colors.brandHot : '#a8acb1';
        return (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => onChange(key)}
            style={({pressed}) => ({ flex: 1, alignItems: 'center', backgroundColor: pressed ? colors.brandSoft : 'transparent', paddingBottom: 5 })}>
            <View style={{ height: 3, width: 32, borderRadius: 2, backgroundColor: selected ? color : 'transparent', marginBottom: 9 }} />
            {icon(color)}
            <Text style={{ color, fontSize: 11, fontWeight: '700', marginTop: 4 }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Shell() {
  const { user, ready } = useAuth();
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDED).then((v) => setOnboarded(v === '1')).catch(() => setOnboarded(true));
  }, []);

  if (!ready || onboarded === null) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!onboarded)
    return (
      <Onboarding
        onDone={() => {
          AsyncStorage.setItem(ONBOARDED, '1').catch(() => undefined);
          setOnboarded(true);
        }}
      />
    );
  if (!user && !demo) return <AuthScreen appName="AthleteCoin" tagline="Train. Track. Earn. Every rep, stride and watt turns into ATHX." onSkip={() => setDemo(true)} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {tab === 'home' && <HomeScreen goPlay={() => setTab('play')} />}
      {tab === 'play' && <PlayScreen />}
      {tab === 'discover' && <DiscoverScreen />}
      {tab === 'wallet' && <WalletScreen />}
      {tab === 'profile' && <ProfileScreen onSignOut={() => setDemo(false)} />}
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'home', label: 'Home', icon: (c) => <Icon.home color={c} /> },
          { key: 'play', label: 'Train', icon: (c) => <Icon.bolt color={c} /> },
          { key: 'discover', label: 'Discover', icon: (c) => <Icon.compass color={c} /> },
          { key: 'wallet', label: 'Wallet', icon: (c) => <Icon.wallet color={c} /> },
          { key: 'profile', label: 'Profile', icon: (c) => <Icon.user color={c} /> },
        ]}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={{flex: 1, backgroundColor: '#060708'}}>
      <View style={{flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center'}}>
      <StatusBar style="light" />
      <AuthProvider apiUrl={process.env.EXPO_PUBLIC_API_URL || 'https://athx-rewards.onrender.com'}>
        <DevicesProvider>
          <Shell />
        </DevicesProvider>
      </AuthProvider>
      </View>
      </View>
    </SafeAreaProvider>
  );
}
