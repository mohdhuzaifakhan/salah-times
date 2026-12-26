import notifee, {
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  AuthorizationStatus,
  Event,
  EventType,
  TriggerType,
} from "@notifee/react-native";
import { Audio } from "expo-av";
import {
  AudioPlayer,
  createAudioPlayer,
  setAudioModeAsync as setAudioModeAsyncExpoAudio,
} from "expo-audio";
import { DeviceEventEmitter, Image, Platform } from "react-native";
import { AlarmSoundOption, getAlarmSettings, PrayerKey } from "./alarm-settings";
import { getMasjidById, getPrimaryMasjidId } from "./store";
import { Masjid } from "./types";

const LOCAL_AZAAN_ASSET = require("../assets/sounds/new-audio.mpeg");

const CHANNEL_AZAAN = "salah_azaan_v2";
const CHANNEL_DEFAULT = "salah_default_v2";
const CHANNEL_SILENT = "salah_silent_v2";
const ACTIVE_ALARM_NOTIF_ID = "active_playing_alarm";

// Max age (ms) for a delivered alarm to actually play audio (prevents stale alarms ringing when opening app later)
const MAX_ALARM_FRESHNESS_MS = 2 * 60 * 1000;

export interface ScheduledAlarmInfo {
  id: string;
  prayerKey: PrayerKey;
  prayerName: string;
  masjidName: string;
  prayerTimeFormatted: string;
  triggerTimestamp: number;
  offsetMinutes: number;
  sound: AlarmSoundOption;
}

export interface AlarmPermissionStatus {
  notificationsGranted: boolean;
  exactAlarmGranted: boolean;
}

interface AlarmState {
  isPlaying: boolean;
  prayerName?: string;
  masjidName?: string;
  offsetMinutes?: number;
  durationSeconds?: number;
}

let activeSound: Audio.Sound | null = null;
let activePlayer: AudioPlayer | null = null;
let alarmTimeout: ReturnType<typeof setTimeout> | null = null;
let volumeSubscription: any = null;
const alarmSubscribers: Array<(state: AlarmState) => void> = [];

// Deduplication so the exact same scheduled alarm ID never rings twice
const triggeredAlarmIds = new Map<string, number>();

export function subscribeAlarmState(callback: (state: AlarmState) => void) {
  alarmSubscribers.push(callback);
  return () => {
    const idx = alarmSubscribers.indexOf(callback);
    if (idx !== -1) alarmSubscribers.splice(idx, 1);
  };
}

function notifyAlarmSubscribers(state: AlarmState) {
  alarmSubscribers.forEach((cb) => cb(state));
}

/**
 * Safely parses both 24-hour ("17:35", "05:03") and 12-hour ("5:35 PM", "12:15 AM") time strings.
 * Returns null if the string is invalid.
 */
export function parsePrayerTime(
  timeStr?: string | null
): { hours: number; minutes: number } | null {
  if (!timeStr || typeof timeStr !== "string") return null;
  const clean = timeStr.trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toLowerCase();

  if (isNaN(hours) || isNaN(minutes) || minutes < 0 || minutes > 59) return null;

  if (meridiem === "pm") {
    if (hours < 12) hours += 12;
  } else if (meridiem === "am") {
    if (hours === 12) hours = 0;
  }

  if (hours < 0 || hours > 23) return null;
  return { hours, minutes };
}

