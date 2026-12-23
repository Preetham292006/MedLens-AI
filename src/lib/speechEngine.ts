/**
 * MedLens Browser Speech Synthesis Engine
 * Features:
 * - Word-boundary chunking to eliminate Web Speech API truncation bugs on long texts
 * - Strict locale-matching to prevent reading Indian language scripts with English voices
 * - Queue management with pause, resume, stop, and section-by-section playback
 */

export interface SpeechVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isDefault: boolean;
  isExactMatch: boolean;
}

export interface SpeechPlaybackState {
  isPlaying: boolean;
  isPaused: boolean;
  currentSectionId: string | null;
  speed: number;
  voiceName: string | null;
  error: string | null;
  voiceAvailable: boolean;
}

/**
 * Splits long clinical summaries into word-boundary chunks (150-200 chars).
 * Critical for Chrome/Edge/Firefox where utterances > 250 chars frequently pause or truncate silently.
 */
export function chunkTextAtWordBoundaries(text: string, maxChunkLength: number = 180): string[] {
  const clean = text
    .replace(/[#*`_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  const sentences = clean.split(/(?<=[.!?।\n])\s+/);
  const chunks: string[] = [];
  let currentChunk = "";

  for (const sentence of sentences) {
    if ((currentChunk + " " + sentence).trim().length <= maxChunkLength) {
      currentChunk = (currentChunk + " " + sentence).trim();
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
        currentChunk = "";
      }

      if (sentence.length <= maxChunkLength) {
        currentChunk = sentence;
      } else {
        // Sentence is longer than maxChunkLength: split by words
        const words = sentence.split(" ");
        for (const word of words) {
          if ((currentChunk + " " + word).trim().length <= maxChunkLength) {
            currentChunk = (currentChunk + " " + word).trim();
          } else {
            if (currentChunk) chunks.push(currentChunk);
            currentChunk = word;
          }
        }
      }
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}

/**
 * Queries available browser voices matching a specific target BCP-47 language locale.
 */
export function getAvailableVoicesForLocale(locale: string): {
  voices: SpeechVoiceOption[];
  hasNativeVoice: boolean;
} {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { voices: [], hasNativeVoice: false };
  }

  const allVoices = window.speechSynthesis.getVoices();
  const normalizedLocale = locale.toLowerCase().replace("_", "-");
  const langPrefix = normalizedLocale.split("-")[0];

  const matches: SpeechVoiceOption[] = [];

  for (const v of allVoices) {
    const vLang = v.lang.toLowerCase().replace("_", "-");
    const isExact = vLang === normalizedLocale;
    const isPrefix = vLang.startsWith(langPrefix);

    if (isExact || isPrefix) {
      matches.push({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        isDefault: v.default,
        isExactMatch: isExact,
      });
    }
  }

  // Sort exact matches first, then preferred natural voices
  matches.sort((a, b) => {
    if (a.isExactMatch && !b.isExactMatch) return -1;
    if (!a.isExactMatch && b.isExactMatch) return 1;
    return a.name.localeCompare(b.name);
  });

  return {
    voices: matches,
    hasNativeVoice: matches.length > 0,
  };
}

export class SpeechPlaybackManager {
  private queue: string[] = [];
  private currentChunkIndex: number = 0;
  private currentSectionId: string | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private speed: number = 1.0;
  private selectedVoiceURI: string | null = null;
  private currentLocale: string = "en-IN";
  private onStateChange?: (state: SpeechPlaybackState) => void;
  private isPaused: boolean = false;

  constructor(onStateChange?: (state: SpeechPlaybackState) => void) {
    this.onStateChange = onStateChange;
  }

  public setSpeed(speed: number) {
    this.speed = speed;
    if (this.currentUtterance) {
      this.currentUtterance.rate = speed;
    }
  }

  public setVoiceURI(uri: string | null) {
    this.selectedVoiceURI = uri;
  }

  public stop() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.queue = [];
    this.currentChunkIndex = 0;
    this.currentSectionId = null;
    this.currentUtterance = null;
    this.isPaused = false;

    this.notify({
      isPlaying: false,
      isPaused: false,
      currentSectionId: null,
      speed: this.speed,
      voiceName: this.selectedVoiceURI,
      error: null,
      voiceAvailable: true,
    });
  }

  public pause() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      this.isPaused = true;
      this.notify({
        isPlaying: true,
        isPaused: true,
        currentSectionId: this.currentSectionId,
        speed: this.speed,
        voiceName: this.selectedVoiceURI,
        error: null,
        voiceAvailable: true,
      });
    }
  }

  public resume() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      this.isPaused = false;
      this.notify({
        isPlaying: true,
        isPaused: false,
        currentSectionId: this.currentSectionId,
        speed: this.speed,
        voiceName: this.selectedVoiceURI,
        error: null,
        voiceAvailable: true,
      });
    }
  }

  public playSection(
    sectionId: string,
    text: string,
    locale: string,
    onFinish?: () => void
  ) {
    this.stop();
    this.currentLocale = locale;
    this.currentSectionId = sectionId;

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.notify({
        isPlaying: false,
        isPaused: false,
        currentSectionId: null,
        speed: this.speed,
        voiceName: null,
        error: "Text-to-speech is not supported by your browser environment.",
        voiceAvailable: false,
      });
      return;
    }

    const { hasNativeVoice, voices } = getAvailableVoicesForLocale(locale);

    // Strict Voice Safety Check: Never silently read an Indian script with an English voice
    if (!hasNativeVoice && !locale.startsWith("en")) {
      this.notify({
        isPlaying: false,
        isPaused: false,
        currentSectionId: null,
        speed: this.speed,
        voiceName: null,
        error: `Native voice synthesizer is not installed on this device for ${locale}. Audio playback is withheld to prevent incorrect pronunciation.`,
        voiceAvailable: false,
      });
      return;
    }

    this.queue = chunkTextAtWordBoundaries(text);
    this.currentChunkIndex = 0;

    if (this.queue.length === 0) return;

    this.notify({
      isPlaying: true,
      isPaused: false,
      currentSectionId: sectionId,
      speed: this.speed,
      voiceName: voices[0]?.name || null,
      error: null,
      voiceAvailable: true,
    });

    this.playNextChunk(locale, onFinish);
  }

  private playNextChunk(locale: string, onFinish?: () => void) {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      this.stop();
      return;
    }

    if (this.currentChunkIndex >= this.queue.length) {
      this.stop();
      onFinish?.();
      return;
    }

    const chunk = this.queue[this.currentChunkIndex];
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = locale;
    utterance.rate = this.speed;

    // Resolve matching voice if available
    const allVoices = window.speechSynthesis.getVoices();
    let voiceToUse = allVoices.find((v) => v.voiceURI === this.selectedVoiceURI);

    if (!voiceToUse) {
      const { voices } = getAvailableVoicesForLocale(locale);
      if (voices.length > 0) {
        voiceToUse = allVoices.find((v) => v.voiceURI === voices[0].voiceURI);
      }
    }

    if (voiceToUse) {
      utterance.voice = voiceToUse;
    }

    utterance.onend = () => {
      this.currentChunkIndex++;
      this.playNextChunk(locale, onFinish);
    };

    utterance.onerror = (e) => {
      // If cancelled intentionally via stop(), ignore error
      if (e.error === "canceled" || e.error === "interrupted") return;
      console.warn("[SpeechManager] Utterance error:", e.error);
      this.stop();
    };

    this.currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
  }

  private notify(state: SpeechPlaybackState) {
    this.onStateChange?.(state);
  }
}
