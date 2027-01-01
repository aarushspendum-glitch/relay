import type { SelectorSet } from './types'

export function pageHelpersSource(): string {
  return `
    const queryFirst = (list) => {
      for (const selector of list || []) {
        if (String(selector).includes(':has-text(')) continue;
        try { const found = document.querySelector(selector); if (found) return found; } catch {}
      }
      return null;
    };
    const queryAll = (list) => {
      const seen = new Set(); const out = [];
      for (const selector of list || []) {
        if (String(selector).includes(':has-text(')) continue;
        try {
          for (const el of document.querySelectorAll(selector)) {
            if (!seen.has(el)) { seen.add(el); out.push(el); }
          }
        } catch {}
      }
      return out;
    };
    const textOf = (el) => (el && el.textContent ? el.textContent.replace(/\\u00a0/g, ' ').trim() : '');
    const setNativeValue = (el, text) => {
      el.focus();
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
        if (setter) setter.call(el, text);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      const selection = document.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      selection && selection.removeAllRanges();
      selection && selection.addRange(range);
      const inserted = document.execCommand('insertText', false, text);
      if (!inserted) el.textContent = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    };
  `
}

export function detectAuthScript(selectors: SelectorSet): string {
  return `(() => { ${pageHelpersSource()}
    const selectors = ${JSON.stringify(selectors)};
    const href = location.href.toLowerCase();
    if (href.includes('challenge') || href.includes('captcha') || href.includes('verify')) return 'verification_needed';
    if (href.includes('/login') || href.includes('/auth') || href.includes('accounts.google.com') || href.includes('appleid.apple.com')) return 'signed_out';
    if (queryFirst(selectors.verification)) return 'verification_needed';
    const iframeChallenge = Array.from(document.querySelectorAll('iframe')).some((frame) => /captcha|challenge|turnstile|cloudflare|verify/i.test((frame.getAttribute('src') || '') + ' ' + (frame.getAttribute('title') || '')));
    if (iframeChallenge) return 'verification_needed';
    const body = (document.body && (document.body.innerText || document.body.textContent) || '').toLowerCase();
    if (body.includes('verify you are human') || body.includes('captcha') || body.includes('checking your browser')) return 'verification_needed';
    const login = Array.from(document.querySelectorAll('button, a')).some((el) => /^(log in|sign in|sign up|continue with google|continue with apple)$/i.test((el.textContent || '').trim()));
    if (login) return 'signed_out';
    if (queryFirst(selectors.composer)) return 'signed_in';
    return 'unknown';
  })()`
}

export function listSidebarScript(selectors: SelectorSet): string {
  return `(() => { ${pageHelpersSource()}
    const selectors = ${JSON.stringify(selectors)};
    const chats = []; const seen = new Set();
    for (const link of queryAll(selectors.sidebarChat)) {
      const href = link.href || link.getAttribute('href') || '';
      if (!href || seen.has(href)) continue;
      const title = textOf(link) || link.getAttribute('aria-label') || 'Untitled chat';
      seen.add(href);
      const hay = (href + ' ' + title).toLowerCase();
      const kind = hay.includes('codex') || hay.includes('/code/') ? 'code' : 'chat';
      chats.push({ id: href, title, url: href, kind, project: null });
    }
    return chats;
  })()`
}

export function readHistoryScript(selectors: SelectorSet): string {
  return `(() => { ${pageHelpersSource()}
    const selectors = ${JSON.stringify(selectors)};
    const users = queryAll(selectors.userMessage);
    const assistants = queryAll(selectors.assistantMessage);
    const all = users.concat(assistants);
    all.sort((a, b) => {
      const pos = a.compareDocumentPosition(b);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
    const turns = []; const seen = new Set();
    for (const el of all) {
      if (seen.has(el)) continue;
      seen.add(el);
      const content = textOf(el);
      if (!content) continue;
      turns.push({ role: users.includes(el) ? 'user' : 'assistant', content });
    }
    return turns;
  })()`
}

export function sendPromptScript(selectors: SelectorSet, text: string): string {
  return `(async () => { ${pageHelpersSource()}
    const selectors = ${JSON.stringify(selectors)};
    const text = ${JSON.stringify(text)};
    const composer = queryFirst(selectors.composer);
    if (!composer) throw new Error('Composer not found');
    setNativeValue(composer, text);
    await new Promise((r) => setTimeout(r, 90));
    const send = queryFirst(selectors.send);
    if (send && !send.disabled) send.click();
    else composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    return true;
  })()`
}

export function latestAssistantScript(selectors: SelectorSet): string {
  return `(() => { ${pageHelpersSource()}
    const selectors = ${JSON.stringify(selectors)};
    const nodes = queryAll(selectors.assistantMessage);
    const stop = queryFirst(selectors.stop);
    return { text: nodes.length ? textOf(nodes[nodes.length - 1]) : '', streaming: Boolean(stop) };
  })()`
}
