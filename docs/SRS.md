# Software Requirements Specification (SRS) — Salah Times

| Metadata | Value |
| :--- | :--- |
| **System Name** | Salah Times Mobile Application |
| **Version** | `1.0.0` (Android `versionCode: 1`, iOS `buildNumber: 1`) |
| **Standard Reference** | IEEE 830 / ISO/IEC/IEEE 29148 |
| **Architecture** | Client-Side Mobile App (Expo SDK 54 / RN 0.81) + Firebase BaaS + Public Islamic APIs |
| **Last Updated** | December 26, 2026 |

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, interface, data, and security requirements for **Salah Times**, derived directly from the active repository implementation. It serves as the technical source of truth for developers, QA engineers, and stakeholders.

### 1.2 Scope
Salah Times is a cross-platform mobile application (Android, iOS, and Web) built with **Expo Router** and **TypeScript**, backed by **Firebase Authentication** and **Cloud Firestore**, integrating **Notifee** for exact local prayer alarms, **Google Mobile Ads (AdMob)** for monetization, and external Islamic content APIs for Quran and Hadith data.

### 1.3 Definitions & Acronyms
- **BaaS**: Backend as a Service (Firebase).
- **Jama'ah**: Congregational prayer time at a specific masjid.
- **Mushaf**: Page-based layout of the Holy Quran (604 standard 15-line pages).
- **RTL**: Right-to-Left layout direction (used for Urdu/Arabic).
- **Super Admin**: Platform-wide administrator matched against `EXPO_PUBLIC_SUPER_ADMIN_EMAIL`.
- **Masjid Admin**: Administrator assigned to a single `masjidId`.

