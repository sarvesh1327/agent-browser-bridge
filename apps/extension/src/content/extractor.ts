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
      const clean = this.extractCleanCapture();
      return {
        mode: 'current_page',
        url: window.location.href,
        domain: window.location.hostname,
        title: document.title,
        visibleText: this.getCleanTextContent(),
        cleanCapture: clean,
        capturedAt: new Date().toISOString(),
      };
    },

    extractSelection: function() {
      const selection = window.getSelection();
      const selectedText = selection?.toString() || '';

      const clean = this.extractCleanCapture();
      return {
        mode: 'selection',
        url: window.location.href,
        domain: window.location.hostname,
        title: document.title,
        visibleText: selectedText,
        selectedText: selectedText,
        cleanCapture: clean,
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
        cleanCapture: this.extractCleanCapture(),
        capturedAt: new Date().toISOString(),
      };
    },

    extractCleanCapture: function() {
      const warnings: string[] = [];
      const hostname = window.location.hostname;
      const url = new URL(window.location.href);

      const mainEl =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.querySelector('[role="main"]') ||
        document.body;

      // clone and aggressively remove chrome
      const clone = (mainEl as HTMLElement).cloneNode(true) as HTMLElement;
      clone.querySelectorAll('script, style, template, noscript, svg').forEach(el => el.remove());
      clone.querySelectorAll('nav, header, footer, aside, dialog, [role="dialog"], [aria-modal="true"]').forEach(el => el.remove());
      clone.querySelectorAll('input, textarea, select, button, label, form').forEach(el => el.remove());
      clone.querySelectorAll('[aria-hidden="true"], [hidden]').forEach(el => el.remove());
      clone.querySelectorAll('input[type="password"], input[type="hidden"]').forEach(el => el.remove());

      const mainText = this.getCleanTextFromElement(clone);

      const headings = Array.from(clone.querySelectorAll('h1,h2,h3,h4,h5,h6'))
        .map(h => ({
          level: parseInt(h.tagName.slice(1), 10),
          text: (h.textContent || '').replace(/\s+/g, ' ').trim(),
        }))
        .filter(h => h.text.length > 0)
        .slice(0, 50);

      const links = Array.from(clone.querySelectorAll('a[href]'))
        .map(a => {
          const href = (a as HTMLAnchorElement).href;
          const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
          if (!href || !/^https?:\/\//.test(href)) return null;
          const kind =
            href.includes('github.com') ? 'source' :
            /docs|documentation|guide|tutorial/i.test(href) ? 'docs' :
            /releases|download|\.zip|\.tgz|\.tar\.gz/i.test(href) ? 'download' :
            'external';
          return { text: text || href, href, kind };
        })
        .filter(Boolean)
        .slice(0, 80) as any[];

      const codeBlocks = Array.from(clone.querySelectorAll('pre code'))
        .map(code => {
          const text = (code.textContent || '').trim();
          if (!text) return null;
          const cls = (code.getAttribute('class') || '');
          const m = cls.match(/language-([a-z0-9_+-]+)/i);
          const language = m ? m[1] : undefined;
          return { language, text: text.slice(0, 20_000) };
        })
        .filter(Boolean)
        .slice(0, 40) as any[];

      // GitHub repo adapter (best-effort)
      let repoMetadata: any = undefined;
      if (hostname === 'github.com') {
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length >= 2) {
          const owner = parts[0];
          const repo = parts[1];
          const desc =
            document.querySelector('meta[name="description"]')?.getAttribute('content') ||
            document.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
            undefined;
          const readmeEl =
            document.querySelector('#readme') ||
            document.querySelector('[data-testid="readme"]') ||
            document.querySelector('article.markdown-body');
          const readmeText = readmeEl ? this.getCleanTextFromElement(readmeEl as HTMLElement).slice(0, 500_000) : undefined;
          repoMetadata = {
            host: 'github',
            owner,
            repo,
            description: desc,
            readmeText,
          };
          if (!readmeText) warnings.push('GitHub adapter: README not found');
        } else {
          warnings.push('GitHub adapter: not a repo page');
        }
      }

      return {
        mainText,
        headings,
        links,
        codeBlocks,
        repoMetadata,
        extractionWarnings: warnings.length ? warnings : undefined,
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
