import { redactText, REQUIRED_PROPOSAL_SECTIONS } from '@agent-bridge/common';
import type { ProposalType } from '@agent-bridge/common';

const CHROME_PHRASES = [
  'Skip to content',
  'Search code',
  'Create saved search',
  'Submit feedback',
  'Notifications',
  'Fork your own copy',
];

export type CustomProposalValidationResult =
  | {
      ok: true;
      requiredSections: string[];
      missingSections: string[];
      errors: string[];
    }
  | {
      ok: false;
      requiredSections: string[];
      missingSections: string[];
      errors: string[];
    };

export function validateCustomProposalSpec(proposalType: ProposalType, title: string, specMd: string): CustomProposalValidationResult {
  const errors: string[] = [];
  if (title.length > 200) errors.push('Title too long (max 200 chars)');
  if (specMd.length > 300_000) errors.push('Spec too large (max 300_000 chars)');

  const requiredSections = [...(REQUIRED_PROPOSAL_SECTIONS as any)[proposalType]] as string[] | undefined;
  const required = requiredSections || [];
  const missingSections = required.filter(section => !specMd.includes(section));
  if (missingSections.length) {
    errors.push(`Missing required sections: ${missingSections.join(', ')}`);
  }

  for (const phrase of CHROME_PHRASES) {
    if (specMd.includes(phrase)) {
      errors.push(`Spec contains page chrome phrase: ${phrase}`);
    }
  }

  const r = redactText(specMd);
  if (r.summary.applied) {
    const rules = r.summary.rules.map(rr => `${rr.name}(${rr.count})`).join(', ');
    errors.push(`Spec appears to contain secret-like strings (${rules}); remove them before submitting.`);
  }

  const ok = errors.length === 0;
  return {
    ok: ok as any,
    requiredSections: required,
    missingSections,
    errors,
  } as CustomProposalValidationResult;
}

