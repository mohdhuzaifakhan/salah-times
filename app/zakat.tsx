import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  Share,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";

const ZAKAT_RATES_KEY = "@salah_times_zakat_rates_v1";
const GOLD_NISAB_GRAMS = 87.48; // 7.5 Tola
const SILVER_NISAB_GRAMS = 612.36; // 52.5 Tola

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
  ink: "#1A221E",
  inkMuted: "#5F6660",
  inkSubtle: "#8C8F85",
  surface: "#FFFFFF",
  canvas: "#F6F2E9",
  cardBorder: "rgba(15, 82, 62, 0.12)",
};

function parseNum(val: string): number {
  const cleaned = val.replace(/[^0-9.]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) || n < 0 ? 0 : n;
}

function formatMoney(n: number): string {
  return `₹ ${Math.round(n).toLocaleString("en-IN")}`;
}

export default function ZakatCalculatorScreen() {
  const insets = useSafeAreaInsets();
  const [nisabStandard, setNisabStandard] = useState<"silver" | "gold">("silver");

  // Metal rates (per gram, INR defaults, user-editable & persisted)
  const [goldRate, setGoldRate] = useState("7800");
  const [silverRate, setSilverRate] = useState("95");

  // Assets
  const [cash, setCash] = useState("");
  const [goldGrams, setGoldGrams] = useState("");
  const [silverGrams, setSilverGrams] = useState("");
  const [investments, setInvestments] = useState("");
  const [businessAssets, setBusinessAssets] = useState("");
  const [otherAssets, setOtherAssets] = useState("");

  // Liabilities
  const [debts, setDebts] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(ZAKAT_RATES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.goldRate) setGoldRate(String(parsed.goldRate));
          if (parsed.silverRate) setSilverRate(String(parsed.silverRate));
          if (parsed.nisabStandard === "gold" || parsed.nisabStandard === "silver") {
            setNisabStandard(parsed.nisabStandard);
          }
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  useEffect(() => {
    void AsyncStorage.setItem(
      ZAKAT_RATES_KEY,
      JSON.stringify({ goldRate, silverRate, nisabStandard })
    );
  }, [goldRate, silverRate, nisabStandard]);

  const calc = useMemo(() => {
    const gRate = parseNum(goldRate);
    const sRate = parseNum(silverRate);
    const goldValue = parseNum(goldGrams) * gRate;
    const silverValue = parseNum(silverGrams) * sRate;
    const totalAssets =
      parseNum(cash) +
      goldValue +
      silverValue +
      parseNum(investments) +
      parseNum(businessAssets) +
      parseNum(otherAssets);
    const totalDebts = parseNum(debts);
    const netWealth = Math.max(0, totalAssets - totalDebts);
    const nisabValue =
      nisabStandard === "silver" ? SILVER_NISAB_GRAMS * sRate : GOLD_NISAB_GRAMS * gRate;
    const isEligible = nisabValue > 0 && netWealth >= nisabValue;
    const zakatPayable = isEligible ? netWealth * 0.025 : 0;

    return {
      goldValue,
      silverValue,
      totalAssets,
      totalDebts,
      netWealth,
      nisabValue,
      isEligible,
      zakatPayable,
    };
  }, [cash, goldGrams, silverGrams, investments, businessAssets, otherAssets, debts, goldRate, silverRate, nisabStandard]);

  const handleReset = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCash("");
    setGoldGrams("");
    setSilverGrams("");
    setInvestments("");
    setBusinessAssets("");
    setOtherAssets("");
    setDebts("");
  };

  const handleShare = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        message: [
          "Zakat Calculation Summary (Salah Times)",
          `Nisab Standard: ${nisabStandard === "silver" ? "Silver (612.36g)" : "Gold (87.48g)"} (${formatMoney(calc.nisabValue)})`,
          `Total Zakatable Assets: ${formatMoney(calc.totalAssets)}`,
          `Deductible Debts: ${formatMoney(calc.totalDebts)}`,
          `Net Wealth: ${formatMoney(calc.netWealth)}`,
          `Status: ${calc.isEligible ? "Zakat Payable" : "Below Nisab"}`,
          `Zakat Due (2.5%): ${formatMoney(calc.zakatPayable)}`,
        ].join("\n"),
      });
    } catch {
      // ignore
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={HD.canvas} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} activeOpacity={0.75}>
          <Ionicons name="chevron-back" size={22} color={HD.ink} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Zakat Calculator</Text>
          <Text style={styles.headerSub}>Annual 2.5% Obligation</Text>
        </View>
        <TouchableOpacity onPress={handleReset} style={styles.iconBtn} activeOpacity={0.75}>
          <Ionicons name="refresh" size={19} color={HD.tealPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, Platform.OS === "android" ? 24 : 16) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Summary Hero Card */}
        <LinearGradient
          colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.statusPill,
                calc.isEligible ? styles.statusPillEligible : styles.statusPillBelow,
              ]}
            >
              <Ionicons
                name={calc.isEligible ? "checkmark-circle" : "information-circle"}
                size={13}
                color={calc.isEligible ? "#6EE7B7" : HD.goldBright}
              />
              <Text style={styles.statusPillText}>
                {calc.isEligible ? "Zakat Eligible" : "Below Nisab"}
              </Text>
            </View>

            <TouchableOpacity onPress={() => void handleShare()} style={styles.shareBtn}>
              <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
              <Text style={styles.shareBtnText}>Share</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.zakatLabel}>Total Zakat Payable (2.5%)</Text>
          <Text style={styles.zakatAmount}>{formatMoney(calc.zakatPayable)}</Text>

          <View style={styles.heroMetricsRow}>
            <View style={styles.heroMetric}>
              <Text style={styles.heroMetricLabel}>Net Wealth</Text>
              <Text style={styles.heroMetricValue}>{formatMoney(calc.netWealth)}</Text>
            </View>
            <View style={styles.heroMetricDivider} />
            <View style={styles.heroMetric}>
              <Text style={styles.heroMetricLabel}>
                Nisab ({nisabStandard === "silver" ? "Silver" : "Gold"})
              </Text>
              <Text style={styles.heroMetricValue}>{formatMoney(calc.nisabValue)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Nisab Standard Toggle + Live Rates */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Nisab Standard & Today's Rates</Text>
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, nisabStandard === "silver" && styles.toggleBtnActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setNisabStandard("silver");
              }}
            >
              <Text
                style={[styles.toggleText, nisabStandard === "silver" && styles.toggleTextActive]}
              >
                Silver (612.36g)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, nisabStandard === "gold" && styles.toggleBtnActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setNisabStandard("gold");
              }}
            >
              <Text
                style={[styles.toggleText, nisabStandard === "gold" && styles.toggleTextActive]}
              >
                Gold (87.48g)
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.dualRow}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>Gold rate / gram (₹)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={goldRate}
                onChangeText={setGoldRate}
                placeholder="7800"
                placeholderTextColor={HD.inkSubtle}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>Silver rate / gram (₹)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={silverRate}
                onChangeText={setSilverRate}
                placeholder="95"
                placeholderTextColor={HD.inkSubtle}
              />
            </View>
          </View>
        </View>

        {/* Assets */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Zakatable Assets</Text>

          <FieldRow label="Cash in hand & bank (₹)" value={cash} onChange={setCash} />
          <FieldRow
            label={`Gold weight (grams)${calc.goldValue > 0 ? ` • ${formatMoney(calc.goldValue)}` : ""}`}
            value={goldGrams}
            onChange={setGoldGrams}
          />
          <FieldRow
            label={`Silver weight (grams)${calc.silverValue > 0 ? ` • ${formatMoney(calc.silverValue)}` : ""}`}
            value={silverGrams}
            onChange={setSilverGrams}
          />
          <FieldRow label="Investments, shares & funds (₹)" value={investments} onChange={setInvestments} />
          <FieldRow label="Business inventory / goods (₹)" value={businessAssets} onChange={setBusinessAssets} />
          <FieldRow label="Other receivables / income (₹)" value={otherAssets} onChange={setOtherAssets} />
        </View>

        {/* Liabilities */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Deductions / Liabilities</Text>
          <FieldRow label="Immediate debts & bills due (₹)" value={debts} onChange={setDebts} />
        </View>

        {/* Info Note */}
        <View style={styles.infoNote}>
          <Ionicons name="information-circle-outline" size={18} color={HD.goldDeep} />
          <Text style={styles.infoNoteText}>
            Zakat is obligatory when your net wealth remains at or above the Nisab threshold for one full lunar year (Hawl). The Silver Nisab is recommended by most scholars to maximize benefit to the poor.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FieldRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        keyboardType="numeric"
        value={value}
        onChangeText={onChange}
        placeholder="0"
        placeholderTextColor={HD.inkSubtle}
      />
    </View>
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
    paddingBottom: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 17,
    color: HD.ink,
  },
  headerSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    color: HD.inkSubtle,
    marginTop: -2,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 14,
  },
  heroCard: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(15, 82, 62, 0.16)",
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusPillEligible: {
    backgroundColor: "rgba(5, 150, 105, 0.28)",
    borderColor: "rgba(110, 231, 183, 0.5)",
  },
  statusPillBelow: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderColor: "rgba(238, 208, 130, 0.45)",
  },
  statusPillText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: "#FFFFFF",
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  shareBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: "#FFFFFF",
  },
  zakatLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12.5,
    color: "rgba(255,255,255,0.85)",
  },
  zakatAmount: {
    fontFamily: "Poppins_700Bold",
    fontSize: 34,
    color: "#FFFFFF",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  heroMetricsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.16)",
  },
  heroMetric: {
    flex: 1,
  },
  heroMetricDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginHorizontal: 14,
  },
  heroMetricLabel: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.75)",
  },
  heroMetricValue: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    color: HD.goldBright,
    fontVariant: ["tabular-nums"],
  },
  sectionCard: {
    backgroundColor: HD.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  sectionTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    color: HD.ink,
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
  },
  toggleBtnActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  toggleText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: HD.inkMuted,
  },
  toggleTextActive: {
    color: "#FFFFFF",
  },
  dualRow: {
    flexDirection: "row",
    gap: 10,
  },
  halfField: {
    flex: 1,
  },
  fieldBlock: {
    marginBottom: 11,
  },
  fieldLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: HD.inkMuted,
    marginBottom: 5,
  },
  input: {
    backgroundColor: HD.canvas,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    paddingHorizontal: 13,
    paddingVertical: Platform.OS === "ios" ? 11 : 9,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: HD.ink,
  },
  infoNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: HD.goldSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: HD.goldBorder,
    padding: 13,
  },
  infoNoteText: {
    flex: 1,
    fontFamily: "Poppins_400Regular",
    fontSize: 11.8,
    lineHeight: 17.5,
    color: HD.ink,
  },
});
