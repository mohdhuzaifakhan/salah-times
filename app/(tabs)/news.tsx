import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  RefreshControl,
  Modal,
  ScrollView,
  Platform,
  Share,
  Image,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/lib/auth-context";
import {
  NewsArticle,
  NewsCategory,
  NEWS_CATEGORIES,
  CATEGORY_COLORS,
  getNewsArticles,
  formatTimeAgo,
  loadSavedNewsIds,
  toggleSaveNews,
} from "@/lib/news";

// Flat HD Brand Palette (zero shadows, matches Home & Qibla screens)
const HD = {
  tealDeep: "#053B3D",
  tealRich: "#095456",
  tealPrimary: "#0D7377",
  tealBright: "#14A3A8",
  tealSoft: "#E6F4F4",
  tealBorder: "#B8DCDE",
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

export default function NewsScreen() {
  const insets = useSafeAreaInsets();
  const { admin } = useAuth();
  const isSuperAdmin = admin?.role === "super_admin";

  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory | "Saved">("All");
  const [search, setSearch] = useState("");
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [newsData, savedData] = await Promise.all([
        getNewsArticles(),
        loadSavedNewsIds(),
      ]);
      setArticles(newsData);
      setSavedIds(savedData);
    } catch (error) {
      console.error("Error loading news data:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadData();
  }, [loadData]);

  const handleToggleBookmark = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updated = await toggleSaveNews(id);
    setSavedIds(updated);
  };

  const handleShareArticle = async (article: NewsArticle) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        title: article.title,
        message: `${article.title}\n\n${article.summary}\n\nSource: ${article.source}\nShared via Salah Times`,
      });
    } catch (e) {
      console.error("Error sharing news:", e);
    }
  };

  const handleOpenArticle = (article: NewsArticle) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedArticle(article);
  };

  const filteredArticles = useMemo(() => {
    let list = articles;

    if (selectedCategory === "Saved") {
      list = list.filter((a) => savedIds.includes(a.id));
    } else if (selectedCategory !== "All") {
      list = list.filter((a) => a.category === selectedCategory);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          (a.content && a.content.toLowerCase().includes(q)) ||
          a.source.toLowerCase().includes(q)
      );
    }

    return list;
  }, [articles, selectedCategory, search, savedIds]);

  const heroArticle = useMemo(() => {
    if (selectedCategory !== "All" || search.trim().length > 0) return null;
    return articles.find((a) => a.isFeatured) || articles[0] || null;
  }, [articles, selectedCategory, search]);

  const remainingArticles = useMemo(() => {
    if (!heroArticle) return filteredArticles;
    return filteredArticles.filter((a) => a.id !== heroArticle.id);
  }, [filteredArticles, heroArticle]);

  const renderHeroCard = () => {
    if (!heroArticle) return null;
    const isSaved = savedIds.includes(heroArticle.id);
    const catColor = CATEGORY_COLORS[heroArticle.category] || HD.tealPrimary;

    return (
      <View style={styles.heroWrap}>
        <TouchableOpacity
          activeOpacity={0.93}
          onPress={() => handleOpenArticle(heroArticle)}
          style={styles.heroCard}
        >
          {heroArticle.imageUrl ? (
            <Image
              source={{ uri: heroArticle.imageUrl }}
              style={styles.heroImage}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroImage}
            />
          )}

          {/* Modern dark editorial gradient scrim */}
          <LinearGradient
            colors={[
              "rgba(5, 59, 61, 0.25)",
              "rgba(5, 59, 61, 0.15)",
              "rgba(5, 36, 34, 0.92)",
            ]}
            locations={[0, 0.35, 1]}
            style={styles.heroScrim}
          />

          {/* Top Bar: Featured Pill + Floating Actions */}
          <View style={styles.heroTopRow}>
            <View style={styles.featuredBadge}>
              <Ionicons name="sparkles" size={11} color={HD.goldBright} />
              <Text style={styles.featuredBadgeText}>FEATURED</Text>
            </View>

            <View style={styles.heroActions}>
              <TouchableOpacity
                onPress={() => handleShareArticle(heroArticle)}
                style={styles.heroActionBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleToggleBookmark(heroArticle.id)}
                style={[styles.heroActionBtn, isSaved && styles.heroActionBtnActive]}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons
                  name={isSaved ? "bookmark" : "bookmark-outline"}
                  size={16}
                  color={isSaved ? HD.tealDeep : "#FFFFFF"}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Bottom Content */}
          <View style={styles.heroBottomContent}>
            <View style={styles.heroCategoryRow}>
              <View style={[styles.heroCatPill, { backgroundColor: catColor }]}>
                <Text style={styles.heroCatText}>{heroArticle.category}</Text>
              </View>
              <Text style={styles.heroMetaText}>
                {formatTimeAgo(heroArticle.createdAt)} • {heroArticle.readTime}
              </Text>
            </View>

            <Text style={styles.heroTitle} numberOfLines={3}>
              {heroArticle.title}
            </Text>

            <View style={styles.heroSourceRow}>
              <View style={styles.heroSourcePill}>
                <Ionicons name="newspaper-outline" size={12} color={HD.goldBright} />
                <Text style={styles.heroSourceText} numberOfLines={1}>
                  {heroArticle.source}
                </Text>
              </View>
              <View style={styles.heroReadCue}>
                <Text style={styles.heroReadCueText}>Read</Text>
                <Ionicons name="arrow-forward" size={12} color={HD.goldBright} />
              </View>
            </View>
          </View>
        </TouchableOpacity>

        {/* Section divider header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeaderTitle}>Latest Stories</Text>
          <View style={styles.sectionHeaderRule} />
          <Text style={styles.sectionHeaderCount}>{remainingArticles.length}</Text>
        </View>
      </View>
    );
  };

  const renderArticleCard = ({ item }: { item: NewsArticle }) => {
    const isSaved = savedIds.includes(item.id);
    const catColor = CATEGORY_COLORS[item.category] || HD.tealPrimary;

    return (
      <TouchableOpacity
        style={styles.articleCard}
        activeOpacity={0.86}
        onPress={() => handleOpenArticle(item)}
      >
        <View style={styles.articleMainRow}>
          {/* Text Column */}
          <View style={styles.articleTextCol}>
            <View style={styles.articleTopMeta}>
              <View style={[styles.catBadge, { backgroundColor: `${catColor}14`, borderColor: `${catColor}30` }]}>
                <View style={[styles.catDot, { backgroundColor: catColor }]} />
                <Text style={[styles.catBadgeText, { color: catColor }]}>
                  {item.category}
                </Text>
              </View>
              <Text style={styles.timeText}>{formatTimeAgo(item.createdAt)}</Text>
            </View>

            <Text style={styles.articleTitle} numberOfLines={2}>
              {item.title}
            </Text>

            <Text style={styles.articleSummary} numberOfLines={2}>
              {item.summary}
            </Text>
          </View>

          {/* Thumbnail */}
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.articleThumb}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.articleThumbFallback, { backgroundColor: `${catColor}12`, borderColor: `${catColor}26` }]}>
              <Ionicons name="newspaper-outline" size={24} color={catColor} />
            </View>
          )}
        </View>

        {/* Clean Footer */}
        <View style={styles.articleFooter}>
          <View style={styles.sourceWrap}>
            <Text style={styles.sourceText} numberOfLines={1}>
              {item.source}
            </Text>
            <View style={styles.metaDot} />
            <Text style={styles.readTimeText}>{item.readTime}</Text>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity
              onPress={() => handleShareArticle(item)}
              style={styles.actionCircleBtn}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="share-social-outline" size={15} color={HD.inkMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleToggleBookmark(item.id)}
              style={[
                styles.actionCircleBtn,
                isSaved && styles.actionCircleBtnSaved,
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons
                name={isSaved ? "bookmark" : "bookmark-outline"}
                size={15}
                color={isSaved ? HD.tealPrimary : HD.inkMuted}
              />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const isSelectedArticleSaved = selectedArticle ? savedIds.includes(selectedArticle.id) : false;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={HD.canvas} />

      {/* Modern Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle}>Islamic News</Text>
            <View style={styles.liveCountPill}>
              <View style={styles.liveDot} />
              <Text style={styles.liveCountText}>{articles.length}</Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>Global Ummah & Community Briefings</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[styles.headerIconBtn, showSearchBar && styles.headerIconBtnActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setShowSearchBar((prev) => {
                if (prev) setSearch("");
                return !prev;
              });
            }}
            activeOpacity={0.75}
          >
            <Ionicons
              name={showSearchBar ? "close" : "search-outline"}
              size={20}
              color={showSearchBar ? "#FFFFFF" : HD.tealPrimary}
            />
          </TouchableOpacity>

          {isSuperAdmin && (
            <TouchableOpacity
              style={[styles.headerIconBtn, styles.adminBtn]}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push("/manage-news");
              }}
              activeOpacity={0.78}
            >
              <Ionicons name="create-outline" size={19} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Expandable Search Bar */}
      {showSearchBar && (
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={HD.tealPrimary} style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search headlines, topics, or sources..."
            placeholderTextColor={HD.inkSubtle}
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
            autoFocus
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")} style={{ padding: 4 }}>
              <Ionicons name="close-circle" size={17} color={HD.inkSubtle} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Horizontal Category Filter Bar */}
      <View style={styles.categoryBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          {NEWS_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.chipPill, isSelected && styles.chipPillActive]}
                activeOpacity={0.78}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedCategory(cat);
                }}
              >
                <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}

          {/* Saved Bookmarks Chip */}
          <TouchableOpacity
            style={[
              styles.chipPill,
              styles.savedChip,
              selectedCategory === "Saved" && styles.chipPillActive,
            ]}
            activeOpacity={0.78}
            onPress={() => {
              void Haptics.selectionAsync();
              setSelectedCategory("Saved");
            }}
          >
            <Ionicons
              name={selectedCategory === "Saved" ? "bookmark" : "bookmark-outline"}
              size={13}
              color={selectedCategory === "Saved" ? "#FFFFFF" : HD.goldDeep}
              style={{ marginRight: 5 }}
            />
            <Text
              style={[
                styles.chipText,
                { color: selectedCategory === "Saved" ? "#FFFFFF" : HD.goldDeep },
                selectedCategory === "Saved" && styles.chipTextActive,
              ]}
            >
              Saved{savedIds.length > 0 ? ` (${savedIds.length})` : ""}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Main Feed */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={HD.tealPrimary} />
          <Text style={styles.loadingText}>Loading latest stories...</Text>
        </View>
      ) : (
        <FlatList
          data={remainingArticles}
          keyExtractor={(item) => item.id}
          renderItem={renderArticleCard}
          ListHeaderComponent={renderHeroCard}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Platform.OS === "ios" ? Math.max(insets.bottom, 16) + 84 : 28 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={HD.tealPrimary}
              colors={[HD.tealPrimary, HD.gold]}
            />
          }
          ListEmptyComponent={
            !heroArticle ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons
                    name={selectedCategory === "Saved" ? "bookmark-outline" : "newspaper-outline"}
                    size={28}
                    color={HD.tealPrimary}
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {selectedCategory === "Saved"
                    ? "No Saved Stories Yet"
                    : search.trim()
                    ? "No Matching Articles"
                    : "No Stories Available"}
                </Text>
                <Text style={styles.emptySub}>
                  {selectedCategory === "Saved"
                    ? "Tap the bookmark icon on any story to save it for offline reading."
                    : search.trim()
                    ? `Try a different keyword instead of "${search}".`
                    : "Pull down to refresh and check for new updates."}
                </Text>
              </View>
            ) : null
          }
        />
      )}

      {/* Modern Full-Screen Editorial Article Reader Modal */}
      <Modal
        visible={!!selectedArticle}
        animationType="slide"
        onRequestClose={() => setSelectedArticle(null)}
      >
        {selectedArticle && (
          <View style={styles.readerContainer}>
            <StatusBar style="light" />
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 90 }}
            >
              {/* Hero Cover */}
              <View style={styles.readerHeroWrap}>
                {selectedArticle.imageUrl ? (
                  <Image
                    source={{ uri: selectedArticle.imageUrl }}
                    style={styles.readerHeroImage}
                    resizeMode="cover"
                  />
                ) : (
                  <LinearGradient
                    colors={[HD.tealBright, HD.tealPrimary, HD.tealDeep]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.readerHeroImage}
                  />
                )}
                <LinearGradient
                  colors={["rgba(5, 36, 34, 0.58)", "transparent", "rgba(5, 36, 34, 0.72)"]}
                  style={StyleSheet.absoluteFill}
                />

                {/* Floating Reader Controls */}
                <View style={[styles.readerTopBar, { top: Math.max(insets.top, 12) + 6 }]}>
                  <TouchableOpacity
                    onPress={() => setSelectedArticle(null)}
                    style={styles.readerControlBtn}
                    activeOpacity={0.78}
                  >
                    <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                  </TouchableOpacity>

                  <View style={styles.readerTopRight}>
                    <TouchableOpacity
                      onPress={() => handleShareArticle(selectedArticle)}
                      style={styles.readerControlBtn}
                      activeOpacity={0.78}
                    >
                      <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleToggleBookmark(selectedArticle.id)}
                      style={[
                        styles.readerControlBtn,
                        isSelectedArticleSaved && styles.readerControlBtnActive,
                      ]}
                      activeOpacity={0.78}
                    >
                      <Ionicons
                        name={isSelectedArticleSaved ? "bookmark" : "bookmark-outline"}
                        size={19}
                        color={isSelectedArticleSaved ? HD.tealDeep : "#FFFFFF"}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Category badge over image bottom */}
                <View style={styles.readerCatWrap}>
                  <View
                    style={[
                      styles.heroCatPill,
                      {
                        backgroundColor:
                          CATEGORY_COLORS[selectedArticle.category] || HD.tealPrimary,
                      },
                    ]}
                  >
                    <Text style={styles.heroCatText}>{selectedArticle.category}</Text>
                  </View>
                </View>
              </View>

              {/* Reader Article Body */}
              <View style={styles.readerBodyCard}>
                <Text style={styles.readerTitle}>{selectedArticle.title}</Text>

                {/* Metadata Strip */}
                <View style={styles.readerMetaStrip}>
                  <View style={styles.readerMetaItem}>
                    <Ionicons name="newspaper-outline" size={14} color={HD.tealPrimary} />
                    <Text style={styles.readerMetaText} numberOfLines={1}>
                      {selectedArticle.source}
                    </Text>
                  </View>
                  <View style={styles.metaDot} />
                  <Text style={styles.readerMetaTextMuted}>
                    {formatTimeAgo(selectedArticle.createdAt)}
                  </Text>
                  <View style={styles.metaDot} />
                  <Text style={styles.readerMetaTextMuted}>
                    {selectedArticle.readTime}
                  </Text>
                </View>

                {/* Summary Callout */}
                <View style={styles.readerSummaryBox}>
                  <Text style={styles.readerSummaryText}>{selectedArticle.summary}</Text>
                </View>

                {/* Full Content */}
                <Text style={styles.readerContentText}>
                  {selectedArticle.content || selectedArticle.summary}
                </Text>
              </View>
            </ScrollView>

            {/* Fixed Bottom Reader Action Bar */}
            <View
              style={[
                styles.readerBottomBar,
                { paddingBottom: Math.max(insets.bottom, 12) + 6 },
              ]}
            >
              <TouchableOpacity
                onPress={() => handleToggleBookmark(selectedArticle.id)}
                activeOpacity={0.82}
                style={[
                  styles.readerSecondaryBtn,
                  isSelectedArticleSaved && styles.readerSecondaryBtnSaved,
                ]}
              >
                <Ionicons
                  name={isSelectedArticleSaved ? "bookmark" : "bookmark-outline"}
                  size={18}
                  color={isSelectedArticleSaved ? HD.tealPrimary : HD.ink}
                />
                <Text
                  style={[
                    styles.readerSecondaryBtnText,
                    isSelectedArticleSaved && { color: HD.tealPrimary },
                  ]}
                >
                  {isSelectedArticleSaved ? "Saved" : "Save"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleShareArticle(selectedArticle)}
                activeOpacity={0.85}
                style={styles.readerPrimaryBtn}
              >
                <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
                <Text style={styles.readerPrimaryBtnText}>Share Story</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerLeft: {
    flex: 1,
    paddingRight: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 22,
    color: HD.ink,
  },
  liveCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: HD.tealBright,
  },
  liveCountText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11,
    color: HD.tealPrimary,
  },
  headerSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkSubtle,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconBtnActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  adminBtn: {
    backgroundColor: HD.tealDeep,
    borderColor: HD.tealDeep,
  },

  // Search
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HD.surface,
    marginHorizontal: 18,
    marginBottom: 10,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: Platform.OS === "ios" ? 10 : 7,
    borderWidth: 1,
    borderColor: HD.tealBorder,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 13.5,
    color: HD.ink,
    padding: 0,
  },

  // Category Chips
  categoryBar: {
    marginBottom: 10,
  },
  categoryScroll: {
    paddingHorizontal: 18,
    gap: 8,
    paddingVertical: 2,
  },
  chipPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: HD.surface,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  savedChip: {
    backgroundColor: HD.goldSoft,
    borderColor: HD.goldBorder,
  },
  chipPillActive: {
    backgroundColor: HD.tealPrimary,
    borderColor: HD.tealPrimary,
  },
  chipText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12,
    color: HD.inkMuted,
  },
  chipTextActive: {
    color: "#FFFFFF",
  },

  // Feed
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: HD.inkMuted,
  },

  // Hero Editorial Card
  heroWrap: {
    marginBottom: 6,
  },
  heroCard: {
    height: 256,
    borderRadius: 24,
    overflow: "hidden",
    position: "relative",
    backgroundColor: HD.tealDeep,
    borderWidth: 1,
    borderColor: "rgba(9, 84, 86, 0.18)",
    marginBottom: 18,
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  featuredBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(5, 36, 34, 0.65)",
    borderWidth: 1,
    borderColor: "rgba(238, 208, 130, 0.5)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  featuredBadgeText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10,
    color: HD.goldBright,
    letterSpacing: 0.7,
  },
  heroActions: {
    flexDirection: "row",
    gap: 8,
  },
  heroActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(5, 36, 34, 0.55)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroActionBtnActive: {
    backgroundColor: HD.goldBright,
    borderColor: HD.gold,
  },
  heroBottomContent: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
  },
  heroCategoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  heroCatPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  heroCatText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10,
    color: "#FFFFFF",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  heroMetaText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.85)",
  },
  heroTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 19,
    lineHeight: 25,
    color: "#FFFFFF",
    marginBottom: 10,
  },
  heroSourceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroSourcePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
    paddingRight: 10,
  },
  heroSourceText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 11.5,
    color: "rgba(255, 255, 255, 0.88)",
  },
  heroReadCue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(238,208,130,0.4)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  heroReadCueText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: HD.goldBright,
  },

  // Section divider
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  sectionHeaderTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14,
    color: HD.tealRich,
    letterSpacing: 0.2,
  },
  sectionHeaderRule: {
    flex: 1,
    height: 1,
    backgroundColor: HD.cardBorder,
  },
  sectionHeaderCount: {
    fontFamily: "Poppins_700Bold",
    fontSize: 11.5,
    color: HD.inkSubtle,
  },

  // Compact Editorial Story Cards
  articleCard: {
    backgroundColor: HD.surface,
    borderRadius: 20,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HD.cardBorder,
  },
  articleMainRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  articleTextCol: {
    flex: 1,
  },
  articleTopMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 7,
  },
  catBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  catDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  catBadgeText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 10,
    letterSpacing: 0.2,
  },
  timeText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 10.8,
    color: HD.inkSubtle,
  },
  articleTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 14.5,
    lineHeight: 20,
    color: HD.ink,
    marginBottom: 4,
  },
  articleSummary: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: HD.inkMuted,
  },
  articleThumb: {
    width: 88,
    height: 88,
    borderRadius: 14,
    backgroundColor: HD.tealSoft,
    marginTop: 2,
  },
  articleThumbFallback: {
    width: 88,
    height: 88,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  articleFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF3F1",
  },
  sourceWrap: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 8,
  },
  sourceText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: HD.tealRich,
    flexShrink: 1,
  },
  metaDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: HD.gold,
    marginHorizontal: 7,
  },
  readTimeText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: HD.inkSubtle,
  },
  cardActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionCircleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  actionCircleBtnSaved: {
    backgroundColor: HD.tealSoft,
    borderColor: HD.tealBorder,
  },

  // Empty State
  emptyCard: {
    backgroundColor: HD.surface,
    borderRadius: 22,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: HD.cardBorder,
    marginTop: 16,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: HD.tealSoft,
    borderWidth: 1,
    borderColor: HD.tealBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: HD.ink,
    marginBottom: 4,
  },
  emptySub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12.5,
    color: HD.inkMuted,
    textAlign: "center",
    lineHeight: 18,
  },

  // Full-Screen Article Reader
  readerContainer: {
    flex: 1,
    backgroundColor: HD.canvas,
  },
  readerHeroWrap: {
    width: "100%",
    height: 290,
    position: "relative",
    backgroundColor: HD.tealDeep,
  },
  readerHeroImage: {
    width: "100%",
    height: "100%",
  },
  readerTopBar: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  readerTopRight: {
    flexDirection: "row",
    gap: 10,
  },
  readerControlBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(5, 36, 34, 0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  readerControlBtnActive: {
    backgroundColor: HD.goldBright,
    borderColor: HD.gold,
  },
  readerCatWrap: {
    position: "absolute",
    left: 20,
    bottom: 34,
  },
  readerBodyCard: {
    backgroundColor: HD.canvas,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -22,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  readerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 22,
    lineHeight: 30,
    color: HD.ink,
    marginBottom: 12,
  },
  readerMetaStrip: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    paddingBottom: 14,
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: HD.cardBorder,
  },
  readerMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  readerMetaText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 12.5,
    color: HD.tealRich,
  },
  readerMetaTextMuted: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: HD.inkSubtle,
  },
  readerSummaryBox: {
    backgroundColor: HD.tealSoft,
    borderLeftWidth: 4,
    borderLeftColor: HD.tealPrimary,
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
  },
  readerSummaryText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    lineHeight: 22,
    color: HD.tealDeep,
  },
  readerContentText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 15,
    lineHeight: 25,
    color: HD.ink,
  },
  readerBottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: HD.surface,
    borderTopWidth: 1,
    borderTopColor: HD.cardBorder,
  },
  readerSecondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: HD.canvas,
    borderWidth: 1,
    borderColor: HD.cardBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  readerSecondaryBtnSaved: {
    backgroundColor: HD.tealSoft,
    borderColor: HD.tealBorder,
  },
  readerSecondaryBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: HD.ink,
  },
  readerPrimaryBtn: {
    flex: 1.5,
    height: 48,
    borderRadius: 14,
    backgroundColor: HD.tealPrimary,
    borderWidth: 1,
    borderColor: HD.tealRich,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  readerPrimaryBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
  },
});
