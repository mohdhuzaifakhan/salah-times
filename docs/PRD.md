# Product Requirements Document (PRD) — Salah Times

| Metadata | Value |
| :--- | :--- |
| **Product Name** | Salah Times |
| **Version** | `1.0.0` (Build `1`) |
| **Package / Bundle ID** | `com.huzaifa.salahtimes` |
| **Platforms** | Android, iOS, Web (via Expo SDK 54 / React Native 0.81) |
| **Document Status** | Baseline (Reverse-engineered from active codebase) |
| **Last Updated** | December 26, 2026 |

---

## 1. Product Overview

### 1.1 Vision
**Salah Times** is an all-in-one Islamic companion and local masjid timetable mobile application. Unlike generic prayer-time apps that rely solely on astronomical estimates, Salah Times connects worshippers directly with **verified local masjid jama'ah schedules** maintained by masjid administrators, while bundling everyday spiritual utilities (Al-Quran, Hadith, Qibla, Duas, Tasbih, Fasting Tracker, Amal Tracker, Islamic Calendar, and Ummah News) in a single offline-capable app.

### 1.2 Problem Statement
1. **Inaccurate Local Prayer Times**: Standard algorithmic prayer apps show calculated start times, not the actual *jama'ah* (congregation) times set by nearby masjids—especially for Jummah, Fajr, and Ramadan (Sehri/Iftar/Taraweeh).
2. **Fragmented Daily Tools**: Users often juggle separate apps for masjid timings, Quran reading, Hadith lookup, Qibla direction, Duas/Azkar, Tasbih counting, and Hijri calendar events.
3. **Lack of Feedback Loop**: When a masjid changes its timetable, congregants have no easy way to notify the masjid admin or request the listing of a new masjid.
4. **Admin Operational Overhead**: Masjid committees need a lightweight, mobile-first portal to update timetables, publish announcements/events, and share QR codes for instant access.

### 1.3 Product Goals
- Provide accurate, locally curated **masjid prayer timetables** with offline caching and a **Primary Masjid** experience.
- Deliver reliable, process-surviving **Azaan / prayer alarms** with customizable lead times and sound modes.
- Offer an integrated suite of **daily Islamic utilities** (Quran, Hadith, Qibla, Tasbih, Duas, Fasting, Amal Tracker, Islamic Calendar, News).
- Empower **Masjid Admins** and a **Super Admin** to manage listings, events, news, locations, feedback, requests, and app updates directly inside the app.
- Support **sustainable monetization** via Google AdMob (Banner and Native ads) without degrading core worship experiences.

---

## 2. Target Audience & User Personas

| Persona | Description | Core Needs |
| :--- | :--- | :--- |
| **Daily Worshipper (Regular User)** | Unauthenticated consumer looking for accurate prayer times and daily Islamic tools. | Set a primary masjid, receive timely Azaan alarms, find nearby masjids, read Quran/Hadith, check Qibla, track Tasbih/Fasting/Amal, read news. |
| **Community Contributor** | Engaged worshipper noticing missing or outdated masjid data. | Report wrong prayer times (with optional photo proof), submit feedback to a masjid, request a new masjid listing, or contact app support. |
| **Masjid Administrator** | Representative assigned to a single masjid (`role: "masjid_admin"`). | Edit daily/optional/Ramadan prayer timetables, update masjid details, create/manage masjid events, share a masjid QR code, view user feedback/reports. |
| **Temporary Guest Admin** | Volunteer given 24-hour local guest access (`isTempGuest: true`). | Quickly inspect/test masjid admin workflow for a single masjid without permanent credentials (auto-expires after 24 hours). |
| **Super Administrator** | Platform owner (`role: "super_admin"`). | Onboard/register/delete masjids & admins, reset admin passwords, manage States/Districts/Sub-divisions, approve/reject masjid requests, publish global events & news, manage global feedback, configure remote app updates. |

---

## 3. Scope & Feature Catalog

