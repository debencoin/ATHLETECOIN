import { useCallback, useEffect, useRef, useState } from 'react';
import { WristbandParser, utf8Decode, wristbandCommand, type SprintDistanceId, type WristbandMode } from '@athx/core';
import type { Connection } from '../ble/DeviceHub';

export interface SprintResult {
  sid: string;
  distance: SprintDistanceId;
  meters: number;
  seconds: number;
  topSpeedMph: number;
}

export function useWristband(conn: Connection | undefined) {
  const parser = useRef(new WristbandParser('sprint'));
  const [mode, setMode] = useState<WristbandMode>('sprint');
  const [distance, setDistance] = useState<SprintDistanceId>('40yd');
  const [meters, setMeters] = useState(0);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<SprintResult | null>(null);
  const [speedMph, setSpeedMph] = useState(0);
  const [topSpeedMph, setTopSpeedMph] = useState(0);
  const [steps, setSteps] = useState<number | null>(null);
  const [jumps, setJumps] = useState<number[]>([]);
  const [last, setLast] = useState('');
  const distRef = useRef(distance);
  distRef.current = distance;
  const prevMeters = useRef<{ m: number; t: number } | null>(null);
  const topRef = useRef(0);

  useEffect(() => {
    if (!conn) return;
    return conn.onData((_c, bytes) => {
      const text = utf8Decode(bytes);
      setLast(text.trim());
      const now = Date.now();
      for (const e of parser.current.feed(text, now)) {
        if (e.type === 'start') {
          setStartedAt(e.atMs);
          setRunning(true);
        } else if (e.type === 'distance') {
          setMeters(e.meters);
          // derive running speed from distance deltas
          const p = prevMeters.current;
          if (p && now > p.t && e.meters > p.m) {
            const mph = ((e.meters - p.m) / ((now - p.t) / 1000)) * 2.23694;
            if (mph < 30 && mph > topRef.current) {
              topRef.current = mph;
              setTopSpeedMph(mph);
            }
          }
          prevMeters.current = { m: e.meters, t: now };
        } else if (e.type === 'finish') {
          setRunning(false);
          setResult({
            sid: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
            distance: distRef.current,
            meters: e.meters,
            seconds: e.seconds,
            topSpeedMph: Math.round(topRef.current * 10) / 10,
          });
        } else if (e.type === 'speed') {
          setSpeedMph(e.mph);
          topRef.current = Math.max(topRef.current, e.mph);
          setTopSpeedMph(topRef.current);
        } else if (e.type === 'steps') setSteps(e.steps);
        else if (e.type === 'jump') setJumps((j) => [...j.slice(-19), e.value]);
      }
    });
  }, [conn]);

  const arm = useCallback(
    async (m: WristbandMode, d: SprintDistanceId = distance) => {
      if (!conn) throw new Error('Connect your band first');
      setMode(m);
      setDistance(d);
      parser.current.reset(m);
      prevMeters.current = null;
      setMeters(0);
      setResult(null);
      setRunning(false);
      setStartedAt(null);
      setTopSpeedMph(0);
      topRef.current = 0;
      await conn.write(wristbandCommand(m, d));
    },
    [conn, distance],
  );

  return { mode, distance, meters, running, startedAt, result, speedMph, topSpeedMph, steps, jumps, last, arm, setDistance };
}
