import { initializeDatabaseSchema } from "../src/lib/db";
import { storeDocument, getVectorStoreStatus } from "../src/lib/rag/vectorStore";
import { CURATED_MEDICAL_KNOWLEDGE_BASE } from "../src/lib/rag/knowledgeBase";

async function main() {
  console.log("=================================================");
  console.log(" MedLens RAG — Medical Knowledge Ingestion Pipeline");
  console.log("=================================================");

  // 1. Initialize schema if PostgreSQL is connected
  const schemaInit = await initializeDatabaseSchema();
  if (schemaInit) {
    console.log("✓ PostgreSQL pgvector schema initialized successfully.");
  } else {
    console.log("ℹ Running with high-precision in-memory vector index.");
  }

  // 2. Ingest curated documents
  console.log(`\nIngesting ${CURATED_MEDICAL_KNOWLEDGE_BASE.length} curated clinical documents across 9 domains...`);
  
  for (const doc of CURATED_MEDICAL_KNOWLEDGE_BASE) {
    process.stdout.write(`• Ingesting: "${doc.title.slice(0, 45)}..." `);
    const res = await storeDocument(doc);
    if (res.wasDuplicate) {
      console.log(`[Already Exists / Skipped]`);
    } else {
      console.log(`[✓ ${res.chunksStored} Chunks Embedded]`);
    }
  }

  // 3. Verification & Summary
  const status = await getVectorStoreStatus();
  console.log("\n=================================================");
  console.log(" Ingestion Complete");
  console.log("=================================================");
  console.log(`Total Documents Ingested : ${status.totalDocuments}`);
  console.log(`Total Chunks in Index    : ${status.totalChunks}`);
  console.log(`Categories Covered       : ${status.categories.join(", ")}`);
  console.log(`Storage Mode             : ${status.isPostgresConnected ? "PostgreSQL + pgvector" : "In-Memory Vector Engine"}`);
  console.log("=================================================\n");
}

main().catch((err) => {
  console.error("Ingestion failed:", err);
  process.exit(1);
});
