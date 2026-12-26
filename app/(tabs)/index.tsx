import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Platform,
  TextInput,
  ActivityIndicator,
  Modal,
  Pressable,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Svg, {
  Circle,
  Path,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import moment from "moment-hijri";

import Colors from "@/constants/colors";
import { usePrimaryMasjid } from "@/lib/primary-masjid-context";
import { useLocation } from "@/lib/location-context";
import { usePrayerCountdown } from "@/lib/prayer-timer";
import { hasCompletedOnboarding } from "@/lib/onboarding";
import { getCompletedAmal, DEFAULT_AMAL_LIST } from "@/lib/amal";
import { AmalTrackerModal } from "@/components/modals/AmalTrackerModal";
import { PrayerAlarmSettingsModal } from "@/components/PrayerAlarmSettingsModal";
import { getAllMasjids } from "@/lib/store";
import { fuzzyMatch } from "@/lib/fuzzy-search";
import { VoiceSearchButton } from "@/components/voice-search-button";
import { MasjidCard } from "@/components/MasjidCard";
import { Masjid } from "@/lib/types";

// Brand-harmonious HD shades rooted in the existing teal & gold palette
const HD = {
  tealDeep: "#053B3D",
  tealRich: "#095456",
  tealPrimary: "#0D7377",
  tealBright: "#14A3A8",
  tealGlow: "#1CB8BD",
  tealSoft: "#E6F4F4",
  tealBorder: "#C5E3E3",
  goldDeep: "#B88924",
  gold: "#D4A843",
  goldBright: "#EED082",
  goldSoft: "#FDF6E3",
  goldBorder: "#F0DFB0",
  ink: "#102420",
  inkMuted: "#4A605B",
  inkSubtle: "#7A908A",
  surface: "#FFFFFF",
  canvas: "#F7FAF8",
  cardBorder: "rgba(9, 84, 86, 0.12)",
};

const RING_SIZE = 104;
const RING_RADIUS = 43;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function HomeDashboardScreen() {
  const insets = useSafeAreaInsets();
  const { primaryMasjid, openSelectModal } = usePrimaryMasjid();
  const { selectedCity, selectedState, openLocationModal } = useLocation();

  const [refreshing, setRefreshing] = useState(false);
  const [amalModalVisible, setAmalModalVisible] = useState(false);
  const [alarmModalVisible, setAlarmModalVisible] = useState(false);
  const [essentialsModalVisible, setEssentialsModalVisible] = useState(false);
  const [completedAmalCount, setCompletedAmalCount] = useState(0);

  // Masjids list state
  const [masjids, setMasjids] = useState<Masjid[]>([]);
  const [search, setSearch] = useState("");
  const [selectedSubDivision, setSelectedSubDivision] = useState<string | null>(null);
  const [loadingMasjids, setLoadingMasjids] = useState(false);

  // First time launch check
  useEffect(() => {
    async function checkOnboarding() {
      const completed = await hasCompletedOnboarding();
      if (!completed) {
        router.replace("/welcome");
      }
    }
    void checkOnboarding();
  }, []);

  // Load Masjids from database
  const loadMasjids = useCallback(async () => {
    setLoadingMasjids(true);
    try {
      const data = await getAllMasjids();
      setMasjids(data);
    } catch (e) {
      console.error("Failed to load masjids:", e);
    } finally {
      setLoadingMasjids(false);
    }
  }, []);

  useEffect(() => {
    void loadMasjids();
  }, [loadMasjids]);

  // Load Amal Progress
  const refreshAmal = useCallback(async () => {
    const ids = await getCompletedAmal();
    setCompletedAmalCount(ids.length);
  }, []);

  useEffect(() => {
    void refreshAmal();
  }, [refreshAmal]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshAmal(), loadMasjids()]);
    setRefreshing(false);
  };

  // Sub-divisions dynamically extracted from masjids
  const subDivisions = useMemo(() => {
    const subs = new Set<string>();
    masjids.forEach((m) => {
      if (m.subDivision) {
        if (!selectedCity || (m.city && m.city.toLowerCase().includes(selectedCity.toLowerCase()))) {
          subs.add(m.subDivision);
        }
      }
    });
    return Array.from(subs);
  }, [masjids, selectedCity]);

  // Filtered masjids list
  const filteredMasjids = useMemo(() => {
    return masjids.filter((m) => {
      if (
        selectedCity &&
        m.city &&
        !m.city.toLowerCase().includes(selectedCity.toLowerCase()) &&
        !selectedCity.toLowerCase().includes(m.city.toLowerCase())
      ) {
        return false;
      }
      if (selectedSubDivision && m.subDivision !== selectedSubDivision) {
        return false;
      }
      if (search.trim()) {
        return (
          fuzzyMatch(search, m.name) ||
          (m.address && fuzzyMatch(search, m.address)) ||
          (m.subDivision && fuzzyMatch(search, m.subDivision))
        );
      }
      return true;
    });
  }, [masjids, selectedCity, selectedSubDivision, search]);

  // Timetable from Primary Masjid
  const now = moment();
  const isFriday = now.day() === 5;

  const timetable = useMemo(() => {
    if (primaryMasjid?.timetable) {
      return primaryMasjid.timetable;
    }
    return {
      fajr: "05:03",
      dhuhr: "11:58",
      asr: "15:55",
      maghrib: "17:35",
      isha: "18:52",
      jummah: "12:30",
    };
  }, [primaryMasjid]);

  const countdown = usePrayerCountdown(timetable);

  // Date strings
  const gregorianStr = now.format("ddd, D MMM YYYY");
  const hijriStr = `${now.format("iMMMM")} ${now.iDate()}, ${now.iYear()} AH`;

  const locationTitle = selectedCity
    ? selectedCity.includes(",")
      ? selectedCity
      : `${selectedCity}, ${selectedState || "UP"}`
    : "Tanda, Rampur";

  // 5 Daily Namaaz Slots ONLY
  const fivePrayerSlots = [
    { key: "fajr", label: "Fajr", time: timetable.fajr || "05:03" },
    {
      key: isFriday ? "jummah" : "dhuhr",
      label: isFriday ? "Jummah" : "Dhuhr",
      time: isFriday ? timetable.jummah || timetable.dhuhr || "12:30" : timetable.dhuhr || "11:58",
    },
    { key: "asr", label: "Asr", time: timetable.asr || "15:55" },
    { key: "maghrib", label: "Maghrib", time: timetable.maghrib || "17:35" },
    { key: "isha", label: "Isha", time: timetable.isha || "18:52" },
  ];

  const currentNextKey = countdown.nextPrayerKey || (isFriday ? "jummah" : "dhuhr");

  // Compute crisp ring fill from remaining time (visual 2h cycle fallback)
  const ringProgress = useMemo(() => {
    if (countdown.isNow) return 1;
    const raw = countdown.formattedRemaining || "";
    const hMatch = raw.match(/(\d+)\s*h/);
    const mMatch = raw.match(/(\d+)\s*m/);
    const totalMins = (hMatch ? parseInt(hMatch[1], 10) * 60 : 0) + (mMatch ? parseInt(mMatch[1], 10) : 0);
    if (totalMins <= 0) return 0.92;
    const clamped = Math.min(totalMins, 180);
    return Math.max(0.18, 1 - clamped / 180);
  }, [countdown.isNow, countdown.formattedRemaining]);

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - ringProgress);

  // All Islamic Essentials (shown inside the "More" modal) — refined jewel-tone HD palette
  const allIslamicEssentials = [
    {
      id: "quran",
      title: "Quran",
      subtitle: "Read & listen",
      icon: "book",
      iconColor: "#059669",
      bg: "#ECFDF5",
      border: "#A7F3D0",
      onPress: () => router.push("/(tabs)/quran"),
    },
    {
      id: "hadith",
      title: "Hadith",
      subtitle: "6 collections",
      icon: "library",
      iconColor: "#4338CA",
      bg: "#EEF2FF",
      border: "#C7D2FE",
      onPress: () => router.push("/(tabs)/hadith"),
    },
    {
      id: "duas",
      title: "Duas",
      subtitle: "Daily azkar",
      icon: "hand-left",
      iconColor: "#B45309",
      bg: "#FFFBEB",
      border: "#FDE68A",
      onPress: () => router.push("/duas"),
    },
    {
      id: "qibla",
      title: "Qibla",
      subtitle: "Compass",
      icon: "compass",
      iconColor: "#0D7377",
      bg: "#E6F4F4",
      border: "#99D5D7",
      onPress: () => router.push("/qibla"),
    },
    {
      id: "nearby",
      title: "Nearby",
      subtitle: "Find masjids",
      icon: "location",
      iconColor: "#E11D48",
      bg: "#FFF1F2",
      border: "#FECDD3",
      onPress: () => router.push("/nearby-masjids"),
    },
    {
      id: "tasbih",
      title: "Tasbih",
      subtitle: "Dhikr counter",
      icon: "radio-button-on",
      iconColor: "#7C3AED",
      bg: "#F5F3FF",
      border: "#DDD6FE",
      onPress: () => router.push("/tasbih"),
    },
    {
      id: "calendar",
      title: "Calendar",
      subtitle: "Hijri dates",
      icon: "calendar",
      iconColor: "#0284C7",
      bg: "#F0F9FF",
      border: "#BAE6FD",
      onPress: () => router.push("/(tabs)/calendar"),
    },
    {
      id: "fasting",
      title: "Fasting",
      subtitle: "Sehri & Iftar",
      icon: "moon",
      iconColor: "#0F766E",
      bg: "#F0FDFA",
      border: "#99F6E4",
      onPress: () => router.push("/fasting"),
    },
    {
      id: "zakat",
      title: "Zakat",
      subtitle: "2.5% calculator",
      icon: "calculator",
      iconColor: "#0D9488",
      bg: "#CCFBF1",
      border: "#5EEAD4",
      onPress: () => router.push("/zakat"),
    },
    {
      id: "names",
      title: "99 Names",
      subtitle: "Asma ul-Husna",
      icon: "star",
      iconColor: "#B45309",
      bg: "#FFFBEB",
      border: "#FCD34D",
      onPress: () => router.push("/asma-ul-husna"),
    },
    {
      id: "amal",
      title: "Amal",
      subtitle: "Daily tracker",
      icon: "sparkles",
      iconColor: "#D97706",
      bg: "#FFF7ED",
      border: "#FED7AA",
      onPress: () => setAmalModalVisible(true),
    },
    {
      id: "prayer",
      title: "Prayer",
      subtitle: "Full schedule",
      icon: "time",
      iconColor: "#095456",
      bg: "#E6F2F2",
      border: "#9AC8C9",
      onPress: () => router.push("/prayer-times"),
    },
    {
      id: "news",
      title: "News",
      subtitle: "Ummah updates",
      icon: "newspaper",
      iconColor: "#2563EB",
      bg: "#EFF6FF",
      border: "#BFDBFE",
      onPress: () => router.push("/(tabs)/news"),
    },
    {
      id: "admin",
      title: "My Masjid",
      subtitle: "Admin portal",
      icon: "key",
      iconColor: "#15803D",
      bg: "#F0FDF4",
      border: "#BBF7D0",
      onPress: () => router.push("/(tabs)/admin"),
    },
  ];

  // Home 2x4 Grid: 7 essentials + "More" in the bottom-right slot
  const islamicTools = [
    allIslamicEssentials.find((i) => i.id === "quran")!,
    allIslamicEssentials.find((i) => i.id === "duas")!,
    allIslamicEssentials.find((i) => i.id === "qibla")!,
    allIslamicEssentials.find((i) => i.id === "nearby")!,
    allIslamicEssentials.find((i) => i.id === "tasbih")!,
    allIslamicEssentials.find((i) => i.id === "calendar")!,
    allIslamicEssentials.find((i) => i.id === "fasting")!,
    {
      id: "more",
      title: "More",
      subtitle: "View all",
      icon: "grid",
      iconColor: "#0D7377",
      bg: "#F1F5F9",
      border: "#CBD5E1",
      onPress: () => setEssentialsModalVisible(true),
    },
  ];

  // Amal Progress %
  const amalProgress = Math.round((completedAmalCount / DEFAULT_AMAL_LIST.length) * 100);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={HD.canvas} />

      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftWrap}>
          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openLocationModal();
            }}
            activeOpacity={0.75}
            style={styles.locationPill}
          >
            <View style={styles.locationPinBadge}>
              <Ionicons name="location" size={13} color="#FFFFFF" />
            </View>
            <Text style={styles.locationTitle} numberOfLines={1}>
              {locationTitle}
            </Text>
            <Ionicons name="chevron-down" size={14} color={HD.tealPrimary} style={{ marginLeft: 3 }} />
          </TouchableOpacity>

          <View style={styles.dateRow}>
            <Text style={styles.hijriDateText} numberOfLines={1}>
              {hijriStr}
            </Text>
            <View style={styles.dateDot} />
            <Text style={styles.gregorianDateText} numberOfLines={1}>
              {gregorianStr}
            </Text>
          </View>
        </View>

        <View style={styles.headerRightActions}>
          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setAlarmModalVisible(true);
            }}
            activeOpacity={0.75}
            style={styles.headerIconBtn}
          >
            <Ionicons name="notifications-outline" size={20} color={HD.tealRich} />
            <View style={styles.notificationDot} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/(tabs)/admin");
            }}
            activeOpacity={0.75}
            style={[styles.headerIconBtn, styles.headerKeyBtn]}
          >
            <Ionicons name="key-outline" size={19} color={HD.tealPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={HD.tealPrimary}
            colors={[HD.tealPrimary, HD.gold]}
          />
        }
      >
        {/* Unified HD Next Prayer + 5-Prayer Timetable Card */}
        <LinearGradient
          colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroPrayerCard}
        >
          {/* Subtle decorative Islamic geometric arcs in background */}
          <View style={styles.heroDecorWrap} pointerEvents="none">
            <Svg width={220} height={220} viewBox="0 0 220 220">
              <Circle cx="170" cy="40" r="110" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1.5" fill="none" />
              <Circle cx="170" cy="40" r="78" stroke={HD.goldBright} strokeOpacity="0.11" strokeWidth="1.2" fill="none" />
              <Circle cx="30" cy="190" r="85" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="1.5" fill="none" />
              <Path
                d="M150 0 L220 70 M180 0 L220 40"
                stroke={HD.goldBright}
                strokeOpacity="0.08"
                strokeWidth="1.2"
              />
            </Svg>
          </View>

          {/* Top subtle gold shimmer accent line */}
          <LinearGradient
            colors={["transparent", HD.goldBright, "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.heroTopAccentLine}
          />

          {/* Top Section: Next Prayer Hero */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/prayer-times");
            }}
            style={styles.heroTopSection}
          >
            <View style={styles.heroContentRow}>
              {/* Left Column */}
              <View style={styles.heroLeftCol}>
                <View style={styles.heroMasjidPill}>
                  <Ionicons
                    name={primaryMasjid ? "star" : "time"}
                    size={11}
                    color={HD.goldBright}
                  />
                  <Text style={styles.heroMasjidPillText} numberOfLines={1}>
                    {primaryMasjid ? primaryMasjid.name : "Next Prayer"}
                  </Text>
                </View>

                <Text style={styles.heroPrayerName}>
                  {countdown.nextPrayerName || (isFriday ? "Jummah" : "Dhuhr")}
                </Text>

                <Text style={styles.heroPrayerTime}>
                  {countdown.nextPrayerTimeFormatted || timetable.dhuhr || "11:58"}
                </Text>

                <View style={styles.heroFooterRow}>
                  <Ionicons name="location-outline" size={12} color="rgba(255,255,255,0.78)" />
                  <Text style={styles.heroMasjidSub} numberOfLines={1}>
                    {primaryMasjid
                      ? `${primaryMasjid.subDivision ? `${primaryMasjid.subDivision}, ` : ""}${primaryMasjid.city}`
                      : "Standard Timetable"}
                  </Text>
                </View>
              </View>

              {/* Right Column: Luminous Gold Countdown Ring */}
              <View style={styles.heroRightCol}>
                <View style={styles.countdownRingWrap}>
                  <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
                    <Defs>
                      <SvgLinearGradient id="goldArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <Stop offset="0%" stopColor={HD.goldBright} />
                        <Stop offset="100%" stopColor={HD.gold} />
                      </SvgLinearGradient>
                    </Defs>
                    {/* Inner soft glass disc */}
                    <Circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS - 6}
                      fill="rgba(255,255,255,0.08)"
                    />
                    {/* Track */}
                    <Circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="5.5"
                      fill="none"
                    />
                    {/* Active Gold Arc */}
                    <Circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      stroke="url(#goldArcGrad)"
                      strokeWidth="5.5"
                      strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      rotation="-90"
                      origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                      fill="none"
                    />
                  </Svg>
                  <View style={styles.countdownCenterTextWrap}>
                    <Text style={styles.countdownInLabel}>
                      {countdown.isNow ? "PRAYER" : "NEXT IN"}
                    </Text>
                    <Text style={styles.countdownInText} numberOfLines={1} adjustsFontSizeToFit>
                      {countdown.isNow
                        ? "NOW"
                        : countdown.formattedRemaining.split(" ").slice(0, 2).join(" ") || "--:--"}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </TouchableOpacity>

          {/* Bottom Integrated Section: 5-Prayer Timetable Strip */}
          <View style={styles.integratedTimetableBar}>
            {fivePrayerSlots.map((slot) => {
              const isActive = slot.key === currentNextKey;
              return (
                <View
                  key={slot.key}
                  style={[
                    styles.prayerSlotBox,
                    isActive && styles.prayerSlotBoxActive,
                  ]}
                >
                  <Text
                    style={isActive ? styles.slotLabelActive : styles.slotLabel}
                    numberOfLines={1}
                  >
                    {slot.label}
                  </Text>
                  <Text
                    style={isActive ? styles.slotTimeActive : styles.slotTime}
                    numberOfLines={1}
                  >
                    {slot.time}
                  </Text>
                  {isActive && <View style={styles.slotActiveDot} />}
                </View>
              );
            })}
          </View>
        </LinearGradient>

        {/* Section Label: Quick Access */}
        <View style={styles.sectionMiniHeader}>
          <Text style={styles.sectionMiniTitle}>Islamic Essentials</Text>
          <View style={styles.sectionMiniRule} />
        </View>

        {/* 8-Tool HD Quick Action Grid (Icon badge + label outside, no outer card) */}
        <View style={styles.toolsGrid}>
          {islamicTools.map((tool) => (
            <TouchableOpacity
              key={tool.id}
              style={styles.toolTile}
              activeOpacity={0.72}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                tool.onPress();
              }}
            >
              <View
                style={[
                  styles.toolIconWrap,
                  { backgroundColor: tool.bg, borderColor: tool.border },
                ]}
              >
                <Ionicons name={tool.icon as any} size={24} color={tool.iconColor} />
              </View>
              <Text style={styles.toolTileTitle} numberOfLines={1}>
                {tool.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* HD "Today's Amal" Progress Card */}
        <TouchableOpacity
          style={styles.amalCard}
          activeOpacity={0.88}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setAmalModalVisible(true);
          }}
        >
          <LinearGradient
            colors={[HD.goldBright, HD.gold]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.amalLeftIconWrap}
          >
            <Ionicons name="sparkles" size={20} color="#FFFFFF" />
          </LinearGradient>

          <View style={styles.amalCenterWrap}>
            <View style={styles.amalTitleRow}>
              <Text style={styles.amalTitle}>Today's Amal</Text>
              <View style={styles.amalPercentBadge}>
                <Text style={styles.amalPercentText}>{amalProgress}%</Text>
              </View>
            </View>
            <View style={styles.amalProgressRow}>
              <Text style={styles.amalCounterText}>
                {completedAmalCount}/{DEFAULT_AMAL_LIST.length} completed
              </Text>
              <View style={styles.amalProgressBarTrack}>
                <LinearGradient
                  colors={[HD.tealBright, HD.gold]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.amalProgressBarFill, { width: `${Math.max(amalProgress, 2)}%` }]}
                />
              </View>
            </View>
          </View>

          <View style={styles.chevronCircle}>
            <Ionicons name="chevron-forward" size={16} color={HD.tealPrimary} />
          </View>
        </TouchableOpacity>

        {/* HD Primary Masjid Card */}
        <View style={styles.primaryMasjidCard}>
          <View style={styles.primaryMasjidAccentStrip} />
          <View style={styles.primaryMasjidInner}>
            <View style={styles.primaryMasjidHeader}>
              <View style={styles.primaryMasjidBadge}>
                <Ionicons name="star" size={12} color={HD.goldDeep} />
                <Text style={styles.primaryMasjidBadgeText}>PRIMARY MASJID</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  openSelectModal();
                }}
                activeOpacity={0.75}
                style={styles.changePrimaryBtn}
              >
                <Ionicons name="swap-horizontal" size={13} color={HD.tealPrimary} />
                <Text style={styles.changePrimaryText}>
                  {primaryMasjid ? "Change" : "Select"}
                </Text>
              </TouchableOpacity>
            </View>

            {primaryMasjid ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push(`/masjid/${primaryMasjid.id}`);
                }}
                style={styles.primaryMasjidBody}
              >
                <LinearGradient
                  colors={[HD.tealBright, HD.tealPrimary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryMasjidIconWrap}
                >
                  <Ionicons name="business" size={20} color="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.primaryMasjidName} numberOfLines={1}>
                    {primaryMasjid.name}
                  </Text>
                  <Text style={styles.primaryMasjidLocation} numberOfLines={1}>
                    {primaryMasjid.subDivision ? `${primaryMasjid.subDivision}, ` : ""}
                    {primaryMasjid.city || "Local Area"} • Tap for timetable
                  </Text>
                </View>
                <View style={styles.chevronCircle}>
                  <Ionicons name="chevron-forward" size={16} color={HD.tealPrimary} />
                </View>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  openSelectModal();
                }}
                style={styles.noPrimaryBanner}
              >
                <View style={styles.noPrimaryIconWrap}>
                  <Ionicons name="location" size={20} color={HD.tealPrimary} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.noPrimaryTitle}>Set Your Primary Masjid</Text>
                  <Text style={styles.noPrimarySub}>
                    Get verified jama'ah times & exact Azaan alarms
                  </Text>
                </View>
                <View style={styles.chevronCircle}>
                  <Ionicons name="chevron-forward" size={16} color={HD.tealPrimary} />
                </View>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Masjids Section Header */}
        <View style={styles.masjidsSectionHeader}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={styles.masjidsTitleRow}>
              <Text style={styles.masjidsSectionTitle} numberOfLines={1}>
                Masjids in {selectedCity || "Your City"}
              </Text>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>{filteredMasjids.length}</Text>
              </View>
            </View>
            <Text style={styles.masjidsSectionSub}>
              Verified local prayer timetables near you
            </Text>
          </View>
          <TouchableOpacity
            style={styles.viewAllBtn}
            activeOpacity={0.78}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/nearby-masjids");
            }}
          >
            <Ionicons name="map" size={13} color="#FFFFFF" />
            <Text style={styles.viewAllText}>View Map</Text>
          </TouchableOpacity>
        </View>

        {/* Search Input Row with Voice Search */}
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Ionicons name="search" size={18} color={HD.tealPrimary} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search masjids, areas..."
              placeholderTextColor={HD.inkSubtle}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={17} color={HD.inkSubtle} />
              </TouchableOpacity>
            )}
          </View>
          <VoiceSearchButton onSearch={setSearch} />
        </View>

        {/* Sub-division / Mohalla Filters */}
        {subDivisions.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.subDivScroll}
          >
            <TouchableOpacity
              style={[styles.subDivChip, !selectedSubDivision && styles.subDivChipActive]}
              activeOpacity={0.78}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSelectedSubDivision(null);
              }}
            >
              <Text
                style={[styles.subDivChipText, !selectedSubDivision && styles.subDivChipTextActive]}
              >
                All Areas
              </Text>
            </TouchableOpacity>
            {subDivisions.map((sub) => {
              const isSelected = selectedSubDivision === sub;
              return (
                <TouchableOpacity
                  key={sub}
                  style={[styles.subDivChip, isSelected && styles.subDivChipActive]}
                  activeOpacity={0.78}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedSubDivision(isSelected ? null : sub);
                  }}
                >
                  <Text style={[styles.subDivChipText, isSelected && styles.subDivChipTextActive]}>
                    {sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Dynamic Masjid List */}
        {loadingMasjids ? (
          <View style={styles.masjidsLoadingWrap}>
            <ActivityIndicator size="small" color={HD.tealPrimary} />
            <Text style={styles.loadingText}>Loading masjids...</Text>
          </View>
        ) : filteredMasjids.length === 0 ? (
          <View style={styles.emptyMasjidsWrap}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="search-outline" size={26} color={HD.tealPrimary} />
            </View>
            <Text style={styles.emptyMasjidsTitle}>No Masjids Found</Text>
            <Text style={styles.emptyMasjidsSub}>
              {search.trim()
                ? `No results matching "${search}"`
                : "No masjids recorded in this location yet"}
            </Text>
          </View>
        ) : (
          <View style={styles.masjidsListWrap}>
            {filteredMasjids.map((m) => (
              <MasjidCard
                key={m.id}
                masjid={m}
                onPress={() => router.push(`/masjid/${m.id}`)}
                isPrimary={m.id === primaryMasjid?.id}
              />
            ))}
          </View>
        )}

        <View style={{ height: Platform.OS === "ios" ? Math.max(insets.bottom, 16) + 84 : 28 }} />
      </ScrollView>

      {/* Interactive Amal Tracker Modal */}
      <AmalTrackerModal
        visible={amalModalVisible}
        onClose={() => setAmalModalVisible(false)}
        onUpdateCount={(completed) => setCompletedAmalCount(completed)}
      />

      {/* Prayer Alarm Settings Modal */}
      <PrayerAlarmSettingsModal
        visible={alarmModalVisible}
        onClose={() => setAlarmModalVisible(false)}
        primaryMasjidName={primaryMasjid?.name}
      />

      {/* All Islamic Essentials Modal */}
      <Modal
        visible={essentialsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEssentialsModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setEssentialsModalVisible(false)}
        >
          <Pressable
            style={[
              styles.essentialsSheet,
              { paddingBottom: Math.max(insets.bottom, 18) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeaderRow}>
              <View>
                <Text style={styles.sheetTitle}>Islamic Essentials</Text>
                <Text style={styles.sheetSubtitle}>
                  All tools and features in one place
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setEssentialsModalVisible(false)}
                activeOpacity={0.75}
                style={styles.sheetCloseBtn}
              >
                <Ionicons name="close" size={20} color={HD.tealRich} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetGrid}
            >
              {allIslamicEssentials.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.sheetToolTile}
                  activeOpacity={0.72}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setEssentialsModalVisible(false);
                    setTimeout(() => {
                      item.onPress();
                    }, 120);
                  }}
                >
                  <View
                    style={[
                      styles.sheetToolIconWrap,
                      { backgroundColor: item.bg, borderColor: item.border },
                    ]}
                  >
                    <Ionicons name={item.icon as any} size={24} color={item.iconColor} />
                  </View>
                  <Text style={styles.sheetToolTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.sheetToolSub} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: HD.canvas,
  },

  // Header
  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  headerLeftWrap: {
    flex: 1,
    paddingRight: 10,
  },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: HD.surface,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    maxWidth: "100%",
  },
  locationPinBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: HD.tealPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 7,
  },
  locationTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: HD.ink,
    flexShrink: 1,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 7,
    paddingLeft: 4,
    flexWrap: "nowrap",
  },
  hijriDateText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: HD.tealRich,
  },
  dateDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: HD.gold,
    marginHorizontal: 7,
  },
  gregorianDateText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: HD.inkSubtle,
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: HD.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: HD.cardBorder,
    position: "relative",
  },
  headerKeyBtn: {
    backgroundColor: HD.tealSoft,
    borderColor: HD.tealBorder,
  },
  notificationDot: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: HD.surface,
  },

  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },

  // Unified Hero Next Prayer + 5-Prayer Timetable Card
  heroPrayerCard: {
    borderRadius: 24,
    marginBottom: 20,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: "rgba(9, 84, 86, 0.16)",
  },
  heroTopSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  heroDecorWrap: {
    position: "absolute",
    top: -10,
    right: -10,
    opacity: 1,
  },
  heroTopAccentLine: {
    position: "absolute",
    top: 0,
    left: 28,
    right: 28,
    height: 2,
    opacity: 0.7,
  },
  heroContentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heroLeftCol: {
    flex: 1,
    paddingRight: 12,
  },
  heroMasjidPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(238, 208, 130, 0.42)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 8,
    maxWidth: "100%",
  },
  heroMasjidPillText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: "#FFFFFF",
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  heroPrayerName: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 19,
    color: HD.goldBright,
    letterSpacing: 0.3,
  },
  heroPrayerTime: {
    fontFamily: "Poppins_700Bold",
    fontSize: 36,
    lineHeight: 42,
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  heroFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  heroMasjidSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: "rgba(255,255,255,0.82)",
    flexShrink: 1,
  },
  heroRightCol: {
    alignItems: "center",
    justifyContent: "center",
  },
  countdownRingWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  countdownCenterTextWrap: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  countdownInLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 9,
    color: HD.goldBright,
    letterSpacing: 0.9,
  },
  countdownInText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 13,
    color: "#FFFFFF",
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
  // Integrated 5-Prayer Timetable Strip (inside Hero Card)
  integratedTimetableBar: {
    flexDirection: "row",
    backgroundColor: "rgba(5, 59, 61, 0.36)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.14)",
    paddingVertical: 9,
    paddingHorizontal: 8,
    justifyContent: "space-between",
    alignItems: "stretch",
  },
  prayerSlotBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 13,
    marginHorizontal: 1,
  },
  prayerSlotBoxActive: {
    flex: 1.08,
    backgroundColor: "rgba(238, 208, 130, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(238, 208, 130, 0.55)",
    marginHorizontal: 2,
  },
  slotLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 10.8,
    color: "rgba(255, 255, 255, 0.72)",
    marginBottom: 2,
  },
  slotLabelActive: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10.8,
    color: HD.goldBright,
    marginBottom: 2,
  },
  slotTime: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.2,
    color: "rgba(255, 255, 255, 0.92)",
    fontVariant: ["tabular-nums"],
  },
  slotTimeActive: {
    fontFamily: "Poppins_700Bold",
    fontSize: 12.8,
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  slotActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: HD.goldBright,
    marginTop: 4,
  },

  // Mini section label
  sectionMiniHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 10,
  },
  sectionMiniTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 13,
    color: HD.tealRich,
    letterSpacing: 0.3,
  },
  sectionMiniRule: {
    flex: 1,
    height: 1,
    backgroundColor: HD.cardBorder,
  },

  // 8-Tool Quick Action Grid (No outer card — icon badge + label underneath)
  toolsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 18,
    rowGap: 16,
  },
  toolTile: {
    width: "25%",
    alignItems: "center",
    justifyContent: "center",
  },
  toolIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  toolTileTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: HD.ink,
    textAlign: "center",
  },

  // Today's Amal Card
  amalCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HD.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: HD.goldBorder,
    marginBottom: 14,
  },
  amalLeftIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  amalCenterWrap: {
    flex: 1,
    paddingRight: 8,
  },
  amalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  amalTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    color: HD.ink,
  },
  amalPercentBadge: {
    backgroundColor: HD.goldSoft,
    borderWidth: 1,
    borderColor: HD.goldBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  amalPercentText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11,
    color: HD.goldDeep,
  },
  amalProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  amalCounterText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11.5,
    color: HD.inkMuted,
  },
  amalProgressBarTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#E8F0ED",
    overflow: "hidden",
  },
  amalProgressBarFill: {
    height: "100%",
    borderRadius: 4,
  },
  chevronCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: HD.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  // Primary Masjid Card
  primaryMasjidCard: {
    flexDirection: "row",
    backgroundColor: HD.surface,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: HD.cardBorder,
    marginBottom: 22,
  },
  primaryMasjidAccentStrip: {
    width: 5,
    backgroundColor: HD.gold,
  },
  primaryMasjidInner: {
    flex: 1,
    padding: 14,
  },
  primaryMasjidHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF3F1",
  },
  primaryMasjidBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: HD.goldSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: HD.goldBorder,
  },
  primaryMasjidBadgeText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10,
    color: HD.goldDeep,
    letterSpacing: 0.6,
  },
  changePrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
  },
  changePrimaryText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: HD.tealPrimary,
  },
  primaryMasjidBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  primaryMasjidIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryMasjidName: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: HD.ink,
  },
  primaryMasjidLocation: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkMuted,
    marginTop: 1,
  },
  noPrimaryBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 2,
  },
  noPrimaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  noPrimaryTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 13.5,
    color: HD.ink,
  },
  noPrimarySub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: HD.inkMuted,
    marginTop: 1,
  },

  // Masjids Section
  masjidsSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  masjidsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  masjidsSectionTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 17,
    color: HD.ink,
    flexShrink: 1,
  },
  countPill: {
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 10,
  },
  countPillText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11.5,
    color: HD.tealPrimary,
  },
  masjidsSectionSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkSubtle,
    marginTop: 1,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: HD.tealPrimary,
  },
  viewAllText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: "#FFFFFF",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HD.surface,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: Platform.OS === "ios" ? 11 : 8,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 13.5,
    color: HD.ink,
    padding: 0,
  },
  subDivScroll: {
    gap: 8,
    paddingBottom: 14,
  },
  subDivChip: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  subDivChipActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  subDivChipText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: HD.inkMuted,
  },
  subDivChipTextActive: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
  },
  masjidsListWrap: {
    marginTop: 2,
  },
  masjidsLoadingWrap: {
    paddingVertical: 32,
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12.5,
    color: HD.inkMuted,
  },
  emptyMasjidsWrap: {
    backgroundColor: HD.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: HD.cardBorder,
    marginVertical: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: HD.tealSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyMasjidsTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    color: HD.ink,
  },
  emptyMasjidsSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkMuted,
    textAlign: "center",
    marginTop: 4,
  },

  // All Islamic Essentials Modal (Flat, zero shadows)
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5, 59, 61, 0.42)",
    justifyContent: "flex-end",
  },
  essentialsSheet: {
    backgroundColor: HD.canvas,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: HD.cardBorder,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: "78%",
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#C5D6D2",
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: HD.cardBorder,
  },
  sheetTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 18,
    color: HD.ink,
  },
  sheetSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkMuted,
    marginTop: 1,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 18,
    paddingBottom: 10,
  },
  sheetToolTile: {
    width: "25%",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingHorizontal: 2,
  },
  sheetToolIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  sheetToolTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: HD.ink,
    textAlign: "center",
  },
  sheetToolSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 9.8,
    color: HD.inkSubtle,
    textAlign: "center",
    marginTop: 1,
  },
});
