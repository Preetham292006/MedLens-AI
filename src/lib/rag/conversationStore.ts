import { getDatabasePool } from "../db";
import { ChatConversation, ChatMessage, ChatFeedback } from "./types";
import crypto from "crypto";

interface GlobalConversationStore {
  conversations: Map<string, ChatConversation>;
  feedback: Map<string, ChatFeedback>;
}

const globalStore = (globalThis as unknown as { __medlensChatStore?: GlobalConversationStore });
if (!globalStore.__medlensChatStore) {
  globalStore.__medlensChatStore = {
    conversations: new Map<string, ChatConversation>(),
    feedback: new Map<string, ChatFeedback>(),
  };
}

const chatStore = globalStore.__medlensChatStore;

/**
 * Creates or retrieves a conversation session.
 */
export async function getOrCreateConversation(
  conversationId?: string,
  initialTitle?: string,
  patientId?: string
): Promise<ChatConversation> {
  const pool = getDatabasePool();
  const id = conversationId || crypto.randomUUID();

  // Check in-memory
  let conv = chatStore.conversations.get(id);
  if (conv) return conv;

  // Check PostgreSQL if connected
  if (pool) {
    try {
      const res = await pool.query(
        "SELECT id, title, patient_id, created_at, updated_at FROM chat_conversations WHERE id = $1",
        [id]
      );
      if (res.rows && res.rows.length > 0) {
        const row = res.rows[0];
        const msgRes = await pool.query(
          "SELECT id, role, content, citations, safety_passed, model, created_at FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC",
          [id]
        );
        const messages: ChatMessage[] = msgRes.rows.map((m) => ({
          id: m.id,
          conversationId: id,
          role: m.role,
          content: m.content,
          citations: m.citations,
          safetyPassed: m.safety_passed,
          model: m.model,
          createdAt: m.created_at,
        }));

        conv = {
          id: row.id,
          title: row.title,
          patientId: row.patient_id,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          messages,
        };
        chatStore.conversations.set(id, conv);
        return conv;
      }
    } catch (err: unknown) {
      console.warn("[ConversationStore] DB load notice:", err instanceof Error ? err.message : String(err));
    }
  }

  // Create new conversation
  const now = new Date().toISOString();
  conv = {
    id,
    title: initialTitle || "Clinical Education Consultation",
    patientId,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };

  chatStore.conversations.set(id, conv);

  if (pool) {
    try {
      await pool.query(
        "INSERT INTO chat_conversations (id, title, patient_id, created_at, updated_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING",
        [conv.id, conv.title, conv.patientId, conv.createdAt, conv.updatedAt]
      );
    } catch (err: unknown) {
      console.warn("[ConversationStore] DB insert notice:", err instanceof Error ? err.message : String(err));
    }
  }

  return conv;
}

/**
 * Retrieves a conversation by ID, or null if it does not exist.
 */
export async function getConversation(conversationId: string): Promise<ChatConversation | null> {
  const conv = chatStore.conversations.get(conversationId);
  if (conv) return conv;

  const pool = getDatabasePool();
  if (pool) {
    try {
      const res = await pool.query(
        "SELECT id, title, patient_id, created_at, updated_at FROM chat_conversations WHERE id = $1",
        [conversationId]
      );
      if (res.rows && res.rows.length > 0) {
        const row = res.rows[0];
        const msgRes = await pool.query(
          "SELECT id, role, content, citations, safety_passed, model, created_at FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC",
          [conversationId]
        );
        const messages: ChatMessage[] = msgRes.rows.map((m) => ({
          id: m.id,
          conversationId,
          role: m.role,
          content: m.content,
          citations: m.citations ? (typeof m.citations === "string" ? JSON.parse(m.citations) : m.citations) : undefined,
          safetyPassed: m.safety_passed,
          model: m.model,
          createdAt: m.created_at,
        }));
        return {
          id: row.id,
          title: row.title,
          patientId: row.patient_id,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          messages,
        };
      }
    } catch {}
  }

  return null;
}

/**
 * Appends a message to the conversation.
 */
export async function appendMessageToConversation(
  conversationId: string,
  message: Omit<ChatMessage, "id" | "createdAt" | "conversationId">
): Promise<ChatMessage> {
  const pool = getDatabasePool();
  const conv = await getOrCreateConversation(conversationId);

  const fullMessage: ChatMessage = {
    id: crypto.randomUUID(),
    conversationId,
    role: message.role,
    content: message.content,
    citations: message.citations,
    safetyPassed: message.safetyPassed,
    model: message.model,
    createdAt: new Date().toISOString(),
  };

  conv.messages.push(fullMessage);
  conv.updatedAt = fullMessage.createdAt;

  // Automatically update conversation title from first user message
  if (conv.messages.length === 1 && message.role === "user") {
    const candidateTitle = message.content.slice(0, 48).trim();
    conv.title = candidateTitle ? `${candidateTitle}...` : conv.title;
  }

  chatStore.conversations.set(conversationId, conv);

  if (pool) {
    try {
      await pool.query(
        `INSERT INTO chat_messages (id, conversation_id, role, content, citations, safety_passed, model, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
        [
          fullMessage.id,
          conversationId,
          fullMessage.role,
          fullMessage.content,
          JSON.stringify(fullMessage.citations || []),
          fullMessage.safetyPassed,
          fullMessage.model,
          fullMessage.createdAt,
        ]
      );
      await pool.query(
        "UPDATE chat_conversations SET title = $1, updated_at = $2 WHERE id = $3",
        [conv.title, conv.updatedAt, conversationId]
      );
    } catch (err: unknown) {
      console.warn("[ConversationStore] DB append notice:", err instanceof Error ? err.message : String(err));
    }
  }

  return fullMessage;
}

/**
 * Lists all conversations.
 */
export async function listConversations(): Promise<Array<Omit<ChatConversation, "messages"> & { messageCount: number }>> {
  const list = Array.from(chatStore.conversations.values()).map((c) => ({
    id: c.id,
    title: c.title,
    patientId: c.patientId,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
  }));

  // Sort descending by updated timestamp
  return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/**
 * Deletes a conversation by ID.
 */
export async function deleteConversation(conversationId: string): Promise<boolean> {
  const pool = getDatabasePool();
  chatStore.conversations.delete(conversationId);

  if (pool) {
    try {
      await pool.query("DELETE FROM chat_conversations WHERE id = $1", [conversationId]);
    } catch (err: unknown) {
      console.warn("[ConversationStore] DB delete notice:", err instanceof Error ? err.message : String(err));
    }
  }

  return true;
}

/**
 * Records user feedback for a message.
 */
export async function recordMessageFeedback(feedback: Omit<ChatFeedback, "id" | "createdAt">): Promise<ChatFeedback> {
  const pool = getDatabasePool();
  const id = crypto.randomUUID();
  const fullFeedback: ChatFeedback = {
    id,
    messageId: feedback.messageId,
    rating: feedback.rating,
    category: feedback.category,
    feedbackText: feedback.feedbackText,
    createdAt: new Date().toISOString(),
  };

  chatStore.feedback.set(id, fullFeedback);

  if (pool) {
    try {
      await pool.query(
        "INSERT INTO chat_feedback (id, message_id, rating, category, feedback_text, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        [id, fullFeedback.messageId, fullFeedback.rating, fullFeedback.category, fullFeedback.feedbackText, fullFeedback.createdAt]
      );
    } catch (err: unknown) {
      console.warn("[Feedback] DB insert notice:", err instanceof Error ? err.message : String(err));
    }
  }

  return fullFeedback;
}
