import React from "react";
import { AlertCircle, ShieldCheck } from "lucide-react";

export const DisclaimerBanner: React.FC = () => {
  return (
    <aside
      aria-label="Clinical Safety and Synthetic Data Notice"
      className="bg-[#FFF4ED] border-b border-[#FFE0D0] text-[#4A3528] px-4 py-2 text-xs font-medium no-print transition-colors"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#D97706] flex-shrink-0" aria-hidden="true" />
          <span className="leading-relaxed">
            <strong className="font-semibold text-[#30302E]">Clinical Information Notice:</strong> MedLens organizes diagnostic records for informational and synthetic evaluation. It does <em>not</em> provide medical diagnosis or replace licensed clinical evaluation.
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#4A3528] font-medium bg-white/80 px-2.5 py-0.5 rounded-full border border-[#F0CDBA] shadow-xs flex-shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
          <span>Synthetic Patient Mode</span>
        </div>
      </div>
    </aside>
  );
};
