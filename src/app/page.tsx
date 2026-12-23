"use client";

import React, { useState, useRef, useEffect } from "react";
import { PatientIntake, LabResult, PatientSummary, ECGAnalysis, RadiologyFinding, DocumentProcessItem } from "@/lib/types";
import { BLANK_PATIENT } from "@/lib/mockData";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { Header, NavView } from "@/components/Header";
import { IntroSplash } from "@/components/IntroSplash";
import { PatientIntakeForm } from "@/components/PatientIntakeForm";
import { ReportUploader } from "@/components/ReportUploader";
import { ResultsTable } from "@/components/ResultsTable";
import { PatientSummaryCard } from "@/components/PatientSummaryCard";
import { VerificationModal } from "@/components/VerificationModal";
import { ProvenanceDrawer } from "@/components/ProvenanceDrawer";
import { SideBySideViewer } from "@/components/SideBySideViewer";
import { ECGViewerCard } from "@/components/ecg/ECGViewerCard";
import { ComprehensiveReportModal } from "@/components/ComprehensiveReportModal";
import { HomepageHero } from "@/components/HomepageHero";
import { HealthOverview } from "@/components/HealthOverview";
import { AlertCircle, X, ArrowUpRight } from "lucide-react";
import Link from "next/link";

export type SummaryStatus = "IDLE" | "GENERATING" | "COMPLETED" | "PARTIALLY_COMPLETED" | "FAILED";

