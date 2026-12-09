import React from 'react';
import { View } from 'react-native';
import { colors, WRISTBAND } from '@athx/core';
import { Button, Card, DevicePicker, Header, Icon, KV, Row, Screen, Spacer, T, useAuth, useDevices, Wordmark } from '@athx/mobile-kit';

export function BandScreen({ onReady, onSignOut }: { onReady: () => void; onSignOut: () => void }) {
  const { connections } = useDevices();
  const { user, logout, offline } = useAuth();
  return (
    <Screen>
      <Wordmark sub="ATHX WEAR" />
      <Spacer h={18} />
      <Header kicker={user ? `@${user.username}` : 'Demo mode'} title="Your band" />
      <Card tone="surface" style={{ marginBottom: 16 }}>
        <Row gap={12} align="flex-start">
          <Icon.run color={colors.brand} size={26} />
          <View style={{ flex: 1 }}>
            <T v="h3">Works with your current band</T>
            <T v="small" style={{ marginTop: 4, lineHeight: 19 }}>Uses the same Bluetooth commands as the original AthleteCoin app — no firmware update needed. Keep the band close and awake.</T>
          </View>
        </Row>
      </Card>
      <DevicePicker kinds={['wristband']} onConnected={onReady} />
      {connections.wristband ? (
        <>
          <Spacer h={20} />
          <Button title="Go sprint" onPress={onReady} icon={<Icon.run color="#fff" size={18} />} />
        </>
      ) : null}
      <Spacer h={24} />
      <Card>
        <KV k="Rewards server" v={offline ? 'Not configured' : 'Connected'} color={offline ? colors.warn : colors.good} />
        <KV k="Band service" v={`NUS ${WRISTBAND.service.slice(0, 8)}…`} />
      </Card>
      <Spacer h={12} />
      <Button variant="ghost" title={user ? 'Log out' : 'Sign in'} onPress={async () => { await logout(); onSignOut(); }} />
    </Screen>
  );
}
