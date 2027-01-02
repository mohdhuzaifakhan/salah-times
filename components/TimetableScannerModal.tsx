import React, { useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  SafeAreaView,
  Platform,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import Colors from "@/constants/colors";
import { showCustomAlert } from "@/lib/custom-alert";
import {
  Timetable,
  PRAYER_NAMES,
  PRAYER_ORDER,
  RAMADAN_TIMES_ORDER,
  OTHER_TIMES_ORDER,
} from "@/lib/types";
import {
  ExtractedTimetable,
  parseTimetableFromText,
  recognizeTimetableText,
} from "@/lib/timetable-ocr";

const ALL_KEYS: (keyof Timetable)[] = [
  ...PRAYER_ORDER,
  ...RAMADAN_TIMES_ORDER,
  ...OTHER_TIMES_ORDER,
];

interface TimetableScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onApply: (extracted: ExtractedTimetable) => void;
}

export function TimetableScannerModal({
  visible,
  onClose,
  onApply,
}: TimetableScannerModalProps) {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [rawText, setRawText] = useState("");
  const [extracted, setExtracted] = useState<ExtractedTimetable>({});
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [showRawEditor, setShowRawEditor] = useState(false);

  useEffect(() => {
    if (visible) {
      setImageUri(null);
      setScanning(false);
      setRawText("");
      setExtracted({});
      setOcrNotice(null);
      setShowRawEditor(false);
    }
  }, [visible]);

  const runOCR = async (uri: string) => {
    setScanning(true);
    setOcrNotice(null);
    try {
      const result = await recognizeTimetableText(uri);
      if (result.source === "native-mlkit" && result.text.trim()) {
        setRawText(result.text);
        const parsed = parseTimetableFromText(result.text);
        setExtracted(parsed);
        const count = Object.keys(parsed).length;
        if (count === 0) {
          setOcrNotice(
            "Text was scanned, but no prayer times matched automatically. Review or edit the text below and tap Extract Times."
          );
          setShowRawEditor(true);
        } else {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      } else {
        setOcrNotice(
          result.error ||
            "Automatic on-device OCR is not available in this build. Paste or type the board text below to auto-fill times."
        );
        setShowRawEditor(true);
      }
    } finally {
      setScanning(false);
    }
  };

  const handleCaptureCamera = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      showCustomAlert(
        "Camera Permission Needed",
        "Please allow camera access to photograph the masjid timetable board."
      );
      return;
    }

    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.9,
    });

    if (!res.canceled && res.assets[0]?.uri) {
      const uri = res.assets[0].uri;
      setImageUri(uri);
      await runOCR(uri);
    }
  };

  const handlePickGallery = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showCustomAlert(
        "Gallery Permission Needed",
        "Please allow photo library access to select a timetable image."
      );
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.9,
    });

    if (!res.canceled && res.assets[0]?.uri) {
      const uri = res.assets[0].uri;
      setImageUri(uri);
      await runOCR(uri);
    }
  };

  const handleExtractFromRawText = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!rawText.trim()) {
      showCustomAlert("No Text", "Please enter or paste the timetable text first.");
      return;
    }
    const parsed = parseTimetableFromText(rawText);
    setExtracted(parsed);
    const count = Object.keys(parsed).length;
    if (count === 0) {
      showCustomAlert(
        "No Times Found",
        "Could not detect prayer times. Example format:\nFajr 5:30 AM\nZuhr 1:15 PM\nAsr 4:45 PM\nMaghrib 5:40 PM\nIsha 7:30 PM"
      );
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setOcrNotice(null);
    }
  };

  const updateExtractedTime = (key: keyof Timetable, value: string) => {
    const current = extracted[key];
    if (!current) return;
    let cleaned = value.replace(/[^0-9:]/g, "");
    if (cleaned.length === 2 && !cleaned.includes(":") && value.length > current.time.length) {
      cleaned = cleaned + ":";
    }
    if (cleaned.length > 5) cleaned = cleaned.slice(0, 5);
    setExtracted({
      ...extracted,
      [key]: {
        ...current,
        time: cleaned,
      },
    });
  };

  const toggleExtractedAMPM = (key: keyof Timetable, ampm: "AM" | "PM") => {
    const current = extracted[key];
    if (!current) return;
    void Haptics.selectionAsync();
    setExtracted({
      ...extracted,
      [key]: {
        ...current,
        ampm,
      },
    });
  };

  const detectedKeys = ALL_KEYS.filter((k) => Boolean(extracted[k]));

  const handleApply = () => {
    if (detectedKeys.length === 0) {
      showCustomAlert("Nothing to Apply", "Scan a timetable board or extract times first.");
      return;
    }
    for (const key of detectedKeys) {
      const entry = extracted[key];
      if (!entry || !/^\d{2}:\d{2}$/.test(entry.time)) {
        showCustomAlert(
          "Invalid Time",
          `Please verify ${PRAYER_NAMES[key]} time (use HH:MM format).`
        );
        return;
      }
      const [h, m] = entry.time.split(":").map(Number);
      if (h < 1 || h > 12 || m < 0 || m > 59) {
        showCustomAlert(
          "Invalid Time",
          `${PRAYER_NAMES[key]} must be between 01:00 and 12:59.`
        );
        return;
      }
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onApply(extracted);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan Time Board</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Capture Actions */}
          <View style={styles.captureCard}>
            <Text style={styles.captureKicker}>TIMETABLE SCANNER</Text>
            <Text style={styles.captureTitle}>Photograph the Masjid Board</Text>
            <Text style={styles.captureSub}>
              Crop tightly around the prayer timings in good lighting for best accuracy.
            </Text>

            <View style={styles.captureBtnRow}>
              <TouchableOpacity
                style={styles.primaryCaptureBtn}
                activeOpacity={0.85}
                onPress={handleCaptureCamera}
              >
                <Ionicons name="camera-outline" size={19} color={Colors.primary} />
                <Text style={styles.primaryCaptureBtnText}>Take Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryCaptureBtn}
                activeOpacity={0.85}
                onPress={handlePickGallery}
              >
                <Ionicons name="images-outline" size={19} color="#FFFFFF" />
                <Text style={styles.secondaryCaptureBtnText}>Gallery</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Image Preview */}
          {imageUri && (
            <View style={styles.previewCard}>
              <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
              {scanning && (
                <View style={styles.scanningOverlay}>
                  <ActivityIndicator size="large" color="#FFFFFF" />
                  <Text style={styles.scanningText}>Reading timetable board...</Text>
                </View>
              )}
            </View>
          )}

          {/* OCR Notice Banner */}
          {ocrNotice && (
            <View style={styles.noticeBox}>
              <Ionicons name="information-circle-outline" size={19} color={Colors.accentMuted} />
              <Text style={styles.noticeText}>{ocrNotice}</Text>
            </View>
          )}

          {/* Paste / Review Raw Text Section */}
          <TouchableOpacity
            style={styles.rawToggleRow}
            activeOpacity={0.8}
            onPress={() => setShowRawEditor((v) => !v)}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
              <Text style={styles.rawToggleText}>
                {showRawEditor ? "Hide Board Text Editor" : "Paste / Edit Extracted Text"}
              </Text>
            </View>
            <Ionicons
              name={showRawEditor ? "chevron-up" : "chevron-down"}
              size={18}
              color={Colors.textSecondary}
            />
          </TouchableOpacity>

          {showRawEditor && (
            <View style={styles.rawEditorCard}>
              <TextInput
                style={styles.rawInput}
                multiline
                placeholder={"Example:\nFajr 5:30 AM\nZuhr 1:15 PM\nAsr 4:45 PM\nMaghrib 5:40 PM\nIsha 7:30 PM\nJummah 1:30 PM"}
                placeholderTextColor={Colors.textMuted}
                value={rawText}
                onChangeText={setRawText}
                textAlignVertical="top"
              />
              <TouchableOpacity
                style={styles.extractBtn}
                activeOpacity={0.85}
                onPress={handleExtractFromRawText}
              >
                <Ionicons name="sparkles-outline" size={16} color="#FFFFFF" />
                <Text style={styles.extractBtnText}>Extract Prayer Times</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Verified Extracted Results */}
          {detectedKeys.length > 0 && (
            <View style={styles.resultsCard}>
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsTitle}>Review Extracted Times</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{detectedKeys.length} found</Text>
                </View>
              </View>
              <Text style={styles.resultsSub}>
                Double-check every time before applying it to the masjid timetable.
              </Text>

              {detectedKeys.map((key, idx) => {
                const item = extracted[key]!;
                const isLow = item.confidence === "low";
                return (
                  <View
                    key={key}
                    style={[
                      styles.resultRow,
                      idx === detectedKeys.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prayerLabel}>{PRAYER_NAMES[key]}</Text>
                      <View
                        style={[
                          styles.confBadge,
                          isLow ? styles.confBadgeWarn : styles.confBadgeOk,
                        ]}
                      >
                        <Text
                          style={[
                            styles.confBadgeText,
                            isLow ? styles.confBadgeTextWarn : styles.confBadgeTextOk,
                          ]}
                        >
                          {isLow ? "Check" : "Matched"}
                        </Text>
                      </View>
                    </View>

                    <TextInput
                      style={styles.timeInput}
                      value={item.time}
                      onChangeText={(val) => updateExtractedTime(key, val)}
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                    />

                    <View style={styles.ampmGroup}>
                      {(["AM", "PM"] as const).map((period) => (
                        <TouchableOpacity
                          key={period}
                          style={[
                            styles.ampmBtn,
                            item.ampm === period && styles.ampmBtnActive,
                          ]}
                          onPress={() => toggleExtractedAMPM(key, period)}
                        >
                          <Text
                            style={[
                              styles.ampmText,
                              item.ampm === period && styles.ampmTextActive,
                            ]}
                          >
                            {period}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                style={styles.applyBtn}
                activeOpacity={0.85}
                onPress={handleApply}
              >
                <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                <Text style={styles.applyBtnText}>Apply to Timetable</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  closeBtn: {
    padding: 6,
  },
  headerTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 19,
    color: Colors.text,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  captureCard: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  captureKicker: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.2,
    color: Colors.accentLight,
    marginBottom: 4,
  },
  captureTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 18,
    color: "#FFFFFF",
    lineHeight: 24,
  },
  captureSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.82)",
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 17,
  },
  captureBtnRow: {
    flexDirection: "row",
    gap: 10,
  },
  primaryCaptureBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 11,
  },
  primaryCaptureBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: Colors.primary,
  },
  secondaryCaptureBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  secondaryCaptureBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  previewCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
    backgroundColor: "#000",
  },
  previewImage: {
    width: "100%",
    height: 210,
  },
  scanningOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(9, 58, 43, 0.72)",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  scanningText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: "#F5EFE0",
    borderWidth: 1,
    borderColor: "#E5D8B8",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  noticeText: {
    flex: 1,
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  rawToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 12,
  },
  rawToggleText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: Colors.text,
  },
  rawEditorCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: 14,
  },
  rawInput: {
    minHeight: 130,
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 13,
    color: Colors.text,
    marginBottom: 10,
  },
  extractBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
  },
  extractBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  resultsCard: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
  },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  resultsTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 15,
    color: Colors.text,
  },
  countBadge: {
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  countBadgeText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: Colors.primary,
  },
  resultsSub: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 8,
  },
  prayerLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13.5,
    color: Colors.text,
  },
  confBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 6,
    marginTop: 2,
  },
  confBadgeOk: {
    backgroundColor: Colors.primarySoft,
  },
  confBadgeWarn: {
    backgroundColor: "#F5EFE0",
  },
  confBadgeText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 10,
  },
  confBadgeTextOk: {
    color: Colors.primary,
  },
  confBadgeTextWarn: {
    color: Colors.accentMuted,
  },
  timeInput: {
    width: 68,
    textAlign: "center",
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 7,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.text,
  },
  ampmGroup: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 10,
    padding: 2,
  },
  ampmBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ampmBtnActive: {
    backgroundColor: Colors.primary,
  },
  ampmText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 11,
    color: Colors.textSecondary,
  },
  ampmTextActive: {
    color: "#FFFFFF",
  },
  applyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 14,
  },
  applyBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
});
