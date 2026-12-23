import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { processSingleDocument, processMultipleDocuments } from "@/lib/multiProcessor";
import { extractTextFromPDF } from "@/lib/pdfExtractor";
import { extractUniversalMedicalData, extractPatientMetadata } from "@/lib/universalExtractor";
import { buildDeterministicSafeSummary } from "@/lib/gemini";

describe("Universal Medical Report Engine - Comprehensive Extraction Repair", () => {
  const dummy9Path = path.join(process.cwd(), "public/samples/Sample-report-DUMMY-9.pdf");
  const ecgPath = path.join(process.cwd(), "public/samples/ECG-Sample-Report.pdf");

  const hasDummy9 = fs.existsSync(dummy9Path);
  const hasEcg = fs.existsSync(ecgPath);

  it("1. Verifies Sample-report-DUMMY-9.pdf extraction and patient metadata separation", async () => {
    if (!hasDummy9) {
      console.warn("Skipping dummy9 test: file not found at", dummy9Path);
      return;
    }

    const buf = fs.readFileSync(dummy9Path);
    const pdfRes = extractTextFromPDF(buf);

    expect(pdfRes.hasText).toBe(true);
    expect(pdfRes.pageCount).toBe(22);

    const docRes = await processSingleDocument({
      name: "Sample-report-DUMMY-9.pdf",
      size: buf.length,
      mimeType: "application/pdf",
      buffer: buf,
    });

    expect(docRes.status).toBe("COMPLETED");
    expect(docRes.classifiedCategory).toBe("COMPREHENSIVE_CHECKUP");

    // A. Patient Demographics & Provenance Separation
    expect(docRes.extractedPatientMetadata).toBeDefined();
    expect(docRes.extractedPatientMetadata?.patientName).toBe("DUMMY-9");
    expect(docRes.extractedPatientMetadata?.age).toBe(22);
    expect(docRes.extractedPatientMetadata?.gender).toBe("Female");
    expect(docRes.extractedPatientMetadata?.labNumber).toBe("150581478");
    expect(docRes.extractedPatientMetadata?.reportDate).toBe("28 December 2019");

    // B. Medical Observations
    expect(docRes.observations.length).toBeGreaterThanOrEqual(70);

    // Verify zero patient metadata rows leaked into medical observations
    const observationNames = docRes.observations.map(o => o.testName.toLowerCase());
    expect(observationNames).not.toContain("name");
    expect(observationNames).not.toContain("patient name");
    expect(observationNames).not.toContain("age");
    expect(observationNames).not.toContain("gender");
    expect(observationNames).not.toContain("sex");
    expect(observationNames).not.toContain("date");
    expect(observationNames).not.toContain("report date");
    expect(observationNames).not.toContain("lab number");
    expect(observationNames).not.toContain("female");
    expect(observationNames).not.toContain("dummy-9");

    // Verify key clinical observations across panels
    expect(observationNames).toContain("fasting glucose");
    expect(observationNames).toContain("hba1c");
    expect(observationNames).toContain("total bilirubin");
    expect(observationNames).toContain("direct bilirubin");
    expect(observationNames).toContain("alk. phosphatase");
    expect(observationNames).toContain("creatinine");
    expect(observationNames).toContain("sodium");
    expect(observationNames).toContain("potassium");
    expect(observationNames).toContain("haemoglobin");
    expect(observationNames).toContain("platelet count");
    expect(observationNames).toContain("total cholesterol");
    expect(observationNames).toContain("tsh");
    expect(observationNames).toContain("vitamin d3");
    expect(observationNames).toContain("urine ketone");

    // Verify page numbers are preserved
    const pagesWithObservations = new Set(docRes.observations.map(o => o.sourcePage));
    expect(pagesWithObservations.has(17)).toBe(true);
    expect(pagesWithObservations.has(18)).toBe(true);
    expect(pagesWithObservations.has(19)).toBe(true);
    expect(pagesWithObservations.has(20)).toBe(true);
    expect(pagesWithObservations.has(21)).toBe(true);
  });

  it("2. Verifies ECG-Sample-Report.pdf extraction independently", async () => {
    if (!hasEcg) {
      console.warn("Skipping ecg test: file not found at", ecgPath);
      return;
    }

    const buf = fs.readFileSync(ecgPath);
    const docRes = await processSingleDocument({
      name: "ECG-Sample-Report.pdf",
      size: buf.length,
      mimeType: "application/pdf",
      buffer: buf,
    });

    expect(docRes.status).toBe("COMPLETED");
    expect(docRes.classifiedCategory).toBe("CARDIAC_ECG");
    expect(docRes.ecgAnalysis).toBeDefined();

    // Verify electrophysiology measurements
    const measurements = docRes.ecgAnalysis?.measurements;
    expect(measurements).toBeDefined();
    expect(measurements?.heartRate?.value).toBeDefined();
    expect(measurements?.prInterval?.value).toBeDefined();
    expect(measurements?.qrsDuration?.value).toBeDefined();
    expect(measurements?.qtInterval?.value).toBeDefined();
    expect(measurements?.qtcInterval?.value).toBeDefined();
    expect(measurements?.rhythm?.value).toBeDefined();

    // Verify measurements converted to observations
    expect(docRes.observations.length).toBeGreaterThanOrEqual(6);
  });

  it("3. Verifies simultaneous ingestion of Sample-report-DUMMY-9.pdf AND ECG-Sample-Report.pdf", async () => {
    if (!hasDummy9 || !hasEcg) {
      console.warn("Skipping simultaneous ingestion: sample files missing");
      return;
    }

    const dummy9Buf = fs.readFileSync(dummy9Path);
    const ecgBuf = fs.readFileSync(ecgPath);

    const multiRes = await processMultipleDocuments([
      {
        name: "Sample-report-DUMMY-9.pdf",
        size: dummy9Buf.length,
        mimeType: "application/pdf",
        buffer: dummy9Buf,
      },
      {
        name: "ECG-Sample-Report.pdf",
        size: ecgBuf.length,
        mimeType: "application/pdf",
        buffer: ecgBuf,
      },
    ]);

    expect(multiRes.documents.length).toBe(2);
    expect(multiRes.successCount).toBe(2);
    expect(multiRes.failureCount).toBe(0);

    // Total observations should combine 71 lab tests + 10 ECG observations (81 total)
    expect(multiRes.totalObservations).toBeGreaterThanOrEqual(75);

    // Patient demographics from DUMMY-9 preserved
    expect(multiRes.extractedPatientMetadata?.patientName).toBe("DUMMY-9");
    expect(multiRes.extractedPatientMetadata?.age).toBe(22);
    expect(multiRes.extractedPatientMetadata?.gender).toBe("Female");

    // Primary ECG analysis is attached
    expect(multiRes.primaryECG).toBeDefined();
    expect(multiRes.primaryECG?.measurements.heartRate?.value).toBeDefined();

    // Verify Clinical Summary can be generated across the complete multi-modal record
    const summary = buildDeterministicSafeSummary(
      {
        id: "pat-1",
        fullName: multiRes.extractedPatientMetadata?.patientName || "Patient",
        age: Number(multiRes.extractedPatientMetadata?.age) || 22,
        sex: (multiRes.extractedPatientMetadata?.gender as any) || "Female",
        symptoms: [],
        existingConditions: [],
        allergies: [],
        medications: [],
        provenance: "PATIENT_PROVIDED",
        createdAt: new Date().toISOString(),
      },
      multiRes.allObservations,
      {
        ecgAnalysis: multiRes.primaryECG,
        processedDocs: multiRes.documents,
        mode: "PATIENT_FRIENDLY",
      }
    );

    expect(summary.text).toContain("DUMMY-9");
    expect(summary.text).toContain("### Processed Health Records");
    expect(summary.text).toContain("A total of 2 medical documents were processed");
    expect(summary.keyPoints.length).toBeGreaterThan(0);
    expect(summary.followUpQuestionsForDoctor.length).toBeGreaterThan(0);
  });
});
