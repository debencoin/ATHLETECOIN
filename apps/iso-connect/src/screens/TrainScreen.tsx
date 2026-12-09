import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import {
  colors, EXERCISES, SPEED_PRESETS_DPS, isoSetReward, torquePerKg, type IsoExercise, type IsoMode,
} from '@athx/core';
import {
  Badge, Bars, Button, Card, Chip, Divider, Dot, Header, Icon, KV, LineChart, Num, Ring, Row, Screen, Segmented,
  Spacer, Stat, T, TorqueAngleChart, useAuth, useDevices, useIsoSession, type IsoSetConfig,
} from '@athx/mobile-kit';
import { useSets } from '../sets';

const PROGRAMS: { label: string; sub: string; cfg: Partial<IsoSetConfig> }[] = [
  { label: 'Max Strength', sub: '60°/s · 5 reps', cfg: { mode: 'isokinetic', speedDps: 60, reps: 5 } },
  { label: 'Power', sub: '180°/s · 10 reps', cfg: { mode: 'isokinetic', speedDps: 180, reps: 10 } },
  { label: 'Endurance', sub: '300°/s · 20 reps', cfg: { mode: 'isokinetic', speedDps: 300, reps: 20 } },
  { label: 'Rehab', sub: '90°/s · 10 reps', cfg: { mode: 'isokinetic', speedDps: 90, reps: 10 } },
];

