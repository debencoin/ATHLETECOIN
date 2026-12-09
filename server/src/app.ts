import express, { type NextFunction, type Request, type Response } from 'express';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  applyDailyCap, canonicalSummary, parseIsokineticExport, importToSummary, isoSetReward, sprintReward, stepsReward, isEthAddress, ATHX_TOKEN,
  type Challenge, type LedgerEntry, type User, type WalletView,
} from '@athx/core';
import type { ServerConfig } from './config';
import { Store, type StoredUser } from './store';
import { hashPassword, signToken, verifyDeviceSignature, verifyPassword, verifyToken } from './auth';
import type { ChainLike } from './chain';

type AuthedReq = Request & { user?: StoredUser };

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const publicUser = ({ passHash: _p, ...u }: StoredUser): User => u;

export function createApp(cfg: ServerConfig, store: Store, chain: ChainLike) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' })); // raw exports from PC software can be a few MB
  app.use((req, res, next) => {
    res.setHeader('access-control-allow-origin', cfg.corsOrigin);
    res.setHeader('access-control-allow-headers', 'content-type, authorization, x-admin-key, x-station-key');
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return void res.sendStatus(204);
    next();
  });

  seed(store);

  // ---------- tiny rate limiter for auth endpoints ----------
  const hits = new Map<string, { n: number; reset: number }>();
  const limit = (max: number, windowMs: number) => (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + windowMs });
    else if (++h.n > max) return void res.status(429).json({ error: 'Too many attempts, try again shortly' });
    next();
  };

  const auth = (req: AuthedReq, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';
    const uid = token ? verifyToken(token, cfg.authSecret) : null;
    const user = uid ? store.db.users.find((u) => u.id === uid) : undefined;
    if (!user) return void res.status(401).json({ error: 'Sign in required' });
    req.user = user;
    next();
  };

  const admin = (req: Request, res: Response, next: NextFunction) => {
    if (!cfg.adminKey || req.headers['x-admin-key'] !== cfg.adminKey) return void res.status(403).json({ error: 'Forbidden' });
    next();
  };

  const parse = <T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> => {
    const r = schema.safeParse(body);
    if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    return r.data;
  };

  const earnedToday = (userId: string) =>
    store.db.ledger
      .filter((e) => e.userId === userId && e.kind !== 'claim' && e.status !== 'rejected' && e.createdAt.startsWith(dayKey()))
      .reduce((a, e) => a + e.athx, 0);

  const credit = (user: StoredUser, kind: LedgerEntry['kind'], athx: number, note: string, meta?: Record<string, unknown>): LedgerEntry => {
    const capped = athx > 0 ? applyDailyCap(earnedToday(user.id), athx, cfg.rewards) : 0;
    const entry: LedgerEntry = {
      id: randomUUID(),
      userId: user.id,
      kind,
      athx: capped,
      status: capped > 0 ? 'pending' : 'rejected',
      note: capped < athx && athx > 0 ? `${note} (daily cap reached)` : note,
      meta,
      createdAt: new Date().toISOString(),
    };
    store.db.ledger.push(entry);
    store.save();
    return entry;
  };

  const bumpChallenges = (user: StoredUser, kind: Challenge['kind'], amount: number, mode: 'add' | 'max' = 'add') => {
    const now = new Date().toISOString();
    for (const c of store.db.challenges) {
      if (c.kind !== kind || c.endsAt < now) continue;
      const p = c.participants.find((x) => x.userId === user.id);
      if (!p) continue;
      p.progress = r2(mode === 'add' ? p.progress + amount : Math.max(p.progress, amount));
    }
  };

  // ---------- health ----------
  app.get('/health', (_req, res) => {
    res.json({ ok: true, payoutsEnabled: chain.payoutsEnabled, token: ATHX_TOKEN.address, version: '1.0.0' });
  });

  // ---------- auth ----------
  app.post('/auth/register', limit(10, 60_000), (req, res) => {
    const b = parse(
      z.object({
        username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_.]+$/, 'letters, numbers, _ and . only'),
        email: z.string().trim().email().max(120),
        password: z.string().min(8).max(200),
        role: z.enum(['athlete', 'fan', 'clinician']).default('athlete'),
      }),
      req.body,
    );
    const uname = b.username.toLowerCase();
    if (store.db.users.some((u) => u.username.toLowerCase() === uname || u.email.toLowerCase() === b.email.toLowerCase()))
      throw new HttpError(409, 'Username or email already registered');
    const user: StoredUser = {
      id: randomUUID(),
      username: b.username,
      email: b.email,
      role: b.role,
      wallet: null,
      createdAt: new Date().toISOString(),
      passHash: hashPassword(b.password),
    };
    store.db.users.push(user);
    store.save();
    res.status(201).json({ token: signToken(user.id, cfg.authSecret), user: publicUser(user) });
  });

  app.post('/auth/login', limit(20, 60_000), (req, res) => {
    const b = parse(z.object({ username: z.string().trim(), password: z.string() }), req.body);
    const key = b.username.toLowerCase();
    const user = store.db.users.find((u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key);
    if (!user || !verifyPassword(b.password, user.passHash)) throw new HttpError(401, 'Wrong username or password');
    res.json({ token: signToken(user.id, cfg.authSecret), user: publicUser(user) });
  });

  app.get('/me', auth, (req: AuthedReq, res) => res.json({ user: publicUser(req.user!) }));

  app.put('/me/wallet', auth, (req: AuthedReq, res) => {
    const b = parse(z.object({ address: z.string().trim().refine(isEthAddress, 'Must be a 0x… Ethereum address') }), req.body);
    req.user!.wallet = b.address;
    store.save();
    res.json({ user: publicUser(req.user!) });
  });

  // ---------- training sessions → ATHX ----------
  const summarySchema = z.object({
    t: z.literal('set'),
    v: z.literal(1),
    dev: z.string().min(1).max(64),
    sid: z.string().min(1).max(64),
    ex: z.string().max(40),
    mode: z.string().max(20),
    side: z.enum(['L', 'R']),
    speed: z.number().int().min(0).max(1000),
    start: z.number().int(),
    dur_ms: z.number().int().min(0),
    reps: z.number().int().min(0).max(1000),
    work_j: z.number().int().min(0),
    peak_dw: z.number().int().min(0),
    avg_dw: z.number().int().min(0),
    peak_dnm: z.number().int().min(0),
    rom_dd: z.number().int().min(0),
    sig: z.string().optional(),
  });

  app.post('/sessions/iso', auth, (req: AuthedReq, res) => {
    const b = parse(z.object({ summary: summarySchema, bodyMassKg: z.number().positive().max(400).optional(), notes: z.string().max(500).optional() }), req.body);
    const s = b.summary;
    const replayKey = `iso:${s.dev}:${s.sid}`;
    if (store.db.seenSessions[replayKey]) throw new HttpError(409, 'This set was already submitted');
    const nowSec = Date.now() / 1000;
    if (s.start > nowSec + 300 || s.start < nowSec - 7 * 86400) throw new HttpError(400, 'Set timestamp out of range');

    const secret = cfg.deviceKeys[s.dev] ?? store.db.devices[s.dev]?.secret;
    const verified = verifyDeviceSignature(canonicalSummary(s), s.sig, secret);
    const result = isoSetReward(s, verified, cfg.rewards);
    const entry = credit(req.user!, 'iso_set', result.ok ? result.athx : 0, result.reason, {
      dev: s.dev, sid: s.sid, ex: s.ex, mode: s.mode, side: s.side, speed: s.speed, reps: s.reps,
      workJ: s.work_j, peakW: s.peak_dw / 10, avgW: s.avg_dw / 10, peakNm: s.peak_dnm / 10, romDeg: s.rom_dd / 10,
      durMs: s.dur_ms, verified, bodyMassKg: b.bodyMassKg,
    });
    store.db.seenSessions[replayKey] = entry.id;
    if (result.ok) {
      bumpChallenges(req.user!, 'watts', s.work_j / 1000);
      bumpChallenges(req.user!, 'reps', s.reps);
    }
    store.save();
    res.status(201).json({ entry, verified, reason: entry.note });
  });

  app.post('/sessions/sprint', auth, (req: AuthedReq, res) => {
    const b = parse(
      z.object({
        sid: z.string().min(1).max(64),
        distance: z.enum(['10yd', '30yd', '40yd', '100m']),
        seconds: z.number().positive().max(120),
        topSpeedMph: z.number().min(0).max(30).optional(),
        device: z.string().max(64).optional(),
      }),
      req.body,
    );
    const replayKey = `sprint:${req.user!.id}:${b.sid}`;
    if (store.db.seenSessions[replayKey]) throw new HttpError(409, 'Already submitted');
    const today = dayKey();
    const claimsToday = store.db.ledger.filter((e) => e.userId === req.user!.id && e.kind === 'sprint' && e.status !== 'rejected' && e.createdAt.startsWith(today)).length;
    let result = sprintReward(b.distance, b.seconds);
    if (claimsToday >= cfg.rewards.maxSprintClaimsPerDay) result = { ok: false, athx: 0, reason: `Max ${cfg.rewards.maxSprintClaimsPerDay} sprint rewards per day` };
    const entry = credit(req.user!, 'sprint', result.ok ? result.athx : 0, result.reason, { ...b });
    store.db.seenSessions[replayKey] = entry.id;
    bumpChallenges(req.user!, 'sprint', 1);
    store.save();
    res.status(201).json({ entry, reason: entry.note });
  });

  app.post('/sessions/steps', auth, (req: AuthedReq, res) => {
    const b = parse(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), steps: z.number().int().min(0).max(150_000), device: z.string().max(64).optional() }), req.body);
    if (b.day !== dayKey()) throw new HttpError(400, 'Steps can only be submitted for today (UTC)');
    const already = store.db.ledger
      .filter((e) => e.userId === req.user!.id && e.kind === 'steps' && e.status !== 'rejected' && e.meta?.day === b.day)
      .reduce((a, e) => a + e.athx, 0);
    const total = stepsReward(b.steps, cfg.rewards);
    const delta = r2(Math.max(0, total.athx - already));
    const entry = credit(req.user!, 'steps', delta, delta > 0 ? total.reason : 'No new steps reward yet', { day: b.day, steps: b.steps });
    bumpChallenges(req.user!, 'steps', b.steps, 'max');
    store.save();
    res.status(201).json({ entry, reason: entry.note });
  });

  // ---------- wallet ----------
  app.get('/wallet', auth, async (req: AuthedReq, res) => {
    const u = req.user!;
    const mine = store.db.ledger.filter((e) => e.userId === u.id);
    const earn = mine.filter((e) => e.kind !== 'claim');
    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const breakdown: Record<string, number> = {};
    for (const e of earn) if (e.createdAt >= weekAgo && e.status !== 'rejected') breakdown[e.kind] = r2((breakdown[e.kind] ?? 0) + e.athx);
    const view: WalletView = {
      address: u.wallet,
      pendingAthx: r2(earn.filter((e) => e.status === 'pending').reduce((a, e) => a + e.athx, 0)),
      paidAthx: r2(earn.filter((e) => e.status === 'paid').reduce((a, e) => a + e.athx, 0)),
      weekAthx: r2(Object.values(breakdown).reduce((a, b) => a + b, 0)),
      todayAthx: r2(earnedToday(u.id)),
      dailyCapAthx: cfg.rewards.dailyCapAthx,
      onChainAthx: u.wallet ? await chain.balanceOf(u.wallet) : null,
      payoutsEnabled: chain.payoutsEnabled,
      breakdown,
      history: mine.slice(-100).reverse(),
    };
    res.json(view);
  });

  const claiming = new Set<string>();
  app.post('/wallet/claim', auth, async (req: AuthedReq, res) => {
    const u = req.user!;
    if (!chain.payoutsEnabled) throw new HttpError(503, 'Payouts are not switched on yet — your ATHX stays saved as pending');
    if (!u.wallet) throw new HttpError(400, 'Add your wallet address first');
    if (claiming.has(u.id)) throw new HttpError(409, 'A claim is already in progress');
    const pending = store.db.ledger.filter((e) => e.userId === u.id && e.kind !== 'claim' && e.status === 'pending');
    const total = r2(pending.reduce((a, e) => a + e.athx, 0));
    if (total < cfg.minClaimAthx) throw new HttpError(400, `Minimum claim is ${cfg.minClaimAthx} ATHX`);
    claiming.add(u.id);
    for (const e of pending) e.status = 'claimed';
    store.save();
    try {
      const txHash = await chain.transfer(u.wallet, total);
      for (const e of pending) {
        e.status = 'paid';
        e.txHash = txHash;
      }
      store.db.ledger.push({ id: randomUUID(), userId: u.id, kind: 'claim', athx: total, status: 'paid', note: `Claimed to ${u.wallet}`, txHash, createdAt: new Date().toISOString() });
      store.save();
      res.json({ txHash, athx: total });
    } catch (err) {
      for (const e of pending) e.status = 'pending';
      store.save();
      throw new HttpError(502, `Payout failed: ${(err as Error).message}`);
    } finally {
      claiming.delete(u.id);
    }
  });

  // ---------- social ----------
  app.get('/feed', auth, (req: AuthedReq, res) => {
    const posts = store.db.posts.slice(-50).reverse().map(({ likedBy, ...p }) => ({ ...p, likedByMe: likedBy.includes(req.user!.id) }));
    res.json({ posts });
  });

  app.post('/feed', auth, (req: AuthedReq, res) => {
    const b = parse(z.object({ text: z.string().trim().min(1).max(1000), workout: z.record(z.string(), z.unknown()).optional() }), req.body);
    const post = { id: randomUUID(), userId: req.user!.id, username: req.user!.username, text: b.text, workout: b.workout, likes: 0, athx: 0, likedBy: [] as string[], createdAt: new Date().toISOString() };
    store.db.posts.push(post);
    store.save();
    const { likedBy: _l, ...out } = post;
    res.status(201).json({ post: out });
  });

  app.post('/feed/:id/like', auth, (req: AuthedReq, res) => {
    const p = store.db.posts.find((x) => x.id === req.params.id);
    if (!p) throw new HttpError(404, 'Post not found');
    const uid = req.user!.id;
    if (p.likedBy.includes(uid)) p.likedBy = p.likedBy.filter((x) => x !== uid);
    else p.likedBy.push(uid);
    p.likes = p.likedBy.length;
    store.save();
    const { likedBy, ...out } = p;
    res.json({ post: { ...out, likedByMe: likedBy.includes(uid) } });
  });

  app.get('/challenges', auth, (_req, res) => {
    const now = new Date().toISOString();
    res.json({ challenges: store.db.challenges.filter((c) => c.endsAt >= now).slice(-50).reverse() });
  });

  app.post('/challenges', auth, (req: AuthedReq, res) => {
    const b = parse(
      z.object({
        title: z.string().trim().min(3).max(80),
        description: z.string().trim().max(400).default(''),
        kind: z.enum(['watts', 'sprint', 'steps', 'reps']),
        goal: z.number().positive().max(1e7),
        unit: z.string().max(12),
        entryAthx: z.number().min(0).max(10_000).default(0),
        rewardAthx: z.number().min(0).max(100_000).default(0),
        days: z.number().int().min(1).max(60),
      }),
      req.body,
    );
    const { days, ...rest } = b;
    const c: Challenge = {
      id: randomUUID(),
      ...rest,
      endsAt: new Date(Date.now() + days * 86400_000).toISOString(),
      createdBy: req.user!.username,
      participants: [{ userId: req.user!.id, username: req.user!.username, progress: 0 }],
    };
    store.db.challenges.push(c);
    store.save();
    res.status(201).json({ challenge: c });
  });

  app.post('/challenges/:id/join', auth, (req: AuthedReq, res) => {
    const c = store.db.challenges.find((x) => x.id === req.params.id);
    if (!c) throw new HttpError(404, 'Challenge not found');
    if (!c.participants.some((p) => p.userId === req.user!.id)) c.participants.push({ userId: req.user!.id, username: req.user!.username, progress: 0 });
    store.save();
    res.json({ challenge: c });
  });

  app.get('/leaderboard', auth, (_req, res) => {
    const since = new Date(Date.now() - 7 * 86400_000).toISOString();
    const totals = new Map<string, number>();
    for (const e of store.db.ledger) if (e.kind !== 'claim' && e.status !== 'rejected' && e.createdAt >= since) totals.set(e.userId, (totals.get(e.userId) ?? 0) + e.athx);
    const rows = [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([uid, athx], i) => ({ rank: i + 1, username: store.db.users.find((u) => u.id === uid)?.username ?? '—', athx: r2(athx) }));
    res.json({ rows });
  });

  // ---------- clinic stations (PCs running licensed isokinetic software) ----------
  const sha = (s: string) => createHash('sha256').update(s).digest();
  const stationFromKey = (key: string | undefined): { id: string; label?: string } | null => {
    if (!key) return null;
    const [id] = key.split('.');
    const envKey = cfg.stationKeys[id];
    const stored = store.db.stations[id];
    const want = envKey ? sha(envKey) : stored ? Buffer.from(stored.keyHash, 'hex') : null;
    if (!want) return null;
    const got = sha(key);
    return got.length === want.length && timingSafeEqual(got, want) ? { id, label: stored?.label ?? id } : null;
  };
  const station = (req: Request & { station?: { id: string; label?: string } }, res: Response, next: NextFunction) => {
    const s = stationFromKey(req.headers['x-station-key'] as string | undefined);
    if (!s) return void res.status(401).json({ error: 'Invalid station key' });
    req.station = s;
    next();
  };

  app.get('/stations/me', station, (req: Request & { station?: { id: string; label?: string } }, res) => res.json({ station: req.station }));

  app.post('/stations/import', station, (req: Request & { station?: { id: string; label?: string } }, res) => {
    const b = parse(
      z.object({
        athlete: z.string().trim().min(1).max(120),
        fileName: z.string().max(260).default('export.csv'),
        text: z.string().min(20).max(8_000_000),
        side: z.enum(['L', 'R']).optional(),
        speed: z.number().min(0).max(1000).optional(),
        exercise: z.string().max(40).optional(),
        startedAt: z.number().int().optional(),
      }),
      req.body,
    );
    const key = b.athlete.toLowerCase();
    const user = store.db.users.find((u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key);
    if (!user) throw new HttpError(404, `No AthleteCoin account "${b.athlete}". Ask the athlete to sign up first.`);
    const parsed = parseIsokineticExport(b.text);
    if (!parsed.ok) throw new HttpError(422, parsed.error ?? 'Could not read file');
    const fileHash = createHash('sha256').update(b.text).digest('hex');
    const replayKey = `station:${req.station!.id}:${fileHash}`;
    if (store.db.seenSessions[replayKey]) throw new HttpError(409, 'This file was already imported');
    const nowSec = Math.floor(Date.now() / 1000);
    const summary = importToSummary(parsed, {
      dev: `station:${req.station!.id}`,
      sid: fileHash.slice(0, 16),
      start: b.startedAt && b.startedAt > nowSec - 30 * 86400 && b.startedAt <= nowSec + 300 ? b.startedAt : nowSec,
      side: b.side,
      speed: b.speed,
      exercise: b.exercise,
    });
    const result = isoSetReward(summary, true, cfg.rewards);
    const athx = result.ok ? Math.round(Math.min(cfg.rewards.maxAthxPerSet, result.athx * cfg.stationMultiplier) * 100) / 100 : 0;
    const entry = credit(user, 'iso_set', athx, result.ok ? `Imported from ${req.station!.label ?? req.station!.id}` : result.reason, {
      dev: summary.dev, sid: summary.sid, ex: summary.ex, mode: summary.mode, side: summary.side, speed: summary.speed, reps: summary.reps,
      workJ: summary.work_j, peakW: summary.peak_dw / 10, avgW: summary.avg_dw / 10, peakNm: summary.peak_dnm / 10, romDeg: summary.rom_dd / 10,
      durMs: summary.dur_ms, verified: true, source: 'pc-import', fileName: b.fileName,
    });
    store.db.seenSessions[replayKey] = entry.id;
    if (entry.athx > 0) {
      bumpChallenges(user, 'watts', summary.work_j / 1000);
      bumpChallenges(user, 'reps', summary.reps);
    }
    store.save();
    res.status(201).json({ entry, athlete: user.username, summary, stats: parsed.stats, warnings: parsed.warnings, units: parsed.units, sampleHz: parsed.sampleHz });
  });

  // ---------- admin ----------
  app.post('/admin/devices', admin, (req, res) => {
    const b = parse(z.object({ id: z.string().min(3).max(64), secret: z.string().regex(/^[0-9a-fA-F]{64}$/), label: z.string().max(80).optional() }), req.body);
    store.db.devices[b.id] = { secret: b.secret.toLowerCase(), label: b.label, createdAt: new Date().toISOString() };
    store.save();
    res.status(201).json({ ok: true, id: b.id });
  });

  app.post('/admin/stations', admin, (req, res) => {
    const b = parse(z.object({ id: z.string().regex(/^[a-z0-9-]{3,40}$/, 'lowercase letters, numbers and dashes'), label: z.string().max(80).optional() }), req.body);
    const key = `${b.id}.${randomBytes(24).toString('hex')}`;
    store.db.stations[b.id] = { keyHash: sha(key).toString('hex'), label: b.label ?? b.id, createdAt: new Date().toISOString() };
    store.save();
    res.status(201).json({ id: b.id, key, note: 'Shown once. Enter it in the ISO Connect web app (Import → Station key) or the PC agent.' });
  });

  app.get('/admin/stats', admin, (_req, res) => {
    const pending = store.db.ledger.filter((e) => e.status === 'pending').reduce((a, e) => a + e.athx, 0);
    res.json({ users: store.db.users.length, sessions: store.db.ledger.length, pendingAthx: r2(pending), treasury: chain.treasuryAddress, payoutsEnabled: chain.payoutsEnabled });
  });

  // ---------- errors ----------
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err instanceof SyntaxError) return void res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function seed(store: Store) {
  if (store.db.challenges.length) return;
  const in7 = new Date(Date.now() + 7 * 86400_000).toISOString();
  store.db.challenges.push(
    { id: randomUUID(), title: 'Power Week: 50 kJ', description: 'Put 50 kilojoules of work into the ISO machine this week. Every watt counts.', kind: 'watts', goal: 50, unit: 'kJ', entryAthx: 0, rewardAthx: 25, endsAt: in7, createdBy: 'AthleteCoin', participants: [] },
    { id: randomUUID(), title: 'Road to 10K Steps', description: 'Hit 10,000 steps in a day with your AthleteCoin band.', kind: 'steps', goal: 10000, unit: 'steps', entryAthx: 0, rewardAthx: 5, endsAt: in7, createdBy: 'AthleteCoin', participants: [] },
    { id: randomUUID(), title: '5 Timed Sprints', description: 'Log five timed sprints on the band this week.', kind: 'sprint', goal: 5, unit: 'sprints', entryAthx: 0, rewardAthx: 5, endsAt: in7, createdBy: 'AthleteCoin', participants: [] },
  );
  store.save();
}
