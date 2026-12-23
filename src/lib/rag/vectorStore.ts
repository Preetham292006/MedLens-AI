import { getDatabasePool } from "../db";
import { MedicalChunk, MedicalDocument } from "./types";
import { cosineSimilarity, generateEmbedding } from "./embeddings";
import { chunkMedicalDocument } from "./chunker";
import { CURATED_MEDICAL_KNOWLEDGE_BASE } from "./knowledgeBase";

export interface SearchOptions {
  topK?: number;
  similarityThreshold?: number;
  category?: string;
  query?: string;
}

export interface ScoredChunk {
  chunk: MedicalChunk;
  similarityScore: number;
}

// In-Memory store attached to globalThis to survive Next.js HMR reloads
interface GlobalVectorStore {
  documents: Map<string, MedicalDocument>;
  chunks: Map<string, MedicalChunk>;
  isInitialized: boolean;
}

const globalStore = (globalThis as unknown as { __medlensVectorStore?: GlobalVectorStore });
if (!globalStore.__medlensVectorStore) {
  globalStore.__medlensVectorStore = {
    documents: new Map<string, MedicalDocument>(),
    chunks: new Map<string, MedicalChunk>(),
    isInitialized: false,
  };
}

const memStore = globalStore.__medlensVectorStore;

/**
 * Initializes the vector store with curated knowledge if empty.
 */
export async function ensureVectorStoreInitialized(force: boolean = false): Promise<void> {
  if (!force && memStore.isInitialized && memStore.chunks.size > 0) return;

  memStore.documents.clear();
  memStore.chunks.clear();

  for (const doc of CURATED_MEDICAL_KNOWLEDGE_BASE) {
    memStore.documents.set(doc.id, doc);
    const chunks = chunkMedicalDocument(doc);
    for (const chunk of chunks) {
      if (!chunk.embedding) {
        chunk.embedding = await generateEmbedding(chunk.content);
      }
      memStore.chunks.set(chunk.id, chunk);
    }
  }

  memStore.isInitialized = true;
}

/**
 * Ingests a new document into vector storage.
 * Handles duplicate detection, chunking, and vector embedding.
 */
