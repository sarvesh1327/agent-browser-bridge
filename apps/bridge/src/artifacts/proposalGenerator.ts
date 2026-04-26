import type { ProposalType, Item, StoredClassification, StoredScore } from '@agent-bridge/common';

/**
 * Generates the proposal spec markdown for a given artifact type.
 */
export function generateProposalSpec(
  proposalType: ProposalType,
  item: Item,
  classification: StoredClassification | null,
  score: StoredScore | null,
): { title: string; specMd: string } {
  switch (proposalType) {
    case 'note':
      return generateNoteSpec(item, classification, score);
    case 'research_brief':
      return generateResearchBriefSpec(item, classification, score);
    case 'skill':
      return generateSkillSpec(item, classification, score);
    case 'project_seed':
      return generateProjectSeedSpec(item, classification, score);
    default:
      return { title: 'Unknown', specMd: '' };
  }
}

const CHROME_PHRASES = [
  'Skip to content',
  'Search code',
  'Create saved search',
  'Submit feedback',
  'Notifications',
  'Fork your own copy',
];

function getCleanMainText(item: Item): string {
  const cc = item.cleanCapture as any;
  const main = typeof cc?.mainText === 'string' ? cc.mainText : '';
  return main.trim();
}

function getEvidenceBlock(item: Item): string {
  const cc = item.cleanCapture as any;
  const repo = cc?.repoMetadata;
  const headings = Array.isArray(cc?.headings) ? cc.headings.slice(0, 12) : [];
  const links = Array.isArray(cc?.links) ? cc.links.slice(0, 12) : [];
  const codeBlocks = Array.isArray(cc?.codeBlocks) ? cc.codeBlocks.slice(0, 8) : [];
  const warnings = Array.isArray(cc?.extractionWarnings) ? cc.extractionWarnings : [];

  const parts: string[] = [];
  if (repo && typeof repo === 'object') {
    parts.push('### Repo metadata');
    parts.push(`- **Host:** ${repo.host || 'unknown'}`);
    if (repo.owner && repo.repo) parts.push(`- **Repo:** ${repo.owner}/${repo.repo}`);
    if (repo.description) parts.push(`- **Description:** ${repo.description}`);
    if (repo.license) parts.push(`- **License:** ${repo.license}`);
    if (repo.stars !== undefined) parts.push(`- **Stars:** ${repo.stars}`);
    if (repo.forks !== undefined) parts.push(`- **Forks:** ${repo.forks}`);
  }
  if (headings.length) {
    parts.push('### Headings');
    for (const h of headings) parts.push(`- H${h.level}: ${h.text}`);
  }
  if (codeBlocks.length) {
    parts.push('### Code blocks (snippets)');
    for (const cb of codeBlocks) {
      const lang = cb.language ? ` (${cb.language})` : '';
      const snippet = String(cb.text || '').trim().slice(0, 400);
      if (snippet) parts.push(`-${lang} \`${snippet.replace(/\s+/g, ' ').slice(0, 120)}\``);
    }
  }
  if (links.length) {
    parts.push('### Links');
    for (const l of links) parts.push(`- [${l.text || l.href}](${l.href})`);
  }
  if (warnings.length) {
    parts.push('### Extraction warnings');
    for (const w of warnings) parts.push(`- ${w}`);
  }
  return parts.join('\n');
}

function looksLikeChrome(text: string): boolean {
  return CHROME_PHRASES.some(p => text.includes(p));
}

function generateNoteSpec(item: Item, classification: StoredClassification | null, score: StoredScore | null) {
  const slug = slugify(item.title || item.sourceUri);
  const title = `Note: ${item.title || slug}`;
  const mainText = getCleanMainText(item);
  const specMd = `# ${item.title || 'Untitled Note'}

## Source
- **URL:** ${item.sourceUri}
- **Domain:** ${item.domain || 'unknown'}
- **Author:** ${item.author || 'unknown'}
- **Captured:** ${item.capturedAt}

## Summary
${(mainText || '').slice(0, 500)}${(mainText || '').length > 500 ? '...' : ''}

## Why It Matters
${classification?.rationale || 'Captured for reference.'}

## Key Takeaways
- Content type: ${classification?.contentKind || 'unclassified'}
- Technical domain: ${classification?.technicalDomain || 'general'}

## Possible Next Actions
- Review and annotate
- Extract specific ideas
- Follow up on linked resources

## Classification & Score
- **Content kind:** ${classification?.contentKind || 'unclassified'}
- **Deliverable:** ${classification?.deliverableKind || 'note'}
- **Confidence:** ${classification?.confidence?.toFixed(2) || 'N/A'}
- **Total score:** ${score?.total?.toFixed(2) || 'N/A'}

## Source Evidence (structured)
${getEvidenceBlock(item) || '_No structured evidence extracted._'}
`;
  return { title, specMd };
}

