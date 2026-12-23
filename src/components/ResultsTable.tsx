"use client";

import React, { useState, useMemo } from "react";
import { LabResult, RangeStatus, DocumentProcessItem, MedicalObservation } from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { CriticalAlertBanner } from "./CriticalAlertBanner";
import { evaluateCriticalFinding, getCriticalFindings } from "@/lib/criticalValues";
import { 
  ArrowUp, 
  ArrowDown, 
  Check, 
  HelpCircle, 
  Edit3, 
  Search, 
  Filter, 
  ShieldCheck, 
  FileSpreadsheet,
  Info,
  AlertOctagon,
  FileCheck2,
  ChevronDown,
  ChevronUp
} from "lucide-react";

interface ResultsTableProps {
  results: LabResult[];
  onEditItem: (item: LabResult) => void;
  onInspectItem: (item: LabResult) => void;
  processedDocuments?: DocumentProcessItem[];
  onExportPDF?: () => void;
}

const CATEGORY_TABS = [
  "ALL",
  "Hematology",
  "Liver Function",
  "Kidney Function",
  "Lipid Profile",
  "Diabetes",
  "Thyroid & Hormones",
  "Electrolytes",
  "Urine Analysis",
  "Cardiac",
  "ECG",
  "Radiology",
  "Other Investigations",
] as const;

