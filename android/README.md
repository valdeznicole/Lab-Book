# ComLab Monitor for Android

This Capacitor app bundles the React site and connects to the existing Supabase backend. Website updates require rebuilding and reinstalling the APK. Accounts and live lab data require internet access.

## Build on Windows

Install Node 22+, JDK 21, and the Android SDK (platform 36 and build-tools 35.0.0). Set `JAVA_HOME` and `ANDROID_HOME` to those installations. Keep the existing public Supabase settings in `.env.local`; never use a service-role key in the app.

```powershell
npm ci
npm run android:apk
```

The installable test APK is `android/app/build/outputs/apk/debug/app-debug.apk`. `npm run android:open` opens the project in Android Studio. A short checkout path is recommended on Windows.

The app uses Android Back for dialogs, floating overlays and navigation, the share sheet for Excel exports, and Android printing for QR stickers. Returning to the app refreshes account and mounted screen data. A connection notice offers retry and refreshes data when connectivity returns; a failed refresh keeps the current account visible. QR links scanned outside the app and confirmation/reset-email links open the public website. The app requests internet access and does not enable account-data backup.

On Android 8 and newer, students can tap **Scan PC QR** under **Your seat** when not checked in. The native camera scanner asks for permission when opened. Only QR links for this ComLab site's PC check-in screen are accepted; the student still confirms their seat. Cancel closes scanning without an error. Denied camera access can be enabled in Android app settings. Website users can scan the sticker with their phone's camera as before.

Background push delivery is not configured. Push requires a matching Firebase Android configuration and an authenticated server sender. Existing in-app notifications do not deliver messages while the app is closed. Data changes require internet; no offline write queue is implemented.

This is a debug-signed test build, not a Play Store release. Keep a dedicated release signing key before distributing production updates. Real-device sign-in, printing, sharing, and GPU rendering must be checked before wider distribution.

Version 1.2: 184 web tests and TypeScript/Vite build passed. The APK build, signature, app identity/permissions and bundled assets are also checked before delivery. Real-device camera, cancellation and permission behavior remain to be tested.
