import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Persistent local list (newest first) — training history works offline. */
export function useLocalList<T>(key: string, max = 200) {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(key).then((v) => v && setItems(JSON.parse(v))).catch(() => undefined);
  }, [key]);
  const add = useCallback(
    (item: T) =>
      setItems((prev) => {
        const next = [item, ...prev].slice(0, max);
        AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
        return next;
      }),
    [key, max],
  );
  const update = useCallback(
    (match: (t: T) => boolean, patch: Partial<T>) =>
      setItems((prev) => {
        const next = prev.map((t) => (match(t) ? { ...t, ...patch } : t));
        AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
        return next;
      }),
    [key],
  );
  const clear = useCallback(() => {
    setItems([]);
    AsyncStorage.removeItem(key).catch(() => undefined);
  }, [key]);
  return { items, add, update, clear };
}
