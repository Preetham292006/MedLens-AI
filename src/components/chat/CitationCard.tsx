"use client";

import React, { useState } from "react";
import { Citation } from "@/lib/rag/types";
import { ExternalLink, ChevronDown, ChevronUp, BookOpen, CheckCircle2 } from "lucide-react";

interface CitationCardProps {
  citation: Citation;
  isHighlighted?: boolean;
}

export const CitationCard: React.FC<CitationCardProps> = ({ citation, isHighlighted }) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Source organization badge color styling
  const getBadgeStyle = (org: string) => {
    const o = org.toLowerCase();
    if (o.includes("cdc")) return "bg-[#DDF5F7] text-[#006C78] border-[#B8EBF1]";
    if (o.includes("who")) return "bg-[#DDF5F7] text-[#075B68] border-[#86DFF0]";
    if (o.includes("nih") || o.includes("medlineplus")) return "bg-[#EDE9FE] text-[#4F46E5] border-[#DDD6FE]";
    if (o.includes("nhs")) return "bg-[#E6F7F2] text-[#059669] border-[#A7F3D0]";
    if (o.includes("icmr")) return "bg-[#FFF4ED] text-[#B91C1C] border-[#F0CDBA]";
    return "bg-[#F1EEEA] text-[#30302E] border-[#E7E2DC]";
  };

  const confidencePercent = Math.min(100, Math.round(citation.similarityScore * 100));

  return (
    <div
      id={`citation-${citation.index}`}
      className={`border rounded-2xl transition-all duration-200 ${
        isHighlighted
          ? "border-[#006C78] bg-[#DDF5F7]/30 shadow-xs ring-2 ring-[#86DFF0]"
          : "border-[#E7E2DC] bg-white hover:border-[#86DFF0]"
      }`}
    >
      <div className="p-3.5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="flex-shrink-0 w-6 h-6 rounded-lg bg-[#DDF5F7] text-[#006C78] font-bold text-xs flex items-center justify-center border border-[#B8EBF1]">
            {citation.index}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getBadgeStyle(citation.sourceOrganization)}`}>
                {citation.sourceOrganization}
              </span>
              <span className="text-[10px] text-[#777875] font-medium">
                Match: {confidencePercent}%
              </span>
            </div>
            <h4 className="text-xs font-semibold text-[#30302E] truncate" title={citation.documentTitle}>
              {citation.documentTitle}
            </h4>
            <p className="text-[11px] text-[#777875] truncate">
              Section: {citation.sectionTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {citation.sourceUrl && (
            <a
              href={citation.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open external source from ${citation.sourceOrganization}`}
              className="p-1 rounded-lg text-[#777875] hover:text-[#006C78] hover:bg-[#FAF8F5] transition-colors"
              title="Open verified clinical source URL"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            aria-label="Toggle source snippet"
            className="p-1 rounded-lg text-[#777875] hover:text-[#30302E] hover:bg-[#FAF8F5] transition-colors"
          >
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-[#E7E2DC] text-xs text-[#777875] space-y-2 bg-[#FAF8F5] rounded-b-2xl animate-fade-in-glide">
          <div className="flex items-center gap-1 text-[11px] text-[#006C78] font-medium">
            <BookOpen className="w-3 h-3 text-[#006C78]" />
            <span>Retrieved Clinical Source Excerpt:</span>
          </div>
          <p className="font-mono text-[11px] leading-relaxed bg-white p-3 rounded-xl border border-[#E7E2DC] text-[#30302E] whitespace-pre-wrap">
            {citation.snippet}
          </p>
          <div className="flex items-center justify-between text-[10px] text-[#777875] pt-1">
            <span>Category: {citation.category}</span>
            <span className="flex items-center gap-1 text-[#059669] font-medium">
              <CheckCircle2 className="w-3 h-3" /> Grounded In Knowledge Base
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
