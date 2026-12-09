// Import sessions exported by licensed PC isokinetic software (Biodex, Humac/CSMi,
// Cybex, Kin-Com, Con-Trex, ...). Those programs can export a set's raw samples as
// CSV / TSV / ASCII text. Column names and units differ by vendor, so this parser
// finds the time/torque/velocity/position/power columns by name, converts units,
// recomputes power (P = |τ|·|ω|) and work (∫P dt), and counts reps.
// The SERVER re-runs this on the raw file before paying any ATHX.
import type { IsoSetSummary } from './protocols/isolink';

export interface ImportSample {
  t: number; // s
  torque: number; // N·m
  velocity: number; // deg/s
  angle: number; // deg
  power: number; // W
}

export interface ImportMeta {
  athlete?: string;
  side?: 'L' | 'R';
  speedDps?: number;
  exercise?: string;
  mode?: string;
  date?: string;
  raw: Record<string, string>;
}

export interface ImportResult {
  ok: boolean;
  /** angular = dynamometer (torque, °/s); linear = bar/press machines such as Ariel CES / Fast-Twitch (force, m/s). */
  motion: 'angular' | 'linear';
  error?: string;
  meta: ImportMeta;
  columns: { time?: string; torque?: string; velocity?: string; angle?: string; power?: string };
  units: { torque: 'Nm' | 'ft-lb' | 'N' | 'lb' | 'kg'; velocity: 'deg/s' | 'rad/s' | 'm/s' | 'in/s' | 'ft/s' | 'cm/s'; angle: 'deg' | 'rad' | 'mm'; time: 's' | 'ms' };
  sampleHz: number;
  samples: ImportSample[];
  warnings: string[];
  stats: {
    durationS: number;
    reps: number;
    workJ: number;
    peakPowerW: number;
    avgPowerW: number;
    peakTorqueNm: number;
    romDeg: number;
  };
}

const FTLB_TO_NM = 1.3558179483;
const RAD_TO_DEG = 57.29577951;
const MOVE_DPS = 8;
const MIN_REP_ROM = 15;

const LB_TO_N = 4.448222;
const COL = {
  force: /force|load|resist|\blbs?\b|newton|\(n\)|\[n\]/i,
  time: /^(time|t|sec|secs|seconds|ms|msec|elapsed|sample\s*time)\b|time/i,
  torque: /torque|moment|\btq\b|\bnm\b|ft[-\s]?lb/i,
  velocity: /vel|speed|deg\/s|°\/s|rad\/s/i,
  angle: /pos|angle|\bdeg\b|°$|rom|rad(?!\/)/i,
  power: /power|watt|\bw\b/i,
};

function splitRow(line: string, delim: string | RegExp): string[] {
  return line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));
}

function detectDelimiter(lines: string[]): string | RegExp {
  const sample = lines.slice(0, 60).join('\n');
  const count = (re: RegExp) => (sample.match(re) ?? []).length;
  const tabs = count(/\t/g);
  const commas = count(/,/g);
  const semis = count(/;/g);
  if (tabs >= commas && tabs >= semis && tabs > 0) return '\t';
  if (semis > commas) return ';';
  if (commas > 0) return ',';
  return /\s{2,}|\s+/;
}

