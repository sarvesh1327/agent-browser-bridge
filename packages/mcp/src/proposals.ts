import { REQUIRED_PROPOSAL_SECTIONS } from '@agent-bridge/common';
import type { ProposalType } from '@agent-bridge/common';

export function requiredSectionsFor(proposalType: ProposalType): string[] {
  return [...(REQUIRED_PROPOSAL_SECTIONS as any)[proposalType]] as string[];
}

export function requiredSectionsBlurb(): string {
  const types: ProposalType[] = ['note', 'research_brief', 'skill', 'project_seed'];
  return types
    .map(t => `${t}: ${requiredSectionsFor(t).join(' | ')}`)
    .join('\n');
}

export function proposalTemplateMarkdown(proposalType: ProposalType, title: string): string {
  const sections = requiredSectionsFor(proposalType);
  const lines: string[] = [`# ${title || 'Untitled'}`, ''];
  for (const h of sections) {
    lines.push(h);
    lines.push('');
    lines.push('_TBD_');
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

