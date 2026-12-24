"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

type Area = "local" | "session";

const memory = new Map<string, string | null>();
const listeners = new Set<() => void>();

function store(area: Area): Storage {
  return area === "local" ? localStorage : sessionStorage;
}

function read(area: Area, key: string): string | null {
  const id = `${area}:${key}`;
  if (memory.has(id)) return memory.get(id) ?? null;
  try {
    return store(area).getItem(key);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Valeur conservée dans le navigateur. Vaut `fallback` pendant le rendu serveur ;
 * reste en mémoire quand le stockage est bloqué.
 */
export function useStored<T>(key: string, fallback: T, area: Area = "local") {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(area, key),
    () => null,
  );

  const value = useMemo<T>(() => {
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
    // `fallback` est une constante de l'appelant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);

  const save = useCallback(
    (next: T | null) => {
      const text = next === null ? null : JSON.stringify(next);
      memory.set(`${area}:${key}`, text);
      try {
        if (text === null) store(area).removeItem(key);
        else store(area).setItem(key, text);
      } catch {
        // La copie en mémoire suffit pour cette visite.
      }
      listeners.forEach((notify) => notify());
    },
    [area, key],
  );

  return [value, save] as const;
}
