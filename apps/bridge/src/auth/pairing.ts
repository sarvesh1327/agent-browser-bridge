import crypto from 'node:crypto';
import { PAIRING_CODE_LENGTH, PAIRING_EXPIRY_MS, ACCESS_TOKEN_BYTES } from '@agent-bridge/common';
import type { PairedClientsRepository, PairedClientRecord } from '../db/repositories/index.js';
import type { ClientType, Scope } from '@agent-bridge/common';

interface PairingSession {
  sessionId: string;
  extensionId: string;
  clientName: string;
  clientType: ClientType;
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
  startPairing(extensionId: string, clientName: string, clientType: ClientType = 'extension_user'): {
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
      clientType,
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
    mcpAgentToken: string;
    cliAdminToken: string;
  } | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (session.confirmed) return null;
    if (new Date() > session.expiresAt) {
      this.sessions.delete(sessionId);
      return null;
    }
    if (session.pairingCode !== pairingCode) return null;

    const issuedAt = new Date().toISOString();

    // 1) Extension token (returned to extension) — scoped to extension_user.
    const extensionAccessToken = crypto.randomBytes(ACCESS_TOKEN_BYTES).toString('hex');
    const extensionTokenHash = hashToken(extensionAccessToken);
    const extensionScopes: Scope[] = [
      'capture:write',
      'item:read',
      'proposal:read',
      'approval:read',
      'approval:respond',
      'artifact:read',
    ];

    const extensionClient: PairedClientRecord = {
      id: crypto.randomUUID(),
      extension_id: session.extensionId,
      client_name: session.clientName,
      client_type: 'extension_user',
      scopes_json: JSON.stringify(extensionScopes),
      token_hash: extensionTokenHash,
      bridge_id: this.bridgeId,
      created_at: issuedAt,
      last_seen_at: null,
      revoked_at: null,
    };
    this.repo.create(extensionClient);

    // 2) MCP agent token (printed only) — cannot approve.
    const mcpAccessToken = crypto.randomBytes(ACCESS_TOKEN_BYTES).toString('hex');
    const mcpTokenHash = hashToken(mcpAccessToken);
    const mcpScopes: Scope[] = [
      'item:read',
      'proposal:create',
      'proposal:read',
      'approval:read',
      'artifact:build',
      'artifact:read',
    ];
    const mcpClient: PairedClientRecord = {
      id: crypto.randomUUID(),
      extension_id: null,
      client_name: 'MCP Agent',
      client_type: 'mcp_agent',
      scopes_json: JSON.stringify(mcpScopes),
      token_hash: mcpTokenHash,
      bridge_id: this.bridgeId,
      created_at: issuedAt,
      last_seen_at: null,
      revoked_at: null,
    };
    this.repo.create(mcpClient);

    // 3) CLI admin token (printed only) — full access.
    const adminAccessToken = crypto.randomBytes(ACCESS_TOKEN_BYTES).toString('hex');
    const adminTokenHash = hashToken(adminAccessToken);
    const adminScopes: Scope[] = [
      'capture:write',
      'item:read',
      'proposal:create',
      'proposal:read',
      'approval:read',
      'approval:respond',
      'artifact:build',
      'artifact:read',
      'client:admin',
    ];
    const adminClient: PairedClientRecord = {
      id: crypto.randomUUID(),
      extension_id: null,
      client_name: 'CLI Admin',
      client_type: 'cli_admin',
      scopes_json: JSON.stringify(adminScopes),
      token_hash: adminTokenHash,
      bridge_id: this.bridgeId,
      created_at: issuedAt,
      last_seen_at: null,
      revoked_at: null,
    };
    this.repo.create(adminClient);

    // Mark session confirmed and clean up
    session.confirmed = true;
    this.sessions.delete(sessionId);

    return {
      accessToken: extensionAccessToken,
      bridgeId: this.bridgeId,
      mcpAgentToken: mcpAccessToken,
      cliAdminToken: adminAccessToken,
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
