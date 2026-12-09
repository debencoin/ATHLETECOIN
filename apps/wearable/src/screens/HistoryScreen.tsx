import React from 'react';
import { View } from 'react-native';
import { colors, SPRINT_DISTANCES } from '@athx/core';
import { Card, Header, LineChart, Num, Row, Screen, T } from '@athx/mobile-kit';
import { useRuns } from '../runs';

export function HistoryScreen() {
  const { items } = useRuns();
  const forty = items.filter((r) => r.distance === '40yd').slice(0, 20).reverse();
  const best = forty.length ? Math.min(...forty.map((r) => r.seconds)) : null;
  const earned = items.reduce((a, r) => a + (r.athx ?? 0), 0);
  return (
    <Screen>
      <Header kicker="History" title="Your runs" />
      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1 }}>
          <T v="label">Best 40 yd</T>
          <Num value={best ? best.toFixed(2) : '—'} unit={best ? 's' : undefined} size={30} />
        </Card>
        <Card style={{ flex: 1 }}>
          <T v="label" color={colors.volt}>ATHX earned</T>
          <Num value={earned.toFixed(1)} unit="ATHX" size={30} color={colors.volt} />
        </Card>
      </Row>
      {forty.length > 1 ? (
        <Card style={{ marginBottom: 12 }}>
          <T v="label" style={{ marginBottom: 6 }}>40-yd times (lower is faster)</T>
          <LineChart series={[{ data: forty.map((r) => r.seconds), color: colors.brand }]} min={Math.floor(Math.min(...forty.map((r) => r.seconds)) - 0.5)} fill={false} height={130} />
        </Card>
      ) : null}
      {items.length === 0 ? <T v="small">No runs yet. Arm a sprint and go.</T> : null}
      {items.map((r) => (
        <Card key={r.sid} style={{ marginBottom: 8, padding: 14 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T v="h3">{SPRINT_DISTANCES.find((d) => d.id === r.distance)?.label} · {r.seconds.toFixed(2)} s</T>
              <T v="small">{new Date(r.at).toLocaleString()} · top {r.topSpeedMph.toFixed(1)} mph</T>
            </View>
            <T v="h3" color={r.athx ? colors.volt : colors.textMute}>{r.athx !== null ? `+${r.athx}` : '—'}</T>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