function format12Hour(hours: number, minutes: number): string {
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${minutes.toString().padStart(2, "0")} ${period}`;
}

function getChannelIdForSound(sound: AlarmSoundOption): string {
  if (sound === "azaan") return CHANNEL_AZAAN;
  if (sound === "default") return CHANNEL_DEFAULT;
  return CHANNEL_SILENT;
}

/**
 * Checks notification and Android 12+ exact-alarm permissions separately.
 */
export async function getAlarmPermissionStatus(): Promise<AlarmPermissionStatus> {
  try {
    const settings = await notifee.getNotificationSettings();
    const notificationsGranted = settings.authorizationStatus >= AuthorizationStatus.AUTHORIZED;
    const exactAlarmGranted =
      Platform.OS !== "android"
        ? true
        : settings.android?.alarm === AndroidNotificationSetting.ENABLED;
    return { notificationsGranted, exactAlarmGranted };
  } catch {
    return { notificationsGranted: true, exactAlarmGranted: true };
  }
}

/**
 * Stops actively playing prayer alarm audio and removes ONLY the ongoing active banner.
 * Never cancels future scheduled trigger notifications!
 */
export async function stopPrayerAlarm() {
  if (alarmTimeout) {
    clearTimeout(alarmTimeout);
    alarmTimeout = null;
  }

  if (volumeSubscription) {
    try {
      if (typeof volumeSubscription.remove === "function") {
        volumeSubscription.remove();
      }
    } catch {
      // ignore
    }
    volumeSubscription = null;
  }

  if (activeSound) {
    const soundToStop = activeSound;
    activeSound = null;
    try {
      await soundToStop.stopAsync();
    } catch {
      // ignore
    }
    try {
      await soundToStop.unloadAsync();
    } catch {
      // ignore
    }
  }

  if (activePlayer) {
    const playerToStop = activePlayer;
    activePlayer = null;
    try {
      playerToStop.pause();
    } catch {
      // ignore
    }
    try {
      if (typeof (playerToStop as any).release === "function") {
        (playerToStop as any).release();
      } else if (typeof (playerToStop as any).remove === "function") {
        (playerToStop as any).remove();
      }
    } catch {
      // ignore
    }
  }

  try {
    await notifee.cancelNotification(ACTIVE_ALARM_NOTIF_ID);
  } catch {
    // ignore
  }

  notifyAlarmSubscribers({ isPlaying: false });
}

/**
 * Creates Android notification channels idempotently (NEVER deletes existing channels,
 * because deleting channels cancels pending scheduled alarms on Android 8+!).
 */
async function ensureAndroidChannels() {
  if (Platform.OS !== "android") return;

  await notifee.createChannel({
    id: CHANNEL_AZAAN,
    name: "Prayer Alarm (Azaan)",
    description: "High-priority exact alarms with Azaan audio for Namaz times.",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [500, 250, 500, 250],
    lightColor: "#0D7377",
    vibration: true,
    lights: true,
    bypassDnd: true,
    visibility: AndroidVisibility.PUBLIC,
  });

  await notifee.createChannel({
    id: CHANNEL_DEFAULT,
    name: "Prayer Alarm (Default Sound)",
    description: "High-priority prayer reminders using your system notification sound.",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [500, 250, 500, 250],
    lightColor: "#0D7377",
    vibration: true,
    lights: true,
    bypassDnd: true,
    sound: "default",
    visibility: AndroidVisibility.PUBLIC,
  });

  await notifee.createChannel({
    id: CHANNEL_SILENT,
    name: "Prayer Alarm (Silent)",
    description: "Silent reminder banners for Namaz times.",
    importance: AndroidImportance.DEFAULT,
    vibration: false,
    visibility: AndroidVisibility.PUBLIC,
  });
}

/**
 * Triggers the Azaan alarm modal and audio playback for the user-configured duration.
 */
export async function triggerPrayerAlarm(
  prayerName: string = "Namaaz",
  masjidName: string = "",
  offsetMinutes: number = 0,
  durationOverride?: number
) {
  await stopPrayerAlarm();

  let durationSeconds = durationOverride || 30;
  try {
    const savedSettings = await getAlarmSettings();
    if (!durationOverride) {
      durationSeconds = savedSettings.alarmDurationSeconds || 30;
    }
  } catch {
    // keep default 30s
  }

  // 1. Open in-app alarm modal immediately
  notifyAlarmSubscribers({
    isPlaying: true,
    prayerName,
    masjidName,
    offsetMinutes,
    durationSeconds,
  });

  // 2. Listen for hardware volume button event if emitted
  try {
    volumeSubscription = DeviceEventEmitter.addListener("onVolumeChanged", () => {
      void stopPrayerAlarm();
    });
  } catch {
    // ignore
  }

  // 3. Auto-stop after configured duration
  alarmTimeout = setTimeout(() => {
    void stopPrayerAlarm();
  }, durationSeconds * 1000);

  // 4. Display ongoing banner with explicit STOP action
  try {
    await ensureAndroidChannels();
    const titleText =
      offsetMinutes > 0
        ? `${prayerName} in ${offsetMinutes} min`
        : `Time for ${prayerName} Prayer`;
    const bodyText = masjidName
      ? `${masjidName} • Tap STOP ALARM to silence.`
      : "Tap STOP ALARM to silence.";

    await notifee.displayNotification({
      id: ACTIVE_ALARM_NOTIF_ID,
      title: titleText,
      body: bodyText,
      android: {
        channelId: CHANNEL_AZAAN,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        ongoing: true,
        autoCancel: false,
        pressAction: { id: "stop" },
        actions: [{ title: "STOP ALARM", pressAction: { id: "stop" } }],
      },
    });
  } catch (notifErr) {
    console.warn("[Notifications] Error displaying active banner:", notifErr);
  }

  // 5. Play bundled Azaan audio via expo-av (fallback to expo-audio)
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: false,
    });

    const { sound } = await Audio.Sound.createAsync(LOCAL_AZAAN_ASSET, {
      shouldPlay: true,
      volume: 1.0,
      isLooping: false,
    });
    activeSound = sound;
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        void stopPrayerAlarm();
      }
    });
    await sound.playAsync();
  } catch (err) {
    console.warn("[Notifications] expo-av error, falling back to expo-audio:", err);
    try {
      await setAudioModeAsyncExpoAudio({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
      });
      const resolvedAsset = Image.resolveAssetSource(LOCAL_AZAAN_ASSET);
      const audioSource = resolvedAsset?.uri ? resolvedAsset.uri : LOCAL_AZAAN_ASSET;
      const player = createAudioPlayer(audioSource);
      player.loop = false;
      player.volume = 1.0;
      player.play();
      activePlayer = player;
    } catch (fallbackErr) {
      console.warn("[Notifications] expo-audio fallback error:", fallbackErr);
    }
  }
}

/**
 * Triggers a local system notification for admin alerts.
 */
export async function sendLocalAdminNotification(title: string, body: string) {
  try {
    await ensureAndroidChannels();
    await notifee.displayNotification({
      title,
      body,
      android: {
        channelId: CHANNEL_DEFAULT,
        pressAction: { id: "default" },
      },
    });
  } catch (err) {
    console.error("[Notifications] Error displaying local admin notification:", err);
  }
}

/**
 * Triggers a local notification when the user's Primary Masjid admin updates prayer times.
 */
export async function sendTimetableUpdatedNotification(
  masjidName: string,
  changes: string[]
) {
  if (!changes.length) return;
  try {
    await ensureAndroidChannels();
    await notifee.displayNotification({
      id: `timetable_updated_${Date.now()}`,
      title: `${masjidName} Updated Prayer Times`,
      body: changes.slice(0, 4).join(" • ") + (changes.length > 4 ? ` (+${changes.length - 4} more)` : ""),
      android: {
        channelId: CHANNEL_DEFAULT,
        importance: AndroidImportance.HIGH,
        pressAction: { id: "default", launchActivity: "default" },
        autoCancel: true,
      },
    });
  } catch (err) {
    console.warn("[Notifications] Error sending timetable updated notification:", err);
  }
}

/**
 * Triggers a local system notification when a new Event is created.
 */
export async function sendEventNotification(
  event: { title: string; description: string; masjidId: string },
  masjidName?: string
) {
  try {
    const isGlobal = event.masjidId === "global";
    const primaryId = await getPrimaryMasjidId();

    if (isGlobal || (primaryId && primaryId === event.masjidId)) {
      const notifTitle = isGlobal
        ? `Announcement: ${event.title}`
        : `${masjidName || "Masjid Event"}: ${event.title}`;

      await ensureAndroidChannels();
      await notifee.displayNotification({
        title: notifTitle,
        body: event.description,
        android: {
          channelId: CHANNEL_DEFAULT,
          pressAction: { id: "default" },
        },
      });
    }
  } catch (err) {
    console.error("[Notifications] Error sending event notification:", err);
  }
}

/**
 * Handles a delivered prayer alarm safely with deduplication, freshness check,
 * and strict respect for the user's selected sound mode ("azaan" | "default" | "silent").
 */
async function handlePrayerAlarmDelivered(notification: any) {
  const data = notification?.data;
  if (!data || data.isPrayerAlarm !== "true") return;

  const notifId = String(notification?.id || "");
  if (notifId === ACTIVE_ALARM_NOTIF_ID) return;

  // Deduplicate: never ring the same scheduled alarm twice
  const now = Date.now();
  if (notifId && triggeredAlarmIds.has(notifId)) {
    return;
  }

  // Freshness check: ignore stale alarms delivered long ago
  const scheduledTs = Number(data.triggerTimestamp || 0);
  if (scheduledTs > 0 && Math.abs(now - scheduledTs) > MAX_ALARM_FRESHNESS_MS) {
    return;
  }

  // Respect the user's chosen sound option — ONLY play 30s Azaan for "azaan"!
  const soundMode = (data.sound as AlarmSoundOption) || "azaan";
  if (soundMode !== "azaan") {
    return;
  }

  if (notifId) {
    triggeredAlarmIds.set(notifId, now);
    // Clean old entries
    if (triggeredAlarmIds.size > 50) {
      for (const [key, ts] of triggeredAlarmIds.entries()) {
        if (now - ts > 24 * 60 * 60 * 1000) triggeredAlarmIds.delete(key);
      }
    }
  }

  const prayerName = typeof data.prayerName === "string" ? data.prayerName : "Namaaz";
  const masjidName = typeof data.masjidName === "string" ? data.masjidName : "";
  const offsetMinutes = Number(data.offsetMinutes) || 0;
  await triggerPrayerAlarm(prayerName, masjidName, offsetMinutes);
}

// Scheduling mutex prevents duplicate/racing schedules
let activeSchedulingPromise: Promise<void> | null = null;

/**
 * Cancels ALL previously scheduled prayer trigger notifications (without touching displayed alerts).
 */
async function cancelPrayerTriggerNotifications() {
  try {
    const existingIds = await notifee.getTriggerNotificationIds();
    for (const id of existingIds) {
      if (id.startsWith("prayer_")) {
        await notifee.cancelTriggerNotification(id);
      }
    }
  } catch (err) {
    console.warn("[Notifications] Error clearing prayer trigger IDs:", err);
  }
}

/**
 * Schedules exact prayer alarms for the next 7 days strictly matching the Primary Masjid
 * timetable and the user's per-prayer settings.
 */
export async function schedulePrimaryMasjidNotifications(masjid: Masjid): Promise<void> {
  if (activeSchedulingPromise) {
    await activeSchedulingPromise;
  }

  activeSchedulingPromise = (async () => {
    if (!masjid || !masjid.timetable) return;

    try {
      const settings = await getAlarmSettings();
      await cancelPrayerTriggerNotifications();

      if (!settings.globalEnabled) {
        return;
      }

      const perm = await getAlarmPermissionStatus();
      if (!perm.notificationsGranted) {
        try {
          const req = await notifee.requestPermission();
          if (req.authorizationStatus < AuthorizationStatus.AUTHORIZED) {
            return;
          }
        } catch {
          return;
        }
      }

      await ensureAndroidChannels();

      const dailyPrayers: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
      const prayerLabels: Record<PrayerKey, string> = {
        fajr: "Fajr",
        dhuhr: "Dhuhr",
        asr: "Asr",
        maghrib: "Maghrib",
        isha: "Isha",
      };

      const now = new Date();
      const nowMs = now.getTime();

      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const targetDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
        const dateFormatted = `${targetDay.getFullYear()}-${String(targetDay.getMonth() + 1).padStart(2, "0")}-${String(targetDay.getDate()).padStart(2, "0")}`;
        const isFriday = targetDay.getDay() === 5;

        for (const prayerKey of dailyPrayers) {
          const prayerConfig = settings.prayers[prayerKey];
          if (!prayerConfig || !prayerConfig.enabled) continue;

          const isDhuhrOnFriday = prayerKey === "dhuhr" && isFriday;
          const prayerName = isDhuhrOnFriday ? "Jummah" : prayerLabels[prayerKey];
          const rawTimeStr = isDhuhrOnFriday
            ? masjid.timetable.jummah || masjid.timetable.dhuhr
            : masjid.timetable[prayerKey];

          const parsed = parsePrayerTime(rawTimeStr);
          if (!parsed) continue;

          const prayerDate = new Date(
            targetDay.getFullYear(),
            targetDay.getMonth(),
            targetDay.getDate(),
            parsed.hours,
            parsed.minutes,
            0,
            0
          );

          const offsetMinutes = prayerConfig.offsetMinutes || 0;
          const triggerTs = prayerDate.getTime() - offsetMinutes * 60 * 1000;

          // Only schedule alarms strictly in the future (at least 5s ahead)
          if (triggerTs <= nowMs + 5000) continue;

          const notificationId = `prayer_${prayerKey}_${dateFormatted}_${masjid.id}`;
          const formattedTime = format12Hour(parsed.hours, parsed.minutes);
          const channelId = getChannelIdForSound(prayerConfig.sound);

          const titleText =
            offsetMinutes > 0
              ? `${prayerName} in ${offsetMinutes} min`
              : `${prayerName} Prayer Time`;

          const bodyText =
            offsetMinutes > 0
              ? `${prayerName} at ${formattedTime} (${masjid.name}).`
              : `It is time for ${prayerName} (${formattedTime}) at ${masjid.name}.`;

          try {
            await notifee.createTriggerNotification(
              {
                id: notificationId,
                title: titleText,
                body: bodyText,
                data: {
                  masjidId: masjid.id,
                  prayer: prayerKey,
                  prayerName,
                  masjidName: masjid.name,
                  prayerTimeFormatted: formattedTime,
                  isPrayerAlarm: "true",
                  sound: prayerConfig.sound,
                  offsetMinutes: String(offsetMinutes),
                  triggerTimestamp: String(triggerTs),
                },
                android: {
                  channelId,
                  importance:
                    prayerConfig.sound === "silent"
                      ? AndroidImportance.DEFAULT
                      : AndroidImportance.HIGH,
                  vibrationPattern:
                    settings.vibrate && prayerConfig.sound !== "silent"
                      ? [500, 250, 500, 250]
                      : undefined,
                  fullScreenAction:
                    prayerConfig.sound === "azaan"
                      ? { id: "default", launchActivity: "default" }
                      : undefined,
                  pressAction: { id: "default", launchActivity: "default" },
                  actions:
                    prayerConfig.sound === "azaan"
                      ? [{ title: "STOP ALARM", pressAction: { id: "stop" } }]
                      : undefined,
                  autoCancel: prayerConfig.sound !== "azaan",
                  ongoing: prayerConfig.sound === "azaan",
                },
              },
              {
                type: TriggerType.TIMESTAMP,
                timestamp: triggerTs,
                alarmManager: { allowWhileIdle: true },
              }
            );
          } catch (singleErr) {
            console.error(`[Notifications] Failed to schedule ${notificationId}:`, singleErr);
          }
        }
      }
    } catch (error) {
      console.error("[Notifications] Error scheduling prayer notifications:", error);
    }
  })();

  try {
    await activeSchedulingPromise;
  } finally {
    activeSchedulingPromise = null;
  }
}

/**
 * Returns the exact upcoming scheduled prayer alarms sorted chronologically so the
 * user can inspect and verify every scheduled time inside Alarm Settings.
 */
export async function getScheduledPrayerAlarmsSummary(): Promise<ScheduledAlarmInfo[]> {
  try {
    const triggers = await notifee.getTriggerNotifications();
    const now = Date.now();
    const list: ScheduledAlarmInfo[] = [];

    for (const item of triggers) {
      const id = item.notification?.id || "";
      const data = item.notification?.data;
      if (!id.startsWith("prayer_") || !data) continue;

      const triggerTs =
        Number(data.triggerTimestamp) ||
        (item.trigger && "timestamp" in item.trigger ? Number((item.trigger as any).timestamp) : 0);

      if (triggerTs <= now) continue;

      list.push({
        id,
        prayerKey: (data.prayer as PrayerKey) || "fajr",
        prayerName: String(data.prayerName || "Prayer"),
        masjidName: String(data.masjidName || ""),
        prayerTimeFormatted: String(data.prayerTimeFormatted || ""),
        triggerTimestamp: triggerTs,
        offsetMinutes: Number(data.offsetMinutes) || 0,
        sound: (data.sound as AlarmSoundOption) || "azaan",
      });
    }

    return list.sort((a, b) => a.triggerTimestamp - b.triggerTimestamp);
  } catch (err) {
    console.warn("[Notifications] Failed to read scheduled alarms:", err);
    return [];
  }
}

export function setupForegroundPrayerWatcher(_getPrimaryMasjid: () => Masjid | null) {
  return () => {};
}

/**
 * Background Notifee event handler registered in index.js.
 * Only triggers audio on DELIVERED (never restarts on PRESS).
 */
export async function handleNotifeeBackgroundEvent(event: Event) {
  const { type, detail } = event;

  if (detail.pressAction?.id === "stop") {
    if (type === EventType.ACTION_PRESS || type === EventType.PRESS) {
      await stopPrayerAlarm();
      return;
    }
  }

  if (type === EventType.DELIVERED) {
    await handlePrayerAlarmDelivered(detail.notification);
  }
}

/**
 * Foreground Notifee event listeners.
 * Does NOT blindly replay old notifications on app launch.
 */
export function setupPrayerAlarmListeners() {
  notifee
    .getInitialNotification()
    .then((initialNotif) => {
      if (!initialNotif?.notification) return;
      const data = initialNotif.notification.data;
      if (data?.isPrayerAlarm === "true") {
        // Only handle if it's genuinely fresh (just fired within 2 minutes)
        void handlePrayerAlarmDelivered(initialNotif.notification);
      }
    })
    .catch(() => {});

  const unsubscribe = notifee.onForegroundEvent(async (event: Event) => {
    const { type, detail } = event;

    if (detail.pressAction?.id === "stop") {
      if (type === EventType.ACTION_PRESS || type === EventType.PRESS) {
        await stopPrayerAlarm();
        return;
      }
    }

    if (type === EventType.DELIVERED) {
      await handlePrayerAlarmDelivered(detail.notification);
    }
  });

  return unsubscribe;
}

export async function refreshPrimaryMasjidNotifications() {
  try {
    const primaryId = await getPrimaryMasjidId();
    if (!primaryId) return;
    const masjid = await getMasjidById(primaryId);
    if (masjid) {
      await schedulePrimaryMasjidNotifications(masjid);
    }
  } catch (error) {
    console.error("[Notifications] Failed to refresh primary masjid notifications:", error);
  }
}

export async function clearScheduledNotifications() {
  try {
    await cancelPrayerTriggerNotifications();
    await stopPrayerAlarm();
  } catch (error) {
    console.error("[Notifications] Failed to clear notifications:", error);
  }
}
