"use client";

import React, { useState, useRef } from "react";
import { SAMPLE_REPORTS, SampleReportPreset } from "@/lib/mockData";
import { DocumentProcessItem } from "@/lib/types";
import { 
  UploadCloud, 
  FileText, 
  Sparkles, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  Files, 
  Activity, 
  X, 
  Layers,
  ArrowRight
} from "lucide-react";

interface ReportUploaderProps {
  onExtract: (payload: { file?: File; text?: string; fileName?: string; files?: File[] }) => Promise<void>;
  isLoading: boolean;
  hasResults?: boolean;
  resultCount?: number;
  processedDocuments?: DocumentProcessItem[];
}

export const ReportUploader: React.FC<ReportUploaderProps> = ({
  onExtract,
  isLoading,
  hasResults = false,
  resultCount = 0,
  processedDocuments = [],
}) => {
  const [activeTab, setActiveTab] = useState<"upload" | "paste" | "presets">("upload");
  const [pastedText, setPastedText] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setErrorMessage(null);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const filesArray = Array.from(e.dataTransfer.files);
      await handleMultipleFilesSelected(filesArray);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      await handleMultipleFilesSelected(filesArray);
    }
  };

  const handleMultipleFilesSelected = async (newFiles: File[]) => {
    const allowed = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "image/svg+xml"];
    const validFiles: File[] = [];

    for (const f of newFiles) {
      const lowerName = f.name.toLowerCase();
      if (f.type && !allowed.includes(f.type) && !lowerName.endsWith(".txt") && !lowerName.endsWith(".svg") && !lowerName.endsWith(".pdf")) {
        setErrorMessage(`Unsupported format for "${f.name}". Allowed: PDF, PNG, JPEG, SVG, TXT.`);
        continue;
      }
      if (f.size > 25 * 1024 * 1024) {
        setErrorMessage(`File "${f.name}" exceeds 25MB maximum allowable size.`);
        continue;
      }
      validFiles.push(f);
    }

    if (validFiles.length > 0) {
      setSelectedFiles((prev) => {
        const existingNames = new Set(prev.map(p => `${p.name}-${p.size}`));
        const filteredNew = validFiles.filter(f => !existingNames.has(`${f.name}-${f.size}`));
        return [...prev, ...filteredNew];
      });
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const clearAllFiles = () => {
    setSelectedFiles([]);
    setErrorMessage(null);
  };

  const handleExtractFiles = async () => {
    if (selectedFiles.length === 0) {
      setErrorMessage("Please select at least one medical report file.");
      return;
    }
    setErrorMessage(null);
    await onExtract({
      files: selectedFiles,
      file: selectedFiles[0],
      fileName: selectedFiles.map(f => f.name).join(", "),
    });
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!pastedText.trim()) {
      setErrorMessage("Please enter or paste medical report text.");
      return;
    }
    await onExtract({ text: pastedText.trim(), fileName: "Pasted_Clinical_Document.txt" });
  };

  const handleSelectPreset = async (preset: SampleReportPreset) => {
    setErrorMessage(null);
    await onExtract({
      text: preset.rawReportText,
      fileName: preset.sourceDocumentName,
    });
  };

  // Quick helper to detect document type by name
  const guessTypeBadge = (name: string) => {
    const l = name.toLowerCase();
    if (l.includes("ecg") || l.includes("ekg")) {
      return { label: "Cardiac ECG", color: "bg-[#FFF4ED] text-[#B91C1C] border-[#F0CDBA]", icon: Activity };
    }
    if (l.includes("xray") || l.includes("x-ray") || l.includes("ct_") || l.includes("mri")) {
      return { label: "Radiology Imaging", color: "bg-[#EDE9FE] text-[#4F46E5] border-[#DDD6FE]", icon: FileText };
    }
    if (l.includes("urine")) {
      return { label: "Urinalysis", color: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]", icon: FileText };
    }
    if (l.includes("cbc") || l.includes("blood")) {
      return { label: "Hematology (CBC)", color: "bg-[#DDF5F7] text-[#006C78] border-[#B8EBF1]", icon: FileText };
    }
    if (l.includes("checkup") || l.includes("executive") || l.includes("dummy-9")) {
      return { label: "Multi-Panel Wellness", color: "bg-[#E6F7F2] text-[#059669] border-[#A7F3D0]", icon: Layers };
    }
    return { label: "Medical Report", color: "bg-[#F1EEEA] text-[#30302E] border-[#E7E2DC]", icon: FileText };
  };

  return (
    <div className="bg-white rounded-[24px] border border-[#E7E2DC] shadow-inner-card overflow-hidden transition-all">
      {/* Header with Mode Tabs */}
      <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] flex-shrink-0">
            <UploadCloud className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="section-upload" className="text-base font-bold text-[#30302E] tracking-tight">
              Medical Report Ingestion & Multi-File Processing
            </h2>
            <p className="text-xs text-[#777875] mt-0.5">
              Upload single reports or multiple checkup documents (PDF, ECG waveforms, Blood CBC, LFT, KFT, Urine, Radiology)
            </p>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex p-1 bg-[#F1EEEA] rounded-full text-xs font-semibold border border-[#E7E2DC]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "upload"}
            onClick={() => setActiveTab("upload")}
            className={`px-3.5 py-1.5 rounded-full transition-all ${
              activeTab === "upload"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            File Upload (Multi-Doc)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "paste"}
            onClick={() => setActiveTab("paste")}
            className={`px-3.5 py-1.5 rounded-full transition-all ${
              activeTab === "paste"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            Paste Text
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "presets"}
            onClick={() => setActiveTab("presets")}
            className={`px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 ${
              activeTab === "presets"
                ? "bg-white text-[#006C78] shadow-xs"
                : "text-[#777875] hover:text-[#30302E]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#006C78]" aria-hidden="true" />
            <span>Sample Reports ({SAMPLE_REPORTS.length})</span>
          </button>
        </div>
      </div>

      <div className="p-6 md:p-8">
        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center gap-2.5 text-xs text-[#991B1B]"
          >
            <AlertCircle className="w-4 h-4 text-[#DC2626] flex-shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* TAB 1: MULTI-FILE DRAG & DROP UPLOAD */}
        {activeTab === "upload" && (
          <div className="space-y-5">
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-[22px] p-8 md:p-10 text-center transition-all ${
                dragActive
                  ? "border-[#006C78] bg-[#DDF5F7]/40 scale-[0.99]"
                  : "border-[#E7E2DC] hover:border-[#86DFF0] bg-[#FAF8F5]/60 hover:bg-[#DDF5F7]/20"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.svg"
                onChange={handleFileChange}
                className="hidden"
                id="report-file-input"
              />

              <div className="flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
                <div className="w-16 h-16 rounded-[20px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] shadow-xs">
                  {isLoading ? (
                    <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
                  ) : (
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#006C78" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M14 2V8H20" stroke="#006C78" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M12 18V12" stroke="#86DFF0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M9 15L12 12L15 15" stroke="#86DFF0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="report-file-input"
                    className="cursor-pointer text-sm font-bold text-[#006C78] hover:text-[#075B68] hover:underline"
                  >
                    Click to select medical documents
                  </label>
                  <span className="text-sm text-[#777875]"> or drag and drop files here</span>
                  <p className="text-xs text-[#777875] mt-1.5 leading-relaxed">
                    Upload multiple files simultaneously: PDF pathology reports (e.g. Dr Lal PathLabs 22-page wellness checkups), 12-lead ECGs, CBC, LFT, KFT, Urinalysis, and Radiology
                  </p>
                </div>

                {/* Formats pill tags */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-[#777875] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E2DC]">
                    PDF (Native & Scanned)
                  </span>
                  <span className="text-[10px] font-semibold text-[#777875] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E2DC]">
                    12-Lead ECG PDF / SVG
                  </span>
                  <span className="text-[10px] font-semibold text-[#777875] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E2DC]">
                    JPG / PNG / WEBP
                  </span>
                  <span className="text-[10px] font-semibold text-[#777875] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E2DC]">
                    Clinical TXT
                  </span>
                </div>
              </div>
            </div>

            {/* Selected Files Queue */}
            {selectedFiles.length > 0 && (
              <div className="p-5 bg-[#FAF8F5] border border-[#E7E2DC] rounded-[20px] space-y-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#30302E]">
                  <div className="flex items-center gap-2">
                    <Files className="w-4 h-4 text-[#006C78]" />
                    <span>Upload Package Queue ({selectedFiles.length} {selectedFiles.length === 1 ? "file" : "files"} selected):</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearAllFiles}
                    className="text-[#DC2626] hover:text-red-800 text-[11px] font-medium transition-colors"
                  >
                    Clear All
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedFiles.map((f, idx) => {
                    const badge = guessTypeBadge(f.name);
                    const BadgeIcon = badge.icon;
                    return (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between p-3 bg-white border border-[#E7E2DC] rounded-xl text-xs shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          <span className={`p-1.5 rounded-lg border ${badge.color}`}>
                            <BadgeIcon className="w-4 h-4" />
                          </span>
                          <div className="truncate">
                            <p className="font-semibold text-[#30302E] truncate" title={f.name}>
                              {f.name}
                            </p>
                            <p className="text-[10px] text-[#777875]">
                              {(f.size / 1024).toFixed(1)} KB &bull; {badge.label}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="p-1 text-[#777875] hover:text-[#DC2626] transition-colors rounded-lg hover:bg-[#F1EEEA]"
                          title="Remove file"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Submit Processing Button */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleExtractFiles}
                    disabled={isLoading}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Processing Document Package...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[#86DFF0]" aria-hidden="true" />
                        <span>Analyze All {selectedFiles.length} Medical Reports</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Progress Pipeline Indicator */}
        {isLoading && (
          <div
            aria-live="polite"
            className="mt-5 p-5 bg-[#DDF5F7]/50 border border-[#86DFF0]/50 rounded-[20px] space-y-3 animate-fade-in-glide"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#006C78]">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#006C78]" aria-hidden="true" />
                <span>Multimodal Processing Engine Active</span>
              </div>
              <span className="text-[11px] text-[#075B68]">Stage 2 of 4</span>
            </div>

            {/* Stages pill trail */}
            <div className="grid grid-cols-4 gap-2 pt-1 text-center text-[10px] font-semibold">
              <div className="py-1 px-2 rounded-lg bg-[#006C78] text-white">1. Uploaded</div>
              <div className="py-1 px-2 rounded-lg bg-[#006C78] text-white animate-pulse">2. Extracting</div>
              <div className="py-1 px-2 rounded-lg bg-white/70 text-[#777875]">3. Validating</div>
              <div className="py-1 px-2 rounded-lg bg-white/70 text-[#777875]">4. Completed</div>
            </div>
            <p className="text-[11px] text-[#075B68] text-center pt-1">
              Decoding native PDF streams, categorizing clinical panels, isolating patient metadata, and extracting 12-lead electrophysiology...
            </p>
          </div>
        )}

        {/* Success Banner */}
        {hasResults && !isLoading && (
          <div className="mt-5 p-4 rounded-2xl bg-[#E6F7F2] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-[#059669] shadow-2xs flex-shrink-0">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-[#065F46]">
                  Medical Record Intelligence Generated Successfully
                </h4>
                <p className="text-[11px] text-[#059669]">
                  {resultCount > 0
                    ? `${resultCount} structured observations synthesized with strict source-level provenance`
                    : "Universal report parsed and ready for clinical review"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("section-results");
                if (el) el.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
            >
              <span>View Extracted Observations ↓</span>
            </button>
          </div>
        )}

        {/* TAB 2: PASTE RAW TEXT */}
        {activeTab === "paste" && (
          <form onSubmit={handlePasteSubmit} className="space-y-4">
            <label htmlFor="pasted-report-text" className="block text-xs font-semibold text-[#30302E]">
              Paste Clinical Notes, Laboratory Results, or ECG Telemetry:
            </label>
            <textarea
              id="pasted-report-text"
              rows={8}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={`Example 1 (CBC Lab Report):
Hemoglobin: 9.4 g/dL (Ref: 12.0 - 15.5)
Platelet Count: 245 x10^3/uL (Ref: 150 - 450)

Example 2 (ECG Telemetry):
Vent. Rate: 78 bpm | PR Interval: 156 ms | QRS Duration: 88 ms | QTc: 432 ms
Rhythm: Normal Sinus Rhythm
Conclusion: Normal 12-lead electrocardiogram.`}
              className="w-full p-3.5 rounded-2xl border border-[#E7E2DC] bg-white font-mono text-xs text-[#30302E] focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#006C78] hover:bg-[#075B68] disabled:opacity-50 text-white rounded-full text-xs font-bold transition-colors shadow-xs"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>Extract Structured Medical Records</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: 1-CLICK SAMPLE REPORT PRESETS */}
        {activeTab === "presets" && (
          <div className="space-y-4">
            <div className="text-xs text-[#777875]">
              Select one of our curated clinical benchmarks to evaluate universal multi-modal extraction:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {SAMPLE_REPORTS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSelectPreset(preset)}
                  className="p-4 rounded-2xl border border-[#E7E2DC] bg-white hover:bg-[#FAF8F5] hover:border-[#86DFF0] text-left transition-all hover:shadow-xs flex flex-col justify-between cursor-pointer group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#777875]">
                        {preset.category}
                      </span>
                      {preset.category === "Cardiology" ? (
                        <span className="text-[10px] font-bold text-[#B91C1C] bg-[#FFF4ED] px-2 py-0.5 rounded-full border border-[#F0CDBA]">
                          12-Lead ECG
                        </span>
                      ) : preset.category === "Full Body Checkup" ? (
                        <span className="text-[10px] font-bold text-[#006C78] bg-[#DDF5F7] px-2 py-0.5 rounded-full border border-[#B8EBF1]">
                          Multi-Panel Package
                        </span>
                      ) : preset.category === "Critical Care" ? (
                        <span className="text-[10px] font-bold text-[#B91C1C] bg-[#FEF2F2] px-2 py-0.5 rounded-full border border-[#FECACA]">
                          Panic Alert
                        </span>
                      ) : preset.hasReferenceRanges ? (
                        <span className="text-[10px] font-semibold text-[#059669] bg-[#E6F7F2] px-2 py-0.5 rounded-full border border-[#A7F3D0]">
                          Source Ranges
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-[#D97706] bg-[#FFFBEB] px-2 py-0.5 rounded-full border border-[#FDE68A]">
                          No Ranges
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs font-bold text-[#30302E] leading-snug group-hover:text-[#006C78] transition-colors">
                      {preset.title}
                    </h3>
                  </div>

                  <div className="mt-3.5 pt-2 border-t border-[#E7E2DC] flex items-center justify-between text-[11px] text-[#006C78] font-semibold">
                    <span>{isLoading ? "Processing..." : "Load & Analyze"}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
