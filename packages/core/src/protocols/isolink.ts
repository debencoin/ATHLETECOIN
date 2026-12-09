// ISO-Link: Bluetooth LE protocol for AthleteCoin isokinetic machines.
// Implemented by firmware/iso-ble-bridge (ESP32). Spec: docs/PROTOCOL.md
//
// Telemetry characteristic (notify): 18-byte little-endian frames
//   off size field        unit
//   0   u8   type         0xA1
//   1   u8   seq          wraps at 255 (dropped-frame detection)
//   2   u32  tMs          ms since set start
//   6   i16  torque       0.1 N·m
//   8   i16  velocity     0.1 deg/s (signed, + = extension)
//   10  i16  angle        0.1 deg
//   12  u16  power        0.1 W   (|torque| × |angular velocity in rad/s|)
//   14  u16  rep          completed reps
//   16  u8   phase        0 idle, 1 concentric, 2 eccentric, 3 isometric hold
//   17  u8   flags        bit0 right side, bit1 safety stop, bit2 calibrating
//
// Events characteristic (notify): newline-terminated JSON lines (hello/status/set).
// Command characteristic (write): UTF-8 text commands, see isoCommand().

export const FRAME_TYPE = 0xa1;
export const FRAME_SIZE = 18;

export type IsoPhase = 'idle' | 'concentric' | 'eccentric' | 'isometric';
const PHASES: IsoPhase[] = ['idle', 'concentric', 'eccentric', 'isometric'];

export interface IsoFrame {
  seq: number;
  tMs: number;
  torqueNm: number;
  velocityDps: number;
  angleDeg: number;
  powerW: number;
  rep: number;
  phase: IsoPhase;
  side: 'L' | 'R';
  safetyStop: boolean;
  calibrating: boolean;
}

export function decodeFrame(bytes: Uint8Array): IsoFrame | null {
  if (bytes.length < FRAME_SIZE || bytes[0] !== FRAME_TYPE) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = v.getUint8(17);
  return {
    seq: v.getUint8(1),
    tMs: v.getUint32(2, true),
    torqueNm: v.getInt16(6, true) / 10,
    velocityDps: v.getInt16(8, true) / 10,
    angleDeg: v.getInt16(10, true) / 10,
    powerW: v.getUint16(12, true) / 10,
    rep: v.getUint16(14, true),
    phase: PHASES[v.getUint8(16)] ?? 'idle',
    side: flags & 1 ? 'R' : 'L',
    safetyStop: !!(flags & 2),
    calibrating: !!(flags & 4),
  };
}

export function encodeFrame(f: IsoFrame): Uint8Array {
  const out = new Uint8Array(FRAME_SIZE);
  const v = new DataView(out.buffer);
  const clamp16 = (n: number) => Math.max(-32768, Math.min(32767, Math.round(n)));
  v.setUint8(0, FRAME_TYPE);
  v.setUint8(1, f.seq & 255);
  v.setUint32(2, Math.max(0, Math.round(f.tMs)) >>> 0, true);
  v.setInt16(6, clamp16(f.torqueNm * 10), true);
  v.setInt16(8, clamp16(f.velocityDps * 10), true);
  v.setInt16(10, clamp16(f.angleDeg * 10), true);
  v.setUint16(12, Math.max(0, Math.min(65535, Math.round(f.powerW * 10))), true);
  v.setUint16(14, f.rep & 0xffff, true);
  v.setUint8(16, Math.max(0, PHASES.indexOf(f.phase)));
  v.setUint8(17, (f.side === 'R' ? 1 : 0) | (f.safetyStop ? 2 : 0) | (f.calibrating ? 4 : 0));
  return out;
}

export type IsoMode = 'isokinetic' | 'isotonic' | 'isometric' | 'passive';
export type IsoExercise =
  | 'knee_ext_flex'
  | 'hip_flex_ext'
  | 'shoulder_int_ext'
  | 'shoulder_flex_ext'
  | 'elbow_flex_ext'
  | 'ankle_pf_df'
  | 'trunk_flex_ext';

