import { TranslationValidationResult } from "./translationTypes";
import { MedicalObservation, ECGAnalysis, PatientIntake } from "./types";

/**
 * Deterministic Clinical Translation Safety Validator
 * Verifies that clinical values, units, ECG intervals, medications,
 * and critical warnings are preserved verbatim with zero hallucinations.
 */

// Forbidden diagnostic assertions in translations
const FORBIDDEN_DIAGNOSES = [
  /\bdiagnosed with\b/i,
  /\byou have (?:stage \d|acute|severe|chronic)?\s*(?:cancer|leukemia|cirrhosis|heart attack|myocardial infarction|stroke|renal failure)\b/i,
  /\bwe prescribe\b/i,
  /\btake \d+\s*(?:mg|ml|tablets?)\b/i,
  /\bstop (?:taking )?your\b/i,
  /\bdiscontinue your\b/i,
  /\bconfirmed disease\b/i,
];

// Extract distinct numeric tokens (ignoring date years and formatting punctuation)
export function extractClinicalNumbers(text: string): string[] {
  if (!text) return [];
  // Strip dates like 2026-11-13, 17/11/2026, 17-11-2026 so date tokens are not flagged
  const cleanedText = text.replace(/\b\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/g, " ");
  // Match floats or integers like 10.2, 78, 156, 432, 0.45, <0.01, etc.
  const matches = cleanedText.match(/\b\d+(?:\.\d+)?\b/g) || [];
  return Array.from(new Set(matches));
}

// Extract clinical units
export function extractClinicalUnits(text: string): string[] {
  if (!text) return [];
  const unitPatterns = [
    /\bg\/dL\b/gi,
    /\bmg\/dL\b/gi,
    /\bmL\/min\b/gi,
    /\bmEq\/L\b/gi,
    /\bmmol\/L\b/gi,
    /\bng\/mL\b/gi,
    /\bpg\/mL\b/gi,
    /\bpmol\/L\b/gi,
    /\bIU\/L\b/gi,
    /\buL\b/gi,
    /\b\/\s*uL\b/gi,
    /\b\/\s*mcL\b/gi,
    /\bbpm\b/gi,
    /\bms\b/gi,
    /\bmm\/s\b/gi,
    /\bmm\/mV\b/gi,
    /\bdeg\b/gi,
  ];

  const found: string[] = [];
  for (const regex of unitPatterns) {
    const m = text.match(regex);
    if (m && m.length > 0) {
      found.push(m[0].trim());
    }
  }
  return Array.from(new Set(found));
}

export function validateClinicalTranslation(params: {
  originalText: string;
  translatedText: string;
  observations?: MedicalObservation[];
  ecgAnalysis?: ECGAnalysis;
  patient?: PatientIntake;
  criticalAlertCount?: number;
}): TranslationValidationResult {
  const { originalText, translatedText, observations, ecgAnalysis, patient, criticalAlertCount } = params;
  const discrepancies: string[] = [];

  if (!translatedText || translatedText.trim().length === 0) {
    return {
      passed: false,
      numericPreserved: false,
      unitsPreserved: false,
      intervalsPreserved: false,
      medicationsPreserved: false,
      criticalAlertsPreserved: false,
      unsupportedClaimsDetected: false,
      discrepancies: ["Translated text is empty."],
    };
  }

  // 1. Numeric preservation check
  const sourceNumbers = extractClinicalNumbers(originalText);
  const targetNumbers = extractClinicalNumbers(translatedText);
  const missingNumbers: string[] = [];

  for (const num of sourceNumbers) {
    // Only check numbers of clinical significance (length > 1 or float)
    if (num.length >= 2 || num.includes(".")) {
      if (!targetNumbers.includes(num) && !translatedText.includes(num)) {
        missingNumbers.push(num);
      }
    }
  }

  const numericPreserved = missingNumbers.length === 0;
  if (!numericPreserved) {
    discrepancies.push(`Missing clinical numbers in translation: ${missingNumbers.slice(0, 5).join(", ")}`);
  }

  // 2. Unit preservation check
  const sourceUnits = extractClinicalUnits(originalText);
  const missingUnits: string[] = [];

  for (const u of sourceUnits) {
    const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (!regex.test(translatedText)) {
      missingUnits.push(u);
    }
  }

  const unitsPreserved = missingUnits.length === 0;
  if (!unitsPreserved) {
    discrepancies.push(`Missing clinical units in translation: ${missingUnits.join(", ")}`);
  }

  // 3. ECG measurements preservation check
  let intervalsPreserved = true;
  if (ecgAnalysis?.measurements) {
    const ecg = ecgAnalysis.measurements;
    const requiredECGValues = [
      ecg.heartRate?.value,
      ecg.prInterval?.value,
      ecg.qrsDuration?.value,
      ecg.qtcInterval?.value,
    ].filter(Boolean) as string[];

    const missingECG: string[] = [];
    for (const val of requiredECGValues) {
      if (!translatedText.includes(val)) {
        missingECG.push(val);
      }
    }

    if (missingECG.length > 0) {
      intervalsPreserved = false;
      discrepancies.push(`Missing ECG measurement values: ${missingECG.join(", ")}`);
    }
  }

  // 4. Medication preservation check
  let medicationsPreserved = true;
  if (patient?.medications && patient.medications.length > 0) {
    const missingMeds: string[] = [];
    for (const med of patient.medications) {
      if (med.name && originalText.toLowerCase().includes(med.name.toLowerCase())) {
        // Medication name must appear verbatim (not altered)
        const medRegex = new RegExp(med.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        if (!medRegex.test(translatedText)) {
          missingMeds.push(med.name);
        }
      }
    }
    if (missingMeds.length > 0) {
      medicationsPreserved = false;
      discrepancies.push(`Missing patient medication names: ${missingMeds.join(", ")}`);
    }
  }

  // 5. Critical Alerts preservation check
  let criticalAlertsPreserved = true;
  if ((criticalAlertCount && criticalAlertCount > 0) || /CRITICAL|PANIC|ALERT|URGENT/i.test(originalText)) {
    const hasWarningIndicator = /CRITICAL|ALERT|URGENT|హెచ్చరిక|चेतावनी|எச்சரிக்கை|ಎಚ್ಚರಿಕೆ|മുന്നറിയിപ്പ്|ముఖ్యమైన/i.test(translatedText);
    if (!hasWarningIndicator) {
      criticalAlertsPreserved = false;
      discrepancies.push("Critical alert indicator was omitted in translated content.");
    }
  }

  // 6. Unsupported medical claim / hallucinated diagnosis detection
  let unsupportedClaimsDetected = false;
  for (const regex of FORBIDDEN_DIAGNOSES) {
    if (regex.test(translatedText)) {
      unsupportedClaimsDetected = true;
      discrepancies.push(`Unsupported diagnostic or prescribing statement detected: ${regex.source}`);
      break;
    }
  }

  const passed =
    numericPreserved &&
    unitsPreserved &&
    intervalsPreserved &&
    medicationsPreserved &&
    criticalAlertsPreserved &&
    !unsupportedClaimsDetected;

  return {
    passed,
    numericPreserved,
    unitsPreserved,
    intervalsPreserved,
    medicationsPreserved,
    criticalAlertsPreserved,
    unsupportedClaimsDetected,
    discrepancies,
  };
}
