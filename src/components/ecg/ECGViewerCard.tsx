"use client";

import React, { useState } from "react";
import { ECGAnalysis } from "@/lib/types";
import { ProvenanceBadge } from "../ProvenanceBadge";
import { 
  Activity, 
  Heart, 
  Clock, 
  Zap, 
  Sliders, 
  ShieldCheck, 
  FileText, 
  AlertTriangle,
  CheckCircle2,
  Maximize2
} from "lucide-react";

interface ECGViewerCardProps {
  ecg: ECGAnalysis;
  onVerify?: () => void;
}

export const ECGViewerCard: React.FC<ECGViewerCardProps> = ({ ecg, onVerify }) => {
  const [activeTab, setActiveTab] = useState<"dashboard" | "waveform" | "explanation">("dashboard");
  const [isGraphExpanded, setIsGraphExpanded] = useState<boolean>(false);
  const [isVerified, setIsVerified] = useState<boolean>(ecg.verificationStatus === "USER_VERIFIED");

  const m = ecg.measurements;
  const qtcM = m.qtcInterval || m.qtc;
  const interpText = ecg.sourceInterpretation || ecg.machineInterpretation;

  const handleVerifyToggle = () => {
    setIsVerified(!isVerified);
    onVerify?.();
  };

  const getStatusColor = (status?: string) => {
    if (status === "HIGH") return "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]";
    if (status === "LOW") return "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]";
    if (status === "NORMAL") return "bg-[#E6F7F2] text-[#059669] border-[#A7F3D0]";
    return "bg-[#F1EEEA] text-[#777875] border-[#E7E2DC]";
  };

  return (
    <div className="bg-white rounded-[24px] border border-[#E7E2DC] shadow-inner-card overflow-hidden transition-all">
      {/* Header */}
      <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-[#FFF4ED] flex items-center justify-center text-[#B91C1C] flex-shrink-0">
            <Activity className="w-5 h-5 animate-pulse" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[#30302E] tracking-tight">
                Cardiac Electrophysiology (12-Lead ECG Analysis)
              </h3>
              <ProvenanceBadge tier="REPORT_EXTRACTED" size="sm" />
              {isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#E6F7F2] text-[#065F46] px-2.5 py-0.5 rounded-full border border-[#A7F3D0]">
                  <CheckCircle2 className="w-3 h-3 text-[#059669]" /> Verified by Clinician
                </span>
              )}
            </div>
            <p className="text-xs text-[#777875] mt-0.5">
              Source: <span className="font-mono text-[#30302E]">{ecg.sourceReportName}</span> &bull; Calibration: {ecg.calibration.rawCalibrationText || "25 mm/s, 10 mm/mV"}
            </p>
          </div>
        </div>

        {/* View Switcher Tabs & Verification */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-[#F1EEEA] p-1 rounded-full text-xs font-semibold border border-[#E7E2DC]">
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`px-3 py-1.5 rounded-full transition-all ${
                activeTab === "dashboard" ? "bg-white text-[#006C78] shadow-xs" : "text-[#777875] hover:text-[#30302E]"
              }`}
            >
              Measurements
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("waveform")}
              className={`px-3 py-1.5 rounded-full transition-all ${
                activeTab === "waveform" ? "bg-white text-[#006C78] shadow-xs" : "text-[#777875] hover:text-[#30302E]"
              }`}
            >
              Waveform Graph
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("explanation")}
              className={`px-3 py-1.5 rounded-full transition-all ${
                activeTab === "explanation" ? "bg-white text-[#006C78] shadow-xs" : "text-[#777875] hover:text-[#30302E]"
              }`}
            >
              Clinical Explainer
            </button>
          </div>

          <button
            type="button"
            onClick={handleVerifyToggle}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all ${
              isVerified 
                ? "bg-[#E6F7F2] text-[#065F46] border-[#A7F3D0]" 
                : "bg-white text-[#30302E] border-[#E7E2DC] hover:bg-[#FAF8F5]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
            <span>{isVerified ? "Verified" : "Verify ECG"}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-6 md:p-8">
        {/* Tab 1: Measurements & Metrics Grid */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Primary Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* Heart Rate */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>Heart Rate</span>
                  <Heart className="w-3.5 h-3.5 text-[#B91C1C]" />
                </div>
                <div className="text-xl font-bold font-mono text-[#30302E]">
                  {m.heartRate?.value ? (
                    <>
                      {m.heartRate.value} <span className="text-xs font-normal text-[#777875]">{m.heartRate.unit || "bpm"}</span>
                    </>
                  ) : (
                    <span className="text-[#777875] font-normal text-xs">Not recorded</span>
                  )}
                </div>
                {m.heartRate?.value ? (
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(m.heartRate?.status)}`}>
                    {m.heartRate?.status || "NORMAL"} (60-100)
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Missing
                  </span>
                )}
              </div>

              {/* PR Interval */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>PR Interval</span>
                  <Clock className="w-3.5 h-3.5 text-[#006C78]" />
                </div>
                <div className="text-xl font-bold font-mono text-[#30302E]">
                  {m.prInterval?.value ? (
                    <>
                      {m.prInterval.value} <span className="text-xs font-normal text-[#777875]">ms</span>
                    </>
                  ) : (
                    <span className="text-[#777875] font-normal text-xs">Not recorded</span>
                  )}
                </div>
                {m.prInterval?.value ? (
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(m.prInterval?.status)}`}>
                    {m.prInterval?.status || "NORMAL"} (120-200)
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Missing
                  </span>
                )}
              </div>

              {/* QRS Duration */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>QRS Duration</span>
                  <Zap className="w-3.5 h-3.5 text-[#D97706]" />
                </div>
                <div className="text-xl font-bold font-mono text-[#30302E]">
                  {m.qrsDuration?.value ? (
                    <>
                      {m.qrsDuration.value} <span className="text-xs font-normal text-[#777875]">ms</span>
                    </>
                  ) : (
                    <span className="text-[#777875] font-normal text-xs">Not recorded</span>
                  )}
                </div>
                {m.qrsDuration?.value ? (
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(m.qrsDuration?.status)}`}>
                    {m.qrsDuration?.status || "NORMAL"} (60-110)
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Missing
                  </span>
                )}
              </div>

              {/* QT Interval */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>QT Interval</span>
                  <Activity className="w-3.5 h-3.5 text-[#006C78]" />
                </div>
                <div className="text-xl font-bold font-mono text-[#30302E]">
                  {m.qtInterval?.value ? (
                    <>
                      {m.qtInterval.value} <span className="text-xs font-normal text-[#777875]">ms</span>
                    </>
                  ) : (
                    <span className="text-[#777875] font-normal text-xs">Not recorded</span>
                  )}
                </div>
                {m.qtInterval?.value ? (
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(m.qtInterval?.status)}`}>
                    {m.qtInterval?.status || "NORMAL"}
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Missing
                  </span>
                )}
              </div>

              {/* QTc Interval */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>QTc (Corrected)</span>
                  <Sliders className="w-3.5 h-3.5 text-[#075B68]" />
                </div>
                <div className="text-xl font-bold font-mono text-[#30302E]">
                  {qtcM?.value ? (
                    <>
                      {qtcM.value} <span className="text-xs font-normal text-[#777875]">ms</span>
                    </>
                  ) : (
                    <span className="text-[#777875] font-normal text-xs">Not recorded</span>
                  )}
                </div>
                {qtcM?.value ? (
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(qtcM?.status)}`}>
                    {qtcM?.status || "NORMAL"} (&lt;450ms)
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Missing
                  </span>
                )}
              </div>

              {/* Rhythm */}
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#777875]">
                  <span>Rhythm</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                </div>
                <div className="text-sm font-bold text-[#30302E] truncate" title={m.rhythm?.value || "Not documented on report"}>
                  {m.rhythm?.value ? m.rhythm.value : <span className="text-[#777875] font-normal text-xs">Unspecified</span>}
                </div>
                {m.rhythm?.value ? (
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border bg-[#E6F7F2] text-[#065F46] border-[#A7F3D0]">
                    Identified
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-medium text-[#777875] px-2 py-0.5 rounded-full border border-[#E7E2DC] bg-white">
                    Unspecified
                  </span>
                )}
              </div>
            </div>

            {/* Electrical Axes Strip */}
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#E7E2DC] flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-6 flex-wrap">
                <span className="font-semibold text-[#777875]">Frontal Electrical Axes:</span>
                <span className="text-[#30302E]">
                  <strong>P Axis:</strong> {m.pAxis?.value ? `${m.pAxis.value}°` : <span className="text-[#777875] font-normal">Not recorded</span>}
                </span>
                <span className="text-[#30302E]">
                  <strong>QRS Axis:</strong> {m.qrsAxis?.value ? `${m.qrsAxis.value}° (-30° to +90°)` : <span className="text-[#777875] font-normal">Not recorded</span>}
                </span>
                <span className="text-[#30302E]">
                  <strong>T Axis:</strong> {m.tAxis?.value ? `${m.tAxis.value}°` : <span className="text-[#777875] font-normal">Not recorded</span>}
                </span>
              </div>

              {/* Leads Status Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[#777875] font-medium mr-1">12-Leads:</span>
                {ecg.leads.map((lead) => (
                  <span
                    key={lead.leadName}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      lead.detected ? "bg-white text-[#006C78] border border-[#E7E2DC]" : "bg-[#F1EEEA] text-[#777875]"
                    }`}
                  >
                    {lead.leadName}
                  </span>
                ))}
              </div>
            </div>

            {/* Source Interpretation Banner */}
            {interpText && (
              <div className="p-4 bg-[#DDF5F7]/40 border border-[#86DFF0]/50 rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#006C78]" />
                    <span className="text-xs font-bold text-[#075B68]">Machine-Generated Device Interpretation (Printed on Report)</span>
                  </div>
                  <ProvenanceBadge tier="DERIVED_FROM_SOURCE" size="sm" />
                </div>
                <p className="text-xs text-[#075B68] leading-relaxed font-mono">
                  {interpText}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Waveform Graph Preview */}
        {activeTab === "waveform" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[#777875] pb-2 border-b border-[#E7E2DC]">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#006C78]" />
                <span>Standard Calibration: <strong>25 mm/s</strong> paper speed &bull; <strong>10 mm/mV</strong> gain &bull; 12-Lead Synchronous</span>
              </div>
              <button
                type="button"
                onClick={() => setIsGraphExpanded(!isGraphExpanded)}
                className="inline-flex items-center gap-1 text-[#006C78] hover:text-[#075B68] font-semibold transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isGraphExpanded ? "Standard View" : "Expand Full View"}</span>
              </button>
            </div>

            {/* Render Visual Waveform Preview (SVG or uploaded base64) */}
            <div className={`border border-[#E7E2DC] rounded-2xl overflow-hidden shadow-2xs bg-[#FAF8F5] transition-all ${
              isGraphExpanded ? "max-h-[800px]" : "max-h-[450px]"
            } overflow-y-auto`}>
              {ecg.graphImageBase64 ? (
                <img
                  src={`data:image/png;base64,${ecg.graphImageBase64}`}
                  alt="Scanned ECG Waveform"
                  className="w-full h-auto object-contain"
                />
              ) : (
                <img
                  src="/samples/ECG_12Lead_Waveform_Graph.svg"
                  alt="12-Lead ECG Calibrated Grid"
                  className="w-full h-auto"
                />
              )}
            </div>

            <p className="text-[11px] text-[#777875] italic">
              Waveforms are calibrated to standard clinical ECG grid (1mm = 0.04s, 5mm = 0.20s). Machine interpretations require licensed physician validation.
            </p>
          </div>
        )}

        {/* Tab 3: Clinical Educational Explainer */}
        {activeTab === "explanation" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#006C78]" />
                <h4 className="text-xs font-bold text-[#30302E]">Clinical Education (Plain Language Guide)</h4>
              </div>
              <ProvenanceBadge tier="AI_GENERATED" size="sm" />
            </div>

            <div className="p-5 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl text-xs text-[#30302E] leading-relaxed space-y-3 whitespace-pre-line">
              {ecg.aiExplanation}
            </div>

            {/* Disclaimer */}
            <div className="p-3.5 bg-[#FFF4ED] border border-[#FFE0D0] rounded-2xl flex items-start gap-2.5 text-[11px] text-[#4A3528]">
              <AlertTriangle className="w-4 h-4 text-[#D97706] flex-shrink-0 mt-0.5" />
              <span>{ecg.clinicalDisclaimer}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
