# Instructions for AI coding assistants (Claude Code, ChatGPT/Codex, Antigravity)

Help the owner customise this app. Reply in their language.

Map: `src/guard.js` safety rules, `src/app.js` routes and prompts, `src/llm.js` model providers,
`src/whatsapp.js` Cloud API,
`src/db.js` schema, `src/auth.js` roles, `src/composio.js` integrations, `src/leads.js` lead sources,
`public/` dashboard (one file per screen, `demo.js` + `tour.js` interactive demo, `app.css` brand). Run `npm test` after every change.

Most customisation needs no code: company, offer, tone, knowledge and prompts live in the dashboard.

Sending and consent rules:
- Permissions are checked on the server (`src/auth.js`), never only in the browser.
- Offer official Cloud API, manual handoff and optional server-hosted QR sessions. Isolate QR, credentials and approval rights by user. Disclose unofficial client risk. Never expose session files.
- No number rotation, message spinning or human-behaviour simulation to avoid detection.
- Campaigns require a human approval for each message. Opt-outs are permanent.
- The app does not require or check recipient consent (owner decision, 27 December 2026). Never record, claim or imply consent that a person did not give, in data or in message text.
- Default to review. An authorized sender may opt into AI replies only to fresh inbound messages, within 24 hours. Never automate campaign initiation, follow-ups, pasted messages or history.
- Cloud API requires approved templates outside the service window. Linked campaigns allow one introduction, with tighter caps and no unsolicited follow-up.
The owner may make limits stricter.

Self-hosting:
- Keep Campaign Gate by Nader Al-Awadi, the portrait, attribution, palette and fonts. A company logo may be added alongside.
- Use createPlatform for HTTP. Use the workspace DB supplied to each handler or worker, never a global client.
- Keep all customer credentials per workspace. Protect new credential fields at rest. Do not log passwords, QR payloads, access tokens or message text.
- Read docs/SELF-HOST.md before migration or recovery. A PR is not approval for a production deploy or real sends.
