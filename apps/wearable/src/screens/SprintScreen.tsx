import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { colors, SPRINT_DISTANCES, M_TO_YD, sprintReward, type SprintDistanceId } from '@athx/core';
import { Badge, Button, Card, Header, Icon, KV, Num, Progress, Ring, Row, Screen, Segmented, Spacer, T, useAuth, useDevices, useWristband } from '@athx/mobile-kit';
import { useRuns } from '../runs';

export function SprintScreen({ goBand }: { goBand: () => void }) {
  const { connections } = useDevices();
  const conn = connections.wristband;
  const band = useWristband(conn);
  const { api, user } = useAuth();
  const runs = useRuns();
  const [distance, setDistance] = useState<SprintDistanceId>('40yd');
  const [armed, setArmed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [submit, setSubmit] = useState<{ busy: boolean; msg?: string; athx?: number }>({ busy: false });
  const savedSid = useRef<string | null>(null);

  useEffect(() => {
    if (!band.running) return;
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, [band.running]);

  const r = band.result;
  useEffect(() => {
    if (!r || savedSid.current === r.sid) return;
    savedSid.current = r.sid;
    setArmed(false);
    runs.add({ sid: r.sid, distance: r.distance, seconds: r.seconds, topSpeedMph: r.topSpeedMph, athx: null, at: new Date().toISOString() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);

  if (!conn)
    return (
      <Screen>
        <Header kicker="Sprint" title="Connect your band" />
        <Button title="Find band" onPress={goBand} icon={<Icon.bluetooth color="#fff" size={18} />} />
      </Screen>
    );

  const d = SPRINT_DISTANCES.find((x) => x.id === distance)!;
  const elapsed = band.running && band.startedAt ? (now - band.startedAt) / 1000 : 0;
  const estimate = r ? sprintReward(r.distance, r.seconds) : null;

  const claim = async () => {
    if (!r) return;
    setSubmit({ busy: true });
    try {
      const res = await api.submitSprint({ sid: r.sid, distance: r.distance, seconds: r.seconds, topSpeedMph: r.topSpeedMph, device: conn.name });
      setSubmit({ busy: false, msg: res.reason, athx: res.entry.athx });
      runs.update((x) => x.sid === r.sid, { athx: res.entry.athx, note: res.reason });
    } catch (e) {
      setSubmit({ busy: false, msg: (e as Error).message });
    }
  };

  return (
    <Screen>
      <Header kicker={conn.simulated ? 'Demo band' : conn.name} title="Timed sprint" right={<Badge label="LIVE" color={colors.good} />} />
      <Segmented<SprintDistanceId>
        value={distance}
        onChange={(v) => { setDistance(v); band.setDistance(v); }}
        options={SPRINT_DISTANCES.map((x) => ({ label: x.label, value: x.id }))}
      />
      <Spacer h={22} />

      <View style={{ alignItems: 'center' }}>
        <Ring value={r ? d.meters : band.meters} max={d.meters} size={250} color={r ? colors.volt : colors.brand}>
          {r ? (
            <>
              <T v="label" color={colors.volt}>Finish</T>
              <Num value={r.seconds.toFixed(2)} unit="s" size={60} />
              <T v="small">{d.label}</T>
            </>
          ) : band.running ? (
            <>
              <T v="label" color={colors.brand}>Running</T>
              <Num value={elapsed.toFixed(2)} unit="s" size={56} />
              <T v="small">{(band.meters * M_TO_YD).toFixed(1)} / {d.yards.toFixed(0)} yd</T>
            </>
          ) : armed ? (
            <>
              <T v="label" color={colors.warn}>Armed</T>
              <T v="h1" style={{ marginTop: 4 }}>Get set…</T>
              <T v="small" style={{ marginTop: 4 }}>Timer starts on your first step</T>
            </>
          ) : (
            <>
              <T v="label">Ready</T>
              <T v="h1" style={{ marginTop: 4 }}>{d.label}</T>
            </>
          )}
        </Ring>
      </View>
      <Spacer h={12} />
      {band.running ? <Progress value={band.meters} max={d.meters} /> : null}

      {r ? (
        <Card glow={colors.volt} tone="high" style={{ marginTop: 16 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T v="label" color={colors.volt}>{submit.athx !== undefined ? 'ATHX earned' : 'ATHX for this run'}</T>
              <Num value={(submit.athx ?? estimate?.athx ?? 0).toString()} unit="ATHX" size={34} color={colors.volt} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="label">Top speed</T>
              <Num value={r.topSpeedMph.toFixed(1)} unit="mph" size={22} />
            </View>
          </Row>
          <T v="small" style={{ marginTop: 6 }}>{submit.msg ?? estimate?.reason}</T>
        </Card>
      ) : null}

      <Spacer h={18} />
      {r && user && submit.athx === undefined ? <Button variant="volt" title="Claim ATHX" loading={submit.busy} onPress={claim} /> : null}
      {r && !user ? <T v="small" color={colors.warn}>Sign in to earn ATHX for your runs.</T> : null}
      <Spacer h={10} />
      <Button
        title={r ? 'Run again' : armed ? 'Re-arm' : 'Arm sprint'}
        variant={r ? 'ghost' : 'primary'}
        onPress={async () => {
          setSubmit({ busy: false });
          await band.arm('sprint', distance);
          setArmed(true);
        }}
      />

      <Spacer h={18} />
      <Card tone="surface">
        <T v="label" style={{ marginBottom: 6 }}>40-yard payout table</T>
        {[['≤ 4.30 s', '100'], ['≤ 4.50 s', '50'], ['≤ 4.70 s', '25'], ['≤ 4.90 s', '12.5'], ['≤ 5.10 s', '10'], ['≤ 5.40 s', '2.5–5'], ['≤ 6.00 s', '0.25–1']].map(([k, v]) => (
          <KV key={k} k={k} v={`${v} ATHX`} color={colors.volt} />
        ))}
        <T v="small" style={{ marginTop: 6 }}>Max 6 sprint rewards per day. 10-yd runs are for training only.</T>
      </Card>
    </Screen>
  );
}
