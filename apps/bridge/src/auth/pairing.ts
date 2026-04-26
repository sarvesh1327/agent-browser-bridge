import crypto from 'node:crypto';
import { PAIRING_CODE_LENGTH, PAIRING_EXPIRY_MS, ACCESS_TOKEN_BYTES } from '@agent-bridge/common';
import type { PairedClientsRepository, PairedClientRecord } from '../db/repositories/index.js';

interface PairingSession {
  sessionId: string;
  extensionId: string;
  clientName: string;
  pairingCode: string;
  expiresAt: Date;
  confirmed: boolean;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Manages extension pairing lifecycle.
 * - Generates pairing codes with expiry
 * - Issues access tokens on confirmation
 * - Validates tokens on every request
 */
export class PairingManager {
  private sessions = new Map<string, PairingSession>();
  private bridgeId: string;

  constructor(private repo: PairedClientsRepository) {
    this.bridgeId = crypto.randomUUID();
  }

  /**
   * Start a new pairing session.
   */
  startPairing(extensionId: string, clientName: string): {
    pairingCode: string;
    pairingSessionId: string;
    expiresAt: string;
  } {
    // Clean expired sessions
    this.cleanExpiredSessions();

    const sessionId = crypto.randomUUID();
    const pairingCode = this.generatePairingCode();
    const expiresAt = new Date(Date.now() + PAIRING_EXPIRY_MS);

    this.sessions.set(sessionId, {
      sessionId,
      extensionId,
      clientName,
      pairingCode,
      expiresAt,
      confirmed: false,
    });

    return {
      pairingCode,
      pairingSessionId: sessionId,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Confirm pairing and issue an access token.
   */
  confirmPairing(sessionId: string, pairingCode: string): {
    accessToken: string;
    bridgeId: string;
  } | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (session.confirmed) return null;
    if (new Date() > session.expiresAt) {
      this.sessions.delete(sessionId);
      return null;
    }
    if (session.pairingCode !== pairingCode) return null;

    // Generate access token
    const accessToken = crypto.randomBytes(ACCESS_TOKEN_BYTES).toString('hex');
    const tokenHash = hashToken(accessToken);

    const client: PairedClientRecord = {
      id: crypto.randomUUID(),
      extension_id: session.extensionId,
      client_name: session.clientName,
      token_hash: tokenHash,
      bridge_id: this.bridgeId,
      created_at: new Date().toISOString(),
      last_seen_at: null,
      revoked_at: null,
    };

    this.repo.create(client);

    // Mark session confirmed and clean up
    session.confirmed = true;
    this.sessions.delete(sessionId);

    return {
      accessToken,
      bridgeId: this.bridgeId,
    };
  }

  /**
   * Validate an access token.
   */
  validateToken(token: string): PairedClientRecord | null {
    const tokenHash = hashToken(token);
    return this.repo.findByTokenHash(tokenHash) || null;
  }

  /**
   * Touch last seen for a client
   */
  touchClient(id: string): void {
    this.repo.touch(id);
  }

  /**
   * Check if any client is currently paired.
   */
  isPaired(): boolean {
    return this.repo.listActive().length > 0;
  }

  /**
   * Get the bridge ID.
   */
  getBridgeId(): string {
    return this.bridgeId;
  }

  private generatePairingCode(): string {
    const digits = crypto.randomInt(0, 10 ** PAIRING_CODE_LENGTH);
    return digits.toString().padStart(PAIRING_CODE_LENGTH, '0');
  }

  private cleanExpiredSessions() {
    const now = new Date();
    for (const [id, session] of this.sessions) {
      if (now > session.expiresAt) {
        this.sessions.delete(id);
      }
    }
  }
}
