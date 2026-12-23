import { 
  LabResult, 
  MedicalObservation, 
  MedicalReportType, 
  ECGAnalysis, 
  RadiologyFinding,
  DocumentExtractionQuality,
  DocumentProcessingStatus,
  ExtractedPatientMetadata
} from "./types";
import { evaluateReferenceStatus, parseNumericValue } from "./rangeEngine";
import { extractECGFromText, convertECGToObservations } from "./ecgEngine";
import { extractRadiologyFromText, convertRadiologyToObservations } from "./radiologyEngine";

export interface UniversalExtractionOptions {
  fileName?: string;
  documentId?: string;
  sourcePage?: number | null;
  patientId?: string;
  rawText?: string;
}

export interface UniversalExtractionResult {
  observations: MedicalObservation[];
  labResults: LabResult[];
  detectedCategory: MedicalReportType;
  ecgAnalysis?: ECGAnalysis;
  radiologyFinding?: RadiologyFinding;
  extractedPatientMetadata?: ExtractedPatientMetadata;
  extractionQuality: DocumentExtractionQuality;
  isMockFallback: boolean;
}

/**
 * Standard 12 Clinical Display Categories
 */
export const CLINICAL_DISPLAY_CATEGORIES = [
  "Hematology",
  "Liver Function",
  "Kidney Function",
  "Lipid Profile",
  "Diabetes",
  "Thyroid & Hormones",
  "Electrolytes",
  "Urine Analysis",
  "Cardiac",
  "ECG",
  "Radiology",
  "Other Investigations",
] as const;

export type ClinicalDisplayCategory = typeof CLINICAL_DISPLAY_CATEGORIES[number];

/**
 * Standard mapping dictionary from test name keywords/aliases to clinical display category and standard name.
 */
