import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Platform,
  Modal,
  Pressable,
  Linking,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Path,
  G,
  Line,
  Text as SvgText,
  Rect,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from "react-native-svg";
import { useLocation } from "@/lib/location-context";
import { getCoordsForCity } from "@/lib/prayer-calculation";

// Kaaba Coordinates in Makkah, Saudi Arabia
const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

// Flat HD Brand Palette (matches redesigned Home screen, zero shadows)
const HD = {
  tealDeep: "#093A2B",
  tealRich: "#093A2B",
  tealPrimary: "#0F523E",
  tealBright: "#186B52",
  tealSoft: "#E8F1EC",
  tealBorder: "#CEE0D6",
  goldDeep: "#8C7232",
  gold: "#C49B45",
  goldBright: "#DFC078",
  goldSoft: "#F5EFE0",
  goldBorder: "#E5D8B8",
  emerald: "#059669",
  emeraldSoft: "#ECFDF5",
  emeraldBorder: "#A7F3D0",
  amber: "#D97706",
  amberSoft: "#FFF7ED",
  amberBorder: "#FED7AA",
  ink: "#1A221E",
  inkMuted: "#5F6660",
  inkSubtle: "#8C8F85",
  surface: "#FFFFFF",
  canvas: "#F6F2E9",
  cardBorder: "rgba(15, 82, 62, 0.12)",
};

const COMPASS_SIZE = 284;
const CENTER = COMPASS_SIZE / 2;

type LocationSource = "gps" | "city" | "default";

/** Great-circle initial bearing from (lat, lng) to the Kaaba (0°–359°). */
function calculateQiblaAngle(lat: number, lng: number): number {
  const phiK = (KAABA_LAT * Math.PI) / 180.0;
  const lambdaK = (KAABA_LNG * Math.PI) / 180.0;
  const phi = (lat * Math.PI) / 180.0;
  const lambda = (lng * Math.PI) / 180.0;

  const y = Math.sin(lambdaK - lambda);
  const x =
    Math.cos(phi) * Math.tan(phiK) - Math.sin(phi) * Math.cos(lambdaK - lambda);
  const bearing = (Math.atan2(y, x) * 180.0) / Math.PI;
  return (Math.round(bearing) + 360) % 360;
}

