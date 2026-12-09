import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHmac, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { AthxApi, ApiError, canonicalSummary, IsoSimulator, IsoSetAnalyzer, decodeFrame, type IsoSetSummary } from '@athx/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { Store } from '../src/store';
import { FakeChain } from '../src/chain';

const SECRET = randomBytes(32).toString('hex');
const DEV = 'ATHX-ISO-TEST';
let server: Server;
let base: string;
const chain = new FakeChain();

beforeAll(async () => {
  const cfg = loadConfig({ DEVICE_KEYS: JSON.stringify({ [DEV]: SECRET }), MIN_CLAIM_ATHX: '1' } as NodeJS.ProcessEnv);
  const app = createApp(cfg, new Store(null), chain);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

function simulatedSet(sid: string): IsoSetSummary {
  const sim = new IsoSimulator({ speedDps: 60, mode: 'isokinetic', side: 'R', reps: 10, hz: 100 });
  const an = new IsoSetAnalyzer();
  while (!sim.done) an.push(decodeFrame(sim.next())!);
  return an.toSummary({ dev: DEV, sid, ex: 'knee_ext_flex', mode: 'isokinetic', side: 'R', speed: 60, start: Math.floor(Date.now() / 1000) - 60 });
}
const sign = (s: IsoSetSummary) => ({ ...s, sig: createHmac('sha256', Buffer.from(SECRET, 'hex')).update(canonicalSummary(s)).digest('hex') });

describe('rewards server', () => {
  const api = new AthxApi('');
  it('registers and logs in', async () => {
    api.baseUrl = base;
    const r = await api.register({ username: 'john_doe', email: 'john@example.com', password: 'supersecret1', role: 'athlete' });
    expect(r.user.username).toBe('john_doe');
    const l = await api.login({ username: 'john_doe', password: 'supersecret1' });
    api.token = l.token;
    await expect(new AthxApi(base).login({ username: 'john_doe', password: 'nope' })).rejects.toBeInstanceOf(ApiError);
  });

  it('pays ATHX for a machine-signed set (watts → ATHX)', async () => {
    const s = sign(simulatedSet('set-1'));
    const r = await api.submitIsoSet(s);
    expect(r.verified).toBe(true);
    expect(r.entry.status).toBe('pending');
    expect(r.entry.athx).toBeGreaterThan(0);
  });

  it('refuses replays and tampered / unsigned sets', async () => {
    const s = sign(simulatedSet('set-2'));
    await api.submitIsoSet(s);
    await expect(api.submitIsoSet(s)).rejects.toMatchObject({ status: 409 });
    const tampered = { ...sign(simulatedSet('set-3')), work_j: 99999 };
    const r = await api.submitIsoSet(tampered);
    expect(r.verified).toBe(false);
    expect(r.entry.athx).toBe(0);
    const unsigned = simulatedSet('set-4');
    expect((await api.submitIsoSet(unsigned)).entry.athx).toBe(0);
  });

  it('pays sprints using the 40-yd table and caps 6/day', async () => {
    const r = await api.submitSprint({ sid: 's1', distance: '40yd', seconds: 4.62 });
    expect(r.entry.athx).toBe(25);
    for (let i = 2; i <= 6; i++) await api.submitSprint({ sid: `s${i}`, distance: '40yd', seconds: 5.0 });
    const r7 = await api.submitSprint({ sid: 's7', distance: '40yd', seconds: 5.0 });
    expect(r7.entry.athx).toBe(0);
  });

  it('claims pending ATHX to the wallet', async () => {
    await expect(api.claim()).rejects.toMatchObject({ status: 400 });
    await api.setWallet('0x1111111111111111111111111111111111111111');
    const w = await api.wallet();
    expect(w.pendingAthx).toBeGreaterThan(25);
    const c = await api.claim();
    expect(c.athx).toBe(w.pendingAthx);
    expect(chain.sent.at(-1)).toEqual({ to: '0x1111111111111111111111111111111111111111', athx: w.pendingAthx });
    const w2 = await api.wallet();
    expect(w2.pendingAthx).toBe(0);
    expect(w2.paidAthx).toBe(w.pendingAthx);
  });

  it('challenges track watts', async () => {
    const { challenges } = await api.challenges();
    const power = challenges.find((c) => c.kind === 'watts')!;
    await api.joinChallenge(power.id);
    await api.submitIsoSet(sign(simulatedSet('set-5')));
    const after = (await api.challenges()).challenges.find((c) => c.id === power.id)!;
    expect(after.participants[0].progress).toBeGreaterThan(0);
  });
});
