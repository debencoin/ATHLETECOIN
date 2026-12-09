// Import sessions from licensed PC isokinetic software (Biodex, Humac, Cybex…).
// Runs in the web app on the clinic computer: export the set as a raw-data
// CSV/TXT, drop it here, check the numbers, and the athlete is credited ATHX.
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, EXERCISES, estimateAthxFromWork, guessExercise, parseIsokineticExport, sampleExportCsv, type ImportResult } from '@athx/core';
import { Badge, Button, Card, Chip, Header, Icon, Input, KV, LineChart, Num, Row, Screen, Segmented, Spacer, T, useAuth } from '@athx/mobile-kit';

const STATION_KEY = 'iso.station.key.v1';

interface Item {
  id: string;
  fileName: string;
  text: string;
  parsed: ImportResult;
  athlete: string;
  side: 'L' | 'R';
  speed: string;
  exercise: string;
  status: 'ready' | 'uploading' | 'done' | 'error';
  msg?: string;
  athx?: number;
}

function toItem(fileName: string, text: string, defaultAthlete: string): Item {
  const parsed = parseIsokineticExport(text);
  return {
    id: `${fileName}-${Math.random().toString(36).slice(2, 8)}`,
    fileName,
    text,
    parsed,
    athlete: parsed.meta.athlete && !/^\d+$/.test(parsed.meta.athlete) ? parsed.meta.athlete : defaultAthlete,
    side: parsed.meta.side ?? 'R',
    speed: parsed.meta.speedDps ? String(Math.round(parsed.meta.speedDps)) : '',
    exercise: guessExercise(parsed.meta.exercise),
    status: parsed.ok ? 'ready' : 'error',
    msg: parsed.ok ? undefined : parsed.error,
  };
}

