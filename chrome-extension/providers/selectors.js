self.RELAY_SELECTORS = {
  "chatgpt": {
    "composer": [
      "#prompt-textarea",
      "[data-testid=\"prompt-textarea\"]",
      "[data-composer-markdown]",
      "div.ProseMirror[contenteditable=\"true\"]",
      "textarea[name=\"prompt-textarea\"]",
      "[contenteditable=\"true\"][data-lexical-editor=\"true\"]",
      "div[contenteditable=\"true\"]"
    ],
    "send": [
      "button[data-testid=\"send-button\"]",
      "button#composer-submit-button",
      "button[data-composer-submit]",
      "button[aria-label=\"Send prompt\"]",
      "button[aria-label=\"Send message\"]",
      "button[aria-label=\"Send\"]",
      "form button[type=\"submit\"]"
    ],
    "stop": [
      "button[data-testid=\"stop-button\"]",
      "button[aria-label=\"Stop\"]",
      "button[aria-label*=\"Stop\" i]",
      "button[aria-label*=\"stop generating\" i]"
    ],
    "userMessage": [
      "[data-message-author-role=\"user\"]",
      "[data-user-message-bubble]",
      "[data-testid=\"user-message\"]"
    ],
    "assistantMessage": [
      "[data-message-author-role=\"assistant\"]",
      "[data-testid^=\"conversation-turn-\"][data-turn=\"assistant\"]",
      ".markdown.prose",
      "[data-markdown-copy]"
    ],
    "sidebarChat": [
      "nav a[href*=\"/c/\"]",
      "a[href*=\"/c/\"]",
      "nav a[href*=\"/codex\"]",
      "a[href*=\"/codex/\"]"
    ],
    "sidebarProject": [
      "nav a[href*=\"/g/\"]",
      "a[href*=\"/project\"]",
      "[data-testid*=\"project\"]"
    ],
    "login": [
      "button[data-testid=\"login-button\"]",
      "a[href*=\"/auth/login\"]",
      "button:has-text(\"Log in\")"
    ],
    "verification": [
      "iframe[src*=\"captcha\"]",
      "iframe[src*=\"challenge\"]",
      "#challenge-form",
      "[data-testid=\"captcha\"]"
    ]
  },
  "claude": {
    "composer": [
      "div[data-testid=\"chat-input\"][contenteditable=\"true\"]",
      "div.ProseMirror[contenteditable=\"true\"]",
      "div[contenteditable=\"true\"][aria-label*=\"Claude\"]",
      "div[role=\"textbox\"][contenteditable=\"true\"]",
      "div[contenteditable=\"true\"]"
    ],
    "send": [
      "button[data-testid=\"chat-input-send\"]",
      "button[aria-label=\"Send message\"]",
      "button[aria-label=\"Send Message\"]",
      "button[aria-label*=\"Send\" i]",
      "button[type=\"submit\"]"
    ],
    "stop": [
      "button[aria-label=\"Stop response\"]",
      "button[aria-label*=\"Stop\" i]",
      "button[data-testid=\"stop-button\"]"
    ],
    "userMessage": [
      "[data-testid=\"user-message\"]",
      "[data-cds=\"UserMessage\"]",
      ".font-user-message"
    ],
    "assistantMessage": [
      "[data-testid=\"assistant-message\"]",
      ".font-claude-message",
      ".font-claude-response",
      "[data-is-streaming]"
    ],
    "sidebarChat": [
      "a[href*=\"/chat/\"]",
      "a[href*=\"/code/\"]",
      "nav a[href*=\"/chat/\"]"
    ],
    "sidebarProject": [
      "a[href*=\"/project/\"]",
      "[data-testid*=\"project\"]"
    ],
    "login": [
      "a[href*=\"/login\"]",
      "button:has-text(\"Continue with Google\")"
    ],
    "verification": [
      "iframe[src*=\"captcha\"]",
      "iframe[title*=\"challenge\" i]",
      "#challenge-form"
    ]
  },
  "grok": {
    "composer": [
      "textarea[aria-label*=\"Ask\" i]",
      "textarea",
      "div.ProseMirror[contenteditable=\"true\"]",
      "[contenteditable=\"true\"]",
      "[role=\"textbox\"]"
    ],
    "send": [
      "button[aria-label=\"Submit\"]",
      "button[aria-label*=\"Send\" i]",
      "button[type=\"submit\"]",
      "button[data-testid=\"send-button\"]"
    ],
    "stop": [
      "button[aria-label*=\"Stop\" i]",
      "button[aria-label*=\"Cancel\" i]"
    ],
    "userMessage": [
      "[data-testid=\"user-message\"]",
      ".message-bubble.user",
      "[data-role=\"user\"]"
    ],
    "assistantMessage": [
      "[data-testid=\"assistant-message\"]",
      ".message-bubble.assistant",
      "[data-role=\"assistant\"]",
      ".response-content"
    ],
    "sidebarChat": [
      "a[href*=\"/chat/\"]",
      "a[href*=\"/c/\"]",
      "nav a[href*=\"grok.com\"]"
    ],
    "sidebarProject": [
      "a[href*=\"/project\"]"
    ],
    "login": [
      "a[href*=\"login\"]",
      "button:has-text(\"Sign in\")"
    ],
    "verification": [
      "iframe[src*=\"captcha\"]",
      "#challenge-form",
      "[data-testid=\"challenge\"]"
    ]
  }
};
