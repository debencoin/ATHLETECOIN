import { describe, it, expect } from 'vitest';
import {
  bytesToBase64, base64ToBytes, textToBase64, base64ToText,
  WristbandParser, wristbandCommand,
  encodeFrame, decodeFrame, FRAME_SIZE, LineAssembler, parseIsoEvent, canonicalSummary, isoCommand,
  IsoSetAnalyzer, IsoSimulator, SprintSimulator,
  isoSetReward, fortyYardReward, sprintReward, applyDailyCap, DEFAULT_REWARDS, limbSymmetryIndex,
  kindFromServices, WRISTBAND, ISO_LINK,
} from '../src';

describe('bytes', () => {
  it('round-trips base64 and utf8 like Buffer does', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'D:12.34m', '37.00m,done', 'héllo ⚡ 🏈']) {
      expect(base64ToText(textToBase64(s))).toBe(s);
      expect(textToBase64(s)).toBe(Buffer.from(s, 'utf8').toString('base64'));
    }
    const bin = new Uint8Array([0, 255, 1, 128, 64]);
    expect(Array.from(base64ToBytes(bytesToBase64(bin)))).toEqual(Array.from(bin));
  });
});

describe('wristband protocol (matches shipped app)', () => {
  it('builds the same commands the original app wrote', () => {
    expect(wristbandCommand('sprint', '10yd')).toBe('distance,9');
    expect(wristbandCommand('sprint', '30yd')).toBe('distance,27');
    expect(wristbandCommand('sprint', '40yd')).toBe('distance,37');
    expect(wristbandCommand('sprint', '100m')).toBe('distance,100');
    expect(wristbandCommand('steps')).toBe('steps_count');
    expect(wristbandCommand('jump')).toBe('jump');
    expect(wristbandCommand('speed')).toBe('speed');
  });
  it('times a sprint from first movement to "done"', () => {
    const p = new WristbandParser('sprint');
    expect(p.feed('D:0.00m', 0).map((e) => e.type)).toEqual(['distance']);
    expect(p.feed('D:1.20m', 1000).map((e) => e.type)).toEqual(['start', 'distance']);
    p.feed('D:20.00m', 3000);
    const ev = p.feed('37.00m,done', 5610);
    const fin = ev.find((e) => e.type === 'finish');
    expect(fin).toEqual({ type: 'finish', meters: 37, seconds: 4.61 });
  });
  it('parses speed in m/s and converts to mph like the original', () => {
    const p = new WristbandParser('speed');
    const [e] = p.feed('Speed:4.5');
    expect(e).toMatchObject({ type: 'speed', mps: 4.5, mph: 10.07 });
  });
  it('parses steps', () => {
    const p = new WristbandParser('steps');
    expect(p.feed('1532')).toEqual([{ type: 'steps', steps: 1532 }]);
  });
});

describe('ISO-Link', () => {
  it('encodes/decodes 18-byte frames', () => {
    const f = {
      seq: 7, tMs: 123456, torqueNm: -145.3, velocityDps: 60, angleDeg: 47.5, powerW: 152.1,
      rep: 3, phase: 'concentric' as const, side: 'R' as const, safetyStop: false, calibrating: true,
    };
    const b = encodeFrame(f);
    expect(b.length).toBe(FRAME_SIZE);
    expect(decodeFrame(b)).toEqual(f);
    expect(decodeFrame(new Uint8Array(5))).toBeNull();
  });
  it('reassembles JSON lines split across packets', () => {
    const a = new LineAssembler();
    expect(a.push('{"t":"hel')).toEqual([]);
    const lines = a.push('lo","id":"ATHX-ISO-1","fw":"1.0"}\n{"t":"status","state":"idle"}\n{"t"');
    expect(lines.map((l) => parseIsoEvent(l)?.t)).toEqual(['hello', 'status']);
  });
  it('canonical summary string is stable', () => {
    const s = { t: 'set', v: 1, dev: 'ATHX-ISO-1', sid: 'ab', ex: 'knee_ext_flex', mode: 'isokinetic', side: 'R', speed: 60, start: 1, dur_ms: 2, reps: 3, work_j: 4, peak_dw: 5, avg_dw: 6, peak_dnm: 7, rom_dd: 8 } as const;
    expect(canonicalSummary(s)).toBe('1|ATHX-ISO-1|ab|knee_ext_flex|isokinetic|R|60|1|2|3|4|5|6|7|8');
    expect(isoCommand({ cmd: 'START', mode: 'isokinetic', speedDps: 60, side: 'L', exercise: 'knee_ext_flex', reps: 10 })).toBe('START isokinetic 60 L knee_ext_flex 10\n');
  });
  it('classifies devices by advertised service', () => {
    expect(kindFromServices([WRISTBAND.service.toUpperCase()])).toBe('wristband');
    expect(kindFromServices([ISO_LINK.service])).toBe('iso');
    expect(kindFromServices([], 'ATHX-ISO-12')).toBe('iso');
    expect(kindFromServices(['180d'])).toBeNull();
  });
});

