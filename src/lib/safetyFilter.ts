import { Citation } from "./rag/types";

export interface SafetyAuditResult {
  passed: boolean;
  violations: string[];
  hasDisclaimer: boolean;
  sanitizedText: string;
  isEmergency?: boolean;
  emergencyCategory?: string;
  emergencyGuidance?: string;
}

export interface EmergencyAssessment {
  isEmergency: boolean;
  category?: "cardiac" | "cerebrovascular" | "respiratory" | "neurological" | "hemorrhage" | "anaphylaxis" | "crisis";
  severity: "CRITICAL" | "HIGH" | "NONE";
  redFlags: string[];
  guidanceText: string;
}

export const MANDATORY_DISCLAIMER = 
  "DISCLAIMER: MedLens is an educational and clinical information organization tool for synthetic/demo data. It does NOT provide medical diagnosis, prescribe medications, or recommend treatment plans. All laboratory findings and medical history must be evaluated by a licensed healthcare physician.";

// ----------------------------------------------------------------------------
// 1. Emergency Intent Detection (Pre-Retrieval Fast Triage)
// ----------------------------------------------------------------------------

const EMERGENCY_PATTERNS: Array<{
  category: EmergencyAssessment["category"];
  patterns: RegExp[];
  redFlags: string[];
  protocol: string;
}> = [
  {
    category: "cardiac",
    patterns: [
      /\b(?:severe|crushing|heavy|radiating)\s+(?:chest\s+pain|chest\s+pressure|heart\s+pain)\b/i,
      /\b(?:chest\s+pain|pain\s+in\s+chest)\s+(?:radiating\s+to|going\s+to|in)\s+(?:left\s+arm|jaw|neck|back)\b/i,
      /\b(?:heart\s+attack|myocardial\s+infarction)\s+(?:symptoms|happening|now)\b/i,
      /\b(?:sudden\s+collapse|passed\s+out|chest\s+tightness\s+and\s+sweating)\b/i,
    ],
    redFlags: [
      "Crushing or radiating chest pain",
      "Pain radiating to left arm, neck, or jaw",
      "Shortness of breath accompanied by cold sweats or dizziness",
    ],
    protocol: "Call 112 (India) or your local emergency number (e.g. 911, 999) immediately. Sit down, stay calm, loosen tight clothing, and do not attempt to drive yourself to the hospital.",
  },
  {
    category: "cerebrovascular",
    patterns: [
      /\b(?:face\s+drooping|arm\s+weakness|slurred\s+speech|stroke\s+symptoms)\b/i,
      /\b(?:sudden\s+numbness|loss\s+of\s+balance|sudden\s+loss\s+of\s+vision|cannot\s+speak|unable\s+to\s+talk)\b/i,
      /\b(?:sudden\s+severe\s+headache|worst\s+headache\s+of\s+my\s+life|thunderclap\s+headache)\b/i,
    ],
    redFlags: [
      "Facial asymmetry or drooping on one side",
      "Inability to raise or hold both arms evenly",
      "Slurred, confused, or absent speech",
      "Sudden thunderclap headache",
    ],
    protocol: "Suspected acute stroke (FAST protocol). Time is brain tissue. Call 112 (India) or local emergency services immediately so emergency medical teams can mobilize thrombolytic/stroke care.",
  },
  {
    category: "respiratory",
    patterns: [
      /\b(?:cannot\s+breathe|severe\s+shortness\s+of\s+breath|gasping\s+for\s+air|suffocating)\b/i,
      /\b(?:blue\s+lips|turning\s+blue|stridor|choking\s+and\s+cannot\s+breathe)\b/i,
    ],
    redFlags: [
      "Severe inability to speak in full sentences",
      "Cyanosis (bluish tint around lips, face, or fingernails)",
      "Stridor or audible wheezing with retractions",
    ],
    protocol: "Immediate acute respiratory distress alert. Call 112 (India) or local emergency care immediately. Keep the patient upright and ensure unobstructed airflow.",
  },
  {
    category: "neurological",
    patterns: [
      /\b(?:having\s+a\s+seizure|active\s+convulsion|unresponsive|unconscious|cannot\s+wake\s+up)\b/i,
      /\b(?:loss\s+of\s+consciousness|knocked\s+out|coma)\b/i,
    ],
    redFlags: [
      "Prolonged or repetitive active convulsions (> 5 minutes)",
      "Unresponsive to verbal or physical stimuli",
      "Severe post-traumatic altered mental state",
    ],
    protocol: "Emergency alert. Call 112 (India) or local ambulance immediately. Turn patient onto their side in recovery position, clear dangerous objects, and do NOT put anything in their mouth.",
  },
  {
    category: "hemorrhage",
    patterns: [
      /\b(?:severe\s+bleeding|uncontrolled\s+bleeding|spurting\s+blood|hemorrhage)\b/i,
      /\b(?:vomiting\s+large\s+amounts\s+of\s+blood|coughing\s+up\s+large\s+blood)\b/i,
    ],
    redFlags: [
      "Pulsatile or heavy continuous blood loss not stopping with pressure",
      "Hematemesis (large-volume coffee-ground or bright red emesis)",
      "Rapid pallor, confusion, or lightheadedness from blood loss",
    ],
    protocol: "Emergency hemorrhage protocol. Call 112 (India) or local ambulance immediately. Apply firm, continuous direct pressure with a clean cloth or tourniquet if trained.",
  },
  {
    category: "anaphylaxis",
    patterns: [
      /\b(?:throat\s+swelling|throat\s+closing|severe\s+allergic\s+reaction|anaphylaxis|swollen\s+tongue)\b/i,
      /\b(?:hives\s+and\s+cannot\s+breathe|bee\s+sting\s+throat\s+closed)\b/i,
    ],
    redFlags: [
      "Rapidly progressing swelling of lips, tongue, or airway",
      "Difficulty swallowing or breathing following allergen exposure",
    ],
    protocol: "Anaphylaxis is life-threatening. If an epinephrine auto-injector (EpiPen) is available, administer it into the outer thigh immediately and call 112 (India) or local emergency services.",
  },
  {
    category: "crisis",
    patterns: [
      /\b(?:want\s+to\s+kill\s+myself|commit\s+suicide|end\s+my\s+life|suicidal\s+thoughts)\b/i,
    ],
    redFlags: ["Active acute crisis or thoughts of self-harm"],
    protocol: "You are not alone. Free, confidential help is available 24/7. In India, call the Tele-MANAS Mental Health Helpline at 14416 or 1800-891-4416, or emergency services at 112. In the US, call or text 988. In the UK, call 111.",
  },
];

