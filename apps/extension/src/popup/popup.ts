/** Popup script — handles UI interactions and messaging with service worker. */

const $ = (id: string) => document.getElementById(id)!;

// ─── Init ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  await checkStatus();
  setupListeners();
});

async function checkStatus() {
  try {
    const status = await sendMessage({ type: 'GET_STATUS' });
    const indicator = $('status-indicator');
    const statusText = $('status-text');

    if (status.connected && status.paired) {
      indicator.className = 'status-dot connected';
      statusText.textContent = 'Connected & paired';
      $('pairing-section').classList.add('hidden');
      $('actions-section').classList.remove('hidden');
      await loadPageInfo();
      await loadApprovalCount();
    } else if (status.connected) {
      indicator.className = 'status-dot disconnected';
      statusText.textContent = 'Bridge found — pairing needed';
      $('pairing-section').classList.remove('hidden');
      $('actions-section').classList.add('hidden');
    } else {
      indicator.className = 'status-dot disconnected';
      statusText.textContent = 'Bridge not reachable';
      $('pairing-section').classList.add('hidden');
      $('actions-section').classList.add('hidden');
    }
  } catch (err) {
    $('status-text').textContent = 'Error checking status';
  }
}

async function loadPageInfo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    $('page-title').textContent = tab.title || '—';
    $('page-domain').textContent = tab.url ? new URL(tab.url).hostname : '—';
  }
}

async function loadApprovalCount() {
  try {
    const data = await sendMessage({ type: 'GET_APPROVALS' });
    $('approval-count').textContent = String(data.approvals?.length || 0);
  } catch { /* ignore */ }
}

// ─── Event Listeners ─────────────────────────────────────────────────────────

function setupListeners() {
  $('btn-start-pairing').addEventListener('click', startPairing);
  $('btn-confirm-pairing').addEventListener('click', confirmPairing);
  $('btn-send-page').addEventListener('click', capturePage);
  $('btn-send-selection').addEventListener('click', captureSelection);
  $('btn-extract-thread').addEventListener('click', captureThread);
  $('btn-view-approvals').addEventListener('click', showApprovals);
  $('btn-back-to-actions').addEventListener('click', () => {
    $('approvals-list-section').classList.add('hidden');
    $('actions-section').classList.remove('hidden');
  });
  $('btn-send-capture').addEventListener('click', async () => {
    if (!currentCaptureDraft) return;
    await sendCapture(currentCaptureDraft);
  });
  $('btn-redact-send-capture').addEventListener('click', async () => {
    if (!currentCaptureDraft) return;
    const { text, summary } = redactText(currentCaptureDraft.visibleText);
    currentCaptureDraft.visibleText = text;
    currentCaptureDraft.metadata = { redactionSummary: summary };
    await sendCapture(currentCaptureDraft);
  });
  $('btn-cancel-capture').addEventListener('click', () => {
    currentCaptureDraft = null;
    $('preview-section').classList.add('hidden');
    $('actions-section').classList.remove('hidden');
  });
}

async function sendCapture(draft: any) {
  try {
    const payload = {
      sourceType: draft.mode === 'visible_thread' ? 'visible_thread' : draft.mode === 'selection' ? 'selection' : 'page_capture',
      sourceUri: draft.url,
      domain: draft.domain,
      title: draft.title,
      rawText: draft.visibleText,
      capturedAt: draft.capturedAt,
      rawJson: draft.metadata,
      cleanCapture: draft.cleanCapture,
    };
    await sendMessage({ type: 'CAPTURE_PAGE', payload });
    showFeedback('Captured successfully! ✅', 'success');
    $('preview-section').classList.add('hidden');
    $('actions-section').classList.remove('hidden');
  } catch (err) {
    showFeedback('Failed to send: ' + (err as Error).message, 'error');
  }
}

async function startPairing() {
  try {
    const result = await sendMessage({ type: 'START_PAIRING' });
    ($('pairing-session-id') as HTMLInputElement).value = result.pairingSessionId;
    $('pairing-flow').classList.remove('hidden');
    showFeedback(`Code displayed in bridge terminal. Enter it above.`, 'success');
  } catch (err) {
    showFeedback('Pairing failed: ' + (err as Error).message, 'error');
  }
}

async function confirmPairing() {
  const code = ($('pairing-code-input') as HTMLInputElement).value;
  const sessionId = ($('pairing-session-id') as HTMLInputElement).value;
  try {
    await sendMessage({ type: 'CONFIRM_PAIRING', pairingSessionId: sessionId, pairingCode: code });
    showFeedback('Paired successfully!', 'success');
    await checkStatus();
  } catch (err) {
    showFeedback('Confirmation failed: ' + (err as Error).message, 'error');
  }
}

import { redactText } from '@agent-bridge/common';

let currentCaptureDraft: any = null;

