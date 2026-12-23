import React from "react";
import { LabResult } from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { FileText, Eye, CheckCircle2, SplitSquareVertical } from "lucide-react";

interface SideBySideViewerProps {
  sourceText?: string;
  sourceFileName?: string;
  results: LabResult[];
  isOpen: boolean;
  onToggle: () => void;
}

export const SideBySideViewer: React.FC<SideBySideViewerProps> = ({
  sourceText,
  sourceFileName,
  results,
  isOpen,
  onToggle,
}) => {
  if (!isOpen) {
    return (
      <div className="flex justify-end mb-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Open side-by-side source comparison view"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E7E2DC] bg-white text-[#30302E] text-xs font-semibold hover:bg-[#FAF8F5] transition-colors shadow-2xs"
        >
          <SplitSquareVertical className="w-3.5 h-3.5 text-[#006C78]" aria-hidden="true" />
          <span>Toggle Side-by-Side Source View</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 bg-white rounded-[24px] border border-[#E7E2DC] shadow-inner-card overflow-hidden transition-all">
      {/* View Header */}
      <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#E7E2DC] flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-xs font-bold text-[#30302E]">
          <Eye className="w-4 h-4 text-[#006C78]" aria-hidden="true" />
          <span>Side-by-Side Source Document vs Structured Observations</span>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="text-xs font-semibold text-[#777875] hover:text-[#30302E] px-3 py-1 bg-white border border-[#E7E2DC] rounded-full transition-colors"
        >
          Close Split View
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E7E2DC]">
        {/* Left Side: Source Report Document (Clean warm grey/ivory stream) */}
        <div className="p-5 bg-[#FAF8F5] text-[#30302E] font-mono text-xs overflow-y-auto max-h-96">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E7E2DC] text-[#777875]">
            <span className="font-semibold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#006C78]" />
              Source: {sourceFileName || "Uploaded Medical Document"}
            </span>
            <span className="text-[10px] bg-white text-[#777875] border border-[#E7E2DC] px-2 py-0.5 rounded-full font-semibold">
              Raw Source Text
            </span>
          </div>
          <pre className="whitespace-pre-wrap leading-relaxed text-[#30302E] font-mono text-[11px]">
            {sourceText || "// No raw text stream available for this upload. Using multimodal scan interpretation."}
          </pre>
        </div>

        {/* Right Side: Structured Extraction Cards */}
        <div className="p-5 bg-white overflow-y-auto max-h-96 space-y-2.5">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E7E2DC] text-xs font-bold text-[#30302E]">
            <span>Structured Extraction Matrix ({results.length} items)</span>
            <span className="text-[10px] bg-[#DDF5F7] text-[#006C78] px-2.5 py-0.5 rounded-full font-semibold">
              Zero External Ranges
            </span>
          </div>

          {results.map((r) => (
            <div
              key={r.id}
              className="p-3 bg-[#FAF8F5] rounded-xl border border-[#E7E2DC] text-xs flex items-center justify-between gap-3 shadow-2xs hover:border-[#86DFF0] transition-colors"
            >
              <div>
                <div className="font-bold text-[#30302E] flex items-center gap-1.5">
                  <span>{r.testName}</span>
                  {r.isVerified && <CheckCircle2 className="w-3 h-3 text-[#059669] inline" />}
                </div>
                <div className="text-[#777875] text-[11px]">
                  Ref: {r.referenceRange || <span className="text-[#D97706] font-medium">Not provided</span>}
                </div>
              </div>

              <div className="text-right flex flex-col items-end gap-1">
                <span className="font-mono font-bold text-[#30302E]">
                  {r.value} <span className="text-[10px] text-[#777875] font-normal">{r.unit}</span>
                </span>
                <ProvenanceBadge tier={r.provenance} interactive={false} size="sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
