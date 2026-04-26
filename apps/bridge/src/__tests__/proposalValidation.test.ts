import { describe, it, expect } from 'vitest';
import { validateCustomProposalSpec } from '../artifacts/proposalValidation.js';

describe('custom proposal validation', () => {
  it('returns all missing sections at once (project_seed)', () => {
    const res = validateCustomProposalSpec('project_seed', '90-day learning roadmap', '# 90-day learning roadmap\n\n## Goal\n\n_TBD_\n');
    expect(res.ok).toBe(false);
    expect(res.requiredSections).toContain('## Constraints');
    expect(res.requiredSections).toContain('## Acceptance Criteria');
    expect(res.missingSections.length).toBeGreaterThan(0);
    expect(res.errors.join('\n')).toContain('Missing required sections');
  });

  it('accepts roadmap project_seed when all required sections exist', () => {
    const md = `# 90-day learning roadmap

## Goal
TBD

## Motivation
TBD

## Implementation Tasks
TBD

## Expected Demo
TBD

## Constraints
TBD

## Acceptance Criteria
TBD
`;
    const res = validateCustomProposalSpec('project_seed', '90-day learning roadmap', md);
    expect(res.ok).toBe(true);
    expect(res.missingSections).toEqual([]);
    expect(res.errors).toEqual([]);
  });
});

