import { describe, it, expect } from 'vitest';
import { PolicyEngine } from '../policies/policyEngine.js';
import type { PolicyRequest } from '@agent-bridge/common';

describe('PolicyEngine', () => {
  const engine = new PolicyEngine();

  it('allows read actions', () => {
    const result = engine.evaluate({
      actionClass: 'read',
      actor: 'extension',
      payload: {},
    });
    expect(result.kind).toBe('allow');
  });

  it('allows extract actions', () => {
    const result = engine.evaluate({
      actionClass: 'extract',
      actor: 'extension',
      payload: {},
    });
    expect(result.kind).toBe('allow');
  });

  it('requires approval for draft actions', () => {
    const result = engine.evaluate({
      actionClass: 'draft',
      actor: 'user',
      payload: {},
    });
    expect(result.kind).toBe('requires_approval');
  });

  const blockedActions = ['click', 'navigate', 'submit', 'post', 'dm', 'purchase', 'sign_transaction'] as const;
  for (const action of blockedActions) {
    it(`denies ${action} action`, () => {
      const result = engine.evaluate({
        actionClass: action,
        actor: 'mcp_agent',
        payload: {},
      });
      expect(result.kind).toBe('deny');
      expect(result.kind === 'deny' && result.reason).toContain('blocked in v0');
    });
  }

  it('denies payloads with sensitive fields', () => {
    const result = engine.evaluate({
      actionClass: 'read',
      actor: 'extension',
      payload: { cookie: 'session=abc123' },
    });
    expect(result.kind).toBe('deny');
    expect(result.kind === 'deny' && result.reason).toContain('sensitive');
  });

  it('denies payloads with nested sensitive fields', () => {
    const result = engine.evaluate({
      actionClass: 'extract',
      actor: 'extension',
      payload: { data: { sessionToken: 'abc' } },
    });
    expect(result.kind).toBe('deny');
  });

  it('allows payloads without sensitive fields', () => {
    const result = engine.evaluate({
      actionClass: 'read',
      actor: 'extension',
      payload: { title: 'Test page', url: 'https://example.com' },
    });
    expect(result.kind).toBe('allow');
  });
});