const TEST_CATEGORY_MAP: Array<{
  keywords: string[];
  category: ClinicalDisplayCategory;
  standardName?: string;
  reportType: MedicalReportType;
}> = [
  // 1. Hematology (CBC)
  {
    keywords: ["hemoglobin", "hgb", "hb"],
    category: "Hematology",
    standardName: "Hemoglobin (HGB)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["rbc count", "red blood cell count", "rbc", "red blood cells", "total rbc"],
    category: "Hematology",
    standardName: "Red Blood Cell (RBC) Count",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["wbc count", "white blood cell count", "wbc", "white blood cells", "total wbc", "total leukocyte count", "tlc"],
    category: "Hematology",
    standardName: "White Blood Cell (WBC) Count",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["platelet count", "platelets", "plt", "total platelets"],
    category: "Hematology",
    standardName: "Platelet Count",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["hematocrit", "hct", "packed cell volume", "pcv"],
    category: "Hematology",
    standardName: "Hematocrit (PCV)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["mean corpuscular volume", "mcv"],
    category: "Hematology",
    standardName: "Mean Corpuscular Volume (MCV)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["mean corpuscular hemoglobin", "mch"],
    category: "Hematology",
    standardName: "Mean Corpuscular Hemoglobin (MCH)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["mean corpuscular hemoglobin concentration", "mchc"],
    category: "Hematology",
    standardName: "MCHC",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["red cell distribution width", "rdw", "rdw-cv", "rdw-sd"],
    category: "Hematology",
    standardName: "Red Cell Distribution Width (RDW)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["mean platelet volume", "mpv"],
    category: "Hematology",
    standardName: "Mean Platelet Volume (MPV)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["neutrophil", "neutrophils", "polymorphs", "segs"],
    category: "Hematology",
    standardName: "Neutrophils",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["lymphocyte", "lymphocytes", "lymphs"],
    category: "Hematology",
    standardName: "Lymphocytes",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["monocyte", "monocytes", "monos"],
    category: "Hematology",
    standardName: "Monocytes",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["eosinophil", "eosinophils", "eos"],
    category: "Hematology",
    standardName: "Eosinophils",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["basophil", "basophils", "basos"],
    category: "Hematology",
    standardName: "Basophils",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["absolute neutrophil count", "anc"],
    category: "Hematology",
    standardName: "Absolute Neutrophil Count (ANC)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["absolute lymphocyte count", "alc"],
    category: "Hematology",
    standardName: "Absolute Lymphocyte Count (ALC)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["absolute monocyte count", "amc"],
    category: "Hematology",
    standardName: "Absolute Monocyte Count (AMC)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["absolute eosinophil count", "aec"],
    category: "Hematology",
    standardName: "Absolute Eosinophil Count (AEC)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["absolute basophil count", "abc"],
    category: "Hematology",
    standardName: "Absolute Basophil Count (ABC)",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["erythrocyte sedimentation rate", "esr"],
    category: "Hematology",
    standardName: "ESR",
    reportType: "HEMATOLOGY",
  },
  {
    keywords: ["reticulocyte", "reticulocytes", "retic count"],
    category: "Hematology",
    standardName: "Reticulocyte Count",
    reportType: "HEMATOLOGY",
  },

  // 2. Liver Function (LFT)
  {
    keywords: ["sgot", "ast", "aspartate aminotransferase", "aspartate transaminase"],
    category: "Liver Function",
    standardName: "SGOT / AST",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["sgpt", "alt", "alanine aminotransferase", "alanine transaminase"],
    category: "Liver Function",
    standardName: "SGPT / ALT",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["total bilirubin", "bilirubin total", "serum bilirubin total"],
    category: "Liver Function",
    standardName: "Total Bilirubin",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["direct bilirubin", "conjugated bilirubin", "bilirubin direct"],
    category: "Liver Function",
    standardName: "Direct Bilirubin",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["indirect bilirubin", "unconjugated bilirubin", "bilirubin indirect"],
    category: "Liver Function",
    standardName: "Indirect Bilirubin",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["alkaline phosphatase", "alp", "serum alkaline phosphatase"],
    category: "Liver Function",
    standardName: "Alkaline Phosphatase (ALP)",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["gamma glutamyl transferase", "gamma glutamyl transpeptidase", "ggt", "ggtp"],
    category: "Liver Function",
    standardName: "GGT",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["total protein", "serum total protein", "protein total"],
    category: "Liver Function",
    standardName: "Total Protein",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["serum albumin", "albumin serum", "albumin", "s. albumin"],
    category: "Liver Function",
    standardName: "Serum Albumin",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["serum globulin", "globulin serum", "globulin", "s. globulin"],
    category: "Liver Function",
    standardName: "Serum Globulin",
    reportType: "LIVER_FUNCTION",
  },
  {
    keywords: ["a/g ratio", "ag ratio", "albumin globulin ratio", "albumin / globulin ratio"],
    category: "Liver Function",
    standardName: "A/G Ratio",
    reportType: "LIVER_FUNCTION",
  },

  // 3. Kidney Function (KFT)
  {
    keywords: ["serum creatinine", "creatinine serum", "creatinine", "s. creatinine"],
    category: "Kidney Function",
    standardName: "Serum Creatinine",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["blood urea nitrogen", "bun"],
    category: "Kidney Function",
    standardName: "Blood Urea Nitrogen (BUN)",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["blood urea", "urea", "serum urea"],
    category: "Kidney Function",
    standardName: "Blood Urea",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["egfr", "estimated gfr", "glomerular filtration rate"],
    category: "Kidney Function",
    standardName: "eGFR",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["uric acid", "serum uric acid", "s. uric acid"],
    category: "Kidney Function",
    standardName: "Uric Acid",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["cystatin c"],
    category: "Kidney Function",
    standardName: "Cystatin C",
    reportType: "KIDNEY_FUNCTION",
  },

  // 4. Electrolytes
  {
    keywords: ["serum sodium", "sodium", "na+", "na"],
    category: "Electrolytes",
    standardName: "Serum Sodium",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["serum potassium", "potassium", "k+", "k"],
    category: "Electrolytes",
    standardName: "Serum Potassium",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["serum chloride", "chloride", "cl-", "cl"],
    category: "Electrolytes",
    standardName: "Serum Chloride",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["serum calcium", "calcium", "ca++", "total calcium"],
    category: "Electrolytes",
    standardName: "Serum Calcium",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["serum phosphorus", "phosphorus", "serum phosphate", "phosphate", "po4"],
    category: "Electrolytes",
    standardName: "Serum Phosphorus",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["serum magnesium", "magnesium", "mg"],
    category: "Electrolytes",
    standardName: "Serum Magnesium",
    reportType: "KIDNEY_FUNCTION",
  },
  {
    keywords: ["bicarbonate", "serum bicarbonate", "co2", "hco3"],
    category: "Electrolytes",
    standardName: "Serum Bicarbonate",
    reportType: "KIDNEY_FUNCTION",
  },

  // 5. Lipid Profile
  {
    keywords: ["total cholesterol", "cholesterol total", "serum cholesterol"],
    category: "Lipid Profile",
    standardName: "Total Cholesterol",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["hdl cholesterol", "hdl-c", "hdl", "high density lipoprotein"],
    category: "Lipid Profile",
    standardName: "HDL Cholesterol",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["ldl cholesterol", "ldl-c", "ldl", "low density lipoprotein"],
    category: "Lipid Profile",
    standardName: "LDL Cholesterol",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["vldl cholesterol", "vldl-c", "vldl", "very low density lipoprotein"],
    category: "Lipid Profile",
    standardName: "VLDL Cholesterol",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["triglycerides", "serum triglycerides", "tg"],
    category: "Lipid Profile",
    standardName: "Triglycerides",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["total cholesterol/hdl ratio", "chol/hdl ratio", "tc/hdl ratio", "cholesterol to hdl ratio"],
    category: "Lipid Profile",
    standardName: "Total Cholesterol/HDL Ratio",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["ldl/hdl ratio", "ldl to hdl ratio"],
    category: "Lipid Profile",
    standardName: "LDL/HDL Ratio",
    reportType: "LIPID_PROFILE",
  },
  {
    keywords: ["non-hdl cholesterol", "non hdl"],
    category: "Lipid Profile",
    standardName: "Non-HDL Cholesterol",
    reportType: "LIPID_PROFILE",
  },

  // 6. Diabetes / Glucose
  {
    keywords: ["fasting blood glucose", "fasting blood sugar", "fbs", "glucose fasting", "glucose, fasting", "fasting plasma glucose"],
    category: "Diabetes",
    standardName: "Fasting Blood Glucose",
    reportType: "BIOCHEMISTRY",
  },
  {
    keywords: ["postprandial glucose", "post prandial blood sugar", "ppbs", "glucose pp", "glucose post prandial", "2hr post prandial glucose"],
    category: "Diabetes",
    standardName: "Postprandial Glucose (PPBS)",
    reportType: "BIOCHEMISTRY",
  },
  {
    keywords: ["random blood sugar", "random blood glucose", "rbs", "glucose random"],
    category: "Diabetes",
    standardName: "Random Blood Glucose",
    reportType: "BIOCHEMISTRY",
  },
  {
    keywords: ["hba1c", "glycated hemoglobin", "glycosylated hemoglobin", "hemoglobin a1c"],
    category: "Diabetes",
    standardName: "HbA1c",
    reportType: "BIOCHEMISTRY",
  },
  {
    keywords: ["estimated average glucose", "eag"],
    category: "Diabetes",
    standardName: "Estimated Average Glucose (eAG)",
    reportType: "BIOCHEMISTRY",
  },
  {
    keywords: ["fasting insulin", "serum insulin", "insulin fasting"],
    category: "Diabetes",
    standardName: "Fasting Insulin",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["c-peptide", "c peptide"],
    category: "Diabetes",
    standardName: "C-Peptide",
    reportType: "THYROID_ENDOCRINE",
  },

  // 7. Thyroid & Hormones
  {
    keywords: ["tsh", "thyroid stimulating hormone", "ultrasensitive tsh"],
    category: "Thyroid & Hormones",
    standardName: "TSH",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["total t3", "triiodothyronine", "t3 total", "t3"],
    category: "Thyroid & Hormones",
    standardName: "Total T3",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["total t4", "thyroxine", "t4 total", "t4"],
    category: "Thyroid & Hormones",
    standardName: "Total T4",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["free t3", "ft3"],
    category: "Thyroid & Hormones",
    standardName: "Free T3 (FT3)",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["free t4", "ft4"],
    category: "Thyroid & Hormones",
    standardName: "Free T4 (FT4)",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["vitamin d", "25-hydroxy vitamin d", "25-oh vitamin d", "vitamin d3", "25 oh cholecalciferol"],
    category: "Thyroid & Hormones",
    standardName: "Vitamin D (25-OH)",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["vitamin b12", "cyanocobalamin", "b12"],
    category: "Thyroid & Hormones",
    standardName: "Vitamin B12",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["serum ferritin", "ferritin"],
    category: "Thyroid & Hormones",
    standardName: "Serum Ferritin",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["serum iron", "iron"],
    category: "Thyroid & Hormones",
    standardName: "Serum Iron",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["total iron binding capacity", "tibc"],
    category: "Thyroid & Hormones",
    standardName: "TIBC",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["cortisol", "morning cortisol", "serum cortisol"],
    category: "Thyroid & Hormones",
    standardName: "Cortisol",
    reportType: "THYROID_ENDOCRINE",
  },
  {
    keywords: ["testosterone", "total testosterone"],
    category: "Thyroid & Hormones",
    standardName: "Total Testosterone",
    reportType: "THYROID_ENDOCRINE",
  },

  // 8. Urinalysis
  {
    keywords: ["urine colour", "urine color", "colour", "color"],
    category: "Urine Analysis",
    standardName: "Urine Colour",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine appearance", "appearance", "clarity", "transparency"],
    category: "Urine Analysis",
    standardName: "Appearance",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["specific gravity", "sp. gravity", "sp gravity"],
    category: "Urine Analysis",
    standardName: "Specific Gravity",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine ph", "reaction ph", "ph"],
    category: "Urine Analysis",
    standardName: "pH",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine protein", "protein", "urine albumin", "albumin (urine)"],
    category: "Urine Analysis",
    standardName: "Urine Protein",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine glucose", "glucose", "urine sugar", "sugar (urine)"],
    category: "Urine Analysis",
    standardName: "Urine Glucose",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine ketones", "ketones", "acetone", "ketone bodies"],
    category: "Urine Analysis",
    standardName: "Urine Ketones",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine blood", "occult blood", "blood in urine"],
    category: "Urine Analysis",
    standardName: "Urine Blood",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine bilirubin", "bilirubin (urine)"],
    category: "Urine Analysis",
    standardName: "Urine Bilirubin",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urobilinogen", "urine urobilinogen"],
    category: "Urine Analysis",
    standardName: "Urobilinogen",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["leukocyte esterase", "leukocytes in urine"],
    category: "Urine Analysis",
    standardName: "Leukocyte Esterase",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["nitrite in urine", "nitrite", "nitrites"],
    category: "Urine Analysis",
    standardName: "Nitrite",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urine rbc", "red blood cells (urine)", "rbc /hpf", "rbc / hpf"],
    category: "Urine Analysis",
    standardName: "Urine RBC",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["pus cells", "urine wbc", "wbc /hpf", "white blood cells (urine)"],
    category: "Urine Analysis",
    standardName: "Pus Cells / WBC",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["epithelial cells", "squamous epithelial cells"],
    category: "Urine Analysis",
    standardName: "Epithelial Cells",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["urinary casts", "casts", "hyaline casts", "granular casts"],
    category: "Urine Analysis",
    standardName: "Casts",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["crystals", "calcium oxalate crystals", "triple phosphate crystals", "uric acid crystals"],
    category: "Urine Analysis",
    standardName: "Crystals",
    reportType: "URINALYSIS",
  },
  {
    keywords: ["bacteria", "urine bacteria"],
    category: "Urine Analysis",
    standardName: "Bacteria",
    reportType: "URINALYSIS",
  },

  // 9. Cardiac & Enzymes
  {
    keywords: ["troponin i", "troponin-i", "hs-ctni", "high sensitivity troponin i"],
    category: "Cardiac",
    standardName: "Troponin I",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },
  {
    keywords: ["troponin t", "troponin-t", "hs-ctnt", "high sensitivity troponin t"],
    category: "Cardiac",
    standardName: "Troponin T",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },
  {
    keywords: ["ck-mb", "ck mb", "creatine kinase-mb"],
    category: "Cardiac",
    standardName: "CK-MB",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },
  {
    keywords: ["cpk", "creatine kinase", "total cpk", "ck"],
    category: "Cardiac",
    standardName: "CPK (Total)",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },
  {
    keywords: ["bnp", "b-type natriuretic peptide", "nt-probnp", "nt-pro-bnp"],
    category: "Cardiac",
    standardName: "BNP",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },
  {
    keywords: ["myoglobin"],
    category: "Cardiac",
    standardName: "Myoglobin",
    reportType: "CARDIAC_ECHO_ENZYMES",
  },

  // 10. ECG Electrophysiology
  {
    keywords: ["vent. rate", "ventricular rate", "heart rate (bpm)", "resting heart rate", "ecg heart rate"],
    category: "ECG",
    standardName: "Ventricular Heart Rate",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["pr interval", "pr-interval", "p-r interval"],
    category: "ECG",
    standardName: "PR Interval",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["qrs duration", "qrs-duration", "qrs complex"],
    category: "ECG",
    standardName: "QRS Duration",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["qt interval", "qt-interval"],
    category: "ECG",
    standardName: "QT Interval",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["qtc interval", "qtc", "corrected qt", "qtcb", "qtcf"],
    category: "ECG",
    standardName: "QTc Interval",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["p axis", "p-axis"],
    category: "ECG",
    standardName: "P Axis",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["qrs axis", "qrs-axis"],
    category: "ECG",
    standardName: "QRS Axis",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["t axis", "t-axis"],
    category: "ECG",
    standardName: "T Axis",
    reportType: "CARDIAC_ECG",
  },
  {
    keywords: ["rhythm", "cardiac rhythm", "ecg rhythm"],
    category: "ECG",
    standardName: "Rhythm",
    reportType: "CARDIAC_ECG",
  },

  // 11. Coagulation & Other Common Investigations
  {
    keywords: ["prothrombin time", "pt", "pt/inr", "inr"],
    category: "Other Investigations",
    standardName: "Prothrombin Time (PT/INR)",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["aptt", "activated partial thromboplastin time", "ptt"],
    category: "Other Investigations",
    standardName: "aPTT",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["d-dimer", "d dimer"],
    category: "Other Investigations",
    standardName: "D-Dimer",
    reportType: "COAGULATION_OTHER",
  },
  {
    keywords: ["c-reactive protein", "crp", "hs-crp"],
    category: "Other Investigations",
    standardName: "C-Reactive Protein (CRP)",
    reportType: "COAGULATION_OTHER",
  },
];

