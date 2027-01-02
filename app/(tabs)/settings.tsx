import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Share,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import moment from "moment-hijri";
import type { Moment } from "moment";

import Colors from "@/constants/colors";
import { showCustomAlert } from "@/lib/custom-alert";
import { useLocation } from "@/lib/location-context";
import { usePrimaryMasjid } from "@/lib/primary-masjid-context";
import { useLanguage } from "@/lib/language-context";
import { useAuth } from "@/lib/auth-context";
import {
  CURRENT_VERSION,
  fetchAppUpdateConfig,
  compareVersions,
  AppUpdateConfig,
  DEFAULT_UPDATE_CONFIG,
} from "@/lib/updates";
import AppUpdateModal from "@/components/AppUpdateModal";
import { AboutUsModal } from "@/components/AboutUsModal";
import { PrayerAlarmSettingsModal } from "@/components/PrayerAlarmSettingsModal";
import {
  loadUserMonthlyActivity,
  UserMonthlyActivity,
} from "@/lib/user-activity";

type SettingsTab = "activity" | "settings";
type ActivitySubFilter = "all" | "tasbih" | "quran" | "duas" | "fasting";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { selectedCity, selectedState, openLocationModal } = useLocation();
  const { primaryMasjid, openSelectModal } = usePrimaryMasjid();
  const { language, setLanguage, t } = useLanguage();
  const { admin, logout } = useAuth();

  const handleAdminLogout = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showCustomAlert(t("logout"), "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: t("logout"),
        style: "destructive",
        onPress: () => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          void logout();
        },
      },
    ]);
  };

  // Active top tab
  const [activeTab, setActiveTab] = useState<SettingsTab>("activity");

  // Selected month for activity tracking
  const [selectedMonth, setSelectedMonth] = useState<Moment>(moment());
  const [activity, setActivity] = useState<UserMonthlyActivity | null>(null);
  const [isLoadingActivity, setIsLoadingActivity] = useState(true);

  // Sub-filter inside Monthly Activity
  const [activitySubFilter, setActivitySubFilter] = useState<ActivitySubFilter>("all");

  // Modals
  const [alarmModalVisible, setAlarmModalVisible] = useState(false);
  const [aboutModalVisible, setAboutModalVisible] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [updateConfig, setUpdateConfig] = useState<AppUpdateConfig>(DEFAULT_UPDATE_CONFIG);
  const [isUpdateForced, setIsUpdateForced] = useState(false);

  const handleCheckForUpdates = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCheckingUpdate(true);
    try {
      const config = await fetchAppUpdateConfig(true);
      setUpdateConfig(config);

      const hasUpdate = config.enabled && compareVersions(CURRENT_VERSION, config.latestVersion) < 0;
      const forced = config.enabled && compareVersions(CURRENT_VERSION, config.minVersion) < 0;

      if (hasUpdate) {
        setIsUpdateForced(forced);
        setUpdateModalVisible(true);
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showCustomAlert(
          "You're Up to Date! 🎉",
          `Salah Times v${CURRENT_VERSION} is the latest version available.`
        );
      }
    } catch (err) {
      console.error("Failed to check for updates:", err);
      showCustomAlert("Update Check", "Unable to connect to the update server. Please check your internet connection.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  // Load activity for the selected month
  const fetchActivity = useCallback(async () => {
    setIsLoadingActivity(true);
    try {
      const data = await loadUserMonthlyActivity(selectedMonth);
      setActivity(data);
    } catch (err) {
      console.error("Error fetching user activity:", err);
    } finally {
      setIsLoadingActivity(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  // Month navigation
  const handlePrevMonth = () => {
    void Haptics.selectionAsync();
    setSelectedMonth((prev: Moment) => prev.clone().subtract(1, "month"));
  };

  const handleNextMonth = () => {
    void Haptics.selectionAsync();
    setSelectedMonth((prev: Moment) => prev.clone().add(1, "month"));
  };

  const handleGoToThisMonth = () => {
    void Haptics.selectionAsync();
    setSelectedMonth(moment());
  };

  // Share Monthly Summary
  const handleShareSummary = async () => {
    if (!activity) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const message = `🌟 My Islamic Monthly Spiritual Activity (${activity.monthName}):\n\n` +
        `📿 Tasbih / Dhikr: ${(activity.tasbih?.monthTotal || 0).toLocaleString()} recited this month (${(activity.tasbih?.totalLifetime || 0).toLocaleString()} lifetime)\n` +
        `📖 Quran Progress: ${activity.quran?.completionPercentage || 0}% (Page ${activity.quran?.lastReadPage || 1} / 604 • ${activity.quran?.monthPagesRead || 0} pages read)\n` +
        `🤲 Duas Recited: ${activity.duas?.monthRecitations || 0} recitations (${activity.duas?.totalSaved || 0} bookmarked)\n` +
        `🌙 Fasts Logged: ${activity.fasting?.monthFastsCount || 0} days this month (${activity.fasting?.currentStreak || 0}d streak)\n` +
        `✨ Daily Amal Completed: ${activity.amal?.monthlyEstimatedCompletions || 0} deeds done\n\n` +
        `Tracked privately on device via Salah Times.`;

      await Share.share({
        message,
        title: `Spiritual Summary - ${activity.monthName}`,
      });
    } catch (e) {
      console.error("Error sharing summary:", e);
    }
  };

  const handleOfflineDownload = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showCustomAlert(
      "Download for Offline Use",
      "All Quran texts, Islamic Duas, and current Masjid timetables are cached on your device for seamless offline use."
    );
  };

  const handlePrivacyData = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showCustomAlert(
      "Privacy & Offline Cache",
      "All your activity results (Tasbih counts, Quran reading progress, saved Duas, and Fasting logs) are saved 100% privately on your device's local storage and are never uploaded to any external analytics server."
    );
  };

  const locationSub = selectedCity
    ? selectedCity.includes(",")
      ? selectedCity
      : `${selectedCity}, ${selectedState || "UP"}`
    : "Rampur, UP";

  const isSelectedThisMonth = selectedMonth.isSame(moment(), "month");

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={Colors.background} />

      {/* Screen Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {activeTab === "activity" ? "Activity & Analytics" : t("settings")}
        </Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Top Segmented Tab Switcher */}
      <View style={styles.tabSwitchContainer}>
        <TouchableOpacity
          style={[
            styles.tabSwitchBtn,
            activeTab === "activity" && styles.tabSwitchBtnActive,
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            setActiveTab("activity");
          }}
        >
          <Ionicons
            name="analytics-outline"
            size={16}
            color={activeTab === "activity" ? Colors.primary : Colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.tabSwitchText,
              activeTab === "activity" && styles.tabSwitchTextActive,
            ]}
          >
            {t("monthly_activity")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabSwitchBtn,
            activeTab === "settings" && styles.tabSwitchBtnActive,
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            setActiveTab("settings");
          }}
        >
          <Ionicons
            name="settings-outline"
            size={16}
            color={activeTab === "settings" ? Colors.primary : Colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.tabSwitchText,
              activeTab === "settings" && styles.tabSwitchTextActive,
            ]}
          >
            {t("app_settings")}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 100 },
        ]}
      >
        {activeTab === "activity" ? (
          /* ============================================================== */
          /*                       MONTHLY ACTIVITY TAB                     */
          /* ============================================================== */
          <>
            {/* Month Switcher Row */}
            <View style={styles.monthHeaderRow}>
              <View style={styles.monthNavGroup}>
                <TouchableOpacity onPress={handlePrevMonth} style={styles.monthNavBtn}>
                  <Ionicons name="chevron-back" size={20} color={Colors.primary} />
                </TouchableOpacity>
                <Text style={styles.monthHeaderText}>{selectedMonth.format("MMMM YYYY")}</Text>
                <TouchableOpacity onPress={handleNextMonth} style={styles.monthNavBtn}>
                  <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
                </TouchableOpacity>
              </View>

              {!isSelectedThisMonth && (
                <TouchableOpacity
                  style={styles.thisMonthPill}
                  onPress={handleGoToThisMonth}
                >
                  <Text style={styles.thisMonthPillText}>Today</Text>
                </TouchableOpacity>
              )}
            </View>

            {isLoadingActivity ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.loadingText}>Loading your summary...</Text>
              </View>
            ) : activity ? (
              <>
                {/* 4 Simple Quick-Tap Summary Cards */}
                <View style={styles.scorecardsGrid}>
                  <TouchableOpacity
                    style={styles.scorecardItem}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/tasbih");
                    }}
                  >
                    <View style={[styles.scorecardIconWrap, { backgroundColor: Colors.primarySoft }]}>
                      <Ionicons name="finger-print" size={19} color={Colors.primary} />
                    </View>
                    <Text style={styles.scorecardNumber}>
                      {(activity.tasbih?.monthTotal || 0).toLocaleString()}
                    </Text>
                    <Text style={styles.scorecardLabel}>Tasbih</Text>
                    <Text style={styles.scorecardSub}>Tap to open</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.scorecardItem}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/(tabs)/quran");
                    }}
                  >
                    <View style={[styles.scorecardIconWrap, { backgroundColor: Colors.primarySoft }]}>
                      <Ionicons name="book-outline" size={19} color={Colors.primary} />
                    </View>
                    <Text style={styles.scorecardNumber}>
                      {activity.quran.completionPercentage}%
                    </Text>
                    <Text style={styles.scorecardLabel}>Quran</Text>
                    <Text style={styles.scorecardSub}>
                      Page {activity.quran.lastReadPage || 1} of 604
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.scorecardItem}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/duas");
                    }}
                  >
                    <View style={[styles.scorecardIconWrap, { backgroundColor: Colors.primarySoft }]}>
                      <Ionicons name="heart-outline" size={19} color={Colors.primary} />
                    </View>
                    <Text style={styles.scorecardNumber}>
                      {activity.duas.monthRecitations > 0
                        ? activity.duas.monthRecitations
                        : activity.duas.totalSaved}
                    </Text>
                    <Text style={styles.scorecardLabel}>Duas</Text>
                    <Text style={styles.scorecardSub}>
                      {activity.duas.totalSaved} saved
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.scorecardItem}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/fasting");
                    }}
                  >
                    <View style={[styles.scorecardIconWrap, { backgroundColor: Colors.primarySoft }]}>
                      <Ionicons name="moon-outline" size={19} color={Colors.primary} />
                    </View>
                    <Text style={styles.scorecardNumber}>
                      {activity.fasting.monthFastsCount}
                    </Text>
                    <Text style={styles.scorecardLabel}>Fasts</Text>
                    <Text style={styles.scorecardSub}>
                      {activity.fasting.currentStreak > 0
                        ? `${activity.fasting.currentStreak} day streak`
                        : "Kept this month"}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Single Clean Summary Card */}
                <Text style={styles.sectionHeaderLabel}>MONTH SUMMARY</Text>
                <View style={styles.settingsListCard}>
                  <View style={styles.summaryProgressRow}>
                    <View style={styles.summaryProgressTop}>
                      <Text style={styles.rowTitle}>Quran Progress</Text>
                      <Text style={styles.summaryValueText}>
                        {activity.quran.monthPagesRead} pages this month
                      </Text>
                    </View>
                    <View style={styles.dhikrProgressBarBg}>
                      <View
                        style={[
                          styles.dhikrProgressBarFill,
                          { width: `${Math.min(100, activity.quran.completionPercentage)}%` },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.settingRow}>
                    <View style={styles.iconCircle}>
                      <Ionicons name="sparkles-outline" size={18} color={Colors.primary} />
                    </View>
                    <View style={styles.rowTextCol}>
                      <Text style={styles.rowTitle}>Daily Amal</Text>
                      <Text style={styles.rowSubtitle}>
                        {activity.amal.todayCompletedCount} of 14 completed today
                      </Text>
                    </View>
                    <View style={styles.valuePill}>
                      <Text style={styles.valuePillText}>
                        {activity.amal.monthlyEstimatedCompletions} total
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                    <View style={styles.iconCircle}>
                      <Ionicons name="repeat-outline" size={18} color={Colors.primary} />
                    </View>
                    <View style={styles.rowTextCol}>
                      <Text style={styles.rowTitle}>Lifetime Dhikr</Text>
                      <Text style={styles.rowSubtitle}>All Tasbih counts combined</Text>
                    </View>
                    <View style={styles.valuePill}>
                      <Text style={styles.valuePillText}>
                        {(activity.tasbih?.totalLifetime || 0).toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Share Summary Button */}
                <TouchableOpacity
                  style={styles.shareSummaryBtn}
                  activeOpacity={0.85}
                  onPress={handleShareSummary}
                >
                  <Ionicons name="share-social-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.shareSummaryBtnText}>Share Monthly Summary</Text>
                </TouchableOpacity>

                <Text style={styles.versionFooter}>
                  Saved privately on your phone.
                </Text>
              </>
            ) : null}
          </>
        ) : (
          /* ============================================================== */
          /*                       APP SETTINGS TAB                         */
          /* ============================================================== */
          <>
            {/* Hero Jamaat / Primary Masjid Banner (Matches Reference Style) */}
            <TouchableOpacity
              style={styles.heroBannerCard}
              activeOpacity={0.9}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                openSelectModal();
              }}
            >
              <View style={styles.heroBannerIconWrap}>
                <Ionicons name="business-outline" size={22} color={Colors.accentLight} />
              </View>
              <View style={styles.heroBannerTextCol}>
                <Text style={styles.heroBannerKicker}>{t("my_jamaat_times")}</Text>
                <Text style={styles.heroBannerTitle} numberOfLines={1}>
                  {primaryMasjid?.name || t("not_set_yet")}
                </Text>
              </View>
              <View style={styles.heroBannerEditRow}>
                <View style={styles.heroBannerEditPill}>
                  <Text style={styles.heroBannerEditText}>
                    {primaryMasjid ? t("change") : t("edit")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.85)" />
              </View>
            </TouchableOpacity>

            {/* Section: Preferences */}
            <Text style={styles.sectionHeaderLabel}>{t("preferences")}</Text>
            <View style={styles.settingsListCard}>
              {/* 0. Language Selector (Single App-Wide Option: English / Urdu) */}
              <View style={styles.settingRowColumn}>
                <View style={styles.settingRowInnerTop}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="globe-outline" size={19} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextCol}>
                    <Text style={styles.rowTitle}>{t("language")}</Text>
                    <Text style={styles.rowSubtitle}>{t("app_language_desc")}</Text>
                  </View>
                </View>
                <View style={styles.langSegmentTrack}>
                  <TouchableOpacity
                    style={[
                      styles.langSegmentBtn,
                      language === "en" && styles.langSegmentBtnActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      void setLanguage("en");
                    }}
                  >
                    <Text
                      style={[
                        styles.langSegmentText,
                        language === "en" && styles.langSegmentTextActive,
                      ]}
                    >
                      English
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.langSegmentBtn,
                      language === "ur" && styles.langSegmentBtnActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      void setLanguage("ur");
                    }}
                  >
                    <Text
                      style={[
                        styles.langSegmentText,
                        language === "ur" && styles.langSegmentTextActive,
                      ]}
                    >
                      اردو (Urdu)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 1. Location */}
              <TouchableOpacity
                style={styles.settingRow}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  openLocationModal();
                }}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="location-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("location")}</Text>
                  <Text style={styles.rowSubtitle}>{t("times_and_masjids_near_you")}</Text>
                </View>
                <View style={styles.valuePill}>
                  <Text style={styles.valuePillText} numberOfLines={1}>
                    {locationSub}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              {/* 2. Notifications & Alarms */}
              <TouchableOpacity
                style={[styles.settingRow, { borderBottomWidth: 0 }]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setAlarmModalVisible(true);
                }}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="notifications-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("notifications_alarms")}</Text>
                  <Text style={styles.rowSubtitle}>{t("azan_reminders_updates")}</Text>
                </View>
                <View style={styles.outlineActionBtn}>
                  <Text style={styles.outlineActionBtnText}>{t("manage")}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Section: Data & Privacy */}
            <Text style={styles.sectionHeaderLabelGold}>{t("data_offline")}</Text>
            <View style={styles.settingsListCard}>
              {/* 3. Download for Offline Use */}
              <TouchableOpacity
                style={styles.settingRow}
                onPress={handleOfflineDownload}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="cloud-download-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("offline_download")}</Text>
                  <Text style={styles.rowSubtitle}>{t("quran_duas_prayer_times")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              {/* 4. Privacy & Data */}
              <TouchableOpacity
                style={[styles.settingRow, { borderBottomWidth: 0 }]}
                onPress={handlePrivacyData}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="lock-closed-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("privacy_data")}</Text>
                  <Text style={styles.rowSubtitle}>{t("on_device_storage")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Section: App Info */}
            <Text style={styles.sectionHeaderLabel}>{t("app_label")}</Text>
            <View style={styles.settingsListCard}>
              {/* Check for Updates */}
              <TouchableOpacity
                style={styles.settingRow}
                onPress={handleCheckForUpdates}
                disabled={checkingUpdate}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="refresh-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("check_updates")}</Text>
                  <Text style={styles.rowSubtitle}>
                    {checkingUpdate ? t("loading") : `v${CURRENT_VERSION}`}
                  </Text>
                </View>
                {checkingUpdate ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
                )}
              </TouchableOpacity>

              {/* 5. About App */}
              <TouchableOpacity
                style={styles.settingRow}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setAboutModalVisible(true);
                }}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="help-circle-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("about_app")}</Text>
                  <Text style={styles.rowSubtitle}>v{CURRENT_VERSION}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              {/* 6. Onboarding Walkthrough */}
              <TouchableOpacity
                style={[styles.settingRow, { borderBottomWidth: 0 }]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/onboarding");
                }}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="sparkles-outline" size={19} color={Colors.primary} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>{t("onboarding_tour")}</Text>
                  <Text style={styles.rowSubtitle}>{t("replay_walkthrough")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {admin && (
              <>
                <Text style={styles.sectionHeaderLabel}>ACCOUNT</Text>
                <View style={styles.settingsListCard}>
                  <TouchableOpacity
                    style={[styles.settingRow, { borderBottomWidth: 0 }]}
                    onPress={handleAdminLogout}
                  >
                    <View style={styles.logoutIconCircle}>
                      <Ionicons name="log-out-outline" size={19} color={Colors.error} />
                    </View>
                    <View style={styles.rowTextCol}>
                      <Text style={styles.logoutRowTitle}>{t("logout")}</Text>
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {admin.email} ({admin.role === "super_admin" ? "Super Admin" : "Masjid Admin"})
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              </>
            )}

            <Text style={styles.versionFooter}>Salah Times {CURRENT_VERSION}</Text>
          </>
        )}

        <View style={{ height: Math.max(insets.bottom, 16) + 90 }} />
      </ScrollView>

      {/* About Us Modal */}
      <AboutUsModal
        visible={aboutModalVisible}
        onClose={() => setAboutModalVisible(false)}
      />

      {/* Prayer Alarm Settings Modal */}
      <PrayerAlarmSettingsModal
        visible={alarmModalVisible}
        onClose={() => setAlarmModalVisible(false)}
        primaryMasjidName={primaryMasjid?.name}
      />

      {/* App Update Modal */}
      <AppUpdateModal
        visible={updateModalVisible}
        config={updateConfig}
        isForced={isUpdateForced}
        onClose={() => setUpdateModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    height: 52,
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 19,
    color: Colors.text,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },

  /* Top Tab Switcher (Matches Reference Warm Sand Segmented Track) */
  tabSwitchContainer: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 16,
    marginBottom: 14,
  },
  tabSwitchBtn: {
    flex: 1,
    flexDirection: "row",
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  tabSwitchBtnActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabSwitchText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  tabSwitchTextActive: {
    color: Colors.primary,
    fontFamily: "Poppins_600SemiBold",
  },

  /* Month Header Row */
  monthHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  monthNavGroup: {
    flexDirection: "row",
    alignItems: "center",
  },
  monthNavBtn: {
    padding: 6,
  },
  monthHeaderText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15.5,
    color: "#1A221E",
    marginHorizontal: 6,
  },
  thisMonthPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: "#E8F1EC",
    borderWidth: 1,
    borderColor: "#CEE0D6",
  },
  thisMonthPillText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: Colors.primary,
  },

  /* Loading */
  loadingWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 8,
  },
  loadingText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
  },

  /* 4 Overview Scorecards Grid */
  scorecardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    marginBottom: 12,
  },
  scorecardItem: {
    width: "48.5%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E6E0D3",
  },
  scorecardItemActive: {
    borderColor: Colors.primary,
    backgroundColor: "#F2F6F3",
  },
  scorecardIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  scorecardNumber: {
    fontFamily: "Poppins_700Bold",
    fontSize: 18,
    color: Colors.primary,
  },
  scorecardLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: "#1A221E",
    marginTop: -2,
  },
  scorecardSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 10.5,
    color: Colors.textMuted,
    marginTop: 2,
  },

  /* Sub-Filter Row */
  subFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 14,
  },
  subFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: "#F6F2E9",
    borderWidth: 1,
    borderColor: "#E2EBE5",
  },
  subFilterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  subFilterChipText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  subFilterChipTextActive: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
  },

  /* Detail Card */
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E6E0D3",
    marginBottom: 12,
  },
  detailCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  detailCardIconTeal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#E8F1EC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  detailCardTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14,
    color: "#1A221E",
  },
  detailCardSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  openFeatureBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "#E8F1EC",
  },
  openFeatureBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: Colors.primary,
  },
  emptyActivitySubBox: {
    paddingVertical: 14,
    alignItems: "center",
  },
  emptyActivitySubText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 16,
  },

  /* Dhikr Breakdown */
  dhikrBreakdownList: {
    gap: 8,
  },
  dhikrBreakdownRow: {
    backgroundColor: "#F6F2E9",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#EFEBE1",
  },
  dhikrRowInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  dhikrRowTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: "#1A221E",
    flex: 1,
    marginRight: 8,
  },
  dhikrRowCount: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: Colors.primary,
  },
  dhikrProgressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#E2EBE5",
    overflow: "hidden",
  },
  summaryProgressRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 8,
  },
  summaryProgressTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryValueText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: Colors.primary,
  },
  dhikrProgressBarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },

  /* Quran Progress */
  quranProgressBox: {
    backgroundColor: "#F6F2E9",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#EFEBE1",
  },
  quranProgressBarBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#D1FAE5",
    overflow: "hidden",
    marginBottom: 8,
  },
  quranProgressBarFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#059669",
  },
  quranProgressStatsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  quranProgressStatText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11.5,
    color: Colors.textSecondary,
  },

  /* Saved Duas Mini List */
  savedDuasMiniList: {
    gap: 6,
  },
  savedDuaMiniItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F6F2E9",
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#EFEBE1",
  },
  savedDuaMiniTitle: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: "#1A221E",
    flex: 1,
    marginRight: 6,
  },
  savedDuaMiniCategory: {
    fontFamily: "Poppins_400Regular",
    fontSize: 10,
    color: Colors.textMuted,
  },

  /* Fasting Stats Mini */
  fastingStatsMiniRow: {
    flexDirection: "row",
    gap: 8,
  },
  fastingStatMiniBox: {
    flex: 1,
    backgroundColor: "#F6F2E9",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EFEBE1",
  },
  fastingStatMiniNum: {
    fontFamily: "Poppins_700Bold",
    fontSize: 16,
    color: "#D97706",
  },
  fastingStatMiniLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: -2,
  },

  /* Share Summary Button */
  shareSummaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  shareSummaryBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },

  /* Privacy Notice Box */
  privacyNoticeBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F6F3",
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CEE0D6",
    marginBottom: 12,
  },
  privacyNoticeText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: Colors.primaryDark,
    flex: 1,
    lineHeight: 15,
  },

  /* Hero Banner Card (Deep Forest Green) */
  heroBannerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  heroBannerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  heroBannerTextCol: {
    flex: 1,
    marginRight: 8,
  },
  heroBannerKicker: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: Colors.accentLight,
    marginBottom: 1,
  },
  heroBannerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 16.5,
    color: "#FFFFFF",
    lineHeight: 22,
  },
  heroBannerEditRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  heroBannerEditPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  heroBannerEditText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: "#FFFFFF",
  },

  /* Section Headers */
  sectionHeaderLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.textSecondary,
    marginLeft: 4,
    marginBottom: 8,
    marginTop: 4,
  },
  sectionHeaderLabelGold: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.accentMuted,
    marginLeft: 4,
    marginBottom: 8,
    marginTop: 4,
  },

  /* Settings List Card */
  settingsListCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  settingRowColumn: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 12,
  },
  settingRowInnerTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  langSegmentTrack: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    padding: 3,
  },
  langSegmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  langSegmentBtnActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  langSegmentText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  langSegmentTextActive: {
    fontFamily: "Poppins_600SemiBold",
    color: Colors.primary,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  logoutIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(185, 56, 44, 0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  logoutRowTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.error,
  },
  rowTextCol: {
    flex: 1,
    marginRight: 8,
  },
  rowTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.text,
  },
  rowSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  valuePill: {
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 6,
    maxWidth: 120,
  },
  valuePillText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  outlineActionBtn: {
    borderWidth: 1.2,
    borderColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: "#FFFFFF",
  },
  outlineActionBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: Colors.primary,
  },
  versionFooter: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 12,
  },
});
