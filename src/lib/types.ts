import { z } from "zod";

export type ProvenanceTier = 
  | 'PATIENT_PROVIDED' 
  | 'REPORT_EXTRACTED' 
  | 'AI_GENERATED' 
  | 'DERIVED_FROM_SOURCE' 
  | 'USER_VERIFIED';

export type RangeStatus = 'LOW' | 'NORMAL' | 'HIGH' | 'NOT_PROVIDED';

export type MedicalReportType =
  | 'HEMATOLOGY'
  | 'BIOCHEMISTRY'
  | 'LIVER_FUNCTION'
  | 'KIDNEY_FUNCTION'
  | 'LIPID_PROFILE'
  | 'THYROID_ENDOCRINE'
  | 'URINALYSIS'
  | 'CARDIAC_ECG'
  | 'CARDIAC_ECHO_ENZYMES'
  | 'RADIOLOGY_IMAGING'
  | 'COAGULATION_OTHER'
  | 'COMPREHENSIVE_CHECKUP'
  | 'GENERAL_LABORATORY'
  | 'UNKNOWN';

export type DocumentProcessingStatus =
  | 'UPLOADED'
  | 'CLASSIFYING'
  | 'EXTRACTING'
  | 'VALIDATING'
  | 'ANALYZING'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'NEEDS_MANUAL_REVIEW';

export interface Medication {
  name: string;
  dosage?: string;
  frequency?: string;
}

export interface PatientIntake {
  id: string;
  fullName: string;
  age: number;
  sex: 'Male' | 'Female' | 'Other' | 'Prefer not to say';
  symptoms: string[];
  existingConditions: string[];
  allergies: string[];
  medications: Medication[];
  notes?: string;
  provenance: 'PATIENT_PROVIDED';
  createdAt: string;
}

export interface AuditEntry {
  originalValue: string;
  newValue: string;
  field: string;
  verifiedBy: string;
  timestamp: string;
}

export interface ExtractedPatientMetadata {
  patientName?: string | null;
  age?: number | string | null;
  gender?: string | null;
  patientId?: string | null;
  labNumber?: string | null;
  reportDate?: string | null;
  referringDoctor?: string | null;
  laboratoryName?: string | null;
  confidence?: number;
}

export interface LabResult {
  id: string;
  panelCategory: string; // e.g. "Complete Blood Count (CBC)", "Metabolic Panel", "Thyroid Profile"
  testName: string;
  value: string; // Raw string value (e.g. "12.4", "<0.01", "Negative")
  numericValue: number | null; // Parsed numeric value for comparison if available
  unit: string;
  referenceRange: string | null; // MUST be null if missing in report
  referenceStatus: RangeStatus; // LOW, NORMAL, HIGH, or NOT_PROVIDED
  sourceReportName: string;
  date: string;
  observation?: string;
  confidence: number; // Extraction confidence (0.0 to 1.0)
  provenance: ProvenanceTier;
  isVerified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  originalExtractedValue?: string;
  auditTrail?: AuditEntry[];
}

/**
 * Universal Medical Observation structure.
 * Extends LabResult for seamless 100% backward compatibility while providing
 * full clinical provenance, document linkage, modality identification and audit metadata.
 */
export interface MedicalObservation extends LabResult {
  observationId: string;
  patientId?: string;
  documentId?: string;
  reportType: MedicalReportType;
  category: string;
  originalTestName: string;
  rangeStatus: RangeStatus;
  observationDate: string;
  extractionConfidence: number;
  sourcePage?: number | null;
  sourceLocation?: string | null;
  verificationStatus: 'UNVERIFIED' | 'USER_VERIFIED' | 'NEEDS_REVIEW';
  metadata?: Record<string, unknown>;
}

// ECG Specific Structures
export interface ECGMeasurement {
  name: string;
  value: string;
  numericValue: number | null;
  unit: string;
  normalRange?: string | null;
  status?: RangeStatus;
  confidence: number;
  clinicalNote?: string;
}

export interface ECGLeadInfo {
  leadName: 'I' | 'II' | 'III' | 'aVR' | 'aVL' | 'aVF' | 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6' | 'Rhythm';
  detected: boolean;
  signalQuality: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | 'UNREADABLE';
  noiseLevel: 'LOW' | 'MODERATE' | 'HIGH';
  baselineWander: boolean;
  amplitudeMv?: number | null;
}