export async function storeDocument(doc: MedicalDocument): Promise<{ chunksStored: number; wasDuplicate: boolean }> {
  const pool = getDatabasePool();

  // 1. Check for duplicates in memory
  const existingByHash = Array.from(memStore.documents.values()).find(
    (d) => d.contentHash === doc.contentHash || d.title.toLowerCase() === doc.title.toLowerCase()
  );
  if (existingByHash) {
    return { chunksStored: 0, wasDuplicate: true };
  }

  // 2. Chunk document
  const chunks = chunkMedicalDocument(doc);
  for (const chunk of chunks) {
    chunk.embedding = await generateEmbedding(chunk.content);
    memStore.chunks.set(chunk.id, chunk);
  }
  memStore.documents.set(doc.id, doc);

  // 3. Persist to PostgreSQL if configured
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO medical_documents (id, title, source_organization, source_url, publication_date, version, category, content, content_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET content = $8, content_hash = $9`,
        [doc.id, doc.title, doc.sourceOrganization, doc.sourceUrl, doc.publicationDate, doc.version, doc.category, doc.content, doc.contentHash]
      );

      for (const chunk of chunks) {
        const embeddingSql = chunk.embedding ? `[${chunk.embedding.join(",")}]` : null;
        await pool.query(
          `INSERT INTO medical_chunks (id, document_id, chunk_index, section_title, content, token_count, content_hash, embedding)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector)
           ON CONFLICT (id) DO UPDATE SET content = $5, embedding = $8::vector`,
          [chunk.id, chunk.documentId, chunk.chunkIndex, chunk.sectionTitle, chunk.content, chunk.tokenCount, chunk.contentHash, embeddingSql]
        );
      }
    } catch (err: unknown) {
      console.warn("[VectorStore] DB sync notice (continuing in-memory):", err instanceof Error ? err.message : String(err));
    }
  }

  return { chunksStored: chunks.length, wasDuplicate: false };
}

/**
 * Performs semantic vector search using cosine similarity.
 */
export async function searchSimilarChunks(
  queryEmbedding: number[],
  options: SearchOptions = {}
): Promise<ScoredChunk[]> {
  await ensureVectorStoreInitialized();

  const topK = options.topK ?? 5;
  const threshold = options.similarityThreshold ?? 0.60;
  const categoryFilter = options.category;

  const pool = getDatabasePool();

  // Try PostgreSQL pgvector if pool is healthy
  if (pool) {
    try {
      const embeddingStr = `[${queryEmbedding.join(",")}]`;
      let query = `
        SELECT c.id, c.document_id, c.chunk_index, c.section_title, c.content, c.token_count, c.content_hash,
               d.title as document_title, d.source_organization, d.source_url, d.category,
               1 - (c.embedding <=> $1::vector) as similarity
        FROM medical_chunks c
        JOIN medical_documents d ON c.document_id = d.id
        WHERE 1 - (c.embedding <=> $1::vector) >= $2
      `;
      const params: unknown[] = [embeddingStr, threshold];

      if (categoryFilter) {
        query += ` AND d.category = $3`;
        params.push(categoryFilter);
      }

      query += ` ORDER BY c.embedding <=> $1::vector ASC LIMIT $${params.length + 1}`;
      params.push(topK);

      const dbRes = await pool.query(query, params);
      if (dbRes.rows && dbRes.rows.length > 0) {
        return dbRes.rows.map((row) => ({
          chunk: {
            id: row.id,
            documentId: row.document_id,
            documentTitle: row.document_title,
            sourceOrganization: row.source_organization,
            sourceUrl: row.source_url,
            category: row.category,
            chunkIndex: row.chunk_index,
            sectionTitle: row.section_title,
            content: row.content,
            tokenCount: row.token_count,
            contentHash: row.content_hash,
            createdAt: new Date().toISOString(),
          },
          similarityScore: parseFloat(row.similarity),
        }));
      }
    } catch (err: unknown) {
      console.warn("[VectorStore] pgvector query notice (falling back to memory index):", err instanceof Error ? err.message : String(err));
    }
  }

  // Fallback / default: In-Memory cosine search with hybrid lexical terminology boosting
  const queryWords = (options.query || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scoredList: ScoredChunk[] = [];
  for (const chunk of memStore.chunks.values()) {
    if (categoryFilter && chunk.category !== categoryFilter) continue;
    if (!chunk.embedding || chunk.embedding.length === 0) continue;

    const sim = cosineSimilarity(queryEmbedding, chunk.embedding);

    const targetText = (chunk.documentTitle + " " + chunk.sectionTitle + " " + chunk.content).toLowerCase();

    let lexicalScore = 0;
    if (queryWords.length > 0) {
      let matchCount = 0;
      for (const word of queryWords) {
        if (targetText.includes(word)) {
          matchCount++;
        }
      }
      if (matchCount > 0) {
        lexicalScore = (matchCount / queryWords.length) * 0.75;
      }
    }

    const strongMedicalKeywords = ["cbc", "ecg", "ekg", "tsh", "hba1c", "wbc", "rbc", "platelet", "platelets", "glucose", "creatinine", "cholesterol", "hemoglobin"];
    const hasStrongKeyword = queryWords.some((w) => strongMedicalKeywords.includes(w) && targetText.includes(w));

    const finalScore = Math.max(sim, lexicalScore + Math.max(0, sim) * 0.3);
    if (finalScore >= threshold || (threshold <= 0.60 && (lexicalScore >= 0.24 || hasStrongKeyword))) {
      scoredList.push({ chunk, similarityScore: Math.min(1.0, Math.max(finalScore, lexicalScore, hasStrongKeyword ? 0.65 : 0)) });
    }
  }

  // Sort descending by similarity score and take topK
  scoredList.sort((a, b) => b.similarityScore - a.similarityScore);
  return scoredList.slice(0, topK);
}

/**
 * Returns knowledge base status and diagnostics.
 */
export async function getVectorStoreStatus(): Promise<{
  totalDocuments: number;
  totalChunks: number;
  isPostgresConnected: boolean;
  categories: string[];
}> {
  await ensureVectorStoreInitialized();
  const pool = getDatabasePool();

  const categories = Array.from(
    new Set(Array.from(memStore.documents.values()).map((d) => d.category))
  );

  return {
    totalDocuments: memStore.documents.size,
    totalChunks: memStore.chunks.size,
    isPostgresConnected: !!pool,
    categories,
  };
}
