import { describe, it, expect, beforeEach } from 'vitest';
import { PairingManager } from '../auth/pairing.js';

describe('PairingManager', () => {
  let manager: PairingManager;

  beforeEach(() => {
    manager = new PairingManager();
  });

  it('generates pairing code and session', () => {
    const result = manager.startPairing('test-ext-id', 'Test Client');
    expect(result.pairingCode).toHaveLength(6);
    expect(result.pairingSessionId).toBeTruthy();
    expect(result.expiresAt).toBeTruthy();
  });

  it('confirms pairing with correct code', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(confirm).not.toBeNull();
    expect(confirm!.accessToken).toBeTruthy();
    expect(confirm!.bridgeId).toBeTruthy();
  });

  it('rejects wrong pairing code', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, '000000');
    // Only fails if the random code isn't 000000
    if (start.pairingCode !== '000000') {
      expect(confirm).toBeNull();
    }
  });

  it('rejects invalid session ID', () => {
    const confirm = manager.confirmPairing('nonexistent', '123456');
    expect(confirm).toBeNull();
  });

  it('validates issued token', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(confirm).not.toBeNull();

    const client = manager.validateToken(confirm!.accessToken);
    expect(client).not.toBeNull();
    expect(client!.extensionId).toBe('test-ext-id');
  });

  it('rejects invalid token', () => {
    expect(manager.validateToken('invalid-token')).toBeNull();
  });

  it('reports paired status correctly', () => {
    expect(manager.isPaired()).toBe(false);
    const start = manager.startPairing('test-ext-id', 'Test Client');
    manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(manager.isPaired()).toBe(true);
  });

  it('prevents double confirmation', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    const second = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(second).toBeNull();
  });
});