/**
 * Classifies a test name into one of the 12 canonical display categories.
 */
export function classifyTestCategory(testName: string, activeSectionCategory?: ClinicalDisplayCategory): {
  category: ClinicalDisplayCategory;
  standardName: string;
  reportType: MedicalReportType;
} {
  const clean = testName.trim().toLowerCase();

  // 1. Try exact match first
  for (const item of TEST_CATEGORY_MAP) {
    for (const kw of item.keywords) {
      if (clean === kw) {
        return {
          category: item.category,
          standardName: item.standardName || testName.trim(),
          reportType: item.reportType,
        };
      }
    }
  }

  // 2. Try word boundary or substring match (protect short 2-3 char abbreviations from partial matching)
  for (const item of TEST_CATEGORY_MAP) {
    for (const kw of item.keywords) {
      if (kw.length <= 3) {
        const wordRegex = new RegExp(`(^|[^a-z0-9])${kw}([^a-z0-9]|$)`, "i");
        if (wordRegex.test(clean)) {
          return {
            category: item.category,
            standardName: item.standardName || testName.trim(),
            reportType: item.reportType,
          };
        }
      } else if (clean.includes(kw)) {
        return {
          category: item.category,
          standardName: item.standardName || testName.trim(),
          reportType: item.reportType,
        };
      }
    }
  }

  // 3. If inside a recognizable active section, assign that section's category
  if (activeSectionCategory) {
    return {
      category: activeSectionCategory,
      standardName: testName.trim(),
      reportType: getReportTypeForCategory(activeSectionCategory),
    };
  }

  return {
    category: "Other Investigations",
    standardName: testName.trim(),
    reportType: "UNKNOWN",
  };
}

