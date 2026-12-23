"use client";

import React, { useState } from "react";
import { LabResult } from "@/lib/types";
import { evaluateReferenceStatus } from "@/lib/rangeEngine";
import { Check, X, ShieldAlert, Edit3 } from "lucide-react";

interface VerificationModalProps {
  item: LabResult | null;
  onClose: () => void;
  onSave: (updatedItem: LabResult) => void;
}

export const VerificationModal: React.FC<VerificationModalProps> = ({ item, onClose, onSave }) => {
  if (!item) return null;

  const [testName, setTestName] = useState(item.testName);
  const [value, setValue] = useState(item.value);
  const [unit, setUnit] = useState(item.unit);
  const [referenceRange, setReferenceRange] = useState(item.referenceRange || "");
  const [observation, setObservation] = useState(item.observation || "");
  const [verifierName, setVerifierName] = useState("Clinician / Reviewer");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    // Re-evaluate reference range deterministically
    const evalResult = evaluateReferenceStatus(value, referenceRange || null);

    const auditTrail = [...(item.auditTrail || [])];
    if (value !== item.value) {
      auditTrail.push({
        field: "value",
        originalValue: item.value,
        newValue: value,
        verifiedBy: verifierName,
        timestamp: new Date().toISOString(),
      });
    }
    if (referenceRange !== (item.referenceRange || "")) {
      auditTrail.push({
        field: "referenceRange",
        originalValue: item.referenceRange || "Not provided",
        newValue: referenceRange || "Not provided",
        verifiedBy: verifierName,
        timestamp: new Date().toISOString(),
      });
    }

    const updated: LabResult = {
      ...item,
      testName,
      value,
      numericValue: evalResult.numericVal,
      unit,
      referenceRange: evalResult.normalizedRange,
      referenceStatus: evalResult.status,
      observation,
      isVerified: true,
      verifiedBy: verifierName,
      verifiedAt: new Date().toISOString(),
      provenance: "USER_VERIFIED",
      originalExtractedValue: item.originalExtractedValue || item.value,
      auditTrail,
    };

    onSave(updated);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#30302E]/30 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in-glide"
    >
      <div className="bg-white rounded-[24px] max-w-lg w-full shadow-inner-modal border border-[#E7E2DC] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78]">
              <Edit3 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="modal-headline" className="font-bold text-[#30302E] text-base tracking-tight">
                Human Review & Clinical Verification
              </h3>
              <p className="text-xs text-[#777875]">Inspect source extraction and calibrate clinical bounds</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="text-[#777875] hover:text-[#30302E] p-1.5 rounded-full hover:bg-[#F1EEEA] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
          <div className="bg-[#FFF4ED] border border-[#FFE0D0] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#4A3528]">
            <ShieldAlert className="w-4 h-4 text-[#D97706] mt-0.5 flex-shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              AI extraction is treated as draft evidence. Verifying this record updates its provenance to <strong>Verified by User</strong> and preserves an immutable audit trail.
            </p>
          </div>

          <div>
            <label htmlFor="edit-test-name" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Test Name
            </label>
            <input
              id="edit-test-name"
              type="text"
              required
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs font-medium focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-value" className="block text-xs font-semibold text-[#30302E] mb-1.5">
                Value <span className="text-[#777875] font-normal">(Raw / Measured)</span>
              </label>
              <input
                id="edit-value"
                type="text"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs font-mono font-bold focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label htmlFor="edit-unit" className="block text-xs font-semibold text-[#30302E] mb-1.5">
                Unit
              </label>
              <input
                id="edit-unit"
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g. g/dL, mg/dL"
                className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="edit-ref-range" className="block text-xs font-semibold text-[#30302E]">
                Source Reference Range
              </label>
              <span className="text-[10px] text-[#777875]">Strictly from physical report</span>
            </div>
            <input
              id="edit-ref-range"
              type="text"
              placeholder="e.g. 12.0 - 15.5 or < 200"
              value={referenceRange}
              onChange={(e) => setReferenceRange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs font-mono focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label htmlFor="edit-observation" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Reviewer Notes / Clinical Observation
            </label>
            <input
              id="edit-observation"
              type="text"
              placeholder="Optional notes regarding sample hemolysis, patient fasting state, etc."
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label htmlFor="edit-verifier" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Verifier Identity
            </label>
            <input
              id="edit-verifier"
              type="text"
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-[#FAF8F5] text-[#30302E] text-xs focus:bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#E7E2DC]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#E7E2DC] text-[#777875] hover:text-[#30302E] hover:bg-[#FAF8F5] text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white text-xs font-bold shadow-xs transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Verify & Save</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
