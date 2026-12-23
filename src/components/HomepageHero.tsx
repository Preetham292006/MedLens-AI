"use client";

import React from "react";
import Link from "next/link";
import { 
  ArrowRight, 
  UploadCloud, 
  ShieldCheck, 
  Activity, 
  Sparkles, 
  Globe2, 
  Heart, 
  FileText, 
  CheckCircle2, 
  Lock,
  Layers,
  Clock,
  ChevronRight,
  TrendingUp,
  Cpu
} from "lucide-react";

interface HomepageHeroProps {
  onExplore: () => void;
  onUpload: () => void;
  onSelectEcg: () => void;
  onOpenAssistant: () => void;
}

export const HomepageHero: React.FC<HomepageHeroProps> = ({
  onExplore,
  onUpload,
  onSelectEcg,
  onOpenAssistant,
}) => {
  return (
    <div className="space-y-16 md:space-y-24 py-4 md:py-8">
      {/* 1. HERO SECTION: Editorial-style large layout */}
      <section className="relative overflow-hidden rounded-[32px] bg-gradient-to-b from-[#F1EEEA]/80 via-[#F8F5F1] to-white border border-[#E7E2DC] p-8 md:p-14 lg:p-16 shadow-inner-sm">
        {/* Subtle Pastel Cyan & Lavender Radial Mesh Auras */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#86DFF0]/15 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-1/4 w-[400px] h-[400px] bg-[#EDE9FE]/20 rounded-full blur-3xl pointer-events-none -mb-20" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Left Column: Confident Editorial Typography */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E7E2DC] text-xs font-semibold text-[#006C78] shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#006C78]" />
              <span>Next-Generation Healthcare Intelligence</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#30302E] leading-[1.08]">
              Your Health. <br />
              <span className="text-[#006C78]">A Clearer Picture.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#777875] font-normal leading-relaxed max-w-xl">
              Bring your medical reports together, understand your diagnostic findings, and explore your health information with greater clarity.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={onExplore}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-sm font-bold shadow-xs hover:shadow-inner-card transition-all cursor-pointer group"
              >
                <span>Explore MedLens</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                type="button"
                onClick={onUpload}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-white hover:bg-[#F1EEEA] text-[#30302E] border border-[#E7E2DC] text-sm font-semibold transition-colors shadow-2xs cursor-pointer"
              >
                <UploadCloud className="w-4 h-4 text-[#006C78]" />
                <span>Upload Medical Reports</span>
              </button>
            </div>

            {/* Feature reassurance pills */}
            <div className="pt-4 flex flex-wrap items-center gap-4 text-xs text-[#777875]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <span>Zero Hallucinated Ranges</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <span>Multimodal PDF & ECG</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <span>Indian Language Audio</span>
              </div>
            </div>
          </div>

          {/* Right Column: Custom Visual Composition */}
          <div className="lg:col-span-6 relative">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              {/* Main Medical Report Card */}
              <div className="bg-white rounded-[26px] border border-[#E7E2DC] shadow-inner-card p-6 space-y-4 relative z-10">
                {/* Card Header */}
                <div className="flex items-center justify-between pb-3 border-b border-[#E7E2DC]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-[#30302E]">Wellness & Diagnostic Panel</h4>
                      <p className="text-[10px] text-[#777875]">71 Laboratory Parameters Extracted</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-[#065F46] bg-[#E6F7F2] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
                    100% Verified
                  </span>
                </div>

                {/* Sample Observation Rows */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/60 text-xs">
                    <div>
                      <div className="font-semibold text-[#30302E]">Hemoglobin (HGB)</div>
                      <div className="text-[10px] text-[#777875]">Ref: 12.0 - 15.5 g/dL</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-[#30302E]">13.8 g/dL</div>
                      <span className="inline-block text-[10px] font-bold text-[#059669] bg-[#E6F7F2] px-2 py-0.2 rounded-full">
                        NORMAL
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/60 text-xs">
                    <div>
                      <div className="font-semibold text-[#30302E]">Fasting Blood Glucose</div>
                      <div className="text-[10px] text-[#777875]">Ref: 70 - 100 mg/dL</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-[#30302E]">92 mg/dL</div>
                      <span className="inline-block text-[10px] font-bold text-[#059669] bg-[#E6F7F2] px-2 py-0.2 rounded-full">
                        NORMAL
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/60 text-xs">
                    <div>
                      <div className="font-semibold text-[#30302E]">Total Cholesterol</div>
                      <div className="text-[10px] text-[#777875]">Ref: 125 - 200 mg/dL</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-[#DC2626]">214 mg/dL</div>
                      <span className="inline-block text-[10px] font-bold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.2 rounded-full">
                        HIGH ↑
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live ECG Waveform Snippet */}
                <div className="pt-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#777875] mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[#006C78]" />
                      Synchronous 12-Lead Rhythm (Lead II)
                    </span>
                    <span className="text-[#059669] font-mono">72 bpm</span>
                  </div>
                  <div className="h-14 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] p-2 flex items-center overflow-hidden">
                    <svg className="w-full h-full text-[#006C78]" viewBox="0 0 300 40" fill="none">
                      <path
                        d="M0 20 L40 20 L50 20 L55 12 L60 26 L65 4 L72 34 L78 20 L90 20 L105 16 L115 20 L160 20 L170 20 L175 12 L180 26 L185 4 L192 34 L198 20 L210 20 L225 16 L235 20 L300 20"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Floating Floating Accent Badge (Introspection Preview) */}
              <div className="absolute -bottom-6 -left-6 bg-white rounded-2xl border border-[#E7E2DC] shadow-inner-card p-3.5 flex items-center gap-3 z-20 hidden sm:flex animate-fade-in-glide">
                <div className="w-9 h-9 rounded-xl bg-[#E6F7F2] text-[#059669] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#30302E]">5-Tier Provenance Ledger</div>
                  <div className="text-[10px] text-[#777875]">Auditable source page citations</div>
                </div>
              </div>

              {/* Floating Language Badge */}
              <div className="absolute -top-5 -right-5 bg-white rounded-2xl border border-[#E7E2DC] shadow-inner-card p-3 flex items-center gap-2.5 z-20 hidden sm:flex">
                <div className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#4F46E5] flex items-center justify-center">
                  <Globe2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#30302E]">Hindi & Telugu Voice</div>
                  <div className="text-[10px] text-[#777875]">Native speech playback</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. HOW MEDLENS WORKS SECTION: 4-Stage Progressive Flow */}
      <section className="space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#006C78] bg-[#DDF5F7] px-3 py-1 rounded-full">
            Intelligent Architecture
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#30302E] tracking-tight">
            How MedLens Works
          </h2>
          <p className="text-sm text-[#777875] leading-relaxed">
            From raw laboratory documents to plain-language multilingual explanations, MedLens bridges clinical complexity with rigorous medical accuracy.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Step 1 */}
          <div className="bg-white rounded-[24px] border border-[#E7E2DC] p-6 space-y-3 shadow-inner-card hover:border-[#86DFF0] transition-colors">
            <div className="w-12 h-12 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] font-bold text-base">
              01
            </div>
            <h3 className="text-base font-bold text-[#30302E]">Multimodal Ingestion</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Upload multi-page wellness checkups (e.g. Dr Lal PathLabs 22-page reports), 12-lead ECGs, scanned images, or radiology briefs simultaneously.
            </p>
          </div>

          {/* Step 2 */}
          <div className="bg-white rounded-[24px] border border-[#E7E2DC] p-6 space-y-3 shadow-inner-card hover:border-[#86DFF0] transition-colors">
            <div className="w-12 h-12 rounded-[16px] bg-[#EDE9FE] flex items-center justify-center text-[#4F46E5] font-bold text-base">
              02
            </div>
            <h3 className="text-base font-bold text-[#30302E]">Deterministic Range Engine</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Every numerical observation is evaluated strictly against the source laboratory's reference intervals, eliminating artificial external range fabrication.
            </p>
          </div>

          {/* Step 3 */}
          <div className="bg-white rounded-[24px] border border-[#E7E2DC] p-6 space-y-3 shadow-inner-card hover:border-[#86DFF0] transition-colors">
            <div className="w-12 h-12 rounded-[16px] bg-[#E6F7F2] flex items-center justify-center text-[#059669] font-bold text-base">
              03
            </div>
            <h3 className="text-base font-bold text-[#30302E]">Multilingual Translation</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Translate complete clinical summaries into Hindi, Telugu, Tamil, Bengali, Marathi, or Spanish with precise clinical preservation.
            </p>
          </div>

          {/* Step 4 */}
          <div className="bg-white rounded-[24px] border border-[#E7E2DC] p-6 space-y-3 shadow-inner-card hover:border-[#86DFF0] transition-colors">
            <div className="w-12 h-12 rounded-[16px] bg-[#FFF4ED] flex items-center justify-center text-[#B91C1C] font-bold text-base">
              04
            </div>
            <h3 className="text-base font-bold text-[#30302E]">Accessible Speech & RAG</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Listen to your clinical summary with synchronized voice audio queue and converse with the RAG Assistant for grounded answers.
            </p>
          </div>
        </div>
      </section>

      {/* 3. CORE CAPABILITIES (Asymmetrical Editorial Panels) */}
      <section className="space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-3xl font-extrabold text-[#30302E] tracking-tight">
            Designed for Clinical Depth & Clarity
          </h2>
          <p className="text-sm text-[#777875]">
            Engineered for patients and clinicians who need clarity without compromising clinical rigor.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Feature 1: Universal Laboratory & Pathology (Span 7) */}
          <div className="md:col-span-7 bg-white rounded-[28px] border border-[#E7E2DC] p-8 space-y-4 shadow-inner-card">
            <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-[#30302E]">Universal Medical Report Intelligence</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Processes complete multi-page checkup reports across CBC, CMP, Liver Function, Kidney Function, Lipid Profile, Thyroid, Urinalysis, and Vitamins. Distinguishes patient demographics from medical observations with strict source page provenance.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <span className="text-[11px] font-semibold text-[#006C78] bg-[#DDF5F7] px-3 py-1 rounded-full">
                71+ Lab Parameters
              </span>
              <span className="text-[11px] font-semibold text-[#059669] bg-[#E6F7F2] px-3 py-1 rounded-full">
                Source Range Isolation
              </span>
              <span className="text-[11px] font-semibold text-[#777875] bg-[#F1EEEA] px-3 py-1 rounded-full">
                Multi-Page PDF Parsing
              </span>
            </div>
          </div>

          {/* Feature 2: 12-Lead ECG Electrophysiology (Span 5) */}
          <div className="md:col-span-5 bg-gradient-to-br from-[#FAF8F5] to-white rounded-[28px] border border-[#E7E2DC] p-8 space-y-4 shadow-inner-card">
            <div className="w-11 h-11 rounded-[16px] bg-[#FFF4ED] flex items-center justify-center text-[#B91C1C]">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-[#30302E]">12-Lead ECG Analysis</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Extracts heart rate, PR interval, QRS duration, QT/QTc, P/QRS/T axes, rhythm morphology, and device interpretations, alongside visual waveform calibration.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onSelectEcg}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006C78] hover:text-[#075B68]"
              >
                <span>View ECG Analysis Module</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Feature 3: Patient-Friendly & Detailed Modes (Span 5) */}
          <div className="md:col-span-5 bg-gradient-to-br from-white to-[#F1EEEA]/50 rounded-[28px] border border-[#E7E2DC] p-8 space-y-4 shadow-inner-card">
            <div className="w-11 h-11 rounded-[16px] bg-[#EDE9FE] flex items-center justify-center text-[#4F46E5]">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-[#30302E]">Dual Explanation Modes</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Switch effortlessly between Patient-Friendly Mode (everyday language, analogies, actionable next steps) and Detailed Medical Mode (clinical indices, physiological pathways, diagnostic classifications).
            </p>
          </div>

          {/* Feature 4: RAG Conversational Assistant (Span 7) */}
          <div className="md:col-span-7 bg-white rounded-[28px] border border-[#E7E2DC] p-8 space-y-4 shadow-inner-card">
            <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-[#30302E]">RAG-Grounded Clinical Assistant</h3>
            <p className="text-xs text-[#777875] leading-relaxed">
              Explore your medical reports through an interactive, grounded AI conversational partner. Answers cite exact document lines and clinical guidelines without speculative medical claims.
            </p>
            <div className="pt-2">
              <Link
                href="/assistant"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-bold shadow-xs transition-colors"
              >
                <span>Launch AI Assistant</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. RESPONSIBLE AI & PRIVACY SECTION */}
      <section className="bg-[#FAF8F5] rounded-[32px] border border-[#E7E2DC] p-8 md:p-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E2DC] pb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[16px] bg-white border border-[#E7E2DC] flex items-center justify-center text-[#059669]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#30302E]">Privacy, Integrity & Responsible AI</h3>
              <p className="text-xs text-[#777875]">Strict guardrails ensuring ethical medical communication</p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#065F46] bg-[#E6F7F2] border border-[#A7F3D0] px-3 py-1 rounded-full">
            HIPAA-Aligned Architecture
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-[#777875]">
          <div className="space-y-1.5">
            <h4 className="font-bold text-[#30302E] text-sm">Zero Hallucinations</h4>
            <p className="leading-relaxed">
              Reference ranges missing in source documents are never hallucinated from arbitrary external databases.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-bold text-[#30302E] text-sm">Human-in-the-Loop</h4>
            <p className="leading-relaxed">
              Every extracted observation can be audited and edited by clinicians, updating provenance with full audit history.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-bold text-[#30302E] text-sm">Responsible Guidance</h4>
            <p className="leading-relaxed">
              Definitive diagnoses and treatment prescriptions are barred by automated clinical safety filters.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