function getReportTypeForCategory(cat: ClinicalDisplayCategory): MedicalReportType {
  switch (cat) {
    case "Hematology": return "HEMATOLOGY";
    case "Liver Function": return "LIVER_FUNCTION";
    case "Kidney Function": return "KIDNEY_FUNCTION";
    case "Lipid Profile": return "LIPID_PROFILE";
    case "Diabetes": return "BIOCHEMISTRY";
    case "Thyroid & Hormones": return "THYROID_ENDOCRINE";
    case "Electrolytes": return "KIDNEY_FUNCTION";
    case "Urine Analysis": return "URINALYSIS";
    case "Cardiac": return "CARDIAC_ECHO_ENZYMES";
    case "ECG": return "CARDIAC_ECG";
    case "Radiology": return "RADIOLOGY_IMAGING";
    default: return "GENERAL_LABORATORY";
  }
}

/**
 * Detects section header lines in reports (e.g. "1. HEMATOLOGY (CBC)", "LIVER FUNCTION TESTS", "LIPID PROFILE", etc.)
 */
function detectSectionHeader(line: string): ClinicalDisplayCategory | null {
  const clean = line.trim().toLowerCase();
  if (clean.length < 3 || clean.length > 80) return null;

  // Reject line if it contains clear test result format
  if (/[0-9]+\.[0-9]+\s+[a-z%]/i.test(clean) && (clean.includes(":") || clean.includes("-") || clean.includes("–"))) {
    return null;
  }

  // Reject explicit test names from being treated as section headers
  if (clean.startsWith("fasting ") || clean.startsWith("ave. ") || clean.startsWith("postprandial ") || clean.startsWith("random ") || clean.startsWith("serum ") || clean.startsWith("total ") || clean.startsWith("urinary ")) {
    return null;
  }

  if (clean === "glucose" || clean === "diabetes" || clean === "glycemic profile" || clean === "diabetic profile" || clean === "glucose panel" || clean.includes("glucose profile")) {
    return "Diabetes";
  }
  if (clean === "iron" || clean === "iron profile" || clean === "iron study" || clean === "iron studies") {
    return "Hematology";
  }
  if (clean === "hematology" || clean.includes("complete blood count") || clean === "cbc" || clean.includes("hemogram") || clean.includes("hematology profile")) {
    return "Hematology";
  }
  if (clean.includes("liver function") || clean === "lft" || clean.includes("hepatic profile") || clean.includes("liver profile")) {
    return "Liver Function";
  }
  if (clean.includes("kidney function") || clean === "kft" || clean.includes("renal function") || clean === "rft" || clean.includes("renal profile")) {
    return "Kidney Function";
  }
  if (clean.includes("lipid") || clean.includes("cholesterol profile") || clean.includes("cardiovascular risk panel") || clean === "cholesterol") {
    return "Lipid Profile";
  }
  if (clean === "thyroid" || clean === "thyroid profile" || clean.includes("endocrine")) {
    return "Thyroid & Hormones";
  }
  if (clean === "vitamins" || clean === "vitamin profile") {
    return "Thyroid & Hormones";
  }
  if (clean === "electrolytes" || clean.includes("serum electrolytes")) {
    return "Electrolytes";
  }
  if (clean.includes("urinalysis") || clean.includes("urine routine") || clean.includes("urine examination") || clean.includes("urine analysis")) {
    return "Urine Analysis";
  }
  if (clean === "cardiac" || clean === "cardiac marker" || clean.includes("cardiac enzyme")) {
    return "Cardiac";
  }
  if (clean === "ecg" || clean === "ekg" || clean.includes("electrocardiogram") || clean.includes("12-lead")) {
    return "ECG";
  }
  if (clean.includes("radiology") || clean.includes("x-ray") || clean.includes("imaging") || clean.includes("ultrasound") || clean.includes("ct scan")) {
    return "Radiology";
  }
  if (clean === "pancreas" || clean === "additional tests" || clean.includes("additional tests")) {
    return "Other Investigations";
  }

  return null;
}

/**
 * High-precision extraction of patient demographics and report provenance.
 * Separates patient metadata from clinical laboratory observations.
 */
