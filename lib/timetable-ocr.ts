import { Timetable } from "./types";

export interface ExtractedPrayerTime {
  time: string; // "HH:MM" in 12-hour format
  ampm: "AM" | "PM";
  rawMatch: string;
  confidence: "high" | "medium" | "low";
}

export type ExtractedTimetable = Partial<Record<keyof Timetable, ExtractedPrayerTime>>;

export interface OCRResult {
  text: string;
  source: "native-mlkit" | "unavailable";
  error?: string;
}

const PRAYER_ALIASES: Record<keyof Timetable, string[]> = {
  fajr: ["fajr", "fajar", "fjr", "fajer", "subah", "फज्र", "फजर", "فجر", "صبح"],
  dhuhr: ["dhuhr", "zuhr", "zohr", "duhr", "zohar", "zuhar", "ज़ुहर", "जोहर", "जुहर", "ظہر", "ظهر"],
  asr: ["asr", "asar", "assr", "अस्र", "असर", "عصر"],
  maghrib: ["maghrib", "magrib", "maghreb", "मगरिब", "मग़रिब", "مغرب"],
  isha: ["isha", "ishaa", "esha", "eshaa", "ईशा", "इशा", "عشاء", "عشا"],
  jummah: ["jummah", "juma", "jumah", "jumma", "jumaah", "friday", "जुमा", "जुम्मा", "جمعہ", "جمعه"],
  sunrise: ["sunrise", "tulu", "shuruq", "सूर्योदय", "तुलू", "طلوع"],
  ishraq: ["ishraq", "ishrak", "इशराक", "اشراق"],
  chasht: ["chasht", "duha", "चाश्त", "چاشت"],
  zawal: ["zawal", "zawaal", "noon", "ज़वाल", "जवाल", "زوال"],
  tahajjud: ["tahajjud", "tahajud", "तहज्जुद", "تہجد"],
  sehri: ["sehri", "suhoor", "suhur", "सहरी", "سحری"],
  iftar: ["iftar", "iftaar", "इफ्तार", "इफ़्तार", "افطار"],
  taraweeh: ["taraweeh", "tarawih", "तरावीह", "تراویح"],
};

