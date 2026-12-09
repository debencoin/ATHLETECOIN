import type { IsoFrame, IsoSetSummary, IsoExercise, IsoMode } from './protocols/isolink';

export interface RepStat {
  rep: number;
  peakTorqueNm: number;
  peakPowerW: number;
  workJ: number;
  romDeg: number;
  phase: 'concentric' | 'eccentric' | 'isometric';
}

export interface CurvePoint {
  angle: number;
  torque: number;
}

export interface SeriesPoint {
  t: number;
  power: number;
  torque: number;
  velocity: number;
}

/**
 * Live analytics for one set on an isokinetic machine.
 * Work is the time-integral of power (trapezoid rule), which is what ATHX is earned on.
 */
export class IsoSetAnalyzer {
  workJ = 0;
  peakPowerW = 0;
  peakTorqueNm = 0;
  minAngle = Infinity;
  maxAngle = -Infinity;
  reps: RepStat[] = [];
  curve: CurvePoint[] = [];
  lastCurve: CurvePoint[] = [];
  series: SeriesPoint[] = [];
  droppedFrames = 0;
  frames = 0;
  firstT: number | null = null;
  lastT: number | null = null;
  activeMs = 0;
  safetyStop = false;

  private prev: IsoFrame | null = null;
  private repAcc: RepStat | null = null;
  private seriesEveryMs: number;
  private lastSeriesT = -Infinity;

  constructor(opts: { seriesEveryMs?: number } = {}) {
    this.seriesEveryMs = opts.seriesEveryMs ?? 50;
  }

  push(f: IsoFrame) {
    this.frames++;
    if (f.safetyStop) this.safetyStop = true;
    if (this.firstT === null) this.firstT = f.tMs;
    const p = this.prev;
    if (p) {
      const gap = (f.seq - p.seq + 256) % 256;
      if (gap > 1) this.droppedFrames += gap - 1;
      const dt = (f.tMs - p.tMs) / 1000;
      if (dt > 0 && dt < 1) {
        const e = ((p.powerW + f.powerW) / 2) * dt;
        this.workJ += e;
        if (f.phase !== 'idle') this.activeMs += dt * 1000;
        if (this.repAcc) this.repAcc.workJ += e;
      }
    }
    this.lastT = f.tMs;
    this.peakPowerW = Math.max(this.peakPowerW, f.powerW);
    this.peakTorqueNm = Math.max(this.peakTorqueNm, Math.abs(f.torqueNm));
    if (f.phase !== 'idle') {
      this.minAngle = Math.min(this.minAngle, f.angleDeg);
      this.maxAngle = Math.max(this.maxAngle, f.angleDeg);
    }

    // Rep bookkeeping: a new rep number closes the previous one.
    if (p && f.rep !== p.rep && this.repAcc) {
      this.reps.push(this.repAcc);
      this.lastCurve = this.curve;
      this.curve = [];
      this.repAcc = null;
    }
    if (f.phase !== 'idle') {
      if (!this.repAcc) {
        this.repAcc = { rep: f.rep + 1, peakTorqueNm: 0, peakPowerW: 0, workJ: 0, romDeg: 0, phase: f.phase };
        this.repAngle = [f.angleDeg, f.angleDeg];
      }
      this.repAcc.peakTorqueNm = Math.max(this.repAcc.peakTorqueNm, Math.abs(f.torqueNm));
      this.repAcc.peakPowerW = Math.max(this.repAcc.peakPowerW, f.powerW);
      this.repAngle = [Math.min(this.repAngle[0], f.angleDeg), Math.max(this.repAngle[1], f.angleDeg)];
      this.repAcc.romDeg = this.repAngle[1] - this.repAngle[0];
      this.curve.push({ angle: f.angleDeg, torque: f.torqueNm });
      if (this.curve.length > 600) this.curve.splice(0, this.curve.length - 600);
    }

    if (f.tMs - this.lastSeriesT >= this.seriesEveryMs) {
      this.series.push({ t: f.tMs, power: f.powerW, torque: f.torqueNm, velocity: f.velocityDps });
      if (this.series.length > 1200) this.series.splice(0, this.series.length - 1200);
      this.lastSeriesT = f.tMs;
    }
    this.prev = f;
  }

  private repAngle: [number, number] = [0, 0];

  get durationMs() {
    return this.firstT === null || this.lastT === null ? 0 : this.lastT - this.firstT;
  }
  get avgPowerW() {
    return this.activeMs > 0 ? this.workJ / (this.activeMs / 1000) : 0;
  }
  get romDeg() {
    return Number.isFinite(this.maxAngle - this.minAngle) ? this.maxAngle - this.minAngle : 0;
  }
  get repCount() {
    return this.prev?.rep ?? 0;
  }
  /** Coefficient of variation of rep peak torque (%). Lower = more consistent. */
  get consistencyCv() {
    const xs = this.reps.map((r) => r.peakTorqueNm);
    if (xs.length < 2) return 0;
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
    return m > 0 ? (sd / m) * 100 : 0;
  }
  /** Fatigue index: drop from best of first 3 reps to mean of last 3 (%). */
  get fatigueIndex() {
    const xs = this.reps.map((r) => r.workJ);
    if (xs.length < 4) return 0;
    const first = Math.max(...xs.slice(0, 3));
    const last = xs.slice(-3).reduce((a, b) => a + b, 0) / 3;
    return first > 0 ? Math.max(0, ((first - last) / first) * 100) : 0;
  }

  /** Unsigned summary in the same shape the firmware signs (used for demo/unsigned machines). */
  toSummary(meta: { dev: string; sid: string; ex: IsoExercise; mode: IsoMode; side: 'L' | 'R'; speed: number; start: number }): IsoSetSummary {
    return {
      t: 'set',
      v: 1,
      ...meta,
      dur_ms: Math.round(this.durationMs),
      reps: this.repCount,
      work_j: Math.round(this.workJ),
      peak_dw: Math.round(this.peakPowerW * 10),
      avg_dw: Math.round(this.avgPowerW * 10),
      peak_dnm: Math.round(this.peakTorqueNm * 10),
      rom_dd: Math.round(this.romDeg * 10),
    };
  }
}

/** Limb Symmetry Index: involved / uninvolved × 100. ≥90% is the common return-to-sport target. */
export function limbSymmetryIndex(involved: number, uninvolved: number): number {
  if (uninvolved <= 0) return 0;
  return Math.round((involved / uninvolved) * 1000) / 10;
}

/** Peak torque normalised to body weight (N·m/kg), a standard isokinetic report metric. */
export function torquePerKg(peakTorqueNm: number, bodyMassKg: number): number {
  return bodyMassKg > 0 ? Math.round((peakTorqueNm / bodyMassKg) * 100) / 100 : 0;
}
