/**
 * Content Script — Extracts page content when requested by popup/service worker.
 *
 * SECURITY:
 * - Never accesses cookies, localStorage, sessionStorage
 * - Never extracts password field values
 * - Removes script/style elements before extraction
 * - All content marked as untrusted
 */

/**
 * Content Script — Extracts page content when injected.
 */

// Define functions in a way that doesn't conflict if injected multiple times
if (!(window as any).AgentExtractor) {
  (window as any).AgentExtractor = {
    extractPageContent: function() {
      return {
        mode: 'current_page',
        url: window.location.href,
        domain: window.location.hostname,
        title: document.title,
        visibleText: this.getCleanTextContent(),
        capturedAt: new Date().toISOString(),
      };
    },

    extractSelection: function() {
      const selection = window.getSelection();
      const selectedText = selection?.toString() || '';

      return {
        mode: 'selection',
        url: window.location.href,
        domain: window.location.hostname,
        title: document.title,
        visibleText: selectedText,
        selectedText: selectedText,
        capturedAt: new Date().toISOString(),
      };
    },

    extractVisibleThread: function() {
      const contentBlocks: string[] = [];
      const selectors = ['article', 'main', '[role="main"]', '.post-content', '.entry-content'];
      for (const selector of selectors) {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0) {
          elements.forEach(el => {
            const text = this.getCleanTextFromElement(el as HTMLElement);
            if (text.length > 50) contentBlocks.push(text);
          });
          break;
        }
      }

      if (contentBlocks.length === 0) {
        contentBlocks.push(this.getCleanTextContent());
      }

      return {
        mode: 'visible_thread',
        url: window.location.href,
        domain: window.location.hostname,
        title: document.title,
        visibleText: contentBlocks.join('\n\n---\n\n'),
        capturedAt: new Date().toISOString(),
      };
    },

    getCleanTextContent: function(): string {
      const clone = document.body.cloneNode(true) as HTMLElement;
      return this.getCleanTextFromElement(clone);
    },

    getCleanTextFromElement: function(element: HTMLElement): string {
      const clone = element.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('script, style, noscript, svg').forEach(el => el.remove());
      clone.querySelectorAll('input[type="password"], input[type="hidden"]').forEach(el => el.remove());
      let text = clone.innerText || clone.textContent || '';
      text = text.replace(/\n{3,}/g, '\n\n').trim();
      if (text.length > 200_000) {
        text = text.slice(0, 200_000);
      }
      return text;
    }
  };
}
