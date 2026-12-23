import { Pool, PoolClient } from "pg";

let pool: Pool | null = null;
let isDbAvailable: boolean | null = null;

export function getDatabasePool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim() === "" || connectionString.includes("placeholder")) {
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString: connectionString.trim(),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
    });

    pool.on("error", (err) => {
      console.error("[PostgreSQL Pool Error]:", err.message);
    });
  }

  return pool;
}

/**
 * Checks if a live PostgreSQL database connection with pgvector is operational.
 */
export async function checkDatabaseConnection(): Promise<{ connected: boolean; hasPgVector: boolean; error?: string }> {
  const p = getDatabasePool();
  if (!p) {
    return { connected: false, hasPgVector: false, error: "DATABASE_URL is not configured." };
  }

  let client: PoolClient | null = null;
  try {
    client = await p.connect();
    const vectorCheck = await client.query(
      "SELECT 1 FROM pg_extension WHERE extname = 'vector'"
    );
    const hasPgVector = (vectorCheck.rowCount ?? 0) > 0;
    isDbAvailable = true;
    return { connected: true, hasPgVector };
  } catch (err: unknown) {
    isDbAvailable = false;
    const msg = err instanceof Error ? err.message : String(err);
    return { connected: false, hasPgVector: false, error: msg };
  } finally {
    if (client) client.release();
  }
}

/**
 * Initializes the database schema automatically if PostgreSQL is connected.
 */
export async function initializeDatabaseSchema(): Promise<boolean> {
  const p = getDatabasePool();
  if (!p) return false;

  let client: PoolClient | null = null;
  try {
    client = await p.connect();
    await client.query("CREATE EXTENSION IF NOT EXISTS vector;");
    await client.query(`
      CREATE TABLE IF NOT EXISTS medical_documents (
        id VARCHAR(128) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        source_organization VARCHAR(255) NOT NULL,
        source_url TEXT NOT NULL,
        publication_date VARCHAR(64),
        version VARCHAR(32) DEFAULT '1.0',
        category VARCHAR(100) NOT NULL,
        content TEXT NOT NULL,
        content_hash VARCHAR(64) NOT NULL,
        ingestion_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS medical_chunks (
        id VARCHAR(128) PRIMARY KEY,
        document_id VARCHAR(128) REFERENCES medical_documents(id) ON DELETE CASCADE,
        chunk_index INT NOT NULL,
        section_title VARCHAR(255),
        content TEXT NOT NULL,
        token_count INT,
        content_hash VARCHAR(64) NOT NULL,
        embedding vector(768),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_conversations (
        id VARCHAR(128) PRIMARY KEY,
        title VARCHAR(255) DEFAULT 'New Clinical Consultation',
        patient_id VARCHAR(64),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id VARCHAR(128) PRIMARY KEY,
        conversation_id VARCHAR(128) REFERENCES chat_conversations(id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        citations JSONB DEFAULT '[]'::jsonb,
        safety_passed BOOLEAN DEFAULT TRUE,
        model VARCHAR(64),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_feedback (
        id VARCHAR(128) PRIMARY KEY,
        message_id VARCHAR(128) NOT NULL,
        rating INT NOT NULL,
        category VARCHAR(64),
        feedback_text TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    return true;
  } catch (err: unknown) {
    console.warn("[Database Init] Notice during auto-migration:", err instanceof Error ? err.message : String(err));
    return false;
  } finally {
    if (client) client.release();
  }
}
