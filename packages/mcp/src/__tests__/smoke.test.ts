import { describe, it, expect } from 'vitest';
import { proposalTemplateMarkdown, requiredSectionsFor } from '../proposals.js';

describe('mcp', () => {
  it('has a test harness', () => {
    expect(true).toBe(true);
  });

  it('proposal_template includes required project_seed sections', () => {
    const md = proposalTemplateMarkdown('project_seed', 'Roadmap');
    for (const s of requiredSectionsFor('project_seed')) {
      expect(md).toContain(s);
    }
  });
});

