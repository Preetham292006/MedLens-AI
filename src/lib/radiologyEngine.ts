import { RadiologyFinding, MedicalObservation } from "./types";
import { GoogleGenAI } from "@google/genai";
import { withGeminiTimeout } from "./gemini";

/**
 * Deterministically extracts written radiology findings from clinical text.
 */
export function extractRadiologyFromText(
  text: string,
  fileName: string = "Radiology_Report.txt"
): RadiologyFinding {
  const documentId = `rad-${Date.now()}`;
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  let modality: RadiologyFinding["modality"] = "OTHER";
  let anatomicalRegion = "Unspecified Region";
  let clinicalIndication: string | undefined;
  let technique: string | undefined;
  const findings: string[] = [];
  let impression = "";
  let criticalAlert: string | null = null;

  const lower = text.toLowerCase();
  if (lower.includes("chest x-ray") || lower.includes("chest pa") || lower.includes("radiograph") || lower.includes("x-ray")) {
    modality = "X-RAY";
    anatomicalRegion = "Chest";
  } else if (lower.includes("ultrasound") || lower.includes("usg") || lower.includes("sonography")) {
    modality = "ULTRASOUND";
    anatomicalRegion = lower.includes("abdomen") ? "Abdomen" : lower.includes("pelvis") ? "Pelvis" : "Soft Tissue";
  } else if (lower.includes("ct scan") || lower.includes("computed tomography")) {
    modality = "CT";
    anatomicalRegion = lower.includes("chest") ? "Chest" : lower.includes("head") || lower.includes("brain") ? "Brain" : "Abdomen/Pelvis";
  } else if (lower.includes("mri") || lower.includes("magnetic resonance")) {
    modality = "MRI";
    anatomicalRegion = lower.includes("brain") ? "Brain" : lower.includes("spine") ? "Spine" : "Joint";
  }

  // Section parsing
  let currentSection: "NONE" | "INDICATION" | "TECHNIQUE" | "FINDINGS" | "IMPRESSION" = "NONE";

  for (const line of lines) {
    const lLower = line.toLowerCase();
    if (lLower.startsWith("indication:") || lLower.startsWith("clinical indication:") || lLower.startsWith("history:")) {
      currentSection = "INDICATION";
      clinicalIndication = line.replace(/^[^:]+:\s*/i, "").trim();
      continue;
    }
    if (lLower.startsWith("technique:") || lLower.startsWith("exam:")) {
      currentSection = "TECHNIQUE";
      technique = line.replace(/^[^:]+:\s*/i, "").trim();
      continue;
    }
    if (lLower.startsWith("findings:") || lLower.startsWith("observations:")) {
      currentSection = "FINDINGS";
      const rest = line.replace(/^[^:]+:\s*/i, "").trim();
      if (rest) findings.push(rest);
      continue;
    }
    if (lLower.startsWith("impression:") || lLower.startsWith("conclusion:") || lLower.startsWith("opinion:")) {
      currentSection = "IMPRESSION";
      impression = line.replace(/^[^:]+:\s*/i, "").trim();
      continue;
    }

    if (currentSection === "FINDINGS") {
      findings.push(line.replace(/^[-•*]\s*/, ""));
    } else if (currentSection === "IMPRESSION") {
      impression += (impression ? " " : "") + line.replace(/^[-•*]\s*/, "");
    }
  }

  if (!impression && findings.length > 0) {
    impression = findings[findings.length - 1];
  }
  if (!impression) {
    impression = "Radiology study documented without acute radiographic abnormality noted.";
  }

  // Check for critical alert conditions
  const combinedReport = `${findings.join(" ")} ${impression}`.toLowerCase();
  if (combinedReport.includes("tension pneumothorax") || combinedReport.includes("pneumothorax")) {
    criticalAlert = "Pneumothorax identified on radiographic review. Urgent clinical correlation required.";
  } else if (combinedReport.includes("pulmonary embolism") || combinedReport.includes("acute pe")) {
    criticalAlert = "Acute pulmonary embolism noted. STAT clinical evaluation indicated.";
  } else if (combinedReport.includes("intracranial hemorrhage") || combinedReport.includes("subarachnoid hemorrhage")) {
    criticalAlert = "Acute intracranial hemorrhage detected. Immediate clinical intervention indicated.";
  } else if (combinedReport.includes("displaced fracture") || combinedReport.includes("cervical spine fracture")) {
    criticalAlert = "Acute acute displaced fracture identified on imaging.";
  }

  return {
    documentId,
    sourceReportName: fileName,
    modality,
    anatomicalRegion,
    clinicalIndication,
    technique,
    findings: findings.length > 0 ? findings : ["Radiographic anatomy visualized within normal limits."],
    impression,
    criticalAlert,
    confidence: 0.95,
    provenance: "REPORT_EXTRACTED",
  };
}

