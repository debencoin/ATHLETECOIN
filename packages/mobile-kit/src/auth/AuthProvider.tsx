import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AthxApi, type Role, type User } from '@athx/core';

const TOKEN_KEY = 'athx.token';

// SecureStore on phones; localStorage for the web demo build.
const webStore = (globalThis as unknown as { localStorage?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } }).localStorage;
const tokenStore = {
  get: (): Promise<string | null> =>
    Platform.OS === 'web' ? Promise.resolve(webStore?.getItem(TOKEN_KEY) ?? null) : SecureStore.getItemAsync(TOKEN_KEY),
  set: (v: string): Promise<void> =>
    Platform.OS === 'web' ? Promise.resolve(webStore?.setItem(TOKEN_KEY, v)) : SecureStore.setItemAsync(TOKEN_KEY, v),
  del: (): Promise<void> =>
    Platform.OS === 'web' ? Promise.resolve(webStore?.removeItem(TOKEN_KEY)) : SecureStore.deleteItemAsync(TOKEN_KEY),
};

interface AuthCtx {
  api: AthxApi;
  user: User | null;
  ready: boolean;
  /** true when no server URL is configured — apps run fully offline/demo. */
  offline: boolean;
  login(username: string, password: string): Promise<void>;
  register(b: { username: string; email: string; password: string; role: Role }): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ apiUrl, children }: { apiUrl: string | undefined; children: React.ReactNode }) {
  const api = useMemo(() => new AthxApi(apiUrl ?? ''), [apiUrl]);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const offline = !apiUrl;

  useEffect(() => {
    (async () => {
      try {
        const t = await tokenStore.get();
        if (t && !offline) {
          api.token = t;
          setUser((await api.me()).user);
        }
      } catch {
        api.token = null;
      } finally {
        setReady(true);
      }
    })();
  }, [api, offline]);

  const accept = useCallback(
    async ({ token, user: u }: { token: string; user: User }) => {
      api.token = token;
      await tokenStore.set(token);
      setUser(u);
    },
    [api],
  );

  const value = useMemo<AuthCtx>(
    () => ({
      api,
      user,
      ready,
      offline,
      login: async (username, password) => accept(await api.login({ username, password })),
      register: async (b) => accept(await api.register(b)),
      logout: async () => {
        api.token = null;
        await tokenStore.del();
        setUser(null);
      },
      refresh: async () => {
        if (api.token) setUser((await api.me()).user);
      },
    }),
    [api, user, ready, offline, accept],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be inside <AuthProvider>');
  return c;
}