### 1.4 References
- [app.json](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/app.json)
- [package.json](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/package.json)
- [lib/types.ts](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/lib/types.ts)
- [lib/store.ts](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/lib/store.ts)
- [lib/auth-context.tsx](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/lib/auth-context.tsx)
- [lib/notifications.ts](file:///c:/Users/Acer/OneDrive/Desktop/salah-times/lib/notifications.ts)

---

## 2. Overall Description

### 2.1 System Architecture

```mermaid
flowchart TD
    User["User / Admin (Android, iOS, Web)"] --> App["Expo Router App (RN 0.81 + New Arch)"]

    subgraph State["Context & State Layer"]
        AuthCtx["AuthProvider"]
        LangCtx["LanguageProvider (en/hi/ur)"]
        LocCtx["LocationProvider"]
        PrimaryCtx["PrimaryMasjidProvider"]
        QuranCtx["QuranProvider"]
        HadithCtx["HadithProvider"]
        CalCtx["CalendarProvider"]
    end

    App --> State
    State --> Local["AsyncStorage (Offline Cache & Tracking)"]
    State --> Notif["Notifee + expo-notifications (Local Alarms)"]
    State --> Audio["expo-av / expo-audio (Azaan & Quran Audio)"]
    State --> Ads["Google Mobile Ads SDK"]
    State --> FB["Firebase (Auth + Cloud Firestore)"]
    State --> QuranAPI["AlQuran Cloud API + Islamic Network CDN"]
    State --> HadithAPI["fawazahmed0 Hadith API (jsDelivr CDN)"]
```

### 2.2 Technology Stack

| Layer | Technology / Library | Version / Notes |
| :--- | :--- | :--- |
| **Framework** | Expo SDK / React Native / React | `~54.0.27` / `0.81.5` / `19.1.0` (`newArchEnabled: true`, `reactCompiler: true`) |
| **Routing** | `expo-router` (Typed Routes) | `~6.0.17` |
| **Language** | TypeScript | `~5.9.2` |
| **Backend / DB** | Firebase Auth & Cloud Firestore | `^12.9.0` |
| **Local Storage** | `@react-native-async-storage/async-storage` | `2.2.0` |
| **Notifications** | `@notifee/react-native` & `expo-notifications` | `^9.1.8` & `~0.32.17` |
| **Media & Audio** | `expo-av`, `expo-audio`, `expo-video` | Azaan alarm & Quran recitation playback |
| **Location & Sensors** | `expo-location` | GPS coords & magnetometer heading for Qibla |
| **Voice & QR** | `expo-speech-recognition`, `expo-camera`, `react-native-qrcode-svg` | Voice search & Masjid QR codes |
| **Dates** | `moment-hijri` | `^3.0.0` |
| **Typography** | Poppins, Amiri, Scheherazade New, Lateef | `@expo-google-fonts/*` |
| **Monetization** | `react-native-google-mobile-ads` | `^16.3.3` |
| **Validation** | `zod` / `zod-validation-error` | `^3.24.2` |
| **Graphics & UI** | `react-native-svg`, `react-native-reanimated`, `expo-linear-gradient`, `expo-blur`, `expo-glass-effect`, `expo-haptics` | Native-feeling UI & Liquid Glass tabs |

### 2.3 Operating Environment & Permissions
- **Android** (`com.huzaifa.salahtimes`):
  - `NOTIFICATIONS`, `POST_NOTIFICATIONS`
  - `SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM`
  - `USE_FULL_SCREEN_INTENT`, `RECEIVE_BOOT_COMPLETED`
  - `SYSTEM_ALERT_WINDOW`, `VIBRATE`, `WAKE_LOCK`, `FOREGROUND_SERVICE`
  - Runtime permissions: Location (Qibla), Camera (QR scanner), Microphone/Speech (voice search), Image Library (photo attachments).
- **iOS** (`com.huzaifa.salahtimes`):
  - Supports tablets (`supportsTablet: true`).
  - Silent-mode audio playback enabled for Azaan (`playsInSilentModeIOS: true`).
- **Web**: Static web build supported; native-only modules (AdMob) gracefully return unsupported.

### 2.4 Constraints & Assumptions
- **Expo Go Limitation**: Native modules (`react-native-google-mobile-ads`, full Notifee exact alarm behavior) require a custom Development Build (`expo run:android` / `expo run:ios`) or EAS release build.
- **No Dedicated App Server**: All business logic executes on the client and communicates directly with Firebase and public CDNs.
- **Legacy README**: Existing `README.md` references an Express/PostgreSQL backend that is no longer part of the repository.

---

## 3. Functional Requirements

### 3.1 Authentication & Authorization (`REQ-AUTH`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-AUTH-01** | The system shall authenticate `super_admin` and `masjid_admin` users via Firebase Email/Password authentication. | `lib/auth-context.tsx` |
| **REQ-AUTH-02** | The system shall resolve user roles from Firestore `users/{uid}`; if absent and the email matches `SUPER_ADMIN_EMAIL`, it shall create a `super_admin` profile; if linked to a masjid, it shall create a `masjid_admin` profile. | `lib/auth-context.tsx` |
| **REQ-AUTH-03** | Only the `super_admin` shall be permitted to register new masjid accounts via a secondary Firebase app instance (so the active super admin session is not overwritten). | `lib/auth-context.tsx` |
| **REQ-AUTH-04** | The system shall support a temporary 24-hour local guest admin session (`loginAsGuest(masjidId)`) stored under `@temp_guest_session_v1` that auto-expires and logs out after 24 hours (polled every 60 seconds and on mount). | `lib/auth-context.tsx` |
| **REQ-AUTH-05** | The system shall allow super admins to reset a masjid admin's password and delete a masjid along with its associated events, notifications, and feedback messages. | `lib/auth-context.tsx` |
| **REQ-AUTH-06** | Regular worshippers shall access all public features (prayer times, Quran, Hadith, Qibla, Tasbih, Duas, Fasting, Calendar, News, reporting) without signing in. | `app/(tabs)/_layout.tsx` |

### 3.2 Masjid Directory, Location & Timetables (`REQ-MASJID`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-MASJID-01** | The system shall provide a hierarchical location selector (State → District/City → Sub-division) sourced from Firestore `locations` with AsyncStorage cache fallback and default Uttar Pradesh seed data. | `lib/location-context.tsx`, `lib/store.ts` |
| **REQ-MASJID-02** | The system shall list masjids with pagination (`orderBy("name")`, `startAfter`, `limit`), city filtering, text search, and fuzzy/voice search, falling back to `@all_masjids_cache` on network timeout (6s) or error. | `lib/store.ts`, `lib/fuzzy-search.ts` |
| **REQ-MASJID-03** | Each masjid shall store a timetable with mandatory core fields (`fajr`, `dhuhr`, `asr`, `maghrib`, `isha`, `jummah`), optional daily fields (`sunrise`, `ishraq`, `chasht`, `zawal`, `tahajjud`), and Ramadan fields (`sehri`, `iftar`, `taraweeh`) in `HH:MM` format. | `lib/types.ts` |
| **REQ-MASJID-04** | Users shall be able to pin a **Primary Masjid** persisted locally (`@primary_masjid_id`, `@primary_masjid_data`), which drives the home countdown and alarm scheduling. | `lib/primary-masjid-context.tsx`, `lib/store.ts` |
| **REQ-MASJID-05** | The system shall compute astronomical prayer times using Jean Meeus solar algorithms aligned with the Karachi method (18° Fajr / 18° Isha, Hanafi & Shafi'i Asr) using built-in Indian city coordinates as a fallback. | `lib/prayer-calculation.ts` |
| **REQ-MASJID-06** | Users shall be able to scan a QR code to open a masjid detail screen, and admins shall be able to display/share a QR code encoding their masjid. | `components/QRScannerModal.tsx`, `components/MasjidQRModal.tsx` |

### 3.3 Prayer Alarms & Notifications (`REQ-ALARM`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-ALARM-01** | The system shall schedule exact local trigger notifications for the next 7 days for `fajr`, `dhuhr` (substituted with `jummah` on Fridays), `asr`, `maghrib`, and `isha` of the Primary Masjid using Notifee (`alarmManager.allowWhileIdle: true`). | `lib/notifications.ts` |
| **REQ-ALARM-02** | Users shall be able to configure global enable/disable, vibration, and per-prayer enable/disable, offset (`0, 5, 10, 15, 20, 30` minutes prior), and sound (`azaan`, `default`, `silent`). | `lib/alarm-settings.ts` |
| **REQ-ALARM-03** | On Android, the system shall manage three notification channels: `azaan-alarm` (HIGH, DND bypass), `default-alarm` (HIGH, system default sound, DND bypass), and `silent-alarm` (DEFAULT, silent). | `lib/notifications.ts` |
| **REQ-ALARM-04** | When a prayer alarm triggers, the system shall open the in-app `PrayerAlarmModal`, post an ongoing notification with a `STOP ALARM` action, and play bundled Azaan audio (`assets/sounds/new-audio.mpeg`) for up to 30 seconds via `expo-av` with `expo-audio` fallback. | `lib/notifications.ts` |
| **REQ-ALARM-05** | Alarms shall be dismissible via the notification STOP button, in-app modal button, volume button event (`onVolumeChanged`), or locking/backgrounding the app (`AppState`). | `lib/notifications.ts` |
| **REQ-ALARM-06** | Background Notifee events shall be handled in `index.js` outside the React tree to support background/killed-state triggers. | `index.js` |
| **REQ-ALARM-07** | Scheduling shall use a concurrency mutex (`activeSchedulingPromise`) and cancel only `prayer_*` triggers before rescheduling to prevent duplicate alarms. | `lib/notifications.ts` |

### 3.4 Holy Quran Module (`REQ-QURAN`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-QURAN-01** | The system shall fetch and cache the 114-Surah list and Surah details (Arabic IndoPak script, translation, transliteration) from `https://api.alquran.cloud/v1`. | `lib/quran/api.ts` |
| **REQ-QURAN-02** | The system shall provide a 604-page 15-line Mushaf reader with Parah/Surah navigation and page bookmarking. | `app/quran/mushaf.tsx`, `lib/quran/constants.ts` |
| **REQ-QURAN-03** | The system shall allow customizing Quran font family (*Amiri*, *Scheherazade New*, *Lateef*), font size, and line spacing. | `app/quran/mushaf.tsx`, `components/quran/CalligraphySettingsModal.tsx` |
| **REQ-QURAN-04** | The system shall stream ayah-level and surah-level audio recitations from `https://cdn.islamic.network/quran/...` (Mishary Alafasy 128kbps). | `lib/quran/api.ts`, `hooks/useAudioPlayer.ts` |
| **REQ-QURAN-05** | The system shall persist Ayah bookmarks, Page bookmarks, last-read page, and monthly pages-read metrics locally in AsyncStorage. | `lib/quran/db.ts`, `lib/user-activity.ts` |

### 3.5 Hadith Module (`REQ-HADITH`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-HADITH-01** | The system shall support six Hadith collections (*Bukhari, Muslim, Nasa'i, Abu Dawood, Tirmidhi, Ibn Majah*) fetched from `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions`. | `lib/hadith/api.ts` |
| **REQ-HADITH-02** | The system shall fetch both the selected language translation (fallback to English) and Arabic text in parallel, with in-memory caching. | `lib/hadith/api.ts` |
| **REQ-HADITH-03** | The system shall expose a randomized "Hadith of the Day" feature. | `lib/hadith/api.ts` |

### 3.6 Qibla, Tasbih, Duas, Fasting, Calendar & Amal (`REQ-UTIL`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-UTIL-01** | **Qibla Compass**: Shall compute bearing and Haversine distance to the Kaaba (`21.422487, 39.826206`), animate an SVG compass from device heading, and trigger haptic feedback when facing Qibla. | `app/qibla.tsx` |
| **REQ-UTIL-02** | **Tasbih**: Shall provide categorized Dhikr presets, target & lap counting, vibration/sound toggles, and daily/monthly/lifetime counts persisted in AsyncStorage. | `app/tasbih.tsx`, `lib/tasbih-data.ts` |
| **REQ-UTIL-03** | **Duas & Azkar**: Shall provide a searchable (text + voice) Dua catalog with Arabic/transliteration/translation/virtue toggles, font sizing, clipboard copy/share, saved IDs, and recitation counters. | `app/duas.tsx`, `lib/duas-data.ts` |
| **REQ-UTIL-04** | **Fasting Tracker**: Shall display live Sehri/Iftar times (from Primary Masjid or solar calculation), log daily fasts in `@fasting_logged_days_v1`, compute consecutive streaks, and display fasting FAQs. | `app/fasting.tsx` |
| **REQ-UTIL-05** | **Islamic Calendar**: Shall convert between Gregorian and Hijri dates via `moment-hijri`, list 10 major annual Islamic events with countdowns, and show Firestore global/masjid events. | `lib/calendar/api.ts`, `lib/store.ts` |
| **REQ-UTIL-06** | **Amal Tracker**: Shall track 14 daily deeds keyed by date (`@salah_times_amal_YYYY-MM-DD`) and aggregate monthly completions. | `lib/amal.ts`, `lib/user-activity.ts` |
| **REQ-UTIL-07** | **Monthly Activity**: Shall aggregate local Tasbih, Quran, Duas, Fasting, and Amal stats for any selected month. | `lib/user-activity.ts` |

### 3.7 News, Feedback, Requests & Events (`REQ-COMM`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-COMM-01** | The system shall fetch news articles from Firestore `news` ordered by `createdAt desc`, cache locally (`@salah_times_cached_news_v1`), fall back to 6 default seed articles, and allow users to bookmark articles locally. | `lib/news.ts` |
| **REQ-COMM-02** | Super admins shall be able to create, update, and delete News articles with category tagging and preset image URLs. | `lib/news.ts`, `app/manage-news.tsx` |
| **REQ-COMM-03** | Users shall be able to submit wrong-time reports and feedback for a specific masjid (`masjid_messages`), optionally attaching a base64 timetable photo. | `lib/store.ts`, `app/report-masjid-time.tsx` |
| **REQ-COMM-04** | Users shall be able to submit new masjid registration requests (`masjid_requests`) with WhatsApp number and optional masjid/timetable photos (base64). Super admins can approve/reject/delete/clean completed requests. | `lib/store.ts`, `components/ManageMasjidRequestsModal.tsx` |
| **REQ-COMM-05** | Users shall be able to submit global support/contact messages (`app_messages`). | `lib/store.ts`, `app/global-feedback.tsx` |
| **REQ-COMM-06** | Admins shall be able to create, edit, and delete `events` (`masjidId` or `"global"`). Only future events (`endDate > now`) shall be returned in active event queries. | `lib/store.ts`, `app/manage-events.tsx` |
| **REQ-COMM-07** | Events, contact messages, and masjid requests shall log records into `admin_notifications` with read/unread state management. | `lib/store.ts`, `app/admin-notifications.tsx` |

### 3.8 App Updates, Localization & Ads (`REQ-SYS`)
| ID | Requirement | Source |
| :--- | :--- | :--- |
| **REQ-SYS-01** | The system shall subscribe in real time (`onSnapshot`) to Firestore `/config/app_update` and compare semantic versions against `Constants.expoConfig.version` to display optional or forced update modals (`minVersion`) and optional local update notifications. | `lib/updates.ts`, `components/AppUpdateChecker.tsx` |
| **REQ-SYS-02** | The system shall support `en`, `hi`, and `ur` UI languages persisted in AsyncStorage (`app_language`), exposing an `isRTL` flag when `ur` is selected. | `lib/language-context.tsx`, `lib/translations.ts` |
| **REQ-SYS-03** | The system shall safely initialize Google Mobile Ads only when native modules exist (non-web, non-Expo Go), using test IDs in `__DEV__` and env/production IDs in release builds. | `lib/ads.ts` |

---

## 4. Data Model (Firestore Collections & Local Storage)

### 4.1 Cloud Firestore Collections

| Collection / Doc | Primary Fields | Purpose |
| :--- | :--- | :--- |
| `masjids/{id}` | `id`, `name`, `city`, `subDivision?`, `state?`, `address`, `adminUid`, `adminEmail?`, `timetable`, `createdAt` | Masjid directory and prayer timetables |
| `users/{uid}` | `uid`, `email`, `role` (`super_admin` \| `masjid_admin`), `masjidId?`, `password?` *(⚠️ security risk)* | Admin user profiles |
| `locations/{stateId}` | `id`, `state`, `cities[]`, `districts[]` (`{id, name, subDivisions[]}`) | Hierarchical location taxonomy |
| `events/{id}` | `id`, `title`, `description`, `endDate`, `masjidId` \| `"global"`, `createdBy`, `createdAt`, `imageUrl?`, `link?` | Masjid & global announcements/events |
| `news/{id}` | `id`, `title`, `category`, `createdAt`, `tagColor`, `readTime`, `source`, `summary`, `content?`, `imageUrl?`, `isFeatured?`, `createdBy?`, `serverTime` | News articles |
| `masjid_messages/{id}` | `id`, `masjidId`, `masjidName`, `prayerName`, `suggestedTime`, `message`, `phone`, `createdAt`, `messageType`, `timetablePhotoBase64?` | Wrong-time reports & masjid feedback |
| `masjid_requests/{id}` | `id`, `masjidName`, `city`, `subDivision?`, `state?`, `address`, `whatsappNumber`, `email?`, `notes?`, `masjidPhotoBase64?`, `timetablePhotoBase64?`, `status`, `createdAt` | New masjid registration requests |
| `app_messages/{id}` | `id`, `message`, `createdAt`, `email?`, `phone?`, `details?`, `idea?` | Global contact/support tickets |
| `admin_notifications/{id}` | `id`, `title`, `body`, `type`, `masjidId`, `masjidName`, `createdAt`, `read` | Admin notification inbox |
| `config/app_update` | `latestVersion`, `minVersion`, `releaseNotes[]`, `playStoreUrl`, `appStoreUrl`, `enabled`, `updatedAt?`, `notifyUsers?`, `notificationTitle?`, `notificationBody?` | Remote app version & update prompt config |

### 4.2 Local Storage Keys (AsyncStorage)
- **Masjids & Location**: `@all_masjids_cache`, `@masjid_cache_{id}`, `@primary_masjid_id`, `@primary_masjid_data`, `@locations_cache`, `@user_selected_city`, `@user_selected_state`, `@user_selected_subdivision`
- **Auth & System**: `@temp_guest_session_v1`, `app_language`, `@salah_times_alarm_settings_v1`, `@salah_times_last_notified_update_version`, `@salah_times_skipped_update_version`
- **Content Caches**: `quran_surah_list`, `quran_surah_detail_{surah}_{edition}`, `@salah_times_cached_news_v1`, `@salah_times_saved_news_ids_v1`
- **User Activity (Local-Only)**: `@salah_times_amal_{YYYY-MM-DD}`, `@fasting_logged_days_v1`, `@user_saved_duas_ids`, `@user_dua_arabic_font_size`, `@user_dua_show_transliteration`, `@user_dua_show_translation`, `@user_dua_show_virtue`, Quran bookmarks/last-read/monthly keys (`LOCAL_QURAN_KEYS`), Tasbih counts/stats/settings keys.

---

## 5. External Interfaces

| External Service | Protocol / Base URL | Purpose | Failure Handling |
| :--- | :--- | :--- | :--- |
| **Firebase Auth & Firestore** | Firebase JS SDK v12 | Admin auth, masjids, events, news, feedback, requests, update config | 5–6s query timeouts + AsyncStorage cache fallback |
| **AlQuran Cloud API** | `GET https://api.alquran.cloud/v1/...` | Surah list, IndoPak script, translations, transliteration | AsyncStorage cache-first; falls back to cached data |
| **Islamic Network Audio CDN** | `GET https://cdn.islamic.network/quran/...` | Surah & Ayah MP3 streaming | Handled by audio player hook |
| **Hadith API (jsDelivr)** | `GET https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/...` | 6 Hadith collections (translation + Arabic) | In-memory cache + graceful error object |
| **Google Mobile Ads** | Native SDK (`react-native-google-mobile-ads`) | Banner & Native ad monetization | Runtime module check; no-op in Expo Go/Web |
| **Google Play / App Store** | `market://` / `https://` deep links | App updates | Falls back from `market://` to HTTPS URL |

---

## 6. Non-Functional Requirements

### 6.1 Performance & Reliability
- **NFR-PERF-01**: Firestore masjid lookups use `Promise.race` timeouts (5s single doc, 6s paginated query) to prevent UI hangs on poor networks.
- **NFR-PERF-02**: Splash screen hides automatically after font load or a 3-second safety fallback timer.
- **NFR-PERF-03**: Global React `ErrorBoundary` catches runtime render crashes with `ErrorFallback`.
- **NFR-PERF-04**: News, Locations, Masjids, and Quran content employ local AsyncStorage caching for rapid subsequent loads and offline resilience.

### 6.2 Offline Capability
- **NFR-OFF-01**: Primary masjid timetable, cached masjid list, previously loaded Quran surahs, saved news, Tasbih, Duas, Fasting, Amal Tracker, solar prayer calculation, and Qibla bearing calculation shall all function without internet connectivity.
- **NFR-OFF-02**: Scheduled prayer alarms use local OS triggers (`Notifee`) and bundled Azaan audio, requiring zero network connectivity at trigger time.

### 6.3 Usability & Accessibility
- **NFR-UX-01**: Typography supports both Latin (`Poppins`) and high-readability Arabic scripts (`Amiri`, `Scheherazade New`, `Lateef`) with user-adjustable sizes.
- **NFR-UX-02**: Haptic feedback (`expo-haptics`) is provided for key interactions (Tasbih count, Qibla alignment, fast logging, location selection).
- **NFR-UX-03**: Voice search is integrated into masjid, location, and dua search flows.
- **NFR-UX-04**: iOS supports native Liquid Glass tab bars (`expo-glass-effect`) when available, falling back to `BlurView` classic tabs.

### 6.4 Security & Privacy *(Including Current Gaps)*
- **NFR-SEC-01 (Data Privacy)**: Personal worship tracking (Tasbih, Fasting, Amal, Duas, Quran reading progress) is stored exclusively on-device.
- **NFR-SEC-02 (Critical Remediation Required)**: Plaintext `password` storage in Firestore `users/{uid}` (currently used in `lib/auth-context.tsx` for super-admin password resets and auth deletion) **must be removed** and replaced with Firebase Cloud Functions using the Admin SDK.
- **NFR-SEC-03 (High Remediation Required)**: `SUPER_ADMIN_EMAIL` has a hardcoded fallback in `lib/app-config.ts`. Authorization must be enforced server-side via **Firestore Security Rules** and Firebase **Custom Claims**, not client-side email comparisons or local AsyncStorage flags (`isTempGuest`).
- **NFR-SEC-04 (Validation)**: Uploaded base64 images in `masjid_messages` and `masjid_requests` risk exceeding Firestore's 1 MiB document limit and should be migrated to Firebase Storage with size/type validation.
- **NFR-SEC-05 (No Hardcoded Secrets)**: Environment variables (`EXPO_PUBLIC_*`) should be used for all environment-specific IDs and config values.

### 6.5 Maintainability & Portability
- **NFR-MAINT-01**: Expo New Architecture (`newArchEnabled: true`) and React Compiler (`reactCompiler: true`) are enabled.
- **NFR-MAINT-02**: ESLint (`eslint-config-expo`) and TypeScript strict checking (`tsconfig.json`) are configured.
- **NFR-MAINT-03**: `patch-package` runs on `postinstall` to maintain dependency compatibility patches.

---

## 7. Verification & Acceptance Criteria Summary

| Domain | Key Verification Scenarios |
| :--- | :--- |
| **Alarms** | Schedule alarms for Primary Masjid → kill app → verify Azaan fires within ±30s on Android with `STOP ALARM` action and Friday Jummah substitution. |
| **Offline Mode** | Load app once online → disable network → verify Primary Masjid timetable, cached masjids, cached Quran Surahs, Tasbih, Fasting, Amal, Duas, and Qibla still function. |
| **Auth & Roles** | Verify non-super-admin cannot register a masjid; verify guest session auto-expires after 24h; verify super-admin CRUD for masjids, locations, news, global events, and app updates. |
| **Updates** | Set `/config/app_update.latestVersion` higher than `1.0.0` (optional vs. `minVersion` forced) → verify real-time modal presentation and Play Store deep link fallback. |
| **Ads** | Verify Banner & Native ads render in native dev/release build with test IDs in `__DEV__`, and verify zero crashes in Expo Go and Web. |
| **Localization** | Switch between `en`, `hi`, and `ur` → verify translated strings persist across restarts and `isRTL` evaluates `true` for Urdu. |