export interface ECGCalibration {
  paperSpeedMmPerSec: number | null; // standard 25 mm/s
  voltageGainMmPerMv: number | null;  // standard 10 mm/mV
  gridDetected: boolean;
  isStandardCalibration: boolean;
  rawCalibrationText?: string;
}

export interface ECGAnalysis {
  documentId: string;
  sourceReportName: string;
  reportDate?: string;
  patientName?: string;
  
  // 1. Extracted Measurements (REPORT_EXTRACTED)
  measurements: {
    heartRate?: ECGMeasurement;
    prInterval?: ECGMeasurement;
    qrsDuration?: ECGMeasurement;
    qtInterval?: ECGMeasurement;
    qtcInterval?: ECGMeasurement;
    qtc?: ECGMeasurement;
    pAxis?: ECGMeasurement;
    qrsAxis?: ECGMeasurement;
    tAxis?: ECGMeasurement;
    rhythm?: ECGMeasurement;
  };

  // Calibration Info
  calibration: ECGCalibration;

  // Leads & Graph Analysis
  leads: ECGLeadInfo[];
  graphDetected: boolean;
  waveformQuality: 'CLEAR' | 'DEGRADED' | 'NOISY' | 'UNREADABLE';
  graphImageBase64?: string;
  graphImageUrl?: string;

  // 2. Machine-generated interpretation printed on the ECG report (DERIVED_FROM_SOURCE)
  sourceInterpretation: string | null;
  machineInterpretation?: string | null;

  // 3. AI-generated educational explanation (AI_GENERATED)
  aiExplanation: string;

  // Confidence & Verification Status
  confidence: number;
  verificationStatus: 'UNVERIFIED' | 'USER_VERIFIED' | 'NEEDS_REVIEW';
  clinicalDisclaimer: string;
  auditTrail?: AuditEntry[];
}

// Radiology / Imaging Specific Structures
export interface RadiologyFinding {
  documentId: string;
  sourceReportName: string;
  modality: 'X-RAY' | 'ULTRASOUND' | 'CT' | 'MRI' | 'DEXA' | 'MAMMOGRAPHY' | 'OTHER';
  anatomicalRegion: string;
  clinicalIndication?: string;
  technique?: string;
  findings: string[];
  impression: string;
  criticalAlert?: string | null;
  confidence: number;
  provenance: ProvenanceTier;
}

// Document Extraction Quality & Completeness Report
export interface DocumentExtractionQuality {
  documentName: string;
  detectedCategory: MedicalReportType;
  totalPages: number;
  pagesProcessed: number;
  totalObservationsDetected: number;
  observationsExtracted: number;
  observationsRequiringReview: number;
  extractionMethod: string;
  failedSections: string[];
  completionStatus: DocumentProcessingStatus;
  completenessPercentage: number;
  categoryBreakdown?: Record<string, number>;
  pageExtractionLog?: Array<{
    pageNumber: number;
    observationsFound: number;
    hasText: boolean;
  }>;
}

// Multi-Document Processing Item
export interface DocumentProcessItem {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  status: DocumentProcessingStatus;
  progressPercent: number;
  classifiedCategory: MedicalReportType;
  classificationConfidence: number;
  pageCount?: number;
  isMultiPage?: boolean;
  observations: MedicalObservation[];
  extractedPatientMetadata?: ExtractedPatientMetadata;
  ecgAnalysis?: ECGAnalysis;
  radiologyFindings?: RadiologyFinding;
  errorMessage?: string;
  warnings?: string[];
  rawText?: string;
  previewUrl?: string;
  diagnostics?: Record<string, unknown>;
  extractionQuality?: DocumentExtractionQuality;
}

export interface PatientSummary {
  text: string;
  readingLevel: string; // e.g. "6th-8th Grade (Plain Language)"
  generatedAt: string;
  safetyChecksPassed: boolean;
  disclaimer: string;
  keyPoints: string[];
  followUpQuestionsForDoctor: string[];
  provenance: 'AI_GENERATED';
  // Universal Multi-Report extensions
  processedDocuments?: Array<{
    fileName: string;
    reportType: MedicalReportType;
    status: DocumentProcessingStatus;
    observationCount: number;
  }>;
  ecgSummary?: string | null;
  imagingSummary?: string | null;
  abnormalCount?: number;
  criticalCount?: number;
  noRangeCount?: number;
  manualReviewCount?: number;
}

export interface PatientRecord {
  patient: PatientIntake;
  labResults: LabResult[];
  summary?: PatientSummary;
}

