import { MedicalReportType } from "./types";
import { GoogleGenAI } from "@google/genai";
import { withGeminiTimeout } from "./gemini";

export interface ClassificationResult {
  reportType: MedicalReportType;
  confidence: number;
  reasons: string[];
  secondaryTypes?: MedicalReportType[];
}

const REPORT_TYPE_KEYWORDS: Record<MedicalReportType, string[]> = {
  CARDIAC_ECG: [
    "ecg", "ekg", "electrocardiogram", "electrocardiograph", "12-lead", "lead i", "lead ii", "lead iii",
    "avr", "avl", "avf", "v1", "v2", "v3", "v4", "v5", "v6", "rhythm strip",
    "pr interval", "qrs duration", "qt interval", "qtc", "p-r-t", "p axis", "qrs axis", "t axis",
    "vent. rate", "ventricular rate", "atrial rate", "hr (bpm)", "bpm",
    "sinus rhythm", "sinus tachycardia", "sinus bradycardia", "atrial fibrillation", "bundle branch block",
    "st elevation", "st depression", "t wave inversion", "25 mm/s", "10 mm/mv",
    "schiller", "pagewriter", "cardioline", "mac 5500", "ge healthcare"
  ],
  URINALYSIS: [
    "urinalysis", "urine routine", "urine microscopy", "urine examination", "complete urine",
    "specific gravity", "urobilinogen", "leukocyte esterase", "nitrite in urine",
    "urine protein", "urine glucose", "urine sugar", "pus cells", "epithelial cells",
    "urinary casts", "calcium oxalate crystals", "cloudy urine", "pale yellow urine"
  ],
  LIVER_FUNCTION: [
    "liver function", "lft", "hepatic panel", "liver profile", "sgot", "ast",
    "sgpt", "alt", "total bilirubin", "direct bilirubin", "indirect bilirubin",
    "alkaline phosphatase", "alp", "gamma glutamyl", "ggt", "total protein",
    "serum albumin", "serum globulin", "a/g ratio"
  ],
  KIDNEY_FUNCTION: [
    "kidney function", "kft", "renal function", "rft", "renal panel", "creatinine",
    "blood urea", "bun", "blood urea nitrogen", "uric acid", "egfr", "glomerular filtration",
    "serum electrolytes", "sodium", "potassium", "chloride", "serum calcium", "serum phosphorus"
  ],
  LIPID_PROFILE: [
    "lipid profile", "lipid panel", "cholesterol", "total cholesterol", "hdl",
    "high density lipoprotein", "ldl", "low density lipoprotein", "vldl",
    "triglycerides", "chol/hdl ratio", "non-hdl cholesterol"
  ],
  THYROID_ENDOCRINE: [
    "thyroid", "thyroid profile", "tsh", "t3", "t4", "free t3", "free t4",
    "ft3", "ft4", "25-hydroxy vitamin d", "vitamin d3", "vitamin b12", "cyanocobalamin",
    "testosterone", "cortisol", "prolactin", "insulin fasting", "hba1c", "glycated hemoglobin"
  ],
  HEMATOLOGY: [
    "complete blood count", "cbc", "hemogram", "full blood count", "hemoglobin",
    "hgb", "rbc count", "wbc count", "white blood cells", "red blood cells",
    "hematocrit", "hct", "platelet count", "plt", "mcv", "mch", "mchc", "rdw",
    "differential count", "neutrophils", "lymphocytes", "monocytes", "eosinophils", "basophils",
    "esr", "erythrocyte sedimentation rate", "peripheral blood smear"
  ],
  CARDIAC_ECHO_ENZYMES: [
    "echocardiography", "2d echo", "doppler echocardiogram", "ejection fraction", "lvef",
    "cardiac enzymes", "troponin i", "troponin t", "high sensitivity troponin",
    "ck-mb", "creatine kinase", "cpk", "myoglobin", "bnp", "nt-probnp"
  ],
  RADIOLOGY_IMAGING: [
    "x-ray", "radiography", "chest x-ray", "pa view", "ultrasound", "usg",
    "ultrasonography", "ct scan", "computed tomography", "mri", "magnetic resonance imaging",
    "mammography", "dexa scan", "bone densitometry", "findings:", "impression:", "clinical indication:"
  ],
  COAGULATION_OTHER: [
    "prothrombin time", "pt/inr", "inr", "aptt", "partial thromboplastin time",
    "bleeding time", "clotting time", "ferritin", "iron profile", "total iron binding capacity",
    "tibc", "d-dimer", "crp", "c-reactive protein", "blood group", "rh typing", "serology", "widal"
  ],
  COMPREHENSIVE_CHECKUP: [
    "comprehensive health checkup", "executive health checkup", "annual health checkup",
    "full body checkup", "master health checkup", "wellness package", "preventive health checkup"
  ],
  BIOCHEMISTRY: [
    "biochemistry", "glucose fasting", "glucose postprandial", "random blood sugar", "rbs", "fbs", "ppbs"
  ],
  GENERAL_LABORATORY: [
    "laboratory report", "diagnostic laboratory", "clinical pathology", "pathology report"
  ],
  UNKNOWN: []
};

