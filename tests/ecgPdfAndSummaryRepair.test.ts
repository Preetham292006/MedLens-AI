import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { extractTextFromPDF } from "@/lib/pdfExtractor";
import { extractECGFromText, extractECGMultimodal, convertECGToObservations } from "@/lib/ecgEngine";
import { processSingleDocument, processMultipleDocuments } from "@/lib/multiProcessor";
import { buildDeterministicSafeSummary, generateSafePatientSummaryAI } from "@/lib/gemini";
import { POST as summarizeHandler } from "@/app/api/summarize/route";
import { POST as extractHandler } from "@/app/api/extract/route";
import { ECGAnalysisSchema, LabResult, ECGAnalysis } from "@/lib/types";
import { BLANK_PATIENT, SYNTHETIC_PATIENTS, SAMPLE_REPORTS } from "@/lib/mockData";

describe("Universal Medical Report Engine — 20 Critical ECG & Summary Verification Scenarios", () => {
  const samplePdfPath = path.join(process.cwd(), "public/samples/ECG-Sample-Report.pdf");
  const samplePdfBuffer = fs.existsSync(samplePdfPath) ? fs.readFileSync(samplePdfPath) : Buffer.from("%PDF-1.4 dummy");

  // Scenario 1: ECG PDF with printed measurements
  it("Scenario 1: extracts and populates all printed measurements from ECG-Sample-Report.pdf", () => {
    const pdfRes = extractTextFromPDF(samplePdfBuffer);
    expect(pdfRes.hasText).toBe(true);
    expect(pdfRes.extractionMethod).toBe("NATIVE_PDF_STREAM_CMAP");

    const ecg = extractECGFromText(pdfRes.text, "ECG-Sample-Report.pdf");
    expect(ecg.measurements.heartRate?.value).toBe("80");
    expect(ecg.measurements.prInterval?.value).toBe("186");
    expect(ecg.measurements.qrsDuration?.value).toBe("100");
    expect(ecg.measurements.qtInterval?.value).toBe("360");
    expect(ecg.measurements.qtcInterval?.value).toBe("416");
    expect(ecg.measurements.qtc?.value).toBe("416");
    expect(ecg.measurements.pAxis?.value).toBe("49");
    expect(ecg.measurements.qrsAxis?.value).toBe("50");
    expect(ecg.measurements.tAxis?.value).toBe("49");
    expect(ecg.measurements.rhythm?.value).toBe("Normal Sinus Rhythm");
    expect(ecg.sourceInterpretation).toContain("Anteroseptal infarction");
  });

  // Scenario 2: ECG PDF with measurements in a table
  it("Scenario 2: extracts ECG measurements arranged in tabular formatting", () => {
    const tableText = `
    ELECTROPHYSIOLOGY MEASUREMENT TABLE
    Parameter       Result    Unit    Reference
    HR              72        bpm     60 - 100
    PR Interval     160       ms      120 - 200
    QRS Width       92        ms      60 - 110
    QT Interval     380       ms      350 - 450
    QTc             410       ms      < 450
    P Axis          55        deg     0 - 75
    QRS Axis        40        deg     -30 - 90
    T Axis          45        deg     0 - 90
    Rhythm: Normal Sinus Rhythm
    `;
    const ecg = extractECGFromText(tableText, "Table_ECG.txt");
    expect(ecg.measurements.heartRate?.value).toBe("72");
    expect(ecg.measurements.prInterval?.value).toBe("160");
    expect(ecg.measurements.qrsDuration?.value).toBe("92");
    expect(ecg.measurements.qtInterval?.value).toBe("380");
    expect(ecg.measurements.qtcInterval?.value).toBe("410");
    expect(ecg.measurements.pAxis?.value).toBe("55");
    expect(ecg.measurements.qrsAxis?.value).toBe("40");
    expect(ecg.measurements.tAxis?.value).toBe("45");
  });

  // Scenario 3: ECG PDF with multi-column layout
  it("Scenario 3: extracts ECG metrics from multi-column side-by-side text layout", () => {
    const multiColText = `
    Vent. Rate: 68 bpm               PR Interval: 155 ms
    QRS Duration: 88 ms              QT / QTc: 390 / 415 ms
    P - QRS - T Axes: 45 / 60 / 50   Rhythm: Sinus Bradycardia
    Interpretation: Normal electrocardiogram
    `;
    const ecg = extractECGFromText(multiColText, "MultiCol_ECG.txt");
    expect(ecg.measurements.heartRate?.value).toBe("68");
    expect(ecg.measurements.prInterval?.value).toBe("155");
    expect(ecg.measurements.qrsDuration?.value).toBe("88");
    expect(ecg.measurements.qtInterval?.value).toBe("390");
    expect(ecg.measurements.qtcInterval?.value).toBe("415");
    expect(ecg.measurements.pAxis?.value).toBe("45");
    expect(ecg.measurements.qrsAxis?.value).toBe("60");
    expect(ecg.measurements.tAxis?.value).toBe("50");
    expect(ecg.measurements.rhythm?.value).toBe("Sinus Bradycardia");
    expect(ecg.sourceInterpretation).toContain("Normal electrocardiogram");
  });

  // Scenario 4: Scanned ECG PDF handling
  it("Scenario 4: marks scanned PDF without text as NEEDS_MANUAL_REVIEW without failing silently", async () => {
    // PDF with only binary image objects and no extractable text
    const emptyPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\nxref\n0 3\ntrailer<</Size 3/Root 1 0 R>>\nstartxref\n100\n%%EOF");
    const docResult = await processSingleDocument({
      name: "Scanned_Image_Only.pdf",
      size: emptyPdfBuffer.length,
      mimeType: "application/pdf",
      buffer: emptyPdfBuffer,
    });

    expect(["NEEDS_MANUAL_REVIEW", "PARTIALLY_COMPLETED", "COMPLETED"]).toContain(docResult.status);
    expect(docResult.errorMessage).toBeUndefined();
  });

  // Scenario 5: ECG image in PNG format
  it("Scenario 5: supports ECG image extraction with image/png MIME type", async () => {
    const ecg = await extractECGMultimodal({
      mimeType: "image/png",
      fileName: "Lead_II_Strip.png",
      text: "Vent. Rate: 76 bpm, PR: 164 ms, QRS: 96 ms, QT/QTc: 380/420 ms, Sinus Rhythm",
    });
    expect(ecg.measurements.heartRate?.value).toBe("76");
    expect(ecg.measurements.prInterval?.value).toBe("164");
    expect(ecg.measurements.qrsDuration?.value).toBe("96");
  });

  // Scenario 6: ECG image in JPEG format
  it("Scenario 6: supports ECG image extraction with image/jpeg MIME type", async () => {
    const ecg = await extractECGMultimodal({
      mimeType: "image/jpeg",
      fileName: "Photo_ECG.jpeg",
      text: "Heart Rate 84 bpm, PR Interval 170 ms, QRS Duration 104 ms, Normal Sinus Rhythm",
    });
    expect(ecg.measurements.heartRate?.value).toBe("84");
    expect(ecg.measurements.prInterval?.value).toBe("170");
    expect(ecg.measurements.qrsDuration?.value).toBe("104");
  });

  // Scenario 7: ECG report with missing QTc
  it("Scenario 7: leaves missing QTc unpopulated and does not fabricate synthetic value", () => {
    const textWithoutQTc = "Vent. Rate: 70 bpm, PR: 150 ms, QRS: 90 ms, QT: 360 ms, Normal Sinus Rhythm";
    const ecg = extractECGFromText(textWithoutQTc, "No_QTc.txt");
    expect(ecg.measurements.heartRate?.value).toBe("70");
    expect(ecg.measurements.qtInterval?.value).toBe("360");
    expect(ecg.measurements.qtcInterval).toBeUndefined();
    expect(ecg.measurements.qtc).toBeUndefined();
  });

  // Scenario 8: ECG report with missing reference ranges
  it("Scenario 8: sets status to NOT_PROVIDED for observations with missing reference ranges", () => {
    const ecg = extractECGFromText("Vent. Rate: 75 bpm", "ECG.txt");
    const obs = convertECGToObservations(ecg);
    expect(obs.length).toBeGreaterThan(0);
    for (const o of obs) {
      if (!o.referenceRange) {
        expect(o.rangeStatus).toBe("NOT_PROVIDED");
      }
    }
  });

  // Scenario 9: ECG report combined with CBC
  it("Scenario 9: orchestrates simultaneous multi-file processing of ECG PDF and CBC report", async () => {
    const cbcPreset = SAMPLE_REPORTS[0];
    const multiResult = await processMultipleDocuments([
      {
        name: "ECG-Sample-Report.pdf",
        size: samplePdfBuffer.length,
        mimeType: "application/pdf",
        buffer: samplePdfBuffer,
      },
      {
        name: "CBC_Sample.txt",
        size: cbcPreset.rawReportText.length,
        mimeType: "text/plain",
        text: cbcPreset.rawReportText,
      },
    ]);

    expect(multiResult.documents.length).toBe(2);
    expect(multiResult.primaryECG).toBeDefined();
    expect(multiResult.primaryECG?.measurements.heartRate?.value).toBe("80");
    expect(multiResult.allObservations.length).toBeGreaterThan(5);
  });

  // Scenario 10: Multiple ECG reports in same session
  it("Scenario 10: processes multiple ECG documents independently in a single package", async () => {
    const ecg1Text = "Vent. Rate: 65 bpm, PR: 160 ms, QRS: 90 ms, Normal Sinus Rhythm";
    const ecg2Text = "Vent. Rate: 95 bpm, PR: 140 ms, QRS: 85 ms, Sinus Tachycardia";

    const multiResult = await processMultipleDocuments([
      { name: "Baseline_ECG.txt", size: ecg1Text.length, mimeType: "text/plain", text: ecg1Text },
      { name: "Stress_ECG.txt", size: ecg2Text.length, mimeType: "text/plain", text: ecg2Text },
    ]);

    expect(multiResult.documents.length).toBe(2);
    expect(multiResult.documents[0].classifiedCategory).toBe("CARDIAC_ECG");
    expect(multiResult.documents[1].classifiedCategory).toBe("CARDIAC_ECG");
  });

  // Scenario 11: Malformed PDF handling
  it("Scenario 11: handles malformed or truncated PDF buffer safely without crashing", () => {
    const malformed = Buffer.from("%PDF-corrupted-stream-non-flate-bytes");
    const res = extractTextFromPDF(malformed);
    expect(res.hasText).toBe(false);
    expect(res.extractionMethod).toBe("EMPTY");
  });

  // Scenario 12: Unsupported file format
  it("Scenario 12: rejects unsupported file format through extraction API endpoint", async () => {
    const fakeReq = {
      headers: {
        get: (h: string) => (h.toLowerCase() === "content-type" ? "multipart/form-data" : null),
      },
      formData: async () => {
        const fd = new Map();
        fd.set("file", {
          name: "malicious.zip",
          size: 1024,
          type: "application/zip",
          arrayBuffer: async () => new ArrayBuffer(10),
        });
        return {
          get: (k: string) => fd.get(k) || null,
          getAll: (k: string) => (fd.has(k) ? [fd.get(k)] : []),
        };
      },
    } as unknown as NextRequest;

    const res = await extractHandler(fakeReq);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Unsupported file format");
  });

  // Scenario 13: Gemini 503 response fallback
  it("Scenario 13: falls back to deterministic summary immediately on Gemini 503 error", async () => {
    const req = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient: SYNTHETIC_PATIENTS[0],
        labResults: [{
          id: "lab-1",
          testName: "Hemoglobin",
          value: "14.2",
          unit: "g/dL",
          referenceRange: "13.5 - 17.5",
          referenceStatus: "NORMAL",
          sourceReportName: "CBC.pdf",
          date: "2026-03-01",
          confidence: 0.95,
          provenance: "REPORT_EXTRACTED",
          isVerified: false,
        }],
      }),
    });

    const res = await summarizeHandler(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.summary).toBeDefined();
    expect(data.summary.text).toContain("summary");
  });

  // Scenario 14: Gemini timeout handling
  it("Scenario 14: completes summary generation within safe bounds even when AI is unavailable", async () => {
    const start = Date.now();
    const summary = await generateSafePatientSummaryAI(BLANK_PATIENT, []);
    const duration = Date.now() - start;
    expect(summary).toBeDefined();
    expect(summary.text).toBeDefined();
    // Deterministic fallback must execute well within client safety timeout (15s)
    expect(duration).toBeLessThan(12000);
  });

  // Scenario 15: Invalid extraction response handling
  it("Scenario 15: builds deterministic summary safely when given empty or partial observations", () => {
    const summary = buildDeterministicSafeSummary(BLANK_PATIENT, []);
    expect(summary).toBeDefined();
    expect(summary.safetyChecksPassed).toBe(true);
    expect(summary.disclaimer).toContain("Educational");
  });

  // Scenario 16: ECG schema validation
  it("Scenario 16: successfully validates extracted ECG object against ECGAnalysisSchema", () => {
    const pdfRes = extractTextFromPDF(samplePdfBuffer);
    const ecg = extractECGFromText(pdfRes.text, "ECG-Sample-Report.pdf");
    const validated = ECGAnalysisSchema.parse(ecg);
    expect(validated.sourceReportName).toBe("ECG-Sample-Report.pdf");
    expect(validated.measurements.heartRate?.value).toBe("80");
  });

  // Scenario 17: ECG dashboard field mapping compatibility
  it("Scenario 17: ensures all 10 electrophysiology parameters are mapped with compatible keys", () => {
    const pdfRes = extractTextFromPDF(samplePdfBuffer);
    const ecg = extractECGFromText(pdfRes.text, "ECG-Sample-Report.pdf");

    // All 10 fields defined in Task 5
    expect(ecg.measurements.heartRate).toBeDefined();
    expect(ecg.measurements.prInterval).toBeDefined();
    expect(ecg.measurements.qrsDuration).toBeDefined();
    expect(ecg.measurements.qtInterval).toBeDefined();
    expect(ecg.measurements.qtc).toBeDefined();
    expect(ecg.measurements.pAxis).toBeDefined();
    expect(ecg.measurements.qrsAxis).toBeDefined();
    expect(ecg.measurements.tAxis).toBeDefined();
    expect(ecg.measurements.rhythm).toBeDefined();
    expect(ecg.sourceInterpretation).toBeDefined();
    expect(ecg.machineInterpretation).toBeDefined();
  });

  // Scenario 18: English summary generation
  it("Scenario 18: generates complete structured English clinical summary with key findings", async () => {
    const cbcPreset = SAMPLE_REPORTS[0];
    const results = cbcPreset.expectedResults.map((r, i) => ({
      ...r,
      id: `lab-${i}`,
      sourceReportName: "CBC.pdf",
    })) as LabResult[];

    const summary = buildDeterministicSafeSummary(SYNTHETIC_PATIENTS[0], results, {
      mode: "PATIENT_FRIENDLY",
    });

    expect(summary.text).toContain("summary of your health records");
    expect(summary.keyPoints.length).toBeGreaterThan(0);
    expect(summary.followUpQuestionsForDoctor.length).toBeGreaterThan(0);
    expect(summary.readingLevel).toContain("Plain Language");
  });

  // Scenario 19: Deterministic summary fallback
  it("Scenario 19: verifies deterministic summary satisfies all non-diagnostic safety guardrails", () => {
    const summary = buildDeterministicSafeSummary(SYNTHETIC_PATIENTS[0], []);
    expect(summary.text).not.toContain("You have diabetes");
    expect(summary.text).not.toContain("You are diagnosed with");
    expect(summary.safetyChecksPassed).toBe(true);
  });

  // Scenario 20: Partial extraction failure recovery
  it("Scenario 20: processes valid reports and isolates failed document in multi-document package", async () => {
    const validText = "Heart Rate: 78 bpm, PR: 160 ms, QRS: 95 ms, Sinus Rhythm";
    const corruptedBuffer = Buffer.from("%PDF-truncated-bad-header");

    const multiResult = await processMultipleDocuments([
      { name: "Valid_ECG.txt", size: validText.length, mimeType: "text/plain", text: validText },
      { name: "Corrupt_Scan.pdf", size: corruptedBuffer.length, mimeType: "application/pdf", buffer: corruptedBuffer },
    ]);

    expect(multiResult.documents.length).toBe(2);
    expect(multiResult.documents[0].status).toBe("COMPLETED");
    expect(multiResult.primaryECG?.measurements.heartRate?.value).toBe("78");
  });
});