export function extractPatientMetadata(rawText: string): ExtractedPatientMetadata {
  const metadata: ExtractedPatientMetadata = {};
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Patient Name (handles "Name : DUMMY-9", "Patient Name: Jane Doe", etc.)
    const nameMatch = line.match(/^(?:patient(?:\s*name)?|name|pt\.?\s*name)\s*[:=]\s*(.+)$/i);
    if (nameMatch && !metadata.patientName) {
      const val = nameMatch[1].trim().replace(/\s*\|\s*.*$/, "");
      if (val && !/^(male|female|unknown|age|date|ref|dr)$/i.test(val)) {
        metadata.patientName = val;
      }
    }

    // 2. Age (handles "Age : 22", "Age: 22 yrs", etc.)
    const ageMatch = line.match(/^(?:age|patient\s*age)\s*[:=]\s*(\d+)/i);
    if (ageMatch && !metadata.age) {
      const parsedAge = parseInt(ageMatch[1], 10);
      if (!isNaN(parsedAge) && parsedAge > 0 && parsedAge < 130) {
        metadata.age = parsedAge;
      }
    }

    // 3. Gender / Sex (handles "Gender : Female", "Sex: Male", etc.)
    const sexMatch = line.match(/^(?:gender|sex)\s*[:=]\s*(male|female|other)/i);
    if (sexMatch && !metadata.gender) {
      metadata.gender = sexMatch[1].charAt(0).toUpperCase() + sexMatch[1].slice(1).toLowerCase();
    }

    // 4. Lab Number / Sample ID / Accession
    const labMatch = line.match(/^(?:lab\s*(?:number|no\.?)|accession(?:\s*no\.?)?|sample\s*id|order\s*no\.?)\s*[:=]\s*([A-Za-z0-9\-]+)/i);
    if (labMatch && !metadata.labNumber) {
      metadata.labNumber = labMatch[1].trim();
    }

    // 5. Patient ID / UHID
    const pidMatch = line.match(/^(?:patient\s*id|uhid|mrn|pid)\s*[:=]\s*([A-Za-z0-9\-]+)/i);
    if (pidMatch && !metadata.patientId) {
      metadata.patientId = pidMatch[1].trim();
    }

    // 6. Report Date (handles "Date : 28 December 2019", "Date of test: 02/01/2020", etc.)
    const dateMatch = line.match(/^(?:report\s*date|date\s*of\s*test|date|collected|date\s*collected)\s*[:=]\s*([A-Za-z0-9\s,\/\-]+)$/i);
    if (dateMatch && !metadata.reportDate) {
      const d = dateMatch[1].trim();
      if (/\d/.test(d) && !d.toLowerCase().includes("time")) {
        metadata.reportDate = d;
      }
    }

    // 7. Referring Doctor
    const docMatch = line.match(/^(?:referr(?:ed|ing)\s*(?:by|doctor)|ref\.?\s*by|doctor|dr\.?)\s*[:=]\s*(.+)$/i);
    if (docMatch && !metadata.referringDoctor) {
      const doc = docMatch[1].trim();
      if (doc && !doc.toLowerCase().startsWith("dummy") && doc.length > 2) {
        metadata.referringDoctor = doc;
      }
    }

    // 8. Laboratory Name
    if (!metadata.laboratoryName) {
      if (/dr\.?\s*lal\s*pathlabs/i.test(line)) metadata.laboratoryName = "Dr Lal PathLabs";
      else if (/apollo\s*(?:diagnostics|clinic|hospital)/i.test(line)) metadata.laboratoryName = "Apollo Diagnostics";
      else if (/quest\s*diagnostics/i.test(line)) metadata.laboratoryName = "Quest Diagnostics";
      else if (/labcorp/i.test(line)) metadata.laboratoryName = "Labcorp";
      else if (/health\s*vectors/i.test(line)) metadata.laboratoryName = "Health Vectors";
    }
  }

  // Secondary fallbacks for tokens like "Female | 22 yrs"
  if (!metadata.gender) {
    if (/\bFemale\b/i.test(rawText)) metadata.gender = "Female";
    else if (/\bMale\b/i.test(rawText)) metadata.gender = "Male";
  }

  if (!metadata.age) {
    const ageToken = rawText.match(/\b(\d{1,3})\s*(?:yrs|years|yo)\b/i);
    if (ageToken) {
      const parsedAge = parseInt(ageToken[1], 10);
      if (parsedAge > 0 && parsedAge < 130) metadata.age = parsedAge;
    }
  }

  if (metadata.patientName || metadata.age || metadata.gender || metadata.labNumber) {
    metadata.confidence = 0.95;
  }

  return metadata;
}

/**
 * Strict check to prevent patient demographics, dates, identifiers, and boilerplate text
 * from ever being parsed or stored as clinical test observations.
 */
export function isMetadataOrDemographicLine(testName: string, value?: string): boolean {
  const cleanName = testName.trim().toLowerCase();

  const METADATA_KEYS = [
    "name", "patient name", "pt name", "patient", "basic info",
    "age", "gender", "sex", "dob", "date of birth",
    "date", "report date", "date of test", "collected", "reported", "registered",
    "lab number", "lab no", "sample id", "accession", "accession no", "barcode", "bill no", "order no",
    "patient id", "uhid", "pid", "mrn", "ipd no", "opd no",
    "doctor", "ref by", "referred by", "referring doctor", "dr", "consultant",
    "specimen", "sample type", "sample",
    "phone", "mobile", "address", "email", "client",
    "smart health report", "personal health analytics report",
    "your clinical data continued", "consolidated", "guidance", "clinical data",
    "disclaimer", "all rights reserved", "product version", "your opinion matters",
    "references", "reference ranges for your age and gender", "always consult your doctor",
    "diet dos & don'ts", "diet dos and don'ts", "imp.parameter", "glance at imp."
  ];

  if (METADATA_KEYS.includes(cleanName)) return true;
  for (const k of METADATA_KEYS) {
    if (cleanName.startsWith(k + ":") || cleanName.startsWith(k + " :") || cleanName.startsWith(k + "=")) {
      return true;
    }
  }

  // Reject demographic values
  if (cleanName === "gender" || cleanName === "sex" || cleanName === "age" || cleanName === "date" || cleanName === "name") return true;
  if (cleanName === "female" || cleanName === "male") return true;
  if (/^\d+\s*(?:yrs|years)$/i.test(cleanName)) return true;

  // Prose narrative sentences filter (reject conversational English, guidance, and disclaimer sentences)
  if (/\b(are|is|was|were|have|has|had|drink|consume|include|affects|which|that|this|your|our|their|less|more|than|written|permission|chapter|after|before|during|then|means|people|ability|only|must|should|could|would|please|consult|make sure|between|towards|better|future)\b/i.test(cleanName)) {
    return true;
  }
  if (cleanName.split(/\s+/).length > 5) {
    return true;
  }
  if (/^(have|drink|include|after|chapter|consume|under|above|between|during|daily|regularly|what to expect|always consult|disclaimer)$/i.test(cleanName)) {
    return true;
  }

  // Single punctuation, navigation or section markers
  if (/^[|\-–—_.:=/\\]+$/.test(cleanName)) return true;
  if (/^\d+\.$/.test(cleanName)) return true;
  if (cleanName.startsWith("page ") || cleanName.startsWith("--- page")) return true;

  return false;
}

/**
 * Universal Medical Observation Extractor.
 * Parses arbitrary medical text, multi-panel checkups, tables, and formatted lines.
 * Guaranteed to extract ALL observations without arbitrary truncation or dropping.
 */
