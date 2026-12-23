import { describe, it, expect } from "vitest";
import { POST as extractHandler } from "@/app/api/extract/route";
import { POST as summarizeHandler } from "@/app/api/summarize/route";
import { GET as presetsHandler } from "@/app/api/presets/route";
import { NextRequest } from "next/server";
import { SAMPLE_REPORTS, SYNTHETIC_PATIENTS } from "@/lib/mockData";

describe("Live API Route Handlers Integration Testing", () => {
  it("GET /api/presets returns all patients and 7 sample medical reports", async () => {
    const res = await presetsHandler();
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.patients.length).toBe(SYNTHETIC_PATIENTS.length);
    expect(data.reports.length).toBe(SAMPLE_REPORTS.length);
    expect(data.reports.some((r: any) => r.category === "Cardiology")).toBe(true);
    expect(data.reports.some((r: any) => r.category === "Full Body Checkup")).toBe(true);
  });

  it("POST /api/extract extracts 12-Lead ECG report with full measurements and interpretation", async () => {
    const ecgPreset = SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!;
    const req = new NextRequest("http://localhost:3000/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: ecgPreset.rawReportText,
        fileName: "Cardiology_12Lead_ECG_Report.txt",
      }),
    });

    const res = await extractHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.observations.length).toBeGreaterThan(0);
    expect(data.ecgAnalysis).toBeDefined();
    expect(data.ecgAnalysis.measurements.heartRate.value).toBe("78");
    expect(data.ecgAnalysis.measurements.prInterval.value).toBe("156");
    expect(data.ecgAnalysis.measurements.qrsDuration.value).toBe("88");
    expect(data.ecgAnalysis.measurements.qtcInterval.value).toBe("432");
    expect(data.ecgAnalysis.measurements.rhythm.value).toBe("Normal Sinus Rhythm");
    expect(data.ecgAnalysis.sourceInterpretation).toContain("Normal electrocardiogram");
  });

  it("POST /api/extract handles Multi-Document Packages simultaneously", async () => {
    const cbcPreset = SAMPLE_REPORTS[0];
    const ecgPreset = SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!;

    const req = new NextRequest("http://localhost:3000/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documents: [
          { text: cbcPreset.rawReportText, fileName: "Quest_CBC.txt" },
          { text: ecgPreset.rawReportText, fileName: "12Lead_ECG.txt" },
        ],
      }),
    });

    const res = await extractHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.isMultiDocument).toBe(true);
    expect(data.documents.length).toBe(2);
    expect(data.documents[0].classifiedCategory).toBe("HEMATOLOGY");
    expect(data.documents[1].classifiedCategory).toBe("CARDIAC_ECG");
    expect(data.totalObservations).toBeGreaterThanOrEqual(10);
  });

  it("POST /api/summarize generates consolidated summary across multi-document package", async () => {
    const patient = SYNTHETIC_PATIENTS[0];
    const cbcPreset = SAMPLE_REPORTS[0];
    const ecgPreset = SAMPLE_REPORTS.find((r) => r.id === "report-ecg-12lead")!;

    const extractReq = new NextRequest("http://localhost:3000/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documents: [
          { text: cbcPreset.rawReportText, fileName: "Quest_CBC.txt" },
          { text: ecgPreset.rawReportText, fileName: "12Lead_ECG.txt" },
        ],
      }),
    });
    const extractRes = await extractHandler(extractReq);
    const extractData = await extractRes.json();

    const sumReq = new NextRequest("http://localhost:3000/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patient,
        labResults: extractData.observations,
        ecgAnalysis: extractData.ecgAnalysis,
        documents: extractData.documents,
      }),
    });

    const sumRes = await summarizeHandler(sumReq);
    expect(sumRes.status).toBe(200);

    const sumData = await sumRes.json();
    expect(sumData.summary).toBeDefined();
    expect(sumData.summary.safetyChecksPassed).toBe(true);
    expect(sumData.summary.processedDocuments.length).toBe(2);
    expect(sumData.summary.text).toContain("Cardiac Electrophysiology (ECG)");
    expect(sumData.summary.keyPoints.length).toBeGreaterThanOrEqual(2);
  });
});
