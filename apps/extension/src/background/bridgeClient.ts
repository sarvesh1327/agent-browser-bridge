/**
 * Bridge Client — handles HTTP communication with the local bridge.
 * Manages pairing, token storage, and authenticated requests.
 */

const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:24842';

interface BridgeStatus {
  connected: boolean;
  paired: boolean;
  bridgeUrl: string;
  error?: string;
}

export class BridgeClient {
  private bridgeUrl: string;

  constructor() {
    this.bridgeUrl = DEFAULT_BRIDGE_URL;
  }

  // ─── Status ──────────────────────────────────────────────────────────

  async getStatus(): Promise<BridgeStatus> {
    try {
      const token = await this.getToken();
      const resp = await fetch(`${this.bridgeUrl}/health`);
      const data = await resp.json();
      return {
        connected: true,
        paired: !!token && data.paired,
        bridgeUrl: this.bridgeUrl,
      };
    } catch {
      return {
        connected: false,
        paired: false,
        bridgeUrl: this.bridgeUrl,
        error: 'Bridge not reachable',
      };
    }
  }

  // ─── Pairing ─────────────────────────────────────────────────────────

  async startPairing(): Promise<any> {
    const extensionId = chrome.runtime.id;
    const resp = await fetch(`${this.bridgeUrl}/pair/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        extensionId,
        clientName: 'Agent Browser Bridge Extension',
      }),
    });

    if (!resp.ok) throw new Error('Pairing start failed');
    return resp.json();
  }

  async confirmPairing(pairingSessionId: string, pairingCode: string): Promise<any> {
    const resp = await fetch(`${this.bridgeUrl}/pair/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingSessionId, pairingCode }),
    });

    if (!resp.ok) throw new Error('Pairing confirmation failed');
    const data = await resp.json();

    // Store the access token
    await chrome.storage.local.set({
      bridgeToken: data.accessToken,
      bridgeId: data.bridgeId,
    });

    return data;
  }

  // ─── Capture ─────────────────────────────────────────────────────────

  async capture(payload: any): Promise<any> {
    return this.authenticatedRequest('POST', '/api/captures', payload);
  }

  // ─── Approvals ───────────────────────────────────────────────────────

  async getApprovals(): Promise<any> {
    return this.authenticatedRequest('GET', '/api/approvals?decision=pending');
  }

  async respondApproval(approvalId: string, decision: string): Promise<any> {
    return this.authenticatedRequest('POST', `/api/approvals/${approvalId}/respond`, { decision });
  }

  // ─── Internal ────────────────────────────────────────────────────────

  private async authenticatedRequest(method: string, path: string, body?: any): Promise<any> {
    const token = await this.getToken();
    if (!token) throw new Error('Not paired with bridge');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };

    const resp = await fetch(`${this.bridgeUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.error || `Request failed: ${resp.status}`);
    }

    return resp.json();
  }

  private async getToken(): Promise<string | null> {
    const data = await chrome.storage.local.get('bridgeToken');
    return (data.bridgeToken as string) || null;
  }
}
