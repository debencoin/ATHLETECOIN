import { MachineBanner } from './Media';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { colors, isoSetReward, sprintReward, type LeaderRow } from '@athx/core';
import {
  Badge, Button, Card, Chip, DevicePicker, Dot, Header, Icon, Input, KV, LineChart, Num, Ring, Row, Screen, Spacer, T,
  useAuth, useDevices, useIsoSession, useWristband,
} from '@athx/mobile-kit';

export function PlayScreen() {
  const { connections } = useDevices();
  const [showDevices, setShowDevices] = useState(!connections.iso && !connections.wristband);
  return (
    <Screen>
      <Header kicker="Training" title="Train & Earn" right={<Button small variant="outline" title={showDevices ? 'Done' : 'Devices'} onPress={() => setShowDevices(!showDevices)} />} />
      <Row gap={10} style={{ marginBottom: 14 }}>
        <DeviceTile label="ISO machine" name={connections.iso?.name} />
        <DeviceTile label="Wearable" name={connections.wristband?.name} />
      </Row>
      {showDevices ? (
        <Card tone="surface" style={{ marginBottom: 16 }}>
          <DevicePicker kinds={['iso', 'wristband']} />
        </Card>
      ) : null}
      {connections.iso ? <QuickIso /> : null}
      {connections.wristband ? <QuickSprint /> : null}
      {!connections.iso && !connections.wristband ? (
        <Card tone="surface" style={{ marginBottom: 16 }}>
          <T v="small">Connect a device (or a DEMO device) to start training. For full isokinetic analysis use the ISO Connect app.</T>
        </Card>
      ) : null}
      {!connections.iso && !connections.wristband && <MachineBanner />}
      <CreateChallenge />
      <Leaderboard />
    </Screen>
  );
}

function DeviceTile({ label, name }: { label: string; name?: string }) {
  return (
    <Card style={{ flex: 1, padding: 12 }} glow={name ? colors.good : undefined}>
      <Row gap={6}>
        <Dot color={name ? colors.good : colors.textMute} />
        <T v="label" style={{flexShrink: 1}}>{label}</T>
      </Row>
      <T v="h3" style={{ marginTop: 6 }} numberOfLines={1}>{name ?? 'Offline'}</T>
    </Card>
  );
}

