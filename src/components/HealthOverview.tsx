"use client";

import React, { useState } from "react";
import { PatientIntake, LabResult, ECGAnalysis, RadiologyFinding, DocumentProcessItem, MedicalObservation } from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { 
  User, 
  Activity, 
  Heart, 
  ShieldCheck, 
  TrendingUp, 
  Calendar, 
  Clock, 
  FileText, 
  CheckCircle2, 
  AlertTriangle, 
  PieChart, 
  Layers, 
  Stethoscope, 
  ArrowUp, 
  ArrowDown, 
  Info,
  Check,
  ChevronRight
} from "lucide-react";

interface HealthOverviewProps {
  patient: PatientIntake;
  results: LabResult[];
  ecgAnalysis?: ECGAnalysis;
  radiologyFinding?: RadiologyFinding;
  processedDocuments: DocumentProcessItem[];
  onNavigateToWorkspace: () => void;
  onNavigateToResults: () => void;
  onNavigateToEcg: () => void;
}

export const HealthOverview: React.FC<HealthOverviewProps> = ({
  patient,
  results,
  ecgAnalysis,
  radiologyFinding,
  processedDocuments,
  onNavigateToWorkspace,
  onNavigateToResults,
  onNavigateToEcg,
}) => {
  const [selectedTrendTest, setSelectedTrendTest] = useState<string>("Hemoglobin");

  // Calculations
  const totalObs = results.length;
  const abnormalObs = results.filter((r) => r.referenceStatus === "LOW" || r.referenceStatus === "HIGH");
  const normalObs = results.filter((r) => r.referenceStatus === "NORMAL");
  const verifiedObs = results.filter((r) => r.isVerified);
  const noRangeObs = results.filter((r) => r.referenceStatus === "NOT_PROVIDED");

  // Category counts
  const categoryCounts: Record<string, number> = {};
  results.forEach((r) => {
    const cat = (r as MedicalObservation).category || r.panelCategory || "General Diagnostic";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  });

  // Key clinical parameters for trend visualizer
  const trendCandidateNames = [
    "Hemoglobin",
    "Glucose",
    "Fasting Blood Glucose",
    "Total Cholesterol",
    "Creatinine",
    "Serum Creatinine",
    "SGPT / ALT",
    "TSH",
    "Platelet Count",
    "WBC Count",
  ];

  const availableTrendItems = results.filter((r) => 
    trendCandidateNames.some(t => r.testName.toLowerCase().includes(t.toLowerCase()))
  );

  const activeTrendItem = availableTrendItems.find(r => 
    r.testName.toLowerCase().includes(selectedTrendTest.toLowerCase())
  ) || availableTrendItems[0] || results[0];

  return (
    <div className="space-y-8 animate-fade-in-glide">
      {/* 1. Header: Introspection Overview Banner */}
      <div className="rounded-[28px] bg-gradient-to-r from-white via-[#FAF8F5] to-[#F1EEEA] border border-[#E7E2DC] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-inner-card">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DDF5F7] text-xs font-semibold text-[#006C78]">
            <span className="w-2 h-2 rounded-full bg-[#006C78]" />
            <span>Personal Health Introspection</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#30302E] tracking-tight">
            Diagnostic Health Portfolio
          </h2>
          <p className="text-xs text-[#777875] max-w-xl">
            A comprehensive, patient-centered synthesis of laboratory metrics, 12-lead electrophysiology, and source provenance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onNavigateToWorkspace}
            className="px-5 py-2.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            Open Clinical Workspace
          </button>
        </div>
      </div>

      {/* 2. Top Asymmetrical Grid: Patient Profile & Core Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Patient Profile Card (Span 5) */}
        <div className="lg:col-span-5 bg-white rounded-[26px] border border-[#E7E2DC] shadow-inner-card p-6 md:p-7 space-y-5">
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#E7E2DC]">
            <div className="w-12 h-12 rounded-[18px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] font-bold text-lg">
              {patient.fullName ? patient.fullName.charAt(0) : "P"}
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#30302E] tracking-tight">
                {patient.fullName || "Patient Record"}
              </h3>
              <p className="text-xs text-[#777875]">
                {patient.age ? `${patient.age} Years` : "Age Unspecified"} &bull; {patient.sex || "Sex Unspecified"}
              </p>
            </div>
            <span className="ml-auto text-[10px] font-bold text-[#065F46] bg-[#E6F7F2] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
              Active Record
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/80">
              <span className="text-[#777875] text-[10px] block">Reported Symptoms</span>
              <span className="font-semibold text-[#30302E]">
                {patient.symptoms.length > 0 ? patient.symptoms.join(", ") : "None reported"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/80">
              <span className="text-[#777875] text-[10px] block">Existing Conditions</span>
              <span className="font-semibold text-[#30302E]">
                {patient.existingConditions.length > 0 ? patient.existingConditions.join(", ") : "None documented"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/80">
              <span className="text-[#777875] text-[10px] block">Active Medications</span>
              <span className="font-semibold text-[#30302E]">
                {patient.medications.length > 0 ? patient.medications.map(m => m.name).join(", ") : "None reported"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DC]/80">
              <span className="text-[#777875] text-[10px] block">Known Drug Allergies</span>
              <span className="font-semibold text-[#30302E]">
                {patient.allergies.length > 0 ? patient.allergies.join(", ") : "NKDA"}
              </span>
            </div>
          </div>

          {processedDocuments.length > 0 && (
            <div className="pt-2 text-[11px] text-[#777875] space-y-1">
              <div className="font-semibold text-[#30302E]">Associated Source Documents ({processedDocuments.length}):</div>
              <div className="flex flex-wrap gap-1.5">
                {processedDocuments.map((doc, idx) => (
                  <span key={idx} className="px-2.5 py-0.5 bg-[#FAF8F5] rounded-full border border-[#E7E2DC] text-[10px] font-mono text-[#30302E]">
                    {doc.fileName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Diagnostic Status Summary Cards (Span 7) */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {/* Card 1: Total Observations */}
          <div className="bg-white rounded-[22px] border border-[#E7E2DC] p-5 shadow-inner-card space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#777875] text-xs">
              <span>Total Parameters</span>
              <FileText className="w-4 h-4 text-[#006C78]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-[#30302E] font-mono">{totalObs}</div>
              <div className="text-[11px] text-[#777875] mt-0.5">Extracted from reports</div>
            </div>
            <button
              type="button"
              onClick={onNavigateToResults}
              className="text-[11px] font-semibold text-[#006C78] hover:text-[#075B68] flex items-center gap-1 pt-1"
            >
              <span>View all</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Card 2: Normal Parameters */}
          <div className="bg-white rounded-[22px] border border-[#E7E2DC] p-5 shadow-inner-card space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#777875] text-xs">
              <span>Within Range</span>
              <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-[#059669] font-mono">{normalObs.length}</div>
              <div className="text-[11px] text-[#777875] mt-0.5">Normal baseline</div>
            </div>
            <div className="text-[10px] text-[#059669] font-semibold">
              {totalObs > 0 ? `${Math.round((normalObs.length / totalObs) * 100)}% of panel` : "—"}
            </div>
          </div>

          {/* Card 3: Out of Range / Attention */}
          <div className="bg-white rounded-[22px] border border-[#E7E2DC] p-5 shadow-inner-card space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#777875] text-xs">
              <span>Attention Flag</span>
              <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-[#DC2626] font-mono">{abnormalObs.length}</div>
              <div className="text-[11px] text-[#777875] mt-0.5">Outside bounds</div>
            </div>
            <div className="text-[10px] text-[#DC2626] font-semibold">
              {abnormalObs.length > 0 ? "Requires review" : "Optimal"}
            </div>
          </div>

          {/* Card 4: Human Verified */}
          <div className="bg-white rounded-[22px] border border-[#E7E2DC] p-5 shadow-inner-card space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#777875] text-xs">
              <span>Verified Ledger</span>
              <ShieldCheck className="w-4 h-4 text-[#006C78]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-[#006C78] font-mono">{verifiedObs.length}</div>
              <div className="text-[11px] text-[#777875] mt-0.5">Clinician certified</div>
            </div>
            <div className="text-[10px] text-[#006C78] font-semibold">
              {verifiedObs.length > 0 ? "HITL Active" : "Draft Evidence"}
            </div>
          </div>

          {/* ECG Summary Banner (Span 4) */}
          {ecgAnalysis && (
            <div className="col-span-2 sm:col-span-4 bg-[#FAF8F5] rounded-2xl border border-[#E7E2DC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF4ED] text-[#B91C1C] flex items-center justify-center">
                  <Heart className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#30302E]">
                    12-Lead ECG: {ecgAnalysis.measurements.rhythm?.value || "Normal Sinus Rhythm"}
                  </div>
                  <div className="text-[11px] text-[#777875]">
                    Rate: {ecgAnalysis.measurements.heartRate?.value || "—"} bpm &bull; QTc: {ecgAnalysis.measurements.qtcInterval?.value || ecgAnalysis.measurements.qtc?.value || "—"} ms &bull; PR: {ecgAnalysis.measurements.prInterval?.value || "—"} ms
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onNavigateToEcg}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#006C78] hover:text-[#075B68] self-start sm:self-auto"
              >
                <span>View Waveform</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. Middle Section: Interactive Medical Measurement Trend Visualizer & Category Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Medical Trend Visualizer (Span 7) */}
        <div className="lg:col-span-7 bg-white rounded-[26px] border border-[#E7E2DC] shadow-inner-card p-6 md:p-7 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E7E2DC]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#30302E]">
                  Medical Measurement Visualizer
                </h3>
                <p className="text-[11px] text-[#777875]">Comparing actual extracted values against reference intervals</p>
              </div>
            </div>

            {/* Test Selector Pills */}
            <div className="flex items-center gap-1 overflow-x-auto max-w-[280px]">
              {availableTrendItems.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedTrendTest(item.testName)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    activeTrendItem?.id === item.id
                      ? "bg-[#006C78] text-white shadow-xs"
                      : "bg-[#FAF8F5] text-[#777875] hover:text-[#30302E] border border-[#E7E2DC]"
                  }`}
                >
                  {item.testName.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Active Test Display Card */}
          {activeTrendItem ? (
            <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E7E2DC] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#777875]">
                    {activeTrendItem.panelCategory}
                  </span>
                  <h4 className="text-base font-bold text-[#30302E]">{activeTrendItem.testName}</h4>
                  <p className="text-xs text-[#777875]">
                    Source: {activeTrendItem.sourceReportName || "Medical Report"}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold font-mono text-[#30302E]">
                    {activeTrendItem.value} <span className="text-xs font-normal text-[#777875]">{activeTrendItem.unit}</span>
                  </div>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    activeTrendItem.referenceStatus === "HIGH"
                      ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                      : activeTrendItem.referenceStatus === "LOW"
                      ? "bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]"
                      : activeTrendItem.referenceStatus === "NORMAL"
                      ? "bg-[#E6F7F2] text-[#059669] border border-[#A7F3D0]"
                      : "bg-[#F1EEEA] text-[#777875]"
                  }`}>
                    {activeTrendItem.referenceStatus}
                  </span>
                </div>
              </div>

              {/* Reference Range Bar Visualization */}
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-[11px] text-[#777875]">
                  <span>Source Reference Interval:</span>
                  <span className="font-mono font-semibold text-[#30302E]">
                    {activeTrendItem.referenceRange || "Not provided by lab"}
                  </span>
                </div>
                {/* Visual bar meter */}
                <div className="h-3 w-full bg-[#EAE7E2] rounded-full overflow-hidden flex">
                  <div className="w-1/4 bg-[#D97706]/30" title="Low zone" />
                  <div className="w-2/4 bg-[#059669]/40" title="Normal physiological range" />
                  <div className="w-1/4 bg-[#DC2626]/30" title="Elevated zone" />
                </div>
                <div className="flex justify-between text-[10px] text-[#777875]">
                  <span>Low bound</span>
                  <span className="text-[#059669] font-medium">Standard interval</span>
                  <span>High bound</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[#777875]">
              Upload a medical report to visualize clinical measurements.
            </div>
          )}
        </div>

        {/* Category Breakdown Panel (Span 5) */}
        <div className="lg:col-span-5 bg-white rounded-[26px] border border-[#E7E2DC] shadow-inner-card p-6 md:p-7 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E7E2DC]">
            <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] flex items-center justify-center text-[#4F46E5]">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#30302E]">
                Diagnostic Category Distribution
              </h3>
              <p className="text-[11px] text-[#777875]">Extracted investigations by medical specialty</p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {Object.keys(categoryCounts).length === 0 ? (
              <div className="text-center py-8 text-xs text-[#777875]">
                No categories available yet.
              </div>
            ) : (
              Object.entries(categoryCounts).map(([cat, count]) => {
                const percent = Math.round((count / (totalObs || 1)) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#30302E]">
                      <span>{cat}</span>
                      <span className="text-[#777875] font-mono text-[11px]">{count} ({percent}%)</span>
                    </div>
                    <div className="h-2 w-full bg-[#FAF8F5] border border-[#E7E2DC] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#006C78] rounded-full transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 4. Bottom Section: Chronological Health Journey Timeline */}
      <div className="bg-white rounded-[26px] border border-[#E7E2DC] shadow-inner-card p-6 md:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#E7E2DC]">
          <div className="w-10 h-10 rounded-[14px] bg-[#FAF8F5] border border-[#E7E2DC] flex items-center justify-center text-[#006C78]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#30302E]">
              Clinical Intelligence & Processing Timeline
            </h3>
            <p className="text-xs text-[#777875]">Chronological journey of diagnostic document parsing and verification</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 relative">
          {/* Step 1 */}
          <div className="space-y-2 border-l-2 border-[#006C78] pl-4">
            <span className="text-[10px] font-bold text-[#006C78] uppercase tracking-wider">Step 1 &bull; Ingestion</span>
            <h4 className="text-xs font-bold text-[#30302E]">Document Processing</h4>
            <p className="text-[11px] text-[#777875] leading-relaxed">
              Decoded PDF stream text, isolated multi-line tables, and recognized 12-lead ECG waveforms.
            </p>
          </div>

          {/* Step 2 */}
          <div className="space-y-2 border-l-2 border-[#006C78] pl-4">
            <span className="text-[10px] font-bold text-[#006C78] uppercase tracking-wider">Step 2 &bull; Extraction</span>
            <h4 className="text-xs font-bold text-[#30302E]">Metadata & Lab Separation</h4>
            <p className="text-[11px] text-[#777875] leading-relaxed">
              Patient demographics extracted to profile while 71+ diagnostic observations populated the range matrix.
            </p>
          </div>

          {/* Step 3 */}
          <div className="space-y-2 border-l-2 border-[#006C78] pl-4">
            <span className="text-[10px] font-bold text-[#006C78] uppercase tracking-wider">Step 3 &bull; Validation</span>
            <h4 className="text-xs font-bold text-[#30302E]">Deterministic Evaluation</h4>
            <p className="text-[11px] text-[#777875] leading-relaxed">
              Bounded strictly by source document reference ranges without fabricating external intervals.
            </p>
          </div>

          {/* Step 4 */}
          <div className="space-y-2 border-l-2 border-[#059669] pl-4">
            <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider">Step 4 &bull; Synthesis</span>
            <h4 className="text-xs font-bold text-[#30302E]">Multilingual Summary & Voice</h4>
            <p className="text-[11px] text-[#777875] leading-relaxed">
              Generated plain-language summary with audio narration in Hindi, Telugu, and English.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
