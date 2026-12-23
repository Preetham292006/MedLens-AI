import { NextResponse } from "next/server";
import { getVectorStoreStatus } from "@/lib/rag/vectorStore";
import { checkDatabaseConnection } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const rawKey = process.env.GEMINI_API_KEY || "";
  const aiConfigured =
    rawKey.trim().length > 0 && rawKey.trim() !== "your_gemini_api_key_here";

  let vectorMode = "In-Memory Cosine Vector Index";
  let knowledgeDocuments = 0;

  try {
    const [storeStatus, dbStatus] = await Promise.all([
      getVectorStoreStatus(),
      checkDatabaseConnection(),
    ]);
    knowledgeDocuments = storeStatus.totalDocuments;
    if (dbStatus.connected) {
      vectorMode = "PostgreSQL + pgvector";
    }
  } catch {
    // Gracefully report operational status even if DB probe is skipped
  }

  return NextResponse.json(
    {
      status: "ok",
      service: "MedLens AI",
      mode: aiConfigured ? "live" : "demo",
      aiConfigured,
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      vectorMode,
      knowledgeDocuments,
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
      },
    }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
