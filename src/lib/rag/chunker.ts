import crypto from "crypto";
import { MedicalChunk, MedicalDocument } from "./types";

export interface ChunkingOptions {
  targetChunkSizeTokens?: number; // approx 4 chars per token
  overlapTokens?: number;
}

/**
 * Computes a SHA-256 hash of a string for duplicate detection and audit integrity.
 */
export function computeContentHash(content: string): string {
  return crypto.createHash("sha256").update(content.trim()).digest("hex");
}

/**
 * Cleans and normalizes clinical text.
 * Strips superfluous carriage returns, excessive whitespaces, and standardizes bullet points.
 */
export function cleanClinicalText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits document content into semantic chunks respecting Markdown headers,
 * paragraphs, and overlapping token windows.
 */
export function chunkMedicalDocument(
  doc: MedicalDocument,
  options: ChunkingOptions = {}
): MedicalChunk[] {
  const targetChars = (options.targetChunkSizeTokens || 600) * 4; // ~2400 chars
  const overlapChars = (options.overlapTokens || 100) * 4; // ~400 chars

  const cleaned = cleanClinicalText(doc.content);
  if (!cleaned) return [];

  // Split by markdown headings (e.g. ## or ###) or double line breaks
  const sections = cleaned.split(/(?=(?:^|\n)#{1,3}\s+)/);

  const rawChunks: Array<{ sectionTitle: string; text: string }> = [];

  for (const section of sections) {
    const trimmedSection = section.trim();
    if (!trimmedSection) continue;

    // Extract section header if present
    const headerMatch = trimmedSection.match(/^#{1,3}\s+(.+?)(?:\n|$)/);
    const sectionTitle = headerMatch ? headerMatch[1].trim() : doc.title;

    if (trimmedSection.length <= targetChars) {
      rawChunks.push({ sectionTitle, text: trimmedSection });
    } else {
      // Split large section by paragraphs or sentences with overlap
      let start = 0;
      while (start < trimmedSection.length) {
        let end = start + targetChars;
        if (end < trimmedSection.length) {
          // Find closest paragraph or sentence break
          const naturalBreak = trimmedSection.lastIndexOf("\n\n", end);
          const sentenceBreak = trimmedSection.lastIndexOf(". ", end);
          if (naturalBreak > start + overlapChars) {
            end = naturalBreak + 2;
          } else if (sentenceBreak > start + overlapChars) {
            end = sentenceBreak + 2;
          }
        } else {
          end = trimmedSection.length;
        }

        const chunkText = trimmedSection.substring(start, end).trim();
        if (chunkText.length > 50) {
          rawChunks.push({ sectionTitle, text: chunkText });
        }

        if (end >= trimmedSection.length) break;
        start = end - overlapChars;
      }
    }
  }

  // Convert raw chunks into structured MedicalChunk items
  return rawChunks.map((chunk, index) => {
    const content = chunk.text;
    const tokenCount = Math.round(content.length / 4);
    const contentHash = computeContentHash(content);
    const chunkId = `chunk_${doc.id}_${index}`;

    return {
      id: chunkId,
      documentId: doc.id,
      documentTitle: doc.title,
      sourceOrganization: doc.sourceOrganization,
      sourceUrl: doc.sourceUrl,
      category: doc.category,
      chunkIndex: index,
      sectionTitle: chunk.sectionTitle,
      content,
      tokenCount,
      contentHash,
      createdAt: new Date().toISOString(),
    };
  });
}
