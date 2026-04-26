import { describe, it, expect } from 'vitest';
import {
  CapturePayloadSchema,
  ActionClassSchema,
  ClassificationSchema,
  ScoreSchema,
  ApprovalResponseSchema,
  PairStartRequestSchema,
} from '../schemas.js';

describe('CapturePayload schema', () => {
  it('accepts a valid page capture', () => {
    const result = CapturePayloadSchema.safeParse({
      sourceType: 'page_capture',
      sourceUri: 'https://example.com/article',
      domain: 'example.com',
      title: 'Test Article',
      rawText: 'Hello world',
      capturedAt: '2026-04-26T12:00:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing sourceUri', () => {
    const result = CapturePayloadSchema.safeParse({
      sourceType: 'page_capture',
      rawText: 'Hello',
      capturedAt: '2026-04-26T12:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid sourceType', () => {
    const result = CapturePayloadSchema.safeParse({
      sourceType: 'invalid',
      sourceUri: 'https://example.com',
      rawText: 'Hello',
      capturedAt: '2026-04-26T12:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects text exceeding 200k chars', () => {
    const result = CapturePayloadSchema.safeParse({
      sourceType: 'page_capture',
      sourceUri: 'https://example.com',
      rawText: 'x'.repeat(200_001),
      capturedAt: '2026-04-26T12:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid URL', () => {
    const result = CapturePayloadSchema.safeParse({
      sourceType: 'page_capture',
      sourceUri: 'not-a-url',
      rawText: 'Hello',
      capturedAt: '2026-04-26T12:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });
});

describe('ActionClass schema', () => {
  it('accepts valid action classes', () => {
    expect(ActionClassSchema.safeParse('read').success).toBe(true);
    expect(ActionClassSchema.safeParse('extract').success).toBe(true);
    expect(ActionClassSchema.safeParse('draft').success).toBe(true);
    expect(ActionClassSchema.safeParse('submit').success).toBe(true);
  });

  it('rejects invalid action class', () => {
    expect(ActionClassSchema.safeParse('hack').success).toBe(false);
  });
});

describe('Classification schema', () => {
  it('accepts valid classification', () => {
    const result = ClassificationSchema.safeParse({
      contentKind: 'tutorial',
      deliverableKind: 'skill',
      confidence: 0.8,
      rationale: 'Contains step-by-step instructions',
    });
    expect(result.success).toBe(true);
  });

  it('rejects confidence outside 0-1', () => {
    const result = ClassificationSchema.safeParse({
      contentKind: 'tutorial',
      deliverableKind: 'skill',
      confidence: 1.5,
      rationale: 'test',
    });
    expect(result.success).toBe(false);
  });
});

describe('Score schema', () => {
  it('accepts valid scores', () => {
    const result = ScoreSchema.safeParse({
      actionability: 4,
      reproducibility: 3,
      novelty: 3.5,
      credibility: 4,
      personalFit: 3,
      hypePenalty: 1,
      total: 3.2,
    });
    expect(result.success).toBe(true);
  });

  it('rejects scores outside 0-5', () => {
    const result = ScoreSchema.safeParse({
      actionability: 6,
      reproducibility: 3,
      novelty: 3,
      credibility: 3,
      personalFit: 3,
      hypePenalty: 0,
      total: 3,
    });
    expect(result.success).toBe(false);
  });
});

describe('ApprovalResponse schema', () => {
  it('accepts valid decisions', () => {
    expect(ApprovalResponseSchema.safeParse({ decision: 'allow_once' }).success).toBe(true);
    expect(ApprovalResponseSchema.safeParse({ decision: 'deny' }).success).toBe(true);
  });

  it('rejects pending as a response', () => {
    expect(ApprovalResponseSchema.safeParse({ decision: 'pending' }).success).toBe(false);
  });
});

describe('PairStartRequest schema', () => {
  it('accepts valid pairing request', () => {
    const result = PairStartRequestSchema.safeParse({
      extensionId: 'abcdef123',
      clientName: 'Test Extension',
    });
    expect(result.success).toBe(true);
  });
});
