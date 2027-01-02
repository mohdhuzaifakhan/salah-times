import React, { useEffect, useState, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Switch,
  ScrollView,
  StyleSheet,
  Platform,
  AppState,
  AppStateStatus,
} from "react-native";
import * as Haptics from "expo-haptics";
import * as IntentLauncher from "expo-intent-launcher";
import notifee from "@notifee/react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  BellRing,
  Smartphone,
  Play,
  AlertTriangle,
  Sunrise,
  Sun,
  CloudSun,
  Sunset,
  Moon,
  Clock,
  Volume2,
  VolumeX,
  X,
  RotateCw,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Trash2,
} from "lucide-react-native";
import {
  AlarmDurationOption,
  AlarmSettings,
  DEFAULT_ALARM_SETTINGS,
  DURATION_OPTIONS,
  getAlarmSettings,
  OFFSET_OPTIONS,
  PRAYER_DISPLAY_NAMES,
  PRAYER_KEYS,
  PrayerKey,
  updateGlobalAlarmSetting,
  updatePrayerAlarmConfig,
} from "@/lib/alarm-settings";
import {
  AlarmPermissionStatus,
  clearScheduledNotifications,
  getAlarmPermissionStatus,
  getScheduledPrayerAlarmsSummary,
  refreshPrimaryMasjidNotifications,
  ScheduledAlarmInfo,
  triggerPrayerAlarm,
} from "@/lib/notifications";
import { showCustomAlert } from "@/lib/custom-alert";

const HD = {
  tealDeep: "#093A2B",
  tealRich: "#0B4635",
  tealPrimary: "#0F523E",
  tealBright: "#186B52",
  tealSoft: "#E8F1EC",
  tealBorder: "#CEE0D6",
  goldDeep: "#8C7232",
  gold: "#C49B45",
  goldBright: "#DFC078",
  goldSoft: "#F5EFE0",
  goldBorder: "#E5D8B8",
  emerald: "#0F523E",
  emeraldSoft: "#E8F1EC",
  emeraldBorder: "#CEE0D6",
  amber: "#B88628",
  amberSoft: "#F5EFE0",
  amberBorder: "#E5D8B8",
  danger: "#B9382C",
  dangerSoft: "#FBECEB",
  dangerBorder: "#F2CCC8",
  ink: "#1A221E",
  inkMuted: "#5F6660",
  inkSubtle: "#8C8F85",
  surface: "#FFFFFF",
  canvas: "#F6F2E9",
  cardBorder: "rgba(15, 82, 62, 0.10)",
};

interface Props {
  visible: boolean;
  onClose: () => void;
  primaryMasjidName?: string;
}

