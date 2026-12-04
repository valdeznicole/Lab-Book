# Android capability improvements

Keep the existing ComLab design and backend. Improve the Android shell instead of claiming parity with a social-network app.

1. Make Android Back close native dialogs and the existing exclusive overlays before navigating or minimizing. Verify both branches and listener cleanup.
2. Recover account/data state on foreground/reconnection. Preserve the current account during a temporary network error; display a native-only connection notice with retry. Verify failure/recovery and avoid synthetic offline data.
3. Add in-app QR scanning if selected, accepting only ComLab PC check-in links and requiring camera permission at use time.
4. Background push needs a Firebase Android configuration and an authenticated server sender. Do not substitute in-app toasts or local timers for push delivery.
5. Run relevant tests, web build and Android build, review the diff, verify the APK signature/assets and deliver a new version. Real-device checks remain required.
