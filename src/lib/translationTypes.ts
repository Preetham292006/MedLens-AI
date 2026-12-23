import { z } from "zod";

export type ProvenanceTier = 'PATIENT_PROVIDED' | 'REPORT_EXTRACTED' | 'AI_GENERATED' | 'DERIVED_FROM_SOURCE' | 'USER_VERIFIED';
export type RangeStatus = 'LOW' | 'NORMAL' | 'HIGH' | 'NOT_PROVIDED';

export type ExplanationMode = "PATIENT_FRIENDLY" | "DETAILED_MEDICAL";

export interface SummarySectionItem {
  id: string;
  key: string;
  title: string;
  originalText: string;
  translatedText?: string;
  observationIds?: string[];
  isAbnormal?: boolean;
  isCritical?: boolean;
}

export interface TranslationValidationResult {
  passed: boolean;
  numericPreserved: boolean;
  unitsPreserved: boolean;
  intervalsPreserved: boolean;
  medicationsPreserved: boolean;
  criticalAlertsPreserved: boolean;
  unsupportedClaimsDetected: boolean;
  discrepancies: string[];
}

export interface TranslatedClinicalSummary {
  summaryId: string;
  patientId?: string;
  sourceLanguage: string;
  targetLanguage: string;
  locale: string;
  nativeLanguageName: string;
  explanationMode: ExplanationMode;
  sections: Record<string, SummarySectionItem>;
  fullTranslatedText: string;
  originalSummaryText: string;
  status: "SUCCESS" | "PARTIAL" | "FALLBACK" | "FAILED" | "UNAVAILABLE";
  validation: TranslationValidationResult;
  cached: boolean;
  translatedAt: string;
  provenance: ProvenanceTier;
  errorMessage?: string;
}

// Zod validation schemas
export const TranslateRequestSchema = z.object({
  patientId: z.string().optional(),
  targetLanguage: z.string().min(2).max(10),
  explanationMode: z.enum(["PATIENT_FRIENDLY", "DETAILED_MEDICAL"]).optional(),
  patient: z.any().optional(),
  observations: z.array(z.any()).optional(),
  ecgAnalysis: z.any().optional(),
  radiologyFindings: z.any().optional(),
  originalSummaryText: z.string().optional(),
  summaryVersion: z.string().optional(),
});

export type TranslateRequest = z.infer<typeof TranslateRequestSchema>;