function QuickIso() {
  const { connections } = useDevices();
  const s = useIsoSession(connections.iso);
  const { api, user } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const running = s.state === 'running' || s.state === 'armed';
  const f = s.live?.frame;
  return (
    <Card glow={colors.volt} tone="high" style={{ marginBottom: 16 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <T v="label" color={colors.volt}>ISO power set · knee 180°/s × 10</T>
        <Badge label={s.state.toUpperCase()} color={running ? colors.good : colors.textDim} />
      </Row>
      {running || s.summary ? (
        <Row gap={14}>
          <Ring value={f?.powerW ?? 0} max={500} size={130} stroke={11}>
            <Num value={Math.round(f?.powerW ?? 0)} unit="W" size={30} />
          </Ring>
          <View style={{ flex: 1 }}>
            <T v="label">ATHX</T>
            <Num value={(s.summary ? isoSetReward(s.summary, true).athx : s.live?.athxEstimate ?? 0).toFixed(2)} size={30} color={colors.volt} />
            <T v="small">{((s.live?.workJ ?? 0) / 1000).toFixed(2)} kJ · rep {s.live?.reps ?? 0}/10</T>
            <LineChart series={[{ data: s.analyzer.series.slice(-120).map((x) => x.power), color: colors.volt }]} height={50} grid={1} />
          </View>
        </Row>
      ) : (
        <T v="small">A quick 10-rep power set. Every joule of work you push earns ATHX.</T>
      )}
      <Spacer h={12} />
      {msg ? <T v="small" color={colors.good} style={{ marginBottom: 8 }}>{msg}</T> : null}
      {running ? (
        <Button variant="danger" title="Stop" onPress={s.stop} />
      ) : s.summary && user && !msg ? (
        <Button variant="volt" title="Claim ATHX" onPress={async () => {
          try {
            const r = await api.submitIsoSet(s.summary!);
            setMsg(`+${r.entry.athx} ATHX · ${r.reason}`);
          } catch (e) {
            setMsg((e as Error).message);
          }
        }} />
      ) : (
        <Button variant="volt" title="Start Training" icon={<Icon.bolt color="#0A0A09" size={18} />} onPress={() => { setMsg(null); s.start({ mode: 'isokinetic', speedDps: 180, side: 'R', exercise: 'knee_ext_flex', reps: 10 }); }} />
      )}
    </Card>
  );
}

function QuickSprint() {
  const { connections } = useDevices();
  const b = useWristband(connections.wristband);
  const { api, user } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const r = b.result;
  return (
    <Card glow={colors.brand} tone="high" style={{ marginBottom: 16 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T v="label" color={colors.brand}>40-yard dash</T>
        {b.running ? <Badge label="RUNNING" color={colors.good} /> : null}
      </Row>
      {r ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Num value={r.seconds.toFixed(2)} unit="s" size={40} />
          <Num value={String(sprintReward(r.distance, r.seconds).athx)} unit="ATHX" size={26} color={colors.volt} />
        </Row>
      ) : b.running ? (
        <Num value={(b.meters * 1.09361).toFixed(1)} unit="yd" size={40} />
      ) : (
        <T v="small">Arm the band, then run. The clock starts on your first step.</T>
      )}
      <Spacer h={12} />
      {msg ? <T v="small" color={colors.good} style={{ marginBottom: 8 }}>{msg}</T> : null}
      {r && user && !msg ? (
        <Button variant="volt" title="Claim ATHX" onPress={async () => {
          try {
            const res = await api.submitSprint({ sid: r.sid, distance: r.distance, seconds: r.seconds, topSpeedMph: r.topSpeedMph });
            setMsg(`+${res.entry.athx} ATHX · ${res.reason}`);
          } catch (e) {
            setMsg((e as Error).message);
          }
        }} />
      ) : (
        <Button title={r ? 'Run again' : 'Arm sprint'} variant={r ? 'ghost' : 'primary'} onPress={() => { setMsg(null); b.arm('sprint', '40yd'); }} />
      )}
    </Card>
  );
}

function CreateChallenge() {
  const { api, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'watts' | 'sprint' | 'steps' | 'reps'>('watts');
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [reward, setReward] = useState('');
  const [days, setDays] = useState('7');
  const [msg, setMsg] = useState<string | null>(null);
  if (!user) return null;
  const unit = { watts: 'kJ', sprint: 'sprints', steps: 'steps', reps: 'reps' }[kind];
  return (
    <Card style={{ marginBottom: 16 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="h2">Create Challenge</T>
        <Button small variant="ghost" title={open ? 'Close' : 'New'} onPress={() => setOpen(!open)} />
      </Row>
      {open ? (
        <View style={{ marginTop: 12 }}>
          <Row gap={8} style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <Chip label="Power (kJ)" on={kind === 'watts'} onPress={() => setKind('watts')} />
            <Chip label="Sprints" on={kind === 'sprint'} onPress={() => setKind('sprint')} />
            <Chip label="Steps" on={kind === 'steps'} onPress={() => setKind('steps')} />
            <Chip label="Reps" on={kind === 'reps'} onPress={() => setKind('reps')} />
          </Row>
          <Input placeholder="Title, e.g. 100 kJ Power Week" value={title} onChangeText={setTitle} />
          <Row gap={8}>
            <Input style={{ flex: 1 }} placeholder={`Goal (${unit})`} keyboardType="numeric" value={goal} onChangeText={setGoal} />
            <Input style={{ flex: 1 }} placeholder="Reward ATHX" keyboardType="numeric" value={reward} onChangeText={setReward} />
            <Input style={{ width: 70 }} placeholder="Days" keyboardType="numeric" value={days} onChangeText={setDays} />
          </Row>
          {msg ? <T v="small" color={colors.good} style={{ marginBottom: 8 }}>{msg}</T> : null}
          <Button title="Create" onPress={async () => {
            try {
              await api.createChallenge({ title, description: '', kind, goal: Number(goal), unit, entryAthx: 0, rewardAthx: Number(reward) || 0, days: Number(days) || 7 });
              setMsg('Challenge created — it shows on Home.');
              setTitle(''); setGoal(''); setReward('');
            } catch (e) {
              setMsg((e as Error).message);
            }
          }} />
        </View>
      ) : null}
    </Card>
  );
}

function Leaderboard() {
  const { api, user } = useAuth();
  const [rows, setRows] = useState<LeaderRow[]>([]);
  useEffect(() => {
    if (user) api.leaderboard().then((r) => setRows(r.rows)).catch(() => undefined);
  }, [api, user]);
  if (!user) return null;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T v="h2">Leaderboard</T>
        <T v="label">7 days</T>
      </Row>
      {rows.length === 0 ? <T v="small">No earnings this week yet.</T> : null}
      {rows.slice(0, 10).map((r) => (
        <KV key={r.rank} k={`${r.rank}.  ${r.username}`} v={`${r.athx} ATHX`} color={r.username === user.username ? colors.brand : colors.text} />
      ))}
    </Card>
  );
}
