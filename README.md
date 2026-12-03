# Chat Viewer
Client-side viewer that renders exported chats (WhatsApp .txt Android/iOS, Telegram result.json) in a phone mockup. No uploads, no backend; parsing runs in a Web Worker.

## Setup
    npm install
    npm run dev      # dev server
    npm test         # reply-detection unit tests
    npm run build

## Live site
The app is live at https://faithswrld.github.io/chatview/. GitHub Pages serves the
build from the repository root, with the HTML entry point and hashed CSS/JavaScript
assets served separately. On each push to `main`, GitHub Actions runs the tests and
build, then updates `index.html` and the generated assets.

## Features
- Select multiple WhatsApp `.txt` and Telegram `result.json` exports, or add more later, to combine them into one date-sorted timeline.
- In **Match people across exports**, choose the same person for renamed accounts. Each file’s first and last message dates show its timeline period; message bubbles keep the name used in that source.
- Select multiple people as “me” in settings to show their messages as outgoing.
- Identical messages from different exports (same mapped person, exact text, exact timestamp) are marked as overlaps. Use **Hide overlapping copies** to remove the extra copies from the timeline and exports without deleting the imported messages.
- Import results show each file’s message count and date range, report file-level parse errors, and flag unrecognized WhatsApp header lines with their line numbers.
- Filter by person, media, links, or bookmarked messages. Search, jump to a date, and add bookmarks or notes from a message’s long-press menu.
- Review conversation stats including busiest day, active hour, sender counts, and typical reply gaps.
- Long-press a message to add timeline markers, then use the pin menu to jump back to important moments.
- Play the chat as a story-style, 4-second-per-message walkthrough using the play button.
- Save a chat on this device only when you choose **Save on this device**. Saved chats can be reopened or deleted from the start screen.
- Download a standalone HTML transcript or print a privacy-filtered transcript to PDF. Name and contact-detail redaction options apply to both.
- The gear icon opens settings, and the chart icon opens stats and filters; on small screens both panels open over the chat.

All chat parsing and ordinary features run locally in the browser. The optional AI-assist sends short message excerpts to Anthropic only when you explicitly click its action.

## Architecture
- `src/parsers/` — plugin per format (`ParserPlugin`: detect + parse). Add Instagram/Messenger/Discord by registering in `parsers/index.ts`.
- `src/lib/worker.ts` — parse each source and report per-file results; `src/lib/identity.ts` maps source-specific aliases and marks exact overlapping messages.
- `src/lib/replies.ts` — heuristics (tested in `replies.test.ts`).
- `src/lib/store.ts` — browser-local IndexedDB for reply corrections, bookmarks, and explicitly saved chats.
- `src/App.tsx` — import flow, source identity mapping, filters, stats, and export controls.
- `src/Phone.tsx` — responsive, virtualized chat timeline with search and message actions.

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
- With AI-assist enabled, optionally generate a conversation overview covering key topics, relationship tone, notable dates, and recurring themes. This also sends excerpts to Anthropic only after the user clicks the summary action.
