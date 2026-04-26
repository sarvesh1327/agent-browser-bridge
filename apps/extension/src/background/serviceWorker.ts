/**
 * Service Worker — Chrome Extension background script.
 * Handles context menus, message routing, and bridge communication.
 */

import { BridgeClient } from './bridgeClient.js';

const bridgeClient = new BridgeClient();

// ─── Context Menu ────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'send-selection-to-agent',
    title: 'Send selection to agent',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'send-selection-to-agent' && info.selectionText && tab?.id) {
    try {
      const result = await bridgeClient.capture({
        sourceType: 'selection',
        sourceUri: info.pageUrl || tab.url || '',
        domain: tab.url ? new URL(tab.url).hostname : undefined,
        title: tab.title,
        rawText: info.selectionText,
        capturedAt: new Date().toISOString(),
      });

      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon48.png',
        title: 'Selection Captured',
        message: `Selection sent to bridge (${result.itemId})`,
      });
    } catch (err) {
      console.error('Selection capture failed:', err);
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon48.png',
        title: 'Capture Failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }
});

// ─── Message Handling ────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message).then(sendResponse).catch(err => {
    sendResponse({ error: err.message });
  });
  return true; // Keep the message channel open for async response
});

async function handleMessage(message: any): Promise<any> {
  switch (message.type) {
    case 'GET_STATUS':
      return bridgeClient.getStatus();

    case 'START_PAIRING':
      return bridgeClient.startPairing();

    case 'CONFIRM_PAIRING':
      return bridgeClient.confirmPairing(message.pairingSessionId, message.pairingCode);

    case 'CAPTURE_PAGE':
      return bridgeClient.capture(message.payload);

    case 'CAPTURE_VISIBLE_THREAD':
      return bridgeClient.capture(message.payload);

    case 'GET_APPROVALS':
      return bridgeClient.getApprovals();

    case 'RESPOND_APPROVAL':
      return bridgeClient.respondApproval(message.approvalId, message.decision);

    default:
      throw new Error(`Unknown message type: ${message.type}`);
  }
}
