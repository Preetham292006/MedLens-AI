"use client";

import React, { useState } from "react";
import { PatientIntake, LabResult, PatientSummary } from "@/lib/types";
import { BLANK_PATIENT } from "@/lib/mockData";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { Header } from "@/components/Header";
import { IntroSplash } from "@/components/IntroSplash";
import { PatientIntakeForm } from "@/components/PatientIntakeForm";
import { ReportUploader } from "@/components/ReportUploader";
import { ResultsTable } from "@/components/ResultsTable";
import { PatientSummaryCard } from "@/components/PatientSummaryCard";
import { VerificationModal } from "@/components/VerificationModal";
import { ProvenanceDrawer } from "@/components/ProvenanceDrawer";
import { SideBySideViewer } from "@/components/SideBySideViewer";
import { AlertCircle, X } from "lucide-react";

export default function MedLensDashboard() {
  // 0. Dynamic Launch Animation State (Plays on initial site open)
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  // 1. Patient Intake State (Blank clean initial state)
  const [patient, setPatient] = useState<PatientIntake>(BLANK_PATIENT);

  // 2. Structured Lab Results State
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [sourceReportText, setSourceReportText] = useState<string>("");
  const [sourceReportName, setSourceReportName] = useState<string>("");

  // 3. AI Patient Summary State
  const [summary, setSummary] = useState<PatientSummary | undefined>(undefined);

  // 4. Loading & Error States
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  // 5. Modal & Drawer States
  const [editingItem, setEditingItem] = useState<LabResult | null>(null);
  const [inspectingItem, setInspectingItem] = useState<LabResult | null>(null);
  const [isSideBySideOpen, setIsSideBySideOpen] = useState<boolean>(false);

  // Handle Medical Report Ingestion
  const handleExtract = async (payload: { file?: File; text?: string; fileName?: string }) => {
    setIsExtracting(true);
    setExtractError(null);
    setSummary(undefined); // Clear old summary on new report

    try {
      let res;
      if (payload.file) {
        const formData = new FormData();
        formData.append("file", payload.file);
        setSourceReportName(payload.file.name);

        // Pre-populate source text for side-by-side view if uploading text file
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
          if (res.status === 413 || rawText.toLowerCase().includes("request entity too large") || rawText.toLowerCase().includes("request en")) {
            errorMsg = "File size exceeds Vercel's serverless payload limit (max 4.5MB). Please upload a smaller document (or compressed image/PDF), or use the 'Paste Text' tab.";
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
      const extracted = data.results || [];
      setLabResults(extracted);

      // If sample report, pre-populate source text for side-by-side view
      if (payload.text) {
        setSourceReportText(payload.text);
      }

      // Automatically synthesize clinical patient summary upon successful extraction
      if (extracted.length > 0) {
        generateSummaryInternal(patient, extracted);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to extract medical document.";
      console.error("[Dashboard] Extraction error:", message);
      setExtractError(message);
    } finally {
      setIsExtracting(false);
    }
  };

  // Helper to generate clinical summary
  const generateSummaryInternal = async (currentPatient: PatientIntake, results: LabResult[]) => {
    if (results.length === 0) return;
    setIsSummarizing(true);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient: currentPatient,
          labResults: results,
        }),
      });

      if (!res.ok) {
        let errorMsg = "Failed to generate summary.";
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
        throw new Error("Unable to parse summary response.");
      }
      setSummary(data.summary);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Summary generation error.";
      console.error("[Dashboard] Summary error:", message);
    } finally {
      setIsExtracting(false);
      setIsSummarizing(false);
    }
  };

  // Handle Manual Generating / Refreshing Safe Patient Summary
  const handleGenerateSummary = async () => {
    await generateSummaryInternal(patient, labResults);
  };

  // Handle Saving an Edited Lab Result (Human Verification)
  const handleSaveVerifiedItem = (updatedItem: LabResult) => {
    setLabResults((prev) => {
      const updated = prev.map((item) => (item.id === updatedItem.id ? updatedItem : item));
      // Re-generate summary with updated verified data
      generateSummaryInternal(patient, updated);
      return updated;
    });
  };

  // Print/Export Clinical Brief
  const handlePrint = () => {
    window.print();
  };

  // Reset Dashboard
  const handleReset = () => {
    if (confirm("Reset dashboard to clean state?")) {
      setPatient(BLANK_PATIENT);
      setLabResults([]);
      setSummary(undefined);
      setSourceReportText("");
      setSourceReportName("");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100/60 relative overflow-x-hidden">
      {/* 0. Dynamic MEDLENS Launch Animation with Optical Iris Transition */}
      {showIntro && (
        <IntroSplash
          onTransitionStart={() => setHasEntered(true)}
          onComplete={() => {
            setShowIntro(false);
            setHasEntered(true);
          }}
        />
      )}

      {/* Optical Transition Entry Shimmer Ray */}
      {hasEntered && (
        <div
          key="entry-shimmer"
          className="fixed top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-[entryShimmer_2s_ease-out_forwards] pointer-events-none z-40 shadow-[0_0_15px_#38bdf8]"
        />
      )}

      {/* Main App Container with Cinematic Entrance Glide */}
      <div
        className={`flex-1 flex flex-col transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          !hasEntered && showIntro
            ? "opacity-0 scale-[0.985] -translate-y-2 blur-[2px] pointer-events-none"
            : "opacity-100 scale-100 translate-y-0 blur-0"
        }`}
      >
        {/* 1. Clinical Safety Disclaimer Header */}
        <DisclaimerBanner />

        {/* 2. Main Navigation Header */}
        <Header
          activePatientName={patient.fullName}
          onPrint={handlePrint}
          onReset={handleReset}
          onReplayIntro={() => {
            setHasEntered(false);
            setShowIntro(true);
          }}
        />

        {/* Main Clinical Workspace */}
        <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {/* Document Ingestion Error Notification */}
          {extractError && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-between text-xs text-red-800 shadow-2xs animate-in fade-in duration-150"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                <span>
                  <strong>Document Ingestion Notice:</strong> {extractError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExtractError(null)}
                aria-label="Dismiss error notice"
                className="p-1 rounded-md text-red-500 hover:text-red-800 hover:bg-red-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Step 1: Patient Information Intake */}
          <section aria-labelledby="section-intake">
            <PatientIntakeForm patient={patient} onChange={setPatient} />
          </section>

          {/* Step 2: Medical Report Ingestion */}
          <section aria-labelledby="section-upload">
            <ReportUploader
              onExtract={handleExtract}
              isLoading={isExtracting}
              hasResults={labResults.length > 0}
              resultCount={labResults.length}
            />
          </section>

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
              />
            </section>
          )}

          {/* Step 4: Safe Patient Summary */}
          <section aria-labelledby="section-summary">
            <PatientSummaryCard
              summary={summary}
              onGenerate={handleGenerateSummary}
              isLoading={isSummarizing}
              hasResults={labResults.length > 0}
            />
          </section>
        </main>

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
        <footer className="mt-auto border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500 no-print">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>MedLens Clinical Intelligence &bull; Built with Google Gemini 2.0 Flash & Next.js 15</span>
            <span>Responsible AI &bull; Synthetic Demo Patient Mode &bull; WCAG 2.1 AA Compliant</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
