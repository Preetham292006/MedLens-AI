"use client";

import React, { useState } from "react";
import { ChatMessage, Citation } from "@/lib/rag/types";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { CitationCard } from "./CitationCard";
import {
  Sparkles,
  User,
  Copy,
  Check,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  BookOpen,
  AlertTriangle,
  PhoneCall,
} from "lucide-react";

interface ChatMessageItemProps {
  message: ChatMessage;
  onRegenerate?: (message: ChatMessage) => void;
  onFeedback?: (messageId: string, rating: 1 | -1) => void;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  onRegenerate,
  onFeedback,
}) => {
  const isUser = message.role === "user";
  const isEmergency =
    message.isEmergency ||
    message.model === "medlens-emergency-triage" ||
    message.content.includes("🚨 IMMEDIATE MEDICAL EMERGENCY ALERT");

  const [copied, setCopied] = useState<boolean>(false);
  const [feedbackRating, setFeedbackRating] = useState<1 | -1 | null>(null);
  const [highlightedCitation, setHighlightedCitation] = useState<number | null>(null);
  const [showSources, setShowSources] = useState<boolean>(true);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleFeedbackClick = (rating: 1 | -1) => {
    setFeedbackRating(rating);
    if (onFeedback) {
      onFeedback(message.id, rating);
    }
  };

  const handleCitationClick = (citationIndex: number) => {
    setHighlightedCitation(citationIndex);
    setShowSources(true);
    const element = document.getElementById(`citation-${citationIndex}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    setTimeout(() => setHighlightedCitation(null), 3000);
  };

  if (isUser) {
    return (
      <div className="flex justify-end gap-3 max-w-4xl mx-auto px-4 py-3 animate-fade-in-glide">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-[20px] bg-[#006C78] text-white px-4 py-3 shadow-xs">
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
        </div>
        <div className="w-8 h-8 rounded-full bg-[#EAE7E2] text-[#30302E] flex items-center justify-center flex-shrink-0 shadow-xs">
          <User className="w-4 h-4" aria-hidden="true" />
        </div>
      </div>
    );
  }

  // Assistant Message
  return (
    <div className="flex justify-start gap-3.5 max-w-4xl mx-auto px-4 py-4 animate-fade-in-glide">
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-xs mt-0.5 ${
          isEmergency
            ? "bg-[#DC2626] text-white animate-pulse"
            : "bg-[#DDF5F7] text-[#006C78]"
        }`}
      >
        {isEmergency ? <AlertTriangle className="w-4 h-4" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        {/* Model & Status Header */}
        <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#777875]">
          <span className="font-bold text-[#30302E]">
            {isEmergency ? "MedLens Emergency Triage Protocol" : "MedLens AI Assistant"}
          </span>
          <span>&bull;</span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-medium border ${
              isEmergency
                ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] font-bold"
                : "bg-[#FAF8F5] text-[#006C78] border-[#E7E2DC]"
            }`}
          >
            {isEmergency ? "CRITICAL EMERGENCY ALERT" : message.model || "Gemini Grounded RAG"}
          </span>
          {message.citations && message.citations.length > 0 && (
            <span className="bg-[#E6F7F2] text-[#065F46] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full font-semibold">
              {message.citations.length} Verified {message.citations.length === 1 ? "Citation" : "Citations"}
            </span>
          )}
        </div>

        {/* Quick Dial Emergency Banner */}
        {isEmergency && (
          <div className="p-4 bg-[#DC2626] text-white rounded-2xl shadow-md flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-5 h-5 animate-bounce" />
              <span className="font-bold text-sm">Emergency Hotlines (Call Immediately):</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs font-bold">
              <span className="bg-white text-[#DC2626] px-3 py-1 rounded-full shadow-xs">India: 112 / 108</span>
              <span className="bg-white/95 text-[#DC2626] px-3 py-1 rounded-full shadow-xs">US: 911</span>
              <span className="bg-white/95 text-[#DC2626] px-3 py-1 rounded-full shadow-xs">UK: 999</span>
            </div>
          </div>
        )}

        {/* Formatted Markdown Content Card */}
        <div
          className={`border rounded-[22px] p-5 sm:p-6 shadow-inner-sm text-[#30302E] leading-relaxed ${
            isEmergency
              ? "bg-[#FEF2F2]/60 border-[#FECACA]"
              : "bg-white border-[#E7E2DC]"
          }`}
        >
          <MarkdownRenderer
            content={message.content}
            citations={message.citations}
            onCitationClick={handleCitationClick}
          />

          {/* Source Citations Section */}
          {message.citations && message.citations.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[#E7E2DC] space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowSources(!showSources)}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#30302E] hover:text-[#006C78] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#006C78]" />
                  <span>Verified Medical Guidelines ({message.citations.length})</span>
                </button>
                <span className="text-[10px] text-[#777875]">Click citation badge [n] to inspect</span>
              </div>

              {showSources && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {message.citations.map((citation: Citation) => (
                    <CitationCard
                      key={citation.chunkId}
                      citation={citation}
                      isHighlighted={highlightedCitation === citation.index}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Message Actions Toolbar */}
        <div className="flex items-center gap-2 text-xs text-[#777875] pl-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-[#FAF8F5] hover:text-[#30302E] transition-colors"
            title="Copy response to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span className="text-[#059669] font-medium">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>

          {!isEmergency && onRegenerate && (
            <button
              type="button"
              onClick={() => onRegenerate(message)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-[#FAF8F5] hover:text-[#30302E] transition-colors"
              title="Regenerate this medical response"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Regenerate</span>
            </button>
          )}

          <div className="h-3 w-[1px] bg-[#E7E2DC] mx-1" />

          {/* Feedback thumbs */}
          <button
            type="button"
            onClick={() => handleFeedbackClick(1)}
            aria-label="Helpful response"
            title="Helpful response"
            className={`p-1.5 rounded-full transition-colors ${
              feedbackRating === 1
                ? "text-[#059669] bg-[#E6F7F2] font-bold"
                : "hover:bg-[#FAF8F5] hover:text-[#30302E]"
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleFeedbackClick(-1)}
            aria-label="Unhelpful or inaccurate response"
            title="Unhelpful or inaccurate response"
            className={`p-1.5 rounded-full transition-colors ${
              feedbackRating === -1
                ? "text-[#DC2626] bg-[#FEF2F2] font-bold"
                : "hover:bg-[#FAF8F5] hover:text-[#30302E]"
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
