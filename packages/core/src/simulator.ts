// Physics-based simulators so every screen can be built, demoed and tested without
// hardware. They emit the exact same bytes/text as the real devices, so the whole
// BLE → parser → analytics → rewards pipeline is exercised.
import { encodeFrame, type IsoFrame, type IsoMode } from './protocols/isolink';

export interface IsoSimOptions {
  speedDps: number;
  mode: IsoMode;
  side: 'L' | 'R';
  reps: number;
  romDeg?: [number, number];
  /** Athlete's peak torque capacity at slow speed (N·m). */
  strengthNm?: number;
  hz?: number;
}

/**
 * Isokinetic knee-extension-style model: the dynamometer holds angular velocity
 * constant; torque follows a bell-shaped torque–angle curve that drops with speed
 * (force–velocity relationship) and with fatigue. Power = torque × ω (rad/s).
 */
export class IsoSimulator {
  private t = 0;
  private seq = 0;
  private rep = 0;
  private angle: number;
  private dir = 1;
  private pauseMs = 0;
  readonly hz: number;
  private rom: [number, number];
  private strength: number;

  constructor(private o: IsoSimOptions) {
    this.hz = o.hz ?? 50;
    this.rom = o.romDeg ?? [0, 95];
    this.angle = this.rom[1];
    this.dir = -1; // start flexed → extend
    this.strength = o.strengthNm ?? 220;
  }

  get done() {
    return this.rep >= this.o.reps;
  }

  /** Advance one tick; returns the 18-byte telemetry frame. */
  next(): Uint8Array {
    const dtMs = 1000 / this.hz;
    this.t += dtMs;
    const [lo, hi] = this.rom;
    let velocity = 0;
    let torque = 0;
    let phase: IsoFrame['phase'] = 'idle';

    if (this.done) {
      phase = 'idle';
    } else if (this.o.mode === 'isometric') {
      phase = 'isometric';
      const cycle = (this.t % 8000) / 8000;
      const on = cycle < 0.6;
      torque = on ? this.strength * 0.9 * Math.sin(Math.min(1, cycle / 0.15) * Math.PI / 2) : 0;
      if (!on && cycle > 0.99) this.rep++;
    } else if (this.pauseMs > 0) {
      this.pauseMs -= dtMs;
    } else {
      const speed = this.o.speedDps;
      velocity = speed * -this.dir; // extension positive
      this.angle += this.dir * speed * (dtMs / 1000);
      const span = hi - lo;
      const pos = (hi - this.angle) / span; // 0..1 through ROM
      const fatigue = Math.max(0.6, 1 - this.rep * 0.025);
      const fv = 1 / (1 + speed / 260); // slower = stronger
      const noise = 1 + (Math.random() - 0.5) * 0.05;
      const bell = Math.sin(Math.max(0, Math.min(1, this.dir < 0 ? pos : 1 - pos)) * Math.PI);
      const base = this.strength * fv * fatigue * noise;
      if (this.dir < 0) {
        phase = 'concentric';
        torque = base * bell;
      } else {
        phase = 'eccentric';
        torque = -base * 0.55 * bell; // flexors: weaker, opposite sign
      }
      if (this.angle <= lo) {
        this.angle = lo;
        this.dir = 1;
        this.pauseMs = 120;
      } else if (this.angle >= hi) {
        this.angle = hi;
        this.dir = -1;
        this.rep++;
        this.pauseMs = 250;
      }
    }

    const omega = (Math.abs(velocity) * Math.PI) / 180;
    const power = Math.abs(torque) * omega;
    return encodeFrame({
      seq: this.seq++ & 255,
      tMs: this.t,
      torqueNm: torque,
      velocityDps: velocity,
      angleDeg: this.angle,
      powerW: power,
      rep: this.rep,
      phase,
      side: this.o.side,
      safetyStop: false,
      calibrating: false,
    });
  }
}

/** Wristband sprint simulator: emits the same "D:x.xxm" / "x.xxm,done" text lines. */
export class SprintSimulator {
  private elapsed = 0;
  private finished = false;
  constructor(private meters: number, private targetSeconds = 4.6 + Math.random() * 0.8) {}
  /** Advance by dt seconds, returns lines to deliver. */
  tick(dt: number): string[] {
    if (this.finished) return [];
    this.elapsed += dt;
    // Acceleration curve: x(t) = d * (t/T)^1.35 roughly matches sprint profiles.
    const frac = Math.min(1, Math.pow(this.elapsed / this.targetSeconds, 1.35));
    const x = this.meters * frac;
    if (frac >= 1) {
      this.finished = true;
      return [`D:${x.toFixed(2)}m`, `${this.meters.toFixed(2)}m,done`];
    }
    return [`D:${x.toFixed(2)}m`];
  }
}