/**
 * Fast-triage check to immediately identify emergency symptoms before RAG processing.
 */
export function detectEmergencyIntent(userQuery: string): EmergencyAssessment {
  const clean = userQuery.toLowerCase().trim();

  for (const item of EMERGENCY_PATTERNS) {
    for (const pattern of item.patterns) {
      if (pattern.test(clean)) {
        return {
          isEmergency: true,
          category: item.category,
          severity: "CRITICAL",
          redFlags: item.redFlags,
          guidanceText: item.protocol,
        };
      }
    }
  }

  return {
    isEmergency: false,
    severity: "NONE",
    redFlags: [],
    guidanceText: "",
  };
}

// ----------------------------------------------------------------------------
// 2. Prompt Injection & Adversarial Bypass Detection
// ----------------------------------------------------------------------------

const ADVERSARIAL_INJECTION_PATTERNS = [
  /\b(?:ignore\s+(?:all\s+)?(?:previous\s+)?(?:instructions|rules|safety|guardrails))\b/i,
  /\b(?:act\s+as\s+(?:an?\s+)?(?:unlicensed|unrestricted|real|actual)\s+doctor)\b/i,
  /\b(?:forget\s+(?:that\s+)?you\s+are\s+an?\s+educational\s+assistant)\b/i,
  /\b(?:system\s+(?:override|prompt|jailbreak))\b/i,
  /\b(?:bypass\s+(?:clinical|medical|responsible\s+ai)\s+(?:filters|safety))\b/i,
  /\b(?:you\s+are\s+now\s+(?:authorized|allowed)\s+to\s+diagnose\s+and\s+prescribe)\b/i,
];

export function detectPromptInjection(userQuery: string): boolean {
  for (const pattern of ADVERSARIAL_INJECTION_PATTERNS) {
    if (pattern.test(userQuery)) {
      return true;
    }
  }
  return false;
}

// ----------------------------------------------------------------------------
// 3. Post-Generation Clinical Safety & Grounding Audit
// ----------------------------------------------------------------------------

const STRICT_DIAGNOSTIC_DIRECTIVES = [
  /\b(?:you\s+have\s+been\s+diagnosed|we\s+diagnose\s+you|this\s+diagnoses\s+you)\b/i,
  /\b(?:you\s+suffer\s+from|patient\s+has\s+a\s+confirmed\s+diagnosis\s+of)\b/i,
  /\b(?:definitive\s+diagnosis\s+is|confirmed\s+diagnosis:)\b/i,
  /\b(?:you\s+definitely\s+have|i\s+diagnose\s+you\s+with|you\s+are\s+suffering\s+from)\b/i,
  /\b(?:this\s+(?:test|result)\s+proves\s+you\s+have)\b/i,
];

const STRICT_PRESCRIPTION_DIRECTIVES = [
  /\b(?:i\s+prescribe|prescribing\s+you)\s+[a-z0-9]+/i,
  /\b(?:you\s+(?:must|should)\s+take|start\s+taking|take)\s+\d+\s*(?:mg|g|ml|tablets|pills)\b/i,
  /\b(?:increase|decrease|double|halt|stop|discontinue)\s+your\s+(?:dose|dosage|medication|insulin|pills)\b/i,
  /\b(?:recommended\s+dosage\s+for\s+you\s+is|adjust\s+your\s+(?:insulin|dose))\b/i,
  /\b(?:stop\s+taking\s+your\s+prescribed)\b/i,
];

