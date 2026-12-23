import { NextRequest, NextResponse } from "next/server";
import { generateSafePatientSummaryAI, buildDeterministicSafeSummary } from "@/lib/gemini";
import { PatientIntake, LabResult, DocumentProcessItem, ECGAnalysis, RadiologyFinding } from "@/lib/types";
import { BLANK_PATIENT } from "@/lib/mockData";
import { enrichECGMeasurementsFromObservations } from "@/lib/ecgEngine";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Malformed JSON payload in request." },
        { status: 400 }
      );
    }

    // Default to BLANK_PATIENT if patient intake was skipped
    const patient = (body.patient as PatientIntake) || BLANK_PATIENT;
    const labResults = (body.labResults || body.observations || []) as LabResult[];
    let ecgAnalysis = body.ecgAnalysis as ECGAnalysis | undefined;
    const radiologyFindings = (body.radiologyFindings || body.radiologyFinding) as RadiologyFinding | undefined;
    const processedDocs = (body.documents || body.processedDocs) as DocumentProcessItem[] | undefined;
    const explanationMode = (body.explanationMode as "PATIENT_FRIENDLY" | "DETAILED_MEDICAL") || "PATIENT_FRIENDLY";

    const hasData =
      labResults.length > 0 ||
      !!ecgAnalysis ||
      !!radiologyFindings ||
      (processedDocs &&
        processedDocs.length > 0 &&
        processedDocs.some(
          (d) =>
            (d.observations && d.observations.length > 0) ||
            !!d.ecgAnalysis ||
            !!d.radiologyFindings
        ));

    if (!hasData) {
      return NextResponse.json(
        {
          error:
            "At least one laboratory result, ECG analysis, or radiology finding is required to generate a clinical summary.",
        },
        { status: 400 }
      );
    }

    // If ECG analysis is present, ensure measurements are enriched from observations
    if (ecgAnalysis && labResults.length > 0) {
      ecgAnalysis = enrichECGMeasurementsFromObservations(ecgAnalysis, labResults);
    }

    // Determine if any documents failed or need manual review
    const hasPartialDocFailures = processedDocs?.some(
      (d) => d.status === "FAILED" || d.status === "NEEDS_MANUAL_REVIEW"
    );

    try {
      const summary = await generateSafePatientSummaryAI(patient, labResults, {
        ecgAnalysis,
        radiologyFindings,
        processedDocs,
        mode: explanationMode,
      });

      return NextResponse.json({
        summary,
        status: hasPartialDocFailures ? "PARTIALLY_COMPLETED" : "COMPLETED",
        mode: explanationMode,
      });
    } catch (aiErr: unknown) {
      console.warn("[API/summarize] AI synthesis error, engaging deterministic fallback:", aiErr);
      const fallbackSummary = buildDeterministicSafeSummary(patient, labResults, {
        ecgAnalysis,
        radiologyFindings,
        processedDocs,
        mode: explanationMode,
      });

      return NextResponse.json({
        summary: fallbackSummary,
        status: "PARTIALLY_COMPLETED",
        mode: explanationMode,
        warning: "Summary generated using verified deterministic clinical engine due to AI model unavailability.",
      });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API/summarize] Fatal error generating summary, engaging deterministic safety net:", message);
    const emergencyFallback = buildDeterministicSafeSummary(BLANK_PATIENT, []);
    return NextResponse.json({
      summary: emergencyFallback,
      status: "PARTIALLY_COMPLETED",
      mode: "PATIENT_FRIENDLY",
      warning: "Summary generated using verified deterministic clinical fallback: " + message,
    });
  }
}

