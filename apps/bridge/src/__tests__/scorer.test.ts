import { describe, it, expect } from 'vitest';
import { computeScore, scoreToDeliverable } from '../classifiers/scorer.js';
import type { Classification, Item } from '@agent-bridge/common';

const baseClassification: Classification = {
  contentKind: 'tutorial',
  deliverableKind: 'skill',
  confidence: 0.8,
  rationale: 'Test classification',
};

const baseItem: Item = {
  id: 'test-id',
  sourceType: 'page_capture',
  sourceUri: 'https://example.com',
  capturedAt: '2026-04-26T12:00:00.000Z',
  rawText: 'This is a step by step tutorial about machine learning with code examples.\n```python\nimport torch\n```',
  status: 'new',
  domain: 'example.com',
  title: 'ML Tutorial',
};

describe('computeScore', () => {
  it('returns a score with all dimensions', () => {
    const score = computeScore(baseClassification, baseItem);
    expect(score.actionability).toBeGreaterThanOrEqual(0);
    expect(score.actionability).toBeLessThanOrEqual(5);
    expect(score.reproducibility).toBeGreaterThanOrEqual(0);
    expect(score.reproducibility).toBeLessThanOrEqual(5);
    expect(score.novelty).toBeGreaterThanOrEqual(0);
    expect(score.novelty).toBeLessThanOrEqual(5);
    expect(score.credibility).toBeGreaterThanOrEqual(0);
    expect(score.credibility).toBeLessThanOrEqual(5);
    expect(score.personalFit).toBeGreaterThanOrEqual(0);
    expect(score.personalFit).toBeLessThanOrEqual(5);
    expect(score.hypePenalty).toBeGreaterThanOrEqual(0);
    expect(score.hypePenalty).toBeLessThanOrEqual(5);
    expect(typeof score.total).toBe('number');
  });

  it('applies correct formula weights', () => {
    const score = computeScore(baseClassification, baseItem);
    const expected =
      0.30 * score.actionability +
      0.20 * score.reproducibility +
      0.20 * score.novelty +
      0.20 * score.credibility +
      0.10 * score.personalFit +
      (-0.25) * score.hypePenalty;
    expect(score.total).toBeCloseTo(Math.round(expected * 100) / 100, 1);
  });

  it('penalizes hype content', () => {
    const hypeClassification: Classification = {
      ...baseClassification,
      contentKind: 'hype',
      deliverableKind: 'note',
    };
    const hypeItem: Item = {
      ...baseItem,
      rawText: 'This is a game changer! 🚀🔥 Revolutionary and incredible!',
    };
    const score = computeScore(hypeClassification, hypeItem);
    expect(score.hypePenalty).toBeGreaterThan(0);
  });
});

describe('scoreToDeliverable', () => {
  it('returns project_seed for high scores', () => {
    expect(scoreToDeliverable(4.5)).toBe('project_seed');
    expect(scoreToDeliverable(4.2)).toBe('project_seed');
  });

  it('returns skill for medium-high scores', () => {
    expect(scoreToDeliverable(3.8)).toBe('skill');
    expect(scoreToDeliverable(3.4)).toBe('skill');
  });

  it('returns note for medium scores', () => {
    expect(scoreToDeliverable(3.0)).toBe('note');
    expect(scoreToDeliverable(2.5)).toBe('note');
  });

  it('returns ignore for low scores', () => {
    expect(scoreToDeliverable(2.0)).toBe('ignore');
    expect(scoreToDeliverable(0)).toBe('ignore');
  });
});