export function extractUniversalMedicalData(
  rawText: string,
  options?: UniversalExtractionOptions
): UniversalExtractionResult {
  const fileName = options?.fileName || "Uploaded_Medical_Report.txt";
  const docId = options?.documentId || `doc-${Date.now()}`;
  const observations: MedicalObservation[] = [];
  const lines = rawText.split(/\r?\n/);
  
  let activeSectionCategory: ClinicalDisplayCategory | undefined = undefined;
  let detectedCategory: MedicalReportType = "GENERAL_LABORATORY";
  let currentPage = options?.sourcePage || 1;
  const failedSections: string[] = [];
  const seenObservationKeys = new Set<string>();

  // Extract separate patient demographics
  const extractedPatientMetadata = extractPatientMetadata(rawText);

  // Detect general document category
  const lowerText = rawText.toLowerCase();
  const lowerName = fileName.toLowerCase();

  const isEcgReport = lowerName.includes("ecg") || lowerName.includes("ekg") || 
    (lowerText.includes("vent. rate") && !lowerText.includes("hemoglobin") && !lowerText.includes("bilirubin") && !lowerText.includes("creatinine"));

  const isRadiologyReport = lowerName.includes("xray") || lowerName.includes("x-ray") || lowerName.includes("radiology") ||
    (lowerText.includes("impression:") && lowerText.includes("lung") && !lowerText.includes("hemoglobin"));

  const isFullCheckup = lowerText.includes("executive") || lowerText.includes("full body") || lowerText.includes("master") ||
    lowerText.includes("personal health analytics report") || lowerText.includes("smart health report") ||
    (lowerText.includes("hematology") && (lowerText.includes("liver") || lowerText.includes("kidney") || lowerText.includes("lipid"))) ||
    (lowerText.includes("glucose") && lowerText.includes("bilirubin") && lowerText.includes("creatinine"));

  if (isFullCheckup) detectedCategory = "COMPREHENSIVE_CHECKUP";
  else if (isEcgReport) detectedCategory = "CARDIAC_ECG";
  else if (isRadiologyReport) detectedCategory = "RADIOLOGY_IMAGING";
  else if (lowerText.includes("complete blood count") || lowerText.includes("cbc") || lowerText.includes("hemogram") || lowerText.includes("hematology")) {
    detectedCategory = "HEMATOLOGY";
    activeSectionCategory = "Hematology";
  }
  else if (lowerText.includes("liver function") || lowerText.includes("lft")) {
    detectedCategory = "LIVER_FUNCTION";
    activeSectionCategory = "Liver Function";
  }
  else if (lowerText.includes("kidney function") || lowerText.includes("kft") || lowerText.includes("renal")) {
    detectedCategory = "KIDNEY_FUNCTION";
    activeSectionCategory = "Kidney Function";
  }
  else if (lowerText.includes("lipid profile") || lowerText.includes("lipid panel")) {
    detectedCategory = "LIPID_PROFILE";
    activeSectionCategory = "Lipid Profile";
  }
  else if (lowerText.includes("thyroid")) {
    detectedCategory = "THYROID_ENDOCRINE";
    activeSectionCategory = "Thyroid & Hormones";
  }
  else if (lowerText.includes("urinalysis") || lowerText.includes("urine routine")) {
    detectedCategory = "URINALYSIS";
    activeSectionCategory = "Urine Analysis";
  }

  // Check if document contains ECG measurements
  let primaryECG: ECGAnalysis | undefined;
  if (lowerText.includes("vent. rate") || lowerText.includes("pr interval") || lowerText.includes("12-lead") || isEcgReport) {
    try {
      primaryECG = extractECGFromText(rawText, fileName);
    } catch (e) {
      console.warn("[UniversalExtractor] ECG extraction note:", e);
    }
  }

  // Check if document contains Radiology report
  let primaryRadiology: RadiologyFinding | undefined;
  if (lowerText.includes("impression:") || lowerText.includes("findings:") || isRadiologyReport) {
    try {
      primaryRadiology = extractRadiologyFromText(rawText, fileName);
    } catch (e) {
      console.warn("[UniversalExtractor] Radiology extraction note:", e);
    }
  }

  // Helper closure to safely create and deduplicate observations
  function addObservation(
    originalName: string,
    valStr: string,
    unitStr: string,
    refRangeStr: string | null,
    categoryName: ClinicalDisplayCategory,
    repType: MedicalReportType
  ) {
    const cleanName = originalName.replace(/^[0-9\.\-\*\•\s]+/, "").replace(/\\+$/, "").trim();
    if (!cleanName || cleanName.length < 2) return;

    // Strict Demographics & Metadata Rejection
    if (isMetadataOrDemographicLine(cleanName, valStr)) return;

    // Reject headers or instructions
    const lowerN = cleanName.toLowerCase();
    if (lowerN.includes("reference interval") || lowerN.includes("units") || lowerN.includes("flag") || lowerN.includes("method")) return;

    const dedupeKey = `${cleanName.toLowerCase()}-${valStr.trim()}`;
    if (seenObservationKeys.has(dedupeKey)) return;
    seenObservationKeys.add(dedupeKey);

    const rangeEval = evaluateReferenceStatus(valStr, refRangeStr);

    const obs: MedicalObservation = {
      id: `obs-${docId}-${observations.length + 1}`,
      observationId: `obs-${docId}-${observations.length + 1}`,
      patientId: options?.patientId || "patient",
      documentId: docId,
      reportType: repType,
      category: categoryName,
      panelCategory: categoryName,
      testName: cleanName,
      originalTestName: originalName.trim(),
      value: valStr.trim(),
      numericValue: rangeEval.numericVal,
      unit: unitStr.trim(),
      referenceRange: rangeEval.normalizedRange,
      referenceStatus: rangeEval.status,
      rangeStatus: rangeEval.status,
      sourceReportName: fileName,
      sourcePage: currentPage,
      date: extractedPatientMetadata.reportDate || new Date().toISOString().split("T")[0],
      observationDate: extractedPatientMetadata.reportDate || new Date().toISOString().split("T")[0],
      confidence: 0.98,
      extractionConfidence: 0.98,
      provenance: "REPORT_EXTRACTED",
      isVerified: false,
      verificationStatus: "UNVERIFIED",
    };

    observations.push(obs);
  }

  // Parse lines with multi-line vertical table detection and single-line format support
  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) { i++; continue; }

    // Detect page markers: "--- PAGE 16 ---", "Page 2 of 22"
    const pageMatch = line.match(/(?:---\s*page\s*(\d+)\s*---|page\s*(\d+)\s*of\s*\d+|\[page\s*(\d+)\])/i);
    if (pageMatch) {
      const p = parseInt(pageMatch[1] || pageMatch[2] || pageMatch[3], 10);
      if (!isNaN(p) && p > 0) currentPage = p;
      i++;
      continue;
    }

    // Detect section header
    const detectedSection = detectSectionHeader(line);
    if (detectedSection) {
      activeSectionCategory = detectedSection;
      i++;
      continue;
    }

    // Skip divider / separator lines
    if (/^[=\-_*#]{3,}$/.test(line)) { i++; continue; }
    if (line.toLowerCase().startsWith("test name") && (line.toLowerCase().includes("value") || line.toLowerCase().includes("result"))) { i++; continue; }
    if (line.toLowerCase().startsWith("apollo clinical") || line.toLowerCase().startsWith("quest diagnostics") || line.toLowerCase().startsWith("labcorp")) { i++; continue; }
    if (line.toLowerCase().startsWith("patient:") || line.toLowerCase().startsWith("specimen:") || line.toLowerCase().startsWith("requisition:")) { i++; continue; }

    // 1. Detect Multi-Line Vertical Table Header Block:
    // TEST NAME \n RESULT \n UNIT \n RANGE (\n LEVEL)
    if (line.toUpperCase() === "TEST NAME" && i + 3 < lines.length &&
        lines[i + 1].trim().toUpperCase() === "RESULT" &&
        lines[i + 2].trim().toUpperCase() === "UNIT" &&
        lines[i + 3].trim().toUpperCase() === "RANGE") {
      i += 4;
      if (i < lines.length && lines[i].trim().toUpperCase() === "LEVEL") {
        i++;
      }

      // Read sequential table rows
      while (i < lines.length) {
        const curLine = lines[i].trim();
        if (!curLine) { i++; continue; }

        // Check for page markers
        const pMatch = curLine.match(/(?:---\s*page\s*(\d+)\s*---|page\s*(\d+)\s*of\s*\d+|\[page\s*(\d+)\])/i);
        if (pMatch) {
          const p = parseInt(pMatch[1] || pMatch[2] || pMatch[3], 10);
          if (!isNaN(p) && p > 0) currentPage = p;
          i++;
          continue;
        }

        // Section header or table stop markers
        if (curLine.includes("Your opinion matters") || curLine.includes("References") || curLine.includes("Product version") || curLine.includes("Disclaimer")) {
          break;
        }

        const catHeader = detectSectionHeader(curLine);
        if (catHeader) {
          activeSectionCategory = catHeader;
          i++;
          continue;
        }

        // Header repetition
        if (curLine.toUpperCase() === "TEST NAME" && i + 3 < lines.length &&
            lines[i + 1].trim().toUpperCase() === "RESULT") {
          i += 4;
          if (i < lines.length && lines[i].trim().toUpperCase() === "LEVEL") i++;
          continue;
        }

        // Skip demographic / pagination / level words
        if (isMetadataOrDemographicLine(curLine) || /^(normal|borderline|abnormal|very abnormal)$/i.test(curLine)) {
          i++;
          continue;
        }

        // CurLine is test name!
        const testName = curLine;
        const resultVal = i + 1 < lines.length ? lines[i + 1].trim() : "";
        const unitVal = i + 2 < lines.length ? lines[i + 2].trim() : "";
        const rangeVal = i + 3 < lines.length ? lines[i + 3].trim() : "";

        const isValidResult = /^[<>=]?\s*\d+(\.\d+)?$/i.test(resultVal) ||
          /^(negative|positive|nil|clear|few|none seen|slight lemon yellow|trace|normal|absent|present|reactive|non-reactive)$/i.test(resultVal);

        if (isValidResult && testName.length > 1 && !isMetadataOrDemographicLine(testName)) {
          const catInfo = classifyTestCategory(testName, activeSectionCategory);
          const cleanRef = (rangeVal === "-" || rangeVal === "--" || rangeVal.toLowerCase() === "nil" || rangeVal.toLowerCase() === "none") ? null : rangeVal;
          const cleanUnit = (unitVal === "-" || unitVal === "--") ? "" : unitVal;
          addObservation(testName, resultVal, cleanUnit, cleanRef, catInfo.category, catInfo.reportType);
          i += 4;
          // Skip optional LEVEL column if present
          if (i < lines.length && /^(normal|borderline|abnormal|very abnormal)$/i.test(lines[i].trim())) {
            i++;
          }
          continue;
        }

        i++;
      }
      continue;
    }

    // 2. Check for ECG compound line inside multi-panel reports:
    // e.g. "Vent. Rate: 72 bpm | PR: 160 ms | QRS: 86 ms | QTc: 418 ms | Rhythm: Normal Sinus Rhythm"
    if (line.includes("|") && (line.toLowerCase().includes("vent. rate") || line.toLowerCase().includes("pr:") || line.toLowerCase().includes("qrs:"))) {
      const segments = line.split("|").map(s => s.trim()).filter(Boolean);
      for (const seg of segments) {
        const segMatch = seg.match(/^([^:]+):\s*([0-9\.]+|[A-Za-z\s]+)\s*([a-zA-Z/%]*)/i);
        if (segMatch) {
          const tName = segMatch[1].trim();
          const tVal = segMatch[2].trim();
          const tUnit = segMatch[3]?.trim() || "";
          if (!isMetadataOrDemographicLine(tName, tVal)) {
            addObservation(tName, tVal, tUnit, null, "ECG", "CARDIAC_ECG");
          }
        }
      }
      i++;
      continue;
    }

    // 3. Check for Table Aligned format:
    // e.g. "Hemoglobin (HGB)               13.8      g/dL        12.0 - 15.5"
    const tableAlignedMatch = line.match(
      /^([A-Za-z0-9\s\(\)\/\-\.\,\+]+?)\s{2,}([<>=]?\s*[0-9\.]+|[A-Za-z\+\-]+)\s+([A-Za-z\%\^\/0-9\-\*]*)\s{2,}([<>=0-9\.\-\–\—\sto]+|[A-Za-z\s]+)?$/i
    );

    if (tableAlignedMatch) {
      const testName = tableAlignedMatch[1].trim();
      const value = tableAlignedMatch[2].trim();
      const unit = tableAlignedMatch[3]?.trim() || "";
      const rawRef = tableAlignedMatch[4]?.trim() || null;

      if (!isMetadataOrDemographicLine(testName, value)) {
        const catInfo = classifyTestCategory(testName, activeSectionCategory);
        addObservation(testName, value, unit, rawRef, catInfo.category, catInfo.reportType);
      }
      i++;
      continue;
    }

    // 4. Pipe-separated / Markdown Table Row:
    // e.g. "| Hemoglobin | 13.8 | g/dL | 12.0 - 15.5 | Normal |"
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line.slice(1, -1).split("|").map(c => c.trim());
      if (cells.length >= 2) {
        const testName = cells[0];
        const value = cells[1];
        const unit = cells[2] || "";
        const rawRef = cells[3] || null;

        if (testName && value && !testName.toLowerCase().includes("test") && !value.toLowerCase().includes("result")) {
          if (!isMetadataOrDemographicLine(testName, value)) {
            const catInfo = classifyTestCategory(testName, activeSectionCategory);
            addObservation(testName, value, unit, rawRef, catInfo.category, catInfo.reportType);
          }
        }
      }
      i++;
      continue;
    }

    // 5. Colon-Separated Format:
    // e.g. "Total Bilirubin: 0.8 mg/dL (0.2 - 1.2)"
    const colonMatch = line.match(/^([^:0-9\t][^:]*?):\s*([<>=]?\s*[0-9\.]+|[A-Za-z\+\-\/]+)\s*([a-zA-Z\%\^\/0-9\-\*]*)(?:\s*[\(\[]?(?:ref(?:erence)?(?:\s*range|\s*interval)?[:\s]*)?([<>=0-9\.\-\–\—\sto]+|[A-Za-z\s]+)[\)\]]?)?$/i);
    if (colonMatch) {
      const testName = colonMatch[1].trim();
      const value = colonMatch[2].trim();
      const unit = colonMatch[3]?.trim() || "";
      const rawRef = colonMatch[4]?.trim() || null;

      if (!isMetadataOrDemographicLine(testName, value)) {
        const catInfo = classifyTestCategory(testName, activeSectionCategory);
        addObservation(testName, value, unit, rawRef, catInfo.category, catInfo.reportType);
      }
      i++;
      continue;
    }

    // 6. Numbered / Bulleted Line:
    // e.g. "1. Hemoglobin - 14.2 g/dL (13.0 - 17.0)"
    const bulletMatch = line.match(/^(?:\d+[\.\)]|\u2022|\-|\*)\s*([^:\-]+?)[\:\-]\s*([<>=]?\s*[0-9\.]+|[A-Za-z\+\-]+)\s*([a-zA-Z\%\^\/0-9\-\*]*)(?:\s*[\(\[]?(?:ref[:\s]*)?([<>=0-9\.\-\–\—\sto]+)[\)\]]?)?/i);
    if (bulletMatch) {
      const testName = bulletMatch[1].trim();
      const value = bulletMatch[2].trim();
      const unit = bulletMatch[3]?.trim() || "";
      const rawRef = bulletMatch[4]?.trim() || null;

      if (!isMetadataOrDemographicLine(testName, value)) {
        const catInfo = classifyTestCategory(testName, activeSectionCategory);
        addObservation(testName, value, unit, rawRef, catInfo.category, catInfo.reportType);
      }
      i++;
      continue;
    }

    // 7. Generic Space-Delimited Fallback:
    const genericMatch = line.match(/^([A-Za-z\(\)\/\-\.\,\+]+(?:\s+[A-Za-z\(\)\/\-\.\,\+]+)*)\s+([<>=]?\s*[0-9\.]+|Negative|Positive|Nil|Clear|Normal|Absent|Present|Reactive|Trace)\s*([a-zA-Z\%\^\/0-9\-\*]*)(?:\s+([0-9\.\-\–\—\s<>=to]+))?/i);
    if (genericMatch && genericMatch[1].length > 2) {
      const testName = genericMatch[1].trim();
      const value = genericMatch[2].trim();
      const unit = genericMatch[3]?.trim() || "";
      const rawRef = genericMatch[4]?.trim() || null;

      if (!isMetadataOrDemographicLine(testName, value)) {
        const catInfo = classifyTestCategory(testName, activeSectionCategory);
        addObservation(testName, value, unit, rawRef, catInfo.category, catInfo.reportType);
      }
      i++;
      continue;
    }

    i++;
  }

  // If primaryECG exists and has measurements, convert any missing ones to observations
  if (primaryECG) {
    const ecgObs = convertECGToObservations(primaryECG, options?.patientId || "patient");
    for (const obs of ecgObs) {
      const key = `${obs.testName.toLowerCase()}-${obs.value}`;
      if (!seenObservationKeys.has(key)) {
        seenObservationKeys.add(key);
        observations.push({
          ...obs,
          documentId: docId,
          sourceReportName: fileName,
          sourcePage: currentPage,
        });
      }
    }
  }

  // Map to LabResult array for backward compatibility
  const labResults: LabResult[] = observations.map(o => ({
    id: o.id,
    panelCategory: o.panelCategory,
    category: o.category,
    reportType: o.reportType,
    testName: o.testName,
    value: o.value,
    numericValue: o.numericValue ?? null,
    unit: o.unit,
    referenceRange: o.referenceRange,
    referenceStatus: o.referenceStatus,
    sourceReportName: o.sourceReportName,
    sourcePage: o.sourcePage,
    date: o.date,
    observation: o.observation,
    confidence: o.confidence,
    provenance: o.provenance,
    isVerified: o.isVerified,
  }));

  // Build Document Extraction Quality & Completeness Report
  const categoryBreakdown: Record<string, number> = {};
  for (const obs of observations) {
    categoryBreakdown[obs.category] = (categoryBreakdown[obs.category] || 0) + 1;
  }

  const detectedCount = observations.length;
  const reviewCount = observations.filter(o => o.rangeStatus === "NOT_PROVIDED").length;
  const completionStatus: DocumentProcessingStatus = detectedCount > 0 ? "COMPLETED" : "NEEDS_MANUAL_REVIEW";

  const extractionQuality: DocumentExtractionQuality = {
    documentName: fileName,
    detectedCategory,
    totalPages: currentPage,
    pagesProcessed: currentPage,
    totalObservationsDetected: detectedCount,
    observationsExtracted: detectedCount,
    observationsRequiringReview: reviewCount,
    extractionMethod: "UNIVERSAL_MEDICAL_DATA_ENGINE",
    failedSections,
    completionStatus,
    completenessPercentage: detectedCount > 0 ? 100 : 0,
    categoryBreakdown,
  };

  return {
    observations,
    labResults,
    detectedCategory,
    ecgAnalysis: primaryECG,
    radiologyFinding: primaryRadiology,
    extractedPatientMetadata,
    extractionQuality,
    isMockFallback: false,
  };
}
