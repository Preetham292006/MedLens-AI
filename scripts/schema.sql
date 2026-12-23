-- MedLens Clinical RAG & Vector Intelligence Schema
-- Compatible with PostgreSQL 14+ and pgvector extension

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Master Medical Documents Catalog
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

-- 2. Medical Knowledge Chunks & High-Dimensional Vectors
CREATE TABLE IF NOT EXISTS medical_chunks (
    id VARCHAR(128) PRIMARY KEY,
    document_id VARCHAR(128) REFERENCES medical_documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    section_title VARCHAR(255),
    content TEXT NOT NULL,
    token_count INT,
    content_hash VARCHAR(64) NOT NULL,
    embedding vector(768), -- 768 dimensions for Gemini text-embedding-004
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- HNSW Vector Index for sub-millisecond Cosine Distance Queries
CREATE INDEX IF NOT EXISTS idx_medical_chunks_embedding_hnsw 
ON medical_chunks USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- 3. Chat Conversations
CREATE TABLE IF NOT EXISTS chat_conversations (
    id VARCHAR(128) PRIMARY KEY,
    title VARCHAR(255) DEFAULT 'New Clinical Consultation',
    patient_id VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Chat Messages & Audit Logs
CREATE TABLE IF NOT EXISTS chat_messages (
    id VARCHAR(128) PRIMARY KEY,
    conversation_id VARCHAR(128) REFERENCES chat_conversations(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    citations JSONB DEFAULT '[]'::jsonb,
    safety_passed BOOLEAN DEFAULT TRUE,
    model VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Chat Feedback
CREATE TABLE IF NOT EXISTS chat_feedback (
    id VARCHAR(128) PRIMARY KEY,
    message_id VARCHAR(128) NOT NULL,
    rating INT NOT NULL CHECK (rating IN (1, -1)),
    category VARCHAR(64),
    feedback_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
