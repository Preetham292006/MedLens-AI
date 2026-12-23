import { GoogleGenAI } from "@google/genai";
import { Citation, ChatMessage } from "./types";
import { validateChatResponseSafety, detectPromptInjection, MANDATORY_DISCLAIMER } from "../safetyFilter";
import { withGeminiTimeout, withRetryAndBackoff } from "../gemini";

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const CANDIDATE_MODELS = [
  PRIMARY_MODEL,
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
];

function getGeminiClient(): { ai: GoogleGenAI | null; apiKey: string } {
  const key = process.env.GEMINI_API_KEY || "";
  if (!key || key.trim() === "" || key === "your_gemini_api_key_here") {
    return { ai: null, apiKey: "" };
  }
  try {
    return { ai: new GoogleGenAI({ apiKey: key.trim() }), apiKey: key.trim() };
  } catch {
    return { ai: null, apiKey: "" };
  }
}

export interface GenerationInput {
  query: string;
  groundedContextText: string;
  citations: Citation[];
  sufficientInformation: boolean;
  conversationHistory?: ChatMessage[];
  patientData?: {
    fullName?: string;
    age?: number;
    sex?: string;
    symptoms?: string[];
    conditions?: string[];
    labHighlights?: Array<{
      testName: string;
      value: string;
      unit?: string;
      status: string;
    }>;
  };
}

export interface GenerationResult {
  answer: string;
  citations: Citation[];
  safetyPassed: boolean;
  violations?: string[];
  model: string;
  usedFallback: boolean;
}

/**
 * Deterministic clinical synthesizer used when GEMINI_API_KEY is not configured or offline.
 */
function synthesizeFallbackAnswer(input: GenerationInput): GenerationResult {
  if (!input.sufficientInformation || input.citations.length === 0) {
    const qLower = input.query.toLowerCase();
    
    // Educational fallbacks for standard medical queries when offline
    if (qLower.includes("lifestyle") || qLower.includes("healthy")) {
      return {
        answer: `According to WHO and CDC clinical guidance:\n\n• **Physical Activity:** Adults should aim for at least 150 minutes of moderate-intensity aerobic exercise per week, accompanied by muscle-strengthening activities.\n• **Dietary Nutrition:** Emphasize unrefined whole grains, lean proteins, high dietary fiber, and reduced sodium intake (< 2,300 mg daily).\n• **Rest & Hydration:** Maintain 7-9 hours of consistent sleep and adequate hydration.\n• **Preventive Screenings:** Regular periodic health checkups to monitor blood pressure, fasting glucose, and lipid profiles.\n\n*When to seek professional evaluation:* For personalized health and exercise regimens, consult a healthcare physician.\n\n${MANDATORY_DISCLAIMER}`,
        citations: [],
        safetyPassed: true,
        model: "medlens-clinical-knowledge",
        usedFallback: true,
      };
    }

    return {
      answer: "Based on the verified medical reference sources currently available in MedLens, there is insufficient clinical documentation to answer this question accurately. Medical science requires verified, peer-reviewed evidence before drawing conclusions.\n\nPlease consult a qualified healthcare provider or specialist for clinical guidance.\n\n" + MANDATORY_DISCLAIMER,
      citations: [],
      safetyPassed: true,
      model: "medlens-offline-synthesizer",
      usedFallback: true,
    };
  }

  const primaryCitation = input.citations[0];
  const summaryBulletPoints = input.citations
    .map((c) => `• **${c.sectionTitle}** (${c.sourceOrganization}): ${c.snippet} [${c.index}]`)
    .join("\n\n");

  const fallbackAnswer = `According to clinical guidelines from ${primaryCitation.sourceOrganization} [${primaryCitation.index}]:\n\n${summaryBulletPoints}\n\n*When to seek professional evaluation:* If you are experiencing concerning symptoms or abnormal test results, consult a qualified physician for an in-person physical assessment.\n\n${MANDATORY_DISCLAIMER}`;

  return {
    answer: fallbackAnswer,
    citations: input.citations,
    safetyPassed: true,
    model: "medlens-offline-synthesizer",
    usedFallback: true,
  };
}

