// AthleteCoin wristband protocol (Nordic UART, UTF-8 text).
//
// Reverse-engineered from the shipped AthleteCoin + WristBand Android apps:
//   phone -> band   "distance,<meters>"   arm a timed distance run (10yd=9, 30yd=27, 40yd=37, 100m=100)
//                   "speed"               stream speed
//                   "steps_count"         stream step count
//                   "jump"                stream jumps
//                   {"cmd":"SET_ALARM",...} alarm JSON (not used here)
//   band -> phone   "D:12.34m"            distance progress in meters
//                   "37.00m,done"         run finished ("done" marks the finish line)
//                   "Speed:4.21"  /  "S:4.21"   speed in m/s
//                   "1234"                step count (steps mode)
//                   "<n>"                 jump value (jump mode)

export type WristbandMode = 'sprint' | 'speed' | 'steps' | 'jump';

export const SPRINT_DISTANCES = [
  { id: '10yd', label: '10 yd', meters: 9, yards: 10 },
  { id: '30yd', label: '30 yd', meters: 27, yards: 30 },
  { id: '40yd', label: '40 yd', meters: 37, yards: 40 },
  { id: '100m', label: '100 m', meters: 100, yards: 109.4 },
] as const;
export type SprintDistanceId = (typeof SPRINT_DISTANCES)[number]['id'];

export const MS_TO_MPH = 2.23694;
export const M_TO_YD = 1.09361;

export function wristbandCommand(mode: WristbandMode, distance?: SprintDistanceId): string {
  switch (mode) {
    case 'sprint': {
      const d = SPRINT_DISTANCES.find((x) => x.id === distance) ?? SPRINT_DISTANCES[2];
      return `distance,${d.meters}`;
    }
    case 'speed':
      return 'speed';
    case 'steps':
      return 'steps_count';
    case 'jump':
      return 'jump';
  }
}

export type WristbandEvent =
  | { type: 'distance'; meters: number }
  | { type: 'start'; atMs: number }
  | { type: 'finish'; meters: number; seconds: number }
  | { type: 'speed'; mps: number; mph: number }
  | { type: 'steps'; steps: number }
  | { type: 'jump'; value: number }
  | { type: 'raw'; text: string };

/** Stateful parser: feed each notification's text, get typed events back. */
export class WristbandParser {
  private startedAt: number | null = null;
  private lastMeters = 0;
  constructor(public mode: WristbandMode = 'sprint') {}

  reset(mode?: WristbandMode) {
    if (mode) this.mode = mode;
    this.startedAt = null;
    this.lastMeters = 0;
  }

  feed(raw: string, nowMs: number = Date.now()): WristbandEvent[] {
    const text = raw.trim();
    const events: WristbandEvent[] = [];
    if (!text) return events;

    const done = /done/i.test(text);
    const dMatch = text.match(/D:\s*([\d.]+)\s*m/i) ?? (done ? text.match(/([\d.]+)\s*m/i) : null);
    if (dMatch) {
      const meters = parseFloat(dMatch[1]);
      if (!Number.isNaN(meters)) {
        this.lastMeters = meters;
        if (meters > 0 && this.startedAt === null) {
          this.startedAt = nowMs;
          events.push({ type: 'start', atMs: nowMs });
        }
        events.push({ type: 'distance', meters });
      }
    }
    if (done) {
      if (this.startedAt !== null) {
        const seconds = Math.round((nowMs - this.startedAt) / 10) / 100;
        events.push({ type: 'finish', meters: this.lastMeters, seconds });
      }
      this.startedAt = null;
      return events;
    }
    if (dMatch) return events;

    const sMatch = text.match(/^(?:speed|s)\s*[:=]\s*([-+]?\d*\.?\d+)/i);
    if (sMatch || this.mode === 'speed') {
      const num = sMatch ? parseFloat(sMatch[1]) : firstNumber(text);
      if (num !== null && !Number.isNaN(num)) {
        events.push({ type: 'speed', mps: num, mph: round2(num * MS_TO_MPH) });
        return events;
      }
    }
    if (this.mode === 'steps') {
      const n = text.match(/(\d+)/);
      if (n) return [{ type: 'steps', steps: parseInt(n[1], 10) }];
    }
    if (this.mode === 'jump') {
      const n = firstNumber(text);
      if (n !== null) return [{ type: 'jump', value: n }];
    }
    events.push({ type: 'raw', text });
    return events;
  }
}

function firstNumber(text: string): number | null {
  const m = text.match(/[-+]?\d*\.?\d+/);
  return m ? parseFloat(m[0]) : null;
}
const round2 = (n: number) => Math.round(n * 100) / 100;