export function TrainScreen({ goConnect }: { goConnect: () => void }) {
  const { connections } = useDevices();
  const conn = connections.iso;
  const session = useIsoSession(conn);
  const [cfg, setCfg] = useState<IsoSetConfig>({ mode: 'isokinetic', speedDps: 60, side: 'R', exercise: 'knee_ext_flex', reps: 10 });
  const [view, setView] = useState<'setup' | 'live' | 'summary'>('setup');

  useEffect(() => {
    if (session.summary && view === 'live') setView('summary');
  }, [session.summary, view]);

  if (!conn)
    return (
      <Screen>
        <Header kicker="Train" title="No machine connected" />
        <T v="body" color={colors.textDim}>Pair an isokinetic machine (or the demo machine) to start a set.</T>
        <Spacer />
        <Button title="Connect machine" onPress={goConnect} icon={<Icon.bluetooth color="#fff" size={18} />} />
      </Screen>
    );

  if (view === 'live') return <LiveView session={session} cfg={cfg} onStop={async () => { await session.stop(); setView('setup'); }} />;
  if (view === 'summary' && session.summary) return <SummaryView session={session} cfg={cfg} onDone={() => setView('setup')} />;

  const ex = EXERCISES.find((e) => e.id === cfg.exercise)!;
  return (
    <Screen>
      <Header kicker={conn.simulated ? 'Demo machine' : conn.name} title="Set up your set" right={<Badge label={session.hello?.signed ? 'VERIFIED' : conn.simulated ? 'DEMO' : 'READY'} color={session.hello?.signed ? colors.good : colors.lab} />} />

      <T v="label" style={{ marginBottom: 8 }}>Program</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        {PROGRAMS.map((p) => {
          const on = p.cfg.speedDps === cfg.speedDps && p.cfg.reps === cfg.reps && cfg.mode === p.cfg.mode;
          return (
            <Pressable key={p.label} onPress={() => setCfg({ ...cfg, ...p.cfg })} style={{ width: '48%' }}>
              <Card tone={on ? 'high' : 'card'} glow={on ? colors.brand : undefined} style={{ padding: 14 }}>
                <T v="h3">{p.label}</T>
                <T v="small" style={{ marginTop: 2 }}>{p.sub}</T>
              </Card>
            </Pressable>
          );
        })}
      </View>

      <T v="label" style={{ marginBottom: 8 }}>Movement</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
        {EXERCISES.map((e) => <Chip key={e.id} label={e.label} on={cfg.exercise === e.id} onPress={() => setCfg({ ...cfg, exercise: e.id as IsoExercise })} />)}
      </View>

      <T v="label" style={{ marginBottom: 8 }}>Mode</T>
      <Segmented<IsoMode>
        value={cfg.mode}
        onChange={(mode) => setCfg({ ...cfg, mode })}
        options={[{ label: 'Isokinetic', value: 'isokinetic' }, { label: 'Isotonic', value: 'isotonic' }, { label: 'Isometric', value: 'isometric' }]}
      />
      <Spacer h={18} />

      {cfg.mode !== 'isometric' ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <T v="label">Angular velocity</T>
            <T v="h3" color={colors.lab}>{cfg.speedDps}°/s</T>
          </Row>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
            {SPEED_PRESETS_DPS.map((s) => <Chip key={s} label={`${s}`} color={colors.lab} on={cfg.speedDps === s} onPress={() => setCfg({ ...cfg, speedDps: s })} />)}
          </View>
        </>
      ) : null}

      <Row gap={12} style={{ marginBottom: 18 }}>
        <View style={{ flex: 1 }}>
          <T v="label" style={{ marginBottom: 8 }}>Side</T>
          <Segmented<'L' | 'R'> value={cfg.side} onChange={(side) => setCfg({ ...cfg, side })} options={[{ label: 'Left', value: 'L' }, { label: 'Right', value: 'R' }]} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="label" style={{ marginBottom: 8 }}>Reps</T>
          <Row style={{ justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 999, borderWidth: 1, borderColor: colors.border, padding: 4 }}>
            <Button small variant="ghost" title="−" onPress={() => setCfg({ ...cfg, reps: Math.max(1, cfg.reps - 1) })} />
            <T v="h2">{cfg.reps}</T>
            <Button small variant="ghost" title="+" onPress={() => setCfg({ ...cfg, reps: Math.min(50, cfg.reps + 1) })} />
          </Row>
        </View>
      </Row>

      <Card tone="surface" style={{ marginBottom: 18 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="small">Range of motion</T>
          <T v="body">{ex.romDeg[0]}° → {ex.romDeg[1]}°</T>
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          <T v="small">Earn rate</T>
          <T v="body" color={colors.volt}>2 ATHX per kJ of work</T>
        </Row>
      </Card>

      <Button
        variant="volt"
        title="START SET"
        icon={<Icon.bolt color="#0A0A09" size={18} />}
        onPress={async () => {
          await session.start(cfg);
          setView('live');
        }}
      />
    </Screen>
  );
}

type Session = ReturnType<typeof useIsoSession>;

function LiveView({ session, cfg, onStop }: { session: Session; cfg: IsoSetConfig; onStop: () => void }) {
  const l = session.live;
  const f = l?.frame;
  const a = session.analyzer;
  const ex = EXERCISES.find((e) => e.id === cfg.exercise)!;
  const powerMax = useRef(400);
  if (l && l.peakPowerW > powerMax.current * 0.9) powerMax.current = Math.ceil((l.peakPowerW * 1.25) / 100) * 100;
  const torqueMax = Math.max(100, Math.ceil(((l?.peakTorqueNm ?? 100) * 1.15) / 50) * 50);
  const phaseColor = f?.phase === 'concentric' ? colors.concentric : f?.phase === 'eccentric' ? colors.eccentric : colors.textMute;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <Row gap={8}>
          <Dot color={session.state === 'running' ? colors.good : colors.warn} />
          <T v="label" color={colors.text}>{session.state === 'running' ? 'LIVE' : session.state.toUpperCase()}</T>
          <Badge label={`${cfg.side === 'R' ? 'RIGHT' : 'LEFT'} · ${ex.label.toUpperCase()}`} color={colors.textDim} />
        </Row>
        <Badge label={cfg.mode === 'isometric' ? 'ISOMETRIC' : `${cfg.speedDps}°/s`} color={colors.lab} />
      </Row>

      <View style={{ alignItems: 'center', marginVertical: 6 }}>
        <Ring value={f?.powerW ?? 0} max={powerMax.current} size={236} color={colors.volt}>
          <T v="label">Power</T>
          <Num value={Math.round(f?.powerW ?? 0)} unit="W" size={58} />
          <Row gap={6} style={{ marginTop: 4 }}>
            <Dot color={phaseColor} />
            <T v="small" color={phaseColor}>{(f?.phase ?? 'ready').toUpperCase()}</T>
          </Row>
        </Ring>
      </View>

      <Card glow={colors.volt} tone="high" style={{ marginBottom: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T v="label" color={colors.volt}>ATHX earning</T>
            <Num value={(l?.athxEstimate ?? 0).toFixed(2)} unit="ATHX" size={30} color={colors.volt} />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="label">Work</T>
            <Num value={((l?.workJ ?? 0) / 1000).toFixed(2)} unit="kJ" size={22} />
          </View>
        </Row>
      </Card>

      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Torque" value={Math.round(f?.torqueNm ?? 0)} unit="N·m" color={colors.concentric} /></Card>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Velocity" value={Math.round(f?.velocityDps ?? 0)} unit="°/s" color={colors.lab} /></Card>
      </Row>
      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Angle" value={Math.round(f?.angleDeg ?? 0)} unit="°" /></Card>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Reps" value={`${l?.reps ?? 0}/${cfg.reps}`} /></Card>
      </Row>

      <Card style={{ marginBottom: 12 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <T v="label">Torque – angle</T>
          <Row gap={10}>
            <Row gap={4}><Dot color={colors.concentric} size={6} /><T v="small">this rep</T></Row>
            <Row gap={4}><Dot color={colors.textMute} size={6} /><T v="small">last rep</T></Row>
          </Row>
        </Row>
        <TorqueAngleChart current={a.curve} previous={a.lastCurve} angleRange={ex.romDeg} torqueMax={torqueMax} />
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <T v="label" style={{ marginBottom: 6 }}>Power output · last {Math.round(Math.min(a.series.length * 0.05, 30))}s</T>
        <LineChart series={[{ data: a.series.slice(-300).map((s) => s.power), color: colors.volt }]} height={120} />
      </Card>

      <Button variant="danger" title="STOP" icon={<Icon.stop color="#fff" size={18} />} onPress={onStop} />
    </Screen>
  );
}

function SummaryView({ session, cfg, onDone }: { session: Session; cfg: IsoSetConfig; onDone: () => void }) {
  const s = session.summary!;
  const a = session.analyzer;
  const { api, user } = useAuth();
  const sets = useSets();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ athx: number; msg: string; ok: boolean } | null>(null);
  const signed = !!s.sig;
  const estimate = useMemo(() => isoSetReward(s, true), [s]);
  const repPeaks = a.reps.map((r) => Math.round(r.peakTorqueNm));
  const nmkg = sets.bodyMassKg ? torquePerKg(s.peak_dnm / 10, sets.bodyMassKg) : null;
  const savedRef = useRef(false);

  useEffect(() => {
    if (savedRef.current) return;
    savedRef.current = true;
    sets.add({ summary: s, repPeaks, athx: null, verified: null, status: 'local', savedAt: new Date().toISOString() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.submitIsoSet(s, { bodyMassKg: sets.bodyMassKg ?? undefined });
      setResult({ athx: r.entry.athx, msg: r.reason, ok: r.entry.athx > 0 });
      sets.update((x) => x.summary.sid === s.sid && x.summary.dev === s.dev, { athx: r.entry.athx, verified: r.verified, status: r.entry.athx > 0 ? 'submitted' : 'rejected', note: r.reason });
    } catch (e) {
      setResult({ athx: 0, msg: (e as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header kicker="Set complete" title={`${EXERCISES.find((e) => e.id === cfg.exercise)?.label} · ${cfg.side === 'R' ? 'Right' : 'Left'}`} right={<Badge label={signed ? 'MACHINE-SIGNED' : 'UNSIGNED'} color={signed ? colors.good : colors.warn} />} />

      <Card glow={colors.volt} tone="high" style={{ marginBottom: 12 }}>
        <T v="label" color={colors.volt}>{result ? 'ATHX earned' : 'ATHX for this set'}</T>
        <Num value={(result ? result.athx : estimate.athx).toFixed(2)} unit="ATHX" size={44} color={colors.volt} />
        <T v="small" style={{ marginTop: 4 }}>{(s.work_j / 1000).toFixed(2)} kJ of mechanical work · {cfg.mode === 'isometric' ? 'isometric' : `${s.speed}°/s`}</T>
      </Card>

      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Peak torque" value={(s.peak_dnm / 10).toFixed(0)} unit="N·m" color={colors.concentric} /></Card>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Peak power" value={(s.peak_dw / 10).toFixed(0)} unit="W" color={colors.volt} /></Card>
      </Row>
      <Row gap={10} style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="Avg power" value={(s.avg_dw / 10).toFixed(0)} unit="W" /></Card>
        <Card style={{ flex: 1, padding: 12 }}><Stat label="ROM" value={(s.rom_dd / 10).toFixed(0)} unit="°" color={colors.lab} /></Card>
      </Row>

      <Card style={{ marginBottom: 12 }}>
        <T v="label" style={{ marginBottom: 8 }}>Peak torque by rep</T>
        <Bars values={repPeaks} labels={repPeaks.map((_, i) => String(i + 1))} color={colors.concentric} />
        <Divider />
        <KV k="Reps completed" v={`${s.reps}`} />
        <KV k="Set duration" v={`${(s.dur_ms / 1000).toFixed(1)} s`} />
        <KV k="Consistency (CV)" v={`${a.consistencyCv.toFixed(1)} %`} color={a.consistencyCv < 10 ? colors.good : colors.warn} />
        <KV k="Fatigue index" v={`${a.fatigueIndex.toFixed(1)} %`} />
        {nmkg !== null ? <KV k="Peak torque / body mass" v={`${nmkg} N·m/kg`} color={colors.lab} /> : null}
        {a.droppedFrames > 0 ? <KV k="Dropped BLE frames" v={`${a.droppedFrames}`} color={colors.warn} /> : null}
      </Card>

      {result ? (
        <Card tone="surface" style={{ marginBottom: 12 }}>
          <T v="body" color={result.ok ? colors.good : colors.warn}>{result.msg}</T>
        </Card>
      ) : null}

      {user && !result ? (
        <Button variant="volt" title={signed ? 'Claim ATHX for this set' : 'Submit set'} loading={busy} onPress={submit} />
      ) : null}
      {!user ? <T v="small" color={colors.warn} style={{ marginBottom: 10 }}>Sign in to earn ATHX. Demo sets are saved to your Lab history only.</T> : null}
      {!signed && user && !result ? <T v="small" style={{ marginTop: 8 }}>Unsigned sets (demo or unregistered machines) are recorded but don't pay ATHX.</T> : null}
      <Spacer h={10} />
      <Button variant="ghost" title="New set" onPress={onDone} />
    </Screen>
  );
}