### 3.1 Onboarding & Discovery
- **Welcome & Onboarding Flow**: First-launch introduction with custom mosque/phone graphics and pagination.
- **Location Selection Modal**: Hierarchical **State → District/City → Sub-division** selector with fuzzy & voice search. Defaults to Uttar Pradesh districts/sub-divisions (e.g., Rampur, Moradabad, Bareilly, Sambhal) and supports dynamic Firestore expansion.
- **Multi-Language Support**: English (`en`), Hindi (`hi`), and Urdu (`ur`, with RTL flag).

### 3.2 Masjid Timetables & Primary Masjid
- **Primary Masjid Pinning**: Users pin one masjid as their default home & alarm source (cached locally in AsyncStorage).
- **Comprehensive Timetable**:
  - Core: *Fajr, Dhuhr, Asr, Maghrib, Isha, Jummah*.
  - Optional/Daily: *Sunrise, Ishraq, Chasht/Duha, Zawal, Tahajjud*.
  - Ramadan: *Sehri Ends, Iftar, Taraweeh*.
- **Solar Calculation Fallback**: Jean Meeus astronomical engine (`Karachi 18°/18°`, Hanafi & Shafi'i Asr) with built-in Indian city coordinates for fallback and Fasting calculations.
- **Live Prayer Countdown**: Real-time countdown timer to the next prayer.
- **Nearby / Browse Masjids**: Paginated Firestore listing with city filtering, text search, voice search, and local offline cache fallback.
- **Masjid Detail Page**: Full timetable view, address, events, QR code display/sharing, wrong-time reporting, and feedback submission.
- **QR Code Scan & Share**: Scan a masjid's QR code to open/pin it immediately; admins can display and share their masjid QR.

### 3.3 Prayer Alarms & Notifications
- **7-Day Local Trigger Scheduling**: Exact alarms scheduled via Notifee (`allowWhileIdle: true`) for Fajr, Dhuhr/Jummah (auto-switches on Fridays), Asr, Maghrib, and Isha.
- **Per-Prayer Configuration**: Enable/disable toggle, offset (`0, 5, 10, 15, 20, 30` min before), sound mode (`azaan`, `default`, `silent`), global enable/disable, and vibration toggle.
- **Full-Screen / Active Alarm Experience**:
  - 30-second Azaan playback with `expo-av` (primary) and `expo-audio` (fallback).
  - Ongoing lock-screen notification with **STOP ALARM** action button.
  - Immediate in-app popup modal (`PrayerAlarmModal`).
  - Hardware dismissal support (volume change / screen lock / backgrounding).
- **Background Event Handling**: Registered outside React tree in `index.js` so alarms work even when the app is killed or backgrounded.

### 3.4 Islamic Spiritual Utilities
1. **Holy Quran Module**:
   - Surah list (114 Surahs) and Surah detail view with Arabic (IndoPak script), translation, and transliteration via `api.alquran.cloud`.
   - 15-Line **Mushaf** reader (604 pages) with Parah/Surah jump navigation.
   - Customizable calligraphy settings (font family: *Amiri*, *Scheherazade New*, *Lateef*; font size; line spacing).
   - Ayah-level and Surah-level audio recitation streaming (`cdn.islamic.network` — Mishary Alafasy).
   - Quran search, bookmarks (Ayah & Page), last-read page tracking, and monthly pages-read stats.
   - Aggressive local caching via AsyncStorage for offline reading.
2. **Hadith Module**:
   - Six major collections (*Sahih al-Bukhari, Sahih Muslim, Sunan an-Nasa'i, Sunan Abu Dawood, Jami at-Tirmidhi, Sunan Ibn Majah*) via `fawazahmed0/hadith-api`.
   - Hadith of the Day on Home/Hadith screens.
   - Language selection and Arabic text alongside translation with in-memory caching.
3. **Qibla Compass**:
   - Real-time magnetometer heading via `expo-location`.
   - Great-circle bearing & Haversine distance calculation to the Kaaba (`21.422487, 39.826206`).
   - Animated SVG compass with haptic confirmation when aligned with Qibla.
4. **Digital Tasbih**:
   - Categorized Dhikr presets with Arabic text, target selection, lap counting, today/lifetime/monthly stats, vibration/sound toggles, and virtue info modals.
5. **Duas & Azkar**:
   - Curated searchable Dua library with voice search, Arabic/transliteration/translation/virtue toggles, font sizing, copy/share, per-dua recitation counters, and saved bookmarks.
6. **Fasting Tracker**:
   - Live clock with calculated Sehri/Iftar times based on selected city or primary masjid.
   - Daily fast logging with streak tracking and monthly counts.
   - Fasting FAQ accordion.
7. **Islamic Calendar & Events**:
   - Hijri-Gregorian calendar powered by `moment-hijri`.
   - Built-in major Islamic occasions (Ramadan, Laylatul Qadr, Eid-ul-Fitr, Eid-ul-Adha, Ashura, Arafah, Shab-e-Barat, Shab-e-Meraj, Mawlid, New Year) with countdown cards.
   - Dynamic masjid-specific and global event detail pages.
8. **Daily Amal Tracker**:
   - 14-item daily spiritual checklist across prayers, Quran, dhikr, and good deeds with daily persistence and monthly summaries.
9. **Personal Activity Summary**:
   - Monthly activity dashboard aggregating Tasbih, Quran pages/bookmarks, Duas recitations/saves, Fasting count/streaks, and Amal completions (stored strictly on-device).

### 3.5 News, Community & Feedback
- **Islamic & Ummah News**: Categorized news feed (*All, World, Ummah, Islamic, Education, Science, Hajj, Community*) backed by Firestore with offline cache and default seed articles; bookmark/save toggle.
- **Community Services**: Hub screen featuring community actions and a **simulated/placeholder** rewarded-ad progress UI (6-step reward bar—note: not yet wired to AdMob Rewarded Ads SDK).
- **Wrong-Time Reports & Masjid Feedback**: Users can report incorrect prayer times (with optional timetable photo upload as base64) or send feedback to a specific masjid.
- **Request New Masjid**: Form capturing masjid name, location, address, WhatsApp number, optional email/notes, and masjid/timetable photos (base64).
- **Contact Us / Global Feedback**: Support ticket submission stored in Firestore with admin notification entries.

### 3.6 Administration & Operations
- **Masjid Admin Dashboard (`My Masjid` tab)**:
  - Edit timetable (form sheet) and masjid details (form sheet).
  - Manage masjid-scoped events (CRUD).
  - View/delete masjid feedback & wrong-time reports.
  - View admin notifications & mark read.
  - Generate/share masjid QR code.
- **Super Admin Panel**:
  - Register new masjid & admin account.
  - Reset masjid admin password / delete masjid and associated records.
  - Manage geographic hierarchy (States, Districts/Cities, Sub-divisions).
  - Review, approve, reject, or clean up masjid registration requests.
  - Manage global events and News articles (CRUD with image presets).
  - Manage global feedback/support tickets.
  - Remote **App Update Manager** (`/config/app_update` in Firestore) supporting optional vs. forced updates (`minVersion`), release notes, store links, and local update notifications.

### 3.7 Monetization
- **Google Mobile Ads (AdMob)**:
  - `PremiumBannerAd`
  - `NativeMasjidAdCard`
  - `NativeHadithAdCard`
  - Uses official Google test IDs in `__DEV__` and production/env IDs in release builds. Safely degrades in Expo Go and Web environments.

---

## 4. Navigation & Information Architecture

### 4.1 Primary Bottom Tabs (`app/(tabs)/`)
1. **Home** (`index`) — Dashboard, primary masjid countdown, quick links, events, daily highlights.
2. **Prayer** (`prayer`) — Detailed prayer timetable and alarm controls.
3. **News** (`news`) — Categorized Ummah & Islamic news feed.
4. **My Masjid** (`admin`) — Masjid Admin & Super Admin portal (or login prompt).
5. **More** (`settings`) — App hub for Quran, Hadith, Calendar, Qibla, Tasbih, Duas, Fasting, Community, Language, About/Contact/Share, and Activity.

*(Hidden tab routes accessible via navigation: `quran`, `calendar`, `hadith`)*

### 4.2 Key Stack & Modal Routes
- Entry/Onboarding: `index`, `welcome`, `onboarding`
- Auth (Modal): `(auth)/login`, `(auth)/register`
- Spiritual Tools: `prayer-times`, `qibla`, `tasbih`, `duas`, `fasting`, `nearby-masjids`, `news`, `community`
- Quran: `quran/[id]`, `quran/mushaf`, `quran/bookmarks`, `quran/search`
- Hadith: `hadith/book/[slug]`
- Calendar & Events: `calendar/event/[id]`, `event/[id]`
- Masjid Detail: `masjid/[id]`
- Form Sheets & Admin: `edit-timetable`, `edit-masjid-details`, `report-masjid-time`, `global-feedback`, `masjid-feedback`, `admin-notifications`, `manage-global-feedback`, `manage-events`, `manage-news`

---

## 5. Non-Goals / Out of Scope (Current Version)
- Cloud sync of personal spiritual tracking (Tasbih, Fasting, Amal, Quran bookmarks) across devices — currently local-only.
- Server-side push notification fan-out (FCM/APNs backend) — event/admin notifications are currently displayed locally on-device.
- Real AdMob Rewarded Video integration in the Community screen.
- User-facing regular-member accounts (only admins authenticate via Firebase Auth).
- Automated backend REST API (the old Express/PostgreSQL architecture described in the legacy `README.md` is not present in the active repository).

---

## 6. Known Gaps & Product Risks

| Area | Issue / Observation | Recommended Action |
| :--- | :--- | :--- |
| **Security (Critical)** | Plaintext admin passwords are stored in Firestore `users` docs to enable client-side password resets/deletions via a secondary Firebase app. | Migrate admin credential creation, password reset, and deletion to **Firebase Cloud Functions (Admin SDK)** and remove the `password` field from Firestore immediately. |
| **Security (High)** | `loginAsGuest()` grants a local `masjid_admin` role in AsyncStorage without server-side authentication. | Ensure Firestore Security Rules strictly enforce real Firebase Auth UID/role claims so guest sessions cannot mutate production data. |
| **Documentation Drift** | `README.md` still describes an older Replit/Express/Drizzle/PostgreSQL prototype. | Update `README.md` to reflect the Firebase + Expo Router architecture. |
| **Notifications** | `createEvent`, `createAppMessage`, and `createMasjidRequest` call local Notifee alerts instead of remote push notifications to target devices. | Add Firebase Cloud Messaging (FCM) + Cloud Functions triggers for true cross-device delivery. |
| **Monetization UX** | `community.tsx` uses a simulated 6-step ad reward bar without calling an actual rewarded ad unit. | Integrate `RewardedAd` from `react-native-google-mobile-ads` or clearly mark the feature as upcoming. |
| **Image Storage** | Masjid request and report photos are stored as raw base64 strings directly inside Firestore documents (1 MiB document size limit risk). | Move image uploads to **Firebase Storage** and store download URLs in Firestore. |
| **Offline Masjid Fallback** | `getAllMasjids()` and paginated queries cache data locally, but large collections may hit read/latency costs as the dataset scales. | Introduce Firestore composite indexes, city-scoped queries, and Algolia/Typesense if search grows significantly. |

---

## 7. Success Metrics (KPIs)

| Category | Metric | Target / Definition |
| :--- | :--- | :--- |
| **Engagement** | DAU / MAU ratio | % of monthly active users returning daily for prayer times/utilities. |
| **Retention** | Primary Masjid Pin Rate | % of new users pinning a Primary Masjid within first session. |
| **Reliability** | Alarm Trigger Success Rate | % of scheduled prayer alarms delivered within ±30 seconds on Android/iOS. |
| **Utility Usage** | Multi-Feature Adoption | Average number of modules used per active user per week (Prayer, Quran, Hadith, Qibla, Tasbih, Duas, Fasting, News). |
| **Community Health** | Request & Report Turnaround | Median time for Masjid/Super Admins to resolve wrong-time reports and new masjid requests. |
| **Monetization** | Ad Fill Rate & eCPM | Impression fill rate across Banner and Native ad placements without impacting crash-free sessions. |
| **Stability** | Crash-Free Sessions | ≥ 99.5% crash-free session rate across Android & iOS native builds. |
