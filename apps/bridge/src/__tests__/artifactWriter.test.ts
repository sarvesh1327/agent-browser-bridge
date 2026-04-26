import { describe, it, expect } from 'vitest';
import { ArtifactWriter } from '../artifacts/artifactWriter.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('ArtifactWriter path safety', () => {
  it('rejects path traversal with ..', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
    const writer = new ArtifactWriter(tmpDir);

    expect(() => {
      (writer as any).safePath('../../../etc/passwd');
    }).toThrow('Path traversal');

    fs.rmSync(tmpDir, { recursive: true });
  });

  it('rejects paths that escape workspace', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
    const writer = new ArtifactWriter(tmpDir);

    expect(() => {
      (writer as any).safePath('/etc/passwd');
    }).toThrow();

    fs.rmSync(tmpDir, { recursive: true });
  });

  it('allows valid relative paths', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
    const writer = new ArtifactWriter(tmpDir);

    const resolved = (writer as any).safePath('notes/test.md');
    expect(resolved.startsWith(tmpDir)).toBe(true);

    fs.rmSync(tmpDir, { recursive: true });
  });

  it('generates safe slugs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
    const writer = new ArtifactWriter(tmpDir);

    const slug = (writer as any).safeSlug('Hello World! ../../../etc/passwd');
    expect(slug).not.toContain('..');
    expect(slug).not.toContain('/');
    expect(slug).toMatch(/^[a-z0-9-]+$/);

    fs.rmSync(tmpDir, { recursive: true });
  });
});
