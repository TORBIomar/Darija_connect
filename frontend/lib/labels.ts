export type AnswerLanguage = "auto" | "fr" | "darija_ar" | "darija_arabizi" | "ar";

export const LANGUAGES: Array<{ value: Exclude<AnswerLanguage, "auto">; label: string }> = [
  { value: "fr", label: "Français" },
  { value: "darija_ar", label: "الدارجة" },
  { value: "darija_arabizi", label: "Darija (arabizi)" },
  { value: "ar", label: "العربية" },
];

const LANGUAGE_NAMES: Record<string, string> = {
  fr: "Français",
  darija_ar: "Darija en arabe",
  darija_arabizi: "Darija en arabizi",
  ar: "Arabe",
  mixed: "Arabe et français",
};

const DOMAIN_NAMES: Record<string, string> = {
  etat_civil: "État civil",
  documents_courants: "Documents courants",
  orientation: "Orientation",
};

export function languageLabel(code: string): string {
  return LANGUAGE_NAMES[code] ?? "Autre";
}

export function domainLabel(code: string): string {
  return DOMAIN_NAMES[code] ?? "Autre";
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`;
}

export function sourcesHeading(status: string | undefined, count: number): string {
  return status === "ANSWERED"
    ? `Réponse appuyée sur ${plural(count, "source officielle", "sources officielles")}`
    : "Documents consultés";
}

/** Vrai quand l'écriture arabe domine : sert à choisir la direction du texte. */
export function isArabic(text: string): boolean {
  const arabic = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z\u00C0-\u024F]/g)?.length ?? 0;
  return arabic > latin;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
