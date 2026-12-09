import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { colors, stepsReward } from '@athx/core';
import { Bars, Button, Card, Header, Icon, Num, Progress, Ring, Row, Screen, Segmented, Spacer, T, useAuth, useDevices, useWristband } from '@athx/mobile-kit';

type Mode = 'steps' | 'speed' | 'jump';

export function ActivityScreen({ goBand }: { goBand: () => void }) {
  const { connections } = useDevices();
  const conn = connections.wristband;
  const band = useWristband(conn);
  const { api, user } = useAuth();
  const [mode, setMode] = useState<Mode>('steps');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (conn) band.arm(mode).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn, mode]);

  if (!conn)
    return (
      <Screen>
        <Header kicker="Activity" title="Connect your band" />
        <Button title="Find band" onPress={goBand} icon={<Icon.bluetooth color="#fff" size={18} />} />
      </Screen>
    );

  const steps = band.steps ?? 0;
  const syncSteps = async () => {
    setBusy(true);
    try {
      const r = await api.submitSteps({ day: new Date().toISOString().slice(0, 10), steps, device: conn.name });
      setMsg(r.entry.athx > 0 ? `+${r.entry.athx} ATHX · ${r.reason}` : r.reason);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header kicker="Activity" title="Live from your band" />
      <Segmented<Mode> value={mode} onChange={(m) => { setMsg(null); setMode(m); }} options={[{ label: 'Steps', value: 'steps' }, { label: 'Speed', value: 'speed' }, { label: 'Jump', value: 'jump' }]} />
      <Spacer h={22} />

      {mode === 'steps' ? (
        <>
          <View style={{ alignItems: 'center' }}>
            <Ring value={steps} max={10000} size={250} color={colors.brand}>
              <T v="label">Steps today</T>
              <Num value={steps.toLocaleString()} size={52} />
              <T v="small">Goal 10,000</T>
            </Ring>
          </View>
          <Spacer />
          <Card glow={colors.volt} tone="high">
            <T v="label" color={colors.volt}>Steps reward</T>
            <Num value={String(stepsReward(steps).athx)} unit="ATHX" size={32} color={colors.volt} />
            <T v="small">1 ATHX per 1,000 steps · max 20 / day</T>
          </Card>
          <Spacer h={14} />
          {user ? <Button variant="volt" title="Sync steps & earn" loading={busy} onPress={syncSteps} /> : <T v="small" color={colors.warn}>Sign in to earn ATHX from steps.</T>}
        </>
      ) : null}

      {mode === 'speed' ? (
        <>
          <View style={{ alignItems: 'center' }}>
            <Ring value={band.speedMph} max={25} size={250} color={colors.lab}>
              <T v="label">Speed</T>
              <Num value={band.speedMph.toFixed(1)} unit="mph" size={56} />
              <T v="small">Top {band.topSpeedMph.toFixed(1)} mph</T>
            </Ring>
          </View>
          <Spacer />
          <Progress value={band.speedMph} max={25} color={colors.lab} />
        </>
      ) : null}

      {mode === 'jump' ? (
        <Card>
          <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <View>
              <T v="label">Last jump</T>
              <Num value={(band.jumps[band.jumps.length - 1] ?? 0).toFixed(1)} size={44} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="label">Best</T>
              <Num value={(band.jumps.length ? Math.max(...band.jumps) : 0).toFixed(1)} size={28} color={colors.volt} />
            </View>
          </Row>
          <Bars values={band.jumps.length ? band.jumps : [0]} color={colors.brand} highlightLast />
          <T v="small" style={{ marginTop: 8 }}>Values as reported by your band.</T>
        </Card>
      ) : null}

      {msg ? <T v="body" color={colors.good} style={{ marginTop: 14 }}>{msg}</T> : null}
    </Screen>
  );
}
