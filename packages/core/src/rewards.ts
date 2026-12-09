// ATHX reward engine. The SERVER is the authority (apps only show estimates);
// the same code runs in both so the number an athlete sees is the number they get.
import type { IsoSetSummary } from './protocols/isolink';
import type { SprintDistanceId } from './protocols/wristband';

export interface RewardConfig {
  /** ATHX per kilojoule of mechanical work on the isokinetic machine (watts × seconds / 1000). */
  athxPerKj: number;
  /** Multiplier for sets whose summary is not signed by a registered machine (0 = no reward). */
  unsignedMultiplier: number;
  maxAthxPerSet: number;
  dailyCapAthx: number;
  /** Plausibility limits — anything beyond is treated as bad data or tampering. */
  maxPeakPowerW: number;
  maxAvgPowerW: number;
  minSetMs: number;
  maxSetMs: number;
  stepsPerAthx: number;
  maxStepsAthxPerDay: number;
  maxSprintClaimsPerDay: number;
}

export const DEFAULT_REWARDS: RewardConfig = {
  athxPerKj: 2,
  unsignedMultiplier: 0,
  maxAthxPerSet: 60,
  dailyCapAthx: 300,
  maxPeakPowerW: 3000,
  maxAvgPowerW: 1500,
  minSetMs: 5_000,
  maxSetMs: 20 * 60_000,
  stepsPerAthx: 1000,
  maxStepsAthxPerDay: 20,
  maxSprintClaimsPerDay: 6,
};

export interface RewardResult {
  athx: number;
  reason: string;
  ok: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Watts → ATHX. Work (J) = Σ power × dt, reported by the machine as work_j. */
export function isoSetReward(s: IsoSetSummary, signed: boolean, cfg: RewardConfig = DEFAULT_REWARDS): RewardResult {
  const peakW = s.peak_dw / 10;
  const avgW = s.avg_dw / 10;
  if (s.dur_ms < cfg.minSetMs) return { ok: false, athx: 0, reason: 'Set too short' };
  if (s.dur_ms > cfg.maxSetMs) return { ok: false, athx: 0, reason: 'Set too long' };
  if (s.reps < 1) return { ok: false, athx: 0, reason: 'No completed reps' };
  if (peakW > cfg.maxPeakPowerW || avgW > cfg.maxAvgPowerW) return { ok: false, athx: 0, reason: 'Power outside human range' };
  // Work can't exceed peak power for the whole set.
  if (s.work_j > peakW * (s.dur_ms / 1000) * 1.05 + 1) return { ok: false, athx: 0, reason: 'Work inconsistent with power' };
  const mult = signed ? 1 : cfg.unsignedMultiplier;
  if (mult <= 0) return { ok: false, athx: 0, reason: 'Machine not verified' };
  const athx = Math.min(cfg.maxAthxPerSet, (s.work_j / 1000) * cfg.athxPerKj * mult);
  return { ok: athx > 0, athx: r2(athx), reason: signed ? 'Verified machine set' : 'Unverified set (reduced)' };
}

/** Live estimate while training: kJ so far → ATHX. */
export function estimateAthxFromWork(workJ: number, cfg: RewardConfig = DEFAULT_REWARDS): number {
  return r2(Math.min(cfg.maxAthxPerSet, (workJ / 1000) * cfg.athxPerKj));
}

/** 40-yard dash payout table carried over from the original AthleteCoin app. */
export function fortyYardReward(seconds: number): number {
  const t = seconds;
  if (t < 4.2) return 0; // faster than the world record: reject
  if (t <= 4.3) return 100;
  if (t <= 4.5) return 50;
  if (t <= 4.7) return 25;
  if (t <= 4.9) return 12.5;
  if (t <= 5.1) return 10;
  if (t <= 5.2) return 5;
  if (t <= 5.4) return 2.5;
  if (t <= 5.6) return 1;
  if (t <= 5.8) return 0.5;
  if (t <= 6.0) return 0.25;
  return 0;
}

export function sprintReward(distance: SprintDistanceId, seconds: number): RewardResult {
  if (!(seconds > 0)) return { ok: false, athx: 0, reason: 'No time recorded' };
  switch (distance) {
    case '40yd': {
      const a = fortyYardReward(seconds);
      return { ok: a > 0, athx: a, reason: a > 0 ? '40-yd dash payout' : seconds < 4.2 ? 'Time not plausible' : 'Under 6.0s to earn' };
    }
    case '30yd': {
      // Same speed bands as 40 yd, scaled by distance (30/40), half payout.
      if (seconds < 3.3) return { ok: false, athx: 0, reason: 'Time not plausible' };
      const a = r2(fortyYardReward(seconds * (40 / 30)) / 2);
      return { ok: a > 0, athx: a, reason: '30-yd sprint payout' };
    }
    case '100m': {
      if (seconds < 9.5) return { ok: false, athx: 0, reason: 'Time not plausible' };
      const a = seconds <= 11 ? 50 : seconds <= 12 ? 20 : seconds <= 13 ? 8 : seconds <= 15 ? 2 : 0;
      return { ok: a > 0, athx: a, reason: '100 m payout' };
    }
    default:
      return { ok: false, athx: 0, reason: 'Rewards start at 30 yd' };
  }
}

export function stepsReward(steps: number, cfg: RewardConfig = DEFAULT_REWARDS): RewardResult {
  const a = Math.min(cfg.maxStepsAthxPerDay, Math.floor(steps / cfg.stepsPerAthx));
  return { ok: a > 0, athx: a, reason: `${cfg.stepsPerAthx.toLocaleString()} steps = 1 ATHX` };
}

export function applyDailyCap(earnedTodayAthx: number, reward: number, cfg: RewardConfig = DEFAULT_REWARDS): number {
  return r2(Math.max(0, Math.min(reward, cfg.dailyCapAthx - earnedTodayAthx)));
}
