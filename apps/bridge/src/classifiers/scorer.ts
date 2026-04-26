import type { Classification, Score, Item } from '@agent-bridge/common';
import { SCORE_WEIGHTS, SCORE_THRESHOLDS } from '@agent-bridge/common';

/**
 * Computes a score for a classified item using the spec formula:
 *
 * total = 0.30 * actionability
 *       + 0.20 * reproducibility
 *       + 0.20 * novelty
 *       + 0.20 * credibility
 *       + 0.10 * personal_fit
 *       - 0.25 * hype_penalty
 *
 * Individual dimension scores range from 0 to 5.
 */
export function computeScore(classification: Classification, item: Item): Score {
  const actionability = scoreActionability(classification, item);
  const reproducibility = scoreReproducibility(classification, item);
  const novelty = scoreNovelty(classification, item);
  const credibility = scoreCredibility(classification, item);
  const personalFit = scorePersonalFit(classification, item);
  const hypePenalty = scoreHypePenalty(classification, item);

  const total =
    SCORE_WEIGHTS.actionability * actionability +
    SCORE_WEIGHTS.reproducibility * reproducibility +
    SCORE_WEIGHTS.novelty * novelty +
    SCORE_WEIGHTS.credibility * credibility +
    SCORE_WEIGHTS.personalFit * personalFit +
    SCORE_WEIGHTS.hypePenalty * hypePenalty; // hypePenalty weight is already negative

  return {
    actionability,
    reproducibility,
    novelty,
    credibility,
    personalFit,
    hypePenalty,
    total: Math.round(total * 100) / 100,
  };
}

/**
 * Maps a total score to a recommended deliverable kind using spec thresholds.
 */
export function scoreToDeliverable(total: number): string {
  if (total >= SCORE_THRESHOLDS.projectSeed) return 'project_seed';
  if (total >= SCORE_THRESHOLDS.skillOrBrief) return 'skill';
  if (total >= SCORE_THRESHOLDS.note) return 'note';
  return 'ignore';
}

// ─── Dimension scorers ───────────────────────────────────────────────────────

function scoreActionability(classification: Classification, item: Item): number {
  const text = (item.rawText || '').toLowerCase();
  let score = 2.5; // baseline

  // Tutorials and workflows are more actionable
  if (classification.contentKind === 'tutorial') score += 1.5;
  if (classification.contentKind === 'workflow') score += 1.0;
  if (classification.contentKind === 'tool') score += 0.5;

  // Code blocks indicate actionability
  if (text.includes('```') || text.includes('import ') || text.includes('function ')) score += 0.5;

  // Step indicators
  if (/step \d/i.test(text) || text.includes('1.') || text.includes('first,')) score += 0.5;

  return clamp(score);
}

function scoreReproducibility(classification: Classification, item: Item): number {
  const text = (item.rawText || '').toLowerCase();
  let score = 2.5;

  // Has code = more reproducible
  if (text.includes('```')) score += 1.0;
  if (text.includes('npm ') || text.includes('pip ') || text.includes('cargo ')) score += 0.5;

  // Links to repos
  if (item.domain?.includes('github.com')) score += 1.0;

  // Tutorials are reproducible
  if (classification.contentKind === 'tutorial') score += 0.5;

  return clamp(score);
}

function scoreNovelty(classification: Classification, item: Item): number {
  let score = 3.0; // assume moderate novelty by default

  // Research tends to be novel
  if (classification.contentKind === 'research') score += 1.0;
  if (classification.contentKind === 'product_idea') score += 0.5;

  // Hype and noise less novel
  if (classification.contentKind === 'hype') score -= 1.0;
  if (classification.contentKind === 'noise') score -= 1.5;

  return clamp(score);
}

function scoreCredibility(classification: Classification, item: Item): number {
  const domain = (item.domain || '').toLowerCase();
  let score = 2.5;

  // High-credibility domains
  const credibleDomains = ['github.com', 'arxiv.org', 'docs.', 'developer.', 'blog.', 'medium.com'];
  if (credibleDomains.some(d => domain.includes(d))) score += 1.0;

  // Has author attribution
  if (item.author) score += 0.5;

  // Longer, more substantive content
  const textLen = (item.rawText || '').length;
  if (textLen > 3000) score += 0.5;
  if (textLen > 10000) score += 0.5;

  return clamp(score);
}

function scorePersonalFit(_classification: Classification, _item: Item): number {
  // In v0, default to moderate personal fit.
  // Future: load user profile/preferences and score against them.
  return 3.0;
}

function scoreHypePenalty(classification: Classification, item: Item): number {
  const text = (item.rawText || '').toLowerCase();
  let penalty = 0;

  // Content classified as hype
  if (classification.contentKind === 'hype') penalty += 2.0;

  // Hype language patterns
  const hypePatterns = ['game changer', 'revolutionary', '🚀', '🔥', 'incredible', 'insane', 'mind blowing'];
  for (const pattern of hypePatterns) {
    if (text.includes(pattern)) penalty += 0.5;
  }

  return clamp(penalty);
}

function clamp(value: number, min = 0, max = 5): number {
  return Math.max(min, Math.min(max, value));
}
