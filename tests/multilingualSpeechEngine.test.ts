import { describe, it, expect, beforeEach } from "vitest";
import { 
  translateClinicalSummary, 
  clearTranslationCache 
} from "@/lib/translationService";
import { 
  validateClinicalTranslation, 
  extractClinicalNumbers, 
  extractClinicalUnits 
} from "@/lib/translationValidator";
import { generateStructuredExplanation } from "@/lib/explanationGenerator";
import { 
  getAllSupportedLanguages, 
  getLanguageByCode, 
  isLanguageSupported 
} from "@/lib/languages";
import { 
  chunkTextAtWordBoundaries, 
  SpeechPlaybackManager 
} from "@/lib/speechEngine";
import { POST as translateHandler } from "@/app/api/translate/route";
import { SYNTHETIC_PATIENTS } from "@/lib/mockData";
import { MedicalObservation, ECGAnalysis, PatientIntake } from "@/lib/types";
import { NextRequest } from "next/server";

// Sample verified clinical observations
const mockLabObservations: MedicalObservation[] = [
  {
    id: "obs-1",
    observationId: "obs-1",
    patientId: "patient-1",
    reportType: "HEMATOLOGY",
    category: "Complete Blood Count",
    panelCategory: "Complete Blood Count",
    testName: "Hemoglobin",
    originalTestName: "Hemoglobin",
    value: "10.2",
    numericValue: 10.2,
    unit: "g/dL",
    referenceRange: "12.0 - 15.5",
    referenceStatus: "LOW",
    rangeStatus: "LOW",
    sourceReportName: "CBC_Report.txt",
    date: "2026-11-13",
    observationDate: "2026-11-13",
    confidence: 0.98,
    provenance: "REPORT_EXTRACTED",
    isVerified: true,
    verificationStatus: "USER_VERIFIED",
    extractionConfidence: 0.98,
  },
  {
    id: "obs-2",
    observationId: "obs-2",
    patientId: "patient-1",
    reportType: "KIDNEY_FUNCTION",
    category: "Renal Function",
    panelCategory: "Renal Function",
    testName: "Serum Potassium",
    originalTestName: "Potassium",
    value: "2.6",
    numericValue: 2.6,
    unit: "mmol/L",
    referenceRange: "3.5 - 5.0",
    referenceStatus: "LOW",
    rangeStatus: "LOW",
    sourceReportName: "KFT_Report.txt",
    date: "2026-11-13",
    observationDate: "2026-11-13",
    confidence: 0.97,
    provenance: "REPORT_EXTRACTED",
    isVerified: false,
    verificationStatus: "UNVERIFIED",
    extractionConfidence: 0.97,
  },
];

const mockECGAnalysis: ECGAnalysis = {
  documentId: "ecg-doc-1",
  sourceReportName: "12Lead_ECG.txt",
  reportDate: "2026-11-13",
  patientName: "Priya Sharma",
  measurements: {
    heartRate: {
      name: "Heart Rate",
      value: "78",
      numericValue: 78,
      unit: "bpm",
      normalRange: "60 - 100 bpm",
      status: "NORMAL",
      confidence: 0.98,
    },
    prInterval: {
      name: "PR Interval",
      value: "156",
      numericValue: 156,
      unit: "ms",
      normalRange: "120 - 200 ms",
      status: "NORMAL",
      confidence: 0.97,
    },
    qrsDuration: {
      name: "QRS Duration",
      value: "88",
      numericValue: 88,
      unit: "ms",
      normalRange: "60 - 110 ms",
      status: "NORMAL",
      confidence: 0.98,
    },
    qtcInterval: {
      name: "QTc (Corrected)",
      value: "432",
      numericValue: 432,
      unit: "ms",
      normalRange: "< 450 ms",
      status: "NORMAL",
      confidence: 0.96,
    },
    rhythm: {
      name: "Rhythm",
      value: "Normal Sinus Rhythm",
      numericValue: null,
      unit: "",
      confidence: 0.96,
    },
  },
  calibration: {
    paperSpeedMmPerSec: 25,
    voltageGainMmPerMv: 10,
    gridDetected: true,
    isStandardCalibration: true,
  },
  leads: [
    { leadName: "I", detected: true, signalQuality: "GOOD", noiseLevel: "LOW", baselineWander: false },
    { leadName: "II", detected: true, signalQuality: "GOOD", noiseLevel: "LOW", baselineWander: false },
  ],
  graphDetected: true,
  waveformQuality: "CLEAR",
  sourceInterpretation: "Normal electrocardiogram. Normal sinus rhythm.",
  aiExplanation: "Normal electrical conduction intervals.",
  confidence: 0.98,
  verificationStatus: "USER_VERIFIED",
  clinicalDisclaimer: "Educational use only.",
};

