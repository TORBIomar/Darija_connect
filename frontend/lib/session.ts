const KEY = "dc_session";

/** Copie en mémoire, pour les navigateurs qui bloquent le stockage local. */
let current: string | null = null;

export function getSessionId(): string | null {
  try {
    return localStorage.getItem(KEY) ?? current;
  } catch {
    return current;
  }
}

export function saveSessionId(id: string): void {
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // La session ne dure alors que le temps de la page.
  }
}
