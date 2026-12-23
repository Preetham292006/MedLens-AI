import { NextRequest, NextResponse } from "next/server";
import { ChatFeedbackSchema } from "@/lib/rag/types";
import { recordMessageFeedback } from "@/lib/rag/conversationStore";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parseResult = ChatFeedbackSchema.safeParse(json);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Invalid feedback payload.", details: parseResult.error.format() },
        { status: 400 }
      );
    }

    const saved = await recordMessageFeedback(parseResult.data);
    return NextResponse.json({ success: true, feedback: saved });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to submit feedback: " + message },
      { status: 500 }
    );
  }
}
