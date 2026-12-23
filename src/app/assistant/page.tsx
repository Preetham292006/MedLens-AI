"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ChatMessage, Citation } from "@/lib/rag/types";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { ChatMessageItem } from "@/components/chat/ChatMessageItem";
import { SuggestedQuestions } from "@/components/chat/SuggestedQuestions";
import {
  Send,
  Square,
  Sparkles,
  AlertCircle,
  Menu,
  Activity,
  ArrowLeft,
  X,
  FileCheck,
} from "lucide-react";

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}

export default function AssistantPage() {
  // 1. Sidebar & Conversation State
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // 2. Chat Input & Processing State
  const [input, setInput] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // References
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Auto-scroll to bottom of conversation
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Load previous conversations list on mount
  const fetchConversations = async () => {
    try {
      const res = await fetch("/api/chat/conversations");
      if (res.ok) {
        const data = await res.json();
      if (data.usedFallback) {
        setIsDemoMode(true);
      }
        setConversations(data.conversations || []);
      }
    } catch {}
  };

  useEffect(() => {
    fetchConversations();
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.aiConfigured === false) {
          setIsDemoMode(true);
        }
      })
      .catch(() => {});
  }, []);

  // Load conversation details when activeConversationId changes
  const loadConversation = async (id: string) => {
    setActiveConversationId(id);
    setError(null);
    setMobileMenuOpen(false);

    try {
      const res = await fetch(`/api/chat/conversations/${id}`);
      if (res.ok) {
        const data = await res.json();
      if (data.usedFallback) {
        setIsDemoMode(true);
      }
        setMessages(data.conversation?.messages || []);
      }
    } catch {
      setError("Failed to load conversation history.");
    }
  };

  // Start new conversation
  const handleNewChat = () => {
    setActiveConversationId(undefined);
    setMessages([]);
    setInput("");
    setError(null);
    setMobileMenuOpen(false);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  // Delete conversation
  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/chat/conversations/${id}`, { method: "DELETE" });
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (activeConversationId === id) {
          handleNewChat();
        }
      }
    } catch {}
  };

  // Send message
  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || isLoading) return;

    setError(null);
    setInput("");

    // Optimistically append user message to local state
    const tempUserMsg: ChatMessage = {
      id: `temp_user_${Date.now()}`,
      conversationId: activeConversationId || "new",
      role: "user",
      content: query,
      safetyPassed: true,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: query,
          conversationId: activeConversationId,
        }),
      });

      if (!res.ok) {
        let errMessage = "Failed to obtain response from MedLens AI.";
        try {
          const errData = await res.json();
          errMessage = errData.error || errMessage;
        } catch {}
        throw new Error(errMessage);
      }

      const data = await res.json();
      if (data.usedFallback) {
        setIsDemoMode(true);
      }

      // Append assistant message
      const assistantMsg: ChatMessage = {
        id: data.messageId || `asst_${Date.now()}`,
        conversationId: data.conversationId,
        role: "assistant",
        content: data.answer,
        citations: data.citations || [],
        safetyPassed: data.safetyPassed,
        model: data.model,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Update active conversation ID and refresh list
      if (!activeConversationId && data.conversationId) {
        setActiveConversationId(data.conversationId);
      }
      fetchConversations();
    } catch (err: unknown) {
      if ((err as Error).name === "AbortError") {
        return;
      }
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  // Stop in-flight generation
  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  // Regenerate last response
  const handleRegenerate = async () => {
    if (messages.length < 2 || isLoading) return;
    const lastUserIndex = [...messages].reverse().findIndex((m) => m.role === "user");
    if (lastUserIndex === -1) return;
    const actualIndex = messages.length - 1 - lastUserIndex;
    const userMsg = messages[actualIndex];

    setMessages((prev) => prev.slice(0, actualIndex + 1));
    handleSendMessage(userMsg.content);
  };

  // Submit feedback
  const handleFeedback = async (messageId: string, rating: 1 | -1) => {
    try {
      await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, rating }),
      });
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex h-screen bg-[#F8F5F1] text-[#30302E] overflow-hidden font-sans">
      {/* 1. Desktop Left Sidebar */}
      <div className="hidden md:block h-full">
        <ChatSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={loadConversation}
          onNewChat={handleNewChat}
          onDeleteConversation={handleDeleteConversation}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
        />
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#30302E]/40 backdrop-blur-xs z-40 md:hidden animate-fade-in-glide"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 md:hidden transition-transform duration-300 ease-in-out ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <ChatSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={loadConversation}
          onNewChat={handleNewChat}
          onDeleteConversation={handleDeleteConversation}
          isOpen={true}
          onToggle={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* 2. Main Chat Panel */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative bg-[#F8F5F1]">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-[#E7E2DC] px-4 flex items-center justify-between flex-shrink-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open conversation menu"
              className="p-2 rounded-lg text-[#777875] hover:bg-[#FAF8F5] md:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#777875] hover:text-[#006C78] transition-colors"
              title="Return to MedLens Workspace"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Workspace</span>
            </Link>

            <div className="h-4 w-[1px] bg-[#E7E2DC] hidden sm:block" />

            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-[#30302E] truncate">
                MedLens AI Medical Assistant
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold bg-[#DDF5F7] text-[#006C78] px-2.5 py-0.5 rounded-full border border-[#B8EBF1]">
                <FileCheck className="w-3 h-3 text-[#006C78]" /> Grounded RAG
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="text-xs font-bold text-[#006C78] bg-[#DDF5F7] hover:bg-[#86DFF0]/30 border border-[#B8EBF1] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
            >
              New Chat
            </button>
          </div>
        </header>

        {/* Scrollable Conversation Stream */}
        <main className="flex-1 overflow-y-auto px-2 sm:px-4 py-4 space-y-4">
          {isDemoMode && (
            <div className="max-w-4xl mx-auto px-4 py-2 rounded-2xl bg-[#FFF9F2] border border-[#F0CDBA] text-xs text-[#6B4A31] flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-[#D97706] flex-shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-[#30302E]">Demo Mode</strong> — Connect your API key/backend locally for live AI inference
                </span>
              </div>
              <span className="hidden sm:inline text-[11px] font-medium text-[#777875]">
                Verified Literature Fallback Active
              </span>
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="max-w-4xl mx-auto p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center justify-between text-xs text-[#991B1B] shadow-2xs animate-fade-in-glide"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#DC2626] flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="p-1 rounded text-[#991B1B] hover:bg-[#FECACA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Welcome Screen or Message Turns */}
          {messages.length === 0 ? (
            <SuggestedQuestions onSelectQuestion={(q) => handleSendMessage(q)} />
          ) : (
            <div className="space-y-4 pb-4">
              {messages.map((msg) => (
                <ChatMessageItem
                  key={msg.id}
                  message={msg}
                  onRegenerate={msg.role === "assistant" ? handleRegenerate : undefined}
                  onFeedback={handleFeedback}
                />
              ))}

              {/* In-Flight Generation Indicator */}
              {isLoading && (
                <div className="flex items-center gap-3.5 max-w-4xl mx-auto px-4 py-4 animate-fade-in-glide">
                  <div className="w-9 h-9 rounded-xl bg-[#DDF5F7] text-[#006C78] flex items-center justify-center flex-shrink-0 shadow-2xs">
                    <Sparkles className="w-4 h-4 animate-spin text-[#006C78]" />
                  </div>
                  <div className="p-4 bg-white border border-[#E7E2DC] rounded-2xl shadow-xs flex items-center gap-2">
                    <div className="flex space-x-1.5 items-center">
                      <div className="w-2 h-2 rounded-full bg-[#006C78] animate-bounce [animation-delay:-0.3s]" />
                      <div className="w-2 h-2 rounded-full bg-[#006C78] animate-bounce [animation-delay:-0.15s]" />
                      <div className="w-2 h-2 rounded-full bg-[#006C78] animate-bounce" />
                    </div>
                    <span className="text-xs text-[#777875] font-medium ml-2">
                      Searching verified medical literature & generating grounded answer...
                    </span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* 3. Sticky Bottom Message Input Area */}
        <footer className="bg-white border-t border-[#E7E2DC] p-3 sm:p-4 flex-shrink-0">
          <div className="max-w-4xl mx-auto space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="relative rounded-[22px] border border-[#E7E2DC] bg-[#FAF8F5] focus-within:bg-white shadow-xs focus-within:border-[#006C78] focus-within:ring-2 focus-within:ring-[#86DFF0] transition-all duration-150"
            >
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about laboratory tests, medical terms, symptoms, or health conditions..."
                className="w-full resize-none bg-transparent px-4 py-3 text-sm text-[#30302E] placeholder-[#777875] focus:outline-none max-h-36 overflow-y-auto"
                aria-label="Medical question input"
              />

              <div className="flex items-center justify-between px-3 pb-2.5 pt-1 border-t border-[#E7E2DC]/50">
                <div className="flex items-center gap-2 text-[11px] text-[#777875]">
                  <span className="hidden sm:inline">Press <strong>Enter</strong> to send, <strong>Shift + Enter</strong> for new line</span>
                </div>

                <div className="flex items-center gap-2">
                  {isLoading ? (
                    <button
                      type="button"
                      onClick={handleStopGeneration}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FAF8F5] hover:bg-[#F1EEEA] text-[#30302E] text-xs font-semibold transition-colors"
                      title="Stop generating answer"
                    >
                      <Square className="w-3.5 h-3.5 text-[#30302E] fill-[#30302E]" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white disabled:opacity-40 disabled:pointer-events-none shadow-xs transition-colors cursor-pointer"
                      title="Send question"
                      aria-label="Send medical inquiry"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </form>

            <p className="text-[10px] text-center text-[#777875]">
              MedLens AI provides verified medical education from WHO, CDC, NIH & NHS. Not a replacement for professional clinical advice.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