export function ImportScreen() {
  const { api } = useAuth();
  const [stationKey, setStationKey] = useState('');
  const [station, setStation] = useState<{ id: string; label?: string } | null>(null);
  const [stationErr, setStationErr] = useState<string | null>(null);
  const [defaultAthlete, setDefaultAthlete] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const web = Platform.OS === 'web';

  useEffect(() => {
    AsyncStorage.getItem(STATION_KEY).then((k) => {
      if (k) {
        setStationKey(k);
        api.stationMe(k).then((r) => setStation(r.station)).catch(() => undefined);
      }
    });
  }, [api]);

  const addFiles = useCallback(
    async (files: { name: string; text: () => Promise<string> }[]) => {
      const next: Item[] = [];
      for (const f of files) next.push(toItem(f.name, await f.text(), defaultAthlete));
      setItems((prev) => [...next, ...prev]);
    },
    [defaultAthlete],
  );

  // Drag & drop anywhere on the page (web)
  useEffect(() => {
    if (!web) return;
    const doc = (globalThis as any).document;
    if (!doc) return;
    const over = (e: any) => { e.preventDefault(); setDragging(true); };
    const leave = () => setDragging(false);
    const drop = (e: any) => {
      e.preventDefault();
      setDragging(false);
      const files = Array.from(e.dataTransfer?.files ?? []) as any[];
      addFiles(files.map((f) => ({ name: f.name, text: () => f.text() })));
    };
    doc.addEventListener('dragover', over);
    doc.addEventListener('dragleave', leave);
    doc.addEventListener('drop', drop);
    return () => {
      doc.removeEventListener('dragover', over);
      doc.removeEventListener('dragleave', leave);
      doc.removeEventListener('drop', drop);
    };
  }, [web, addFiles]);

  const pickFiles = () => {
    const doc = (globalThis as any).document;
    const input = doc.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.csv,.txt,.tsv,.dat,.asc,text/plain,text/csv';
    input.onchange = () => addFiles(Array.from(input.files ?? []).map((f: any) => ({ name: f.name, text: () => f.text() })));
    input.click();
  };

  const saveStation = async () => {
    setStationErr(null);
    try {
      const r = await api.stationMe(stationKey.trim());
      setStation(r.station);
      await AsyncStorage.setItem(STATION_KEY, stationKey.trim());
    } catch (e) {
      setStation(null);
      setStationErr((e as Error).message);
    }
  };

  const patch = (id: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const upload = async (it: Item) => {
    if (!station) return patch(it.id, { status: 'error', msg: 'Add a valid station key first' });
    if (!it.athlete.trim()) return patch(it.id, { msg: 'Enter the athlete’s AthleteCoin username' });
    patch(it.id, { status: 'uploading', msg: undefined });
    try {
      const r = await api.stationImport(stationKey.trim(), {
        athlete: it.athlete.trim(),
        fileName: it.fileName,
        text: it.text,
        side: it.side,
        speed: it.speed ? Number(it.speed) : undefined,
        exercise: it.exercise,
      });
      patch(it.id, { status: 'done', athx: r.entry.athx, msg: `${r.entry.athx > 0 ? `+${r.entry.athx} ATHX to @${r.athlete}` : r.entry.note}` });
    } catch (e) {
      patch(it.id, { status: 'error', msg: (e as Error).message });
    }
  };

  return (
    <Screen>
      <Header kicker="Clinic PC" title="Import from your isokinetic software" right={station ? <Badge label={station.label ?? station.id} color={colors.good} /> : undefined} />

      {!web ? (
        <Card tone="surface" style={{ marginBottom: 14 }}>
          <T v="body">Importing runs in the ISO Connect web app on your clinic computer, next to your licensed software. Open it in Chrome or Edge there.</T>
        </Card>
      ) : null}

      <Card style={{ marginBottom: 14 }}>
        <T v="label" style={{ marginBottom: 6 }}>How it works</T>
        <T v="small" style={{ lineHeight: 20 }}>
          1. In your licensed software export the set as raw data. Fast-Twitch / Ariel CES: turn on the DATABASE exercise option, which writes each session to an ASCII text file. Biodex, Humac, Cybex: export raw data (time, torque, velocity, position).{'\n'}
          2. Drop the files here, or point the ATHX PC agent at the export folder to upload them automatically.{'\n'}
          3. We recompute power (force × velocity, or torque × angular velocity) and work from the raw data and credit the athlete's ATHX.
        </T>
      </Card>

      <Card style={{ marginBottom: 14 }}>
        <T v="label" style={{ marginBottom: 8 }}>Station key (from your AthleteCoin admin)</T>
        <Row gap={8} align="flex-start">
          <View style={{ flex: 1 }}>
            <Input placeholder="tucson-clinic.xxxxxxxx" value={stationKey} onChangeText={setStationKey} secureTextEntry={!!station} />
          </View>
          <Button small title={station ? 'Change' : 'Verify'} onPress={saveStation} style={{ marginTop: 6 }} />
        </Row>
        {stationErr ? <T v="small" color={colors.bad}>{stationErr}</T> : null}
        <Spacer h={6} />
        <T v="label" style={{ marginBottom: 8 }}>Default athlete (AthleteCoin username)</T>
        <Input placeholder="used when the file doesn't name the athlete" value={defaultAthlete} onChangeText={setDefaultAthlete} />
      </Card>

      {web ? (
        <Card glow={dragging ? colors.lab : undefined} tone={dragging ? 'high' : 'surface'} style={{ marginBottom: 14, alignItems: 'center', paddingVertical: 28, borderStyle: 'dashed', borderWidth: 1.5, borderColor: dragging ? colors.lab : colors.border }}>
          <Icon.upload color={colors.lab} size={36} />
          <T v="h3" style={{ marginTop: 10 }}>Drop export files here</T>
          <T v="small" style={{ marginTop: 4 }}>.csv · .txt · .tsv · .dat — several at once is fine</T>
          <Row gap={10} style={{ marginTop: 14 }}>
            <Button small title="Choose files" onPress={pickFiles} />
            <Button small variant="ghost" title="Try a sample file" onPress={() => addFiles([{ name: 'sample-biodex-export.csv', text: async () => sampleExportCsv({ reps: 8, speed: 60, athlete: defaultAthlete || 'demo_athlete' }) }])} />
          </Row>
        </Card>
      ) : null}

      {items.map((it) => (
        <ImportCard key={it.id} it={it} onChange={(p) => patch(it.id, p)} onUpload={() => upload(it)} onRemove={() => setItems((xs) => xs.filter((x) => x.id !== it.id))} canUpload={!!station} />
      ))}
    </Screen>
  );
}

function ImportCard({ it, onChange, onUpload, onRemove, canUpload }: { it: Item; onChange: (p: Partial<Item>) => void; onUpload: () => void; onRemove: () => void; canUpload: boolean }) {
  const p = it.parsed;
  const s = p.stats;
  const series = p.samples.length ? downsample(p.samples.map((x) => x.power), 240) : [];
  const torque = p.samples.length ? downsample(p.samples.map((x) => x.torque), 240) : [];
  return (
    <Card style={{ marginBottom: 12 }} glow={it.status === 'done' ? colors.good : it.status === 'error' ? colors.bad : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T v="h3" numberOfLines={1}>{it.fileName}</T>
          {p.ok ? <T v="small">{p.samples.length.toLocaleString()} samples · {p.sampleHz} Hz · torque in {p.units.torque} · {p.columns.torque}</T> : null}
        </View>
        <Badge label={it.status.toUpperCase()} color={it.status === 'done' ? colors.good : it.status === 'error' ? colors.bad : colors.lab} />
      </Row>
      {p.ok ? (
        <>
          <Spacer h={12} />
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            <MiniStat label="Reps" value={String(s.reps)} />
            <MiniStat label={p.motion === 'linear' ? 'Peak force' : 'Peak torque'} value={`${s.peakTorqueNm.toFixed(0)} ${p.motion === 'linear' ? 'N' : 'N·m'}`} color={colors.concentric} />
            <MiniStat label="Peak power" value={`${s.peakPowerW.toFixed(0)} W`} color={colors.volt} />
            <MiniStat label="Avg power" value={`${s.avgPowerW.toFixed(0)} W`} />
            <MiniStat label="Work" value={`${(s.workJ / 1000).toFixed(2)} kJ`} />
            <MiniStat label={p.motion === 'linear' ? 'Stroke' : 'ROM'} value={p.motion === 'linear' ? `${(s.romDeg / 10).toFixed(0)} cm` : `${s.romDeg.toFixed(0)}°`} color={colors.lab} />
          </Row>
          <Spacer h={10} />
          <LineChart series={[{ data: series, color: colors.volt }, { data: torque, color: colors.concentric, width: 1.5 }]} height={110} zeroLine fill />
          <Row gap={14} style={{ marginTop: 4 }}>
            <T v="small" color={colors.volt}>● Power W</T>
            <T v="small" color={colors.concentric}>● {p.motion === 'linear' ? 'Force N' : 'Torque N·m'}</T>
          </Row>
          {p.warnings.map((w) => <T key={w} v="small" color={colors.warn} style={{ marginTop: 4 }}>⚠ {w}</T>)}
          <Spacer h={12} />
          <Row gap={10} align="flex-start" style={{ flexWrap: 'wrap' }}>
            <View style={{ flex: 2, minWidth: 180 }}>
              <T v="label" style={{ marginBottom: 6 }}>Athlete</T>
              <Input placeholder="AthleteCoin username" value={it.athlete} onChangeText={(athlete) => onChange({ athlete })} />
            </View>
            <View style={{ flex: 1, minWidth: 120 }}>
              <T v="label" style={{ marginBottom: 6 }}>Side</T>
              <Segmented<'L' | 'R'> value={it.side} onChange={(side) => onChange({ side })} options={[{ label: 'L', value: 'L' }, { label: 'R', value: 'R' }]} />
            </View>
            <View style={{ flex: 1, minWidth: 100 }}>
              <T v="label" style={{ marginBottom: 6 }}>Speed °/s</T>
              <Input placeholder="60" keyboardType="numeric" value={it.speed} onChangeText={(speed) => onChange({ speed })} />
            </View>
          </Row>
          <Row gap={6} style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            {EXERCISES.map((e) => <Chip key={e.id} label={e.label} on={it.exercise === e.id} onPress={() => onChange({ exercise: e.id })} />)}
          </Row>
          <KV k="Estimated ATHX" v={`${estimateAthxFromWork(s.workJ)} ATHX`} color={colors.volt} />
        </>
      ) : null}
      {it.msg ? <T v="body" color={it.status === 'done' ? colors.good : colors.warn} style={{ marginTop: 8 }}>{it.msg}</T> : null}
      <Spacer h={10} />
      <Row gap={10}>
        {p.ok && it.status !== 'done' ? <Button small variant="volt" title="Upload & credit ATHX" loading={it.status === 'uploading'} disabled={!canUpload} onPress={onUpload} /> : null}
        <Button small variant="ghost" title="Remove" onPress={onRemove} />
      </Row>
      {!canUpload && p.ok && it.status !== 'done' ? <T v="small" style={{ marginTop: 6 }}>Verify the station key to upload.</T> : null}
    </Card>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, minWidth: 110, borderWidth: 1, borderColor: colors.border }}>
      <T v="label" style={{ fontSize: 9 }}>{label}</T>
      <Num value={value} size={18} color={color ?? colors.text} />
    </View>
  );
}

function downsample(xs: number[], n: number): number[] {
  if (xs.length <= n) return xs;
  const step = xs.length / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step);
    const b = Math.floor((i + 1) * step);
    let m = xs[a];
    for (let k = a; k < b; k++) if (Math.abs(xs[k]) > Math.abs(m)) m = xs[k];
    out.push(m);
  }
  return out;
}
