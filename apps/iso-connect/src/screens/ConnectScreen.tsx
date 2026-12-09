import React from 'react';
import { View } from 'react-native';
import { colors } from '@athx/core';
import { Button, Card, DevicePicker, Header, Icon, Row, Screen, Spacer, T, useDevices, Wordmark } from '@athx/mobile-kit';

export function ConnectScreen({ onReady }: { onReady: () => void }) {
  const { connections } = useDevices();
  const machine = connections.iso;
  return (
    <Screen>
      <Wordmark sub="ISO CONNECT" />
      <Spacer h={18} />
      <Header kicker="Bluetooth" title="Connect your machine" />
      <Card tone="surface" style={{ marginBottom: 16 }}>
        <Row gap={12} align="flex-start">
          <Icon.gauge color={colors.volt} size={26} />
          <View style={{ flex: 1 }}>
            <T v="h3">No PC needed</T>
            <T v="small" style={{ marginTop: 4, lineHeight: 19 }}>
              Power on the isokinetic machine. Its AthleteCoin ISO bridge shows up here as <T v="small" color={colors.text}>ATHX-ISO-xxxx</T>. Tap it to pair. Use the DEMO machine to try everything without hardware.
            </T>
          </View>
        </Row>
      </Card>
      <DevicePicker kinds={['iso']} onConnected={onReady} />
      {machine ? (
        <>
          <Spacer h={20} />
          <Button title="Start training" onPress={onReady} icon={<Icon.bolt color="#fff" size={18} />} />
        </>
      ) : null}
    </Screen>
  );
}
