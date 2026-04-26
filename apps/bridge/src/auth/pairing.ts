import crypto from 'node:crypto';
import { PAIRING_CODE_LENGTH, PAIRING_EXPIRY_MS, ACCESS_TOKEN_BYTES } from '@agent-bridge/common';

interface PairingSession {
  sessionId: string;
  extensionId: string;
  clientName: string;
  pairingCode: string;
  expiresAt: Date;
  confirmed: boolean;
}

interface PairedClient {
  extensionId: string;
  clientName: string;
  accessToken: string;
  bridgeId: string;
  pairedAt: Date;
}

/**
 * Manages extension pairing lifecycle.
 * - Generates pairing codes with expiry
 * - Issues access tokens on confirmation
 * - Validates tokens on every request
 */
export class PairingManager {
  private sessions = new Map<string, PairingSession>();
  private pairedClients = new Map<string, PairedClient>(); // token → client
  private bridgeId: string;

  constructor() {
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

    // Store paired client
    this.pairedClients.set(accessToken, {
      extensionId: session.extensionId,
      clientName: session.clientName,
      accessToken,
      bridgeId: this.bridgeId,
      pairedAt: new Date(),
    });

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
  validateToken(token: string): PairedClient | null {
    return this.pairedClients.get(token) || null;
  }

  /**
   * Check if any client is currently paired.
   */
  isPaired(): boolean {
    return this.pairedClients.size > 0;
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
