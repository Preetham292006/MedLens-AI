import React from "react";
import Link from "next/link";
import { Sparkles, Printer, RotateCcw, UploadCloud, ChevronRight } from "lucide-react";

export type NavView = "overview" | "workspace" | "introspection";

interface HeaderProps {
  activeView?: NavView;
  onViewChange?: (view: NavView) => void;
  activePatientName?: string;
  onPrint?: () => void;
  onReset?: () => void;
  onReplayIntro?: () => void;
  onUploadClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView = "workspace",
  onViewChange,
  activePatientName,
  onPrint,
  onReset,
  onReplayIntro,
  onUploadClick,
}) => {
  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-[#E7E2DC] sticky top-0 z-30 no-print transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4">
        {/* Left: MedLens Logo & Wordmark */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onReplayIntro}
            title="MedLens — AI-Powered Clinical Information Intelligence Platform"
            className="group flex items-center gap-3 text-left focus:outline-none"
          >
            {/* Custom MedLens Brand Icon: Geometric Concentric Precision Lenses */}
            <div className="w-10 h-10 rounded-[14px] bg-[#006C78] flex items-center justify-center text-white shadow-xs group-hover:bg-[#075B68] transition-colors">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-white">
                <circle cx="10" cy="10" r="6" stroke="#86DFF0" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="14" cy="14" r="6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
                <path d="M12 7V17M7 12H17" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-[#30302E]">
                  Med<span className="text-[#006C78]">Lens</span>
                </span>
                <span className="text-[10px] font-semibold text-[#006C78] bg-[#DDF5F7] px-2 py-0.5 rounded-full">
                  Clinical Intelligence
                </span>
              </div>
              <p className="text-[11px] text-[#777875] font-normal hidden md:block">
                Multimodal Diagnostic Records & Multilingual Intelligence
              </p>
            </div>
          </button>
        </div>

        {/* Center: Innerloops-style Minimal Navigation */}
        <nav className="hidden md:flex items-center gap-1 bg-[#F1EEEA] p-1 rounded-full border border-[#E7E2DC]" aria-label="Main Navigation">
          <button
            type="button"
            onClick={() => onViewChange?.("overview")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeView === "overview"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => onViewChange?.("workspace")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeView === "workspace"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            Clinical Workspace
          </button>
          <button
            type="button"
            onClick={() => onViewChange?.("introspection")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeView === "introspection"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            Health Introspection
          </button>
          <Link
            href="/assistant"
            className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#777875] hover:text-[#006C78] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#006C78]" />
            <span>AI Assistant</span>
          </Link>
        </nav>

        {/* Right: Record Status & Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {activePatientName && (
            <div className="hidden lg:flex items-center gap-2 px-3 py-1 bg-[#F8F5F1] border border-[#E7E2DC] rounded-full">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <div className="flex flex-col text-left">
                <span className="text-[9px] uppercase font-semibold text-[#777875] tracking-wide">Patient</span>
                <span className="text-xs font-semibold text-[#30302E] max-w-[120px] truncate">{activePatientName}</span>
              </div>
            </div>
          )}

          {onUploadClick && (
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload Reports</span>
            </button>
          )}

          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              aria-label="Export Clinical Brief to Print or PDF"
              title="Export Publication-Grade Medical Report"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E7E2DC] bg-white hover:bg-[#F1EEEA] text-[#30302E] text-xs font-medium transition-colors shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5 text-[#777875]" aria-hidden="true" />
              <span className="hidden sm:inline">Export Brief</span>
            </button>
          )}

          {onReset && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Clear or Reset Dashboard"
              title="Reset workspace to clean slate"
              className="p-1.5 text-[#777875] hover:text-[#DC2626] hover:bg-[#F1EEEA] rounded-full transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
