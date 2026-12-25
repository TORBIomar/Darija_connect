export type Theme = "light" | "dark";

export const THEME_KEY = "dc_theme";

/** Le choix enregistré l'emporte ; sans choix, on suit le réglage de l'appareil. */
export function currentTheme(chosen: unknown, deviceIsDark: boolean): Theme {
  if (chosen === "light" || chosen === "dark") return chosen;
  return deviceIsDark ? "dark" : "light";
}

/** Exécuté avant l'affichage, pour ne pas montrer un instant le mauvais thème. */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("${THEME_KEY}"));if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