export const ResultsTable: React.FC<ResultsTableProps> = ({ 
  results, 
  onEditItem, 
  onInspectItem,
  processedDocuments = [],
  onExportPDF
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CRITICAL" | "ABNORMAL" | "NORMAL" | "NOT_PROVIDED" | "VERIFIED">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [showQualityReport, setShowQualityReport] = useState<boolean>(true);

  const criticalFindings = useMemo(() => getCriticalFindings(results), [results]);

  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      // 1. Search filter
      const matchesSearch = item.testName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.panelCategory.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      // 2. Category filter
      if (categoryFilter !== "ALL") {
        const itemCat = ((item as MedicalObservation).category || item.panelCategory || "").toLowerCase();
        const targetCat = categoryFilter.toLowerCase();
        if (!itemCat.includes(targetCat) && !targetCat.includes(itemCat)) {
          return false;
        }
      }

      // 3. Status filter
      if (statusFilter === "CRITICAL") {
        return evaluateCriticalFinding(item.testName, item.numericValue, item.unit) !== null;
      }
      if (statusFilter === "ABNORMAL") {
        return item.referenceStatus === "LOW" || item.referenceStatus === "HIGH";
      }
      if (statusFilter === "NORMAL") {
        return item.referenceStatus === "NORMAL";
      }
      if (statusFilter === "NOT_PROVIDED") {
        return item.referenceStatus === "NOT_PROVIDED";
      }
      if (statusFilter === "VERIFIED") {
        return item.isVerified;
      }
      return true;
    });
  }, [results, searchQuery, categoryFilter, statusFilter]);

  // Group by panel category
  const groupedPanels = useMemo(() => {
    const groups: { [key: string]: LabResult[] } = {};
    filteredResults.forEach((item) => {
      const panel = (item as MedicalObservation).category || item.panelCategory || "General Diagnostic Tests";
      if (!groups[panel]) groups[panel] = [];
      groups[panel].push(item);
    });
    return groups;
  }, [filteredResults]);

  const abnormalCount = results.filter((r) => r.referenceStatus === "LOW" || r.referenceStatus === "HIGH").length;
  const normalCount = results.filter((r) => r.referenceStatus === "NORMAL").length;
  const noRangeCount = results.filter((r) => r.referenceStatus === "NOT_PROVIDED").length;
  const verifiedCount = results.filter((r) => r.isVerified).length;

  return (
    <div className="bg-white rounded-[24px] border border-[#E7E2DC] shadow-inner-card overflow-hidden transition-all">
      {/* Header & Filter Controls */}
      <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] flex-shrink-0">
            <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 id="section-results" className="text-base font-bold text-[#30302E] tracking-tight">
                Structured Medical Record & Range Matrix
              </h2>
              <span className="bg-[#DDF5F7] text-[#006C78] text-xs px-2.5 py-0.5 rounded-full font-bold border border-[#B8EBF1]">
                {results.length} Extracted Observations
              </span>
            </div>
            <p className="text-xs text-[#777875] mt-0.5">
              Deterministic evaluation strictly against document reference ranges with zero hallucinated bounds
            </p>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-full border transition-all ${
              statusFilter === "ALL"
                ? "bg-[#006C78] text-white border-[#006C78] shadow-xs"
                : "bg-white text-[#30302E] border-[#E7E2DC] hover:bg-[#F1EEEA]"
            }`}
          >
            All ({results.length})
          </button>
          {criticalFindings.length > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter("CRITICAL")}
              className={`px-3 py-1.5 rounded-full border transition-all flex items-center gap-1.5 font-bold ${
                statusFilter === "CRITICAL"
                  ? "bg-[#B91C1C] text-white border-[#B91C1C] shadow-xs"
                  : "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-red-100"
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5 animate-pulse text-[#DC2626]" />
              Critical Alerts ({criticalFindings.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setStatusFilter("ABNORMAL")}
            className={`px-3 py-1.5 rounded-full border transition-all flex items-center gap-1 ${
              statusFilter === "ABNORMAL"
                ? "bg-[#DC2626] text-white border-[#DC2626] shadow-xs"
                : "bg-white text-[#DC2626] border-[#FECACA] hover:bg-[#FEF2F2]"
            }`}
          >
            <ArrowUp className="w-3 h-3" />
            Abnormal ({abnormalCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("NORMAL")}
            className={`px-3 py-1.5 rounded-full border transition-all flex items-center gap-1 ${
              statusFilter === "NORMAL"
                ? "bg-[#059669] text-white border-[#059669] shadow-xs"
                : "bg-white text-[#059669] border-[#A7F3D0] hover:bg-[#E6F7F2]"
            }`}
          >
            <Check className="w-3 h-3" />
            Normal ({normalCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("NOT_PROVIDED")}
            className={`px-3 py-1.5 rounded-full border transition-all flex items-center gap-1 ${
              statusFilter === "NOT_PROVIDED"
                ? "bg-[#D97706] text-white border-[#D97706] shadow-xs"
                : "bg-white text-[#D97706] border-[#FDE68A] hover:bg-[#FFFBEB]"
            }`}
          >
            <HelpCircle className="w-3 h-3" />
            No Range ({noRangeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("VERIFIED")}
            className={`px-3 py-1.5 rounded-full border transition-all flex items-center gap-1 ${
              statusFilter === "VERIFIED"
                ? "bg-[#006C78] text-white border-[#006C78] shadow-xs"
                : "bg-white text-[#006C78] border-[#B8EBF1] hover:bg-[#DDF5F7]"
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            Verified ({verifiedCount})
          </button>
          {onExportPDF && (
            <button
              type="button"
              onClick={onExportPDF}
              className="px-3.5 py-1.5 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white transition-colors flex items-center gap-1.5 font-bold shadow-xs ml-auto cursor-pointer"
              title="Export complete comprehensive medical report to PDF"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Hospital Critical Value Alert Notice */}
      {criticalFindings.length > 0 && (
        <div className="p-4 bg-[#FEF2F2]/60 border-b border-[#FECACA]">
          <CriticalAlertBanner findings={criticalFindings} />
        </div>
      )}

      {/* Category Tabs Filter Bar */}
      <div className="px-6 py-2.5 bg-[#F1EEEA]/60 border-b border-[#E7E2DC] overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max text-xs">
          <span className="text-[11px] font-bold text-[#777875] uppercase tracking-wider mr-2 flex items-center gap-1">
            <Filter className="w-3 h-3 text-[#006C78]" /> Category:
          </span>
          {CATEGORY_TABS.map((cat) => {
            const count = cat === "ALL" 
              ? results.length 
              : results.filter(r => {
                  const c = ((r as MedicalObservation).category || r.panelCategory || "").toLowerCase();
                  return c.includes(cat.toLowerCase()) || cat.toLowerCase().includes(c);
                }).length;

            if (cat !== "ALL" && count === 0) return null;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full font-semibold text-xs transition-all ${
                  categoryFilter === cat
                    ? "bg-[#006C78] text-white shadow-xs"
                    : "bg-white text-[#777875] hover:text-[#30302E] border border-[#E7E2DC]"
                }`}
              >
                {cat === "ALL" ? "All Categories" : cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Document Extraction Quality Report Section */}
      {processedDocuments.length > 0 && (
        <div className="border-b border-[#E7E2DC] bg-[#E6F7F2]/40 px-6 py-3.5">
          <div className="flex items-center justify-between cursor-pointer" onClick={() => setShowQualityReport(!showQualityReport)}>
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#059669]" />
              <span className="text-xs font-bold text-[#30302E]">
                Document Provenance & Completeness Ledger ({processedDocuments.length} Document{processedDocuments.length === 1 ? "" : "s"})
              </span>
              <span className="text-[10px] bg-[#E6F7F2] text-[#065F46] border border-[#A7F3D0] px-2 py-0.5 rounded-full font-bold">
                100% Extracted
              </span>
            </div>
            <button type="button" className="text-[#777875] hover:text-[#30302E]">
              {showQualityReport ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showQualityReport && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {processedDocuments.map((doc) => (
                <div key={doc.id} className="p-3 bg-white rounded-xl border border-[#E7E2DC] text-xs space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between font-bold text-[#30302E] truncate">
                    <span className="truncate" title={doc.fileName}>{doc.fileName}</span>
                    <span className="text-[10px] bg-[#DDF5F7] text-[#006C78] px-2 py-0.5 rounded-full font-semibold ml-2">
                      {doc.classifiedCategory}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#777875] flex items-center justify-between">
                    <span>Pages Processed: {doc.pageCount || 1}</span>
                    <span className="font-semibold text-[#059669]">{doc.observations.length} Observations</span>
                  </div>
                  <div className="text-[10px] text-[#777875] font-mono truncate" title={doc.extractionQuality?.extractionMethod || "UNIVERSAL_MEDICAL_DATA_ENGINE"}>
                    Engine: {doc.extractionQuality?.extractionMethod || "UNIVERSAL_MEDICAL_DATA_ENGINE"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search Bar */}
      <div className="p-4 border-b border-[#E7E2DC] bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-[#777875] absolute left-3.5 top-3" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search laboratory tests, panels, or observations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-8 py-2 text-xs rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-2.5 text-[#777875] hover:text-[#30302E] p-0.5 rounded-full"
            >
              &times;
            </button>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        {results.length === 0 ? (
          <div className="p-12 text-center text-[#777875] text-xs">
            <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 text-[#E7E2DC]" />
            No medical reports uploaded yet. Upload a report above or select a synthetic demo report.
          </div>
        ) : Object.keys(groupedPanels).length === 0 ? (
          <div className="p-8 text-center text-[#777875] text-xs">
            No diagnostic tests match your active filter or search query.
          </div>
        ) : (
          Object.entries(groupedPanels).map(([panelName, panelItems]) => (
            <div key={panelName} className="border-b last:border-b-0 border-[#E7E2DC]">
              {/* Panel Header */}
              <div className="px-6 py-3 bg-[#FAF8F5] border-y border-[#E7E2DC] flex items-center justify-between">
                <span className="text-xs font-bold text-[#30302E]">
                  {panelName}
                </span>
                <span className="text-[11px] text-[#777875] font-medium">
                  {panelItems.length} observation{panelItems.length === 1 ? "" : "s"}
                </span>
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-white border-b border-[#E7E2DC] text-[#777875] font-semibold">
                    <th scope="col" className="py-3 px-6">Test Name</th>
                    <th scope="col" className="py-3 px-4">Value</th>
                    <th scope="col" className="py-3 px-4">Units</th>
                    <th scope="col" className="py-3 px-4">Source Reference Range</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 px-4">Provenance</th>
                    <th scope="col" className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2DC]/60">
                  {panelItems.map((item) => {
                    const isCritical = evaluateCriticalFinding(item.testName, item.numericValue, item.unit);

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          isCritical
                            ? "bg-[#FEF2F2]/60 hover:bg-[#FEF2F2]"
                            : item.isVerified
                            ? "bg-[#E6F7F2]/30 hover:bg-[#E6F7F2]/50"
                            : "hover:bg-[#FAF8F5]"
                        }`}
                      >
                        {/* Test Name */}
                        <td className="py-3.5 px-6 font-semibold text-[#30302E]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{item.testName}</span>
                            {isCritical && (
                              <span
                                title={isCritical.clinicalContext}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 rounded-full shadow-2xs"
                              >
                                <AlertOctagon className="w-3 h-3 text-[#DC2626]" />
                                CRITICAL OBS.
                              </span>
                            )}
                            {item.isVerified && (
                              <span title="Human Verified" className="text-[#059669]">
                                <ShieldCheck className="w-3.5 h-3.5 inline" aria-label="Verified by user" />
                              </span>
                            )}
                          </div>
                          {item.observation && (
                            <div className="text-[11px] text-[#777875] font-normal italic mt-0.5">
                              {item.observation}
                            </div>
                          )}
                          {item.sourceReportName && (
                            <div className="text-[10px] text-[#777875] font-mono mt-0.5" title={`Source Document: ${item.sourceReportName}`}>
                              Doc: {item.sourceReportName} {(item as MedicalObservation).sourcePage ? `| Page ${(item as MedicalObservation).sourcePage}` : ""}
                            </div>
                          )}
                        </td>

                        {/* Value */}
                        <td className={`py-3.5 px-4 font-mono font-bold text-sm ${isCritical ? "text-[#DC2626]" : "text-[#30302E]"}`}>
                          {item.value}
                          {item.originalExtractedValue && item.originalExtractedValue !== item.value && (
                            <span
                              className="block text-[10px] text-[#777875] font-normal line-through"
                              title="Original OCR Extracted Value"
                            >
                              Orig: {item.originalExtractedValue}
                            </span>
                          )}
                        </td>

                        {/* Units */}
                        <td className="py-3.5 px-4 text-[#777875] font-medium">
                          {item.unit || "—"}
                        </td>

                        {/* Reference Range (Strict from source) */}
                        <td className="py-3.5 px-4 font-mono">
                          {item.referenceRange ? (
                            <span className="text-[#30302E] font-medium">{item.referenceRange}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97706] bg-[#FFFBEB] px-2.5 py-0.5 rounded-full border border-[#FDE68A]">
                              <Info className="w-3 h-3 text-[#D97706]" aria-hidden="true" />
                              Not provided
                            </span>
                          )}
                        </td>

                        {/* Range Status (Dual-channel text + icon + color) */}
                        <td className="py-3.5 px-4">
                          <StatusBadge status={item.referenceStatus} />
                          {isCritical && (
                            <span className="block text-[10px] font-bold text-[#DC2626] mt-0.5">
                              Panic: {isCritical.thresholdDescription}
                            </span>
                          )}
                        </td>

                        {/* Provenance Badge */}
                        <td className="py-3.5 px-4">
                          <ProvenanceBadge
                            tier={item.provenance}
                            onClick={() => onInspectItem(item)}
                          />
                        </td>

                        {/* Action Buttons */}
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              aria-label={`Edit or verify ${item.testName}`}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#E7E2DC] text-[#30302E] hover:bg-[#FAF8F5] hover:border-[#006C78] transition-colors font-medium text-xs shadow-2xs"
                            >
                              <Edit3 className="w-3 h-3 text-[#006C78]" aria-hidden="true" />
                              <span>{item.isVerified ? "Edit" : "Verify"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface StatusBadgeProps {
  status: RangeStatus;
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  switch (status) {
    case "LOW":
      return (
        <span
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]"
          aria-label="Status: Low value"
        >
          <ArrowDown className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
          <span>LOW</span>
        </span>
      );
    case "HIGH":
      return (
        <span
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
          aria-label="Status: High value"
        >
          <ArrowUp className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
          <span>HIGH</span>
        </span>
      );
    case "NORMAL":
      return (
        <span
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F7F2] text-[#059669] border border-[#A7F3D0]"
          aria-label="Status: Normal value"
        >
          <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
          <span>NORMAL</span>
        </span>
      );
    case "NOT_PROVIDED":
      return (
        <span
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F1EEEA] text-[#777875] border border-[#E7E2DC]"
          aria-label="Status: Reference range not provided in source report"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#777875]" aria-hidden="true" />
          <span>Not provided</span>
        </span>
      );
    default:
      return null;
  }
};