describe('simulated isokinetic set → analytics → ATHX', () => {
  it('integrates watts into work and pays out', () => {
    const sim = new IsoSimulator({ speedDps: 60, mode: 'isokinetic', side: 'R', reps: 10, hz: 100 });
    const an = new IsoSetAnalyzer();
    let guard = 0;
    while (!sim.done && guard++ < 100_000) an.push(decodeFrame(sim.next())!);
    for (let i = 0; i < 20; i++) an.push(decodeFrame(sim.next())!);
    expect(an.repCount).toBe(10);
    expect(an.reps.length).toBeGreaterThanOrEqual(9);
    expect(an.peakTorqueNm).toBeGreaterThan(100);
    expect(an.peakPowerW).toBeGreaterThan(50);
    expect(an.workJ).toBeGreaterThan(500);
    // Work ≈ mean power × active time
    expect(an.workJ).toBeLessThanOrEqual(an.peakPowerW * (an.durationMs / 1000));
    const summary = an.toSummary({ dev: 'SIM', sid: 'x', ex: 'knee_ext_flex', mode: 'isokinetic', side: 'R', speed: 60, start: 0 });
    const signed = isoSetReward(summary, true);
    expect(signed.ok).toBe(true);
    expect(signed.athx).toBeCloseTo(Math.min(60, (summary.work_j / 1000) * DEFAULT_REWARDS.athxPerKj), 1);
    expect(isoSetReward(summary, false).ok).toBe(false); // unsigned pays 0 by default
  });
  it('rejects impossible power', () => {
    const s = { t: 'set', v: 1, dev: 'X', sid: 'y', ex: 'k', mode: 'isokinetic', side: 'R', speed: 60, start: 0, dur_ms: 30000, reps: 10, work_j: 9000, peak_dw: 50000, avg_dw: 3000, peak_dnm: 2000, rom_dd: 900 } as const;
    expect(isoSetReward(s, true).ok).toBe(false);
  });
});

describe('sprint rewards', () => {
  it('keeps the original 40-yd table', () => {
    expect(fortyYardReward(4.25)).toBe(100);
    expect(fortyYardReward(4.6)).toBe(25);
    expect(fortyYardReward(5.0)).toBe(10);
    expect(fortyYardReward(6.5)).toBe(0);
    expect(fortyYardReward(3.9)).toBe(0);
  });
  it('simulated sprint produces a timed finish', async () => {
    const sim = new SprintSimulator(37, 0.3);
    const p = new WristbandParser('sprint');
    let t = 0;
    let fin: number | null = null;
    while (fin === null && t < 5000) {
      t += 50;
      for (const line of sim.tick(0.05)) for (const e of p.feed(line, t)) if (e.type === 'finish') fin = e.seconds;
    }
    expect(fin).not.toBeNull();
    expect(sprintReward('10yd', 1.5).ok).toBe(false);
  });
  it('caps daily earnings', () => {
    expect(applyDailyCap(290, 25)).toBe(10);
    expect(applyDailyCap(300, 25)).toBe(0);
  });
  it('LSI', () => expect(limbSymmetryIndex(170, 200)).toBe(85));
});
