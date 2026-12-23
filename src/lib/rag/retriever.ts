import { generateEmbedding } from "./embeddings";
import { searchSimilarChunks, ScoredChunk } from "./vectorStore";
import { Citation, RAGRetrievalResult } from "./types";

export interface RetrievalOptions {
  topK?: number;
  similarityThreshold?: number;
  category?: string;
}

/**
 * Executes the full semantic retrieval pipeline for a given medical query.
 */
export async function retrieveMedicalContext(
  query: string,
  options: RetrievalOptions = {}
): Promise<RAGRetrievalResult> {
  const topK = options.topK ?? 4;
  const threshold = options.similarityThreshold ?? 0.55;

  // 1. Generate Query Vector Embedding
  const queryEmbedding = await generateEmbedding(query);

  // 2. Perform Cosine Vector Search
  const scoredChunks = await searchSimilarChunks(queryEmbedding, {
    topK: topK * 2, // Fetch double for reranking & deduplication
    similarityThreshold: threshold,
    category: options.category,
    query,
  });

  // 3. Deduplicate and Rerank
  const uniqueChunks: ScoredChunk[] = [];
  const seenTexts = new Set<string>();

  for (const item of scoredChunks) {
    const textSignature = item.chunk.content.substring(0, 100);
    if (!seenTexts.has(textSignature)) {
      seenTexts.add(textSignature);
      uniqueChunks.push(item);
    }
    if (uniqueChunks.length >= topK) break;
  }

  // 4. Construct Citations and Grounded Context Text
  const citations: Citation[] = [];
  const contextParts: string[] = [];

  uniqueChunks.forEach((item, idx) => {
    const citationIndex = idx + 1;
    const { chunk, similarityScore } = item;

    // Snippet for UI preview (first 600 chars for comprehensive medical context)
    const snippet = chunk.content.replace(/\n+/g, " ").slice(0, 600) + "...";

    citations.push({
      index: citationIndex,
      chunkId: chunk.id,
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      sourceOrganization: chunk.sourceOrganization,
      sourceUrl: chunk.sourceUrl,
      category: chunk.category,
      sectionTitle: chunk.sectionTitle,
      snippet,
      similarityScore: Math.round(similarityScore * 100) / 100,
    });

    contextParts.push(
      `[Source ${citationIndex}] Document: "${chunk.documentTitle}" (${chunk.sourceOrganization})\nSection: ${chunk.sectionTitle}\nContent:\n${chunk.content}`
    );
  });

  const groundedContextText = contextParts.join("\n\n---\n\n");
  const sufficientInformation = citations.length > 0;

  return {
    chunks: uniqueChunks.map((c) => c.chunk),
    citations,
    groundedContextText,
    sufficientInformation,
  };
}
