import React, { createContext, useContext } from 'react';
import type { IsoSetSummary } from '@athx/core';
import { useLocalList } from '@athx/mobile-kit';

export interface SavedSet {
  summary: IsoSetSummary;
  repPeaks: number[];
  athx: number | null;
  verified: boolean | null;
  status: 'local' | 'submitted' | 'rejected';
  note?: string;
  savedAt: string;
}

type Ctx = ReturnType<typeof useLocalList<SavedSet>> & { bodyMassKg: number | null; setBodyMass: (kg: number | null) => void };
const SetsCtx = createContext<Ctx | null>(null);

export function SetsProvider({ children }: { children: React.ReactNode }) {
  const list = useLocalList<SavedSet>('iso.sets.v1');
  const mass = useLocalList<number>('iso.bodymass.v1', 1);
  return (
    <SetsCtx.Provider value={{ ...list, bodyMassKg: mass.items[0] ?? null, setBodyMass: (kg) => (kg ? mass.add(kg) : mass.clear()) }}>
      {children}
    </SetsCtx.Provider>
  );
}

export function useSets() {
  const c = useContext(SetsCtx);
  if (!c) throw new Error('useSets outside provider');
  return c;
}
