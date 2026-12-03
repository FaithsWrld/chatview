# Chat Viewer
Client-side viewer that renders exported chats (WhatsApp .txt Android/iOS, Telegram result.json) in a phone mockup. No uploads, no backend; parsing runs in a Web Worker.

## Setup
    npm install
    npm run dev      # dev server
    npm test         # reply-detection unit tests
    npm run build

## Live site
The app is live at https://faithswrld.github.io/chatview/. GitHub Pages serves the
single-file build from the repository root. On each push to `main`, GitHub Actions
runs the tests and build, then updates the published `index.html`.

## Architecture
- `src/parsers/` — plugin per format (`ParserPlugin`: detect + parse). Add Instagram/Messenger/Discord by registering in `parsers/index.ts`.
- `src/lib/worker.ts` — parse → merge → dedupe (timestamp+sender+text) → sort → reply detection.
- `src/lib/replies.ts` — heuristics (tested in `replies.test.ts`).
- `src/App.tsx` — upload screen, bento stats, virtualized phone chat.

## Reply-detection scoring
Telegram replies use real `reply_to_message_id` (confidence 1.0). For WhatsApp, each message is scored against the last 25 messages from other senders (within 24h), capped to 0–1:
- verbatim quote of the earlier message: +0.9
- earlier message ends with "?" and reply within 10 min: +0.4
- @firstname mention: +0.3
- IDF-weighted token overlap: up to +0.5
- skipped-over bonus (other messages intervened and topics overlap): +0.15–0.3
- immediately preceding message: −0.25 (normal flow needs no quote); older than 60 min: −0.2

The best candidate above 0.2 is stored; a quote renders only if confidence ≥ the slider threshold (default 0.55). Confidence below 0.75 renders with a dotted bar.

## Manual corrections, search, themes, AI-assist
- Long-press a message: choose/change its original, remove the reply, or reset to automatic. Saved in IndexedDB, keyed by timestamp+sender+text so they survive re-imports.
- Search (🔍) highlights matches with ▲▼ navigation; the date icon jumps to a day; the right-edge scrubber scrolls quickly.
- Settings: dark/light phone and WhatsApp/iMessage/neutral bubbles.
- AI-assist is off by default. When enabled and clicked, up to 25 ambiguous messages (each with ≤6 candidate excerpts) are sent to the Anthropic API with your key; the key lives only in localStorage. This is the app's only network call.
