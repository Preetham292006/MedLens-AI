import { z } from "zod";

export interface MedicalDocument {
  id: string;
  title: string;
  sourceOrganization: "WHO" | "CDC" | "MedlinePlus (NIH)" | "NHS" | "ICMR" | "Mayo Clinic / Labcorp" | string;
  sourceUrl: string;
  publicationDate: string;
  ingestionDate: string;
  version: string;
  category: 
    | "Anatomy & Physiology"
    | "Common Diseases"
    | "Blood & Lab Terminology"
    | "CBC, CMP & Urinalysis"
    | "Cardiovascular & ECG"
    | "Nutrition & Deficiencies"
    | "Preventive Healthcare"
    | "Clinical Terminology"
    | "General Health Education";
  content: string;
  contentHash: string;
}

export interface MedicalChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  sourceOrganization: string;
  sourceUrl: string;
  category: string;
  chunkIndex: number;
  sectionTitle: string;
  content: string;
  tokenCount: number;
  contentHash: string;
  embedding?: number[];
  createdAt: string;
}

export interface Citation {
  index: number; // 1-based index matching [1], [2] in answer text
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceOrganization: string;
  sourceUrl: string;
  category: string;
  sectionTitle: string;
  snippet: string;
  similarityScore: number;
}

export interface RAGRetrievalResult {
  chunks: MedicalChunk[];
  citations: Citation[];
  groundedContextText: string;
  sufficientInformation: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: Citation[];
  safetyPassed: boolean;
  isEmergency?: boolean;
  emergencyCategory?: string;
  emergencyGuidance?: string;
  model?: string;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  patientId?: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ChatFeedback {
  id: string;
  messageId: string;
  rating: 1 | -1;
  category?: "accuracy" | "safety" | "clarity" | "other";
  feedbackText?: string;
  createdAt: string;
}

// ----------------------------------------------------------------------------
// Zod Validation Schemas
// ----------------------------------------------------------------------------

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(4000, "Message exceeds 4,000 characters limit"),
  conversationId: z.string().uuid().optional(),
  language: z.string().default("en"),
  includePatientContext: z.boolean().default(false),
  patientData: z.object({
    fullName: z.string().optional(),
    age: z.number().optional(),
    sex: z.string().optional(),
    symptoms: z.array(z.string()).optional(),
    conditions: z.array(z.string()).optional(),
    labHighlights: z.array(z.object({
      testName: z.string(),
      value: z.string(),
      unit: z.string().optional(),
      status: z.string(),
    })).optional(),
  }).optional(),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const IngestDocumentSchema = z.object({
  title: z.string().min(1, "Title is required"),
  sourceOrganization: z.string().min(1, "Source organization is required"),
  sourceUrl: z.string().url("Valid source URL is required"),
  publicationDate: z.string().optional(),
  version: z.string().default("1.0"),
  category: z.enum([
    "Anatomy & Physiology",
    "Common Diseases",
    "Blood & Lab Terminology",
    "CBC, CMP & Urinalysis",
    "Cardiovascular & ECG",
    "Nutrition & Deficiencies",
    "Preventive Healthcare",
    "Clinical Terminology",
    "General Health Education"
  ]),
  content: z.string().min(50, "Document content must be at least 50 characters"),
});

export type IngestDocumentRequest = z.infer<typeof IngestDocumentSchema>;

export const ChatFeedbackSchema = z.object({
  messageId: z.string().min(1, "Message ID is required"),
  rating: z.union([z.literal(1), z.literal(-1)]),
  category: z.enum(["accuracy", "safety", "clarity", "other"]).optional(),
  feedbackText: z.string().max(1000).optional(),
});

export type ChatFeedbackRequest = z.infer<typeof ChatFeedbackSchema>;
