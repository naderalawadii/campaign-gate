# Self-hosting preview validation

**Historical validation notes from the pre-merge preview.** The app is now deployed on Vercel production, but WhatsApp Web pairing, live Cloud API sends and provider integrations have not been verified with real external accounts. See the GitHub Actions CI and Responsive mobile UI jobs for current automated checks.

## Initial audit and release gates

| Finding in base | Changes in this preview | Outstanding before release |
| --- | --- | --- |
| Shared installation data | Registered schemas with transaction-local search paths. Per-workspace sessions, keys and webhooks. | Independent review of access boundaries, private line visibility and least-privilege defaults. |
| Plaintext saved credentials | Authenticated encryption for model, Meta, Composio, webhook and automation settings, QR payload protection and offline rekey. | Run migrations on sanitized real-world snapshots. Protect disk, client messages, credentials and host logs. |
| One QR session per user | Four slots per eligible user. Shared capacity across workspaces. Manual campaign review and opt-out remain in force. | Live pairing, network loss, delayed events, phone replies, account changes, sustained load and memory measurements. |
| Manual first run | Bilingual terminal setup and dashboard checklist with language switch, diagnostics and practice demo. | Signed desktop packaging, native macOS and Windows QA, remaining Arabic-only help, dynamic messages and error strings. |
| Model choices without fallback | Explicit secondary route and local loopback mode. No deployment model credentials inherited by the dashboard. | Test every advertised model and CRM action with isolated provider accounts. |
| No tested recovery | Encrypted embedded snapshot, staged recovery, key rotation, offline detached signature verification. | Production release key and packaging pipeline, automated update and rollback, hosted snapshot restore drills. |
| Current license and attribution | Existing identity kept, customer logo alongside it. Proposed agency exception and branding terms under review. | Resolve license language and component notices before public distribution. Source owners control their own copies. |

## Evidence

- Node 24 on Linux x64. Run `npm test -- --test-concurrency=3`. Tests include duplicate contact numbers and emails in separate workspaces, foreign session rejection on read, write and export, custom grants, disconnecting one QR slot, legacy conversion, wrong keys, offline recovery, release verification and AI routing.
- A disposable local PostgreSQL 17.12 server handled 160 interleaved reads over four workspace schemas with a shared pool. Each result matched its expected company. All four reopened. This checks query isolation only. It does not measure sustained load or message throughput.
- Clean checkout copy, dependency installation, English terminal setup with embedded database, HTTP owner sign-in, two server starts with the embedded worker idle, encrypted backup and separate restore. No browser session was paired.
- Headless Chromium visited 13 screens and 14 tour stages in Arabic and English. All 12 setup steps opened at 390 px in Arabic and 1366 px in English. Created and switched workspaces and checked temporary write/read in the English flow. A separate mobile QR check reached pending and disconnect states using a simulated setup.
- npm audit for production dependencies returned zero advisories in the tested root and worker configurations. Optional worker packages were omitted. The worker installation reported a deprecated transitive fluent-ffmpeg dependency. Review upstream support before release.
- Live Cloud API, WhatsApp Web, Composio, external CRM, paid model requests, Vercel, Neon, Supabase, Docker, VPS and native Windows/macOS runs remain unverified for this revision. Browser navigation tests do not validate every operation or every translation.
- GitHub Discussions was disabled at review time. The optional project link posts nothing. No private telemetry or installation identifier is implemented. A project owner can enable Discussions separately.

## Approval boundary

These were the earlier preview approval boundaries and no longer describe the deployed branch. Future changes still require a tested isolated preview, recoverable backup and explicit verification before production release. Never interpret a green build as proof that a WhatsApp worker is running.

## Release gate update (2026-12-27)
The production configuration now requires a persistent DATA_KEY; the Preview DATABASE_URL is restricted to a separate Neon child branch. A production database snapshot exists before migration. The child branch completed 74 structural migration statements without losing table counts (1 lead, 2 campaigns, 6 messages, 3 numbers). This structural test does **not** validate the runtime's secret re-encryption or live provider delivery. A `GET /api/health` endpoint now checks application initialization and a real database query without exposing private data.
