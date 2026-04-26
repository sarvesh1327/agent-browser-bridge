import { describe, it, expect } from 'vitest';
import { containsSensitiveFields } from '../policies/promptInjection.js';

describe('containsSensitiveFields', () => {
  it('detects cookie fields', () => {
    expect(containsSensitiveFields({ cookie: 'session=abc' })).toBe(true);
  });

  it('detects session token fields', () => {
    expect(containsSensitiveFields({ sessionToken: 'abc' })).toBe(true);
    expect(containsSensitiveFields({ session_token: 'abc' })).toBe(true);
  });

  it('detects password fields', () => {
    expect(containsSensitiveFields({ password: 'secret' })).toBe(true);
  });

  it('detects nested sensitive fields', () => {
    expect(containsSensitiveFields({ data: { localStorage: {} } })).toBe(true);
    expect(containsSensitiveFields({ outer: { inner: { csrf_token: 'x' } } })).toBe(true);
  });

  it('detects sensitive fields in arrays', () => {
    expect(containsSensitiveFields([{ apiKey: 'x' }])).toBe(true);
  });

  it('allows clean payloads', () => {
    expect(containsSensitiveFields({ title: 'Test', url: 'https://example.com' })).toBe(false);
    expect(containsSensitiveFields({ rawText: 'Hello world' })).toBe(false);
  });

  it('handles null/undefined', () => {
    expect(containsSensitiveFields(null)).toBe(false);
    expect(containsSensitiveFields(undefined)).toBe(false);
  });

  it('handles deeply nested structures without stack overflow', () => {
    let obj: any = { safe: 'value' };
    for (let i = 0; i < 20; i++) {
      obj = { nested: obj };
    }
    expect(containsSensitiveFields(obj)).toBe(false);
  });
});
