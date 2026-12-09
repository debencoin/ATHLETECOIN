import React, { createContext, useContext } from 'react';
import type { SprintDistanceId } from '@athx/core';
import { useLocalList } from '@athx/mobile-kit';

export interface SavedRun {
  sid: string;
  distance: SprintDistanceId;
  seconds: number;
  topSpeedMph: number;
  athx: number | null;
  note?: string;
  at: string;
}

type Ctx = ReturnType<typeof useLocalList<SavedRun>>;
const RunsCtx = createContext<Ctx | null>(null);

export function RunsProvider({ children }: { children: React.ReactNode }) {
  const list = useLocalList<SavedRun>('wear.runs.v1');
  return <RunsCtx.Provider value={list}>{children}</RunsCtx.Provider>;
}

export function useRuns() {
  const c = useContext(RunsCtx);
  if (!c) throw new Error('useRuns outside provider');
  return c;
}
