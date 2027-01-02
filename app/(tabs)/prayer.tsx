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
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import * as ExpoLocation from "expo-location";

import Colors from "@/constants/colors";
import { useLocation } from "@/lib/location-context";
import { usePrimaryMasjid } from "@/lib/primary-masjid-context";
import { useLanguage } from "@/lib/language-context";
import { getAllMasjids } from "@/lib/store";
import { fuzzyMatch } from "@/lib/fuzzy-search";
import { VoiceSearchButton } from "@/components/voice-search-button";
import { MasjidCard } from "@/components/MasjidCard";
import { Masjid } from "@/lib/types";

export default function SearchMasjidScreen() {
  const insets = useSafeAreaInsets();
  const {
    selectedCity,
    selectedState,
    selectedSubDivision: contextSubDivision,
    openLocationModal,
    selectLocation,
  } = useLocation();
  const { primaryMasjid } = usePrimaryMasjid();
  const { t } = useLanguage();

  const [masjids, setMasjids] = useState<Masjid[]>([]);
  const [loadingMasjids, setLoadingMasjids] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [selectedSubDivision, setSelectedSubDivision] = useState<string | null>(null);

  // Automatic GPS location detection state
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [detectedPlaceLabel, setDetectedPlaceLabel] = useState<string | null>(null);
  const [autoDetectDone, setAutoDetectDone] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const [filterByCity, setFilterByCity] = useState(true);

  const loadMasjids = useCallback(async (): Promise<Masjid[]> => {
    setLoadingMasjids(true);
    try {
      const data = await getAllMasjids();
      setMasjids(data);
      return data;
    } catch (e) {
      console.error("Failed to load masjids:", e);
      return [];
    } finally {
      setLoadingMasjids(false);
    }
  }, []);

  const detectCurrentLocation = useCallback(
    async (availableMasjids?: Masjid[], isManual = false) => {
      setDetectingLocation(true);
      setLocationDenied(false);
      try {
        const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setLocationDenied(true);
          setAutoDetectDone(true);
          return;
        }

        // Use High (GPS) accuracy so cell-tower triangulation doesn't drift to a nearby city
        let pos: ExpoLocation.LocationObject;
        try {
          pos = await ExpoLocation.getCurrentPositionAsync({
            accuracy: ExpoLocation.Accuracy.High,
          });
        } catch {
          pos = await ExpoLocation.getCurrentPositionAsync({
            accuracy: ExpoLocation.Accuracy.Balanced,
          });
        }

        const geocoded = await ExpoLocation.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });

        if (geocoded && geocoded.length > 0) {
          const place = geocoded[0];

          const cleanToken = (val?: string | null) =>
            val
              ? val
                  .toLowerCase()
                  .replace(/\b(division|district|tehsil|taluka|mandal|block|city|town)\b/g, "")
                  .trim()
              : "";

          // Collect specific locality names FIRST, and never trust "Division" names (e.g. "Moradabad Division")
          const rawSubregion = place.subregion || "";
          const isDivision = /\bdivision\b/i.test(rawSubregion);

          const specificCandidates = [
            place.city,
            place.district,
            place.name,
            place.street,
            !isDivision ? rawSubregion : null,
          ]
            .filter((s): s is string => Boolean(s && s.trim()))
            .map((s) => s.trim());

          const formattedLower = (place.formattedAddress || "").toLowerCase();

          const labelParts = [
            place.city || place.district || (!isDivision ? place.subregion : null),
            place.district && place.city && place.district.toLowerCase() !== place.city.toLowerCase()
              ? place.district
              : !isDivision &&
                place.subregion &&
                place.subregion.toLowerCase() !== (place.city || "").toLowerCase()
              ? place.subregion
              : null,
            place.region,
          ].filter((s): s is string => Boolean(s && s.trim()));

          const uniqueLabelParts = Array.from(new Set(labelParts));
          const displayLabel =
            uniqueLabelParts.join(", ") || specificCandidates[0] || "Current Location";
          setDetectedPlaceLabel(displayLabel);

          const list = availableMasjids && availableMasjids.length > 0 ? availableMasjids : masjids;
          const uniqueCities = Array.from(
            new Set(list.map((m) => m.city).filter((c): c is string => Boolean(c && c.trim())))
          );
          const uniqueSubDivs = Array.from(
            new Set(
              list.map((m) => m.subDivision).filter((s): s is string => Boolean(s && s.trim()))
            )
          );

          // 1. Prefer exact match on a sub-division / town (e.g. "Tanda" inside "Rampur")
          let matchedSubDiv: string | null = null;
          let matchedCity: string | null = null;

          for (const sub of uniqueSubDivs) {
            const subLower = sub.toLowerCase().trim();
            if (subLower.length < 3) continue;
            const inSpecific = specificCandidates.some((c) => {
              const ct = cleanToken(c);
              return ct === subLower || ct.includes(subLower);
            });
            const inFormatted =
              formattedLower.length > 0 && new RegExp(`\\b${subLower}\\b`, "i").test(formattedLower);
            if (inSpecific || inFormatted) {
              matchedSubDiv = sub;
              const parentMasjid = list.find((m) => m.subDivision === sub && m.city);
              if (parentMasjid?.city) {
                matchedCity = parentMasjid.city;
              }
              break;
            }
          }

          // 2. Next, check exact city match from specific candidates (ignoring "Division" strings)
          if (!matchedCity) {
            for (const candidate of specificCandidates) {
              const ct = cleanToken(candidate);
              if (ct.length < 3) continue;
              const exact = uniqueCities.find((mc) => mc.toLowerCase().trim() === ct);
              if (exact) {
                matchedCity = exact;
                break;
              }
            }
          }

          // 3. Next, check if any DB city appears as a whole word in formattedAddress (excluding "<city> division")
          if (!matchedCity && formattedLower.length > 0) {
            const cleanedFormatted = formattedLower.replace(/\b[a-z]+\s+division\b/gi, "");
            for (const city of uniqueCities) {
              const cLower = city.toLowerCase().trim();
              if (cLower.length < 3) continue;
              if (new RegExp(`\\b${cLower}\\b`, "i").test(cleanedFormatted)) {
                matchedCity = city;
                break;
              }
            }
          }

          // 4. Last fallback: partial match against specific candidates only
          if (!matchedCity) {
            for (const candidate of specificCandidates) {
              const ct = cleanToken(candidate);
              if (ct.length < 3) continue;
              const partial = uniqueCities.find((mc) => {
                const ml = mc.toLowerCase().trim();
                return ml.includes(ct) || ct.includes(ml);
              });
              if (partial) {
                matchedCity = partial;
                break;
              }
            }
          }

          if (matchedCity) {
            const sample = list.find((m) => m.city === matchedCity);
            const matchedState = sample?.state || place.region || "Uttar Pradesh";
            setFilterByCity(true);
            await selectLocation(matchedCity, matchedState, matchedSubDiv);
            setSelectedSubDivision(matchedSubDiv);
            if (isManual) {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
          } else if (isManual && specificCandidates[0]) {
            setFilterByCity(false);
          }
        }
      } catch (err) {
        console.error("Auto location detection failed:", err);
      } finally {
        setDetectingLocation(false);
        setAutoDetectDone(true);
      }
    },
    [masjids, selectLocation]
  );

  // Load masjids first, then auto-detect location once
  useEffect(() => {
    let mounted = true;
    (async () => {
      const data = await loadMasjids();
      if (mounted && !autoDetectDone) {
        await detectCurrentLocation(data, false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync filtering when location changes (manual picker or auto-detection)
  useEffect(() => {
    if (selectedCity && selectedCity !== "All Cities") {
      setFilterByCity(true);
      setSelectedSubDivision(contextSubDivision || null);
    } else if (selectedCity === "All Cities") {
      setFilterByCity(false);
      setSelectedSubDivision(null);
    }
  }, [selectedCity, contextSubDivision]);

  const onRefresh = async () => {
    setRefreshing(true);
    const data = await loadMasjids();
    await detectCurrentLocation(data, false);
    setRefreshing(false);
  };

  const activeCityActive =
    filterByCity && Boolean(selectedCity) && selectedCity !== "All Cities";

  // Sub-divisions dynamically extracted from masjids in the active location (deduplicated)
  const subDivisions = useMemo(() => {
    const map = new Map<string, string>();
    masjids.forEach((m) => {
      const raw = m.subDivision?.trim();
      if (!raw) return;
      if (
        !activeCityActive ||
        (m.city &&
          selectedCity &&
          (m.city.toLowerCase().includes(selectedCity.toLowerCase()) ||
            selectedCity.toLowerCase().includes(m.city.toLowerCase())))
      ) {
        const key = raw.toLowerCase();
        if (!map.has(key)) map.set(key, raw);
      }
    });
    return Array.from(map.values());
  }, [masjids, activeCityActive, selectedCity]);

  // Filtered masjids list
  const filteredMasjids = useMemo(() => {
    return masjids.filter((m) => {
      if (activeCityActive && selectedCity && m.city) {
        const mCity = m.city.toLowerCase();
        const sCity = selectedCity.toLowerCase();
        if (!mCity.includes(sCity) && !sCity.includes(mCity)) {
          return false;
        }
      }
      if (selectedSubDivision && m.subDivision !== selectedSubDivision) {
        return false;
      }
      if (search.trim()) {
        const combined = `${m.name || ""} ${m.address || ""} ${m.subDivision || ""} ${m.city || ""} ${m.state || ""}`;
        return fuzzyMatch(combined, search);
      }
      return true;
    });
  }, [masjids, activeCityActive, selectedCity, selectedSubDivision, search]);

  const locationDisplay = activeCityActive
    ? `${selectedCity}${selectedState && selectedState !== "All States" ? `, ${selectedState}` : ""}`
    : detectedPlaceLabel || "All Cities";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={Colors.background} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 84 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.headerTitle}>{t("search_masjids_title")}</Text>
            <Text style={styles.headerSubtitle}>
              Find verified prayer timetables near your location
            </Text>
          </View>
          <TouchableOpacity
            style={styles.mapBtn}
            activeOpacity={0.8}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/nearby-masjids");
            }}
          >
            <Ionicons name="map-outline" size={16} color="#FFFFFF" />
            <Text style={styles.mapBtnText}>Map</Text>
          </TouchableOpacity>
        </View>

        {/* Auto-Location Card */}
        <View style={styles.locationCard}>
          <View style={styles.locationIconWrap}>
            {detectingLocation ? (
              <ActivityIndicator size="small" color={Colors.accentLight} />
            ) : (
              <Ionicons name="navigate-outline" size={20} color={Colors.accentLight} />
            )}
          </View>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.locationKicker}>
              {detectingLocation
                ? "DETECTING YOUR LOCATION..."
                : locationDenied
                ? "LOCATION PERMISSION OFF"
                : activeCityActive
                ? "SHOWING MASJIDS IN"
                : "CURRENT VIEW"}
            </Text>
            <Text style={styles.locationValue} numberOfLines={1}>
              {locationDisplay}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.locRefreshBtn}
            activeOpacity={0.8}
            disabled={detectingLocation}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              void detectCurrentLocation(masjids, true);
            }}
          >
            <Ionicons name="locate-outline" size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.locChangeBtn}
            activeOpacity={0.8}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openLocationModal();
            }}
          >
            <Text style={styles.locChangeText}>Change</Text>
          </TouchableOpacity>
        </View>

        {/* Search Input Row with Voice Search */}
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Ionicons
              name="search"
              size={18}
              color={Colors.primary}
              style={{ marginRight: 8 }}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={t("search_masjids")}
              placeholderTextColor={Colors.textMuted}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={17} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          <VoiceSearchButton onSearch={setSearch} />
        </View>

        {/* Sub-division / Area Filter Chips */}
        {subDivisions.length > 0 && (
          <View style={styles.subDivWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.subDivScrollView}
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
                  style={[
                    styles.subDivChipText,
                    !selectedSubDivision && styles.subDivChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  All Areas
                </Text>
              </TouchableOpacity>
              {subDivisions.map((sub) => {
                const isSelected = selectedSubDivision?.toLowerCase() === sub.toLowerCase();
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
                    <Text
                      style={[
                        styles.subDivChipText,
                        isSelected && styles.subDivChipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Results Count Row */}
        <View style={styles.resultsHeaderRow}>
          <View style={styles.resultsTitleRow}>
            <Text style={styles.resultsTitle}>
              {activeCityActive ? `Masjids in ${selectedCity}` : "All Masjids"}
            </Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{filteredMasjids.length}</Text>
            </View>
          </View>

          {activeCityActive && (
            <TouchableOpacity
              onPress={() => {
                void Haptics.selectionAsync();
                setFilterByCity(false);
                setSelectedSubDivision(null);
              }}
            >
              <Text style={styles.showAllLink}>Show all cities</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Masjid List */}
        {loadingMasjids ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading masjids near you...</Text>
          </View>
        ) : filteredMasjids.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="search-outline" size={26} color={Colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No Masjids Found</Text>
            <Text style={styles.emptySub}>
              {search.trim()
                ? `No results matching "${search}"`
                : activeCityActive
                ? `No masjids listed in ${selectedCity} yet.`
                : "No masjids available right now."}
            </Text>
            {activeCityActive && (
              <TouchableOpacity
                style={styles.emptyActionBtn}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setFilterByCity(false);
                  setSelectedSubDivision(null);
                }}
              >
                <Text style={styles.emptyActionBtnText}>Show All Cities</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.listWrap}>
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 22,
    color: Colors.text,
    lineHeight: 28,
  },
  headerSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  mapBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  mapBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: "#FFFFFF",
  },

  /* Auto-Location Hero Card */
  locationCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  locationIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  locationKicker: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.1,
    color: Colors.accentLight,
    marginBottom: 1,
  },
  locationValue: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  locRefreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 6,
  },
  locChangeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  locChangeText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11.5,
    color: "#FFFFFF",
  },

  /* Search Row */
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
    backgroundColor: Colors.surface,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: Platform.OS === "ios" ? 11 : 9,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 13.5,
    color: Colors.text,
    padding: 0,
  },

  /* Area Filter Chips */
  subDivWrap: {
    marginBottom: 12,
  },
  subDivScrollView: {
    flexGrow: 0,
  },
  subDivScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
    paddingRight: 8,
  },
  subDivChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  subDivChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  subDivChipText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
    includeFontPadding: false,
  },
  subDivChipTextActive: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
  },

  /* Results Header */
  resultsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    marginTop: 2,
  },
  resultsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  resultsTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: Colors.text,
  },
  countPill: {
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countPillText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11.5,
    color: Colors.primary,
  },
  showAllLink: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: Colors.primary,
  },

  /* List & States */
  listWrap: {
    marginTop: 2,
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  emptyWrap: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: Colors.text,
  },
  emptySub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12.5,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: 4,
  },
  emptyActionBtn: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  emptyActionBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: "#FFFFFF",
  },
});
