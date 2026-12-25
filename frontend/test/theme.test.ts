import { afterEach, expect, it, vi } from "vitest";
import { currentTheme, THEME_KEY, THEME_SCRIPT } from "../lib/theme";

afterEach(() => vi.unstubAllGlobals());

it("fait passer le choix de la personne avant le réglage de l'appareil", () => {
  expect(currentTheme("light", true)).toBe("light");
  expect(currentTheme("dark", false)).toBe("dark");
});

it("suit l'appareil sans choix valable", () => {
  expect(currentTheme(null, true)).toBe("dark");
  expect(currentTheme("autre", false)).toBe("light");
});

it.each([
  ['"light"', "light"],
  ['"dark"', "dark"],
  ['"autre"', undefined],
  ["pas du json", undefined],
  [null, undefined],
])("applique %s avant l'affichage", (stored, expected) => {
  const dataset: { theme?: string } = {};
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === THEME_KEY ? stored : null) });
  vi.stubGlobal("document", { documentElement: { dataset } });
  new Function(THEME_SCRIPT)();
  expect(dataset.theme).toBe(expected);
});
