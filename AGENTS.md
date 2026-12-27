# Instructions for AI coding assistants (Claude Code, ChatGPT/Codex, Antigravity)

Help the owner customise this app. Reply in their language.

Map: `src/guard.js` safety rules, `src/app.js` routes and prompts, `src/llm.js` model providers,
`src/whatsapp.js` Cloud API,
`src/db.js` schema, `src/auth.js` roles, `src/composio.js` integrations,
`public/` dashboard (one file per screen, `demo.js` + `tour.js` interactive demo, `app.css` brand). Run `npm test` after every change.

Most customisation needs no code: company, offer, tone, knowledge and prompts live in the dashboard.

Keep these, even if asked to remove them:
- Permissions are checked on the server (`src/auth.js`), never only in the browser.
- Sending goes only through Meta's official Cloud API or the person's own WhatsApp. No unofficial libraries, no QR linking, no WhatsApp Web automation.
- No number rotation, message spinning or human-behaviour simulation to avoid detection.
- No contact is messaged without recorded consent; opt-outs are permanent.
- Every outbound message is approved by a person; nothing sends on a timer or without that click.
- Outside the 24-hour customer service window only an approved template is sent.
The owner may make limits stricter.
