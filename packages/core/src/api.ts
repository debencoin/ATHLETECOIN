// Typed client for the ATHX rewards server (server/). Uses fetch, works in RN + Node.
import type { IsoSetSummary } from './protocols/isolink';
import type { SprintDistanceId } from './protocols/wristband';

export type Role = 'athlete' | 'fan' | 'clinician';

export interface User {
  id: string;
  username: string;
  email: string;
  role: Role;
  wallet: string | null;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  userId: string;
  kind: 'iso_set' | 'sprint' | 'steps' | 'challenge' | 'claim' | 'bonus';
  athx: number;
  status: 'pending' | 'claimed' | 'paid' | 'rejected';
  note: string;
  meta?: Record<string, unknown>;
  txHash?: string;
  createdAt: string;
}

export interface WalletView {
  address: string | null;
  pendingAthx: number;
  paidAthx: number;
  weekAthx: number;
  todayAthx: number;
  dailyCapAthx: number;
  onChainAthx: number | null;
  payoutsEnabled: boolean;
  breakdown: Record<string, number>;
  history: LedgerEntry[];
}

export interface IsoSubmitResult {
  entry: LedgerEntry;
  verified: boolean;
  reason: string;
}

export interface Post {
  id: string;
  userId: string;
  username: string;
  text: string;
  workout?: Record<string, unknown>;
  likes: number;
  likedByMe?: boolean;
  athx: number;
  createdAt: string;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  kind: 'watts' | 'sprint' | 'steps' | 'reps';
  goal: number;
  unit: string;
  entryAthx: number;
  rewardAthx: number;
  endsAt: string;
  createdBy: string;
  participants: { userId: string; username: string; progress: number }[];
}

export interface LeaderRow {
  rank: number;
  username: string;
  athx: number;
}

export interface StationImportBody {
  athlete: string;
  fileName: string;
  text: string;
  side?: 'L' | 'R';
  speed?: number;
  exercise?: string;
  startedAt?: number;
}

export interface StationImportResult {
  entry: LedgerEntry;
  athlete: string;
  summary: IsoSetSummary;
  stats: { durationS: number; reps: number; workJ: number; peakPowerW: number; avgPowerW: number; peakTorqueNm: number; romDeg: number };
  warnings: string[];
  sampleHz: number;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export class AthxApi {
  constructor(public baseUrl: string, public token: string | null = null) {}

  private async req<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw new ApiError(res.status, data?.error ?? res.statusText);
    return data as T;
  }

  register(b: { username: string; email: string; password: string; role: Role }) {
    return this.req<{ token: string; user: User }>('POST', '/auth/register', b);
  }
  login(b: { username: string; password: string }) {
    return this.req<{ token: string; user: User }>('POST', '/auth/login', b);
  }
  me() {
    return this.req<{ user: User }>('GET', '/me');
  }
  setWallet(address: string) {
    return this.req<{ user: User }>('PUT', '/me/wallet', { address });
  }
  submitIsoSet(summary: IsoSetSummary, extra?: { bodyMassKg?: number; notes?: string }) {
    return this.req<IsoSubmitResult>('POST', '/sessions/iso', { summary, ...extra });
  }
  submitSprint(b: { sid: string; distance: SprintDistanceId; seconds: number; topSpeedMph?: number; device?: string }) {
    return this.req<{ entry: LedgerEntry; reason: string }>('POST', '/sessions/sprint', b);
  }
  submitSteps(b: { day: string; steps: number; device?: string }) {
    return this.req<{ entry: LedgerEntry; reason: string }>('POST', '/sessions/steps', b);
  }
  wallet() {
    return this.req<WalletView>('GET', '/wallet');
  }
  claim() {
    return this.req<{ txHash: string; athx: number }>('POST', '/wallet/claim');
  }
  feed() {
    return this.req<{ posts: Post[] }>('GET', '/feed');
  }
  post(b: { text: string; workout?: Record<string, unknown> }) {
    return this.req<{ post: Post }>('POST', '/feed', b);
  }
  like(id: string) {
    return this.req<{ post: Post }>('POST', `/feed/${id}/like`);
  }
  challenges() {
    return this.req<{ challenges: Challenge[] }>('GET', '/challenges');
  }
  createChallenge(b: Pick<Challenge, 'title' | 'description' | 'kind' | 'goal' | 'unit' | 'entryAthx' | 'rewardAthx'> & { days: number }) {
    return this.req<{ challenge: Challenge }>('POST', '/challenges', b);
  }
  joinChallenge(id: string) {
    return this.req<{ challenge: Challenge }>('POST', `/challenges/${id}/join`);
  }
  leaderboard() {
    return this.req<{ rows: LeaderRow[] }>('GET', '/leaderboard');
  }
  /** Clinic PC: check a station key. */
  stationMe(stationKey: string) {
    return this.req<{ station: { id: string; label?: string } }>('GET', '/stations/me', undefined, { 'x-station-key': stationKey });
  }
  /** Clinic PC: upload a raw export from licensed isokinetic software and credit an athlete. */
  stationImport(stationKey: string, b: StationImportBody) {
    return this.req<StationImportResult>('POST', '/stations/import', b, { 'x-station-key': stationKey });
  }
  health() {
    return this.req<{ ok: boolean; payoutsEnabled: boolean; token: string }>('GET', '/health');
  }
}
