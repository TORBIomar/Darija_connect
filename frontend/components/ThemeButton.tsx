"use client";

import { useEffect, useSyncExternalStore } from "react";
import { currentTheme, THEME_KEY, type Theme } from "../lib/theme";
import { useStored } from "../lib/useStored";

const DARK = "(prefers-color-scheme: dark)";

function watchDevice(listener: () => void): () => void {
  const query = window.matchMedia(DARK);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** Propose toujours l'autre thème que celui affiché. */
export function ThemeButton({
  iconOnly = false,
  className = "",
}: {
  iconOnly?: boolean;
  className?: string;
}) {
  const [chosen, save] = useStored<Theme | null>(THEME_KEY, null);
  // `null` pendant le rendu serveur, qui ne connaît pas l'appareil.
  const deviceIsDark = useSyncExternalStore<boolean | null>(
    watchDevice,
    () => window.matchMedia(DARK).matches,
    () => null,
  );
  const theme = currentTheme(chosen, deviceIsDark ?? false);

  useEffect(() => {
    if (deviceIsDark === null) return;
    if (chosen) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  }, [chosen, theme, deviceIsDark]);

  const label = theme === "dark" ? "Mode clair" : "Mode sombre";
  return (
    <button
      type="button"
      onClick={() => save(theme === "dark" ? "light" : "dark")}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-gris hover:text-encre ${
        deviceIsDark === null ? "invisible" : ""
      } ${className}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {theme === "dark" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
          </>
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        )}
      </svg>
      {!iconOnly && label}
    </button>
  );
}
