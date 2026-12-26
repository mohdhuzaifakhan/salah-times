import AsyncStorage from "@react-native-async-storage/async-storage";

export type PrayerKey = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export type AlarmSoundOption = "azaan" | "default" | "silent";

export type AlarmDurationOption = 15 | 30 | 45 | 60;

export interface PrayerAlarmConfig {
  enabled: boolean;
  offsetMinutes: number; // 0 = at prayer time, 5/10/15/20/30 = minutes before
  sound: AlarmSoundOption;
}

export interface AlarmSettings {
  globalEnabled: boolean;
  vibrate: boolean;
  alarmDurationSeconds: AlarmDurationOption;
  prayers: Record<PrayerKey, PrayerAlarmConfig>;
}

export const STORAGE_KEY = "@salah_times_alarm_settings_v1";

export const PRAYER_KEYS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export const PRAYER_DISPLAY_NAMES: Record<PrayerKey, string> = {
  fajr: "Fajr",
  dhuhr: "Dhuhr / Jummah",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
};

export const OFFSET_OPTIONS = [
  { label: "Exact Time", value: 0 },
  { label: "5m before", value: 5 },
  { label: "10m before", value: 10 },
  { label: "15m before", value: 15 },
  { label: "20m before", value: 20 },
  { label: "30m before", value: 30 },
];

export const DURATION_OPTIONS: { label: string; value: AlarmDurationOption }[] = [
  { label: "15s", value: 15 },
  { label: "30s", value: 30 },
  { label: "45s", value: 45 },
  { label: "60s", value: 60 },
];

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  globalEnabled: true,
  vibrate: true,
  alarmDurationSeconds: 30,
  prayers: {
    fajr: { enabled: true, offsetMinutes: 0, sound: "azaan" },
    dhuhr: { enabled: true, offsetMinutes: 0, sound: "azaan" },
    asr: { enabled: true, offsetMinutes: 0, sound: "azaan" },
    maghrib: { enabled: true, offsetMinutes: 0, sound: "azaan" },
    isha: { enabled: true, offsetMinutes: 0, sound: "azaan" },
  },
};

function sanitizeConfig(
  cfg: Partial<PrayerAlarmConfig> | undefined,
  fallback: PrayerAlarmConfig
): PrayerAlarmConfig {
  const validSounds: AlarmSoundOption[] = ["azaan", "default", "silent"];
  return {
    enabled: typeof cfg?.enabled === "boolean" ? cfg.enabled : fallback.enabled,
    offsetMinutes:
      typeof cfg?.offsetMinutes === "number" && cfg.offsetMinutes >= 0 && cfg.offsetMinutes <= 120
        ? Math.round(cfg.offsetMinutes)
        : fallback.offsetMinutes,
    sound: cfg?.sound && validSounds.includes(cfg.sound) ? cfg.sound : fallback.sound,
  };
}

/**
 * Loads current alarm settings from AsyncStorage with strict validation.
 */
export async function getAlarmSettings(): Promise<AlarmSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ALARM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AlarmSettings>;
    const validDurations: AlarmDurationOption[] = [15, 30, 45, 60];
    const duration =
      parsed.alarmDurationSeconds && validDurations.includes(parsed.alarmDurationSeconds)
        ? parsed.alarmDurationSeconds
        : DEFAULT_ALARM_SETTINGS.alarmDurationSeconds;

    return {
      globalEnabled: parsed.globalEnabled ?? DEFAULT_ALARM_SETTINGS.globalEnabled,
      vibrate: parsed.vibrate ?? DEFAULT_ALARM_SETTINGS.vibrate,
      alarmDurationSeconds: duration,
      prayers: {
        fajr: sanitizeConfig(parsed.prayers?.fajr, DEFAULT_ALARM_SETTINGS.prayers.fajr),
        dhuhr: sanitizeConfig(parsed.prayers?.dhuhr, DEFAULT_ALARM_SETTINGS.prayers.dhuhr),
        asr: sanitizeConfig(parsed.prayers?.asr, DEFAULT_ALARM_SETTINGS.prayers.asr),
        maghrib: sanitizeConfig(parsed.prayers?.maghrib, DEFAULT_ALARM_SETTINGS.prayers.maghrib),
        isha: sanitizeConfig(parsed.prayers?.isha, DEFAULT_ALARM_SETTINGS.prayers.isha),
      },
    };
  } catch (error) {
    console.error("[AlarmSettings] Error reading alarm settings:", error);
    return DEFAULT_ALARM_SETTINGS;
  }
}

/**
 * Saves alarm settings to AsyncStorage.
 */
export async function saveAlarmSettings(settings: AlarmSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error("[AlarmSettings] Error saving alarm settings:", error);
  }
}

/**
 * Updates settings for a specific prayer.
 */
export async function updatePrayerAlarmConfig(
  prayer: PrayerKey,
  patch: Partial<PrayerAlarmConfig>
): Promise<AlarmSettings> {
  const current = await getAlarmSettings();
  const updated: AlarmSettings = {
    ...current,
    prayers: {
      ...current.prayers,
      [prayer]: sanitizeConfig(
        { ...current.prayers[prayer], ...patch },
        DEFAULT_ALARM_SETTINGS.prayers[prayer]
      ),
    },
  };
  await saveAlarmSettings(updated);
  return updated;
}

/**
 * Updates global alarm settings.
 */
export async function updateGlobalAlarmSetting(
  patch: Partial<Omit<AlarmSettings, "prayers">>
): Promise<AlarmSettings> {
  const current = await getAlarmSettings();
  const updated: AlarmSettings = {
    ...current,
    ...patch,
  };
  await saveAlarmSettings(updated);
  return updated;
}
