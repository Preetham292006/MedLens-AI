import React from "react";
import { LabResult } from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { X, FileText, Calendar, ShieldCheck, History, Info } from "lucide-react";

interface ProvenanceDrawerProps {
  item: LabResult | null;
  onClose: () => void;
}

export const ProvenanceDrawer: React.FC<ProvenanceDrawerProps> = ({ item, onClose }) => {
  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="provenance-title"
      className="fixed inset-0 z-50 overflow-hidden bg-[#30302E]/30 backdrop-blur-xs flex justify-end animate-fade-in-glide"
    >
      <div className="w-full max-w-md bg-[#F8F5F1] h-full shadow-inner-modal border-l border-[#E7E2DC] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E7E2DC] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="provenance-title" className="text-base font-bold text-[#30302E] tracking-tight">
                Source & Provenance Inspector
              </h2>
              <p className="text-xs text-[#777875]">Auditable 5-tier extraction origin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close provenance inspector"
            className="p-1.5 rounded-full text-[#777875] hover:text-[#30302E] hover:bg-[#F1EEEA] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Test Item Overview */}
          <div className="bg-white p-5 rounded-[20px] border border-[#E7E2DC] shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#777875] uppercase">{item.panelCategory}</span>
              <ProvenanceBadge tier={item.provenance} interactive={false} />
            </div>
            <div className="text-base font-bold text-[#30302E]">{item.testName}</div>
            <div className="text-2xl font-bold font-mono text-[#30302E]">
              {item.value} <span className="text-xs font-normal text-[#777875]">{item.unit}</span>
            </div>
          </div>

          {/* Provenance Metadata Details */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#777875]">Extraction Audit Details</h3>

            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E7E2DC] bg-white shadow-2xs">
              <FileText className="w-4 h-4 text-[#006C78] mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-[10px] text-[#777875] font-medium">Source Document</div>
                <div className="font-semibold text-[#30302E] break-all">{item.sourceReportName}</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E7E2DC] bg-white shadow-2xs">
              <Calendar className="w-4 h-4 text-[#006C78] mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-[10px] text-[#777875] font-medium">Collection / Report Date</div>
                <div className="font-semibold text-[#30302E]">{item.date}</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E7E2DC] bg-white shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-[#059669] mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-[10px] text-[#777875] font-medium">Extraction Confidence</div>
                <div className="font-semibold text-[#059669]">{(item.confidence * 100).toFixed(0)}% (Deterministic Engine)</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E7E2DC] bg-white shadow-2xs">
              <Info className="w-4 h-4 text-[#006C78] mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-[10px] text-[#777875] font-medium">Reference Range Origin</div>
                <div className="font-semibold text-[#30302E]">
                  {item.referenceRange ? (
                    <span>
                      {item.referenceRange} <span className="text-[#777875] font-normal">(Printed on source report)</span>
                    </span>
                  ) : (
                    <span className="text-[#D97706] font-medium">
                      Omitted in source report (Zero external range fabrication)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {item.observation && (
              <div className="p-3.5 rounded-xl border border-[#E7E2DC] bg-white shadow-2xs">
                <div className="text-[10px] text-[#777875] font-medium">Clinical Remark</div>
                <div className="text-xs text-[#30302E] mt-1">{item.observation}</div>
              </div>
            )}
          </div>

          {/* Human Verification Audit Trail */}
          {item.auditTrail && item.auditTrail.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#777875]">
                <History className="w-3.5 h-3.5 text-[#006C78]" />
                <span>Verification Audit Trail</span>
              </div>
              <div className="space-y-2">
                {item.auditTrail.map((record, idx) => (
                  <div key={idx} className="p-3 bg-white rounded-xl border border-[#E7E2DC] shadow-2xs text-[11px] space-y-1">
                    <div className="flex items-center justify-between text-[#777875]">
                      <span className="font-semibold text-[#30302E]">Field: {record.field}</span>
                      <span>{new Date(record.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[#777875]">
                      Changed: <del className="text-[#DC2626]">{record.originalValue}</del> → <strong className="text-[#059669]">{record.newValue}</strong>
                    </div>
                    <div className="text-[10px] text-[#777875]">Verified by: {record.verifiedBy}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