/**
 * Deterministically classifies clinical text content into medical report categories.
 */
export function classifyDocumentText(text: string, fileName: string = ""): ClassificationResult {
  const cleanText = (text || "").toLowerCase();
  const cleanName = (fileName || "").toLowerCase();
  const combined = `${cleanName} ${cleanText}`;

  // 1. Check for Comprehensive / Multi-Panel packages first (e.g. Full Body or Executive packages containing multiple panels)
  let matchedCategories = 0;
  const detectedSubtypes: MedicalReportType[] = [];

  const candidateCategories: MedicalReportType[] = [
    "HEMATOLOGY", "LIVER_FUNCTION", "KIDNEY_FUNCTION", "LIPID_PROFILE", "THYROID_ENDOCRINE", "URINALYSIS"
  ];

  for (const cat of candidateCategories) {
    const kws = REPORT_TYPE_KEYWORDS[cat];
    const matchCount = kws.filter(k => combined.includes(k)).length;
    if (matchCount >= 2) {
      matchedCategories++;
      detectedSubtypes.push(cat);
    }
  }

  if (
    matchedCategories >= 3 || 
    combined.includes("full body checkup") || 
    combined.includes("comprehensive health") || 
    combined.includes("executive full body") ||
    combined.includes("executive checkup") || 
    combined.includes("master health checkup")
  ) {
    return {
      reportType: "COMPREHENSIVE_CHECKUP",
      confidence: 0.96,
      reasons: [
        `Multi-panel package detected spanning ${matchedCategories} medical domains: ${detectedSubtypes.join(", ")}`
      ],
      secondaryTypes: detectedSubtypes,
    };
  }

  // 2. Check for ECG explicitly (Highest priority for distinct cardiac waveforms/measurements)
  const ecgKeywords = REPORT_TYPE_KEYWORDS.CARDIAC_ECG;
  let ecgScore = 0;
  const matchedEcg: string[] = [];

  for (const kw of ecgKeywords) {
    if (combined.includes(kw)) {
      ecgScore += (kw.length > 5 ? 2 : 1);
      matchedEcg.push(kw);
    }
  }

  // Strong ECG indicators (e.g. Lead labels, PR interval, QRS, QTc, rhythm strip)
  const hasStrongEcgSignal = 
    matchedEcg.some(k => ["pr interval", "qrs duration", "qtc", "sinus rhythm", "12-lead", "vent. rate", "25 mm/s"].includes(k)) ||
    cleanName.includes("ecg") || cleanName.includes("ekg");

  if (hasStrongEcgSignal && ecgScore >= 3) {
    return {
      reportType: "CARDIAC_ECG",
      confidence: Math.min(0.99, 0.75 + ecgScore * 0.05),
      reasons: [`Identified ECG waveform / measurement markers: ${matchedEcg.slice(0, 5).join(", ")}`],
    };
  }

  // 3. Score all individual categories
  const scores: Array<{ type: MedicalReportType; score: number; matches: string[] }> = [];

  for (const [cat, kws] of Object.entries(REPORT_TYPE_KEYWORDS)) {
    if (cat === "COMPREHENSIVE_CHECKUP" || cat === "UNKNOWN") continue;
    const type = cat as MedicalReportType;
    let score = 0;
    const matches: string[] = [];

    // Filename match bonus
    if (cleanName.includes(type.toLowerCase().replace(/_/g, " "))) {
      score += 4;
    }

    for (const kw of kws) {
      if (combined.includes(kw)) {
        score += kw.length > 5 ? 2 : 1;
        matches.push(kw);
      }
    }

    if (score > 0) {
      scores.push({ type, score, matches });
    }
  }

  scores.sort((a, b) => b.score - a.score);

  if (scores.length > 0 && scores[0].score >= 2) {
    const winner = scores[0];
    const confidence = Math.min(0.98, 0.65 + winner.score * 0.05);
    return {
      reportType: winner.type,
      confidence,
      reasons: [`Matched characteristic clinical terminology: ${winner.matches.slice(0, 5).join(", ")}`],
      secondaryTypes: scores.slice(1, 3).map(s => s.type),
    };
  }

  // Fallback to General Laboratory if text looks clinical, else UNKNOWN
  if (combined.includes("test") || combined.includes("result") || combined.includes("specimen") || combined.includes("patient")) {
    return {
      reportType: "GENERAL_LABORATORY",
      confidence: 0.70,
      reasons: ["Contains general clinical laboratory identifiers"],
    };
  }

  return {
    reportType: "UNKNOWN",
    confidence: 0.30,
    reasons: ["Insufficient clinical keywords detected for automated classification"],
  };
}

