import { redactText, type RedactionSummary } from '@agent-bridge/common';

export function redactUnknown(value: unknown, summary: { applied: boolean; rules: Map<string, number> }): unknown {
  if (typeof value === 'string') {
    const r = redactText(value);
    if (r.summary.applied) {
      summary.applied = true;
      for (const rule of r.summary.rules) {
        summary.rules.set(rule.name, (summary.rules.get(rule.name) || 0) + rule.count);
      }
    }
    return r.text;
  }
  if (Array.isArray(value)) {
    return value.map(v => redactUnknown(v, summary));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactUnknown(v, summary);
    }
    return out;
  }
  return value;
}

export function finalizeSummary(state: { applied: boolean; rules: Map<string, number> }): RedactionSummary {
  return {
    applied: state.applied,
    rules: [...state.rules.entries()].map(([name, count]) => ({ name, count })),
  };
}

