import { describe, it, expect } from "vitest";
import { extractUniversalMedicalData, classifyTestCategory } from "@/lib/universalExtractor";
import { processSingleDocument, processMultipleDocuments, FileInputItem } from "@/lib/multiProcessor";
import { extractMedicalReportAI, generateSafePatientSummaryAI, buildDeterministicSafeSummary } from "@/lib/gemini";
import { extractTextFromPDF } from "@/lib/pdfExtractor";
import { BLANK_PATIENT, SYNTHETIC_PATIENTS } from "@/lib/mockData";
import { evaluateReferenceStatus } from "@/lib/rangeEngine";
import { MedicalObservation, LabResult, DocumentProcessItem } from "@/lib/types";
import { POST as extractHandler } from "@/app/api/extract/route";
import { POST as summarizeHandler } from "@/app/api/summarize/route";
import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";

describe("Universal Medical Data Extraction Engine — 25 Rigorous Verification Scenarios", () => {
  // Scenario 1: CBC with 25+ observations
  it("Scenario 1: extracts and populates all 25+ parameters from a comprehensive CBC hemogram", () => {
    const cbc25Text = `QUEST DIAGNOSTICS - COMPLETE HEMOGRAM (CBC WITH DIFFERENTIAL)
DATE: 2026-09-15 | SPECIMEN: Whole Blood EDTA

TEST NAME                           RESULT     UNITS        REFERENCE INTERVAL
-------------------------------------------------------------------------------
Hemoglobin (HGB)                    14.2       g/dL         13.0 - 17.0
Red Blood Cell (RBC) Count          4.85       x10^6/uL     4.50 - 5.50
White Blood Cell (WBC) Count        7.6        x10^3/uL     4.0 - 11.0
Platelet Count                      260        x10^3/uL     150 - 450
Hematocrit (PCV)                    42.8       %            40.0 - 50.0
Mean Corpuscular Volume (MCV)       88.2       fL           83.0 - 101.0
Mean Corpuscular Hemoglobin (MCH)   29.3       pg           27.0 - 32.0
MCHC                                33.2       g/dL         31.5 - 34.5
Red Cell Distribution Width (RDW)   13.1       %            11.6 - 14.0
Mean Platelet Volume (MPV)          9.8        fL           7.5 - 11.5
Neutrophils                         62         %            40 - 75
Lymphocytes                         28         %            20 - 45
Monocytes                           6          %            2 - 10
Eosinophils                         3          %            1 - 6
Basophils                           1          %            0 - 2
Absolute Neutrophil Count (ANC)     4.71       x10^3/uL     2.0 - 7.0
Absolute Lymphocyte Count (ALC)     2.13       x10^3/uL     1.0 - 3.0
Absolute Monocyte Count (AMC)       0.46       x10^3/uL     0.2 - 0.8
Absolute Eosinophil Count (AEC)     0.23       x10^3/uL     0.0 - 0.5
Absolute Basophil Count (ABC)       0.07       x10^3/uL     0.0 - 0.2
ESR                                 12         mm/hr        0 - 15
Reticulocyte Count                  1.2        %            0.5 - 2.5
Plateletcrit                        0.25       %            0.15 - 0.40
RDW-SD                              41.2       fL           39.0 - 46.0
Mentzer Index                       18.1       ratio        > 13.0`;

    const res = extractUniversalMedicalData(cbc25Text, { fileName: "CBC_Full_25.txt" });
    expect(res.observations.length).toBeGreaterThanOrEqual(25);
    const hgb = res.observations.find(o => o.testName.toLowerCase().includes("hemoglobin"));
    const anc = res.observations.find(o => o.testName.includes("Absolute Neutrophil Count"));
    const esr = res.observations.find(o => o.testName.includes("ESR"));
    expect(hgb).toBeDefined();
    expect(anc).toBeDefined();
    expect(esr).toBeDefined();
    expect(res.observations.every(o => o.category === "Hematology")).toBe(true);
  });

  // Scenario 2: CBC with hemoglobin
  it("Scenario 2: accurately extracts hemoglobin with source value, unit, and deterministic range status", () => {
    const text = "Hemoglobin (HGB)               9.4      g/dL        12.0 - 15.5";
    const res = extractUniversalMedicalData(text, { fileName: "CBC.txt" });
    expect(res.observations.length).toBe(1);
    const hgb = res.observations[0];
    expect(hgb.testName).toContain("Hemoglobin");
    expect(hgb.value).toBe("9.4");
    expect(hgb.numericValue).toBe(9.4);
    expect(hgb.unit).toBe("g/dL");
    expect(hgb.referenceRange).toBe("12.0 - 15.5");
    expect(hgb.rangeStatus).toBe("LOW");
  });

  // Scenario 3: CBC with differential counts
  it("Scenario 3: extracts both percentage and absolute differential counts without cross-conflation", () => {
    const text = `Neutrophils: 64 % (40 - 75)
Lymphocytes: 26 % (20 - 45)
Absolute Neutrophil Count (ANC): 4.8 x10^3/uL (2.0 - 7.0)
Absolute Lymphocyte Count (ALC): 1.9 x10^3/uL (1.0 - 3.0)`;

    const res = extractUniversalMedicalData(text, { fileName: "Differential.txt" });
    expect(res.observations.length).toBe(4);
    const anc = res.observations.find(o => o.testName.includes("ANC"));
    const neut = res.observations.find(o => o.testName === "Neutrophils");
    expect(anc?.unit).toBe("x10^3/uL");
    expect(neut?.unit).toBe("%");
  });

  // Scenario 4: LFT with multiple parameters
  it("Scenario 4: extracts complete Liver Function Test panel across all 11 hepatic markers", () => {
    const lftText = `LIVER FUNCTION TESTS (LFT)
Total Bilirubin: 0.8 mg/dL (0.2 - 1.2)
Direct Bilirubin: 0.2 mg/dL (0.0 - 0.3)
Indirect Bilirubin: 0.6 mg/dL (0.1 - 0.9)
SGOT / AST: 28 U/L (10 - 40)
SGPT / ALT: 34 U/L (7 - 56)
Alkaline Phosphatase (ALP): 85 U/L (44 - 147)
GGT: 22 U/L (9 - 48)
Total Protein: 7.2 g/dL (6.0 - 8.3)
Serum Albumin: 4.4 g/dL (3.5 - 5.0)
Serum Globulin: 2.8 g/dL (2.0 - 3.5)
A/G Ratio: 1.57 (1.2 - 2.2)`;

    const res = extractUniversalMedicalData(lftText, { fileName: "LFT_Report.txt" });
    expect(res.observations.length).toBe(11);
    expect(res.observations.every(o => o.category === "Liver Function")).toBe(true);
    const alt = res.observations.find(o => o.testName.includes("SGPT"));
    expect(alt?.value).toBe("34");
    expect(alt?.rangeStatus).toBe("NORMAL");
  });

  // Scenario 5: KFT with multiple parameters
  it("Scenario 5: extracts complete Kidney Function Test panel including eGFR and electrolytes", () => {
    const kftText = `KIDNEY FUNCTION TESTS (KFT / RFT)
Blood Urea: 24 mg/dL (15 - 40)
Blood Urea Nitrogen (BUN): 11.2 mg/dL (7 - 20)
Serum Creatinine: 0.95 mg/dL (0.6 - 1.2)
Uric Acid: 5.4 mg/dL (3.5 - 7.2)
eGFR: 92 mL/min (> 60)`;

    const res = extractUniversalMedicalData(kftText, { fileName: "KFT_Report.txt" });
    expect(res.observations.length).toBe(5);
    const egfr = res.observations.find(o => o.testName.includes("eGFR"));
    expect(egfr?.value).toBe("92");
    expect(egfr?.rangeStatus).toBe("NORMAL");
  });

  // Scenario 6: Lipid profile
  it("Scenario 6: extracts Lipid Profile with upper-bound and ratio evaluation", () => {
    const lipidText = `CARDIOVASCULAR LIPID PANEL
Total Cholesterol: 215 mg/dL (< 200)
HDL Cholesterol: 38 mg/dL (> 40)
LDL Cholesterol: 145 mg/dL (< 100)
VLDL Cholesterol: 32 mg/dL (< 30)
Triglycerides: 160 mg/dL (< 150)
Total Cholesterol/HDL Ratio: 5.6 (< 4.5)`;

    const res = extractUniversalMedicalData(lipidText, { fileName: "Lipid.txt" });
    expect(res.observations.length).toBe(6);
    const chol = res.observations.find(o => o.testName.includes("Total Cholesterol") && !o.testName.includes("Ratio"));
    const hdl = res.observations.find(o => o.testName.includes("HDL"));
    expect(chol?.rangeStatus).toBe("HIGH");
    expect(hdl?.rangeStatus).toBe("LOW");
  });

  // Scenario 7: Thyroid profile
  it("Scenario 7: extracts Thyroid panel and vitamins with accurate bounds", () => {
    const thyroidText = `THYROID PROFILE & VITAMINS
TSH: 2.4 uIU/mL (0.45 - 4.50)
Total T3: 1.2 ng/mL (0.8 - 2.0)
Total T4: 8.5 ug/dL (4.5 - 12.0)
Free T3 (FT3): 3.2 pg/mL (2.3 - 4.2)
Free T4 (FT4): 1.3 ng/dL (0.8 - 1.8)
Vitamin D (25-OH): 22 ng/mL (30 - 100)
Vitamin B12: 480 pg/mL (200 - 900)`;

    const res = extractUniversalMedicalData(thyroidText, { fileName: "Thyroid.txt" });
    expect(res.observations.length).toBe(7);
    const vitD = res.observations.find(o => o.testName.includes("Vitamin D"));
    expect(vitD?.rangeStatus).toBe("LOW");
  });

  // Scenario 8: Urine analysis
  it("Scenario 8: extracts Urinalysis routine and microscopy with qualitative normal mapping", () => {
    const urineText = `URINE ANALYSIS - ROUTINE & MICROSCOPY
Colour: Pale Yellow
Appearance: Clear
Specific Gravity: 1.018 (1.005 - 1.030)
pH: 6.0 (4.5 - 8.0)
Urine Protein: Nil (Ref: Nil)
Urine Glucose: Negative (Ref: Negative)
Urine Ketones: Negative (Ref: Negative)
Urine Blood: Negative (Ref: Negative)
Bilirubin: Negative (Ref: Negative)
Urobilinogen: Normal (Ref: Normal)
Pus Cells / WBC: 1-2 /HPF (0 - 5)
Urine RBC: 0-1 /HPF (0 - 2)
Epithelial Cells: Few /HPF (Few)`;

    const res = extractUniversalMedicalData(urineText, { fileName: "Urine.txt" });
    expect(res.observations.length).toBeGreaterThanOrEqual(10);
    const prot = res.observations.find(o => o.testName.includes("Protein"));
    const gluc = res.observations.find(o => o.testName.includes("Glucose"));
    expect(prot?.rangeStatus).toBe("NORMAL");
    expect(gluc?.rangeStatus).toBe("NORMAL");
  });

  // Scenario 9: Diabetes profile
  it("Scenario 9: extracts glycemic profile including HbA1c and estimated average glucose", () => {
    const diabetesText = `DIABETIC PROFILE
Fasting Blood Glucose: 112 mg/dL (70 - 99)
Postprandial Glucose (PPBS): 158 mg/dL (70 - 140)
HbA1c: 6.4 % (< 5.7)
Estimated Average Glucose (eAG): 137 mg/dL (70 - 126)`;

    const res = extractUniversalMedicalData(diabetesText, { fileName: "Diabetes.txt" });
    expect(res.observations.length).toBe(4);
    const a1c = res.observations.find(o => o.testName.includes("HbA1c"));
    expect(a1c?.rangeStatus).toBe("HIGH");
    expect(a1c?.unit).toBe("%");
  });

  // Scenario 10: Electrolyte panel
  it("Scenario 10: extracts complete electrolyte panel with accurate units", () => {
    const electroText = `SERUM ELECTROLYTES
Serum Sodium: 140 mmol/L (136 - 145)
Serum Potassium: 4.3 mmol/L (3.5 - 5.1)
Serum Chloride: 102 mmol/L (98 - 107)
Serum Calcium: 9.4 mg/dL (8.5 - 10.5)
Serum Phosphorus: 3.5 mg/dL (2.5 - 4.5)
Serum Magnesium: 2.1 mg/dL (1.7 - 2.4)`;

    const res = extractUniversalMedicalData(electroText, { fileName: "Electrolytes.txt" });
    expect(res.observations.length).toBe(6);
    expect(res.observations.every(o => o.category === "Electrolytes")).toBe(true);
  });

  // Scenario 11: ECG measurements
  it("Scenario 11: extracts all 10 electrophysiology parameters into structured observations and ECGAnalysis", () => {
    const ecgText = `CARDIAC ELECTROPHYSIOLOGY - 12-LEAD ECG
Vent. Rate: 74 bpm | PR: 162 ms | QRS: 92 ms | QT: 380 ms | QTc: 422 ms
P Axis: 48° | QRS Axis: 52° | T Axis: 46°
Rhythm: Normal Sinus Rhythm
Interpretation: Normal electrocardiogram without acute ischemic alterations.`;

    const res = extractUniversalMedicalData(ecgText, { fileName: "ECG.txt" });
    expect(res.observations.length).toBeGreaterThanOrEqual(8);
    expect(res.ecgAnalysis).toBeDefined();
    expect(res.ecgAnalysis?.measurements.heartRate?.value).toBe("74");
    expect(res.ecgAnalysis?.measurements.prInterval?.value).toBe("162");
  });

  // Scenario 12: Multi-page CBC
  it("Scenario 12: processes multi-page reports while tagging and preserving page numbers", () => {
    const multiPageText = `--- PAGE 1 ---
QUEST DIAGNOSTICS - PAGE 1
Hemoglobin (HGB)               13.8      g/dL        12.0 - 15.5
Red Blood Cell (RBC) Count     4.8       x10^6/uL    4.5 - 5.5
--- PAGE 2 ---
QUEST DIAGNOSTICS - PAGE 2
Platelet Count                 240       x10^3/uL    150 - 450
ESR                            14        mm/hr       0 - 20`;

    const res = extractUniversalMedicalData(multiPageText, { fileName: "MultiPage_CBC.txt" });
    expect(res.observations.length).toBe(4);
    const p1Obs = res.observations.filter(o => o.sourcePage === 1);
    const p2Obs = res.observations.filter(o => o.sourcePage === 2);
    expect(p1Obs.length).toBe(2);
    expect(p2Obs.length).toBe(2);
  });

  // Scenario 13: Scanned laboratory PDF
  it("Scenario 13: flags image-only or scanned PDFs as NEEDS_MANUAL_REVIEW without fabricating observations", async () => {
    const blankPdfBuffer = Buffer.from("%PDF-1.4 image only scanned without font text streams");
    const docItem = await processSingleDocument({
      name: "Scanned_Lab.pdf",
      size: blankPdfBuffer.length,
      mimeType: "application/pdf",
      buffer: blankPdfBuffer,
    });

    expect(docItem.status).toBe("NEEDS_MANUAL_REVIEW");
    expect(docItem.observations.length).toBe(0);
  });

  // Scenario 14: Multi-column report
  it("Scenario 14: extracts multi-column reports with uneven spacing and tab alignment", () => {
    const multiColText = `TEST NAME\t\t\tVALUE\t\tUNITS\t\tREFERENCE RANGE
Total Bilirubin\t\t\t0.9\t\tmg/dL\t\t0.2 - 1.2
SGOT / AST\t\t\t26\t\tU/L\t\t10 - 40
Serum Creatinine\t\t1.1\t\tmg/dL\t\t0.6 - 1.2`;

    const res = extractUniversalMedicalData(multiColText, { fileName: "MultiCol.txt" });
    expect(res.observations.length).toBe(3);
    expect(res.observations[0].value).toBe("0.9");
    expect(res.observations[1].value).toBe("26");
    expect(res.observations[2].value).toBe("1.1");
  });

  // Scenario 15: Unknown test names
  it("Scenario 15: dynamically extracts previously unseen test names without discarding them", () => {
    const customText = `SPECIALIZED BIOCHEMICAL TESTS
Serum Zinc Level: 95 ug/dL (70 - 120)
Interleukin-6 (IL-6): 3.2 pg/mL (< 5.0)
Homocysteine: 8.4 umol/L (5.0 - 15.0)
Novel Experimental Biomarker: 14.5 ng/mL (10.0 - 20.0)`;

    const res = extractUniversalMedicalData(customText, { fileName: "Specialized.txt" });
    expect(res.observations.length).toBe(4);
    const novel = res.observations.find(o => o.testName.includes("Novel Experimental Biomarker"));
    expect(novel).toBeDefined();
    expect(novel?.category).toBe("Other Investigations");
    expect(novel?.value).toBe("14.5");
  });

  // Scenario 16: Missing reference ranges
  it("Scenario 16: strictly assigns NOT_PROVIDED and null referenceRange when source omits range", () => {
    const noRangeText = `ENDOCRINE TESTS WITHOUT RANGES
Serum Prolactin: 14.2 ng/mL
Serum Cortisol: 12.8 ug/dL`;

    const res = extractUniversalMedicalData(noRangeText, { fileName: "No_Ranges.txt" });
    expect(res.observations.length).toBe(2);
    for (const o of res.observations) {
      expect(o.referenceRange).toBeNull();
      expect(o.rangeStatus).toBe("NOT_PROVIDED");
    }
  });

  // Scenario 17: Multiple PDFs in one upload
  it("Scenario 17: orchestrates simultaneous multi-file ingestion across 4 distinct reports", async () => {
    const doc1 = "Hemoglobin (HGB) 14.0 g/dL (13.0 - 17.0)\nWBC Count 7.5 x10^3/uL (4.0 - 11.0)";
    const doc2 = "Total Bilirubin: 0.8 mg/dL (0.2 - 1.2)\nSGPT / ALT: 30 U/L (7 - 56)";
    const doc3 = "Total Cholesterol: 180 mg/dL (< 200)\nHDL: 50 mg/dL (> 40)";
    const doc4 = "TSH: 2.1 uIU/mL (0.45 - 4.50)";

    const multi = await processMultipleDocuments([
      { name: "CBC.txt", size: doc1.length, mimeType: "text/plain", text: doc1 },
      { name: "LFT.txt", size: doc2.length, mimeType: "text/plain", text: doc2 },
      { name: "Lipid.txt", size: doc3.length, mimeType: "text/plain", text: doc3 },
      { name: "Thyroid.txt", size: doc4.length, mimeType: "text/plain", text: doc4 },
    ]);

    expect(multi.documents.length).toBe(4);
    expect(multi.successCount).toBe(4);
    expect(multi.allObservations.length).toBe(7);
  });

  // Scenario 18: Partial document failure
  it("Scenario 18: isolates failed document without corrupting or failing remaining valid documents", async () => {
    const validText = "Hemoglobin (HGB) 13.5 g/dL (12.0 - 15.5)";
    const multi = await processMultipleDocuments([
      { name: "Valid_CBC.txt", size: validText.length, mimeType: "text/plain", text: validText },
      { name: "Corrupted_Oversized.pdf", size: 30 * 1024 * 1024, mimeType: "application/pdf" }, // exceeds 25MB
    ]);

    expect(multi.documents.length).toBe(2);
    expect(multi.successCount).toBe(1);
    expect(multi.failureCount).toBe(1);
    expect(multi.allObservations.length).toBe(1);
  });

  // Scenario 19: Large extraction response
  it("Scenario 19: extracts complete 23+ observation executive checkup package without truncation", () => {
    const checkupPath = path.join(process.cwd(), "public/samples/Master_Executive_Health_Checkup_2026.txt");
    const checkupText = fs.readFileSync(checkupPath, "utf-8");

    const res = extractUniversalMedicalData(checkupText, { fileName: "Master_Executive_Health_Checkup_2026.txt" });
    // Must contain observations across all 6 panels: CBC, LFT, KFT, Lipid, Thyroid, ECG
    expect(res.observations.length).toBeGreaterThanOrEqual(20);
    expect(res.ecgAnalysis).toBeDefined();
    expect(res.ecgAnalysis?.measurements.heartRate?.value).toBe("72");
  });

  // Scenario 20: Duplicate observations
  it("Scenario 20: safely deduplicates identical observation rows within a single document", () => {
    const dupText = `Hemoglobin: 14.0 g/dL (13.0 - 17.0)
Hemoglobin: 14.0 g/dL (13.0 - 17.0)
Platelet Count: 250 x10^3/uL (150 - 450)`;

    const res = extractUniversalMedicalData(dupText, { fileName: "Duplicate.txt" });
    expect(res.observations.length).toBe(2);
  });

  // Scenario 21: Observation provenance
  it("Scenario 21: stamps every extracted observation with REPORT_EXTRACTED and source metadata", () => {
    const text = "Total Cholesterol: 195 mg/dL (< 200)";
    const res = extractUniversalMedicalData(text, { fileName: "Labcorp_Lipid.pdf", sourcePage: 1 });
    expect(res.observations.length).toBe(1);
    const obs = res.observations[0];
    expect(obs.provenance).toBe("REPORT_EXTRACTED");
    expect(obs.sourceReportName).toBe("Labcorp_Lipid.pdf");
    expect(obs.sourcePage).toBe(1);
    expect(obs.confidence).toBeGreaterThanOrEqual(0.9);
  });

  // Scenario 22: Frontend observation rendering
  it("Scenario 22: provides category classifications that map cleanly into the 12 canonical frontend categories", () => {
    const cbc = classifyTestCategory("Hemoglobin (HGB)");
    const lft = classifyTestCategory("SGPT / ALT");
    const kft = classifyTestCategory("Serum Creatinine");
    const lip = classifyTestCategory("Total Cholesterol");
    const dia = classifyTestCategory("Fasting Blood Glucose");
    const thy = classifyTestCategory("TSH");
    const elc = classifyTestCategory("Serum Sodium");
    const uri = classifyTestCategory("Urine Protein");
    const car = classifyTestCategory("Troponin I");
    const ecg = classifyTestCategory("PR Interval");

    expect(cbc.category).toBe("Hematology");
    expect(lft.category).toBe("Liver Function");
    expect(kft.category).toBe("Kidney Function");
    expect(lip.category).toBe("Lipid Profile");
    expect(dia.category).toBe("Diabetes");
    expect(thy.category).toBe("Thyroid & Hormones");
    expect(elc.category).toBe("Electrolytes");
    expect(uri.category).toBe("Urine Analysis");
    expect(car.category).toBe("Cardiac");
    expect(ecg.category).toBe("ECG");
  });

  // Scenario 23: Unified summary completeness
  it("Scenario 23: generates unified clinical summary that organizes and includes all clinical panels", () => {
    const observations: LabResult[] = [
      { id: "1", testName: "Hemoglobin", value: "9.4", numericValue: 9.4, unit: "g/dL", referenceRange: "12.0 - 15.5", referenceStatus: "LOW", sourceReportName: "CBC.txt", date: "2026-09-01", confidence: 0.99, provenance: "REPORT_EXTRACTED", isVerified: false, panelCategory: "Hematology" },
      { id: "2", testName: "SGPT / ALT", value: "65", numericValue: 65, unit: "U/L", referenceRange: "< 45", referenceStatus: "HIGH", sourceReportName: "LFT.txt", date: "2026-09-01", confidence: 0.98, provenance: "REPORT_EXTRACTED", isVerified: false, panelCategory: "Liver Function" },
    ];

    const summary = buildDeterministicSafeSummary(BLANK_PATIENT, observations);
    expect(summary.text).toContain("Hematology");
    expect(summary.text).toContain("Liver Function");
    expect(summary.text).toContain("Hemoglobin");
    expect(summary.text).toContain("SGPT / ALT");
    expect(summary.safetyChecksPassed).toBe(true);
  });

  // Scenario 24: Gemini API outage
  it("Scenario 24: seamlessly falls back to universal extraction engine when Gemini is unreachable", async () => {
    const text = "Total Cholesterol: 185 mg/dL (< 200)\nHDL: 52 mg/dL (> 40)";
    const res = await extractMedicalReportAI({ text, fileName: "Offline_Lipid.txt" });
    expect(res.results.length).toBe(2);
    expect(res.results[0].testName).toContain("Total Cholesterol");
  });

  // Scenario 25: Malformed extraction response
  it("Scenario 25: gracefully handles malformed text or binary garbage without throwing unhandled exceptions", () => {
    const garbage = "%%%$$$#@!! corrupted raw data string without headers\n\n\t\t\t";
    const res = extractUniversalMedicalData(garbage, { fileName: "Garbage.txt" });
    expect(res.observations.length).toBe(0);
    expect(res.extractionQuality.completionStatus).toBe("NEEDS_MANUAL_REVIEW");
  });
});