export default function MedLensDashboard() {
  // 0. Dynamic Launch Animation State (Plays on initial site open)
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  // Active View: "overview" (Hero & Features) | "workspace" (Clinical Tools) | "introspection" (Health Portfolio)
  const [activeView, setActiveView] = useState<NavView>("workspace");

  // 1. Patient Intake State (Blank clean initial state)
  const [patient, setPatient] = useState<PatientIntake>(BLANK_PATIENT);

  // 2. Structured Lab Results & Multi-Report State
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [ecgAnalysis, setEcgAnalysis] = useState<ECGAnalysis | undefined>(undefined);
  const [radiologyFinding, setRadiologyFinding] = useState<RadiologyFinding | undefined>(undefined);
  const [processedDocuments, setProcessedDocuments] = useState<DocumentProcessItem[]>([]);
  const [sourceReportText, setSourceReportText] = useState<string>("");
  const [sourceReportName, setSourceReportName] = useState<string>("");

  // 3. AI Patient Summary State
  const [summary, setSummary] = useState<PatientSummary | undefined>(undefined);
  const [summaryStatus, setSummaryStatus] = useState<SummaryStatus>("IDLE");
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // 4. Loading & Error States
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  // 4b. Demo / Fallback Mode Status (auto-detected from /api/health or API fallback flags)
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // 5. Active Request Guards to prevent race conditions & hanging requests
  const summarizeAbortControllerRef = useRef<AbortController | null>(null);
  const currentRequestIdRef = useRef<number>(0);

  // Check AI backend availability & cleanup pending background requests on unmount
  useEffect(() => {
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.aiConfigured === false) {
          setIsDemoMode(true);
        }
      })
      .catch(() => {});

    return () => {
      summarizeAbortControllerRef.current?.abort();
    };
  }, []);

  // 5. Modal & Drawer States
  const [editingItem, setEditingItem] = useState<LabResult | null>(null);
  const [inspectingItem, setInspectingItem] = useState<LabResult | null>(null);
  const [isSideBySideOpen, setIsSideBySideOpen] = useState<boolean>(false);
  const [isComprehensiveReportOpen, setIsComprehensiveReportOpen] = useState<boolean>(false);

  // Handle Medical Report Ingestion (Single or Multi-Document)
  const handleExtract = async (payload: { file?: File; text?: string; fileName?: string; files?: File[] }) => {
    setIsExtracting(true);
    setExtractError(null);
    setSummary(undefined);

    try {
      let res;
      if (payload.files && payload.files.length > 0) {
        const formData = new FormData();
        for (const file of payload.files) {
          formData.append("files", file);
        }
        setSourceReportName(payload.files.map(f => f.name).join(", "));
        res = await fetch("/api/extract", {
          method: "POST",
          body: formData,
        });
      } else if (payload.file) {
        const formData = new FormData();
        formData.append("file", payload.file);
        setSourceReportName(payload.file.name);

        if (payload.file.name.toLowerCase().endsWith(".txt") || payload.file.type === "text/plain") {
          try {
            const fileText = await payload.file.text();
            setSourceReportText(fileText);
          } catch {}
        }

        res = await fetch("/api/extract", {
          method: "POST",
          body: formData,
        });
      } else if (payload.text) {
        setSourceReportText(payload.text);
        setSourceReportName(payload.fileName || "Uploaded_Document.txt");
        res = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: payload.text,
            fileName: payload.fileName,
          }),
        });
      } else {
        throw new Error("No file or text payload provided.");
      }

      if (!res.ok) {
        let errorMsg = "Failed to process medical report.";
        try {
          const errData = await res.json();
          errorMsg = errData.error || errorMsg;
        } catch {
          const rawText = await res.text().catch(() => "");
          if (res.status === 413 || rawText.toLowerCase().includes("request entity too large")) {
            errorMsg = "File size exceeds serverless payload limit. Please upload smaller documents or use the 'Paste Text' tab.";
          } else if (res.status === 504) {
            errorMsg = "Extraction timed out. Please try a smaller document or paste the relevant laboratory section.";
          } else {
            errorMsg = rawText ? `Server returned: ${rawText.slice(0, 150)}` : `Server returned error (${res.status})`;
          }
        }
        throw new Error(errorMsg);
      }

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error("Unable to parse server response. Please verify document formatting or try pasting text.");
      }

      const extracted: LabResult[] = data.observations || data.results || [];
      if (data.isMockFallback) {
        setIsDemoMode(true);
      }
      const ecg: ECGAnalysis | undefined = data.ecgAnalysis || undefined;
      const rad: RadiologyFinding | undefined = data.radiologyFinding || undefined;
      const docs: DocumentProcessItem[] = data.documents || [];
      const extPatient = data.extractedPatient;

      setLabResults(extracted);
      setEcgAnalysis(ecg);
      setRadiologyFinding(rad);
      setProcessedDocuments(docs);

      let effectivePatient = patient;
      if (extPatient) {
        const newName = extPatient.patientName || patient.fullName;
        const newAge = typeof extPatient.age === "number" ? extPatient.age : (parseInt(String(extPatient.age), 10) || patient.age);
        const newSex = (extPatient.gender === "Female" || extPatient.gender === "Male") ? extPatient.gender : patient.sex;
        effectivePatient = {
          ...patient,
          fullName: newName || "Patient",
          age: newAge || 35,
          sex: newSex || "Male",
        };
        setPatient(effectivePatient);
      }

      if (payload.text) {
        setSourceReportText(payload.text);
      }

      // Automatically synthesize clinical patient summary upon successful extraction
      if (extracted.length > 0 || ecg || rad) {
        generateSummaryInternal(effectivePatient, extracted, ecg, rad, docs);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to extract medical document.";
      console.error("[Dashboard] Extraction error:", message);
      setExtractError(message);
    } finally {
      setIsExtracting(false);
    }
  };

  // Helper to generate clinical summary across all modalities
  const generateSummaryInternal = async (
    currentPatient: PatientIntake, 
    results: LabResult[],
    ecg?: ECGAnalysis,
    rad?: RadiologyFinding,
    docs?: DocumentProcessItem[],
    explanationMode: "PATIENT_FRIENDLY" | "DETAILED_MEDICAL" = "PATIENT_FRIENDLY"
  ) => {
    if (results.length === 0 && !ecg && !rad) return;

    if (summarizeAbortControllerRef.current) {
      summarizeAbortControllerRef.current.abort();
    }

    const controller = new AbortController();
    summarizeAbortControllerRef.current = controller;
    const requestId = ++currentRequestIdRef.current;

    setIsSummarizing(true);
    setSummaryStatus("GENERATING");
    setSummaryError(null);

    const timeoutId = setTimeout(() => {
      if (currentRequestIdRef.current === requestId) {
        controller.abort("Request timed out after 15 seconds.");
      }
    }, 15000);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          patient: currentPatient,
          labResults: results,
          ecgAnalysis: ecg || ecgAnalysis,
          radiologyFindings: rad || radiologyFinding,
          documents: docs || processedDocuments,
          explanationMode,
        }),
      });

      if (currentRequestIdRef.current !== requestId) return;

      if (!res.ok) {
        let errorMsg = "Unable to generate the clinical summary. Please check the connection and try again.";
        try {
          const errData = await res.json();
          errorMsg = errData.error || errorMsg;
        } catch {
          const rawText = await res.text().catch(() => "");
          errorMsg = rawText || `Server returned error (${res.status})`;
        }
        throw new Error(errorMsg);
      }

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error("Unable to parse server summary response.");
      }

      if (currentRequestIdRef.current !== requestId) return;

      if (data.summary) {
        setSummary(data.summary);
        const hasFailedDocs = (docs || processedDocuments).some(
          (d) => d.status === "FAILED" || d.status === "NEEDS_MANUAL_REVIEW"
        );
        setSummaryStatus(hasFailedDocs || data.status === "PARTIALLY_COMPLETED" ? "PARTIALLY_COMPLETED" : "COMPLETED");
        setSummaryError(null);
      } else {
        throw new Error("Summary payload missing from server response.");
      }
    } catch (err: unknown) {
      if (currentRequestIdRef.current !== requestId) return;

      const isAbort = err instanceof Error && (err.name === "AbortError" || err.message.includes("aborted") || err.message.includes("timed out"));
      const message = isAbort
        ? "Summary generation timed out. Please click Retry."
        : err instanceof Error ? err.message : "Unable to generate the clinical summary. Please check the connection and try again.";

      console.error("[Dashboard] Summary error:", message);
      setSummaryError(message);
      setSummaryStatus("FAILED");
    } finally {
      clearTimeout(timeoutId);
      if (currentRequestIdRef.current === requestId) {
        setIsExtracting(false);
        setIsSummarizing(false);
      }
    }
  };

  const handleGenerateSummary = async (mode?: "PATIENT_FRIENDLY" | "DETAILED_MEDICAL") => {
    await generateSummaryInternal(patient, labResults, ecgAnalysis, radiologyFinding, processedDocuments, mode || "PATIENT_FRIENDLY");
  };

  const handleSaveVerifiedItem = (updatedItem: LabResult) => {
    setLabResults((prev) => {
      const updated = prev.map((item) => (item.id === updatedItem.id ? updatedItem : item));
      generateSummaryInternal(patient, updated, ecgAnalysis, radiologyFinding, processedDocuments);
      return updated;
    });
  };

  const handlePrint = () => {
    setIsComprehensiveReportOpen(true);
  };

  const handleReset = () => {
    if (confirm("Reset clinical workspace to clean state?")) {
      summarizeAbortControllerRef.current?.abort();
      setPatient(BLANK_PATIENT);
      setLabResults([]);
      setEcgAnalysis(undefined);
      setRadiologyFinding(undefined);
      setProcessedDocuments([]);
      setSummary(undefined);
      setSummaryStatus("IDLE");
      setSummaryError(null);
      setSourceReportText("");
      setSourceReportName("");
    }
  };

  const handleUploadNavClick = () => {
    setActiveView("workspace");
    setTimeout(() => {
      const el = document.getElementById("section-upload");
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5F1] text-[#30302E] relative overflow-x-hidden selection:bg-[#006C78] selection:text-white">
      {/* 0. Warm Minimal Intro Splash */}
      {showIntro && (
        <IntroSplash
          onTransitionStart={() => setHasEntered(true)}
          onComplete={() => {
            setShowIntro(false);
            setHasEntered(true);
          }}
        />
      )}

      {/* Main App Container with Smooth Entrance */}
      <div
        className={`flex-1 flex flex-col transition-all duration-500 ease-out ${
          !hasEntered && showIntro
            ? "opacity-0 scale-[0.99] pointer-events-none"
            : "opacity-100 scale-100"
        }`}
      >
        {/* 1. Clinical Safety Disclaimer Header */}
        <DisclaimerBanner />

        {/* 2. Main Navigation Header */}
        <Header
          activeView={activeView}
          onViewChange={setActiveView}
          activePatientName={patient.fullName}
          onPrint={handlePrint}
          onReset={handleReset}
          onReplayIntro={() => {
            setHasEntered(false);
            setShowIntro(true);
          }}
          onUploadClick={handleUploadNavClick}
        />

        {/* Main Workspace Body */}
        <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {/* Subtle Demo Mode Indicator when API key is not configured */}
          {isDemoMode && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#FFF9F2] border border-[#F0CDBA] text-xs text-[#6B4A31] shadow-2xs no-print">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-[#D97706] flex-shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-[#30302E]">Demo Mode</strong> — Connect your API key/backend locally for live AI inference
                </span>
              </div>
              <span className="hidden sm:inline text-[11px] font-medium text-[#777875]">
                Deterministic Clinical Engine Active
              </span>
            </div>
          )}

          {/* Document Ingestion Error Notification */}
          {extractError && (
            <div
              role="alert"
              className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center justify-between text-xs text-[#991B1B] shadow-2xs animate-fade-in-glide"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#DC2626] flex-shrink-0" />
                <span>
                  <strong>Document Ingestion Notice:</strong> {extractError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExtractError(null)}
                aria-label="Dismiss error notice"
                className="p-1 rounded-md text-[#991B1B] hover:bg-[#FECACA] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* VIEW 1: OVERVIEW / EDITORIAL WELCOME SCREEN */}
          {activeView === "overview" && (
            <HomepageHero
              onExplore={() => {
                setActiveView("workspace");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onUpload={handleUploadNavClick}
              onSelectEcg={() => {
                setActiveView("workspace");
                setTimeout(() => {
                  const el = document.getElementById("section-ecg");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }, 100);
              }}
              onOpenAssistant={() => {}}
            />
          )}

          {/* VIEW 2: CLINICAL WORKSPACE */}
          {activeView === "workspace" && (
            <div className="space-y-8">
              {/* Workspace Welcome Banner */}
              <div className="rounded-[24px] bg-gradient-to-r from-white to-[#F1EEEA]/60 border border-[#E7E2DC] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-inner-card">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#30302E] tracking-tight">
                    Welcome back.
                  </h1>
                  <p className="text-xs text-[#777875] mt-1">
                    Your health information, thoughtfully organized across multimodal laboratory and diagnostic reports.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveView("introspection")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E7E2DC] text-xs font-semibold text-[#006C78] hover:bg-[#FAF8F5] transition-colors shadow-2xs"
                  >
                    <span>Health Introspection</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <Link
                    href="/assistant"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <span>Ask AI Assistant</span>
                  </Link>
                </div>
              </div>

              {/* Step 1: Patient Information Intake */}
              <section aria-labelledby="section-intake">
                <PatientIntakeForm patient={patient} onChange={setPatient} />
              </section>

              {/* Step 2: Medical Report Ingestion */}
              <section aria-labelledby="section-upload">
                <ReportUploader
                  onExtract={handleExtract}
                  isLoading={isExtracting}
                  hasResults={labResults.length > 0 || !!ecgAnalysis}
                  resultCount={labResults.length}
                  processedDocuments={processedDocuments}
                />
              </section>

              {/* ECG Analysis Dashboard (Dedicated 12-Lead Electrophysiology) */}
              {ecgAnalysis && (
                <section id="section-ecg" aria-labelledby="section-ecg" className="space-y-3">
                  <ECGViewerCard ecg={ecgAnalysis} />
                </section>
              )}

              {/* Step 3: Structured Medical Record Matrix */}
              {labResults.length > 0 && (
                <section id="section-results" aria-labelledby="section-results" className="space-y-3">
                  {/* Optional Side-by-Side Source Split Viewer */}
                  <SideBySideViewer
                    sourceText={sourceReportText}
                    sourceFileName={sourceReportName}
                    results={labResults}
                    isOpen={isSideBySideOpen}
                    onToggle={() => setIsSideBySideOpen(!isSideBySideOpen)}
                  />

                  <ResultsTable
                    results={labResults}
                    onEditItem={(item) => setEditingItem(item)}
                    onInspectItem={(item) => setInspectingItem(item)}
                    processedDocuments={processedDocuments}
                    onExportPDF={() => setIsComprehensiveReportOpen(true)}
                  />
                </section>
              )}

              {/* Step 4: Safe Multilingual Patient Summary */}
              <section aria-labelledby="section-summary">
                <PatientSummaryCard
                  summary={summary}
                  onGenerate={handleGenerateSummary}
                  isLoading={isSummarizing}
                  status={summaryStatus}
                  summaryError={summaryError}
                  onRetry={() => handleGenerateSummary()}
                  hasResults={labResults.length > 0 || !!ecgAnalysis}
                  patient={patient}
                  labResults={labResults}
                  ecgAnalysis={ecgAnalysis || undefined}
                  radiologyFindings={radiologyFinding || undefined}
                />
              </section>
            </div>
          )}

          {/* VIEW 3: HEALTH INTROSPECTION & OVERVIEW */}
          {activeView === "introspection" && (
            <HealthOverview
              patient={patient}
              results={labResults}
              ecgAnalysis={ecgAnalysis}
              radiologyFinding={radiologyFinding}
              processedDocuments={processedDocuments}
              onNavigateToWorkspace={() => setActiveView("workspace")}
              onNavigateToResults={() => {
                setActiveView("workspace");
                setTimeout(() => {
                  const el = document.getElementById("section-results");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }, 100);
              }}
              onNavigateToEcg={() => {
                setActiveView("workspace");
                setTimeout(() => {
                  const el = document.getElementById("section-ecg");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }, 100);
              }}
            />
          )}
        </main>

        {/* Comprehensive Medical Analysis Report Modal */}
        <ComprehensiveReportModal
          isOpen={isComprehensiveReportOpen}
          onClose={() => setIsComprehensiveReportOpen(false)}
          patient={patient}
          results={labResults}
          ecgAnalysis={ecgAnalysis}
          radiologyFindings={radiologyFinding}
          processedDocuments={processedDocuments}
          summary={summary}
        />

        {/* Human Review & Edit Modal */}
        {editingItem && (
          <VerificationModal
            item={editingItem}
            onClose={() => setEditingItem(null)}
            onSave={handleSaveVerifiedItem}
          />
        )}

        {/* Source & Provenance Inspector Drawer */}
        {inspectingItem && (
          <ProvenanceDrawer
            item={inspectingItem}
            onClose={() => setInspectingItem(null)}
          />
        )}

        {/* Footer */}
        <footer className="mt-auto border-t border-[#E7E2DC] bg-white py-8 text-center text-xs text-[#777875] no-print">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#30302E]">MedLens</span>
              <span>&bull;</span>
              <span>Clinical Information Intelligence Platform</span>
            </div>
            <div className="text-[11px] text-[#777875]">
              Built with Google Gemini &bull; Deterministic Range Engine &bull; Non-diagnostic Informatics Engine
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
