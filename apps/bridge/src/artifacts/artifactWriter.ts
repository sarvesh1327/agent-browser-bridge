import fs from 'node:fs';
import path from 'node:path';
import type { Proposal, Item, StoredClassification, StoredScore } from '@agent-bridge/common';

/**
 * Writes artifact files to the local workspace.
 * Enforces workspace root to prevent path traversal.
 */
export class ArtifactWriter {
  private workspaceRoot: string;

  constructor(workspaceDir: string) {
    this.workspaceRoot = path.resolve(workspaceDir);
    // Ensure workspace directory exists
    fs.mkdirSync(this.workspaceRoot, { recursive: true });
  }

  /**
   * Preview the paths that would be written for a proposal (no filesystem writes).
   * Uses proposal title slug first, then item title fallback.
   */
  previewPaths(proposal: Proposal, item: Item): string[] {
    switch (proposal.proposalType) {
      case 'note': {
        const date = new Date().toISOString().slice(0, 10);
        const slug = this.safeSlug(proposal.title || item.title || 'untitled');
        return [this.safePath(`notes/${date}-${slug}.md`)];
      }
      case 'research_brief': {
        const slug = this.safeSlug(proposal.title || item.title || 'untitled');
        const dir = this.safePath(`briefs/${slug}`);
        return [path.join(dir, 'research-brief.md')];
      }
      case 'skill': {
        const slug = this.safeSlug(proposal.title || item.title || 'untitled-skill');
        const dir = this.safePath(`skills/${slug}`);
        return [path.join(dir, 'SKILL.md')];
      }
      case 'project_seed': {
        const slug = this.safeSlug(proposal.title || item.title || 'untitled-project');
        const dir = this.safePath(`projects/${slug}`);
        return [
          path.join(dir, 'README.md'),
          path.join(dir, 'design.md'),
          path.join(dir, 'tasks.json'),
          path.join(dir, 'source.md'),
          path.join(dir, '.agent-bridge-artifact.json'),
        ];
      }
      default:
        throw new Error(`Unknown proposal type: ${proposal.proposalType}`);
    }
  }

  /**
   * Write artifact files for a proposal.
   * Returns array of created file paths.
   */
  write(
    proposal: Proposal,
    item: Item,
    classification: StoredClassification | null,
    score: StoredScore | null,
  ): string[] {
    switch (proposal.proposalType) {
      case 'note':
        return this.writeNote(proposal, item, classification, score);
      case 'research_brief':
        return this.writeResearchBrief(proposal, item, classification, score);
      case 'skill':
        return this.writeSkill(proposal, item, classification, score);
      case 'project_seed':
        return this.writeProjectSeed(proposal, item, classification, score);
      default:
        throw new Error(`Unknown proposal type: ${proposal.proposalType}`);
    }
  }

  private writeNote(
    proposal: Proposal, item: Item,
    classification: StoredClassification | null, score: StoredScore | null
  ): string[] {
    const date = new Date().toISOString().slice(0, 10);
    const slug = this.safeSlug(proposal.title || item.title || 'untitled');
    const filePath = this.safePath(`notes/${date}-${slug}.md`);
    this.writeFile(filePath, this.generateFrontmatter(proposal, item) + proposal.specMd);
    this.writeManifest(path.dirname(filePath), proposal, item, [filePath]);
    return [filePath];
  }

