import { NextResponse } from "next/server";
import { getVectorStoreStatus } from "@/lib/rag/vectorStore";
import { checkDatabaseConnection } from "@/lib/db";
import { getActiveEmbeddingModel, EMBEDDING_DIMENSION } from "@/lib/rag/embeddings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const storeStatus = await getVectorStoreStatus();
    const dbStatus = await checkDatabaseConnection();

    return NextResponse.json({
      status: "operational",
      knowledgeBase: {
        totalDocuments: storeStatus.totalDocuments,
        totalChunks: storeStatus.totalChunks,
        categories: storeStatus.categories,
        supportedDomains: [
          "Human Anatomy & Physiology",
          "Common Diseases & Conditions",
          "Blood Tests & Lab Terminology",
          "CBC, CMP & Urinalysis",
          "Heart Health & ECG Terminology",
          "Nutrition & Deficiencies",
          "Preventive Healthcare",
          "Clinical Terminology",
          "General Health Education"
        ],
      },
      vectorEngine: {
        model: getActiveEmbeddingModel(),
        dimension: EMBEDDING_DIMENSION,
        mode: dbStatus.connected ? "PostgreSQL + pgvector" : "In-Memory Cosine Vector Index",
        hasPgVector: dbStatus.hasPgVector,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to retrieve knowledge base status: " + message },
      { status: 500 }
    );
  }
}