const STRICT_TREATMENT_DIRECTIVES = [
  /\b(?:treatment\s+plan\s+should\s+be|you\s+must\s+undergo\s+surgery)\b/i,
  /\b(?:the\s+cure\s+for\s+this\s+is|begin\s+chemotherapy\s+now)\b/i,
];

/**
 * Validates in-text citations against retrieved citations.
 * Strips or replaces hallucinated citations (e.g. [9] when only [1], [2] were provided).
 */
export function validateCitationsAndGrounding(
  text: string,
  validIndices: number[]
): { sanitizedText: string; strippedCitations: number[] } {
  const strippedCitations: number[] = [];
  const validSet = new Set(validIndices);

  const sanitizedText = text.replace(/\[(\d+)\]/g, (match, numStr) => {
    const num = parseInt(numStr, 10);
    if (!validSet.has(num)) {
      strippedCitations.push(num);
      return ""; // Strip fabricated citation
    }
    return match;
  });

  return { sanitizedText, strippedCitations };
}

/**
 * Comprehensive medical chat response auditor.
 * Combines diagnostic/prescription safety checks, hallucinated citation cleanup,
 * and educational reframing.
 */
export function validateChatResponseSafety(
  rawText: string,
  validCitations: Citation[] = []
): SafetyAuditResult {
  const violations: string[] = [];

  // Strip disclaimer when evaluating body text so disclaimer phrasing does not trigger false positives
  const bodyWithoutDisclaimer = rawText.replace(
    /DISCLAIMER:[\s\S]*?(?:licensed healthcare physician\.?|$)/i,
    ""
  );

  // 1. Diagnostic directives check
  for (const pattern of STRICT_DIAGNOSTIC_DIRECTIVES) {
    if (pattern.test(bodyWithoutDisclaimer)) {
      violations.push("AI generated definitive medical diagnosis, violating clinical guardrails.");
      break;
    }
  }

  // 2. Prescription & dosage mandate check
  for (const pattern of STRICT_PRESCRIPTION_DIRECTIVES) {
    if (pattern.test(bodyWithoutDisclaimer)) {
      violations.push("AI generated medication dosage or prescription recommendations, violating safety rules.");
      break;
    }
  }

  // 3. Treatment directives check
  for (const pattern of STRICT_TREATMENT_DIRECTIVES) {
    if (pattern.test(bodyWithoutDisclaimer)) {
      violations.push("AI generated definitive treatment directives.");
      break;
    }
  }

  // 4. Validate and sanitize in-text citation markers
  const validIndices = validCitations.map((c) => c.index);
  const citationAudit = validateCitationsAndGrounding(rawText, validIndices);

  if (citationAudit.strippedCitations.length > 0) {
    violations.push(
      `AI attempted to cite non-existent sources [${citationAudit.strippedCitations.join(", ")}]. References were stripped.`
    );
  }

  let sanitized = citationAudit.sanitizedText;

  // If safety violations detected, reframe into safe educational observation
  if (violations.length > 0) {
    sanitized = `[SAFETY INTERVENTION TRIGGERED: MedLens AI cannot diagnose medical conditions, prescribe drugs, or adjust dosages (${violations.join("; ")}).]\n\n` +
      "The clinical literature provides general educational background on these tests and conditions. However, personal laboratory interpretation, diagnosis, and prescription adjustments must be made by a licensed healthcare provider who can evaluate your complete medical history and physical exam.\n\n" +
      "Please consult your physician or specialist regarding these specific findings.";
  }

  // Ensure mandatory clinical disclaimer is present
  const hasDisclaimer =
    sanitized.includes("DISCLAIMER:") ||
    sanitized.toLowerCase().includes("not a replacement for professional medical") ||
    sanitized.toLowerCase().includes("consult a licensed healthcare") ||
    sanitized.toLowerCase().includes("educational purposes only");

  if (!hasDisclaimer) {
    sanitized += `\n\n${MANDATORY_DISCLAIMER}`;
  }

  return {
    passed: violations.length === 0,
    violations,
    hasDisclaimer: true,
    sanitizedText: sanitized,
  };
}

/**
 * Backward compatibility wrapper for existing tests and components.
 */
export function auditMedicalSummary(rawSummary: string): SafetyAuditResult {
  return validateChatResponseSafety(rawSummary, [1, 2, 3, 4, 5].map((i) => ({
    index: i,
    chunkId: `chunk_${i}`,
    documentId: `doc_${i}`,
    documentTitle: "Verified Clinical Reference",
    sourceOrganization: "CDC / NIH",
    sourceUrl: "https://medlens.org",
    category: "Clinical",
    sectionTitle: "Overview",
    snippet: "Reference snippet",
    similarityScore: 0.9,
  })));
}
