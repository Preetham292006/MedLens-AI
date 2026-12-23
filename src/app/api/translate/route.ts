import { NextRequest, NextResponse } from "next/server";
import { TranslateRequestSchema } from "@/lib/translationTypes";
import { translateClinicalSummary } from "@/lib/translationService";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = TranslateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { 
          error: "Invalid translation request parameters.", 
          details: parsed.error.format() 
        },
        { status: 400 }
      );
    }

    const translatedSummary = await translateClinicalSummary(parsed.data);

    return NextResponse.json({
      success: true,
      summary: translatedSummary,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown translation failure";
    console.error("[API/translate] Error during clinical translation:", message);
    return NextResponse.json(
      { error: "Translation processing failed: " + message },
      { status: 500 }
    );
  }
}
