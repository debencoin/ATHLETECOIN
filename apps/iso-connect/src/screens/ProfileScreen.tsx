import React, { useEffect, useState } from 'react';
import { colors, ISO_LINK, type WalletView } from '@athx/core';
import { Button, Card, Header, Input, KV, Num, Screen, Spacer, T, useAuth, useDevices } from '@athx/mobile-kit';
import { useSets } from '../sets';

export function ProfileScreen({ onSignOut }: { onSignOut: () => void }) {
  const { user, api, logout, offline } = useAuth();
  const { connections } = useDevices();
  const { bodyMassKg, setBodyMass } = useSets();
  const [mass, setMass] = useState(bodyMassKg ? String(bodyMassKg) : '');
  const [wallet, setWallet] = useState<WalletView | null>(null);

  useEffect(() => {
    if (user) api.wallet().then(setWallet).catch(() => undefined);
  }, [user, api]);

  return (
    <Screen>
      <Header kicker="Profile" title={user ? `@${user.username}` : 'Demo mode'} />
      {wallet ? (
        <Card glow={colors.brand} tone="high" style={{ marginBottom: 12 }}>
          <T v="label" color={colors.brand}>Pending ATHX</T>
          <Num value={wallet.pendingAthx.toFixed(2)} unit="ATHX" size={34} />
          <T v="small" style={{ marginTop: 4 }}>Claim to your wallet in the AthleteCoin app · today {wallet.todayAthx.toFixed(1)} / {wallet.dailyCapAthx} cap</T>
        </Card>
      ) : null}

      <Card style={{ marginBottom: 12 }}>
        <T v="label" style={{ marginBottom: 8 }}>Body mass (for N·m/kg)</T>
        <Input placeholder="kg" keyboardType="decimal-pad" value={mass} onChangeText={setMass} />
        <Button small variant="ghost" title="Save" onPress={() => setBodyMass(Number(mass) > 0 ? Number(mass) : null)} />
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <T v="label" style={{ marginBottom: 4 }}>System</T>
        <KV k="Machine" v={connections.iso?.name ?? 'Not connected'} color={connections.iso ? colors.good : colors.textDim} />
        <KV k="Rewards server" v={offline ? 'Not configured' : 'Connected'} color={offline ? colors.warn : colors.good} />
        <KV k="ISO-Link service" v={`${ISO_LINK.service.slice(0, 8)}…`} />
        <KV k="App version" v="1.0.0" />
      </Card>

      <Spacer h={6} />
      <Button
        variant="ghost"
        title={user ? 'Log out' : 'Sign in'}
        onPress={async () => {
          await logout();
          onSignOut();
        }}
      />
    </Screen>
  );
}
