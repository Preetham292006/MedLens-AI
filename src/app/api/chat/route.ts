import { NextRequest, NextResponse } from "next/server";
import { ChatRequestSchema } from "@/lib/rag/types";
import { retrieveMedicalContext } from "@/lib/rag/retriever";
import { generateGroundedResponse } from "@/lib/rag/generator";
import {
  getOrCreateConversation,
  appendMessageToConversation,
} from "@/lib/rag/conversationStore";
import { detectEmergencyIntent, MANDATORY_DISCLAIMER } from "@/lib/safetyFilter";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// In-Memory Rate Limiting: 30 requests per minute per IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 30) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1";
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json(
        { error: "Too many medical inquiries. Please wait a minute before sending another question." },
        { status: 429 }
      );
    }

    const json = await req.json();
    const parseResult = ChatRequestSchema.safeParse(json);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Invalid request payload.", details: parseResult.error.format() },
        { status: 400 }
      );
    }

    const { message, conversationId, includePatientContext, patientData } = parseResult.data;

    // 1. Retrieve or Create Conversation Session
    const conversation = await getOrCreateConversation(conversationId);

    // 2. Persist User Message
    await appendMessageToConversation(conversation.id, {
      role: "user",
      content: message,
      safetyPassed: true,
    });

    // ------------------------------------------------------------------------
    // 3. FAST PRE-RETRIEVAL EMERGENCY TRIAGE
    // If life-threatening symptoms are described, prioritize immediate crisis guidance
    // ------------------------------------------------------------------------
    const emergencyAssessment = detectEmergencyIntent(message);

    if (emergencyAssessment.isEmergency) {
      const redFlagsList = emergencyAssessment.redFlags.map((rf) => `• **${rf}**`).join("\n");

      const emergencyAnswer = `# 🚨 IMMEDIATE MEDICAL EMERGENCY ALERT

Your message describes symptoms that require **immediate emergency medical evaluation**:
${redFlagsList}

### IMMEDIATE ACTIONS REQUIRED:
1. **Call Emergency Services Right Now:**
   - **India:** Call **112** (National Emergency Helpline) or **102 / 108** for Ambulance.
   - **United States / Canada:** Call **911**.
   - **United Kingdom:** Call **999**.
   - **Other regions:** Call your local emergency medical response number immediately.

2. **Patient Safety Guidance:**
   - ${emergencyAssessment.guidanceText}
   - **Do NOT drive yourself to the hospital**; wait for emergency paramedics.
   - Unlock your front door so emergency responders can enter freely.
   - Alert a family member or neighbor immediately.

*MedLens AI is strictly an educational tool and CANNOT treat or evaluate medical emergencies. Please seek immediate local emergency care now.*

${MANDATORY_DISCLAIMER}`;

      // Persist Emergency Response
      const assistantMessage = await appendMessageToConversation(conversation.id, {
        role: "assistant",
        content: emergencyAnswer,
        citations: [],
        safetyPassed: true,
        isEmergency: true,
        emergencyCategory: emergencyAssessment.category,
        emergencyGuidance: emergencyAssessment.guidanceText,
        model: "medlens-emergency-triage",
      });

      return NextResponse.json({
        answer: emergencyAnswer,
        citations: [],
        conversationId: conversation.id,
        messageId: assistantMessage.id,
        safetyPassed: true,
        isEmergency: true,
        emergencyCategory: emergencyAssessment.category,
        model: "medlens-emergency-triage",
        sufficientInformation: true,
      });
    }

    // ------------------------------------------------------------------------
    // 4. Standard Educational Path: Semantic RAG Retrieval
    // ------------------------------------------------------------------------
    const retrieval = await retrieveMedicalContext(message, {
      topK: 4,
      similarityThreshold: 0.40,
    });

    // 5. Generate Grounded Response with Gemini & Responsible AI Filter
    const generation = await generateGroundedResponse({
      query: message,
      groundedContextText: retrieval.groundedContextText,
      citations: retrieval.citations,
      sufficientInformation: retrieval.sufficientInformation,
      conversationHistory: conversation.messages,
      patientData: includePatientContext ? patientData : undefined,
    });

    // 6. Persist Assistant Response
    const assistantMessage = await appendMessageToConversation(conversation.id, {
      role: "assistant",
      content: generation.answer,
      citations: generation.citations,
      safetyPassed: generation.safetyPassed,
      model: generation.model,
    });

    return NextResponse.json({
      answer: generation.answer,
      citations: generation.citations,
      conversationId: conversation.id,
      messageId: assistantMessage.id,
      safetyPassed: generation.safetyPassed,
      violations: generation.violations || [],
      model: generation.model,
      usedFallback: generation.usedFallback,
      sufficientInformation: retrieval.sufficientInformation,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API/chat] Error processing medical chat:", message);
    return NextResponse.json(
      { error: "Internal medical chat service error: " + message },
      { status: 500 }
    );
  }
}