/** Haversine distance in km from (lat, lng) to the Kaaba. */
function calculateDistanceToKaaba(lat: number, lng: number): number {
  const R = 6371;
  const dLat = ((KAABA_LAT - lat) * Math.PI) / 180;
  const dLon = ((KAABA_LNG - lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat * Math.PI) / 180) *
      Math.cos((KAABA_LAT * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/** Convert 0–359 heading to 8-point cardinal label. */
function getCardinalLabel(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

/** Shortest signed angle from `from` to `to` in range [-180, 180]. */
function getSignedAngleDiff(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export default function QiblaScreen() {
  const insets = useSafeAreaInsets();
  const { selectedCity, selectedState } = useLocation();

  const initialCoords = useMemo(() => getCoordsForCity(selectedCity), [selectedCity]);

  const [deviceHeading, setDeviceHeading] = useState(0);
  const [qiblaAngle, setQiblaAngle] = useState(() =>
    calculateQiblaAngle(initialCoords.lat, initialCoords.lng)
  );
  const [distanceKm, setDistanceKm] = useState(() =>
    calculateDistanceToKaaba(initialCoords.lat, initialCoords.lng)
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialCoords.lat,
    lng: initialCoords.lng,
  });
  const [locationSource, setLocationSource] = useState<LocationSource>(
    selectedCity && selectedCity !== "All Cities" ? "city" : "default"
  );
  const [permissionStatus, setPermissionStatus] = useState<
    "checking" | "granted" | "denied" | "error"
  >("checking");
  const [sensorAccuracy, setSensorAccuracy] = useState<number>(3);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasCompassSensor, setHasCompassSensor] = useState(true);
  const [calibrationModalVisible, setCalibrationModalVisible] = useState(false);

  // Smooth continuous angle (prevents 359° -> 0° spin glitch)
  const headingAnim = useRef(new Animated.Value(0)).current;
  const cumulativeHeadingRef = useRef(0);
  const lastHeadingRef = useRef<number | null>(null);
  const headingSubRef = useRef<Location.LocationSubscription | null>(null);
  const hasVibratedRef = useRef(false);
  const isMountedRef = useRef(true);

  const applyCoordinates = useCallback((lat: number, lng: number, source: LocationSource) => {
    if (!isMountedRef.current) return;
    setCoords({ lat, lng });
    setQiblaAngle(calculateQiblaAngle(lat, lng));
    setDistanceKm(calculateDistanceToKaaba(lat, lng));
    setLocationSource(source);
  }, []);

  const stopCompassWatch = useCallback(() => {
    if (headingSubRef.current) {
      headingSubRef.current.remove();
      headingSubRef.current = null;
    }
  }, []);

  const startCompassAndLocation = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setIsRefreshing(true);
      stopCompassWatch();

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!isMountedRef.current) return;

        if (status !== "granted") {
          setPermissionStatus("denied");
          const fallback = getCoordsForCity(selectedCity);
          applyCoordinates(
            fallback.lat,
            fallback.lng,
            selectedCity && selectedCity !== "All Cities" ? "city" : "default"
          );
          return;
        }

        setPermissionStatus("granted");

        // 1. Instant cached GPS fix if available
        try {
          const lastKnown = await Location.getLastKnownPositionAsync({});
          if (lastKnown?.coords) {
            applyCoordinates(lastKnown.coords.latitude, lastKnown.coords.longitude, "gps");
          }
        } catch {
          // Ignore last-known failure and proceed to live fix
        }

        // 2. Start live heading watcher (handles trueHeading === -1 properly!)
        try {
          headingSubRef.current = await Location.watchHeadingAsync((headingData) => {
            if (!isMountedRef.current) return;

            const rawHeading =
              typeof headingData.trueHeading === "number" && headingData.trueHeading >= 0
                ? headingData.trueHeading
                : headingData.magHeading;

            if (typeof rawHeading !== "number" || isNaN(rawHeading)) return;

            const normalized = ((rawHeading % 360) + 360) % 360;
            const rounded = Math.round(normalized);
            setDeviceHeading(rounded);

            if (typeof headingData.accuracy === "number") {
              setSensorAccuracy(headingData.accuracy);
            }

            if (lastHeadingRef.current === null) {
              lastHeadingRef.current = normalized;
              cumulativeHeadingRef.current = normalized;
              headingAnim.setValue(normalized);
            } else {
              const delta = getSignedAngleDiff(lastHeadingRef.current, normalized);
              // Ignore tiny jitter under 0.6°
              if (Math.abs(delta) >= 0.6) {
                lastHeadingRef.current = normalized;
                cumulativeHeadingRef.current += delta;
                Animated.timing(headingAnim, {
                  toValue: cumulativeHeadingRef.current,
                  duration: 120,
                  useNativeDriver: true,
                }).start();
              }
            }
          });
          setHasCompassSensor(true);
        } catch (compassErr) {
          console.warn("Heading sensor unavailable:", compassErr);
          if (isMountedRef.current) setHasCompassSensor(false);
        }

        // 3. Fetch accurate current GPS position in background
        try {
          const currentPos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (currentPos?.coords) {
            applyCoordinates(currentPos.coords.latitude, currentPos.coords.longitude, "gps");
          }
        } catch {
          // Keep last-known or city fallback
        }
      } catch (err) {
        console.warn("Qibla initialization error:", err);
        if (isMountedRef.current) {
          setPermissionStatus("error");
        }
      } finally {
        if (isMountedRef.current) setIsRefreshing(false);
      }
    },
    [applyCoordinates, selectedCity, stopCompassWatch, headingAnim]
  );

  useEffect(() => {
    isMountedRef.current = true;
    void startCompassAndLocation(false);
    return () => {
      isMountedRef.current = false;
      stopCompassWatch();
    };
  }, [startCompassAndLocation, stopCompassWatch]);

  // Alignment calculation (within ±5°)
  const signedDelta = getSignedAngleDiff(deviceHeading, qiblaAngle);
  const absDelta = Math.abs(signedDelta);
  const isFacingQibla = hasCompassSensor && permissionStatus === "granted" && absDelta <= 5;

  // Trigger a single haptic pulse when aligning with Qibla
  useEffect(() => {
    if (isFacingQibla && !hasVibratedRef.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      hasVibratedRef.current = true;
    } else if (!isFacingQibla) {
      hasVibratedRef.current = false;
    }
  }, [isFacingQibla]);

  // Unclamped interpolation so continuous cumulative rotation never jumps
  const compassRotate = headingAnim.interpolate({
    inputRange: [-360, 360],
    outputRange: ["360deg", "-360deg"],
  });

  const isLowAccuracy = sensorAccuracy >= 0 && sensorAccuracy <= 1;
  const formattedDistance = distanceKm.toLocaleString("en-US");
  const locationLabel =
    locationSource === "gps"
      ? "Live GPS"
      : locationSource === "city" && selectedCity
      ? selectedCity
      : "Default Area";

  const statusText = (() => {
    if (permissionStatus === "denied") {
      return "Enable location for live compass";
    }
    if (!hasCompassSensor) {
      return `Point phone to ${qiblaAngle}° (${getCardinalLabel(qiblaAngle)})`;
    }
    if (isFacingQibla) {
      return "Aligned with Qibla";
    }
    const dir = signedDelta > 0 ? "right" : "left";
    return `Turn ${Math.round(absDelta)}° ${dir} to Qibla`;
  })();

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={HD.canvas} />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerIconBtn}
          activeOpacity={0.75}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={22} color={HD.ink} />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Qibla Compass</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {locationSource === "gps"
              ? `${coords.lat.toFixed(3)}°, ${coords.lng.toFixed(3)}°`
              : `${selectedCity || "Rampur"}${selectedState && selectedState !== "All States" ? `, ${selectedState}` : ""}`}
          </Text>
        </View>

        <View style={styles.headerRightRow}>
          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setCalibrationModalVisible(true);
            }}
            style={styles.headerIconBtn}
            activeOpacity={0.75}
          >
            <Ionicons
              name="infinite"
              size={19}
              color={isLowAccuracy ? HD.amber : HD.tealPrimary}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              void startCompassAndLocation(true);
            }}
            style={styles.headerIconBtn}
            activeOpacity={0.75}
            disabled={isRefreshing}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color={HD.tealPrimary} />
            ) : (
              <Ionicons name="refresh" size={19} color={HD.tealPrimary} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Unified HD Makkah Distance Card */}
      <LinearGradient
        colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroBanner}
      >
        <View style={styles.heroBgDecor} pointerEvents="none">
          <Svg width={200} height={110} viewBox="0 0 200 110">
            <Path
              d="M 10 85 Q 95 20, 180 42"
              stroke={HD.goldBright}
              strokeOpacity="0.45"
              strokeWidth="1.8"
              strokeDasharray="4 4"
              fill="none"
            />
            <Circle cx="10" cy="85" r="4.5" fill="#FFFFFF" fillOpacity="0.85" />
            <Circle cx="180" cy="42" r="22" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1.5" fill="none" />
            <Circle cx="180" cy="42" r="36" stroke={HD.goldBright} strokeOpacity="0.12" strokeWidth="1.2" fill="none" />
          </Svg>
        </View>

        <View style={styles.heroLeft}>
          <View style={styles.sourcePill}>
            <View
              style={[
                styles.sourceDot,
                { backgroundColor: locationSource === "gps" ? "#34D399" : HD.goldBright },
              ]}
            />
            <Text style={styles.sourcePillText}>{locationLabel}</Text>
          </View>
          <Text style={styles.distanceValue}>{formattedDistance} km</Text>
          <Text style={styles.distanceLabel}>Distance to Masjid al-Haram, Makkah</Text>
        </View>

        <View style={styles.kaabaHeroBadge}>
          <Svg width={36} height={36} viewBox="0 0 36 36">
            <Rect width="36" height="36" rx="8" fill="#131B1E" />
            <Rect x="0" y="8" width="36" height="4.5" fill={HD.gold} />
            <Rect x="14" y="18" width="8" height="18" rx="1.5" fill={HD.goldBright} />
          </Svg>
        </View>
      </LinearGradient>

      {/* Permission Warning Banner (only if denied) */}
      {permissionStatus === "denied" && (
        <View style={styles.permBanner}>
          <Ionicons name="location-outline" size={18} color={HD.amber} />
          <Text style={styles.permBannerText}>
            Showing estimate for {selectedCity || "default area"}. Grant location for live compass.
          </Text>
          <TouchableOpacity
            onPress={() => void Linking.openSettings()}
            style={styles.permSettingsBtn}
          >
            <Text style={styles.permSettingsBtnText}>Settings</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Compass Section */}
      <View style={styles.compassSection}>
        {/* Fixed Top Target Pointer (represents the top of your phone) */}
        <View style={styles.topPointerWrap}>
          <View
            style={[
              styles.topPointerPill,
              isFacingQibla && styles.topPointerPillAligned,
            ]}
          >
            <Ionicons
              name={isFacingQibla ? "checkmark" : "caret-down"}
              size={14}
              color={isFacingQibla ? "#FFFFFF" : HD.goldDeep}
            />
          </View>
        </View>

        {/* Outer Static Frame Ring */}
        <View
          style={[
            styles.compassFrame,
            isFacingQibla && styles.compassFrameAligned,
          ]}
        >
          {/* Rotating Dial */}
          <Animated.View
            style={[
              styles.compassDialWrap,
              { transform: [{ rotate: compassRotate }] },
            ]}
          >
            <Svg width={COMPASS_SIZE} height={COMPASS_SIZE} viewBox={`0 0 ${COMPASS_SIZE} ${COMPASS_SIZE}`}>
              <Defs>
                <SvgLinearGradient id="dialRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor={isFacingQibla ? HD.emerald : HD.tealBright} />
                  <Stop offset="100%" stopColor={isFacingQibla ? "#047857" : HD.tealRich} />
                </SvgLinearGradient>
              </Defs>

              {/* Dial Base */}
              <Circle
                cx={CENTER}
                cy={CENTER}
                r={CENTER - 6}
                stroke="url(#dialRingGrad)"
                strokeWidth="4"
                fill={HD.surface}
              />
              <Circle
                cx={CENTER}
                cy={CENTER}
                r={CENTER - 16}
                stroke="#E4ECEA"
                strokeWidth="1"
                fill="none"
              />

              {/* Degree Tick Marks (every 5°) */}
              {Array.from({ length: 72 }).map((_, i) => {
                const angle = i * 5;
                const isCardinal = angle % 90 === 0;
                const isMajor = angle % 30 === 0;
                const rad = (angle * Math.PI) / 180;
                const r1 = CENTER - 18;
                const r2 = isCardinal ? CENTER - 31 : isMajor ? CENTER - 27 : CENTER - 23;
                return (
                  <Line
                    key={angle}
                    x1={CENTER + r1 * Math.sin(rad)}
                    y1={CENTER - r1 * Math.cos(rad)}
                    x2={CENTER + r2 * Math.sin(rad)}
                    y2={CENTER - r2 * Math.cos(rad)}
                    stroke={
                      angle === 0
                        ? "#DC2626"
                        : isMajor
                        ? HD.tealRich
                        : "#C5D4D0"
                    }
                    strokeWidth={isCardinal ? 2.6 : isMajor ? 1.8 : 1}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Cardinal Direction Labels */}
              <SvgText
                x={CENTER}
                y={50}
                fontSize="16"
                fontWeight="bold"
                fill="#DC2626"
                textAnchor="middle"
              >
                N
              </SvgText>
              <SvgText
                x={COMPASS_SIZE - 45}
                y={CENTER + 5}
                fontSize="14"
                fontWeight="bold"
                fill={HD.inkMuted}
                textAnchor="middle"
              >
                E
              </SvgText>
              <SvgText
                x={CENTER}
                y={COMPASS_SIZE - 39}
                fontSize="14"
                fontWeight="bold"
                fill={HD.inkMuted}
                textAnchor="middle"
              >
                S
              </SvgText>
              <SvgText
                x={45}
                y={CENTER + 5}
                fontSize="14"
                fontWeight="bold"
                fill={HD.inkMuted}
                textAnchor="middle"
              >
                W
              </SvgText>

              {/* Qibla Bearing Indicator + Needle (Fixed at qiblaAngle on dial) */}
              <G transform={`rotate(${qiblaAngle}, ${CENTER}, ${CENTER})`}>
                {/* Faint sightline */}
                <Line
                  x1={CENTER}
                  y1={CENTER}
                  x2={CENTER}
                  y2={30}
                  stroke={isFacingQibla ? HD.emerald : HD.tealPrimary}
                  strokeOpacity="0.22"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                {/* Primary Arrow Needle */}
                <Path
                  d={`M ${CENTER} 56 L ${CENTER + 10} ${CENTER} L ${CENTER - 10} ${CENTER} Z`}
                  fill={isFacingQibla ? HD.emerald : HD.tealPrimary}
                />
                {/* Tail Needle */}
                <Path
                  d={`M ${CENTER} ${CENTER + 48} L ${CENTER + 8} ${CENTER} L ${CENTER - 8} ${CENTER} Z`}
                  fill="#D5E0DD"
                />
                {/* Crisp Kaaba Badge at Tip of Qibla Direction */}
                <Rect
                  x={CENTER - 13}
                  y={16}
                  width="26"
                  height="26"
                  rx="6"
                  fill="#131B1E"
                  stroke={isFacingQibla ? HD.emeraldBorder : HD.gold}
                  strokeWidth="2"
                />
                <Rect x={CENTER - 12} y={22} width="24" height="3.5" fill={HD.gold} />
                <Rect x={CENTER - 3.5} y={30} width="7" height="10" rx="1" fill={HD.goldBright} />
              </G>

              {/* Center Pivot */}
              <Circle
                cx={CENTER}
                cy={CENTER}
                r="10"
                fill={isFacingQibla ? HD.emerald : HD.tealPrimary}
              />
              <Circle cx={CENTER} cy={CENTER} r="4.5" fill={HD.goldBright} />
            </Svg>
          </Animated.View>
        </View>

        {/* Metrics Row: Qibla Bearing & Live Heading */}
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>QIBLA BEARING</Text>
            <Text style={styles.metricValue}>
              {qiblaAngle}° <Text style={styles.metricDir}>{getCardinalLabel(qiblaAngle)}</Text>
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>YOUR HEADING</Text>
            <Text style={styles.metricValue}>
              {deviceHeading}° <Text style={styles.metricDir}>{getCardinalLabel(deviceHeading)}</Text>
            </Text>
          </View>
        </View>

        {/* Low Accuracy Hint Pill */}
        {isLowAccuracy && permissionStatus === "granted" && (
          <TouchableOpacity
            onPress={() => setCalibrationModalVisible(true)}
            style={styles.accuracyPill}
            activeOpacity={0.78}
          >
            <Ionicons name="warning-outline" size={14} color={HD.amber} />
            <Text style={styles.accuracyPillText}>
              Low compass accuracy — tap to calibrate
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Bottom Alignment Banner */}
      <View
        style={[
          styles.bottomBannerWrap,
          { paddingBottom: Math.max(insets.bottom, Platform.OS === "android" ? 18 : 14) + 10 },
        ]}
      >
        <View
          style={[
            styles.statusBanner,
            isFacingQibla
              ? styles.statusBannerSuccess
              : permissionStatus === "denied"
              ? styles.statusBannerWarning
              : styles.statusBannerPending,
          ]}
        >
          <Ionicons
            name={
              isFacingQibla
                ? "checkmark-circle"
                : permissionStatus === "denied"
                ? "location"
                : "compass"
            }
            size={21}
            color={isFacingQibla ? "#FFFFFF" : HD.goldBright}
            style={{ marginRight: 10 }}
          />
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
      </View>

      {/* Calibration Modal */}
      <Modal
        visible={calibrationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCalibrationModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCalibrationModalVisible(false)}
        >
          <Pressable
            style={styles.calibrationCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.calIconWrap}>
              <Ionicons name="infinite" size={32} color={HD.tealPrimary} />
            </View>
            <Text style={styles.calTitle}>Calibrate Your Compass</Text>
            <Text style={styles.calBody}>
              Move your phone slowly in a figure-8 motion away from magnetic objects, metal cases, laptops, or speakers for the most accurate Qibla direction.
            </Text>
            <TouchableOpacity
              onPress={() => setCalibrationModalVisible(false)}
              activeOpacity={0.82}
              style={styles.calBtn}
            >
              <Text style={styles.calBtnText}>Got It</Text>
            </TouchableOpacity>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 17,
    color: HD.ink,
  },
  headerSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: HD.inkSubtle,
    marginTop: -2,
  },
  headerRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  // Hero Makkah Distance Banner
  heroBanner: {
    marginHorizontal: 18,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: "rgba(15, 82, 62, 0.16)",
  },
  heroBgDecor: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
  },
  heroLeft: {
    flex: 1,
    paddingRight: 12,
  },
  sourcePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 6,
  },
  sourceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sourcePillText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10,
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  distanceValue: {
    fontFamily: "Poppins_700Bold",
    fontSize: 24,
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  distanceLabel: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.82)",
    marginTop: 1,
  },
  kaabaHeroBadge: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(238,208,130,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Permission Banner
  permBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: HD.amberSoft,
    borderWidth: 1,
    borderColor: HD.amberBorder,
  },
  permBannerText: {
    flex: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 11,
    color: HD.ink,
  },
  permSettingsBtn: {
    backgroundColor: HD.amber,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  permSettingsBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: "#FFFFFF",
  },

  // Compass Section
  compassSection: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  topPointerWrap: {
    marginBottom: -10,
    zIndex: 10,
    alignItems: "center",
  },
  topPointerPill: {
    width: 28,
    height: 22,
    borderRadius: 11,
    backgroundColor: HD.goldSoft,
    borderWidth: 1.5,
    borderColor: HD.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  topPointerPillAligned: {
    backgroundColor: HD.emerald,
    borderColor: HD.emerald,
  },
  compassFrame: {
    padding: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: HD.tealBorder,
    backgroundColor: HD.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  compassFrameAligned: {
    borderColor: HD.emerald,
    backgroundColor: HD.emeraldSoft,
  },
  compassDialWrap: {
    width: COMPASS_SIZE,
    height: COMPASS_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  // Metrics Card
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HD.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    marginTop: 22,
    paddingVertical: 12,
    paddingHorizontal: 10,
    width: "100%",
  },
  metricCard: {
    flex: 1,
    alignItems: "center",
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: HD.cardBorder,
  },
  metricLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10,
    color: HD.inkSubtle,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  metricValue: {
    fontFamily: "Poppins_700Bold",
    fontSize: 21,
    color: HD.ink,
    fontVariant: ["tabular-nums"],
  },
  metricDir: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13,
    color: HD.tealPrimary,
  },

  accuracyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: HD.amberSoft,
    borderWidth: 1,
    borderColor: HD.amberBorder,
  },
  accuracyPillText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11.5,
    color: HD.amber,
  },

  // Bottom Status Banner
  bottomBannerWrap: {
    paddingHorizontal: 18,
  },
  statusBanner: {
    height: 54,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  statusBannerSuccess: {
    backgroundColor: HD.emerald,
    borderColor: "#047857",
  },
  statusBannerPending: {
    backgroundColor: HD.tealDeep,
    borderColor: HD.tealRich,
  },
  statusBannerWarning: {
    backgroundColor: HD.tealRich,
    borderColor: HD.tealPrimary,
  },
  statusText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },

  // Calibration Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5, 59, 61, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  calibrationCard: {
    width: "100%",
    backgroundColor: HD.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  calIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  calTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 17,
    color: HD.ink,
    marginBottom: 8,
  },
  calBody: {
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
    color: HD.inkMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
  },
  calBtn: {
    backgroundColor: HD.tealPrimary,
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 14,
  },
  calBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
  },
});
