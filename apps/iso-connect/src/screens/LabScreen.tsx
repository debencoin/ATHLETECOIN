import React, { useMemo } from 'react';
import { View } from 'react-native';
import { colors, EXERCISES, limbSymmetryIndex } from '@athx/core';
import { Badge, Card, Header, LineChart, Num, Progress, Row, Screen, Spacer, T } from '@athx/mobile-kit';
import { useSets } from '../sets';

export function LabScreen() {
  const { items } = useSets();

  // Latest set per exercise per side → limb symmetry index
  const symmetry = useMemo(() => {
    const out: { ex: string; L: number; R: number; lsi: number }[] = [];
    for (const e of EXERCISES) {
      const L = items.find((s) => s.summary.ex === e.id && s.summary.side === 'L');
      const R = items.find((s) => s.summary.ex === e.id && s.summary.side === 'R');
      if (L && R) {
        const l = L.summary.peak_dnm / 10;
        const r = R.summary.peak_dnm / 10;
        out.push({ ex: e.label, L: l, R: r, lsi: limbSymmetryIndex(Math.min(l, r), Math.max(l, r)) });
      }
    }
    return out;
  }, [items]);

  const trend = items.slice(0, 30).reverse();
  const totalAthx = items.reduce((a, s) => a + (s.athx ?? 0), 0);
  const totalKj = items.reduce((a, s) => a + s.summary.work_j, 0) / 1000;

  return (
    <Screen>
      <Header kicker="Lab" title="Performance science" />
      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1 }}>
          <T v="label">Total work</T>
          <Num value={totalKj.toFixed(1)} unit="kJ" size={28} />
        </Card>
        <Card style={{ flex: 1 }}>
          <T v="label" color={colors.volt}>ATHX earned</T>
          <Num value={totalAthx.toFixed(1)} unit="ATHX" size={28} color={colors.volt} />
        </Card>
      </Row>

      <Card style={{ marginBottom: 12 }}>
        <T v="label" style={{ marginBottom: 4 }}>Limb symmetry index (LSI)</T>
        <T v="small" style={{ marginBottom: 12 }}>Weaker ÷ stronger side peak torque. ≥ 90% is the usual return-to-sport target.</T>
        {symmetry.length === 0 ? <T v="small" color={colors.textMute}>Do a left AND right set of the same movement to see symmetry.</T> : null}
        {symmetry.map((s) => (
          <View key={s.ex} style={{ marginBottom: 12 }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <T v="body">{s.ex}</T>
              <Badge label={`${s.lsi}%`} color={s.lsi >= 90 ? colors.good : s.lsi >= 80 ? colors.warn : colors.bad} />
            </Row>
            <Progress value={s.lsi} max={100} color={s.lsi >= 90 ? colors.good : s.lsi >= 80 ? colors.warn : colors.bad} />
            <T v="small" style={{ marginTop: 4 }}>L {s.L.toFixed(0)} N·m · R {s.R.toFixed(0)} N·m</T>
          </View>
        ))}
      </Card>

      {trend.length > 1 ? (
        <Card style={{ marginBottom: 12 }}>
          <T v="label" style={{ marginBottom: 6 }}>Peak torque & power trend</T>
          <LineChart
            series={[
              { data: trend.map((s) => s.summary.peak_dnm / 10), color: colors.concentric },
              { data: trend.map((s) => s.summary.peak_dw / 10), color: colors.volt },
            ]}
            height={150}
          />
          <Row gap={14} style={{ marginTop: 6 }}>
            <T v="small" color={colors.concentric}>● Torque N·m</T>
            <T v="small" color={colors.volt}>● Power W</T>
          </Row>
        </Card>
      ) : null}

      <T v="label" style={{ marginVertical: 8 }}>Recent sets</T>
      {items.length === 0 ? <T v="small">No sets yet.</T> : null}
      {items.slice(0, 40).map((s) => (
        <Card key={`${s.summary.dev}-${s.summary.sid}`} style={{ marginBottom: 8, padding: 14 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T v="h3">{EXERCISES.find((e) => e.id === s.summary.ex)?.label ?? s.summary.ex} · {s.summary.side}</T>
              <T v="small">{new Date(s.savedAt).toLocaleString()} · {s.summary.speed}°/s · {s.summary.reps} reps</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="h3" color={colors.volt}>{s.athx !== null ? `+${s.athx.toFixed(2)}` : '—'}</T>
              <T v="small">{(s.summary.peak_dw / 10).toFixed(0)} W peak</T>
            </View>
          </Row>
        </Card>
      ))}
      <Spacer />
    </Screen>
  );
}