export const EXERCISES: { id: IsoExercise; label: string; romDeg: [number, number] }[] = [
  { id: 'knee_ext_flex', label: 'Knee Ext / Flex', romDeg: [0, 100] },
  { id: 'hip_flex_ext', label: 'Hip Flex / Ext', romDeg: [-10, 110] },
  { id: 'shoulder_int_ext', label: 'Shoulder IR / ER', romDeg: [-70, 90] },
  { id: 'shoulder_flex_ext', label: 'Shoulder Flex / Ext', romDeg: [-40, 170] },
  { id: 'elbow_flex_ext', label: 'Elbow Flex / Ext', romDeg: [0, 140] },
  { id: 'ankle_pf_df', label: 'Ankle PF / DF', romDeg: [-20, 45] },
  { id: 'trunk_flex_ext', label: 'Trunk Flex / Ext', romDeg: [-20, 80] },
];

export const SPEED_PRESETS_DPS = [30, 60, 90, 120, 180, 240, 300] as const;

export type IsoCommand =
  | { cmd: 'HELLO' }
  | { cmd: 'START'; mode: IsoMode; speedDps: number; side: 'L' | 'R'; exercise: IsoExercise; reps: number }
  | { cmd: 'STOP' }
  | { cmd: 'PAUSE' }
  | { cmd: 'RESUME' }
  | { cmd: 'ZERO' }
  | { cmd: 'SPEED'; speedDps: number }
  /** Phone sets the bridge clock (ESP32 has no RTC) so signed summaries carry real time. */
  | { cmd: 'TIME'; unix: number };

export function isoCommand(c: IsoCommand): string {
  switch (c.cmd) {
    case 'START':
      return `START ${c.mode} ${Math.round(c.speedDps)} ${c.side} ${c.exercise} ${Math.round(c.reps)}\n`;
    case 'SPEED':
      return `SPEED ${Math.round(c.speedDps)}\n`;
    case 'TIME':
      return `TIME ${Math.floor(c.unix)}\n`;
    default:
      return `${c.cmd}\n`;
  }
}

/** Integer-only set summary produced and HMAC-signed by the machine firmware. */
export interface IsoSetSummary {
  t: 'set';
  v: 1;
  dev: string;
  sid: string;
  ex: IsoExercise | string;
  mode: IsoMode | string;
  side: 'L' | 'R';
  speed: number;
  start: number; // unix seconds
  dur_ms: number;
  reps: number;
  work_j: number;
  peak_dw: number; // 0.1 W
  avg_dw: number; // 0.1 W
  peak_dnm: number; // 0.1 N·m
  rom_dd: number; // 0.1 deg
  sig?: string; // hex HMAC-SHA256(deviceSecret, canonicalSummary(summary))
}

export const SUMMARY_FIELDS = [
  'v', 'dev', 'sid', 'ex', 'mode', 'side', 'speed', 'start', 'dur_ms', 'reps',
  'work_j', 'peak_dw', 'avg_dw', 'peak_dnm', 'rom_dd',
] as const;

/** The exact string the firmware signs. Keep in sync with firmware/iso-ble-bridge. */
export function canonicalSummary(s: IsoSetSummary): string {
  return SUMMARY_FIELDS.map((k) => String(s[k])).join('|');
}

export type IsoEvent =
  | { t: 'hello'; id: string; fw: string; model?: string; signed?: boolean }
  | { t: 'status'; state: 'idle' | 'armed' | 'running' | 'paused' | 'done' | 'fault'; msg?: string; speed?: number; mode?: string }
  | IsoSetSummary;

/** Re-assembles newline-terminated JSON lines that arrive split across BLE packets. */
export class LineAssembler {
  private buf = '';
  push(chunk: string): string[] {
    this.buf += chunk;
    if (this.buf.length > 8192) this.buf = this.buf.slice(-4096);
    const lines = this.buf.split('\n');
    this.buf = lines.pop() ?? '';
    return lines.map((l) => l.trim()).filter(Boolean);
  }
}

export function parseIsoEvent(line: string): IsoEvent | null {
  try {
    const o = JSON.parse(line);
    if (o && typeof o === 'object' && typeof o.t === 'string') return o as IsoEvent;
  } catch {
    /* ignore malformed line */
  }
  return null;
}
