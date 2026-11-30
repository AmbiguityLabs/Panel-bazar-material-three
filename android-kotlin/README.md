# Panel Bazaar BD — Native Android Wrapper & FCM Push

Self-contained Kotlin Android app that wraps your live Panel Bazaar BD storefront (`https://ais-pre-sqcmpofqfp3petjqqfa4ga-582643282139.asia-southeast1.run.app`) and delivers **native background push notifications** sent from your Admin Panel (`server.ts` -> FCM HTTP v1 -> `MyFirebaseMessagingService.kt` -> `NotificationHelper.kt`).

## Features
- **Native Server-Side Push Notifications**: Works even when the app is completely closed/killed via `MyFirebaseMessagingService.kt` (`pb_orders`, `pb_announcements`, `pb_urgent` channels, lock-screen privacy, BigText & BigPicture images, Quick Copy & Deep-Link buttons, and unread launcher badge).
- **Auto FCM Registration**: Automatically subscribes every install to FCM topic `all_users` and syncs the per-device FCM token to `/api/notifications/register-device` when logged in.
- **In-Place Updates Without Losing Data**: Persistent WebView cookie/storage flushing (`CookieManager.flush()`), monotonic `versionCode` (`github.run_number`), and `AppUpdater` in-app update installer — so users **never have to uninstall** when updating, keeping login sessions and local data intact as long as every APK is signed with the same persistent release keystore.

## GitHub Actions Secrets (Settings -> Secrets and variables -> Actions)

| Secret Name | Required | Purpose |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Yes (for in-place updates) | Base64 of your persistent `.jks` signing key |
| `ANDROID_KEYSTORE_PASSWORD` | Yes | Keystore password |
| `ANDROID_KEY_ALIAS` | Yes | Key alias inside `.jks` (e.g. `panelbazaar`) |
| `ANDROID_KEY_PASSWORD` | Yes | Key password |
| `GOOGLE_SERVICES_JSON_BASE64` | Yes (for FCM Push) | Base64 of `google-services.json` from Firebase Console (package `com.panelbazaar.bd`) |
| `WEB_APP_URL` | Optional | Overrides default live URL baked into APK |

Run `./android-kotlin/scripts/generate-keystore.sh` once locally (with JDK 17+) to generate a 25-year `.jks` keystore and print the exact 4 keystore secrets cleanly. Never commit `*.jks` or `google-services.json` to Git.
