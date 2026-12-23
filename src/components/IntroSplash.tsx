"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ShieldCheck, ChevronRight } from "lucide-react";

interface IntroSplashProps {
  onComplete: () => void;
  onTransitionStart?: () => void;
}

const STAGES = [
  { progress: 25, title: "Initializing Clinical Knowledge", sub: "Deterministic Reference-Range Engine Ready" },
  { progress: 55, title: "Mounting Multimodal Ingestion Pipeline", sub: "Multi-page PDF, Lab Panels & ECG Waveforms" },
  { progress: 85, title: "Preparing Multilingual Intelligence", sub: "Clinical Summaries, Explanation Modes & Speech Queue" },
  { progress: 100, title: "Welcome to MedLens", sub: "Your Health. A Clearer Picture." },
];

export const IntroSplash: React.FC<IntroSplashProps> = ({ onComplete, onTransitionStart }) => {
  const [stageIndex, setStageIndex] = useState(0);
  const [progress, setProgress] = useState(20);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const handleFinish = useCallback(() => {
    if (isFadingOut) return;
    setIsFadingOut(true);
    onTransitionStart?.();
    setTimeout(() => {
      onComplete();
    }, 550);
  }, [isFadingOut, onComplete, onTransitionStart]);

  useEffect(() => {
    const timers = [
      setTimeout(() => { setStageIndex(1); setProgress(55); }, 350),
      setTimeout(() => { setStageIndex(2); setProgress(85); }, 800),
      setTimeout(() => { setStageIndex(3); setProgress(100); }, 1300),
      setTimeout(() => { handleFinish(); }, 1800),
    ];

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        handleFinish();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleFinish]);

  const activeStage = STAGES[stageIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to MedLens"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F8F5F1] text-[#30302E] select-none transition-all duration-500 ease-out ${
        isFadingOut ? "opacity-0 scale-[0.99] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Warm Ambient Radial Backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#DDF5F7]/60 via-[#F1EEEA]/80 to-[#F8F5F1] pointer-events-none" />

      {/* Main Content Card */}
      <div className="relative z-10 max-w-md w-full mx-auto px-6 text-center space-y-6">
        {/* Brand Icon */}
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-[22px] bg-[#006C78] text-white shadow-inner-card mx-auto">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="10" cy="10" r="6" stroke="#86DFF0" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="14" cy="14" r="6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
            <path d="M12 7V17M7 12H17" stroke="white" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>

        {/* Wordmark and Tagline */}
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#30302E]">
            Med<span className="text-[#006C78]">Lens</span>
          </h1>
          <p className="text-sm text-[#777875] font-normal leading-relaxed">
            AI-Powered Clinical Information Intelligence Platform
          </p>
        </div>

        {/* Progress Bar & Telemetry */}
        <div className="space-y-3 pt-2">
          <div className="w-full bg-[#EAE7E2] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[#006C78] h-full rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex flex-col items-center justify-center space-y-1">
            <span className="text-xs font-semibold text-[#30302E]">{activeStage.title}</span>
            <span className="text-[11px] text-[#777875]">{activeStage.sub}</span>
          </div>
        </div>

        {/* Skip button */}
        <div className="pt-4">
          <button
            type="button"
            onClick={handleFinish}
            className="inline-flex items-center gap-1 text-xs text-[#777875] hover:text-[#006C78] transition-colors font-medium px-3 py-1.5 rounded-full hover:bg-white/80"
          >
            <span>Skip to workspace</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
