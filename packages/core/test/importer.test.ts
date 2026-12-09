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
