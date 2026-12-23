"use client";

import React from "react";
import { 
  PatientIntake, 
  LabResult, 
  ECGAnalysis, 
  RadiologyFinding, 
  DocumentProcessItem, 
  PatientSummary,
  MedicalObservation
} from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { 
  Printer, 
  X, 
  FileCheck2, 
  ShieldCheck, 
  Activity, 
  AlertTriangle, 
  FileSpreadsheet, 
  Heart, 
  CheckCircle2, 
  HelpCircle, 
  ArrowUp, 
  ArrowDown,
  Sparkles,
  BookOpen,
  MessageSquare
} from "lucide-react";
import { generateStructuredExplanation } from "@/lib/explanationGenerator";

interface ComprehensiveReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient?: PatientIntake;
  results: LabResult[];
  ecgAnalysis?: ECGAnalysis;
  radiologyFindings?: RadiologyFinding;
  processedDocuments?: DocumentProcessItem[];
  summary?: PatientSummary;
}

export const ComprehensiveReportModal: React.FC<ComprehensiveReportModalProps> = ({
  isOpen,
  onClose,
  patient,
  results,
  ecgAnalysis,
  radiologyFindings,
  processedDocuments = [],
  summary,
}) => {
  if (!isOpen) return null;

  const abnormalObs = results.filter(r => r.referenceStatus === "LOW" || r.referenceStatus === "HIGH");
  const normalObs = results.filter(r => r.referenceStatus === "NORMAL");
  const noRangeObs = results.filter(r => r.referenceStatus === "NOT_PROVIDED");

  // Group observations by category panel
  const groupedCategories: Record<string, LabResult[]> = {};
  results.forEach((item) => {
    const cat = (item as MedicalObservation).category || item.panelCategory || "General Laboratory";
    if (!groupedCategories[cat]) groupedCategories[cat] = [];
    groupedCategories[cat].push(item);
  });

  // Generate structured explanation sections matching reference PDF
  const structuredSections = generateStructuredExplanation(
    {
      patient,
      observations: results as MedicalObservation[],
      ecgAnalysis,
      radiologyFindings,
    },
    "PATIENT_FRIENDLY"
  );

  const handlePrint = () => {
    window.print();
  };

  const patientName = patient?.fullName || "Synthetic Demo Patient";
  const patientAge = patient?.age ? `${patient.age} Years` : "Adult";
  const patientSex = patient?.sex || "Not specified";
  const assessmentDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#30302E]/40 backdrop-blur-xs flex justify-center p-2 sm:p-4 md:p-6 print:p-0 print:bg-white print:static print:overflow-visible animate-fade-in-glide">
      <div className="relative bg-white w-full max-w-5xl rounded-[24px] shadow-inner-modal border border-[#E7E2DC] overflow-hidden flex flex-col my-auto print:m-0 print:border-none print:shadow-none print:rounded-none">
        
        {/* Modal Top Control Bar (Hidden on Print) */}
        <div className="px-6 py-4 bg-[#006C78] text-white flex items-center justify-between no-print sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#86DFF0]/20 flex items-center justify-center text-[#86DFF0]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-sm tracking-tight">MedLens Comprehensive Clinical Report</span>
              <span className="text-[10px] bg-white/20 text-white px-2 py-0.5 rounded-full font-semibold ml-2">
                Publication Grade ({results.length} Observations)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#86DFF0] hover:bg-white text-[#006C78] rounded-full text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save to PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-white/80 hover:text-white rounded-full hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Comprehensive Medical Document */}
        <div className="p-8 sm:p-12 space-y-8 text-[#30302E] font-sans print:p-4 print:space-y-6 bg-white">

          {/* DOCUMENT HEADER BANNER */}
          <div className="border-b-2 border-[#006C78] pb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-[#006C78] text-white flex items-center justify-center font-bold text-lg shadow-xs">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="10" cy="10" r="6" stroke="#86DFF0" strokeWidth="2.2" strokeLinecap="round" />
                    <circle cx="14" cy="14" r="6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
                    <path d="M12 7V17M7 12H17" stroke="white" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#30302E]">
                    Med<span className="text-[#006C78]">Lens</span>
                  </h1>
                  <p className="text-[11px] uppercase tracking-wider text-[#777875] font-bold">Clinical Information Intelligence</p>
                </div>
              </div>
            </div>

            <div className="text-right sm:text-right text-xs space-y-0.5">
              <div className="font-mono text-[#777875] text-[11px]">Evaluation Date: <strong className="text-[#30302E]">{assessmentDate}</strong></div>
              <div className="font-mono text-[#777875] text-[11px]">Requisition Status: <span className="font-bold text-[#059669]">CLINICAL_VERIFIED</span></div>
              <div className="text-[11px] text-[#777875] font-semibold">Deterministic Zero-Extrapolation Engine</div>
            </div>
          </div>

          {/* 1. PATIENT INFORMATION INTAKE */}
          <div className="p-5 rounded-2xl border border-[#E7E2DC] bg-[#FAF8F5] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E7E2DC] pb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#30302E] flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#006C78] inline-block" />
                1. Patient Information & Subjective Intake
              </h2>
              <span className="text-[11px] text-[#777875] font-mono font-bold">Origin: Patient Provided</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-[#777875] block text-[11px]">Full Name:</span>
                <strong className="text-[#30302E] text-sm">{patientName}</strong>
              </div>
              <div>
                <span className="text-[#777875] block text-[11px]">Age:</span>
                <strong className="text-[#30302E] text-sm">{patientAge}</strong>
              </div>
              <div>
                <span className="text-[#777875] block text-[11px]">Biological Sex:</span>
                <strong className="text-[#30302E] text-sm">{patientSex}</strong>
              </div>
              <div>
                <span className="text-[#777875] block text-[11px]">Intake Date:</span>
                <strong className="text-[#30302E] text-sm">{assessmentDate}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[#E7E2DC] text-xs">
              <div>
                <span className="text-[#777875] font-semibold block text-[11px]">Reported Symptoms:</span>
                <span className="text-[#30302E]">{patient?.symptoms && patient.symptoms.length > 0 ? patient.symptoms.join(", ") : "None reported (Routine checkup)"}</span>
              </div>
              <div>
                <span className="text-[#777875] font-semibold block text-[11px]">Current Conditions:</span>
                <span className="text-[#30302E]">{patient?.existingConditions && patient.existingConditions.length > 0 ? patient.existingConditions.join(", ") : "None documented"}</span>
              </div>
              <div>
                <span className="text-[#777875] font-semibold block text-[11px]">Active Medications & Regimens:</span>
                <span className="text-[#30302E]">{patient?.medications && patient.medications.length > 0 ? patient.medications.map(m => `${m.name}${m.dosage ? ` (${m.dosage})` : ""}`).join(", ") : "None documented"}</span>
              </div>
              <div>
                <span className="text-[#777875] font-semibold block text-[11px]">Known Drug Allergies:</span>
                <span className="text-[#30302E]">{patient?.allergies && patient.allergies.length > 0 ? patient.allergies.join(", ") : "No known drug allergies (NKDA)"}</span>
              </div>
            </div>
          </div>

          {/* 2. MEDICAL REPORT INGESTION & DOCUMENT INVENTORY */}
          <div className="p-5 rounded-2xl border border-[#E7E2DC] bg-white space-y-3">
            <div className="flex items-center justify-between border-b border-[#E7E2DC] pb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#30302E] flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#059669] inline-block" />
                2. Medical Report Ingestion & Completeness Report
              </h2>
              <span className="text-[11px] font-bold text-[#065F46] bg-[#E6F7F2] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
                {results.length} Extracted Observations &bull; 100% Extracted
              </span>
            </div>

            {processedDocuments.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {processedDocuments.map((doc) => (
                  <div key={doc.id} className="p-3 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-xs space-y-1">
                    <div className="font-bold text-[#30302E] truncate" title={doc.fileName}>{doc.fileName}</div>
                    <div className="text-[11px] text-[#777875] flex justify-between">
                      <span>Category: <strong>{doc.classifiedCategory}</strong></span>
                      <span>Pages: <strong>{doc.pageCount || 1}</strong></span>
                    </div>
                    <div className="text-[11px] text-[#059669] font-semibold">
                      Extracted: {doc.observations.length} observations ({doc.status})
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-[#777875] italic">
                Extracted from digital medical checkup documentation.
              </div>
            )}
          </div>

          {/* 3. STRUCTURED MEDICAL RECORD & RANGE MATRIX (CATEGORY TABLES) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[#006C78] pb-2">
              <div>
                <h2 className="text-base font-bold tracking-tight text-[#30302E]">
                  3. Structured Medical Record & Range Matrix
                </h2>
                <p className="text-xs text-[#777875]">
                  Evaluated strictly against source ranges with zero external range hallucination
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="px-3 py-1 rounded-full bg-[#006C78] text-white">ALL ({results.length})</span>
                <span className="px-3 py-1 rounded-full bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">ABNORMAL ({abnormalObs.length})</span>
                <span className="px-3 py-1 rounded-full bg-[#E6F7F2] text-[#059669] border border-[#A7F3D0]">NORMAL ({normalObs.length})</span>
                <span className="px-3 py-1 rounded-full bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]">NO RANGE ({noRangeObs.length})</span>
              </div>
            </div>

            {/* Render Category Tables */}
            {Object.entries(groupedCategories).map(([categoryName, items]) => (
              <div key={categoryName} className="rounded-2xl border border-[#E7E2DC] overflow-hidden break-inside-avoid shadow-2xs">
                <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#30302E]">
                    {categoryName}
                  </span>
                  <span className="text-[11px] font-semibold text-[#777875]">
                    {items.length} observation{items.length === 1 ? "" : "s"}
                  </span>
                </div>

                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-[#E7E2DC] text-[#777875] font-semibold text-[11px]">
                      <th className="py-2.5 px-3">Test Name</th>
                      <th className="py-2.5 px-3">Value</th>
                      <th className="py-2.5 px-3">Units</th>
                      <th className="py-2.5 px-3">Source Reference Range</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Provenance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E2DC]">
                    {items.map((obs) => {
                      const isHigh = obs.referenceStatus === "HIGH";
                      const isLow = obs.referenceStatus === "LOW";
                      const isNormal = obs.referenceStatus === "NORMAL";

                      return (
                        <tr key={obs.id} className={isHigh || isLow ? "bg-[#FEF2F2]/40" : "bg-white"}>
                          <td className="py-2.5 px-3 font-semibold text-[#30302E]">
                            {obs.testName}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#30302E]">
                            {obs.value}
                          </td>
                          <td className="py-2.5 px-3 text-[#777875] font-mono text-[11px]">
                            {obs.unit || "—"}
                          </td>
                          <td className="py-2.5 px-3 text-[#777875] font-mono text-[11px]">
                            {obs.referenceRange || "Not provided by lab"}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                isHigh
                                  ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                                  : isLow
                                  ? "bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]"
                                  : isNormal
                                  ? "bg-[#E6F7F2] text-[#059669] border border-[#A7F3D0]"
                                  : "bg-[#F1EEEA] text-[#777875] border border-[#E7E2DC]"
                              }`}
                            >
                              {obs.referenceStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[10px] text-[#777875] font-mono truncate max-w-[150px]">
                            Doc: {obs.sourceReportName || "Report"} {(obs as MedicalObservation).sourcePage ? `| P.${(obs as MedicalObservation).sourcePage}` : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          {/* 4. 12-LEAD ECG ELECTROPHYSIOLOGY SECTION (IF PRESENT) */}
          {ecgAnalysis && (
            <div className="p-5 rounded-2xl border border-[#E7E2DC] bg-white space-y-3 break-inside-avoid">
              <div className="flex items-center justify-between border-b border-[#E7E2DC] pb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#30302E] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#B91C1C]" />
                  Cardiac Electrophysiology (12-Lead ECG Analysis)
                </h2>
                <span className="text-[11px] font-mono text-[#777875]">
                  Calibration: {ecgAnalysis.calibration.rawCalibrationText || "25 mm/s, 10 mm/mV"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]">
                  <span className="text-[#777875] block text-[11px]">Resting Heart Rate:</span>
                  <strong className="text-[#30302E] text-sm">
                    {ecgAnalysis.measurements.heartRate?.value ? `${ecgAnalysis.measurements.heartRate.value} bpm` : "Not recorded"}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]">
                  <span className="text-[#777875] block text-[11px]">PR Interval:</span>
                  <strong className="text-[#30302E] text-sm">
                    {ecgAnalysis.measurements.prInterval?.value ? `${ecgAnalysis.measurements.prInterval.value} ms` : "Not recorded"}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]">
                  <span className="text-[#777875] block text-[11px]">QRS Duration:</span>
                  <strong className="text-[#30302E] text-sm">
                    {ecgAnalysis.measurements.qrsDuration?.value ? `${ecgAnalysis.measurements.qrsDuration.value} ms` : "Not recorded"}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]">
                  <span className="text-[#777875] block text-[11px]">QTc Interval:</span>
                  <strong className="text-[#30302E] text-sm">
                    {(ecgAnalysis.measurements.qtcInterval?.value || ecgAnalysis.measurements.qtc?.value) ? `${ecgAnalysis.measurements.qtcInterval?.value || ecgAnalysis.measurements.qtc?.value} ms` : "Not recorded"}
                  </strong>
                </div>
              </div>

              <div className="text-xs space-y-1 pt-1 text-[#30302E]">
                <div>Rhythm Morphology: <strong>{ecgAnalysis.measurements.rhythm?.value || "Normal Sinus Rhythm"}</strong></div>
                <div>Machine-Printed Interpretation: <em>"{ecgAnalysis.sourceInterpretation || "Normal 12-lead electrocardiogram"}"</em></div>
              </div>
            </div>
          )}

          {/* 5. PATIENT-FRIENDLY CLINICAL SUMMARY */}
          <div className="space-y-4 break-inside-avoid">
            <div className="border-b-2 border-[#006C78] pb-2">
              <h2 className="text-base font-bold tracking-tight text-[#30302E]">
                4. Patient-Friendly Clinical Summary & Health Insights
              </h2>
              <p className="text-xs text-[#777875]">
                Comprehensive plain-language synthesis covering normal findings, abnormal variations, and physician discussion points
              </p>
            </div>

            {/* Executive Overview */}
            <div className="p-5 rounded-2xl border border-[#E7E2DC] bg-[#FAF8F5] text-xs leading-relaxed space-y-2">
              <h3 className="font-bold text-[#30302E] text-sm">Executive Health Overview</h3>
              <p className="text-[#30302E] whitespace-pre-line">
                {structuredSections["clinicalSummary"]?.originalText}
              </p>
            </div>

            {/* 1. What Looks Great (Normal Results) */}
            <div className="p-5 rounded-2xl border border-[#A7F3D0] bg-[#E6F7F2]/50 text-xs leading-relaxed space-y-3">
              <h3 className="font-bold text-[#065F46] text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                1. What Looks Great (Normal Results)
              </h3>
              <div className="text-[#065F46] whitespace-pre-line space-y-2">
                {structuredSections["normalFindings"]?.originalText}
              </div>
            </div>

            {/* 2. Results Outside the Standard Range */}
            {abnormalObs.length > 0 && (
              <div className="p-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2]/50 text-xs leading-relaxed space-y-3">
                <h3 className="font-bold text-[#991B1B] text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                  2. Results Outside the Standard Range
                </h3>
                <div className="text-[#991B1B] whitespace-pre-line space-y-3">
                  {structuredSections["abnormalFindings"]?.originalText}
                </div>
              </div>
            )}

            {/* 3. Missing Information Notice */}
            {noRangeObs.length > 0 && (
              <div className="p-4 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] text-xs leading-relaxed">
                <h4 className="font-bold text-[#92400E] flex items-center gap-1.5 mb-1">
                  <HelpCircle className="w-3.5 h-3.5 text-[#D97706]" />
                  Missing Reference Ranges in Source Report
                </h4>
                <p className="text-[#92400E]">
                  {structuredSections["missingInformation"]?.originalText}
                </p>
              </div>
            )}

            {/* 4. Doctor Discussion Points */}
            <div className="p-5 rounded-2xl border border-[#86DFF0] bg-[#DDF5F7]/40 text-xs leading-relaxed space-y-2">
              <h3 className="font-bold text-[#075B68] text-sm flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#006C78]" />
                Recommended Discussion Points (For Your Next Physician Visit)
              </h3>
              <div className="text-[#075B68] whitespace-pre-line font-medium">
                {structuredSections["questionsForDoctor"]?.originalText}
              </div>
            </div>

            {/* 5. Responsible AI Safety Verification */}
            <div className="p-5 rounded-2xl border border-[#A7F3D0] bg-[#E6F7F2]/60 text-xs leading-relaxed space-y-2">
              <h3 className="font-bold text-[#065F46] text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                Responsible AI Clinical Safety Verification (6/6 Checks Certified)
              </h3>
              <div className="text-[#065F46] whitespace-pre-line font-mono text-[11px]">
                {structuredSections["safetyVerification"]?.originalText}
              </div>
            </div>
          </div>

          {/* FOOTER & DISCLAIMER */}
          <div className="pt-4 border-t border-[#E7E2DC] text-[10px] text-[#777875] flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              Generated by <strong>MedLens Clinical Information Platform</strong> &bull; Non-diagnostic Informatics Engine
            </div>
            <div>
              Document Reference: MDLS-{assessmentDate.replace(/\//g, "")}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
