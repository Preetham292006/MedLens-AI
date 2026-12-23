import { NextRequest, NextResponse } from "next/server";
import {
  listConversations,
  getOrCreateConversation,
} from "@/lib/rag/conversationStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const list = await listConversations();
    return NextResponse.json({ conversations: list });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: "Failed to list conversations: " + (err instanceof Error ? err.message : String(err)) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title : undefined;
    const patientId = typeof body.patientId === "string" ? body.patientId : undefined;

    const conv = await getOrCreateConversation(undefined, title, patientId);
    return NextResponse.json({ conversation: conv });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: "Failed to create conversation: " + (err instanceof Error ? err.message : String(err)) },
      { status: 500 }
    );
  }
}
