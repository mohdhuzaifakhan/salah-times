import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  DeviceEventEmitter,
  BackHandler,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { stopPrayerAlarm, subscribeAlarmState } from "@/lib/notifications";

const HD = {
  tealDeep: "#093A2B",
  tealRich: "#0B4635",
  tealPrimary: "#0F523E",
  tealBright: "#186B52",
  tealSoft: "#E8F1EC",
  tealBorder: "#CEE0D6",
  goldBright: "#DFC078",
  gold: "#C49B45",
  ink: "#1A221E",
  inkMuted: "#5F6660",
  surface: "#FFFFFF",
  canvas: "#F6F2E9",
  danger: "#B9382C",
  dangerDark: "#942A20",
  cardBorder: "rgba(15, 82, 62, 0.10)",
};

export const PrayerAlarmModal: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [prayerName, setPrayerName] = useState("Namaaz");
  const [masjidName, setMasjidName] = useState("");
  const [offsetMinutes, setOffsetMinutes] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const unsubscribe = subscribeAlarmState((state) => {
      setVisible(state.isPlaying);
      if (state.isPlaying) {
        setPrayerName(state.prayerName || "Namaaz");
        setMasjidName(state.masjidName || "");
        setOffsetMinutes(state.offsetMinutes || 0);
        setSecondsLeft(state.durationSeconds || 30);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!visible) return;
    const backHandler = BackHandler.addEventListener("hardwareBackPress", () => {
      void handleStop();
      return true;
    });
    return () => backHandler.remove();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let sub: any = null;
    try {
      sub = DeviceEventEmitter.addListener("onVolumeChanged", () => {
        void handleStop();
      });
    } catch {
      // ignore
    }
    return () => {
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [visible, secondsLeft]);

  useEffect(() => {
    if (!visible) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [visible, pulseAnim]);

  const handleStop = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    await stopPrayerAlarm();
  };

  if (!visible) return null;

  const titleText =
    offsetMinutes > 0
      ? `${prayerName} in ${offsetMinutes} min`
      : `${prayerName} Prayer Time`;

  const subtitleText =
    offsetMinutes > 0
      ? `Reminder before ${prayerName} namaaz${masjidName ? ` at ${masjidName}` : ""}.`
      : `It is time for ${prayerName} namaaz${masjidName ? ` at ${masjidName}` : ""}.`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleStop}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <LinearGradient
            colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroTop}
          >
            <Animated.View style={[styles.iconWrap, { transform: [{ scale: pulseAnim }] }]}>
              <Ionicons name="volume-high" size={34} color={HD.tealDeep} />
            </Animated.View>
            <Text style={styles.title}>{titleText}</Text>
            <Text style={styles.subtitle}>{subtitleText}</Text>
          </LinearGradient>

          <View style={styles.body}>
            <View style={styles.timerBadge}>
              <Ionicons name="time-outline" size={15} color={HD.tealPrimary} />
              <Text style={styles.timerText}>
                Azaan playing • auto-stops in {secondsLeft}s
              </Text>
            </View>

            <TouchableOpacity
              style={styles.stopButton}
              onPress={handleStop}
              activeOpacity={0.82}
            >
              <Ionicons name="stop-circle-outline" size={22} color="#FFFFFF" />
              <Text style={styles.stopButtonText}>STOP ALARM</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(5, 59, 61, 0.72)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: HD.surface,
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  heroTop: {
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: HD.goldBright,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.45)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontFamily: "Poppins_700Bold",
    fontSize: 20,
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.88)",
    textAlign: "center",
    lineHeight: 19,
  },
  body: {
    padding: 20,
    alignItems: "center",
  },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    marginBottom: 16,
  },
  timerText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.tealRich,
  },
  stopButton: {
    width: "100%",
    height: 50,
    backgroundColor: HD.danger,
    borderWidth: 1,
    borderColor: HD.dangerDark,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  stopButtonText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
});