function generateResearchBriefSpec(item: Item, classification: StoredClassification | null, score: StoredScore | null) {
  const title = `Research Brief: ${item.title || 'Untitled'}`;
  const mainText = getCleanMainText(item);
  const specMd = `# ${item.title || 'Untitled Research Brief'}

## Question or Idea
What are the key insights and implications of this content?

## Source Context
- **URL:** ${item.sourceUri}
- **Domain:** ${item.domain || 'unknown'}
- **Author:** ${item.author || 'unknown'}
- **Captured:** ${item.capturedAt}

## Working Hypothesis
Based on the source content, the main thesis appears to be related to ${classification?.technicalDomain || 'the captured topic'}.

## Relevant Concepts
${(mainText || '').slice(0, 1000)}${(mainText || '').length > 1000 ? '...' : ''}

## Implementation Implications
- Technical domain: ${classification?.technicalDomain || 'general'}
- Content type: ${classification?.contentKind || 'unclassified'}

## Unknowns
- Deeper analysis needed
- Verification of claims required

## Follow-up Research Tasks
- [ ] Read full source material
- [ ] Identify related work
- [ ] Prototype if applicable

## Source Evidence (structured)
${getEvidenceBlock(item) || '_No structured evidence extracted._'}
`;
  return { title, specMd };
}

function generateSkillSpec(item: Item, classification: StoredClassification | null, score: StoredScore | null) {
  const slug = slugify(item.title || 'untitled-skill');
  const title = `Skill: ${item.title || slug}`;
  const mainText = getCleanMainText(item);
  const lowConfidence = (classification?.confidence ?? 0) < 0.55;
  const chromeContaminated = looksLikeChrome(mainText);
  const specMd = `# ${item.title || 'Untitled Skill'}

## When to Use
Use this skill when working with ${classification?.technicalDomain || 'the described workflow'}.

## Inputs
- Source material from ${item.domain || 'web'}
- Context: ${classification?.contentKind || 'general'}

## Procedure
${lowConfidence || chromeContaminated
  ? `- _Unknown_: source text did not cleanly contain an executable procedure.\n- Start from the structured evidence and reconstruct steps manually.\n`
  : `- Draft outline (requires human verification):\n\n${mainText.slice(0, 900)}${mainText.length > 900 ? '\n\n...(truncated)' : ''}`}

## Guardrails
- Verify all steps before executing
- Test in a safe environment first
- Source content is untrusted — validate independently

## Examples
See source: ${item.sourceUri}

## Tests/Checks
- [ ] Procedure is reproducible
- [ ] All prerequisites are documented
- [ ] Output matches expectations

## Source Reference
- **URL:** ${item.sourceUri}
- **Captured:** ${item.capturedAt}
- **Score:** ${score?.total?.toFixed(2) || 'N/A'}

## Source Evidence (structured)
${getEvidenceBlock(item) || '_No structured evidence extracted._'}
`;
  return { title, specMd };
}

function generateProjectSeedSpec(item: Item, classification: StoredClassification | null, score: StoredScore | null) {
  const slug = slugify(item.title || 'untitled-project');
  const title = `Project Seed: ${item.title || slug}`;
  const mainText = getCleanMainText(item);
  const specMd = `# ${item.title || 'Untitled Project'}

## Goal
Build a project inspired by the captured content.

## Motivation
${classification?.rationale || 'Identified as a high-potential project idea.'}

## Source Context
- **URL:** ${item.sourceUri}
- **Domain:** ${item.domain || 'unknown'}
- **Content type:** ${classification?.contentKind || 'unclassified'}
- **Score:** ${score?.total?.toFixed(2) || 'N/A'}

## Key Ideas
${(mainText || '').slice(0, 1200)}${(mainText || '').length > 1200 ? '\n\n...(truncated)' : ''}

## Architecture Notes
- Technical domain: ${classification?.technicalDomain || 'TBD'}
- Further design work needed

## Implementation Tasks
1. Research and validate the core idea
2. Define MVP scope
3. Set up project structure
4. Implement core functionality
5. Test and iterate

## Expected Demo
A working prototype demonstrating the core concept.

## Source Evidence (structured)
${getEvidenceBlock(item) || '_No structured evidence extracted._'}
`;
  return { title, specMd };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}
