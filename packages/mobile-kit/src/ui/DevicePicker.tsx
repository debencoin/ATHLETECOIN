import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { colors, type DeviceKind } from '@athx/core';
import { useDevices } from '../ble/DevicesProvider';
import { Badge, Button, Card, Dot, Row, T } from './ui';
import { Icon } from './icons';

const KIND_LABEL: Record<DeviceKind, string> = { iso: 'Isokinetic machine', wristband: 'Wearable band' };

/** Scan + connect list. Shows real BLE devices and a "Demo" device for each kind. */
export function DevicePicker({ kinds, onConnected, autoScan = true }: { kinds: DeviceKind[]; onConnected?: (kind: DeviceKind) => void; autoScan?: boolean }) {
  const { found, scanning, scan, connect, connecting, error, connections, disconnect } = useDevices();
  useEffect(() => {
    if (autoScan) scan(kinds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const list = found.filter((d) => kinds.includes(d.kind));
  return (
    <View style={{ gap: 10 }}>
      {kinds.map((k) => {
        const c = connections[k];
        return c ? (
          <Card key={k} glow={colors.good} tone="high">
            <Row style={{ justifyContent: 'space-between' }}>
              <Row>
                <Dot color={colors.good} />
                <View>
                  <T v="label">{KIND_LABEL[k]}</T>
                  <T v="h3">{c.name}</T>
                </View>
              </Row>
              <Row gap={8}>
                {c.simulated ? <Badge label="DEMO" color={colors.lab} /> : <Badge label="CONNECTED" color={colors.good} />}
                <Button small variant="ghost" title="Disconnect" onPress={() => disconnect(k)} />
              </Row>
            </Row>
          </Card>
        ) : null;
      })}
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <Row gap={8}>
          <Icon.bluetooth color={colors.lab} size={18} />
          <T v="label">{scanning ? 'Scanning nearby…' : 'Nearby devices'}</T>
          {scanning ? <ActivityIndicator size="small" color={colors.lab} /> : null}
        </Row>
        <Button small variant="outline" title={scanning ? 'Scanning' : 'Scan'} disabled={scanning} onPress={() => scan(kinds)} />
      </Row>
      {error ? <T v="small" color={colors.warn}>{error}</T> : null}
      {list.map((d) => (
        <Card key={d.id} onPress={() => connect(d).then(() => onConnected?.(d.kind)).catch(() => undefined)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Row gap={8}>
                <T v="h3">{d.name}</T>
                {d.simulated ? <Badge label="DEMO" color={colors.lab} /> : null}
              </Row>
              <T v="small" style={{ marginTop: 2 }}>
                {KIND_LABEL[d.kind]}
                {d.rssi != null ? `  ·  ${d.rssi} dBm` : ''}
              </T>
            </View>
            {connecting === d.id ? <ActivityIndicator color={colors.brand} /> : <T v="h3" color={colors.brand}>Connect</T>}
          </Row>
        </Card>
      ))}
      {!scanning && list.length === 0 ? <T v="small">No devices yet. Make sure the device is on and nearby, then tap Scan.</T> : null}
    </View>
  );
}