// Zod Validation Schemas
export const MedicationSchema = z.object({
  name: z.string().min(1, "Medication name is required"),
  dosage: z.string().optional(),
  frequency: z.string().optional(),
});

export const PatientIntakeSchema = z.object({
  id: z.string().default(() => Math.random().toString(36).substring(2, 11)),
  fullName: z.string().min(1, "Patient name is required"),
  age: z.number().int().min(0, "Age must be positive").max(130, "Age exceeds valid range"),
  sex: z.enum(['Male', 'Female', 'Other', 'Prefer not to say']),
  symptoms: z.array(z.string()).default([]),
  existingConditions: z.array(z.string()).default([]),
  allergies: z.array(z.string()).default([]),
  medications: z.array(MedicationSchema).default([]),
  notes: z.string().optional(),
  provenance: z.literal('PATIENT_PROVIDED').default('PATIENT_PROVIDED'),
  createdAt: z.string().default(() => new Date().toISOString()),
});

export const RawExtractedLabItemSchema = z.object({
  panelCategory: z.string().default("General Chemistry"),
  testName: z.string().min(1, "Test name is required"),
  value: z.string().min(1, "Value is required"),
  unit: z.string().default(""),
  referenceRange: z.string().nullable().optional(), // Must be null or omitted if absent
  date: z.string().default(new Date().toISOString().split('T')[0]),
  observation: z.string().optional(),
  confidence: z.number().min(0).max(1).default(0.95),
});

export const RawExtractionResponseSchema = z.object({
  reportDate: z.string().optional(),
  labName: z.string().optional(),
  results: z.array(RawExtractedLabItemSchema),
});

export const MedicalObservationSchema = z.object({
  observationId: z.string(),
  patientId: z.string().optional(),
  documentId: z.string().optional(),
  reportType: z.string(),
  category: z.string(),
  testName: z.string(),
  originalTestName: z.string(),
  value: z.string(),
  numericValue: z.number().nullable().optional(),
  unit: z.string().default(""),
  referenceRange: z.string().nullable().optional(),
  rangeStatus: z.enum(['LOW', 'NORMAL', 'HIGH', 'NOT_PROVIDED']),
  observationDate: z.string(),
  extractionConfidence: z.number().min(0).max(1).default(0.95),
  provenance: z.enum(['PATIENT_PROVIDED', 'REPORT_EXTRACTED', 'AI_GENERATED', 'DERIVED_FROM_SOURCE', 'USER_VERIFIED']),
  sourcePage: z.number().nullable().optional(),
  sourceLocation: z.string().nullable().optional(),
  verificationStatus: z.enum(['UNVERIFIED', 'USER_VERIFIED', 'NEEDS_REVIEW']).default('UNVERIFIED'),
  isVerified: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional(),
});

export const ECGMeasurementSchema = z.object({
  name: z.string(),
  value: z.string(),
  numericValue: z.number().nullable().optional(),
  unit: z.string().default(""),
  normalRange: z.string().nullable().optional(),
  status: z.enum(['LOW', 'NORMAL', 'HIGH', 'NOT_PROVIDED']).optional(),
  confidence: z.number().default(0.95),
  clinicalNote: z.string().optional(),
});

export const ECGAnalysisSchema = z.object({
  documentId: z.string(),
  sourceReportName: z.string(),
  reportDate: z.string().optional(),
  patientName: z.string().optional(),
  measurements: z.record(ECGMeasurementSchema.optional()),
  calibration: z.object({
    paperSpeedMmPerSec: z.number().nullable().optional(),
    voltageGainMmPerMv: z.number().nullable().optional(),
    gridDetected: z.boolean().default(false),
    isStandardCalibration: z.boolean().default(true),
    rawCalibrationText: z.string().optional(),
  }),
  leads: z.array(z.any()).default([]),
  graphDetected: z.boolean().default(false),
  waveformQuality: z.enum(['CLEAR', 'DEGRADED', 'NOISY', 'UNREADABLE']).default('CLEAR'),
  graphImageBase64: z.string().optional(),
  sourceInterpretation: z.string().nullable().optional(),
  machineInterpretation: z.string().nullable().optional(),
  aiExplanation: z.string(),
  confidence: z.number().default(0.95),
  verificationStatus: z.enum(['UNVERIFIED', 'USER_VERIFIED', 'NEEDS_REVIEW']).default('UNVERIFIED'),
  clinicalDisclaimer: z.string(),
});

// Re-export RAG & Chatbot types
export * from "./rag/types";