function formatAlarmTimestamp(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow = d.toDateString() === tomorrow.toDateString();

  const dayLabel = isToday
    ? "Today"
    : isTomorrow
    ? "Tomorrow"
    : d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
  const timeLabel = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${dayLabel}, ${timeLabel}`;
}

export const PrayerAlarmSettingsModal: React.FC<Props> = ({
  visible,
  onClose,
  primaryMasjidName,
}) => {
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<AlarmSettings>(DEFAULT_ALARM_SETTINGS);
  const [perms, setPerms] = useState<AlarmPermissionStatus>({
    notificationsGranted: true,
    exactAlarmGranted: true,
  });
  const [scheduledAlarms, setScheduledAlarms] = useState<ScheduledAlarmInfo[]>([]);
  const [showAllScheduled, setShowAllScheduled] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [data, permStatus, upcoming] = await Promise.all([
        getAlarmSettings(),
        getAlarmPermissionStatus(),
        getScheduledPrayerAlarmsSummary(),
      ]);
      setSettings(data);
      setPerms(permStatus);
      setScheduledAlarms(upcoming);
    } catch {
      // ignore
    }
  }, []);

  const syncAndReload = useCallback(async () => {
    setSyncing(true);
    try {
      await refreshPrimaryMasjidNotifications();
      const upcoming = await getScheduledPrayerAlarmsSummary();
      setScheduledAlarms(upcoming);
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    void loadAll();
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active") {
        void loadAll();
      }
    });
    return () => sub.remove();
  }, [visible, loadAll]);

  const handleToggleGlobal = async (val: boolean) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updated = await updateGlobalAlarmSetting({ globalEnabled: val });
    setSettings(updated);
    await syncAndReload();
  };

  const handleToggleVibrate = async (val: boolean) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updated = await updateGlobalAlarmSetting({ vibrate: val });
    setSettings(updated);
    await syncAndReload();
  };

  const handleSelectDuration = async (duration: AlarmDurationOption) => {
    void Haptics.selectionAsync();
    const updated = await updateGlobalAlarmSetting({ alarmDurationSeconds: duration });
    setSettings(updated);
  };

  const handleTogglePrayer = async (prayer: PrayerKey, val: boolean) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updated = await updatePrayerAlarmConfig(prayer, { enabled: val });
    setSettings(updated);
    await syncAndReload();
  };

  const handleSelectOffset = async (prayer: PrayerKey, offsetMinutes: number) => {
    void Haptics.selectionAsync();
    const updated = await updatePrayerAlarmConfig(prayer, { offsetMinutes });
    setSettings(updated);
    await syncAndReload();
  };

  const handleSelectSound = async (
    prayer: PrayerKey,
    sound: "azaan" | "default" | "silent"
  ) => {
    void Haptics.selectionAsync();
    const updated = await updatePrayerAlarmConfig(prayer, { sound });
    setSettings(updated);
    await syncAndReload();
  };

  const handleGrantNotifications = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await notifee.requestPermission();
      const updated = await getAlarmPermissionStatus();
      setPerms(updated);
      if (updated.notificationsGranted) {
        await syncAndReload();
        return;
      }
    } catch {
      // ignore
    }
    if (Platform.OS === "android") {
      try {
        await IntentLauncher.startActivityAsync(
          IntentLauncher.ActivityAction.APP_NOTIFICATION_SETTINGS,
          { extra: { "android.provider.extra.APP_PACKAGE": "com.huzaifa.salahtimes" } }
        );
      } catch {
        // ignore
      }
    }
  };

  const handleGrantExactAlarm = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (Platform.OS === "android") {
      try {
        await notifee.openAlarmPermissionSettings();
      } catch {
        // ignore
      }
    }
  };

  const handleOpenBatterySettings = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (Platform.OS === "android") {
      try {
        await notifee.openBatteryOptimizationSettings();
      } catch {
        // ignore
      }
    }
  };

  const handleClearAllAlarms = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await clearScheduledNotifications();
    const updated = await updateGlobalAlarmSetting({ globalEnabled: false });
    setSettings(updated);
    setScheduledAlarms([]);
    showCustomAlert("Alarms Cleared", "All scheduled prayer alarms have been turned off and canceled.");
  };

  const handleTestAzaan = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    void triggerPrayerAlarm(
      "Test Prayer",
      primaryMasjidName || "Primary Masjid",
      0,
      settings.alarmDurationSeconds
    );
  };

  const getPrayerIcon = (key: PrayerKey, color: string) => {
    switch (key) {
      case "fajr":
        return <Sunrise size={19} color={color} />;
      case "dhuhr":
        return <Sun size={19} color={color} />;
      case "asr":
        return <CloudSun size={19} color={color} />;
      case "maghrib":
        return <Sunset size={19} color={color} />;
      case "isha":
        return <Moon size={19} color={color} />;
    }
  };

  if (!visible) return null;

  const nextAlarm = scheduledAlarms[0];
  const visibleUpcoming = showAllScheduled ? scheduledAlarms.slice(0, 15) : scheduledAlarms.slice(0, 3);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Platform.OS === "android" ? insets.top : 0 }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.headerIconWrap}>
              <Bell size={19} color={HD.tealPrimary} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Namaz Alarm Settings</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {primaryMasjidName ? `Synced to ${primaryMasjidName}` : "Set a Primary Masjid for exact times"}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <X size={19} color={HD.inkMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Next Scheduled Alarm Summary */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryTopRow}>
              <View style={styles.summaryBadge}>
                <CheckCircle2 size={13} color={nextAlarm ? HD.emerald : HD.inkSubtle} />
                <Text style={[styles.summaryBadgeText, nextAlarm && { color: HD.emerald }]}>
                  {nextAlarm ? `${scheduledAlarms.length} alarms active` : "No active alarms"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => void syncAndReload()}
                disabled={syncing}
                style={styles.syncBtn}
              >
                <RotateCw size={13} color={HD.tealPrimary} />
                <Text style={styles.syncBtnText}>{syncing ? "Syncing..." : "Sync Now"}</Text>
              </TouchableOpacity>
            </View>

            {nextAlarm ? (
              <View style={styles.nextAlarmRow}>
                <Text style={styles.nextAlarmTitle}>
                  Next: {nextAlarm.prayerName}
                </Text>
                <Text style={styles.nextAlarmTime}>
                  {formatAlarmTimestamp(nextAlarm.triggerTimestamp)}
                  {nextAlarm.offsetMinutes > 0 ? ` (${nextAlarm.offsetMinutes}m early)` : " (Exact)"}
                </Text>
              </View>
            ) : (
              <Text style={styles.nextAlarmEmpty}>
                Enable Master Alarms and select a Primary Masjid to schedule exact prayer alerts.
              </Text>
            )}

            {visibleUpcoming.length > 0 && (
              <View style={styles.upcomingList}>
                {visibleUpcoming.map((alarm) => (
                  <View key={alarm.id} style={styles.upcomingRow}>
                    <Text style={styles.upcomingPrayer}>{alarm.prayerName}</Text>
                    <Text style={styles.upcomingMeta}>
                      {formatAlarmTimestamp(alarm.triggerTimestamp)} • {alarm.sound.toUpperCase()}
                    </Text>
                  </View>
                ))}
                {scheduledAlarms.length > 3 && (
                  <TouchableOpacity
                    onPress={() => setShowAllScheduled((prev) => !prev)}
                    style={styles.expandBtn}
                  >
                    <Text style={styles.expandBtnText}>
                      {showAllScheduled
                        ? "Show fewer"
                        : `View all ${Math.min(scheduledAlarms.length, 15)} upcoming`}
                    </Text>
                    {showAllScheduled ? (
                      <ChevronUp size={14} color={HD.tealPrimary} />
                    ) : (
                      <ChevronDown size={14} color={HD.tealPrimary} />
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* Permission Checks (Android) */}
          {Platform.OS === "android" && (!perms.notificationsGranted || !perms.exactAlarmGranted) && (
            <View style={styles.warningCard}>
              <View style={styles.warningHeader}>
                <AlertTriangle size={18} color={HD.amber} />
                <Text style={styles.warningTitle}>Action Required for Exact Timing</Text>
              </View>

              {!perms.notificationsGranted && (
                <View style={styles.permRow}>
                  <Text style={styles.permText}>Notifications permission is disabled.</Text>
                  <TouchableOpacity style={styles.permBtn} onPress={handleGrantNotifications}>
                    <Text style={styles.permBtnText}>Allow</Text>
                  </TouchableOpacity>
                </View>
              )}

              {!perms.exactAlarmGranted && (
                <View style={styles.permRow}>
                  <Text style={styles.permText}>
                    Exact Alarms permission is disabled (causes delayed ringing).
                  </Text>
                  <TouchableOpacity style={styles.permBtn} onPress={handleGrantExactAlarm}>
                    <Text style={styles.permBtnText}>Enable</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Master Controls Card */}
          <View style={styles.card}>
            <View style={styles.cardRow}>
              <View style={styles.cardRowLeft}>
                <View style={styles.iconCircle}>
                  <BellRing size={18} color={HD.tealPrimary} />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.cardRowTitle}>Master Prayer Alarms</Text>
                  <Text style={styles.cardRowSubtitle}>
                    Turns all 5 daily Namaz alarms on or off
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.globalEnabled}
                onValueChange={handleToggleGlobal}
                trackColor={{ false: "#D1DDD9", true: HD.tealPrimary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.cardRow}>
              <View style={styles.cardRowLeft}>
                <View style={styles.iconCircle}>
                  <Smartphone size={18} color={HD.tealPrimary} />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.cardRowTitle}>Vibration</Text>
                  <Text style={styles.cardRowSubtitle}>Vibrate when Azaan or bell rings</Text>
                </View>
              </View>
              <Switch
                value={settings.vibrate}
                onValueChange={handleToggleVibrate}
                trackColor={{ false: "#D1DDD9", true: HD.tealPrimary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.divider} />

            {/* Alarm Duration Picker */}
            <Text style={styles.subLabel}>Azaan Auto-Stop Duration</Text>
            <View style={styles.durationRow}>
              {DURATION_OPTIONS.map((opt) => {
                const active = settings.alarmDurationSeconds === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.durationBtn, active && styles.durationBtnActive]}
                    onPress={() => void handleSelectDuration(opt.value)}
                  >
                    <Text style={[styles.durationText, active && styles.durationTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={styles.testButton}
                onPress={handleTestAzaan}
                activeOpacity={0.85}
              >
                <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                <Text style={styles.testButtonText}>Test Alarm</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.clearButton}
                onPress={() => void handleClearAllAlarms()}
                activeOpacity={0.85}
              >
                <Trash2 size={16} color={HD.danger} />
                <Text style={styles.clearButtonText}>Clear All</Text>
              </TouchableOpacity>
            </View>

            {Platform.OS === "android" && (
              <TouchableOpacity
                style={styles.batteryBtn}
                onPress={handleOpenBatterySettings}
                activeOpacity={0.85}
              >
                <Smartphone size={15} color={HD.tealRich} />
                <Text style={styles.batteryBtnText}>Allow Unrestricted Battery Usage</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Per-Prayer Settings */}
          <Text style={styles.sectionHeading}>INDIVIDUAL PRAYER ALARMS</Text>

          {PRAYER_KEYS.map((prayerKey) => {
            const config = settings.prayers[prayerKey];
            const isEnabled = settings.globalEnabled && config.enabled;

            return (
              <View
                key={prayerKey}
                style={[styles.prayerCard, !isEnabled && styles.prayerCardDisabled]}
              >
                <View style={styles.prayerHeader}>
                  <View style={styles.prayerTitleWrap}>
                    <View
                      style={[
                        styles.prayerIconCircle,
                        isEnabled && styles.prayerIconCircleActive,
                      ]}
                    >
                      {getPrayerIcon(prayerKey, isEnabled ? HD.tealPrimary : HD.inkSubtle)}
                    </View>
                    <View>
                      <Text style={[styles.prayerName, !isEnabled && styles.textDisabled]}>
                        {PRAYER_DISPLAY_NAMES[prayerKey]}
                      </Text>
                      <Text style={styles.prayerMeta}>
                        {!isEnabled
                          ? "Off"
                          : `${config.offsetMinutes === 0 ? "At exact time" : `${config.offsetMinutes}m before`} • ${config.sound === "azaan" ? "Azaan" : config.sound === "default" ? "Bell" : "Silent"}`}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={config.enabled}
                    disabled={!settings.globalEnabled}
                    onValueChange={(val) => void handleTogglePrayer(prayerKey, val)}
                    trackColor={{ false: "#D1DDD9", true: HD.tealPrimary }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                {isEnabled && (
                  <View style={styles.prayerBody}>
                    <View style={styles.labelRow}>
                      <Clock size={13} color={HD.inkMuted} style={{ marginRight: 5 }} />
                      <Text style={styles.label}>Trigger Timing</Text>
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={styles.pillsScroll}
                    >
                      {OFFSET_OPTIONS.map((opt) => {
                        const isSelected = config.offsetMinutes === opt.value;
                        return (
                          <TouchableOpacity
                            key={opt.value}
                            style={[styles.pill, isSelected && styles.pillActive]}
                            onPress={() => void handleSelectOffset(prayerKey, opt.value)}
                          >
                            <Text style={[styles.pillText, isSelected && styles.pillTextActive]}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    <View style={[styles.labelRow, { marginTop: 12 }]}>
                      <Volume2 size={13} color={HD.inkMuted} style={{ marginRight: 5 }} />
                      <Text style={styles.label}>Sound Mode</Text>
                    </View>

                    <View style={styles.soundRow}>
                      {[
                        {
                          label: "Azaan",
                          value: "azaan" as const,
                          icon: (
                            <Volume2
                              size={14}
                              color={config.sound === "azaan" ? "#FFFFFF" : HD.tealPrimary}
                            />
                          ),
                        },
                        {
                          label: "Bell",
                          value: "default" as const,
                          icon: (
                            <Bell
                              size={14}
                              color={config.sound === "default" ? "#FFFFFF" : HD.tealPrimary}
                            />
                          ),
                        },
                        {
                          label: "Silent",
                          value: "silent" as const,
                          icon: (
                            <VolumeX
                              size={14}
                              color={config.sound === "silent" ? "#FFFFFF" : HD.inkMuted}
                            />
                          ),
                        },
                      ].map((snd) => {
                        const isSelected = config.sound === snd.value;
                        return (
                          <TouchableOpacity
                            key={snd.value}
                            style={[styles.soundBtn, isSelected && styles.soundBtnActive]}
                            onPress={() => void handleSelectSound(prayerKey, snd.value)}
                          >
                            {snd.icon}
                            <Text
                              style={[
                                styles.soundBtnText,
                                isSelected && styles.soundBtnTextActive,
                              ]}
                            >
                              {snd.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HD.canvas,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: Platform.OS === "ios" ? 18 : 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: HD.cardBorder,
    backgroundColor: HD.surface,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    flex: 1,
    paddingRight: 10,
  },
  headerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 17,
    color: HD.ink,
  },
  headerSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: HD.inkSubtle,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    justifyContent: "center",
    alignItems: "center",
  },
  scroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  summaryCard: {
    backgroundColor: HD.surface,
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: HD.tealBorder,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  summaryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: HD.emeraldSoft,
    borderWidth: 1,
    borderColor: HD.emeraldBorder,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  summaryBadgeText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: HD.inkMuted,
  },
  syncBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  syncBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: HD.tealPrimary,
  },
  nextAlarmRow: {
    marginBottom: 6,
  },
  nextAlarmTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: HD.ink,
  },
  nextAlarmTime: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12.5,
    color: HD.tealPrimary,
    marginTop: 1,
  },
  nextAlarmEmpty: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkMuted,
    lineHeight: 18,
  },
  upcomingList: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#EEF3F1",
    gap: 5,
  },
  upcomingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  upcomingPrayer: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.ink,
  },
  upcomingMeta: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: HD.inkSubtle,
  },
  expandBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingTop: 6,
  },
  expandBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: HD.tealPrimary,
  },
  warningCard: {
    backgroundColor: HD.amberSoft,
    borderColor: HD.amberBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  warningHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  warningTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 13.5,
    color: "#92400E",
  },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  permText: {
    flex: 1,
    fontFamily: "Poppins_400Regular",
    fontSize: 11.8,
    color: "#78350F",
    lineHeight: 16,
  },
  permBtn: {
    backgroundColor: HD.amber,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  permBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: "#FFFFFF",
  },
  card: {
    backgroundColor: HD.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  cardRowTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14.5,
    color: HD.ink,
  },
  cardRowSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: HD.inkSubtle,
  },
  divider: {
    height: 1,
    backgroundColor: "#EEF3F1",
    marginVertical: 13,
  },
  subLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.inkMuted,
    marginBottom: 8,
  },
  durationRow: {
    flexDirection: "row",
    gap: 8,
  },
  durationBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
  },
  durationBtnActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  durationText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: HD.inkMuted,
  },
  durationTextActive: {
    color: "#FFFFFF",
  },
  actionBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  testButton: {
    flex: 1.4,
    backgroundColor: HD.tealPrimary,
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  testButtonText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  clearButton: {
    flex: 1,
    backgroundColor: HD.dangerSoft,
    borderWidth: 1,
    borderColor: HD.dangerBorder,
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  clearButtonText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13,
    color: HD.danger,
  },
  batteryBtn: {
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  batteryBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: HD.tealRich,
  },
  sectionHeading: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11.5,
    color: HD.tealPrimary,
    letterSpacing: 0.7,
    marginBottom: 10,
    marginLeft: 4,
  },
  prayerCard: {
    backgroundColor: HD.surface,
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  prayerCardDisabled: {
    opacity: 0.65,
  },
  prayerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  prayerTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    flex: 1,
    paddingRight: 8,
  },
  prayerIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  prayerIconCircleActive: {
    backgroundColor: HD.tealSoft,
    borderColor: HD.tealBorder,
  },
  prayerName: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 15,
    color: HD.ink,
  },
  prayerMeta: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: HD.inkSubtle,
  },
  textDisabled: {
    color: HD.inkSubtle,
  },
  prayerBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#EEF3F1",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  label: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.inkMuted,
  },
  pillsScroll: {
    flexDirection: "row",
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: HD.canvas,
    marginRight: 8,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  pillActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  pillText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: HD.inkMuted,
  },
  pillTextActive: {
    fontFamily: "Poppins_600SemiBold",
    color: "#FFFFFF",
  },
  soundRow: {
    flexDirection: "row",
    gap: 8,
  },
  soundBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: HD.canvas,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  soundBtnActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  soundBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.inkMuted,
  },
  soundBtnTextActive: {
    color: "#FFFFFF",
  },
});
