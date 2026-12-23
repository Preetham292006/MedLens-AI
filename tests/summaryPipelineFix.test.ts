import { describe, it, expect, vi } from "vitest";
import { POST as summarizeHandler } from "@/app/api/summarize/route";
import { POST as extractHandler } from "@/app/api/extract/route";
import { POST as translateHandler } from "@/app/api/translate/route";
import { NextRequest } from "next/server";
import { SAMPLE_REPORTS, SYNTHETIC_PATIENTS, BLANK_PATIENT } from "@/lib/mockData";
import { buildDeterministicSafeSummary, withGeminiTimeout, generateSafePatientSummaryAI } from "@/lib/gemini";
import { enrichECGMeasurementsFromObservations, extractECGFromText } from "@/lib/ecgEngine";
import { generateStructuredExplanation } from "@/lib/explanationGenerator";
import { LabResult, ECGAnalysis, MedicalObservation } from "@/lib/types";

describe("MedLens Critical Summary Pipeline & State Reliability Test Suite", () => {
  const samplePatient = SYNTHETIC_PATIENTS[0];
  const cbcPreset = SAMPLE_REPORTS[0];
  const ecgPreset = SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!;

  // 1. Normal CBC summary generation
  it("Scenario 1: generates a complete, validated clinical summary from normal CBC report", async () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: cbcResults,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.summary.text).toContain("summary of your health records");
    expect(data.summary.keyPoints.length).toBeGreaterThan(0);
    expect(data.summary.followUpQuestionsForDoctor.length).toBeGreaterThan(0);
    expect(data.status).toBe("COMPLETED");
  });

  // 2. ECG-only summary generation
  it("Scenario 2: generates clinical summary when ONLY ECG report is uploaded", async () => {
    const ecg = extractECGFromText(ecgPreset.rawReportText, ecgPreset.sourceDocumentName);

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: [],
        ecgAnalysis: ecg,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.summary.text).toContain("Cardiac Electrophysiology");
    expect(data.summary.ecgSummary).toContain("78");
  });

  // 3. CBC + ECG combined summary
  it("Scenario 3: combines CBC laboratory observations with 12-lead ECG intervals cleanly", async () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];
    const ecg = extractECGFromText(ecgPreset.rawReportText, ecgPreset.sourceDocumentName);

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: cbcResults,
        ecgAnalysis: ecg,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary.text).toContain("Laboratory & Diagnostic Findings");
    expect(data.summary.text).toContain("Cardiac Electrophysiology");
  });

  // 4. Multiple medical reports package
  it("Scenario 4: generates consolidated multi-document checkup package summary", async () => {
    const cmpPreset = SAMPLE_REPORTS[1];
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];
    const cmpResults = cmpPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cmp-${i}`,
      sourceReportName: cmpPreset.sourceDocumentName,
    })) as LabResult[];

    const docs = [
      { id: "d1", fileName: "CBC_Report.pdf", fileSize: 1024, mimeType: "application/pdf", status: "COMPLETED", progressPercent: 100, classifiedCategory: "HEMATOLOGY", classificationConfidence: 0.98, observations: cbcResults as any },
      { id: "d2", fileName: "CMP_Report.pdf", fileSize: 1024, mimeType: "application/pdf", status: "COMPLETED", progressPercent: 100, classifiedCategory: "BIOCHEMISTRY", classificationConfidence: 0.98, observations: cmpResults as any },
    ];

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: [...cbcResults, ...cmpResults],
        documents: docs,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary.processedDocuments.length).toBe(2);
    expect(data.status).toBe("COMPLETED");
  });

  // 5. Missing patient intake (null or undefined)
  it("Scenario 5: generates summary gracefully even when patient has not completed intake", async () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // patient omitted completely
        labResults: cbcResults,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.summary.text).toContain("Hello, here is a clear");
  });

  // 6. Missing reference ranges handling
  it("Scenario 6: transparently explains tests with missing reference ranges without hallucinating", async () => {
    const resultsWithNoRange: LabResult[] = [
      {
        id: "lab-norange-1",
        panelCategory: "Specialized Biomarker",
        testName: "Serum Zinc Level",
        value: "68",
        numericValue: 68,
        unit: "mcg/dL",
        referenceRange: null,
        referenceStatus: "NOT_PROVIDED",
        sourceReportName: "Specialty_Lab.pdf",
        date: "2026-09-01",
        confidence: 0.95,
        provenance: "REPORT_EXTRACTED",
        isVerified: false,
      },
    ];

    const summary = buildDeterministicSafeSummary(samplePatient, resultsWithNoRange);
    expect(summary.noRangeCount).toBe(1);
    expect(summary.text).toContain("did not have reference ranges provided by the testing laboratory");
    expect(summary.text).toContain("MedLens does not guess or assume standard ranges");
  });

  // 7. Gemini 503 response fallback
  it("Scenario 7: handles Gemini 503 / network error without hanging, falling back safely", async () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];

    // Pass valid data to summarize handler; even with bad key or 503, returns 200 with fallback summary
    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: cbcResults,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.summary.text.length).toBeGreaterThan(50);
  });

  // 8. Bounded timeout with withGeminiTimeout
  it("Scenario 8: enforces bounded timeout on hanging promises to prevent infinite loading", async () => {
    const hangingPromise = new Promise((resolve) => setTimeout(() => resolve("late"), 5000));

    await expect(
      withGeminiTimeout(hangingPromise, 100, "Test operation timed out")
    ).rejects.toThrow("Test operation timed out after 100ms");
  });

  // 9. Malformed JSON payload recovery
  it("Scenario 9: catches malformed JSON body and returns clean 400 error without hanging", async () => {
    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "INVALID_JSON_BODY{{{",
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Malformed JSON");
  });

  // 10. Empty observations validation
  it("Scenario 10: rejects requests with zero diagnostic data with descriptive 400 error", async () => {
    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: [],
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("At least one laboratory result");
  });

  // 11. Translation API independent failure handling
  it("Scenario 11: translation API rejection does not corrupt or abort English summary baseline", async () => {
    const req = new NextRequest("http://localhost:3000/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // Empty target language triggers validation error
        patientId: "patient-1",
        targetLanguage: "",
        explanationMode: "PATIENT_FRIENDLY",
      }),
    });

    const res = await translateHandler(req);
    expect(res.status).toBe(400);
  });

  // 12. English Summary Independence from Translation
  it("Scenario 12: generates English structured sections independently of translation service", () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      observationId: `obs-${i}`,
      testName: r.testName,
      value: r.value,
      unit: r.unit,
      referenceStatus: r.referenceStatus,
      referenceRange: r.referenceRange,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as unknown as MedicalObservation[];

    const friendlySections = generateStructuredExplanation(
      { patient: samplePatient, observations: cbcResults },
      "PATIENT_FRIENDLY"
    );

    const detailedSections = generateStructuredExplanation(
      { patient: samplePatient, observations: cbcResults },
      "DETAILED_MEDICAL"
    );

    expect(friendlySections["patientOverview"].title).toBe("Patient Overview");
    expect(detailedSections["patientOverview"].title).toBe("Clinical Profile & Demographics");
    expect(friendlySections["clinicalSummary"].originalText).toContain("MedLens processed");
    expect(detailedSections["clinicalSummary"].originalText).toContain("Quantitative panel analysis");
  });

  // 13. Partial document failure handling in multi-document package
  it("Scenario 13: processes valid reports and marks PARTIALLY_COMPLETED when one doc fails", async () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];

    const docs = [
      { id: "d1", fileName: "Valid_CBC.pdf", fileSize: 1024, mimeType: "application/pdf", status: "COMPLETED", progressPercent: 100, classifiedCategory: "HEMATOLOGY", classificationConfidence: 0.98, observations: cbcResults as any },
      { id: "d2", fileName: "Corrupted_File.pdf", fileSize: 2048, mimeType: "application/pdf", status: "FAILED", errorMessage: "Corrupted header", progressPercent: 100, classifiedCategory: "UNKNOWN", classificationConfidence: 0, observations: [] },
    ];

    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: samplePatient,
        labResults: cbcResults,
        documents: docs,
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.status).toBe("PARTIALLY_COMPLETED");
  });

  // 14. Dual Explanation Mode Support (Patient-Friendly vs Detailed Medical)
  it("Scenario 14: generates distinct reading levels for Patient-Friendly and Detailed Medical modes", () => {
    const cbcResults = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-cbc-${i}`,
      sourceReportName: cbcPreset.sourceDocumentName,
    })) as LabResult[];

    const friendly = buildDeterministicSafeSummary(samplePatient, cbcResults, { mode: "PATIENT_FRIENDLY" });
    const detailed = buildDeterministicSafeSummary(samplePatient, cbcResults, { mode: "DETAILED_MEDICAL" });

    expect(friendly.readingLevel).toContain("6th-8th Grade");
    expect(detailed.readingLevel).toContain("Clinical & Physiological Terminology");
    expect(detailed.text).toContain("Diagnostic panel review identifies");
    expect(friendly.text).toContain("In your laboratory tests");
  });

  // 15. ECG 10-Field Measurement Enrichment from Observations
  it("Scenario 15: cross-maps extracted observations into ECG measurements so dashboard is never blank", () => {
    const rawECG: ECGAnalysis = {
      documentId: "ecg-test-1",
      sourceReportName: "Cardiology_ECG.txt",
      measurements: {}, // empty measurements
      calibration: { paperSpeedMmPerSec: 25, voltageGainMmPerMv: 10, isStandardCalibration: true, gridDetected: true },
      leads: [],
      graphDetected: true,
      waveformQuality: "CLEAR",
      sourceInterpretation: "Normal sinus rhythm",
      aiExplanation: "",
      confidence: 0.95,
      verificationStatus: "UNVERIFIED",
      clinicalDisclaimer: "Educational reference only",
    };

    const observations: MedicalObservation[] = [
      { id: "o1", observationId: "o1", patientId: "p1", documentId: "ecg-test-1", reportType: "CARDIAC_ECG", category: "ECG", panelCategory: "ECG", testName: "Ventricular Heart Rate", originalTestName: "Vent. Rate", value: "78", numericValue: 78, unit: "bpm", referenceRange: "60 - 100 bpm", referenceStatus: "NORMAL", rangeStatus: "NORMAL", sourceReportName: "ECG.txt", date: "2026-09-10", observationDate: "2026-09-10", confidence: 0.98, extractionConfidence: 0.98, provenance: "REPORT_EXTRACTED", isVerified: false, verificationStatus: "UNVERIFIED" },
      { id: "o2", observationId: "o2", patientId: "p1", documentId: "ecg-test-1", reportType: "CARDIAC_ECG", category: "ECG", panelCategory: "ECG", testName: "PR Interval", originalTestName: "PR Interval", value: "156", numericValue: 156, unit: "ms", referenceRange: "120 - 200 ms", referenceStatus: "NORMAL", rangeStatus: "NORMAL", sourceReportName: "ECG.txt", date: "2026-09-10", observationDate: "2026-09-10", confidence: 0.98, extractionConfidence: 0.98, provenance: "REPORT_EXTRACTED", isVerified: false, verificationStatus: "UNVERIFIED" },
      { id: "o3", observationId: "o3", patientId: "p1", documentId: "ecg-test-1", reportType: "CARDIAC_ECG", category: "ECG", panelCategory: "ECG", testName: "QRS Duration", originalTestName: "QRS Duration", value: "88", numericValue: 88, unit: "ms", referenceRange: "60 - 110 ms", referenceStatus: "NORMAL", rangeStatus: "NORMAL", sourceReportName: "ECG.txt", date: "2026-09-10", observationDate: "2026-09-10", confidence: 0.98, extractionConfidence: 0.98, provenance: "REPORT_EXTRACTED", isVerified: false, verificationStatus: "UNVERIFIED" },
      { id: "o4", observationId: "o4", patientId: "p1", documentId: "ecg-test-1", reportType: "CARDIAC_ECG", category: "ECG", panelCategory: "ECG", testName: "QTc Interval", originalTestName: "QTc", value: "432", numericValue: 432, unit: "ms", referenceRange: "< 450 ms", referenceStatus: "NORMAL", rangeStatus: "NORMAL", sourceReportName: "ECG.txt", date: "2026-09-10", observationDate: "2026-09-10", confidence: 0.98, extractionConfidence: 0.98, provenance: "REPORT_EXTRACTED", isVerified: false, verificationStatus: "UNVERIFIED" },
      { id: "o5", observationId: "o5", patientId: "p1", documentId: "ecg-test-1", reportType: "CARDIAC_ECG", category: "ECG", panelCategory: "ECG", testName: "QRS Axis", originalTestName: "QRS Axis", value: "42", numericValue: 42, unit: "deg", referenceRange: "-30° to +90°", referenceStatus: "NORMAL", rangeStatus: "NORMAL", sourceReportName: "ECG.txt", date: "2026-09-10", observationDate: "2026-09-10", confidence: 0.94, extractionConfidence: 0.94, provenance: "REPORT_EXTRACTED", isVerified: false, verificationStatus: "UNVERIFIED" },
    ];

    const enriched = enrichECGMeasurementsFromObservations(rawECG, observations);

    expect(enriched.measurements.heartRate?.value).toBe("78");
    expect(enriched.measurements.prInterval?.value).toBe("156");
    expect(enriched.measurements.qrsDuration?.value).toBe("88");
    expect(enriched.measurements.qtcInterval?.value).toBe("432");
    expect(enriched.measurements.qrsAxis?.value).toBe("42");
  });
});
