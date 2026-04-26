/**
 * Content Script — Extracts page content when requested by popup/service worker.
 *
 * SECURITY:
 * - Never accesses cookies, localStorage, sessionStorage
 * - Never extracts password field values
 * - Removes script/style elements before extraction
 * - All content marked as untrusted
 */

// Listen for extraction requests from the popup/service worker
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'EXTRACT_PAGE') {
    const result = extractPageContent();
    sendResponse(result);
  } else if (message.type === 'EXTRACT_SELECTION') {
    const result = extractSelection();
    sendResponse(result);
  } else if (message.type === 'EXTRACT_VISIBLE_THREAD') {
    const result = extractVisibleThread();
    sendResponse(result);
  }
  return true;
});

/**
 * Extract full page content — metadata + visible text.
 */
function extractPageContent() {
  return {
    sourceType: 'page_capture' as const,
    sourceUri: window.location.href,
    domain: window.location.hostname,
    title: document.title,
    rawText: getCleanTextContent(),
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Extract only selected text.
 */
function extractSelection() {
  const selection = window.getSelection();
  const selectedText = selection?.toString() || '';

  return {
    sourceType: 'selection' as const,
    sourceUri: window.location.href,
    domain: window.location.hostname,
    title: document.title,
    rawText: selectedText,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Extract visible thread/article content.
 * Uses semantic elements (article, main) when available, 
 * falls back to body content.
 */
function extractVisibleThread() {
  const contentBlocks: string[] = [];

  // Try semantic content containers first
  const selectors = ['article', 'main', '[role="main"]', '.post-content', '.entry-content'];
  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector);
    if (elements.length > 0) {
      elements.forEach(el => {
        const text = getCleanTextFromElement(el as HTMLElement);
        if (text.length > 50) contentBlocks.push(text);
      });
      break;
    }
  }

  // Fallback: get visible text from body
  if (contentBlocks.length === 0) {
    contentBlocks.push(getCleanTextContent());
  }

  return {
    sourceType: 'visible_thread' as const,
    sourceUri: window.location.href,
    domain: window.location.hostname,
    title: document.title,
    rawText: contentBlocks.join('\n\n---\n\n'),
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Get clean text content from the page body.
 * Removes scripts, styles, and sensitive form fields.
 */
function getCleanTextContent(): string {
  const clone = document.body.cloneNode(true) as HTMLElement;
  return getCleanTextFromElement(clone);
}

/**
 * Get clean text from a specific element.
 */
function getCleanTextFromElement(element: HTMLElement): string {
  const clone = element.cloneNode(true) as HTMLElement;

  // Remove script and style elements
  clone.querySelectorAll('script, style, noscript, svg').forEach(el => el.remove());

  // Remove password fields and hidden inputs — never extract their values
  clone.querySelectorAll('input[type="password"], input[type="hidden"]').forEach(el => el.remove());

  // Get text content
  let text = clone.innerText || clone.textContent || '';

  // Collapse excessive whitespace
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  // Enforce size limit
  if (text.length > 200_000) {
    text = text.slice(0, 200_000);
  }

  return text;
}
