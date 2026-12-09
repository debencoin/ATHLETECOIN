import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { colors, type WalletView } from '@athx/core';
import { Badge, Button, Card, DevicePicker, Header, KV, Logo, Row, Screen, Spacer, Stat, T, useAuth } from '@athx/mobile-kit';

export function ProfileScreen({ onSignOut }: { onSignOut: () => void }) {
  const { user, api, logout, offline } = useAuth();
  const [w, setW] = useState<WalletView | null>(null);
  useEffect(() => {
    if (user) api.wallet().then(setW).catch(() => undefined);
  }, [api, user]);

  const sets = w?.history.filter((e) => e.kind === 'iso_set').length ?? 0;
  const sprints = w?.history.filter((e) => e.kind === 'sprint').length ?? 0;
  const bestW = Math.max(0, ...(w?.history ?? []).map((e) => Number(e.meta?.peakW ?? 0)));

  return (
    <Screen>
      <Header kicker="Profile" title={user ? user.username : 'Demo athlete'} right={user ? <Badge label={user.role.toUpperCase()} color={colors.brand} /> : undefined} />
      <Card glow={colors.brand} tone="high" style={{ marginBottom: 12 }}>
        <Row gap={14}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.brand }}>
            <Logo size={34} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="h2">{user?.username ?? 'Guest'}</T>
            <T v="small">{user?.email ?? 'Sign in to save progress and earn ATHX'}</T>
          </View>
        </Row>
        <Spacer h={14} />
        <Row>
          <Stat label="ISO sets" value={sets} />
          <Stat label="Sprints" value={sprints} />
          <Stat label="Peak power" value={bestW ? Math.round(bestW) : '—'} unit={bestW ? 'W' : undefined} color={colors.volt} />
        </Row>
      </Card>

      <T v="h2" style={{ marginVertical: 10 }}>Device Connection</T>
      <Card tone="surface" style={{ marginBottom: 12 }}>
        <DevicePicker kinds={['iso', 'wristband']} autoScan={false} />
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <KV k="Rewards server" v={offline ? 'Not configured' : 'Online'} color={offline ? colors.warn : colors.good} />
        <KV k="Wallet" v={user?.wallet ? `${user.wallet.slice(0, 6)}…${user.wallet.slice(-4)}` : 'Not set'} />
        <KV k="Version" v="1.0.0" />
      </Card>
      <Button variant="ghost" title={user ? 'Log Out' : 'Sign in'} onPress={async () => { await logout(); onSignOut(); }} />
    </Screen>
  );
}
