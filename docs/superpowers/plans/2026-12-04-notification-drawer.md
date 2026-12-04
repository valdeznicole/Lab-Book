# Right notification drawer

Replace both admin/staff and student bell dropdowns with one right-side native modal drawer, portaled to the document body so the 3D view and animated layout cannot clip or shift it. Retain notification lists, counts, clear/actions and inbox links. No dependency or notification-data changes.

- Open over roughly 1000 ms, close over 800 ms using transform transitions; fade the backdrop. Keep the drawer mounted through exit, including interrupted close/reopen. Reduced motion closes immediately.
- Use native modal focus trapping/inert background and restore focus to the bell. Provide labeled close, Escape and backdrop dismissal, scrollable content, mobile safe-area padding, full-width mobile and 28rem desktop panel.
- Test enter/exit lifecycle, cancellation, fallback timer, reopening, reduced motion, body portal and both bell integrations. Run tests/build, review, verify browser motion at desktop/mobile sizes, commit/publish and verify deployed assets.

The browser’s native dialog Back dismissal may close immediately; regular button/Escape/backdrop exits animate. Existing notification data and pending Archive database setup stay unchanged.

Verified: 218 tests passed with two workers; TypeScript/Vite build passed. Browser checked 448px right-side desktop panel, full-height 390px mobile layout, dark mode, scroll lock, initial close-button focus and viewport placement on the labs page. A local-only ordinary-motion harness confirmed a partially translated opening frame with 1s timing and a partially translated exit with .8s timing; it was removed and normal accessibility settings restored. The preview host's reduced-motion preference also correctly disabled transitions.

Review found an Android dialog-stacking edge case during exit/navigation. A failing test reproduced it; native Back now chooses the focused dialog before falling back to DOM order. No new APK was built for this website update.