async function executeExtractor(tabId: number, method: 'extractPageContent' | 'extractSelection' | 'extractVisibleThread') {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: (methodName) => (window as any).AgentExtractor[methodName](),
    args: [method]
  });
  return results[0].result;
}

function showPreview(draft: any) {
  currentCaptureDraft = draft;
  
  $('preview-domain').textContent = draft.domain || '—';
  $('preview-title').textContent = draft.title || '—';
  $('preview-mode').textContent = draft.mode;
  
  const text = draft.visibleText || '';
  $('preview-chars').textContent = String(text.length);
  
  const { summary } = redactText(text);
  const warningsEl = $('preview-risk-warnings');
  if (summary.applied) {
    const rules = summary.rules.map(r => `${r.name}(${r.count})`).join(', ');
    warningsEl.textContent = `Risks: ${rules}`;
  } else {
    warningsEl.textContent = 'No obvious risks detected';
  }
  
  $('preview-snippet').textContent = text.slice(0, 500) + (text.length > 500 ? '...' : '');
  
  $('actions-section').classList.add('hidden');
  $('preview-section').classList.remove('hidden');
}

async function capturePage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const draft = await executeExtractor(tab.id, 'extractPageContent');
    showPreview(draft);
  } catch (err) {
    showFeedback('Capture failed: ' + (err as Error).message, 'error');
  }
}

async function captureSelection() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const draft = await executeExtractor(tab.id, 'extractSelection');
    if (!draft.visibleText) { showFeedback('No text selected', 'error'); return; }
    showPreview(draft);
  } catch (err) {
    showFeedback('Capture failed: ' + (err as Error).message, 'error');
  }
}

async function captureThread() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const draft = await executeExtractor(tab.id, 'extractVisibleThread');
    showPreview(draft);
  } catch (err) {
    showFeedback('Extraction failed: ' + (err as Error).message, 'error');
  }
}

async function showApprovals() {
  try {
    const data = await sendMessage({ type: 'GET_APPROVALS' });
    const list = $('approvals-list');
    list.textContent = '';
    if (!data.approvals?.length) {
      const p = document.createElement('p');
      p.className = 'info';
      p.textContent = 'No pending approvals';
      list.appendChild(p);
    } else {
      for (const a of data.approvals) {
        const div = document.createElement('div');
        div.className = 'approval-item';
        const label = document.createElement('div');
        label.className = 'label';
        const title = a.proposal?.title || a.item?.title || '(untitled)';
        const proposalType = a.proposal?.proposalType || 'unknown';
        const domain = a.item?.domain || a.domainScope || 'global';
        label.textContent = `${title} — ${proposalType} — ${domain}`;

        if (a.item?.sourceUri) {
          const src = document.createElement('div');
          src.className = 'info';
          src.textContent = a.item.sourceUri;
          div.appendChild(src);
        }

        if (Array.isArray(a.previewPaths) && a.previewPaths.length) {
          const p = document.createElement('div');
          p.className = 'info';
          p.textContent = `Will write: ${a.previewPaths[0]}`;
          div.appendChild(p);
        }
        const actions = document.createElement('div');
        actions.className = 'approval-actions';

        const allowBtn = document.createElement('button');
        allowBtn.className = 'btn btn-success';
        allowBtn.dataset.id = a.id;
        allowBtn.dataset.decision = 'allow_once';
        allowBtn.textContent = 'Allow once';

        const allowRunBtn = document.createElement('button');
        allowRunBtn.className = 'btn btn-success';
        allowRunBtn.dataset.id = a.id;
        allowRunBtn.dataset.decision = 'allow_run';
        allowRunBtn.textContent = 'Allow run';

        const denyBtn = document.createElement('button');
        denyBtn.className = 'btn btn-outline';
        denyBtn.dataset.id = a.id;
        denyBtn.dataset.decision = 'deny';
        denyBtn.textContent = 'Deny';

        actions.appendChild(allowBtn);
        actions.appendChild(allowRunBtn);
        actions.appendChild(denyBtn);
        div.appendChild(label);
        div.appendChild(actions);

        div.querySelectorAll('button').forEach(btn => {
          btn.addEventListener('click', async () => {
            const id = btn.dataset.id!;
            const decision = btn.dataset.decision!;
            await sendMessage({ type: 'RESPOND_APPROVAL', approvalId: id, decision });
            showFeedback(`Approval ${decision}`, 'success');
            await showApprovals();
          });
        });
        list.appendChild(div);
      }
    }
    $('actions-section').classList.add('hidden');
    $('approvals-list-section').classList.remove('hidden');
  } catch (err) {
    showFeedback('Failed to load approvals', 'error');
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sendMessage(msg: any): Promise<any> {
  return chrome.runtime.sendMessage(msg);
}

function showFeedback(text: string, type: 'success' | 'error') {
  const el = $('feedback');
  el.textContent = text;
  el.className = `feedback ${type}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}