  private writeResearchBrief(
    proposal: Proposal, item: Item,
    classification: StoredClassification | null, score: StoredScore | null
  ): string[] {
    const slug = this.safeSlug(proposal.title || item.title || 'untitled');
    const dir = this.safePath(`briefs/${slug}`);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, 'research-brief.md');
    this.writeFile(filePath, this.generateFrontmatter(proposal, item) + proposal.specMd);
    this.writeManifest(dir, proposal, item, [filePath]);
    return [filePath];
  }

  private writeSkill(
    proposal: Proposal, item: Item,
    classification: StoredClassification | null, score: StoredScore | null
  ): string[] {
    const slug = this.safeSlug(proposal.title || item.title || 'untitled-skill');
    const dir = this.safePath(`skills/${slug}`);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, 'SKILL.md');
    this.writeFile(filePath, this.generateFrontmatter(proposal, item) + proposal.specMd);
    this.writeManifest(dir, proposal, item, [filePath]);
    return [filePath];
  }

  private writeProjectSeed(
    proposal: Proposal, item: Item,
    classification: StoredClassification | null, score: StoredScore | null
  ): string[] {
    const slug = this.safeSlug(proposal.title || item.title || 'untitled-project');
    const dir = this.safePath(`projects/${slug}`);
    fs.mkdirSync(dir, { recursive: true });

    const paths: string[] = [];

    // README.md
    const readmePath = path.join(dir, 'README.md');
    this.writeFile(readmePath, this.generateFrontmatter(proposal, item) + proposal.specMd);
    paths.push(readmePath);

    // design.md
    const designPath = path.join(dir, 'design.md');
    const designContent = `# Design: ${item.title || 'Untitled'}

## Architecture
TBD — to be defined during implementation planning.

## Components
- Core module
- API/interface layer
- Tests

## Interfaces
See README.md for project context.

## Risks
- Feasibility not yet validated
- Scope may need refinement
`;
    this.writeFile(designPath, designContent);
    paths.push(designPath);

    // tasks.json
    const tasksPath = path.join(dir, 'tasks.json');
    const tasks = [
      { id: '1', title: 'Research and validate concept', status: 'todo', dependencies: [] },
      { id: '2', title: 'Define MVP scope', status: 'todo', dependencies: ['1'] },
      { id: '3', title: 'Set up project structure', status: 'todo', dependencies: ['2'] },
      { id: '4', title: 'Implement core functionality', status: 'todo', dependencies: ['3'] },
      { id: '5', title: 'Write tests', status: 'todo', dependencies: ['4'] },
    ];
    this.writeFile(tasksPath, JSON.stringify(tasks, null, 2));
    paths.push(tasksPath);

    // source.md (sanitized / structured only — avoid raw DOM dumps)
    const sourcePath = path.join(dir, 'source.md');
    const cc = item.cleanCapture as any;
    const mainText = typeof cc?.mainText === 'string' ? cc.mainText : '';
    const sourceContent = `# Source Context

- **URL:** ${item.sourceUri}
- **Domain:** ${item.domain || 'unknown'}
- **Author:** ${item.author || 'unknown'}
- **Captured:** ${item.capturedAt}
- **Content kind:** ${classification?.contentKind || 'unclassified'}
- **Score:** ${score?.total?.toFixed(2) || 'N/A'}

## Structured evidence

### Main text (cleaned)
${mainText.slice(0, 4000)}${mainText.length > 4000 ? '\n\n...(truncated)' : ''}
`;
    this.writeFile(sourcePath, sourceContent);
    paths.push(sourcePath);

    // manifest
    const manifestPath = path.join(dir, '.agent-bridge-artifact.json');
    this.writeFile(manifestPath, JSON.stringify({
      proposalId: proposal.id,
      itemId: item.id,
      artifactType: proposal.proposalType,
      createdAt: new Date().toISOString(),
      paths,
    }, null, 2));
    paths.push(manifestPath);

    return paths;
  }

  // ─── Safety helpers ──────────────────────────────────────────────────

  /**
   * Generate a safe slug from text — no path traversal.
   */
  private safeSlug(text: string): string {
    return text
      .normalize('NFC')
      .replace(/\0/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .replace(/\.\./g, '')
      .slice(0, 80) || 'untitled';
  }

  /**
   * Resolve a relative path within workspace and verify it doesn't escape.
   */
  private safePath(relativePath: string): string {
    // Reject any path traversal attempts
    if (relativePath.includes('..')) {
      throw new Error(`Path traversal detected: ${relativePath}`);
    }

    const resolved = path.resolve(this.workspaceRoot, relativePath);

    // Verify the resolved path is within workspace
    if (!resolved.startsWith(this.workspaceRoot)) {
      throw new Error(`Path escapes workspace: ${relativePath}`);
    }

    return resolved;
  }

  private writeFile(filePath: string, content: string, allowOverwrite: boolean = false) {
    if (!allowOverwrite && fs.existsSync(filePath)) {
      throw new Error(`File already exists: ${filePath}`);
    }
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, content, 'utf-8');
  }

  private generateFrontmatter(
    proposal: Proposal,
    item: Item,
  ): string {
    return `---
source_url: "${item.sourceUri}"
source_domain: "${item.domain || ''}"
captured_at: "${item.capturedAt}"
item_id: "${item.id}"
proposal_id: "${proposal.id}"
artifact_type: "${proposal.proposalType}"
created_at: "${new Date().toISOString()}"
---

`;
  }

  private writeManifest(dir: string, proposal: Proposal, item: Item, paths: string[]) {
    const manifestPath = path.join(dir, '.agent-bridge-artifact.json');
    this.writeFile(manifestPath, JSON.stringify({
      proposalId: proposal.id,
      itemId: item.id,
      artifactType: proposal.proposalType,
      createdAt: new Date().toISOString(),
      paths,
    }, null, 2));
  }
}
