/**
 * MedLens Centralized Multilingual Language Configuration
 * Supports major Indian languages and extensible for global languages.
 */

export interface LanguageConfig {
  code: string;
  locale: string;
  englishName: string;
  nativeName: string;
  scriptDirection: 'ltr' | 'rtl';
  isIndianLanguage: boolean;
  voiceKeywords: string[];
}

export const SUPPORTED_LANGUAGES: Record<string, LanguageConfig> = {
  en: {
    code: 'en',
    locale: 'en-IN',
    englishName: 'English',
    nativeName: 'English',
    scriptDirection: 'ltr',
    isIndianLanguage: false,
    voiceKeywords: ['en-in', 'en_in', 'english', 'india', 'natural'],
  },
  te: {
    code: 'te',
    locale: 'te-IN',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    scriptDirection: 'ltr',
    isIndianLanguage: true,
    voiceKeywords: ['te-in', 'te_in', 'telugu'],
  },
  hi: {
    code: 'hi',
    locale: 'hi-IN',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    scriptDirection: 'ltr',
    isIndianLanguage: true,
    voiceKeywords: ['hi-in', 'hi_in', 'hindi'],
  },
  ta: {
    code: 'ta',
    locale: 'ta-IN',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    scriptDirection: 'ltr',
    isIndianLanguage: true,
    voiceKeywords: ['ta-in', 'ta_in', 'tamil'],
  },
  kn: {
    code: 'kn',
    locale: 'kn-IN',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    scriptDirection: 'ltr',
    isIndianLanguage: true,
    voiceKeywords: ['kn-in', 'kn_in', 'kannada'],
  },
  ml: {
    code: 'ml',
    locale: 'ml-IN',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    scriptDirection: 'ltr',
    isIndianLanguage: true,
    voiceKeywords: ['ml-in', 'ml_in', 'malayalam'],
  },
};

export const DEFAULT_LANGUAGE = 'en';

export function getAllSupportedLanguages(): LanguageConfig[] {
  return Object.values(SUPPORTED_LANGUAGES);
}

export function getLanguageByCode(code: string): LanguageConfig {
  const normalized = code.toLowerCase().trim();
  return SUPPORTED_LANGUAGES[normalized] || SUPPORTED_LANGUAGES[DEFAULT_LANGUAGE];
}

export function isLanguageSupported(code: string): boolean {
  return Boolean(SUPPORTED_LANGUAGES[code.toLowerCase().trim()]);
}
