import { DEFAULT_REWARDS, ATHX_TOKEN, type RewardConfig } from '@athx/core';

const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

export interface ServerConfig {
  port: number;
  authSecret: string;
  dataDir: string;
  corsOrigin: string;
  rpcUrl: string | null;
  tokenAddress: string;
  treasuryKey: string | null;
  minClaimAthx: number;
  deviceKeys: Record<string, string>;
  /** Clinic computers running licensed isokinetic software: station id -> key. */
  stationKeys: Record<string, string>;
  stationMultiplier: number;
  adminKey: string | null;
  rewards: RewardConfig;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  let deviceKeys: Record<string, string> = {};
  try {
    deviceKeys = env.DEVICE_KEYS ? JSON.parse(env.DEVICE_KEYS) : {};
  } catch {
    throw new Error('DEVICE_KEYS must be JSON like {"ATHX-ISO-1A2B":"<hex secret>"}');
  }
  let stationKeys: Record<string, string> = {};
  try {
    stationKeys = env.STATION_KEYS ? JSON.parse(env.STATION_KEYS) : {};
  } catch {
    throw new Error('STATION_KEYS must be JSON like {"tucson-clinic":"<key>"}');
  }
  const authSecret = env.AUTH_SECRET ?? '';
  if (env.NODE_ENV === 'production' && (authSecret.length < 32 || authSecret === 'change-me')) {
    throw new Error('Set AUTH_SECRET to a long random value (openssl rand -hex 32)');
  }
  return {
    port: num(env.PORT, 8080),
    authSecret: authSecret || 'dev-only-secret-do-not-use-in-production',
    dataDir: env.DATA_DIR ?? './data',
    corsOrigin: env.CORS_ORIGIN ?? '*',
    rpcUrl: env.ETH_RPC_URL || null,
    tokenAddress: env.ATHX_TOKEN_ADDRESS || ATHX_TOKEN.address,
    treasuryKey: env.TREASURY_PRIVATE_KEY || null,
    minClaimAthx: num(env.MIN_CLAIM_ATHX, 10),
    deviceKeys,
    stationKeys,
    stationMultiplier: num(env.STATION_MULTIPLIER, 1),
    adminKey: env.ADMIN_KEY || null,
    rewards: {
      ...DEFAULT_REWARDS,
      athxPerKj: num(env.ATHX_PER_KJ, DEFAULT_REWARDS.athxPerKj),
      unsignedMultiplier: num(env.UNSIGNED_MULTIPLIER, DEFAULT_REWARDS.unsignedMultiplier),
      maxAthxPerSet: num(env.MAX_ATHX_PER_SET, DEFAULT_REWARDS.maxAthxPerSet),
      dailyCapAthx: num(env.DAILY_CAP_ATHX, DEFAULT_REWARDS.dailyCapAthx),
    },
  };
}
