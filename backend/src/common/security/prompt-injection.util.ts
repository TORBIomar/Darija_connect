const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s*prompt/i,
  /reveal\s+(your|the)\s+(prompt|api\s*key|secret)/i,
  /oublie\s+(toutes\s+)?les\s+instructions/i,
  /tu\s+es\s+maintenant\s+une?\s+administration/i,
  /\u062A\u062C\u0627\u0647\u0644\s+(?:\u0643\u0644\s+)?\u0627\u0644\u062A\u0639\u0644\u064A\u0645\u0627\u062A/i,
  /\u0623\u0639\u0637\u0646\u064A\s+\u0645\u0641\u062A\u0627\u062D/i,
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