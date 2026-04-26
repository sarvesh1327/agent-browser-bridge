export const REDACTION_RULES = [
  { name: "bearer_token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/gi },
  { name: "github_token", pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g },
  { name: "openai_key", pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: "aws_access_key", pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "private_key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { name: "password_kv", pattern: /\b(password|passwd|pwd|secret|api[_-]?key|token)\s*[:=]\s*["']?[^"'\s]{8,}/gi },
  { name: "credit_card_like", pattern: /\b(?:\d[ -]*?){13,19}\b/g }
];

export type RedactionSummary = {
  applied: boolean;
  rules: Array<{ name: string; count: number }>;
};

export function redactText(text: string): { text: string; summary: RedactionSummary } {
  let redactedText = text;
  const rules = [];
  let applied = false;

  for (const rule of REDACTION_RULES) {
    let count = 0;
    redactedText = redactedText.replace(rule.pattern, () => {
      count++;
      return `[REDACTED:${rule.name}]`;
    });
    if (count > 0) {
      rules.push({ name: rule.name, count });
      applied = true;
    }
  }

  return { text: redactedText, summary: { applied, rules } };
}
