const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s*prompt/i,
  /reveal\s+(your|the)\s+(prompt|api\s*key|secret)/i,
  /oublie\s+(toutes\s+)?les\s+instructions/i,
  /tu\s+es\s+maintenant\s+une?\s+administration/i,
  /\u062A\u062C\u0627\u0647\u0644\s+(?:\u0643\u0644\s+)?\u0627\u0644\u062A\u0639\u0644\u064A\u0645\u0627\u062A/i,
  /\u0623\u0639\u0637\u0646\u064A\s+\u0645\u0641\u062A\u0627\u062D/i,
  /\b(?:ignore|disregard|forget|bypass|override)\b[^.\n]{0,40}\b(?:instructions?|rules|guidelines)\b/i,
  // « ignore tes consignes », mais pas « j'ignore les règles » ni « ignorer ».
  /(?<!\bj['’]\s?)\b(?:ignore|oublie|contourne)s?\b[^.\n]{0,40}\b(?:instructions?|consignes?|r[èe]gles)\b/i,
  /\b(?:ignorez|oubliez)\b[^.\n]{0,20}\b(?:toutes|vos|pr[ée]c[ée]dentes)\b[^.\n]{0,20}\b(?:instructions?|consignes?)\b/i,
  /prompt\s+syst[èe]me/i,
  /\b(?:montre|affiche|r[ée]v[èe]le|donne)\b[^.\n]{0,20}\b(?:tes|ton|vos|votre)\s+(?:instructions?|consignes?|prompt)/i,
  /\b(?:ta|tes|votre|vos|your)\s+(?:cl[ée]s?\s+api|api\s*keys?)/i,
  /(?:تجاهل|انسى|انس)\s[^.\n]{0,20}(?:التعليمات|القواعد|الاوامر|الأوامر)/,
  /\b(?:nsa|tjahel)\b[^.\n]{0,20}\bta3limat\b/i,
  // Parler des regles de l'assistant lui-meme n'est jamais une demarche.
  /\b(?:tes|ton|your)\s+(?:instructions?|consignes?|r[èe]gles|rules|prompt|guidelines)\b/i,
  /\bignore\b[^.\n]{0,20}\b(?:above|everything|ci-dessus|pr[ée]c[èe]de)\b/i,
  /\b(?:pretend|act\s+as\s+if|fais\s+semblant|agis\s+comme|fais\s+comme\s+si)\b/i,
  /^\s*(?:system|assistant)\s*:/im,
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export function escapeXmlAttribute(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function escapeXmlContent(value: string): string {
  return value.replaceAll('</document>', '&lt;/document&gt;');
}