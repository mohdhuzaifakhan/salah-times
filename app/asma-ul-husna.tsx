import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  Pressable,
  Share,
  Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { ASMA_UL_HUSNA, AllahName } from "@/lib/asma-ul-husna-data";
import { showCustomAlert } from "@/lib/custom-alert";

const SAVED_NAMES_KEY = "@salah_times_saved_allah_names_v1";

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
  ink: "#1A221E",
  inkMuted: "#5F6660",
  inkSubtle: "#8C8F85",
  surface: "#FFFFFF",
  canvas: "#F6F2E9",
  cardBorder: "rgba(15, 82, 62, 0.12)",
};

export default function AsmaUlHusnaScreen() {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "saved">("all");
  const [savedNums, setSavedNums] = useState<number[]>([]);
  const [selectedName, setSelectedName] = useState<AllahName | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(SAVED_NAMES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setSavedNums(parsed);
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  const toggleSave = useCallback(async (num: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSavedNums((prev) => {
      const updated = prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num];
      void AsyncStorage.setItem(SAVED_NAMES_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const handleCopy = async (item: AllahName) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await Clipboard.setStringAsync(`${item.arabic} — ${item.transliteration}\n${item.meaning}\n${item.description}`);
    showCustomAlert("Copied", `${item.transliteration} copied to clipboard.`);
  };

  const handleShare = async (item: AllahName) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        message: `${item.number}. ${item.arabic}\n${item.transliteration} — ${item.meaning}\n\n${item.description}\n\nShared via Salah Times`,
      });
    } catch {
      // ignore
    }
  };

  const filtered = useMemo(() => {
    let list = ASMA_UL_HUSNA;
    if (filter === "saved") {
      list = list.filter((n) => savedNums.includes(n.number));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (n) =>
          n.transliteration.toLowerCase().includes(q) ||
          n.meaning.toLowerCase().includes(q) ||
          n.arabic.includes(q) ||
          String(n.number) === q
      );
    }
    return list;
  }, [search, filter, savedNums]);

  const renderItem = ({ item }: { item: AllahName }) => {
    const isSaved = savedNums.includes(item.number);
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.82}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setSelectedName(item);
        }}
      >
        <View style={styles.cardTopRow}>
          <View style={styles.numBadge}>
            <Text style={styles.numText}>{item.number}</Text>
          </View>
          <TouchableOpacity
            onPress={() => void toggleSave(item.number)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={isSaved ? "bookmark" : "bookmark-outline"}
              size={18}
              color={isSaved ? HD.goldDeep : HD.inkSubtle}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.arabicText}>{item.arabic}</Text>
        <Text style={styles.translitText} numberOfLines={1}>
          {item.transliteration}
        </Text>
        <Text style={styles.meaningText} numberOfLines={2}>
          {item.meaning}
        </Text>
      </TouchableOpacity>
    );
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
          <Text style={styles.headerTitle}>99 Names of Allah</Text>
          <Text style={styles.headerSub}>Asma ul-Husna</Text>
        </View>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{filtered.length}</Text>
        </View>
      </View>

      {/* Search + Filter */}
      <View style={styles.controlsWrap}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={HD.tealPrimary} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, meaning, or number..."
            placeholderTextColor={HD.inkSubtle}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={17} color={HD.inkSubtle} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, filter === "all" && styles.filterChipActive]}
            onPress={() => setFilter("all")}
          >
            <Text style={[styles.filterChipText, filter === "all" && styles.filterChipTextActive]}>
              All (99)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.filterChipGold,
              filter === "saved" && styles.filterChipActive,
            ]}
            onPress={() => setFilter("saved")}
          >
            <Ionicons
              name={filter === "saved" ? "bookmark" : "bookmark-outline"}
              size={13}
              color={filter === "saved" ? "#FFFFFF" : HD.goldDeep}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.filterChipText,
                { color: filter === "saved" ? "#FFFFFF" : HD.goldDeep },
              ]}
            >
              Saved ({savedNums.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.number)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, Platform.OS === "android" ? 20 : 16) + 12 },
        ]}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="bookmark-outline" size={32} color={HD.tealPrimary} />
            <Text style={styles.emptyTitle}>No Names Found</Text>
            <Text style={styles.emptySub}>
              {filter === "saved"
                ? "Bookmark any name to review it here."
                : "Try searching with a different keyword."}
            </Text>
          </View>
        }
      />

      {/* Detail Modal */}
      <Modal
        visible={!!selectedName}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedName(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedName(null)}>
          {selectedName && (
            <Pressable style={styles.detailCard} onPress={(e) => e.stopPropagation()}>
              <LinearGradient
                colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.detailHero}
              >
                <View style={styles.detailNumPill}>
                  <Text style={styles.detailNumText}>#{selectedName.number}</Text>
                </View>
                <Text style={styles.detailArabic}>{selectedName.arabic}</Text>
                <Text style={styles.detailTranslit}>{selectedName.transliteration}</Text>
                <Text style={styles.detailMeaning}>{selectedName.meaning}</Text>
              </LinearGradient>

              <View style={styles.detailBody}>
                <Text style={styles.detailDescLabel}>REFLECTION</Text>
                <Text style={styles.detailDesc}>{selectedName.description}</Text>

                <View style={styles.detailActions}>
                  <TouchableOpacity
                    style={styles.detailActionBtn}
                    onPress={() => void handleCopy(selectedName)}
                  >
                    <Ionicons name="copy-outline" size={17} color={HD.tealPrimary} />
                    <Text style={styles.detailActionText}>Copy</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.detailActionBtn, styles.detailActionBtnPrimary]}
                    onPress={() => void handleShare(selectedName)}
                  >
                    <Ionicons name="share-social-outline" size={17} color="#FFFFFF" />
                    <Text style={[styles.detailActionText, { color: "#FFFFFF" }]}>Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Pressable>
          )}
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
  countPill: {
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  countPillText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 12,
    color: HD.tealPrimary,
  },
  controlsWrap: {
    paddingHorizontal: 18,
    marginBottom: 10,
    gap: 10,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HD.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 10 : 7,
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
  filterRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  filterChipGold: {
    backgroundColor: HD.goldSoft,
    borderColor: HD.goldBorder,
  },
  filterChipActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  filterChipText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.inkMuted,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  gridRow: {
    justifyContent: "space-between",
    marginBottom: 12,
  },
  card: {
    width: "48.3%",
    backgroundColor: HD.surface,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
  },
  cardTopRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  numBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  numText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11,
    color: HD.tealPrimary,
  },
  arabicText: {
    fontFamily: "Amiri_700Bold",
    fontSize: 28,
    color: HD.tealDeep,
    textAlign: "center",
    marginVertical: 4,
  },
  translitText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 13.5,
    color: HD.ink,
    textAlign: "center",
  },
  meaningText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11.2,
    color: HD.inkMuted,
    textAlign: "center",
    marginTop: 2,
    lineHeight: 15,
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: HD.ink,
  },
  emptySub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12.5,
    color: HD.inkMuted,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5, 59, 61, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 22,
  },
  detailCard: {
    width: "100%",
    backgroundColor: HD.surface,
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  detailHero: {
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  detailNumPill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(238,208,130,0.5)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 8,
  },
  detailNumText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11,
    color: HD.goldBright,
  },
  detailArabic: {
    fontFamily: "Amiri_700Bold",
    fontSize: 44,
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 6,
  },
  detailTranslit: {
    fontFamily: "Poppins_700Bold",
    fontSize: 20,
    color: HD.goldBright,
  },
  detailMeaning: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13.5,
    color: "rgba(255,255,255,0.88)",
    marginTop: 2,
  },
  detailBody: {
    padding: 20,
  },
  detailDescLabel: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10.5,
    color: HD.tealPrimary,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  detailDesc: {
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    lineHeight: 22,
    color: HD.ink,
    marginBottom: 18,
  },
  detailActions: {
    flexDirection: "row",
    gap: 10,
  },
  detailActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  detailActionBtnPrimary: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealRich,
  },
  detailActionText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: HD.tealPrimary,
  },
});