const num = (s: string | undefined) => {
  if (s === undefined) return NaN;
  const m = s.replace(',', '.').match(/[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/);
  return m ? Number(m[0]) : NaN;
};

function parseMeta(lines: string[]): ImportMeta {
  const raw: Record<string, string> = {};
  for (const l of lines) {
    const m = l.match(/^\s*"?([A-Za-z][A-Za-z .\/#()_-]{1,40}?)"?\s*[:=,\t]\s*"?(.+?)"?\s*$/);
    if (m) raw[m[1].trim().toLowerCase()] = m[2].replace(/[,\t;]+$/, '').trim();
  }
  const find = (re: RegExp) => Object.entries(raw).find(([k]) => re.test(k))?.[1];
  const sideRaw = find(/(^|\s)(side|limb|leg|arm)$|^involved/) ?? '';
  const speedRaw = find(/(speed|velocity)/);
  const speed = speedRaw ? num(speedRaw) : NaN;
  return {
    athlete: find(/^(patient|subject|athlete|name|patient name|client|user|user name|id)$/),
    side: /^l|left/i.test(sideRaw) ? 'L' : /^r|right/i.test(sideRaw) ? 'R' : undefined,
    speedDps: Number.isFinite(speed) && speed > 0 ? (/rad/i.test(speedRaw ?? '') ? speed * RAD_TO_DEG : speed) : undefined,
    exercise: find(/^(pattern|joint|movement|exercise|protocol|test)$/),
    mode: find(/^(mode|contraction|test type)$/),
    date: find(/^(date|test date|session date)$/),
    raw,
  };
}

export function parseIsokineticExport(text: string): ImportResult {
  const warnings: string[] = [];
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim().length);
  const empty: ImportResult = {
    ok: false, motion: 'angular', meta: { raw: {} }, columns: {}, units: { torque: 'Nm', velocity: 'deg/s', angle: 'deg', time: 's' }, sampleHz: 0, samples: [], warnings,
    stats: { durationS: 0, reps: 0, workJ: 0, peakPowerW: 0, avgPowerW: 0, peakTorqueNm: 0, romDeg: 0 },
  };
  if (lines.length < 5) return { ...empty, error: 'File is empty or too short' };
  const delim = detectDelimiter(lines);

  // Header = first row with ≥2 recognisable column names followed by numeric rows.
  let headerIdx = -1;
  let header: string[] = [];
  for (let i = 0; i < Math.min(lines.length - 1, 200); i++) {
    const cells = splitRow(lines[i], delim);
    const hits = (['torque', 'force', 'velocity', 'angle', 'time', 'power'] as const).filter((k) => cells.some((c) => COL[k].test(c) && !/^-?[\d.]+$/.test(c))).length;
    const next = splitRow(lines[i + 1], delim);
    if (hits >= 2 && next.filter((c) => Number.isFinite(num(c))).length >= 2) {
      headerIdx = i;
      header = cells;
      break;
    }
  }
  if (headerIdx < 0) return { ...empty, error: 'Could not find columns. Export raw data with Time, Torque, Velocity and Position columns.' };

  const meta = parseMeta(lines.slice(0, headerIdx));
  const used = new Set<number>();
  const pick = (re: RegExp, avoid?: RegExp) => {
    const i = header.findIndex((h, k) => !used.has(k) && re.test(h) && !(avoid && avoid.test(h)));
    if (i >= 0) used.add(i);
    return i;
  };
  const iPow = pick(COL.power, /torque|force/i);
  let iTq = pick(COL.torque, /power/i);
  let motion: 'angular' | 'linear' = 'angular';
  if (iTq < 0) {
    iTq = pick(COL.force, /power/i);
    if (iTq >= 0) motion = 'linear';
  }
  const iVel = pick(COL.velocity);
  const iAng = pick(COL.angle);
  const iTime = pick(COL.time);
  if (iTq < 0) return { ...empty, meta, error: 'No torque or force column found' };
  if (iVel < 0 && iAng < 0) return { ...empty, meta, error: 'Need a velocity or position column' };

  const hTq = header[iTq] ?? '';
  const hVel = iVel >= 0 ? header[iVel] : '';
  const hAng = iAng >= 0 ? header[iAng] : '';
  const hTime = iTime >= 0 ? header[iTime] : '';
  const linVel = (h: string): ImportResult['units']['velocity'] =>
    /in(ch)?(es)?\s*\/\s*s|ips/i.test(h) ? 'in/s' : /ft\s*\/\s*s|fps/i.test(h) ? 'ft/s' : /cm\s*\/\s*s/i.test(h) ? 'cm/s' : 'm/s';
  const units: ImportResult['units'] =
    motion === 'angular'
      ? {
          torque: /ft[-\s.]?lb|lb[-\s.]?ft/i.test(hTq) ? 'ft-lb' : 'Nm',
          velocity: /rad/i.test(hVel) ? 'rad/s' : 'deg/s',
          angle: /rad/i.test(hAng) && !/deg/i.test(hAng) ? 'rad' : 'deg',
          time: /\bms\b|msec|milli/i.test(hTime) ? 'ms' : 's',
        }
      : {
          torque: /\blbs?\b|pound/i.test(hTq) ? 'lb' : /\bkg\b/i.test(hTq) ? 'kg' : 'N',
          velocity: linVel(hVel),
          angle: 'mm',
          time: /\bms\b|msec|milli/i.test(hTime) ? 'ms' : 's',
        };
  if (motion === 'angular' && units.torque === 'Nm' && !/n[\s.·-]?m/i.test(hTq)) warnings.push(`Torque units not stated in "${hTq}", assuming N·m`);
  if (motion === 'linear' && units.torque === 'N' && !/\bn\b|newton/i.test(hTq)) warnings.push(`Force units not stated in "${hTq}", assuming newtons`);
  if (motion === 'linear' && hVel && !/\//.test(hVel)) warnings.push(`Velocity units not stated in "${hVel}", assuming m/s`);
  // Linear machines: velocity is stored as mm/s and position as mm so the same rep logic applies.
  const VEL_TO_MMS = { 'm/s': 1000, 'in/s': 25.4, 'ft/s': 304.8, 'cm/s': 10 } as Record<string, number>;
  const posToMm = /\bin(ch)?(es)?\b/i.test(hAng) ? 25.4 : /\bcm\b/i.test(hAng) ? 10 : /\bmm\b/i.test(hAng) ? 1 : 1000; // default metres

  // Sample rate fallback from metadata
  const rateMeta = Object.entries(meta.raw).find(([k]) => /sample.?rate|frequency|hz/.test(k))?.[1];
  let sampleHz = rateMeta ? num(rateMeta) : NaN;

  const samples: ImportSample[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const c = splitRow(lines[i], delim);
    let torque = num(c[iTq]);
    if (!Number.isFinite(torque)) continue;
    if (units.torque === 'ft-lb') torque *= FTLB_TO_NM;
    if (units.torque === 'lb') torque *= LB_TO_N;
    if (units.torque === 'kg') torque *= 9.80665;
    let angle = iAng >= 0 ? num(c[iAng]) : NaN;
    if (units.angle === 'rad') angle *= RAD_TO_DEG;
    if (motion === 'linear') angle *= posToMm;
    let velocity = iVel >= 0 ? num(c[iVel]) : NaN;
    if (units.velocity === 'rad/s') velocity *= RAD_TO_DEG;
    if (motion === 'linear') velocity *= VEL_TO_MMS[units.velocity] ?? 1000;
    let t = iTime >= 0 ? num(c[iTime]) : NaN;
    if (units.time === 'ms') t /= 1000;
    const power = iPow >= 0 ? num(c[iPow]) : NaN;
    samples.push({ t, torque, velocity, angle, power });
  }
  if (samples.length < 20) return { ...empty, meta, units, error: 'Not enough data rows' };

  // Time base
  if (samples.some((s) => !Number.isFinite(s.t))) {
    if (!Number.isFinite(sampleHz) || sampleHz <= 0) {
      sampleHz = 100;
      warnings.push('No time column or sample rate, assuming 100 Hz');
    }
    samples.forEach((s, k) => (s.t = k / sampleHz));
  } else {
    const dt = (samples[samples.length - 1].t - samples[0].t) / (samples.length - 1);
    sampleHz = dt > 0 ? Math.round(1 / dt) : 100;
    const t0 = samples[0].t;
    samples.forEach((s) => (s.t -= t0));
  }
  // Velocity from position if missing
  if (iVel < 0) {
    for (let k = 0; k < samples.length; k++) {
      const a = samples[Math.max(0, k - 1)];
      const b = samples[Math.min(samples.length - 1, k + 1)];
      samples[k].velocity = b.t > a.t ? (b.angle - a.angle) / (b.t - a.t) : 0;
    }
    warnings.push('Velocity derived from position');
  }
  if (iAng < 0) {
    let ang = 0;
    samples.forEach((s, k) => {
      if (k) ang += s.velocity * (s.t - samples[k - 1].t);
      s.angle = ang;
    });
    warnings.push('Position integrated from velocity');
  }
  // Power: recompute from physics; vendor power columns are only used if they agree.
  let disagree = 0;
  for (const s of samples) {
    // angular: P = τ·ω (rad/s) · linear: P = F·v (m/s)
    const p = motion === 'angular' ? Math.abs(s.torque) * Math.abs(s.velocity / RAD_TO_DEG) : Math.abs(s.torque) * Math.abs(s.velocity / 1000);
    if (Number.isFinite(s.power) && Math.abs(s.power - p) > Math.max(5, 0.15 * p)) disagree++;
    s.power = p;
  }
  if (iPow >= 0 && disagree > samples.length * 0.2) warnings.push('Exported power column ignored (recomputed from torque/force × velocity)');

  const stats = computeStats(samples);
  if (stats.reps === 0) warnings.push('No full repetitions detected');
  return { ok: true, motion, meta, columns: { time: hTime || undefined, torque: hTq, velocity: hVel || undefined, angle: hAng || undefined, power: iPow >= 0 ? header[iPow] : undefined }, units, sampleHz, samples, warnings, stats };
}

export function computeStats(samples: ImportSample[]) {
  let workJ = 0, activeS = 0, peakPowerW = 0, peakTorqueNm = 0, minA = Infinity, maxA = -Infinity, reps = 0;
  let strokeDir = 0, strokeStart = 0, sawExt = false;
  for (let k = 0; k < samples.length; k++) {
    const s = samples[k];
    if (k) {
      const dt = s.t - samples[k - 1].t;
      if (dt > 0 && dt < 1) {
        workJ += ((s.power + samples[k - 1].power) / 2) * dt;
        if (Math.abs(s.velocity) > MOVE_DPS) activeS += dt;
      }
    }
    peakPowerW = Math.max(peakPowerW, s.power);
    peakTorqueNm = Math.max(peakTorqueNm, Math.abs(s.torque));
    const moving = Math.abs(s.velocity) > MOVE_DPS;
    if (moving) {
      minA = Math.min(minA, s.angle);
      maxA = Math.max(maxA, s.angle);
    }
    const dir = moving ? Math.sign(s.velocity) : 0;
    if (dir !== strokeDir) {
      if (strokeDir !== 0 && Math.abs(s.angle - strokeStart) >= MIN_REP_ROM) {
        if (strokeDir > 0) sawExt = true;
        else if (sawExt) {
          reps++;
          sawExt = false;
        }
      }
      if (dir !== 0) strokeStart = s.angle;
      strokeDir = dir;
    }
  }
  // Close the stroke that is still open when the file ends.
  if (strokeDir < 0 && sawExt && samples.length && Math.abs(samples[samples.length - 1].angle - strokeStart) >= MIN_REP_ROM) reps++;
  // Concentric-only protocols (no return stroke) — count extension strokes instead.
  if (reps === 0 && sawExt) reps = 1;
  const durationS = samples.length ? samples[samples.length - 1].t - samples[0].t : 0;
  return {
    durationS,
    reps,
    workJ,
    peakPowerW,
    avgPowerW: activeS > 0 ? workJ / activeS : 0,
    peakTorqueNm,
    romDeg: Number.isFinite(maxA - minA) ? maxA - minA : 0,
  };
}

/** Normalise vendor exercise names to ISO Connect's ids. */
export function guessExercise(s?: string): string {
  const x = (s ?? '').toLowerCase();
  if (/knee/.test(x)) return 'knee_ext_flex';
  if (/hip/.test(x)) return 'hip_flex_ext';
  if (/shoulder/.test(x) && /(int|ext).*rot|ir|er/.test(x)) return 'shoulder_int_ext';
  if (/shoulder/.test(x)) return 'shoulder_flex_ext';
  if (/elbow/.test(x)) return 'elbow_flex_ext';
  if (/ankle/.test(x)) return 'ankle_pf_df';
  if (/trunk|back/.test(x)) return 'trunk_flex_ext';
  return 'knee_ext_flex';
}

/** Build the same summary shape machines sign, from an imported file. */
export function importToSummary(r: ImportResult, o: { dev: string; sid: string; start: number; side?: 'L' | 'R'; speed?: number; exercise?: string }): IsoSetSummary {
  return {
    t: 'set',
    v: 1,
    dev: o.dev,
    sid: o.sid,
    ex: o.exercise ?? guessExercise(r.meta.exercise),
    mode: (r.meta.mode ?? 'isokinetic').toLowerCase().includes('isom') ? 'isometric' : 'isokinetic',
    side: o.side ?? r.meta.side ?? 'R',
    speed: Math.round(o.speed ?? r.meta.speedDps ?? 0),
    start: o.start,
    dur_ms: Math.round(r.stats.durationS * 1000),
    reps: r.stats.reps,
    work_j: Math.round(r.stats.workJ),
    peak_dw: Math.round(r.stats.peakPowerW * 10),
    avg_dw: Math.round(r.stats.avgPowerW * 10),
    peak_dnm: Math.round(r.stats.peakTorqueNm * 10),
    rom_dd: Math.round(r.stats.romDeg * 10),
  };
}

/** Synthetic Biodex-style raw export for tests & demo. */
export function sampleExportCsv(opts: { reps?: number; speed?: number; ftlb?: boolean; athlete?: string; side?: 'Left' | 'Right' } = {}): string {
  const reps = opts.reps ?? 5;
  const speed = opts.speed ?? 60;
  const hz = 100;
  const rows: string[] = [];
  rows.push(`Patient Name: ${opts.athlete ?? 'demo_athlete'}`, `Date: 2026-12-09`, `Pattern: Knee Extension/Flexion`, `Involved Side: ${opts.side ?? 'Right'}`, `Speed: ${speed} deg/sec`, `Mode: Isokinetic`, `Sample Rate: ${hz} Hz`, '');
  rows.push(`Time (sec),Torque (${opts.ftlb ? 'ft-lbs' : 'N-M'}),Velocity (deg/sec),Position (deg)`);
  let ang = 90, dir = -1, t = 0, done = 0, pause = 0;
  while (done < reps) {
    let vel = 0, tq = 0;
    if (pause > 0) pause--;
    else {
      ang += dir * speed / hz;
      vel = -dir * speed;
      const pos = Math.max(0, Math.min(1, (90 - ang) / 90));
      const bell = Math.sin((dir < 0 ? pos : 1 - pos) * Math.PI);
      tq = (dir < 0 ? 180 : -95) * bell / (1 + speed / 260);
      if (ang <= 0) { ang = 0; dir = 1; pause = 10; }
      else if (ang >= 90) { ang = 90; dir = -1; done++; pause = 20; }
    }
    const tqOut = opts.ftlb ? tq / FTLB_TO_NM : tq;
    rows.push(`${t.toFixed(2)},${tqOut.toFixed(1)},${vel.toFixed(1)},${ang.toFixed(1)}`);
    t += 1 / hz;
  }
  return rows.join('\r\n');
}
