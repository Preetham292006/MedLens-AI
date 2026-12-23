import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { extractUniversalMedicalData } from "../src/lib/universalExtractor";
import { processMultipleDocuments, FileInputItem } from "../src/lib/multiProcessor";
import { extractMedicalReportAI, generateSafePatientSummaryAI } from "../src/lib/gemini";
import { extractECGFromText, convertECGToObservations } from "../src/lib/ecgEngine";
import { generateStructuredExplanation } from "../src/lib/explanationGenerator";
import { evaluateReferenceStatus } from "../src/lib/rangeEngine";
import { PatientIntake, MedicalObservation, LabResult, ECGAnalysis } from "../src/lib/types";

describe("MedLens — Complete Medical Report Analysis & Detailed Output Verification", () => {
  const samplePatient: PatientIntake = {
    id: "patient-damodar",
    fullName: "R. Damodar",
    age: 47,
    sex: "Male",
    symptoms: ["Fatigue", "Dizziness", "Shortness of breath on exertion", "Chest tightness"],
    existingConditions: ["Hypertension", "Type 2 Diabetes", "Asthma"],
    medications: [
      { name: "Metformin", dosage: "500mg" },
      { name: "Lisinopril", dosage: "10mg" },
      { name: "Atorvastatin", dosage: "20mg" },
    ],
    allergies: ["Penicillin"],
    provenance: "PATIENT_PROVIDED",
    createdAt: "2026-09-12T00:00:00Z",
  };

  // =========================================================================
  // 1. MATCH THE REFERENCE OUTPUT & COMPLETE OBSERVATION EXTRACTION
  // =========================================================================
  it("Scenario 1: extracts all observations across a comprehensive checkup package dynamically without hardcoding", () => {
    const checkupText = `
APOLLO CLINICAL DIAGNOSTICS - EXECUTIVE FULL BODY CHECKUP
PATIENT: Synthetic Demo Patient | DATE: 2026-09-12 | REQUISITION: EXEC-8902

==================== 1. HEMATOLOGY (CBC) ====================
Hemoglobin (HGB)               13.8      g/dL        12.0 - 15.5
White Blood Cell (WBC)         7.2       x10^3/uL    4.5 - 11.0
Platelet Count                 220       x10^3/uL    150 - 450
Packed Cell Volume (PCV)       41.2      %           36.0 - 46.0
RBC Count                      4.6       x10^6/uL    4.5 - 5.5
MCV                            88.0      fL          83.0 - 101.0
MCH                            30.4      pg          27.0 - 32.0
MCHC                           34.6      g/dL        31.5 - 34.5
ESR                            14        mm/hr       0 - 20

==================== 2. LIVER FUNCTION (LFT) ====================
Total Bilirubin                0.8       mg/dL       0.2 - 1.2
Direct Bilirubin               0.2       mg/dL       0.0 - 0.3
Indirect Bilirubin             0.6       mg/dL       0.1 - 0.9
SGOT / AST                     24        U/L         10 - 40
SGPT / ALT                     58        U/L         7 - 56
Alkaline Phosphatase (ALP)     78        U/L         44 - 147
Total Protein                  7.7       g/dL        6.6 - 8.3
Serum Albumin                  4.2       g/dL        3.5 - 5.0
Serum Globulin                 3.5       g/dL        2.0 - 3.5

==================== 3. KIDNEY FUNCTION & ELECTROLYTES ====================
Blood Urea                     16        mg/dL       17 - 43
Blood Urea Nitrogen (BUN)      14        mg/dL       7 - 20
Serum Creatinine               0.85      mg/dL       0.6 - 1.2
Uric Acid                      5.2       mg/dL       3.5 - 7.2
Serum Sodium                   141       mmol/L      136 - 145
Serum Potassium                4.1       mmol/L      3.5 - 5.1
Serum Chloride                 102       mmol/L      98 - 107

==================== 4. LIPID PROFILE ====================
Total Cholesterol              212       mg/dL       < 200
HDL Cholesterol                48        mg/dL       > 40
LDL Cholesterol                136       mg/dL       < 100
Triglycerides                  140       mg/dL       < 150
VLDL Cholesterol               28        mg/dL       < 30

==================== 5. THYROID PROFILE ====================
TSH                            8.269     uIU/mL      0.55 - 4.78
Free T3                        3.1       pg/mL       2.3 - 4.2
Free T4                        1.2       ng/dL       0.8 - 1.8

==================== 6. URINE ANALYSIS ====================
Specific Gravity               1.018     —           1.005 - 1.030
pH                             6.0       —           5.0 - 8.0
Protein                        Negative  —           Negative
Glucose                        Negative  —           Negative
Ketones                        Negative  —           Negative
Bilirubin                      Negative  —           Negative
RBC                            Nil       /HPF        0 - 2 /HPF
Pus Cells (WBC)                1 - 2     /HPF        0 - 5 /HPF

==================== 7. RESTING 12-LEAD ECG ====================
Vent. Rate: 72 bpm | PR: 160 ms | QRS: 86 ms | QTc: 418 ms | Rhythm: Normal Sinus Rhythm
Conclusion: Normal 12-lead electrocardiogram.
`;

    const extracted = extractUniversalMedicalData(checkupText, { fileName: "Executive_Checkup.txt" });

    // Ensure all 35+ parameters are dynamically extracted
    expect(extracted.observations.length).toBeGreaterThanOrEqual(35);

    // Verify key test categories
    const categories = new Set(extracted.observations.map(o => o.category));
    expect(categories.has("Hematology")).toBe(true);
    expect(categories.has("Liver Function")).toBe(true);
    expect(categories.has("Kidney Function")).toBe(true);
    expect(categories.has("Lipid Profile")).toBe(true);
    expect(categories.has("Thyroid & Hormones")).toBe(true);
    expect(categories.has("Electrolytes")).toBe(true);
    expect(categories.has("Urine Analysis")).toBe(true);

    // Verify ECG was also extracted
    expect(extracted.ecgAnalysis).toBeDefined();
    expect(extracted.ecgAnalysis?.measurements.heartRate?.numericValue).toBe(72);
    expect(extracted.ecgAnalysis?.measurements.prInterval?.numericValue).toBe(160);
    expect(extracted.ecgAnalysis?.measurements.qrsDuration?.numericValue).toBe(86);
    expect(extracted.ecgAnalysis?.measurements.qtcInterval?.numericValue).toBe(418);
  });

  // =========================================================================
  // 2. ECG IN UNIFIED REPORT (MANDATORY VERIFICATION)
  // =========================================================================
  it("Scenario 2: recognizes ECG independently and preserves all 10 measurements without zeroing missing fields", () => {
    const ecgText = `
CARDIOLOGY CLINIC - 12-LEAD ECG REPORT
Patient: Synthetic Demo | Speed: 25 mm/s | Gain: 10 mm/mV
Vent. Rate: 78 bpm
PR Interval: 156 ms
QRS Duration: 88 ms
QT: 368 ms
QTc: 422 ms
P Axis: 48 deg
QRS Axis: 52 deg
T Axis: 46 deg
Rhythm: Normal Sinus Rhythm
Interpretation: Normal sinus rhythm with normal axis and conduction intervals.
`;

    const ecg = extractECGFromText(ecgText, "Patient_ECG.txt");

    // Verify 10 distinct electrophysiology parameters
    expect(ecg.measurements.heartRate?.numericValue).toBe(78);
    expect(ecg.measurements.prInterval?.numericValue).toBe(156);
    expect(ecg.measurements.qrsDuration?.numericValue).toBe(88);
    expect(ecg.measurements.qtInterval?.numericValue).toBe(368);
    expect(ecg.measurements.qtcInterval?.numericValue).toBe(422);
    expect(ecg.measurements.pAxis?.numericValue).toBe(48);
    expect(ecg.measurements.qrsAxis?.numericValue).toBe(52);
    expect(ecg.measurements.tAxis?.numericValue).toBe(46);
    expect(ecg.measurements.rhythm?.value).toBe("Normal Sinus Rhythm");
    expect(ecg.sourceInterpretation).toContain("Normal sinus rhythm");

    // Convert to observations for unified record
    const ecgObs = convertECGToObservations(ecg);
    expect(ecgObs.length).toBeGreaterThanOrEqual(9);

    // Verify no missing metrics become actual 0
    for (const obs of ecgObs) {
      if (obs.value === "Not recorded") {
        expect(obs.numericValue).toBeNull();
      }
    }
  });

  it("Scenario 3: ECG does not disappear when uploaded alongside CBC, LFT, KFT reports", async () => {
    const fileItems: FileInputItem[] = [
      {
        name: "CBC.txt",
        size: 500,
        mimeType: "text/plain",
        text: `QUEST DIAGNOSTICS - CBC
Hemoglobin: 13.8 g/dL (Ref: 12.0 - 15.5)
WBC: 7.2 x10^3/uL (Ref: 4.5 - 11.0)
Platelet Count: 220 x10^3/uL (Ref: 150 - 450)`,
      },
      {
        name: "LFT.txt",
        size: 500,
        mimeType: "text/plain",
        text: `QUEST DIAGNOSTICS - LFT
Total Bilirubin: 0.8 mg/dL (Ref: 0.2 - 1.2)
SGPT / ALT: 58 U/L (Ref: 7 - 56)
Alkaline Phosphatase: 78 U/L (Ref: 44 - 147)`,
      },
      {
        name: "Cardiology_ECG.txt",
        size: 500,
        mimeType: "text/plain",
        text: `RESTING 12-LEAD ECG
Vent. Rate: 72 bpm
PR Interval: 160 ms
QRS Duration: 86 ms
QTc: 418 ms
Rhythm: Normal Sinus Rhythm
Interpretation: Normal sinus rhythm.`,
      },
    ];

    const packageResult = await processMultipleDocuments(fileItems);

    expect(packageResult.documents.length).toBe(3);
    expect(packageResult.primaryECG).toBeDefined();
    expect(packageResult.primaryECG?.measurements.heartRate?.value).toBe("72");

    // Verify ECG observations exist in allObservations
    const ecgObsInAll = packageResult.allObservations.filter(
      o => o.category.toLowerCase().includes("ecg") || o.testName.toLowerCase().includes("heart rate")
    );
    expect(ecgObsInAll.length).toBeGreaterThan(0);

    // Verify CBC and LFT observations also exist
    const cbcObs = packageResult.allObservations.find(o => o.testName.toLowerCase().includes("hemoglobin"));
    const lftObs = packageResult.allObservations.find(o => o.testName.toLowerCase().includes("alt"));
    expect(cbcObs).toBeDefined();
    expect(lftObs).toBeDefined();
  });

  // =========================================================================
  // 3. DETAILED CLINICAL SUMMARY MATCHING 10-PAGE REFERENCE PDF
  // =========================================================================
  it("Scenario 4: generates all 10 reference sections matching the 10-page benchmark PDF", () => {
    const observations: MedicalObservation[] = [
      {
        id: "obs-1",
        observationId: "obs-1",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "HEMATOLOGY",
        category: "Hematology",
        panelCategory: "Complete Blood Count",
        testName: "Hemoglobin",
        originalTestName: "Hemoglobin",
        value: "13.8",
        numericValue: 13.8,
        unit: "g/dL",
        referenceRange: "13.0 - 17.0",
        referenceStatus: "NORMAL",
        rangeStatus: "NORMAL",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.99,
        extractionConfidence: 0.99,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
      {
        id: "obs-2",
        observationId: "obs-2",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "HEMATOLOGY",
        category: "Hematology",
        panelCategory: "Complete Blood Count",
        testName: "MCHC",
        originalTestName: "MCHC",
        value: "34.6",
        numericValue: 34.6,
        unit: "g/dL",
        referenceRange: "31.5 - 34.5",
        referenceStatus: "HIGH",
        rangeStatus: "HIGH",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.98,
        extractionConfidence: 0.98,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
      {
        id: "obs-3",
        observationId: "obs-3",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "LIPID_PROFILE",
        category: "Lipid Profile",
        panelCategory: "Lipid Profile",
        testName: "LDL Cholesterol",
        originalTestName: "LDL Cholesterol",
        value: "113",
        numericValue: 113,
        unit: "mg/dL",
        referenceRange: "< 100",
        referenceStatus: "HIGH",
        rangeStatus: "HIGH",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.98,
        extractionConfidence: 0.98,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
      {
        id: "obs-4",
        observationId: "obs-4",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "THYROID_ENDOCRINE",
        category: "Thyroid & Hormones",
        panelCategory: "Thyroid Panel",
        testName: "TSH",
        originalTestName: "TSH",
        value: "8.269",
        numericValue: 8.269,
        unit: "uIU/mL",
        referenceRange: "0.55 - 4.78",
        referenceStatus: "HIGH",
        rangeStatus: "HIGH",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.98,
        extractionConfidence: 0.98,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
      {
        id: "obs-5",
        observationId: "obs-5",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "KIDNEY_FUNCTION",
        category: "Kidney Function",
        panelCategory: "Renal Function",
        testName: "Urea",
        originalTestName: "Urea",
        value: "16",
        numericValue: 16,
        unit: "mg/dL",
        referenceRange: "17 - 43",
        referenceStatus: "LOW",
        rangeStatus: "LOW",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.97,
        extractionConfidence: 0.97,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
      {
        id: "obs-6",
        observationId: "obs-6",
        patientId: "patient-1",
        documentId: "doc-1",
        reportType: "UNKNOWN",
        category: "Other Investigations",
        panelCategory: "Other Investigations",
        testName: "Novel Research Biomarker",
        originalTestName: "Novel Research Biomarker",
        value: "42",
        numericValue: 42,
        unit: "ng/mL",
        referenceRange: null,
        referenceStatus: "NOT_PROVIDED",
        rangeStatus: "NOT_PROVIDED",
        sourceReportName: "Checkup.pdf",
        date: "2026-09-12",
        observationDate: "2026-09-12",
        confidence: 0.90,
        extractionConfidence: 0.90,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
        verificationStatus: "UNVERIFIED",
      },
    ];

    const ecgAnalysis: ECGAnalysis = {
      documentId: "ecg-1",
      sourceReportName: "Cardiology.pdf",
      reportDate: "2026-09-12",
      measurements: {
        heartRate: { name: "Heart Rate", value: "72", numericValue: 72, unit: "bpm", status: "NORMAL", confidence: 0.99 },
        prInterval: { name: "PR Interval", value: "160", numericValue: 160, unit: "ms", status: "NORMAL", confidence: 0.98 },
        qrsDuration: { name: "QRS Duration", value: "86", numericValue: 86, unit: "ms", status: "NORMAL", confidence: 0.98 },
        qtcInterval: { name: "QTc Interval", value: "418", numericValue: 418, unit: "ms", status: "NORMAL", confidence: 0.97 },
        rhythm: { name: "Rhythm", value: "Normal Sinus Rhythm", numericValue: null, unit: "", status: "NORMAL", confidence: 0.99 },
      },
      calibration: {
        paperSpeedMmPerSec: 25,
        voltageGainMmPerMv: 10,
        gridDetected: true,
        isStandardCalibration: true,
        rawCalibrationText: "25 mm/s, 10 mm/mV",
      },
      leads: [],
      graphDetected: true,
      waveformQuality: "CLEAR",
      sourceInterpretation: "Normal sinus rhythm with normal conduction intervals.",
      aiExplanation: "Normal electrocardiogram and sinus rhythm.",
      confidence: 0.98,
      verificationStatus: "UNVERIFIED",
      clinicalDisclaimer: "Educational use only.",
    };

    const sections = generateStructuredExplanation(
      {
        patient: samplePatient,
        observations,
        ecgAnalysis,
      },
      "PATIENT_FRIENDLY"
    );

    // 1. Patient Overview
    expect(sections["patientOverview"]).toBeDefined();
    expect(sections["patientOverview"].originalText).toContain("R. Damodar");
    expect(sections["patientOverview"].originalText).toContain("47 years of age");

    // 2. Medical History & Symptoms
    expect(sections["medicalHistory"]).toBeDefined();
    expect(sections["medicalHistory"].originalText).toContain("Fatigue");
    expect(sections["medicalHistory"].originalText).toContain("Metformin");

    // 3. Clinical Summary (Executive Synthesis)
    expect(sections["clinicalSummary"]).toBeDefined();
    expect(sections["clinicalSummary"].originalText).toContain("6 discrete laboratory test metric(s)");

    // 4. What Looks Great (Normal Results)
    expect(sections["normalFindings"]).toBeDefined();
    expect(sections["normalFindings"].originalText).toContain("Overall Blood Counts");

    // 5. Results Outside Standard Range (Abnormal Deep Dive)
    expect(sections["abnormalFindings"]).toBeDefined();
    expect(sections["abnormalFindings"].originalText).toContain("TSH");
    expect(sections["abnormalFindings"].originalText).toContain("What it means");
    expect(sections["abnormalFindings"].originalText).toContain("Why discussing it with your doctor may be useful");
    expect(sections["abnormalFindings"].originalText).toContain("LDL Cholesterol");
    expect(sections["abnormalFindings"].originalText).toContain("MCHC");
    expect(sections["abnormalFindings"].originalText).toContain("Urea");

    // 6. ECG Electrophysiology
    expect(sections["ecgFindings"]).toBeDefined();
    expect(sections["ecgFindings"].originalText).toContain("72 bpm");
    expect(sections["ecgFindings"].originalText).toContain("160 ms");
    expect(sections["ecgFindings"].originalText).toContain("418 ms");
    expect(sections["ecgFindings"].originalText).toContain("Normal Sinus Rhythm");

    // 7. Missing Information
    expect(sections["missingInformation"]).toBeDefined();
    expect(sections["missingInformation"].originalText).toContain("Novel Research Biomarker");

    // 8. Questions to Ask Doctor
    expect(sections["questionsForDoctor"]).toBeDefined();
    expect(sections["questionsForDoctor"].originalText).toContain("TSH");
    expect(sections["questionsForDoctor"].originalText).toContain("cardiovascular lipid profile");

    // 9. Responsible AI Safety Verification
    expect(sections["safetyVerification"]).toBeDefined();
    expect(sections["safetyVerification"].originalText).toContain("Zero definitive diagnoses asserted");
    expect(sections["safetyVerification"].originalText).toContain("Zero medication prescriptions made");
    expect(sections["safetyVerification"].originalText).toContain("Zero dosage adjustments suggested");
    expect(sections["safetyVerification"].originalText).toContain("Zero treatment plans recommended");
  });

  // =========================================================================
  // 4. MULTI-REPORT SIMULTANEOUS INGESTION & ROBUSTNESS
  // =========================================================================
  it("Scenario 5: simultaneously ingests CBC, LFT, KFT, Lipid, Thyroid, Urine, and ECG reports without loss", async () => {
    const multiFiles: FileInputItem[] = [
      { name: "CBC.txt", size: 300, mimeType: "text/plain", text: "Hemoglobin: 13.8 g/dL (Ref: 12.0 - 15.5)\nWBC: 7.2 x10^3/uL (Ref: 4.5 - 11.0)" },
      { name: "LFT.txt", size: 300, mimeType: "text/plain", text: "Total Bilirubin: 0.8 mg/dL (Ref: 0.2 - 1.2)\nSGPT / ALT: 58 U/L (Ref: 7 - 56)" },
      { name: "KFT.txt", size: 300, mimeType: "text/plain", text: "Serum Creatinine: 0.85 mg/dL (Ref: 0.6 - 1.2)\nBlood Urea: 16 mg/dL (Ref: 17 - 43)" },
      { name: "Lipid.txt", size: 300, mimeType: "text/plain", text: "Total Cholesterol: 212 mg/dL (Ref: < 200)\nLDL Cholesterol: 136 mg/dL (Ref: < 100)" },
      { name: "Thyroid.txt", size: 300, mimeType: "text/plain", text: "TSH: 8.269 uIU/mL (Ref: 0.55 - 4.78)" },
      { name: "Urine.txt", size: 300, mimeType: "text/plain", text: "Specific Gravity: 1.018 (Ref: 1.005 - 1.030)\nProtein: Negative (Ref: Negative)" },
      { name: "ECG.txt", size: 300, mimeType: "text/plain", text: "Vent. Rate: 72 bpm\nPR Interval: 160 ms\nQRS: 86 ms\nQTc: 418 ms\nRhythm: Normal Sinus Rhythm" },
    ];

    const result = await processMultipleDocuments(multiFiles);

    expect(result.documents.length).toBe(7);
    expect(result.failureCount).toBe(0);
    expect(result.successCount).toBe(7);

    // Ensure all 7 document categories are present
    const docNames = result.documents.map(d => d.fileName);
    expect(docNames).toContain("CBC.txt");
    expect(docNames).toContain("LFT.txt");
    expect(docNames).toContain("KFT.txt");
    expect(docNames).toContain("Lipid.txt");
    expect(docNames).toContain("Thyroid.txt");
    expect(docNames).toContain("Urine.txt");
    expect(docNames).toContain("ECG.txt");

    // Check observation aggregation
    expect(result.allObservations.length).toBeGreaterThanOrEqual(14);
    expect(result.primaryECG).toBeDefined();
    expect(result.primaryECG?.measurements.heartRate?.numericValue).toBe(72);
  });

  it("Scenario 6: isolates failed corrupted documents without breaking remaining valid reports", async () => {
    const mixedFiles: FileInputItem[] = [
      { name: "Valid_CBC.txt", size: 300, mimeType: "text/plain", text: "Hemoglobin: 14.2 g/dL (Ref: 12.0 - 15.5)\nWBC: 6.5 x10^3/uL (Ref: 4.5 - 11.0)" },
      { name: "Corrupted_Binary.txt", size: 100, mimeType: "text/plain", text: "\x00\x01\x02\xFF\xFE???" },
      { name: "Valid_Thyroid.txt", size: 300, mimeType: "text/plain", text: "TSH: 2.1 uIU/mL (Ref: 0.45 - 4.50)" },
    ];

    const result = await processMultipleDocuments(mixedFiles);

    expect(result.documents.length).toBe(3);
    const cbcDoc = result.documents.find(d => d.fileName === "Valid_CBC.txt");
    const corruptedDoc = result.documents.find(d => d.fileName === "Corrupted_Binary.txt");
    const thyroidDoc = result.documents.find(d => d.fileName === "Valid_Thyroid.txt");

    expect(cbcDoc?.status).toBe("COMPLETED");
    expect(corruptedDoc?.status).toBe("NEEDS_MANUAL_REVIEW");
    expect(thyroidDoc?.status).toBe("COMPLETED");

    // All valid observations are preserved
    expect(result.allObservations.some(o => o.testName.toLowerCase().includes("hemoglobin"))).toBe(true);
    expect(result.allObservations.some(o => o.testName.toLowerCase().includes("tsh"))).toBe(true);
  });
});
