import { NextRequest, NextResponse } from "next/server";
import {
  getOrCreateConversation,
  deleteConversation,
} from "@/lib/rag/conversationStore";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const conversation = await getOrCreateConversation(id);
    return NextResponse.json({ conversation });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: "Failed to retrieve conversation: " + (err instanceof Error ? err.message : String(err)) },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteConversation(id);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: "Failed to delete conversation: " + (err instanceof Error ? err.message : String(err)) },
      { status: 500 }
    );
  }
}