/**
 * Multimodal AI classifier with deterministic fallback.
 * Uses Gemini vision when available to visually identify ECG grids, radiology films, or lab tables.
 */
export async function classifyDocument(input: {
  text?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
}): Promise<ClassificationResult> {
  const fileName = input.fileName || "document";

  // Fast text classification first
  if (input.text && input.text.trim().length > 20) {
    const textRes = classifyDocumentText(input.text, fileName);
    if (textRes.confidence >= 0.85) {
      return textRes;
    }
  }

  // Filename heuristics
  const lowerName = fileName.toLowerCase();
  if (lowerName.includes("ecg") || lowerName.includes("ekg")) {
    return {
      reportType: "CARDIAC_ECG",
      confidence: 0.95,
      reasons: ["Identified as ECG from file metadata and nomenclature"],
    };
  }
  if (lowerName.includes("xray") || lowerName.includes("x-ray") || lowerName.includes("ct_") || lowerName.includes("mri_")) {
    return {
      reportType: "RADIOLOGY_IMAGING",
      confidence: 0.95,
      reasons: ["Identified as Radiology / Imaging from file metadata"],
    };
  }
  if (lowerName.includes("urine")) {
    return {
      reportType: "URINALYSIS",
      confidence: 0.92,
      reasons: ["Identified as Urinalysis from file metadata"],
    };
  }

  // Check Gemini multimodal if base64 file data provided
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (apiKey && apiKey.trim() && apiKey !== "your_gemini_api_key_here" && input.fileBase64 && input.mimeType) {
    try {
      const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
      const prompt = `Classify this medical document into exactly ONE category from this list:
[HEMATOLOGY, BIOCHEMISTRY, LIVER_FUNCTION, KIDNEY_FUNCTION, LIPID_PROFILE, THYROID_ENDOCRINE, URINALYSIS, CARDIAC_ECG, CARDIAC_ECHO_ENZYMES, RADIOLOGY_IMAGING, COAGULATION_OTHER, COMPREHENSIVE_CHECKUP, GENERAL_LABORATORY, UNKNOWN]

SPECIAL FOCUS:
If this document is an ECG graph, 12-lead rhythm strip, or contains ECG measurements (Heart Rate, PR, QRS, QT/QTc, Axis), classify as "CARDIAC_ECG".

Reply strictly with JSON:
{
  "category": "CARDIAC_ECG",
  "confidence": 0.95,
  "reason": "Brief clinical reasoning"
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
          config: {
            responseMimeType: "application/json",
          },
        }),
        7000,
        "Classifier model"
      );

      const parsed = JSON.parse(res.text || "{}");
      if (parsed.category) {
        return {
          reportType: parsed.category as MedicalReportType,
          confidence: parsed.confidence || 0.92,
          reasons: [parsed.reason || "Classified via multimodal inspection"],
        };
      }
    } catch {
      // Fall through to deterministic classification
    }
  }

  // Fallback to text classification if available
  return classifyDocumentText(input.text || "", fileName);
}
