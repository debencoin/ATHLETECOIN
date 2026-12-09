import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IsoSetAnalyzer, LineAssembler, decodeFrame, isoCommand, parseIsoEvent, utf8Decode, estimateAthxFromWork,
  type IsoEvent, type IsoExercise, type IsoFrame, type IsoMode, type IsoSetSummary,
} from '@athx/core';
import type { Connection } from '../ble/DeviceHub';

export interface IsoSetConfig {
  mode: IsoMode;
  speedDps: number;
  side: 'L' | 'R';
  exercise: IsoExercise;
  reps: number;
}

export type MachineState = 'idle' | 'armed' | 'running' | 'paused' | 'done' | 'fault';

export interface IsoLive {
  frame: IsoFrame | null;
  workJ: number;
  athxEstimate: number;
  peakPowerW: number;
  peakTorqueNm: number;
  avgPowerW: number;
  reps: number;
  romDeg: number;
  elapsedMs: number;
}

/** Drives one machine connection: START/STOP, live analytics at ~15 fps, signed summary. */
export function useIsoSession(conn: Connection | undefined) {
  const analyzer = useRef(new IsoSetAnalyzer());
  const lines = useRef(new LineAssembler());
  const latest = useRef<IsoFrame | null>(null);
  const [state, setState] = useState<MachineState>('idle');
  const [hello, setHello] = useState<Extract<IsoEvent, { t: 'hello' }> | null>(null);
  const [summary, setSummary] = useState<IsoSetSummary | null>(null);
  const [live, setLive] = useState<IsoLive | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!conn) return;
    const off = conn.onData((channel, bytes) => {
      if (channel === 'telemetry') {
        const f = decodeFrame(bytes);
        if (f) {
          analyzer.current.push(f);
          latest.current = f;
        }
      } else if (channel === 'events') {
        for (const line of lines.current.push(utf8Decode(bytes))) {
          const ev = parseIsoEvent(line);
          if (!ev) continue;
          if (ev.t === 'hello') setHello(ev);
          else if (ev.t === 'status') setState(ev.state);
          else if (ev.t === 'set') setSummary(ev);
        }
      }
    });
    conn
      .write(isoCommand({ cmd: 'TIME', unix: Date.now() / 1000 }))
      .then(() => conn.write(isoCommand({ cmd: 'HELLO' })))
      .catch(() => undefined);
    return off;
  }, [conn]);

  // Throttled UI refresh
  useEffect(() => {
    const id = setInterval(() => {
      const a = analyzer.current;
      if (!latest.current) return;
      setLive({
        frame: latest.current,
        workJ: a.workJ,
        athxEstimate: estimateAthxFromWork(a.workJ),
        peakPowerW: a.peakPowerW,
        peakTorqueNm: a.peakTorqueNm,
        avgPowerW: a.avgPowerW,
        reps: a.repCount,
        romDeg: a.romDeg,
        elapsedMs: a.durationMs,
      });
      setTick((t) => t + 1);
    }, 66);
    return () => clearInterval(id);
  }, []);

  const start = useCallback(
    async (cfg: IsoSetConfig) => {
      if (!conn) throw new Error('No machine connected');
      analyzer.current = new IsoSetAnalyzer();
      latest.current = null;
      setLive(null);
      setSummary(null);
      setState('armed');
      await conn.write(isoCommand({ cmd: 'START', speedDps: cfg.speedDps, mode: cfg.mode, side: cfg.side, exercise: cfg.exercise, reps: cfg.reps }));
    },
    [conn],
  );

  const stop = useCallback(async () => {
    await conn?.write(isoCommand({ cmd: 'STOP' }));
    setState('idle');
  }, [conn]);

  return { state, hello, summary, live, analyzer: analyzer.current, tick, start, stop };
}
