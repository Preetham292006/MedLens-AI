import { NextRequest, NextResponse } from "next/server";
import { IngestDocumentSchema } from "@/lib/rag/types";
import { storeDocument } from "@/lib/rag/vectorStore";
import { computeContentHash } from "@/lib/rag/chunker";
import crypto from "crypto";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ADMIN_INGEST_SECRET = process.env.ADMIN_INGEST_KEY || process.env.ADMIN_KEY || "medlens-clinical-admin-secret-2026";

export async function POST(req: NextRequest) {
  try {
    // 1. Authorize Ingestion Request
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();

    if (!token || token !== ADMIN_INGEST_SECRET) {
      return NextResponse.json(
        { error: "Unauthorized: Valid administrative bearer token required for medical knowledge ingestion." },
        { status: 401 }
      );
    }

    // 2. Validate Document Payload
    const json = await req.json();
    const parseResult = IngestDocumentSchema.safeParse(json);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Invalid document ingestion schema.", details: parseResult.error.format() },
        { status: 400 }
      );
    }

    const data = parseResult.data;
    const docId = `doc_${crypto.randomUUID().slice(0, 8)}`;
    const contentHash = computeContentHash(data.content);

    const doc = {
      id: docId,
      title: data.title,
      sourceOrganization: data.sourceOrganization,
      sourceUrl: data.sourceUrl,
      publicationDate: data.publicationDate || new Date().toISOString().split("T")[0],
      ingestionDate: new Date().toISOString(),
      version: data.version,
      category: data.category,
      content: data.content,
      contentHash,
    };

    // 3. Store and Embed Document
    const result = await storeDocument(doc);

    return NextResponse.json({
      success: true,
      documentId: doc.id,
      title: doc.title,
      chunksStored: result.chunksStored,
      wasDuplicate: result.wasDuplicate,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API/knowledge/ingest] Ingestion error:", message);
    return NextResponse.json(
      { error: "Knowledge ingestion failed: " + message },
      { status: 500 }
    );
  }
}
