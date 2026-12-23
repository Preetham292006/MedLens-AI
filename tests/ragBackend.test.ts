import { describe, it, expect, beforeEach } from "vitest";
import { chunkMedicalDocument, computeContentHash, cleanClinicalText } from "../src/lib/rag/chunker";
import { cosineSimilarity, generateDeterministicFallbackEmbedding } from "../src/lib/rag/embeddings";
import { storeDocument, searchSimilarChunks, ensureVectorStoreInitialized, getVectorStoreStatus } from "../src/lib/rag/vectorStore";
import { retrieveMedicalContext } from "../src/lib/rag/retriever";
import { generateGroundedResponse } from "../src/lib/rag/generator";
import {
  getOrCreateConversation,
  appendMessageToConversation,
  listConversations,
  deleteConversation,
  recordMessageFeedback,
} from "../src/lib/rag/conversationStore";
import { ChatRequestSchema, IngestDocumentSchema, MedicalDocument } from "../src/lib/rag/types";

describe("MedLens RAG Backend — Comprehensive Verification", () => {
  const sampleDoc: MedicalDocument = {
    id: "test_doc_cholesterol",
    title: "Clinical Overview of Lipid Metabolism and Atherosclerosis",
    sourceOrganization: "CDC",
    sourceUrl: "https://www.cdc.gov/cholesterol/facts.htm",
    publicationDate: "2024-01-01",
    ingestionDate: new Date().toISOString(),
    version: "1.0",
    category: "Cardiovascular & ECG",
    content: `## Cholesterol and Lipoprotein Subfractions
Cholesterol is a sterol synthesized by all animal cells. Low-density lipoprotein (LDL) transports cholesterol to peripheral tissues. High levels of circulating LDL-C penetrate arterial intima, oxidize, and incite atherosclerotic plaque formation. High-density lipoprotein (HDL) conducts reverse cholesterol transport back to hepatocytes for biliary secretion.

## Diagnostic Reference Thresholds
Optimal adult LDL-C is defined as < 100 mg/dL. Desirable total cholesterol is < 200 mg/dL. Normal triglycerides are < 150 mg/dL.`,
    contentHash: "",
  };
  sampleDoc.contentHash = computeContentHash(sampleDoc.content);

  beforeEach(async () => {
    await ensureVectorStoreInitialized();
  });

  // 1. Text Cleaning & Chunking
  it("cleans and semantically chunks medical documents with heading metadata", () => {
    const cleaned = cleanClinicalText("  Excess   whitespace \r\n\r\n and newlines  \n\n\n test ");
    expect(cleaned).toBe("Excess whitespace \n\n and newlines \n\n test");

    const chunks = chunkMedicalDocument(sampleDoc, { targetChunkSizeTokens: 100, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].documentTitle).toBe(sampleDoc.title);
    expect(chunks[0].sourceOrganization).toBe("CDC");
    expect(chunks[0].tokenCount).toBeGreaterThan(5);
    expect(chunks[0].contentHash).toBeDefined();
  });

  // 2. Vector Embeddings & Math
  it("calculates exact cosine similarity correctly", () => {
    const vecA = [1, 0, 0];
    const vecB = [1, 0, 0];
    const vecC = [0, 1, 0];
    const vecOpposite = [-1, 0, 0];

    expect(cosineSimilarity(vecA, vecB)).toBeCloseTo(1.0, 5);
    expect(cosineSimilarity(vecA, vecC)).toBeCloseTo(0.0, 5);
    expect(cosineSimilarity(vecA, vecOpposite)).toBeCloseTo(-1.0, 5);

    const emb1 = generateDeterministicFallbackEmbedding("glucose level diabetes");
    const emb2 = generateDeterministicFallbackEmbedding("diabetes blood sugar glucose");
    const emb3 = generateDeterministicFallbackEmbedding("unrelated astronomy galaxy telescope");

    const simRelated = cosineSimilarity(emb1, emb2);
    const simUnrelated = cosineSimilarity(emb1, emb3);

    expect(simRelated).toBeGreaterThan(simUnrelated);
  });

  // 3. Document Ingestion & Duplicate Detection
  it("ingests medical documents and prevents duplicate insertion", async () => {
    const res1 = await storeDocument(sampleDoc);
    expect(res1.chunksStored).toBeGreaterThan(0);
    expect(res1.wasDuplicate).toBe(false);

    // Re-inserting identical document
    const res2 = await storeDocument(sampleDoc);
    expect(res2.wasDuplicate).toBe(true);
    expect(res2.chunksStored).toBe(0);
  });

  // 4. Semantic Retrieval Pipeline
  it("retrieves relevant medical chunks matching query intent", async () => {
    const result = await retrieveMedicalContext("What is the function of the SA node in the heart?", {
      topK: 3,
      similarityThreshold: 0.20,
    });

    expect(result.sufficientInformation).toBe(true);
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.citations[0].sourceOrganization).toBeDefined();
    expect(result.citations[0].index).toBe(1);
    expect(result.groundedContextText).toContain("[Source 1]");
  });

  // 5. Insufficient Context Handling
  it("correctly identifies when insufficient information exists for out-of-domain queries", async () => {
    const result = await retrieveMedicalContext("Quantum entanglement and nuclear fusion in astrophysics", {
      topK: 3,
      similarityThreshold: 0.95, // strict threshold that medical docs will not meet
    });

    expect(result.sufficientInformation).toBe(false);
    expect(result.citations.length).toBe(0);

    const generation = await generateGroundedResponse({
      query: "Quantum entanglement in astrophysics",
      groundedContextText: "",
      citations: [],
      sufficientInformation: false,
    });

    expect(generation.answer.toLowerCase()).toContain("insufficient");
  });

  // 6. Grounded Generation with Citations
  it("synthesizes grounded educational response containing citations", async () => {
    const retrieval = await retrieveMedicalContext("What are the normal ranges for potassium in CMP?", {
      topK: 2,
      similarityThreshold: 0.20,
    });

    const generation = await generateGroundedResponse({
      query: "What are the normal ranges for potassium in CMP?",
      groundedContextText: retrieval.groundedContextText,
      citations: retrieval.citations,
      sufficientInformation: retrieval.sufficientInformation,
    });

    expect(generation.safetyPassed).toBe(true);
    expect(generation.answer.length).toBeGreaterThan(20);
    expect(generation.citations.length).toBeGreaterThan(0);
  });

  // 7. Conversation Memory & Bounded History
  it("maintains persistent conversation sessions and appends multi-turn messages", async () => {
    const conv = await getOrCreateConversation(undefined, "Cardiology Followup");
    expect(conv.id).toBeDefined();

    const msg1 = await appendMessageToConversation(conv.id, {
      role: "user",
      content: "What does elevated ALT mean?",
      safetyPassed: true,
    });
    expect(msg1.content).toBe("What does elevated ALT mean?");

    const msg2 = await appendMessageToConversation(conv.id, {
      role: "assistant",
      content: "Elevated ALT indicates hepatocellular injury [1].",
      safetyPassed: true,
      citations: [
        {
          index: 1,
          chunkId: "chunk_1",
          documentId: "doc_1",
          documentTitle: "Clinical Overview",
          sourceOrganization: "CDC",
          sourceUrl: "https://cdc.gov",
          category: "Blood & Lab Terminology",
          sectionTitle: "Liver Enzymes",
          snippet: "ALT is a hepatic intracellular enzyme...",
          similarityScore: 0.9,
        },
      ],
    });
    expect(msg2.citations?.length).toBe(1);

    const conversations = await listConversations();
    const found = conversations.find((c) => c.id === conv.id);
    expect(found).toBeDefined();
    expect(found?.messageCount).toBe(2);

    // Cleanup
    await deleteConversation(conv.id);
    const afterDelete = await listConversations();
    expect(afterDelete.find((c) => c.id === conv.id)).toBeUndefined();
  });

  // 8. User Feedback System
  it("records user feedback for generated messages", async () => {
    const feedback = await recordMessageFeedback({
      messageId: "msg_test_123",
      rating: 1,
      category: "accuracy",
      feedbackText: "Very clear citation of CDC reference.",
    });

    expect(feedback.id).toBeDefined();
    expect(feedback.rating).toBe(1);
    expect(feedback.category).toBe("accuracy");
  });

  // 9. Input Validation with Zod
  it("validates chat and ingestion payloads strictly with Zod", () => {
    const validChat = ChatRequestSchema.safeParse({
      message: "What is normal fasting blood sugar?",
    });
    expect(validChat.success).toBe(true);

    const emptyChat = ChatRequestSchema.safeParse({
      message: "   ",
    });
    expect(emptyChat.success).toBe(false);

    const validIngest = IngestDocumentSchema.safeParse({
      title: "NIH Guide to Thyroid Panels",
      sourceOrganization: "MedlinePlus (NIH)",
      sourceUrl: "https://medlineplus.gov/lab-tests/thyroid-tests/",
      category: "Blood & Lab Terminology",
      content: "A thyroid panel is a group of blood tests used to check how well your thyroid gland works. It includes TSH, Free T4, and Total T3.",
    });
    expect(validIngest.success).toBe(true);

    const invalidIngest = IngestDocumentSchema.safeParse({
      title: "Too short",
      sourceOrganization: "Test",
      sourceUrl: "invalid-url-format",
      category: "NonExistentCategory",
      content: "short",
    });
    expect(invalidIngest.success).toBe(false);
  });

  // 10. Status Diagnostics
  it("returns comprehensive vector store status and metadata", async () => {
    const status = await getVectorStoreStatus();
    expect(status.totalDocuments).toBeGreaterThanOrEqual(8);
    expect(status.totalChunks).toBeGreaterThanOrEqual(10);
    expect(status.categories).toContain("Anatomy & Physiology");
    expect(status.categories).toContain("Common Diseases");
  });
});