const DIGIT_MAP: Record<string, string> = {
  // Devanagari
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
  // Arabic-Indic
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  // Extended Arabic-Indic / Urdu
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/**
 * Convert Hindi/Urdu/Arabic digits into standard ASCII digits
 * and normalize common OCR punctuation mistakes.
 */
export function normalizeOCRText(input: string): string {
  let out = input.replace(/[०-९٠-٩۰-۹]/g, (ch) => DIGIT_MAP[ch] ?? ch);
  // Common OCR confusion for colons inside times like "5.30" or "5;30"
  out = out.replace(/(\d{1,2})\s*[.;]\s*(\d{2})/g, "$1:$2");
  return out;
}

/**
 * Infer AM/PM for salah prayer times when a masjid board omits AM/PM.
 */
function inferAMPM(
  prayer: keyof Timetable,
  hour: number,
  explicit?: "AM" | "PM"
): { hour12: number; ampm: "AM" | "PM"; confidence: "high" | "medium" | "low" } {
  // If 24-hour format (>= 13 or 00)
  if (hour === 0) {
    return { hour12: 12, ampm: "AM", confidence: "high" };
  }
  if (hour >= 13 && hour <= 23) {
    return { hour12: hour - 12, ampm: "PM", confidence: "high" };
  }

  if (explicit) {
    return { hour12: hour, ampm: explicit, confidence: "high" };
  }

  switch (prayer) {
    case "fajr":
    case "sunrise":
    case "ishraq":
    case "chasht":
    case "tahajjud":
    case "sehri":
      return { hour12: hour, ampm: "AM", confidence: hour >= 2 && hour <= 11 ? "high" : "low" };
    case "zawal":
      return {
        hour12: hour,
        ampm: hour >= 11 && hour < 12 ? "AM" : "PM",
        confidence: hour >= 11 || hour === 12 || hour === 1 ? "medium" : "low",
      };
    case "dhuhr":
    case "jummah":
      return {
        hour12: hour,
        ampm: hour === 11 ? "AM" : "PM",
        confidence: hour >= 11 || (hour >= 1 && hour <= 3) ? "high" : "low",
      };
    case "asr":
    case "maghrib":
    case "iftar":
    case "isha":
    case "taraweeh":
      return {
        hour12: hour,
        ampm: "PM",
        confidence: hour >= 3 && hour <= 11 ? "high" : "low",
      };
    default:
      return { hour12: hour, ampm: "PM", confidence: "low" };
  }
}

const TIME_REGEX = /\b([01]?\d|2[0-3])\s*:\s*([0-5]\d)\s*(AM|PM|A\.M\.|P\.M\.)?\b/gi;

function extractTimeFromSegment(
  segment: string,
  prayer: keyof Timetable
): ExtractedPrayerTime | null {
  TIME_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  const matches: RegExpExecArray[] = [];
  while ((match = TIME_REGEX.exec(segment)) !== null) {
    matches.push(match);
  }
  if (matches.length === 0) return null;

  // Prefer the last time on a line when boards have two columns (Azan | Jamaat)
  const chosen = matches[matches.length - 1];
  const rawHour = parseInt(chosen[1], 10);
  const rawMin = chosen[2];
  const rawSuffix = chosen[3]?.replace(/\./g, "").toUpperCase();
  const explicit: "AM" | "PM" | undefined =
    rawSuffix === "AM" || rawSuffix === "PM" ? rawSuffix : undefined;

  if (rawHour > 23 || parseInt(rawMin, 10) > 59) return null;

  const { hour12, ampm, confidence } = inferAMPM(prayer, rawHour, explicit);
  const padHour = hour12.toString().padStart(2, "0");

  return {
    time: `${padHour}:${rawMin}`,
    ampm,
    rawMatch: chosen[0].trim(),
    confidence: matches.length > 1 && confidence === "high" ? "medium" : confidence,
  };
}

/**
 * Parse raw OCR text from a masjid timetable board into structured prayer times.
 * Supports English, Hindi/Devanagari, and Urdu/Arabic prayer labels.
 */
export function parseTimetableFromText(rawText: string): ExtractedTimetable {
  const normalized = normalizeOCRText(rawText);
  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const result: ExtractedTimetable = {};
  const prayerKeys = Object.keys(PRAYER_ALIASES) as (keyof Timetable)[];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineLower = line.toLowerCase();

    for (const key of prayerKeys) {
      if (result[key]) continue; // Already matched

      const aliases = PRAYER_ALIASES[key];
      const matchedAlias = aliases.find((alias) => lineLower.includes(alias.toLowerCase()));
      if (!matchedAlias) continue;

      // Try extracting a time from the same line first
      let extracted = extractTimeFromSegment(line, key);

      // If no time on the same line, check the next line (common in vertical boards)
      if (!extracted && i + 1 < lines.length) {
        extracted = extractTimeFromSegment(lines[i + 1], key);
        if (extracted) {
          extracted = {
            ...extracted,
            confidence: extracted.confidence === "high" ? "medium" : "low",
          };
        }
      }

      if (extracted) {
        result[key] = extracted;
      }
    }
  }

  return result;
}

/**
 * Attempt on-device OCR recognition using `expo-ocr-kit` (ML Kit on Android / Apple Vision on iOS).
 * Fails gracefully in Expo Go or when native OCR isn't linked yet so the app never crashes.
 */
export async function recognizeTimetableText(imageUri: string): Promise<OCRResult> {
  try {
    // Dynamic require so bundling & Expo Go continue to work cleanly without the native module
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ocrModule = require("expo-ocr-kit");
    if (ocrModule && typeof ocrModule.recognizeText === "function") {
      const result = await ocrModule.recognizeText(imageUri);
      const text = typeof result === "string" ? result : result?.text || "";
      return {
        text,
        source: "native-mlkit",
      };
    }
    return {
      text: "",
      source: "unavailable",
      error: "Native OCR module is not available in this build.",
    };
  } catch {
    return {
      text: "",
      source: "unavailable",
      error:
        "On-device OCR (expo-ocr-kit) is not installed in this build yet. You can paste or type the timetable text below to auto-fill all prayer times.",
    };
  }
}
