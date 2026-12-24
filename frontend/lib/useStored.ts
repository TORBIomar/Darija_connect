"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

type Area = "local" | "session";

/** Valeurs que le navigateur a refusé d'enregistrer : elles durent le temps de la page. */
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

function parse<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const notifyAll = () => listeners.forEach((notify) => notify());

function subscribe(listener: () => void): () => void {
  // L'événement « storage » vient des autres onglets du même site.
  if (listeners.size === 0) window.addEventListener("storage", notifyAll);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", notifyAll);
  };
}

/**
 * Modifie une valeur à partir de ce qui est enregistré à cet instant, et non de ce
 * que la page affichait : un autre onglet a pu la changer entre-temps.
 */
export function updateStored<T>(
  area: Area,
  key: string,
  fallback: T,
  change: (current: T) => T | null,
): void {
  const next = change(parse(read(area, key), fallback));
  const text = next === null ? null : JSON.stringify(next);
  const id = `${area}:${key}`;
  try {
    if (text === null) store(area).removeItem(key);
    else store(area).setItem(key, text);
    memory.delete(id);
  } catch {
    memory.set(id, text);
  }
  notifyAll();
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

  // `fallback` est une constante de l'appelant.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo<T>(() => parse(raw, fallback), [raw]);

  const save = useCallback(
    (next: T | null) => updateStored<T | null>(area, key, null, () => next),
    [area, key],
  );

  return [value, save] as const;
}
