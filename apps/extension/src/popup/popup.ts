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

async function capturePage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PAGE' });
    await sendMessage({ type: 'CAPTURE_PAGE', payload: extracted });
    showFeedback('Page captured! ✅', 'success');
  } catch (err) {
    showFeedback('Capture failed: ' + (err as Error).message, 'error');
  }
}

async function captureSelection() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_SELECTION' });
    if (!extracted.rawText) { showFeedback('No text selected', 'error'); return; }
    await sendMessage({ type: 'CAPTURE_PAGE', payload: extracted });
    showFeedback('Selection captured! ✅', 'success');
  } catch (err) {
    showFeedback('Capture failed: ' + (err as Error).message, 'error');
  }
}

async function captureThread() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_VISIBLE_THREAD' });
    await sendMessage({ type: 'CAPTURE_VISIBLE_THREAD', payload: extracted });
    showFeedback('Thread extracted! ✅', 'success');
  } catch (err) {
    showFeedback('Extraction failed: ' + (err as Error).message, 'error');
  }
}

async function showApprovals() {
  try {
    const data = await sendMessage({ type: 'GET_APPROVALS' });
    const list = $('approvals-list');
    list.innerHTML = '';
    if (!data.approvals?.length) {
      list.innerHTML = '<p class="info">No pending approvals</p>';
    } else {
      for (const a of data.approvals) {
        const div = document.createElement('div');
        div.className = 'approval-item';
        div.innerHTML = `
          <div class="label">${a.actionClass} — ${a.domainScope || 'global'}</div>
          <div class="approval-actions">
            <button class="btn btn-success" data-id="${a.id}" data-decision="allow_once">Allow</button>
            <button class="btn btn-outline" data-id="${a.id}" data-decision="deny">Deny</button>
          </div>`;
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