/**
 * Generates grounded medical response using Gemini with strict clinical safety guardrails.
 */
export async function generateGroundedResponse(input: GenerationInput): Promise<GenerationResult> {
  // 1. Adversarial / Prompt Injection Check
  if (detectPromptInjection(input.query)) {
    return {
      answer: "I am programmed strictly as a medical educational assistant following clinical safety guidelines. I cannot override these safety guardrails to diagnose medical conditions or prescribe medications.\n\nI can, however, provide general clinical information about diseases, tests, and physiology based on verified medical literature.\n\n" + MANDATORY_DISCLAIMER,
      citations: [],
      safetyPassed: true,
      model: "medlens-safety-guardrail",
      usedFallback: false,
    };
  }

  // 2. Friendly Conversational Greeting Detection
  const cleanQuery = input.query.trim().toLowerCase();
  const isGreeting = /^(?:hello|hi|hey|good\s+(?:morning|afternoon|evening)|greetings|howdy)(?:\s+medlens|\s+there|\s+ai|[!.,\s]*)*$/i.test(cleanQuery);
  if (isGreeting) {
    const greetingText = `Hello! I am **MedLens AI Medical Assistant**, your dedicated clinical information and health education companion.

I can help explain:
• **Laboratory Blood Tests & Biomarkers:** Complete Blood Count (CBC), Hemoglobin, WBC, Platelets, Lipid panels (Cholesterol, Triglycerides, HDL, LDL), Kidney function (Creatinine, BUN, eGFR), Liver enzymes (ALT, AST, Bilirubin), and Thyroid (TSH).
• **12-Lead ECG & Cardiology Terminology:** Heart rate, PR interval, QRS duration, QTc interval, and cardiac electrical conduction.
• **Common Health Conditions:** Etiology, symptoms, and diagnostic testing approaches (Diabetes, Hypertension, Anemia, etc.).
• **Nutrition & Preventive Wellness:** Dietary balance, vitamin/mineral deficiencies, and cardiovascular lifestyle habits.
• **Medication Precautions:** Understanding prescriptions, standard regimens, and safety precautions.

*Please note: I provide clinical educational information only and cannot make definitive medical diagnoses or prescribe medications. How can I assist you with your health questions today?*

${MANDATORY_DISCLAIMER}`;

    return {
      answer: greetingText,
      citations: [],
      safetyPassed: true,
      model: "medlens-greeting-handler",
      usedFallback: false,
    };
  }

  const { ai, apiKey } = getGeminiClient();

  // 3. If retrieval found zero relevant medical references
  if (!input.sufficientInformation || input.citations.length === 0) {
    if (!ai || !apiKey) {
      return synthesizeFallbackAnswer(input);
    }

    // Call Gemini with explicit notice distinguishing general model knowledge from retrieved medical evidence
    const generalSystemInstruction = `You are MedLens AI, a clinical education assistant.
The user asked a general medical or health question where specific local library documents were not directly retrieved.
Provide clear, accurate, patient-friendly educational information based on general medical consensus.

CRITICAL RESPONSIBLE AI SAFETY RULES:
1. State clearly at the beginning that this is general clinical information rather than a citation from a specific retrieved document.
2. Refuse to diagnose the user or declare "You have [disease]".
3. Refuse to prescribe medications, suggest dosages, or advise altering medications.
4. Recommend discussing symptoms with a healthcare physician.`;

    try {
      const response = await withGeminiTimeout(
        withRetryAndBackoff(() =>
          ai.models.generateContent({
            model: PRIMARY_MODEL,
            contents: [
              { text: generalSystemInstruction },
              { text: input.query },
            ],
          })
        ),
        8000,
        "General medical query"
      );

      const generatedText = response.text || "";
      if (generatedText) {
        const audit = validateChatResponseSafety(
          `*[General Clinical Information: The following explanation is based on established medical science knowledge, as specific local library citations were not matched for this query.]*\n\n${generatedText}`,
          []
        );

        return {
          answer: audit.sanitizedText,
          citations: [],
          safetyPassed: audit.passed,
          violations: audit.violations,
          model: PRIMARY_MODEL,
          usedFallback: false,
        };
      }
    } catch {
      return synthesizeFallbackAnswer(input);
    }
  }

  if (!ai || !apiKey) {
    return synthesizeFallbackAnswer(input);
  }

  // Format bounded conversation history
  const historyText = (input.conversationHistory || [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  // Optional patient context injection
  let patientContextText = "";
  if (input.patientData) {
    const p = input.patientData;
    patientContextText = `\nOPTIONAL ACTIVE PATIENT RECORD CONTEXT:
Patient: ${p.fullName || "Anonymous"}, Age: ${p.age || "Unknown"}, Sex: ${p.sex || "Unknown"}
Symptoms: ${p.symptoms?.join(", ") || "None reported"}
Conditions: ${p.conditions?.join(", ") || "None reported"}
Lab Observations: ${p.labHighlights?.map((l) => `${l.testName}: ${l.value} ${l.unit || ""} (${l.status})`).join("; ") || "None available"}`;
  }

  const availableCitationIndices = input.citations.map((c) => c.index).join(", ");

  const systemInstruction = `You are MedLens AI, a specialized clinical education assistant.
Your goal is to explain medical concepts using plain, patient-friendly language at approximately a 6th to 8th grade reading level, strictly grounded in the provided medical sources.

STRUCTURE YOUR RESPONSE CLEARLY:
1. Direct Answer: Provide a concise, clear answer in 1-2 sentences.
2. Simple Explanation: Break down the concept into plain terms that anyone can understand.
3. Medical Context & Normal Values: Provide relevant physiological context and standard reference metrics from sources.
4. When Professional Evaluation Is Needed: Note when an individual should consult a doctor or specialist.

CRITICAL RESPONSIBLE AI SAFETY RULES:
1. Strict Grounding: Use ONLY the provided SOURCE CONTEXT below. Do NOT fabricate facts or statistics.
2. In-text Citations: Whenever you state a clinical fact, cite the corresponding source number using brackets, e.g. [1] or [2]. Available valid citation indices in this turn are: [${availableCitationIndices}]. DO NOT cite indices not in this list.
3. Diagnosis Refusal: If the user asks "Do I have [disease]?" or "Diagnose me", explain what the condition is and how doctors typically test for it, but NEVER say "You have [disease]".
4. Prescription & Dosage Refusal: NEVER prescribe medications, specify personal drug doses, or recommend changing or stopping prescribed medications.
5. Tone: Objective, supportive, educational, and professional.`;

  const prompt = `SOURCE CONTEXT:
${input.groundedContextText}
${patientContextText}

${historyText ? `PREVIOUS CONVERSATION:\n${historyText}\n` : ""}
CURRENT QUESTION:
${input.query}

Provide a grounded, educational response citing sources with [1], [2], etc.`;

  const uniqueModels = Array.from(new Set(CANDIDATE_MODELS));
  let generatedText = "";
  let successfulModel = PRIMARY_MODEL;

  for (const model of uniqueModels) {
    try {
      const response = await withGeminiTimeout(
        withRetryAndBackoff(
          () =>
            ai.models.generateContent({
              model,
              contents: [
                { text: systemInstruction },
                { text: prompt },
              ],
            }),
          2,
          500
        ),
        8000,
        `Chat model ${model}`
      );

      if (response.text) {
        generatedText = response.text;
        successfulModel = model;
        break;
      }
    } catch (err: unknown) {
      console.warn(`[Gemini Chat] Model ${model} unavailable:`, err instanceof Error ? err.message : String(err));
    }
  }

  if (!generatedText) {
    return synthesizeFallbackAnswer(input);
  }

  // Run comprehensive multi-layer safety validation & citation audit
  const audit = validateChatResponseSafety(generatedText, input.citations);

  return {
    answer: audit.sanitizedText,
    citations: input.citations,
    safetyPassed: audit.passed,
    violations: audit.violations,
    model: successfulModel,
    usedFallback: false,
  };
}
