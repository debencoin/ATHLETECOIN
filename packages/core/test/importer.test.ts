import { describe, it, expect } from 'vitest';
import { parseIsokineticExport, sampleExportCsv, importToSummary, isoSetReward } from '../src';

describe('PC isokinetic export import', () => {
  it('parses a Biodex-style CSV with metadata', () => {
    const r = parseIsokineticExport(sampleExportCsv({ reps: 5, speed: 60, athlete: 'john_doe', side: 'Left' }));
    expect(r.ok).toBe(true);
    expect(r.meta.athlete).toBe('john_doe');
    expect(r.meta.side).toBe('L');
    expect(r.meta.speedDps).toBe(60);
    expect(r.sampleHz).toBe(100);
    expect(r.stats.reps).toBe(5);
    expect(r.stats.peakTorqueNm).toBeGreaterThan(100);
    expect(r.stats.workJ).toBeGreaterThan(300);
    const s = importToSummary(r, { dev: 'station:test', sid: 'x', start: 0 });
    expect(s.ex).toBe('knee_ext_flex');
    expect(isoSetReward(s, true).ok).toBe(true);
  });
  it('converts ft-lb to N·m', () => {
    const a = parseIsokineticExport(sampleExportCsv({ ftlb: false }));
    const b = parseIsokineticExport(sampleExportCsv({ ftlb: true }));
    expect(b.units.torque).toBe('ft-lb');
    expect(Math.abs(a.stats.peakTorqueNm - b.stats.peakTorqueNm)).toBeLessThan(1);
    expect(Math.abs(a.stats.workJ - b.stats.workJ) / a.stats.workJ).toBeLessThan(0.02);
  });
  it('handles tab-separated, ms time, rad/s, no position', () => {
    const csv = sampleExportCsv({ reps: 3 }).split('\r\n');
    const hi = csv.findIndex((l) => l.startsWith('Time'));
    const out = ['Subject\tjane', 'Time [ms]\tMoment [Nm]\tAng Vel [rad/s]'];
    for (const l of csv.slice(hi + 1)) {
      const [t, tq, v] = l.split(',').map(Number);
      out.push(`${Math.round(t * 1000)}\t${tq}\t${(v / 57.29578).toFixed(4)}`);
    }
    const r = parseIsokineticExport(out.join('\n'));
    expect(r.ok).toBe(true);
    expect(r.units).toMatchObject({ time: 'ms', velocity: 'rad/s' });
    expect(r.stats.reps).toBe(3);
    expect(r.warnings.join()).toMatch(/Position integrated/);
  });
  it('rejects junk', () => {
    expect(parseIsokineticExport('hello\nworld').ok).toBe(false);
    expect(parseIsokineticExport('a,b,c\n1,2,3\n4,5,6\n7,8,9\n1,1,1\n2,2,2').ok).toBe(false);
  });
});

describe('linear machines (Ariel CES / Fast-Twitch style)', () => {
  it('parses force in lbs + velocity in in/s, computes F·v power', () => {
    const rows = ['User: john_doe', 'Exercise: Leg Press', 'Time (s)\tForce (lbs)\tVelocity (in/s)\tPosition (in)'];
    let pos = 0, dir = 1, t = 0;
    for (let rep = 0; rep < 6; ) {
      const v = 20 * dir; // 20 in/s
      pos += v * 0.01;
      const f = dir > 0 ? 300 : 120; // lbs
      rows.push(`${t.toFixed(2)}\t${f}\t${v}\t${pos.toFixed(2)}`);
      t += 0.01;
      if (pos >= 16) dir = -1;
      if (pos <= 0 && dir < 0) { dir = 1; rep++; }
    }
    const r = parseIsokineticExport(rows.join('\n'));
    expect(r.ok).toBe(true);
    expect(r.motion).toBe('linear');
    expect(r.units).toMatchObject({ torque: 'lb', velocity: 'in/s' });
    expect(r.stats.reps).toBe(6);
    // concentric: 300 lb × 20 in/s = 1334 N × 0.508 m/s ≈ 678 W
    expect(r.stats.peakPowerW).toBeGreaterThan(660);
    expect(r.stats.peakPowerW).toBeLessThan(700);
    expect(r.stats.romDeg).toBeGreaterThan(390); // ~16 in = 406 mm
  });
});
