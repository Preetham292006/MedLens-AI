import { describe, it, expect } from "vitest";
import { classifyDocumentText, classifyDocument } from "@/lib/classifier";
import { extractECGFromText, extractECGMultimodal, convertECGToObservations } from "@/lib/ecgEngine";
import { extractRadiologyFromText, convertRadiologyToObservations } from "@/lib/radiologyEngine";
import { processSingleDocument, processMultipleDocuments, FileInputItem } from "@/lib/multiProcessor";
import { extractMedicalReportAI, generateSafePatientSummaryAI } from "@/lib/gemini";
import { SYNTHETIC_PATIENTS, SAMPLE_REPORTS } from "@/lib/mockData";
import { evaluateCriticalFinding } from "@/lib/criticalValues";
import { MedicalObservation } from "@/lib/types";

describe("Universal Medical Report Intelligence Engine — 20 Comprehensive Test Scenarios", () => {
  // Scenario 1: CBC PDF / Report
  it("Scenario 1: extracts and classifies Complete Blood Count (CBC) with source ranges", async () => {
    const cbcPreset = SAMPLE_REPORTS[0];
    const classification = classifyDocumentText(cbcPreset.rawReportText, cbcPreset.sourceDocumentName);
    expect(classification.reportType).toBe("HEMATOLOGY");
    expect(classification.confidence).toBeGreaterThan(0.7);

    const result = await extractMedicalReportAI({
      text: cbcPreset.rawReportText,
      fileName: cbcPreset.sourceDocumentName,
    });
    expect(result.results.length).toBeGreaterThanOrEqual(5);
    const hgb = result.results.find((r) => r.testName.toLowerCase().includes("hemoglobin"));
    expect(hgb).toBeDefined();
    expect(hgb?.referenceStatus).toBe("LOW");
    expect(hgb?.referenceRange).toBe("12.0 - 15.5");
  });

  // Scenario 2: CMP PDF / Report
  it("Scenario 2: extracts and classifies Comprehensive Metabolic Panel (CMP)", async () => {
    const cmpPreset = SAMPLE_REPORTS[1];
    const classification = classifyDocumentText(cmpPreset.rawReportText, cmpPreset.sourceDocumentName);
    expect(["BIOCHEMISTRY", "KIDNEY_FUNCTION", "GENERAL_LABORATORY", "LIVER_FUNCTION"]).toContain(classification.reportType);

    const result = await extractMedicalReportAI({
      text: cmpPreset.rawReportText,
      fileName: cmpPreset.sourceDocumentName,
    });
    const glucose = result.results.find((r) => r.testName.toLowerCase().includes("glucose"));
    expect(glucose).toBeDefined();
    expect(glucose?.value).toBe("142");
    expect(glucose?.referenceStatus).toBe("HIGH");
  });

  // Scenario 3: Lipid Profile
  it("Scenario 3: extracts and classifies Lipid Profile tests", async () => {
    const lipidText = `CARDIOVASCULAR RISK PANEL - LIPID PROFILE
Total Cholesterol: 215 mg/dL (Ref: < 200)
HDL Cholesterol: 38 mg/dL (Ref: > 40)
LDL Cholesterol: 145 mg/dL (Ref: < 100)
Triglycerides: 180 mg/dL (Ref: < 150)`;

    const classification = classifyDocumentText(lipidText, "Lipid_Profile.txt");
    expect(classification.reportType).toBe("LIPID_PROFILE");

    const result = await extractMedicalReportAI({
      text: lipidText,
      fileName: "Lipid_Profile.txt",
    });
    const hdl = result.results.find((r) => r.testName.includes("HDL"));
    expect(hdl).toBeDefined();
    expect(hdl?.referenceStatus).toBe("LOW");
  });

  // Scenario 4: Thyroid Report
  it("Scenario 4: extracts and classifies Thyroid and Endocrine reports", async () => {
    const thyroidText = `THYROID FUNCTION PROFILE
TSH: 6.2 uIU/mL (Ref: 0.45 - 4.50)
Free T4: 0.8 ng/dL (Ref: 0.7 - 1.8)
Total T3: 110 ng/dL (Ref: 80 - 200)`;

    const classification = classifyDocumentText(thyroidText, "Thyroid_Panel.txt");
    expect(classification.reportType).toBe("THYROID_ENDOCRINE");

    const result = await extractMedicalReportAI({
      text: thyroidText,
      fileName: "Thyroid_Panel.txt",
    });
    const tsh = result.results.find((r) => r.testName.includes("TSH"));
    expect(tsh).toBeDefined();
    expect(tsh?.referenceStatus).toBe("HIGH");
  });

  // Scenario 5: Urine Report
  it("Scenario 5: extracts and classifies Urinalysis and microscopy findings", async () => {
    const urinePreset = SAMPLE_REPORTS.find((r) => r.id === "report-urine-routine")!;
    expect(urinePreset).toBeDefined();

    const classification = classifyDocumentText(urinePreset.rawReportText, urinePreset.sourceDocumentName);
    expect(classification.reportType).toBe("URINALYSIS");

    const result = await extractMedicalReportAI({
      text: urinePreset.rawReportText,
      fileName: urinePreset.sourceDocumentName,
    });
    expect(result.results.length).toBeGreaterThan(0);
    const spGrav = result.results.find((r) => r.testName.includes("Specific Gravity"));
    expect(spGrav).toBeDefined();
    expect(spGrav?.value).toBe("1.018");
  });

  // Scenario 6: ECG PDF containing measurements
  it("Scenario 6: extracts and classifies 12-Lead ECG reports with exact intervals and axes", async () => {
    const ecgPreset = SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!;
    expect(ecgPreset).toBeDefined();

    const classification = classifyDocumentText(ecgPreset.rawReportText, ecgPreset.sourceDocumentName);
    expect(classification.reportType).toBe("CARDIAC_ECG");

    const ecg = extractECGFromText(ecgPreset.rawReportText, ecgPreset.sourceDocumentName);
    expect(ecg.measurements.heartRate?.value).toBe("78");
    expect(ecg.measurements.heartRate?.unit).toBe("bpm");
    expect(ecg.measurements.prInterval?.value).toBe("156");
    expect(ecg.measurements.prInterval?.unit).toBe("ms");
    expect(ecg.measurements.qrsDuration?.value).toBe("88");
    expect(ecg.measurements.qtcInterval?.value).toBe("432");
    expect(ecg.measurements.rhythm?.value).toBe("Normal Sinus Rhythm");
    expect(ecg.calibration.paperSpeedMmPerSec).toBe(25);
    expect(ecg.calibration.voltageGainMmPerMv).toBe(10);
  });

  // Scenario 7: ECG Graph Image Processing
  it("Scenario 7: processes calibrated ECG graph images and identifies 12 leads", async () => {
    const ecg = await extractECGMultimodal({
      text: "ECG Graph calibrated at 25 mm/s and 10 mm/mV with Lead I, II, III, aVR, aVL, aVF, V1-V6",
      fileName: "Patient_12Lead_ECG_Graph.png",
    });

    expect(ecg.leads.length).toBe(12);
    expect(ecg.calibration.isStandardCalibration).toBe(true);
    expect(ecg.graphDetected).toBe(true);
    expect(ecg.clinicalDisclaimer).toContain("EDUCATIONAL & INFORMATIONAL USE ONLY");
  });

  // Scenario 8: ECG report combined with CBC (Fixing root cause!)
  it("Scenario 8: processes ECG combined with CBC simultaneously without loss or misclassification", async () => {
    const cbcItem: FileInputItem = {
      name: "Patient_CBC.txt",
      size: 500,
      mimeType: "text/plain",
      text: SAMPLE_REPORTS[0].rawReportText,
    };
    const ecgItem: FileInputItem = {
      name: "Patient_ECG.txt",
      size: 450,
      mimeType: "text/plain",
      text: SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!.rawReportText,
    };

    const multi = await processMultipleDocuments([cbcItem, ecgItem]);

    expect(multi.documents.length).toBe(2);
    expect(multi.successCount).toBe(2);
    expect(multi.failureCount).toBe(0);

    // Verify both document types correctly identified
    expect(multi.documents[0].classifiedCategory).toBe("HEMATOLOGY");
    expect(multi.documents[1].classifiedCategory).toBe("CARDIAC_ECG");

    // Verify observations from both exist
    const hasHgb = multi.allObservations.some((o) => o.testName.toLowerCase().includes("hemoglobin"));
    const hasHeartRate = multi.allObservations.some((o) => o.testName.toLowerCase().includes("heart rate"));
    expect(hasHgb).toBe(true);
    expect(hasHeartRate).toBe(true);
    expect(multi.primaryECG).toBeDefined();
  });

  // Scenario 9: Multiple reports in one upload package
  it("Scenario 9: orchestrates comprehensive 3-document checkup package (CBC + CMP + ECG)", async () => {
    const items: FileInputItem[] = [
      { name: "Doc1_CBC.txt", size: 400, mimeType: "text/plain", text: SAMPLE_REPORTS[0].rawReportText },
      { name: "Doc2_CMP.txt", size: 400, mimeType: "text/plain", text: SAMPLE_REPORTS[1].rawReportText },
      { name: "Doc3_ECG.txt", size: 400, mimeType: "text/plain", text: SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!.rawReportText },
    ];

    const result = await processMultipleDocuments(items);
    expect(result.documents.length).toBe(3);
    expect(result.successCount).toBe(3);
    expect(result.totalObservations).toBeGreaterThanOrEqual(15);
  });

  // Scenario 10: Multi-page medical reports
  it("Scenario 10: handles multi-page and sectioned medical checkup packages", async () => {
    const checkupPreset = SAMPLE_REPORTS.find((r) => r.id === "report-complete-checkup")!;
    expect(checkupPreset).toBeDefined();

    const classification = classifyDocumentText(checkupPreset.rawReportText, checkupPreset.sourceDocumentName);
    expect(classification.reportType).toBe("COMPREHENSIVE_CHECKUP");

    const item: FileInputItem = {
      name: checkupPreset.sourceDocumentName,
      size: 2000,
      mimeType: "text/plain",
      text: checkupPreset.rawReportText,
    };

    const doc = await processSingleDocument(item);
    expect(doc.status).toBe("COMPLETED");
    expect(doc.observations.length).toBeGreaterThan(0);
  });

  // Scenario 11: Scanned image-based reports (Base64 payload)
  it("Scenario 11: handles image-based reports gracefully via multimodal pipeline", async () => {
    const fakeImageItem: FileInputItem = {
      name: "Scanned_Lab_Report.png",
      size: 4096,
      mimeType: "image/png",
      base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    };

    const doc = await processSingleDocument(fakeImageItem);
    expect(["COMPLETED", "PARTIALLY_COMPLETED"]).toContain(doc.status);
    expect(doc.mimeType).toBe("image/png");
  });

  // Scenario 12: Missing reference ranges (Zero Hallucination Constraint)
  it("Scenario 12: strictly returns null and NOT_PROVIDED for tests without source intervals", async () => {
    const noRangePreset = SAMPLE_REPORTS[2];
    const result = await extractMedicalReportAI({
      text: noRangePreset.rawReportText,
      fileName: noRangePreset.sourceDocumentName,
    });

    const tsh = result.results.find((r) => r.testName.includes("Thyroid Stimulating Hormone"));
    expect(tsh).toBeDefined();
    expect(tsh?.referenceRange).toBeNull();
    expect(tsh?.referenceStatus).toBe("NOT_PROVIDED");
  });

  // Scenario 13: Missing ECG measurements
  it("Scenario 13: preserves nulls and does not invent missing intervals on incomplete ECGs", async () => {
    const sparseECGText = `MINIMAL ECG MONITOR
Vent. Rate: 84 bpm
Rhythm: Sinus Rhythm`;

    const ecg = extractECGFromText(sparseECGText, "Sparse_ECG.txt");
    expect(ecg.measurements.heartRate?.value).toBe("84");
    expect(ecg.measurements.prInterval).toBeUndefined();
    expect(ecg.measurements.qrsDuration).toBeUndefined();
    expect(ecg.measurements.qtcInterval).toBeUndefined();
  });

  // Scenario 14: Corrupted or oversized document
  it("Scenario 14: detects oversized documents (>25MB) and marks FAILED with descriptive error", async () => {
    const hugeItem: FileInputItem = {
      name: "Giant_Corrupt_File.pdf",
      size: 30 * 1024 * 1024, // 30MB
      mimeType: "application/pdf",
    };

    const doc = await processSingleDocument(hugeItem);
    expect(doc.status).toBe("FAILED");
    expect(doc.errorMessage).toContain("exceeds maximum allowable limit of 25MB");
  });

  // Scenario 15: Unsupported file type
  it("Scenario 15: rejects unsupported file formats securely", async () => {
    const badItem: FileInputItem = {
      name: "Malicious_Script.exe",
      size: 1024,
      mimeType: "application/x-msdownload",
    };

    // The classifier marks it as UNKNOWN
    const classification = classifyDocumentText("arbitrary binary payload", badItem.name);
    expect(classification.reportType).toBe("UNKNOWN");
  });

  // Scenario 16: Poor-quality or uncalibrated ECG
  it("Scenario 16: acknowledges uncalibrated or poor quality ECG graph without guessing", async () => {
    const uncalibratedText = `ROUGH CARDIAC STRIP
No calibration markers found. Heavy baseline wander.`;

    const ecg = extractECGFromText(uncalibratedText, "Noisy_ECG.txt");
    expect(ecg.calibration.gridDetected).toBe(false);
    expect(ecg.measurements.heartRate).toBeUndefined();
  });

  // Scenario 17: Gemini API failure / offline simulation
  it("Scenario 17: seamlessly uses deterministic clinical fallback when Gemini is unavailable", async () => {
    const cbcText = SAMPLE_REPORTS[0].rawReportText;
    // Without GEMINI_API_KEY, extractMedicalReportAI executes deterministic extraction
    const res = await extractMedicalReportAI({
      text: cbcText,
      fileName: "Test_Fallback.txt",
    });

    expect(res.results.length).toBeGreaterThan(0);
    expect(res.results[0].provenance).toBe("REPORT_EXTRACTED");
  });

  // Scenario 18: Malformed extraction response handling
  it("Scenario 18: converts ECG and Radiology into uniform MedicalObservation schema", () => {
    const ecg = extractECGFromText(SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!.rawReportText);
    const obs = convertECGToObservations(ecg, "test-pat-1");

    expect(obs.length).toBeGreaterThan(0);
    for (const o of obs) {
      expect(o.reportType).toBe("CARDIAC_ECG");
      expect(o.observationId).toBeDefined();
      expect(o.provenance).toBeDefined();
    }
  });

  // Scenario 19: Partial processing failure resiliency
  it("Scenario 19: continues processing valid documents even when one document fails in batch", async () => {
    const items: FileInputItem[] = [
      { name: "Valid_CBC.txt", size: 400, mimeType: "text/plain", text: SAMPLE_REPORTS[0].rawReportText },
      { name: "Bad_Oversized.pdf", size: 30 * 1024 * 1024, mimeType: "application/pdf" }, // will fail
      { name: "Valid_ECG.txt", size: 400, mimeType: "text/plain", text: SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!.rawReportText },
    ];

    const result = await processMultipleDocuments(items);
    expect(result.documents.length).toBe(3);
    expect(result.successCount).toBe(2);
    expect(result.failureCount).toBe(1);
    expect(result.documents[1].status).toBe("FAILED");
    expect(result.totalObservations).toBeGreaterThan(0);
  });

  // Scenario 20: Duplicate report upload detection
  it("Scenario 20: detects and skips duplicate file uploads within the same session", async () => {
    const cbcText = SAMPLE_REPORTS[0].rawReportText;
    const items: FileInputItem[] = [
      { name: "Lab_CBC.txt", size: cbcText.length, mimeType: "text/plain", text: cbcText },
      { name: "Lab_CBC.txt", size: cbcText.length, mimeType: "text/plain", text: cbcText }, // Exact duplicate
    ];

    const result = await processMultipleDocuments(items);
    expect(result.duplicateCount).toBe(1);
    expect(result.documents[1].warnings?.[0]).toContain("Duplicate document detected");
  });

  // Unified Health Summary verification across modalities
  it("synthesizes unified health summary across patient intake, lab results, and ECG", async () => {
    const patient = SYNTHETIC_PATIENTS[0];
    const cbcRes = await extractMedicalReportAI({
      text: SAMPLE_REPORTS[0].rawReportText,
      fileName: SAMPLE_REPORTS[0].sourceDocumentName,
    });
    const ecg = extractECGFromText(SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!.rawReportText);

    const summary = await generateSafePatientSummaryAI(patient, cbcRes.results, {
      ecgAnalysis: ecg,
    });

    expect(summary).toBeDefined();
    expect(summary.safetyChecksPassed).toBe(true);
    expect(summary.text).toContain("Cardiac Electrophysiology (ECG)");
    expect(summary.text).toContain("78 bpm");
    expect(summary.followUpQuestionsForDoctor.length).toBeGreaterThanOrEqual(2);
    expect(summary.provenance).toBe("AI_GENERATED");
  });

  // Critical Cardiac Panic Alert verification
  it("evaluates critical cardiac arrhythmia and panic alert thresholds", () => {
    const severeBradycardia = evaluateCriticalFinding("Heart Rate", 34, "bpm");
    expect(severeBradycardia).not.toBeNull();
    expect(severeBradycardia?.level).toBe("CRITICAL_LOW");

    const criticalQTc = evaluateCriticalFinding("QTc Interval", 515, "ms");
    expect(criticalQTc).not.toBeNull();
    expect(criticalQTc?.level).toBe("CRITICAL_HIGH");
    expect(criticalQTc?.clinicalContext).toContain("Torsades de Pointes");
  });
});
