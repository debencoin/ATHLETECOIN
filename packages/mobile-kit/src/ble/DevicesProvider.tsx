import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { DeviceKind } from '@athx/core';
import { connectDevice, scanDevices, type Connection, type FoundDevice } from './DeviceHub';

interface DevicesCtx {
  connections: Partial<Record<DeviceKind, Connection>>;
  found: FoundDevice[];
  scanning: boolean;
  error: string | null;
  connecting: string | null;
  scan(kinds: DeviceKind[]): void;
  stopScan(): void;
  connect(d: FoundDevice): Promise<Connection>;
  disconnect(kind: DeviceKind): Promise<void>;
}

const Ctx = createContext<DevicesCtx | null>(null);

export function DevicesProvider({ children }: { children: React.ReactNode }) {
  const [connections, setConnections] = useState<Partial<Record<DeviceKind, Connection>>>({});
  const [found, setFound] = useState<FoundDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopScan = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setScanning(false);
  }, []);

  const scan = useCallback(
    (kinds: DeviceKind[]) => {
      stopScan();
      setFound([]);
      setError(null);
      setScanning(true);
      stopRef.current = scanDevices(
        kinds,
        (d) => setFound((prev) => (prev.some((p) => p.id === d.id) ? prev.map((p) => (p.id === d.id ? d : p)) : [...prev, d])),
        { onError: setError },
      );
      timeoutRef.current = setTimeout(stopScan, 15_000);
    },
    [stopScan],
  );

  const connect = useCallback(
    async (d: FoundDevice) => {
      stopScan();
      setConnecting(d.id);
      setError(null);
      try {
        const existing = connections[d.kind];
        if (existing) await existing.disconnect();
        const c = await connectDevice(d);
        c.onDisconnect(() => setConnections((prev) => (prev[d.kind] === c ? { ...prev, [d.kind]: undefined } : prev)));
        setConnections((prev) => ({ ...prev, [d.kind]: c }));
        return c;
      } catch (e) {
        setError((e as Error).message ?? 'Could not connect');
        throw e;
      } finally {
        setConnecting(null);
      }
    },
    [connections, stopScan],
  );

  const disconnect = useCallback(
    async (kind: DeviceKind) => {
      const c = connections[kind];
      setConnections((prev) => ({ ...prev, [kind]: undefined }));
      await c?.disconnect();
    },
    [connections],
  );

  useEffect(() => () => stopRef.current?.(), []);

  const value = useMemo(
    () => ({ connections, found, scanning, error, connecting, scan, stopScan, connect, disconnect }),
    [connections, found, scanning, error, connecting, scan, stopScan, connect, disconnect],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDevices() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDevices must be inside <DevicesProvider>');
  return c;
}
