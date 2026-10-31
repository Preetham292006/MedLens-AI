"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Activity, Shield, Sparkles, ChevronRight, Zap } from "lucide-react";

interface IntroSplashProps {
  onComplete: () => void;
  onTransitionStart?: () => void;
}

const TELEMETRY_STAGES = [
  { progress: 18, label: "Booting MedLens Clinical Core...", sub: "Initializing Deterministic Sandbox" },
  { progress: 45, label: "Mounting Zero-Hallucination Range Engine...", sub: "Strict Source-Only Bounds" },
  { progress: 75, label: "Verifying 5-Tier Provenance Ledger...", sub: "Cryptographic Audit Trail Active" },
  { progress: 92, label: "Connecting Multimodal Diagnostic Neural Link...", sub: "Gemini 2.0 Flash Engine Ready" },
  { progress: 100, label: "System Calibrated • Launching Clinical Workspace", sub: "HIPAA Compliant Synthetic Mode" },
];

export const IntroSplash: React.FC<IntroSplashProps> = ({ onComplete, onTransitionStart }) => {
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [progress, setProgress] = useState(12);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const handleFinish = useCallback(() => {
    if (isFadingOut) return;
    setIsFadingOut(true);
    onTransitionStart?.(); // Notify parent home page to begin its seamless glide entrance
    setTimeout(() => {
      onComplete();
    }, 650); // Synchronize with the 650ms aperture transition
  }, [isFadingOut, onComplete, onTransitionStart]);

  // Stage progression logic
  useEffect(() => {
    const stageTimers = [
      setTimeout(() => { setCurrentStageIndex(1); setProgress(42); }, 380),
      setTimeout(() => { setCurrentStageIndex(2); setProgress(70); }, 880),
      setTimeout(() => { setCurrentStageIndex(3); setProgress(88); }, 1400),
      setTimeout(() => { setCurrentStageIndex(4); setProgress(100); }, 1900),
      setTimeout(() => { handleFinish(); }, 2400),
    ];

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        handleFinish();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      stageTimers.forEach(clearTimeout);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleFinish]);

  const activeStage = TELEMETRY_STAGES[currentStageIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MedLens Launch Experience"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white select-none overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isFadingOut ? "opacity-0 scale-[1.04] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Background Medical Mesh & Radial Glow */}
      <div
        className={`absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-sky-500/18 via-indigo-900/15 to-slate-950 pointer-events-none transition-all duration-700 ease-out ${
          isFadingOut ? "scale-125 opacity-0" : "scale-100 opacity-100"
        }`}
      />
      
      {/* Animated Subtle Grid Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0284c70d_1px,transparent_1px),linear-gradient(to_bottom,#0284c70d_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_at_center,white,transparent_75%)] pointer-events-none" />

      {/* Vertical Scanning Light Ray */}
      {!isFadingOut && (
        <div className="absolute inset-x-0 h-28 bg-gradient-to-b from-transparent via-cyan-400/12 to-transparent -translate-y-full animate-[scan_2.8s_ease-in-out_infinite] pointer-events-none" />
      )}

      {/* Optical Lens Aperture Bloom Transition Flash */}
      <div
        className={`absolute inset-0 bg-radial from-cyan-400/25 via-sky-500/10 to-transparent pointer-events-none transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isFadingOut ? "scale-[2.5] opacity-100" : "scale-75 opacity-0"
        }`}
      />

      {/* Top Right Quick Skip Button */}
      <div className={`absolute top-6 right-6 z-20 transition-opacity duration-300 ${isFadingOut ? "opacity-0" : "opacity-100"}`}>
        <button
          type="button"
          onClick={handleFinish}
          aria-label="Skip intro animation"
          className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-sky-500/60 hover:bg-slate-800 transition focus:outline-none focus:ring-2 focus:ring-sky-400 backdrop-blur-md shadow-lg cursor-pointer"
        >
          <span>Skip</span>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* Main Central Content Area */}
      <div className="relative z-10 flex flex-col items-center max-w-lg px-6 text-center">
        {/* Dynamic HUD Aperture & Medical Icon */}
        <div
          className={`relative mb-8 flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isFadingOut ? "scale-[2.4] opacity-0 blur-xs" : "scale-100 opacity-100"
          }`}
        >
          {/* Outer Pulsing Glow */}
          <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-sky-500/30 to-indigo-500/30 blur-xl animate-pulse" />

          {/* Outer Rotating Telemetry Dash Ring */}
          <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-sky-500/25 border-dashed animate-[spin_16s_linear_infinite] flex items-center justify-center">
            {/* Cardinal Telemetry Nodes */}
            <div className="absolute top-0 w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
            <div className="absolute bottom-0 w-1.5 h-1.5 rounded-full bg-indigo-400" />
            <div className="absolute left-0 w-1.5 h-1.5 rounded-full bg-teal-400" />
            <div className="absolute right-0 w-1.5 h-1.5 rounded-full bg-cyan-400" />
          </div>

          {/* Middle Concentric Ring with Reverse Spin */}
          <div className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-indigo-400/35 animate-[spin_10s_linear_infinite_reverse]" />

          {/* Core Lens Emblem */}
          <div className="absolute w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-gradient-to-tr from-sky-600 via-sky-500 to-indigo-600 p-0.5 shadow-[0_0_35px_rgba(14,165,233,0.55)]">
            <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
              <Activity className="w-8 h-8 text-sky-400 animate-[pulse_1.5s_cubic-bezier(0.4,0,0.6,1)_infinite]" />
            </div>
          </div>
        </div>

        {/* Dynamic Title "MEDLENS" */}
        <div
          className={`space-y-2 mb-6 transition-all duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isFadingOut ? "scale-110 tracking-[0.25em] opacity-0 blur-xs" : "scale-100 opacity-100"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-4xl sm:text-5xl md:text-6xl font-black tracking-wider uppercase">
            <span className="bg-gradient-to-r from-white via-sky-200 to-sky-400 bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(56,189,248,0.45)]">
              MED
            </span>
            <span className="bg-gradient-to-r from-sky-400 via-teal-300 to-indigo-400 bg-clip-text text-transparent drop-shadow-[0_0_25px_rgba(99,102,241,0.55)]">
              LENS
            </span>
          </div>

          {/* Subtitle / Clinical Intelligence */}
          <div className="flex items-center justify-center gap-2">
            <span className="h-px w-6 sm:w-10 bg-gradient-to-r from-transparent to-sky-500" />
            <span className="text-[11px] sm:text-xs font-semibold tracking-[0.28em] text-sky-300/90 uppercase">
              Clinical Information Intelligence
            </span>
            <span className="h-px w-6 sm:w-10 bg-gradient-to-l from-transparent to-sky-500" />
          </div>
        </div>

        {/* System Capabilities Pills */}
        <div
          className={`flex flex-wrap items-center justify-center gap-2 mb-8 text-[11px] text-slate-400 transition-all duration-500 ${
            isFadingOut ? "opacity-0 translate-y-3" : "opacity-100 translate-y-0"
          }`}
        >
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-sky-300">
            <Zap className="w-3 h-3 text-sky-400" />
            Deterministic Range Engine
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-emerald-300">
            <Shield className="w-3 h-3 text-emerald-400" />
            5-Tier Provenance
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-indigo-300">
            <Sparkles className="w-3 h-3 text-indigo-400" />
            Responsible AI
          </span>
        </div>

        {/* Dynamic Telemetry Loading Bar & Live Status */}
        <div
          className={`w-full max-w-sm space-y-2.5 transition-all duration-500 ${
            isFadingOut ? "opacity-0 translate-y-3" : "opacity-100 translate-y-0"
          }`}
        >
          {/* Progress Track */}
          <div className="w-full h-1.5 bg-slate-800/80 rounded-full overflow-hidden p-0.5 border border-slate-700/50">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-teal-400 to-indigo-500 rounded-full transition-all duration-300 ease-out shadow-[0_0_14px_#38bdf8]"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Live Changing Status Text */}
          <div className="flex flex-col items-center justify-center gap-0.5 min-h-[40px]" aria-live="polite">
            <p className="text-xs font-medium text-slate-200 tracking-wide transition-opacity duration-200">
              {activeStage.label}
            </p>
            <p className="text-[10px] text-slate-500 font-mono">
              {activeStage.sub}
            </p>
          </div>
        </div>

        {/* Bottom Hint */}
        <div className={`mt-8 transition-opacity duration-300 ${isFadingOut ? "opacity-0" : "opacity-100"}`}>
          <span className="text-[10px] text-slate-600 font-mono tracking-wider">
            PRESS [ESC] OR CLICK ANYWHERE TO ENTER
          </span>
        </div>
      </div>
    </div>
  );
};
