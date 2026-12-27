# Mobile app experience & QR diagnostics

The mobile layout now uses a single bottom navigation bar, a compact branded app header, grouped navigation in one accessible full-screen modal, and list/detail chat navigation. Input controls have minimum usable sizes and safe-area padding. A hand-held device still gets the phone UI if its browser requests a desktop-width viewport.

QR pairing is not provided by Vercel functions. The app needs a persistent worker (Node 24 and Chromium) using the same PostgreSQL and DATA_KEY as the dashboard, plus one shared LINKED_KEY. A new heartbeat table lets the UI distinguish missing credentials from a stopped worker. Pairing is blocked when the worker has no recent heartbeat rather than waiting indefinitely.

The code checks are not a substitute for real phone testing. Test both Arabic RTL and English LTR; navigation must fit at 320, 360, 390, 430, 768, and 844 CSS px, and desktop layouts at 1280 px. Run the GitHub Actions Responsive mobile UI workflow. For the screenshot bug, the QR setup guide should appear until the user's own worker is deployed; no fake QR should be shown.

Before making a QR connection available in production, deploy the user's worker and verify pairing, reconnection, logout, inbound and opt-out on a test business number.