const mockPatient: PatientIntake = {
  id: "patient-1",
  fullName: "Priya Sharma",
  age: 48,
  sex: "Female",
  symptoms: ["Mild fatigue", "Occasional palpitations"],
  existingConditions: ["Hypertension"],
  allergies: ["Penicillin"],
  medications: [
    { name: "Metformin", dosage: "500 mg", frequency: "Daily" },
    { name: "Lisinopril", dosage: "10 mg", frequency: "Daily" },
  ],
  provenance: "PATIENT_PROVIDED",
  createdAt: "2026-11-13",
};

describe("MedLens Multilingual Medical Intelligence & Speech Engine", () => {
  beforeEach(() => {
    clearTranslationCache();
  });

  // 1. Language Configuration
  describe("Centralized Language Configuration", () => {
    it("supports English and 5 major Indian languages with native scripts", () => {
      const langs = getAllSupportedLanguages();
      expect(langs.length).toBeGreaterThanOrEqual(6);

      const codes = langs.map((l) => l.code);
      expect(codes).toContain("en");
      expect(codes).toContain("te");
      expect(codes).toContain("hi");
      expect(codes).toContain("ta");
      expect(codes).toContain("kn");
      expect(codes).toContain("ml");

      expect(getLanguageByCode("te").nativeName).toBe("తెలుగు");
      expect(getLanguageByCode("hi").nativeName).toBe("हिन्दी");
      expect(getLanguageByCode("ta").nativeName).toBe("தமிழ்");
      expect(getLanguageByCode("kn").nativeName).toBe("ಕನ್ನಡ");
      expect(getLanguageByCode("ml").nativeName).toBe("മലയാളം");
    });

    it("gracefully falls back to English for unknown language codes", () => {
      expect(isLanguageSupported("xx")).toBe(false);
      const fallback = getLanguageByCode("xx");
      expect(fallback.code).toBe("en");
    });
  });

  // 2. Multilingual Translations
  describe("Multilingual Translation Engine across Indian Languages", () => {
    it("1. Translates clinical summary from English to Telugu (te)", async () => {
      const res = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(res.targetLanguage).toBe("te");
      expect(res.locale).toBe("te-IN");
      expect(res.sections["patientOverview"].title).toContain("రోగి");
      expect(res.sections["clinicalSummary"].title).toContain("సారాంశం");
      expect(res.validation.passed).toBe(true);
      expect(res.validation.numericPreserved).toBe(true);
    });

    it("2. Translates clinical summary from English to Hindi (hi)", async () => {
      const res = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "hi",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(res.targetLanguage).toBe("hi");
      expect(res.locale).toBe("hi-IN");
      expect(res.sections["patientOverview"].title).toContain("रोगी");
      expect(res.sections["clinicalSummary"].title).toContain("सारांश");
      expect(res.validation.passed).toBe(true);
      expect(res.validation.unitsPreserved).toBe(true);
    });

    it("3. Translates clinical summary from English to Tamil (ta)", async () => {
      const res = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "ta",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(res.targetLanguage).toBe("ta");
      expect(res.locale).toBe("ta-IN");
      expect(res.sections["patientOverview"].title).toContain("நோயாளி");
      expect(res.validation.passed).toBe(true);
    });

    it("4. Translates clinical summary from English to Kannada (kn)", async () => {
      const res = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "kn",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(res.targetLanguage).toBe("kn");
      expect(res.locale).toBe("kn-IN");
      expect(res.sections["patientOverview"].title).toContain("ರೋಗಿ");
      expect(res.validation.passed).toBe(true);
    });

    it("5. Translates clinical summary from English to Malayalam (ml)", async () => {
      const res = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "ml",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(res.targetLanguage).toBe("ml");
      expect(res.locale).toBe("ml-IN");
      expect(res.sections["patientOverview"].title).toContain("രോഗി");
      expect(res.validation.passed).toBe(true);
    });
  });

  // 3. Explanation Modes
  describe("Patient-Friendly vs Detailed Medical Explanation Modes", () => {
    it("6. Generates Patient-Friendly Mode at 6th-8th grade reading level", () => {
      const friendly = generateStructuredExplanation(
        { patient: mockPatient, observations: mockLabObservations, ecgAnalysis: mockECGAnalysis },
        "PATIENT_FRIENDLY"
      );

      expect(friendly["patientOverview"].title).toBe("Patient Overview");
      expect(friendly["clinicalSummary"].originalText).toContain("reference intervals provided by your laboratory");
      expect(friendly["laboratoryFindings"].originalText).toContain("Hemoglobin is the protein in red blood cells that carries oxygen");
    });

    it("7. Generates Detailed Medical Mode with clinical terminology and physiological context", () => {
      const detailed = generateStructuredExplanation(
        { patient: mockPatient, observations: mockLabObservations, ecgAnalysis: mockECGAnalysis },
        "DETAILED_MEDICAL"
      );

      expect(detailed["patientOverview"].title).toBe("Clinical Profile & Demographics");
      expect(detailed["clinicalSummary"].originalText).toContain("Quantitative panel analysis encompasses");
      expect(detailed["laboratoryFindings"].originalText).toContain("[Status: LOW]");
    });

    it("8. Allows switching between modes using identical underlying observations", async () => {
      const friendlyRes = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      const detailedRes = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "DETAILED_MEDICAL",
        patient: mockPatient,
        observations: mockLabObservations,
        ecgAnalysis: mockECGAnalysis,
      });

      expect(friendlyRes.explanationMode).toBe("PATIENT_FRIENDLY");
      expect(detailedRes.explanationMode).toBe("DETAILED_MEDICAL");
      // Both must preserve same clinical numbers (10.2 g/dL, 78 bpm, 156 ms)
      expect(friendlyRes.fullTranslatedText).toContain("10.2");
      expect(detailedRes.fullTranslatedText).toContain("10.2");
      expect(friendlyRes.fullTranslatedText).toContain("78");
      expect(detailedRes.fullTranslatedText).toContain("78");
    });

    it("9. Preserves selected language when switching explanation modes", async () => {
      const teFriendly = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
      });

      const teDetailed = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "DETAILED_MEDICAL",
        patient: mockPatient,
        observations: mockLabObservations,
      });

      expect(teFriendly.targetLanguage).toBe("te");
      expect(teDetailed.targetLanguage).toBe("te");
      expect(teDetailed.sections["patientOverview"].title).toContain("రోగి");
    });
  });

  // 4. Clinical Accuracy & Safety Validation
  describe("Clinical Accuracy and Value Preservation Rules", () => {
    it("10. Verifies laboratory values are preserved verbatim in translation", () => {
      const original = "Hemoglobin is 10.2 g/dL and Serum Potassium is 2.6 mmol/L.";
      const validTranslation = "హీమోగ్లోబిన్ 10.2 g/dL మరియు సీరమ్ పొటాషియం 2.6 mmol/L ఉంది.";
      const invalidTranslation = "హీమోగ్లోబిన్ సుమారు 10 g/dL మరియు పొటాషియం 3 mmol/L ఉంది.";

      const resValid = validateClinicalTranslation({
        originalText: original,
        translatedText: validTranslation,
      });
      expect(resValid.numericPreserved).toBe(true);

      const resInvalid = validateClinicalTranslation({
        originalText: original,
        translatedText: invalidTranslation,
      });
      expect(resInvalid.numericPreserved).toBe(false);
      expect(resInvalid.passed).toBe(false);
    });

    it("11. Verifies clinical units (g/dL, mmol/L, bpm, ms, mm/s) are preserved verbatim", () => {
      const original = "Heart rate 78 bpm with PR interval 156 ms.";
      const translatedWithUnits = "గుండె వేగం 78 bpm మరియు PR విరామం 156 ms.";
      const translatedWithoutUnits = "గుండె వేగం 78 మరియు PR విరామం 156.";

      const resValid = validateClinicalTranslation({
        originalText: original,
        translatedText: translatedWithUnits,
      });
      expect(resValid.unitsPreserved).toBe(true);

      const resInvalid = validateClinicalTranslation({
        originalText: original,
        translatedText: translatedWithoutUnits,
      });
      expect(resInvalid.unitsPreserved).toBe(false);
      expect(resInvalid.passed).toBe(false);
    });

    it("12. Verifies reference ranges are preserved without hallucinated bounds", () => {
      const original = "Hemoglobin 10.2 g/dL (Target Range: 12.0 - 15.5) [LOW]";
      const translated = "హీమోగ్లోబిన్ 10.2 g/dL (Target Range: 12.0 - 15.5) [LOW]";

      const validation = validateClinicalTranslation({
        originalText: original,
        translatedText: translated,
      });
      expect(validation.numericPreserved).toBe(true);
      expect(validation.passed).toBe(true);
    });

    it("13. Verifies ECG measurements (HR, PR, QRS, QTc) are preserved verbatim", () => {
      const original = "Heart Rate: 78 bpm, PR Interval: 156 ms, QRS Duration: 88 ms, QTc: 432 ms";
      const validTrans = "గుండె రేటు: 78 bpm, PR విరామం: 156 ms, QRS వ్యవధి: 88 ms, QTc: 432 ms";

      const res = validateClinicalTranslation({
        originalText: original,
        translatedText: validTrans,
        ecgAnalysis: mockECGAnalysis,
      });
      expect(res.intervalsPreserved).toBe(true);
      expect(res.passed).toBe(true);
    });

    it("14. Verifies patient medication names are preserved verbatim", () => {
      const original = "Taking Metformin (500 mg) and Lisinopril (10 mg).";
      const validTrans = "రోగి Metformin మరియు Lisinopril మందులను తీసుకుంటున్నారు.";
      const invalidTrans = "రోగి మధుమేహం మరియు బీపీ మందులను తీసుకుంటున్నారు."; // dropped drug names

      const resValid = validateClinicalTranslation({
        originalText: original,
        translatedText: validTrans,
        patient: mockPatient,
      });
      expect(resValid.medicationsPreserved).toBe(true);

      const resInvalid = validateClinicalTranslation({
        originalText: original,
        translatedText: invalidTrans,
        patient: mockPatient,
      });
      expect(resInvalid.medicationsPreserved).toBe(false);
      expect(resInvalid.passed).toBe(false);
    });

    it("15. Verifies critical alerts are preserved and highlighted", () => {
      const original = "CRITICAL ALERT: Potassium 2.6 mmol/L is at a critical threshold.";
      const validTrans = "హెచ్చరిక (CRITICAL ALERT): పొటాషియం 2.6 mmol/L క్లిష్టమైన స్థాయిలో ఉంది.";
      const invalidTrans = "సాధారణ సమాచారం: పొటాషియం 2.6 mmol/L ఉంది.";

      const resValid = validateClinicalTranslation({
        originalText: original,
        translatedText: validTrans,
        criticalAlertCount: 1,
      });
      expect(resValid.criticalAlertsPreserved).toBe(true);

      const resInvalid = validateClinicalTranslation({
        originalText: original,
        translatedText: invalidTrans,
        criticalAlertCount: 1,
      });
      expect(resInvalid.criticalAlertsPreserved).toBe(false);
      expect(resInvalid.passed).toBe(false);
    });

    it("16. Rejects unsupported medical diagnoses and prescription instructions", () => {
      const original = "Hemoglobin is 10.2 g/dL.";
      const unsafeTranslation = "You have confirmed severe chronic anemia. We prescribe you take 500mg iron tablets.";

      const validation = validateClinicalTranslation({
        originalText: original,
        translatedText: unsafeTranslation,
      });
      expect(validation.unsupportedClaimsDetected).toBe(true);
      expect(validation.passed).toBe(false);
    });
  });

  // 5. Text-to-Speech Engine
  describe("Text-to-Speech Audio Playback & Accessibility", () => {
    it("17. Splits long clinical summaries at word boundaries without truncation", () => {
      const longText = "Hello Priya Sharma. This is your comprehensive health summary compiled across all verified reports. " +
        "Your hemoglobin is 10.2 g/dL which is below standard reference range. Your resting heart rate is 78 bpm. " +
        "Please consult your primary care physician to discuss repeat diagnostic evaluation.";

      const chunks = chunkTextAtWordBoundaries(longText, 80);
      expect(chunks.length).toBeGreaterThan(1);
      // Ensure no chunk exceeds limit excessively and words are not sliced midway
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(100);
        expect(chunk).not.toMatch(/^\S{80,}$/); // not an unsplit blob
      }
      // Full concatenated words match original words
      const reconstructed = chunks.join(" ");
      expect(reconstructed).toContain("Priya Sharma");
      expect(reconstructed).toContain("10.2 g/dL");
      expect(reconstructed).toContain("78 bpm");
    });

    it("18. Handles text chunking on Telugu and Hindi text scripts with Indian punctuation", () => {
      const teluguText = "నమస్కారం ప్రియా శర్మ. మీ 12-లీడ్ ఎలక్ట్రోకార్డియోగ్రామ్ రికార్డింగ్ ప్రమాణ క్రమాంకనంతో నమోదు చేయబడింది. " +
        "గుండె రేటు 78 bpm మరియు QTc 432 ms ఉంది. మీ వైద్యుడితో సంప్రదించండి.";

      const chunks = chunkTextAtWordBoundaries(teluguText, 70);
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks.join(" ")).toContain("78 bpm");
      expect(chunks.join(" ")).toContain("432 ms");
    });

    it("19. Strict Voice Safety Check: Disables speech and issues informative alert when native voice is missing", () => {
      let notifiedError: string | null = null;
      const manager = new SpeechPlaybackManager((state) => {
        if (state.error) notifiedError = state.error;
      });

      // Play Telugu in an environment without window.speechSynthesis
      manager.playSection("sec-1", "నమస్కారం", "te-IN");
      expect(notifiedError).not.toBeNull();
    });
  });

  // 6. Caching & API Integration
  describe("Performance, Caching & Live API Integration", () => {
    it("20. Caches translation results to avoid redundant API computation", async () => {
      const res1 = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
      });
      expect(res1.cached).toBe(false);

      const res2 = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "te",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
      });
      expect(res2.cached).toBe(true);
      expect(res2.targetLanguage).toBe("te");
    });

    it("21. Invalidates cache when clinical observations change", async () => {
      const res1 = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "hi",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: mockLabObservations,
      });
      expect(res1.cached).toBe(false);

      // Modified observation (Hemoglobin 11.5 instead of 10.2)
      const updatedObs: MedicalObservation[] = [
        {
          ...mockLabObservations[0],
          value: "11.5",
          numericValue: 11.5,
        },
      ];

      const res2 = await translateClinicalSummary({
        patientId: mockPatient.id,
        targetLanguage: "hi",
        explanationMode: "PATIENT_FRIENDLY",
        patient: mockPatient,
        observations: updatedObs,
      });
      expect(res2.cached).toBe(false);
      expect(res2.fullTranslatedText).toContain("11.5");
    });

    it("22. POST /api/translate route returns structured translated summary with validation", async () => {
      const req = new NextRequest("http://localhost:3000/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: mockPatient.id,
          targetLanguage: "te",
          explanationMode: "PATIENT_FRIENDLY",
          patient: mockPatient,
          observations: mockLabObservations,
          ecgAnalysis: mockECGAnalysis,
        }),
      });

      const res = await translateHandler(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.summary.targetLanguage).toBe("te");
      expect(data.summary.locale).toBe("te-IN");
      expect(data.summary.validation.passed).toBe(true);
      expect(data.summary.sections["patientOverview"]).toBeDefined();
      expect(data.summary.sections["laboratoryFindings"]).toBeDefined();
    });

    it("23. POST /api/translate enforces Zod validation on missing or invalid parameters", async () => {
      const badReq = new NextRequest("http://localhost:3000/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // missing targetLanguage
          explanationMode: "INVALID_MODE",
        }),
      });

      const res = await translateHandler(badReq);
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain("Invalid translation request parameters");
    });

    it("24. Isolates patient data between different users during translation", async () => {
      const patientA = SYNTHETIC_PATIENTS[0]; // Priya Sharma
      const patientB = SYNTHETIC_PATIENTS[1]; // Marcus Chen

      const resA = await translateClinicalSummary({
        patientId: patientA.id,
        targetLanguage: "te",
        patient: patientA,
        observations: mockLabObservations,
      });

      const resB = await translateClinicalSummary({
        patientId: patientB.id,
        targetLanguage: "te",
        patient: patientB,
        observations: mockLabObservations,
      });

      expect(resA.fullTranslatedText).toContain(patientA.fullName);
      expect(resB.fullTranslatedText).toContain(patientB.fullName);
      expect(resA.fullTranslatedText).not.toContain(patientB.fullName);
    });
  });
});