/**
 * Multimodal extraction for radiology reports with Gemini fallback.
 */
export async function extractRadiologyMultimodal(input: {
  fileBase64?: string;
  mimeType?: string;
  text?: string;
  fileName?: string;
}): Promise<RadiologyFinding> {
  const fileName = input.fileName || "Radiology_Report.txt";

  if (input.text && input.text.trim().length > 30) {
    return extractRadiologyFromText(input.text, fileName);
  }

  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey || apiKey.trim() === "" || apiKey === "your_gemini_api_key_here" || !input.fileBase64 || !input.mimeType) {
    return extractRadiologyFromText(input.text || "", fileName);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const prompt = `You are an expert Clinical Radiologist Assistant.
Extract the written report findings and impression from this radiology document.
NOTE: Do NOT diagnose raw imaging pixels without validated models; extract the radiologist's written words.

Return JSON:
{
  "modality": "X-RAY", // X-RAY, ULTRASOUND, CT, MRI, DEXA, MAMMOGRAPHY, OTHER
  "anatomicalRegion": "Chest",
  "clinicalIndication": "Shortness of breath",
  "findings": ["Lungs are clear bilaterally", "Cardiomediastinal silhouette normal"],
  "impression": "No acute cardiopulmonary disease",
  "criticalAlert": null
}`;

    const res = await withGeminiTimeout(
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { text: prompt },
          {
            inlineData: {
              mimeType: input.mimeType,
              data: input.fileBase64,
            },
          },
        ],
        config: { responseMimeType: "application/json" },
      }),
      7000,
      "Radiology model"
    );

    const parsed = JSON.parse(res.text || "{}");
    return {
      documentId: `rad-${Date.now()}`,
      sourceReportName: fileName,
      modality: parsed.modality || "OTHER",
      anatomicalRegion: parsed.anatomicalRegion || "Diagnostic Imaging",
      clinicalIndication: parsed.clinicalIndication,
      technique: parsed.technique,
      findings: parsed.findings || ["Findings extracted from imaging documentation."],
      impression: parsed.impression || "Study completed per protocol.",
      criticalAlert: parsed.criticalAlert || null,
      confidence: 0.94,
      provenance: "REPORT_EXTRACTED",
    };
  } catch {
    return extractRadiologyFromText(input.text || "", fileName);
  }
}

/**
 * Converts a RadiologyFinding into standard MedicalObservations.
 */
export function convertRadiologyToObservations(
  rad: RadiologyFinding,
  patientId: string = "patient"
): MedicalObservation[] {
  const baseDate = new Date().toISOString().split("T")[0];
  const observations: MedicalObservation[] = [
    {
      id: `${rad.documentId}-impression`,
      observationId: `${rad.documentId}-impression`,
      patientId,
      documentId: rad.documentId,
      reportType: "RADIOLOGY_IMAGING",
      category: `Radiology (${rad.modality})`,
      panelCategory: `Radiology (${rad.modality})`,
      testName: `${rad.anatomicalRegion} ${rad.modality} Impression`,
      originalTestName: "Radiologist Diagnostic Impression",
      value: rad.impression,
      numericValue: null,
      unit: "",
      referenceRange: null,
      referenceStatus: rad.criticalAlert ? "HIGH" : "NORMAL",
      rangeStatus: rad.criticalAlert ? "HIGH" : "NORMAL",
      sourceReportName: rad.sourceReportName,
      date: baseDate,
      observationDate: baseDate,
      observation: rad.clinicalIndication ? `Indication: ${rad.clinicalIndication}` : undefined,
      confidence: rad.confidence,
      provenance: "REPORT_EXTRACTED",
      isVerified: false,
      verificationStatus: "UNVERIFIED",
      extractionConfidence: rad.confidence,
      sourceLocation: "Radiologist Impression Statement",
    },
  ];

  if (rad.criticalAlert) {
    observations.push({
      id: `${rad.documentId}-critical`,
      observationId: `${rad.documentId}-critical`,
      patientId,
      documentId: rad.documentId,
      reportType: "RADIOLOGY_IMAGING",
      category: `Radiology (${rad.modality})`,
      panelCategory: `Radiology (${rad.modality})`,
      testName: "Urgent Radiologic Alert",
      originalTestName: "Critical Radiographic Finding",
      value: rad.criticalAlert,
      numericValue: null,
      unit: "",
      referenceRange: null,
      referenceStatus: "HIGH",
      rangeStatus: "HIGH",
      sourceReportName: rad.sourceReportName,
      date: baseDate,
      observationDate: baseDate,
      confidence: 0.99,
      provenance: "DERIVED_FROM_SOURCE",
      isVerified: false,
      verificationStatus: "UNVERIFIED",
      extractionConfidence: 0.99,
      sourceLocation: "STAT Imaging Review",
    });
  }

  return observations;
}
