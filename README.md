# Relay

Relay is a standalone Electron desktop app for macOS and Windows. It is a local group chat that sits in front of **ChatGPT**, **Claude**, and **Grok** using the accounts already signed in on your computer. There is no Relay-hosted model API and no extra inference bill.

Each provider runs in its own persistent `WebContentsView` (`persist:chatgpt`, `persist:claude`, `persist:grok`). Relay types into the real thread, streams the reply back, and keeps a local SQLite history so the three AIs can share context.

## Features

- One-click provider sign-in with isolated persistent sessions, shown only in a Relay sign-in sheet
- Light and dark display modes with a sidebar switcher, top-bar toggle, and saved preference
- Google sign-in compatibility: Firefox user-agent and stripped Chromium client hints on `accounts.google.com` (and related OAuth endpoints) for ChatGPT, Claude, and Grok
- Your AIs connection modal with live Signed in / Sign in / Verification needed status
- Live sidebar import, with Chat vs Code/Codex lists for ChatGPT and Claude
- Official ChatGPT and Claude export ZIP import with deduplication
- Group chat routing: primary AI by default, `@chatgpt` `@claude` `@grok` in mention order
- Delta prompts (`[User]`, `[ChatGPT]`, `[Claude]`, `[Grok]`) plus pinned shared memory
- Two-way visibility with echo protection and `maxAutoHops`
- Selector fallbacks in `electron/adapters/selectors.json`, optional remote override

## Web app and Chrome extension

Relay also runs as a website in Chrome. The web app stores chats in the browser and talks to ChatGPT, Claude, and Grok through the Relay Chrome extension, using the accounts already signed in there. There are still no extra API fees.

```bash
npm install
npm run build:extension
npm run build:web
npm run preview:web
```

Then open the preview URL, download `/relay-chrome-extension.zip`, unzip it, open `chrome://extensions`, and choose **Load unpacked**.

## Phone-to-desktop remote relay

The full-stack server in `server/` serves the built web app, `/relay-chrome-extension.zip`, and the pairing bridge (`/api/bridge/...`, `/ws/bridge`).

```bash
npm run build:web
npm start
```

`PORT` defaults to `8787`. On a desktop Chrome window or the Mac app, open **Settings → Connect Phone** (or the extension popup) to get a 6-character code and QR link. Open that link on your phone to send ChatGPT, Claude, and Grok prompts through the paired computer. There are still no extra API fees.

`npm run build` remains the Electron desktop build. Use `npm run start:desktop` to launch the Mac/Windows app.

## Develop

```bash
npm install
npm run dev
```

`npm install` rebuilds `better-sqlite3` against Electron. `npm test` rebuilds it for Node so Vitest can load the native module. After tests, run `npm run rebuild:electron` before `npm run start:desktop` or a packaged build.

## Test

```bash
npm test
npm run typecheck
npm run build
```

## Local Mac build

```bash
npm run dist:mac
```

Artifacts land in `release/` as `.dmg` and `.zip` for arm64 and x64. Builds are ad-hoc / unsigned (`identity: null`) so they work without an Apple Developer certificate.

Windows:

```bash
npm run dist:win
```

## GitHub Actions

`.github/workflows/build-mac.yml` runs on `macos-latest` for pull requests, pushes to `main`, `v*` tags, and manual dispatch. It installs dependencies, runs `npm test`, builds the Mac `.dmg` and `.zip`, and uploads them as workflow artifacts. On `main`, tags, and manual dispatch it also publishes a GitHub Release (`latest` for branch builds, or the tag name).

## Selector updates

Provider DOMs change. Ordered fallbacks live in `electron/adapters/selectors.json`.

To update selectors without rebuilding:

1. Host an updated JSON file with the same shape.
2. Open **Settings** in Relay.
3. Open **Settings → Help & checks**, paste the URL into **Remote selectors.json URL**, and save.

Relay merges the remote file over the bundled fallbacks. If the download fails, the bundled selectors stay in place.

## Sign-in notes

Open **Your AIs** and choose **Sign in** for a provider. Relay shows that login page in a centered sign-in sheet, then returns to Relay automatically once the account is connected. **Continue with Google** uses a Firefox user-agent on Google account pages so ChatGPT, Claude, and Grok can finish OAuth inside Relay. Sessions persist across restarts. Use **Sign out** in Your AIs, or **Settings → Help & checks → Reset session**, to sign a provider out of Relay only. Debug **Inspect provider page** actions live in **Settings → Help & checks**.

Use the Dark / Light control in the sidebar footer, the sun/moon button in the top bar, or **Settings → Use light theme** to change display mode. The choice is saved across restarts.
