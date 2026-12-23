"use client";

import React from "react";
import { Sparkles, Activity, FileText, Heart, ShieldCheck, Apple, Dna } from "lucide-react";

interface SuggestedQuestionsProps {
  onSelectQuestion: (question: string) => void;
}

const SUGGESTED_ITEMS = [
  {
    icon: FileText,
    label: "Explain CBC blood tests.",
    category: "Laboratory Panels",
  },
  {
    icon: Dna,
    label: "What is hemoglobin?",
    category: "Hematology",
  },
  {
    icon: Heart,
    label: "What is an ECG?",
    category: "Cardiovascular",
  },
  {
    icon: Activity,
    label: "What is diabetes?",
    category: "Metabolic Health",
  },
  {
    icon: Apple,
    label: "How can I maintain a healthy diet?",
    category: "Nutrition & Deficiencies",
  },
  {
    icon: ShieldCheck,
    label: "What is the difference between HDL and LDL?",
    category: "Lipidology",
  },
];

export const SuggestedQuestions: React.FC<SuggestedQuestionsProps> = ({ onSelectQuestion }) => {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-8 animate-fade-in-glide">
      {/* Assistant Identity & Welcome Message */}
      <div className="space-y-3">
        <div className="w-16 h-16 mx-auto rounded-[20px] bg-[#006C78] flex items-center justify-center text-white shadow-inner-card">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="10" cy="10" r="6" stroke="#86DFF0" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="14" cy="14" r="6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
            <path d="M12 7V17M7 12H17" stroke="white" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#30302E]">
          Hello! I&apos;m MedLens AI.
        </h1>
        <p className="max-w-xl mx-auto text-sm text-[#777875] leading-relaxed">
          I can help you understand medical terminology, laboratory tests, health conditions, nutrition, and diagnostic records using verified clinical guidelines.
        </p>
      </div>

      {/* Suggested Medical Questions Grid */}
      <div className="space-y-3.5">
        <p className="text-xs font-semibold text-[#777875] uppercase tracking-wider">
          Suggested Inquiries
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-left">
          {SUGGESTED_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectQuestion(item.label)}
                className="group p-4 rounded-2xl border border-[#E7E2DC] bg-white hover:border-[#86DFF0] hover:bg-[#FAF8F5] shadow-2xs hover:shadow-inner-card transition-all flex flex-col justify-between gap-2.5 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-[#86DFF0]"
              >
                <div className="flex items-center gap-2 text-[#777875] group-hover:text-[#006C78] transition-colors">
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">{item.category}</span>
                </div>
                <span className="text-xs font-semibold text-[#30302E] group-hover:text-[#006C78] transition-colors">
                  &ldquo;{item.label}&rdquo;
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Verification & Responsible AI Note */}
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white text-[#777875] text-xs border border-[#E7E2DC] shadow-2xs">
        <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
        <span>Grounded in CDC, WHO, NIH & NHS medical guidelines &bull; Non-diagnostic education</span>
      </div>
    </div>
  );
};
