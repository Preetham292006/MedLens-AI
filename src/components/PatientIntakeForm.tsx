"use client";

import React, { useState } from "react";
import { PatientIntake, Medication } from "@/lib/types";
import { SYNTHETIC_PATIENTS, BLANK_PATIENT } from "@/lib/mockData";
import { User, Plus, Trash2, Sparkles, CheckCircle2, HeartPulse } from "lucide-react";
import {
  COMMON_SYMPTOMS,
  POPULAR_SYMPTOM_QUICK_CHIPS,
  COMMON_CONDITIONS,
  COMMON_ALLERGIES,
  getFilteredSuggestions,
} from "@/lib/clinicalDictionary";

interface PatientIntakeFormProps {
  patient: PatientIntake;
  onChange: (patient: PatientIntake) => void;
}

export const PatientIntakeForm: React.FC<PatientIntakeFormProps> = ({ patient, onChange }) => {
  const [newSymptom, setNewSymptom] = useState("");
  const [showSymptomSuggestions, setShowSymptomSuggestions] = useState(false);
  const [activeSymptomIndex, setActiveSymptomIndex] = useState(-1);

  const [newCondition, setNewCondition] = useState("");
  const [showConditionSuggestions, setShowConditionSuggestions] = useState(false);
  const [activeConditionIndex, setActiveConditionIndex] = useState(-1);

  const [newAllergy, setNewAllergy] = useState("");
  const [showAllergySuggestions, setShowAllergySuggestions] = useState(false);
  const [activeAllergyIndex, setActiveAllergyIndex] = useState(-1);

  const [newMedName, setNewMedName] = useState("");
  const [newMedDose, setNewMedDose] = useState("");

  const symptomSuggestions = getFilteredSuggestions(
    newSymptom,
    COMMON_SYMPTOMS,
    patient.symptoms
  );

  const conditionSuggestions = getFilteredSuggestions(
    newCondition,
    COMMON_CONDITIONS,
    patient.existingConditions
  );

  const allergySuggestions = getFilteredSuggestions(
    newAllergy,
    COMMON_ALLERGIES,
    patient.allergies
  );

  const addDirectSymptom = (symptomName: string) => {
    const trimmed = symptomName.trim();
    if (trimmed && !patient.symptoms.includes(trimmed)) {
      onChange({ ...patient, symptoms: [...patient.symptoms, trimmed] });
    }
    setNewSymptom("");
    setShowSymptomSuggestions(false);
    setActiveSymptomIndex(-1);
  };

  const addDirectCondition = (conditionName: string) => {
    const trimmed = conditionName.trim();
    if (trimmed && !patient.existingConditions.includes(trimmed)) {
      onChange({ ...patient, existingConditions: [...patient.existingConditions, trimmed] });
    }
    setNewCondition("");
    setShowConditionSuggestions(false);
    setActiveConditionIndex(-1);
  };

  const addDirectAllergy = (allergyName: string) => {
    const trimmed = allergyName.trim();
    if (trimmed && !patient.allergies.includes(trimmed)) {
      onChange({ ...patient, allergies: [...patient.allergies, trimmed] });
    }
    setNewAllergy("");
    setShowAllergySuggestions(false);
    setActiveAllergyIndex(-1);
  };

  const handleSelectPreset = (presetId: string) => {
    const selected = SYNTHETIC_PATIENTS.find((p) => p.id === presetId);
    if (selected) {
      onChange({ ...selected, createdAt: new Date().toISOString() });
    }
  };

  const addSymptom = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSymptom.trim()) {
      onChange({ ...patient, symptoms: [...patient.symptoms, newSymptom.trim()] });
      setNewSymptom("");
    }
  };

  const removeSymptom = (index: number) => {
    onChange({ ...patient, symptoms: patient.symptoms.filter((_, i) => i !== index) });
  };

  const addCondition = (e: React.FormEvent) => {
    e.preventDefault();
    if (newCondition.trim()) {
      onChange({
        ...patient,
        existingConditions: [...patient.existingConditions, newCondition.trim()],
      });
      setNewCondition("");
    }
  };

  const removeCondition = (index: number) => {
    onChange({
      ...patient,
      existingConditions: patient.existingConditions.filter((_, i) => i !== index),
    });
  };

  const addAllergy = (e: React.FormEvent) => {
    e.preventDefault();
    if (newAllergy.trim()) {
      onChange({ ...patient, allergies: [...patient.allergies, newAllergy.trim()] });
      setNewAllergy("");
    }
  };

  const removeAllergy = (index: number) => {
    onChange({
      ...patient,
      allergies: patient.allergies.filter((_, i) => i !== index),
    });
  };

  const addMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (newMedName.trim()) {
      const med: Medication = {
        name: newMedName.trim(),
        dosage: newMedDose.trim() || undefined,
      };
      onChange({ ...patient, medications: [...patient.medications, med] });
      setNewMedName("");
      setNewMedDose("");
    }
  };

  const removeMedication = (index: number) => {
    onChange({
      ...patient,
      medications: patient.medications.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="bg-white rounded-[22px] border border-[#E7E2DC] shadow-inner-card p-6 md:p-7 space-y-6 transition-all">
      {/* Header and Synthetic Presets */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E7E2DC]">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] flex-shrink-0">
            <User className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="section-intake" className="text-base font-bold text-[#30302E] tracking-tight">
              Patient Context & Demographics
            </h2>
            <p className="text-xs text-[#777875] mt-0.5">
              Demographic profile, symptoms, clinical history, and active medications
            </p>
          </div>
        </div>

        {/* Quick Synthetic Demo Patient Selectors */}
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-[11px] font-semibold text-[#777875] mr-1">Demo Profiles:</span>
          {SYNTHETIC_PATIENTS.map((p) => {
            const isSelected = patient.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-[#006C78] text-white shadow-xs"
                    : "bg-[#F1EEEA] text-[#30302E] hover:bg-[#EAE7E2]"
                }`}
              >
                {p.fullName.split(" ")[0]} ({p.age})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onChange(BLANK_PATIENT)}
            className="px-2.5 py-1 rounded-full text-xs font-semibold text-[#777875] hover:text-[#DC2626] hover:bg-[#F1EEEA] transition-colors"
            title="Clear all fields"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {/* Basic Demographics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="patient-name" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Patient Full Name / ID
            </label>
            <input
              id="patient-name"
              type="text"
              placeholder="e.g. DUMMY-9 or Jane Doe"
              value={patient.fullName}
              onChange={(e) => onChange({ ...patient, fullName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-white text-[#30302E] text-xs font-medium focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label htmlFor="patient-age" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Age (Years)
            </label>
            <input
              id="patient-age"
              type="number"
              min={0}
              max={120}
              placeholder="e.g. 22"
              value={patient.age === 0 ? "" : patient.age}
              onChange={(e) => {
                const val = e.target.value;
                onChange({ ...patient, age: val === "" ? 0 : parseInt(val, 10) || 0 });
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-white text-[#30302E] text-xs font-medium focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label htmlFor="patient-sex" className="block text-xs font-semibold text-[#30302E] mb-1.5">
              Biological Sex
            </label>
            <select
              id="patient-sex"
              value={patient.sex || "Prefer not to say"}
              onChange={(e) => onChange({ ...patient, sex: e.target.value as "Female" | "Male" | "Other" | "Prefer not to say" })}
              className="w-full px-3 py-2 rounded-xl border border-[#E7E2DC] bg-white text-[#30302E] text-xs font-medium focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none transition-colors cursor-pointer"
            >
              <option value="Prefer not to say">Prefer not to say</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* Symptoms & Conditions Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Symptoms */}
          <div className="p-4 rounded-2xl bg-[#F8F5F1] border border-[#E7E2DC]">
            <label className="block text-xs font-bold text-[#30302E] mb-2">
              Reported Symptoms
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5 min-h-[32px]">
              {patient.symptoms.map((sym, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DDF5F7] text-[#006C78] text-xs font-medium border border-[#B8EBF1]"
                >
                  {sym}
                  <button
                    type="button"
                    onClick={() => removeSymptom(idx)}
                    aria-label={`Remove symptom ${sym}`}
                    className="hover:text-[#075B68] p-0.5"
                  >
                    &times;
                  </button>
                </span>
              ))}
              {patient.symptoms.length === 0 && (
                <span className="text-xs text-[#777875] italic">No symptoms entered</span>
              )}
            </div>

            <div className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    role="combobox"
                    aria-expanded={showSymptomSuggestions && symptomSuggestions.length > 0}
                    aria-autocomplete="list"
                    aria-controls="symptom-suggestions-list"
                    placeholder="Add symptom (e.g. Fatigue, Dizziness)..."
                    value={newSymptom}
                    onFocus={() => setShowSymptomSuggestions(true)}
                    onChange={(e) => {
                      setNewSymptom(e.target.value);
                      setShowSymptomSuggestions(true);
                      setActiveSymptomIndex(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveSymptomIndex((prev) =>
                          prev < symptomSuggestions.length - 1 ? prev + 1 : 0
                        );
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveSymptomIndex((prev) =>
                          prev > 0 ? prev - 1 : symptomSuggestions.length - 1
                        );
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        if (
                          activeSymptomIndex >= 0 &&
                          activeSymptomIndex < symptomSuggestions.length
                        ) {
                          addDirectSymptom(symptomSuggestions[activeSymptomIndex]);
                        } else {
                          addSymptom(e);
                        }
                      } else if (e.key === "Escape") {
                        setShowSymptomSuggestions(false);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setShowSymptomSuggestions(false), 200);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-[#E7E2DC] bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none"
                  />
                  {showSymptomSuggestions && symptomSuggestions.length > 0 && (
                    <ul
                      id="symptom-suggestions-list"
                      role="listbox"
                      className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-xl border border-[#E7E2DC] shadow-inner-card py-1 max-h-48 overflow-y-auto text-xs"
                    >
                      <li className="px-2.5 py-1 text-[10px] uppercase font-bold text-[#777875] bg-[#F8F5F1] border-b border-[#E7E2DC] flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#006C78]" />
                        Suggested Clinical Symptoms
                      </li>
                      {symptomSuggestions.map((suggestion, idx) => (
                        <li
                          key={suggestion}
                          role="option"
                          aria-selected={idx === activeSymptomIndex}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addDirectSymptom(suggestion);
                          }}
                          className={`px-3 py-1.5 cursor-pointer flex items-center justify-between transition-colors ${
                            idx === activeSymptomIndex
                              ? "bg-[#DDF5F7] text-[#006C78] font-medium"
                              : "hover:bg-[#F1EEEA] text-[#30302E]"
                          }`}
                        >
                          <span>{suggestion}</span>
                          <span className="text-[10px] text-[#006C78] font-semibold">+ Add</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addSymptom}
                  aria-label="Add symptom"
                  className="px-3 py-1.5 bg-[#006C78] text-white hover:bg-[#075B68] rounded-xl text-xs font-semibold transition-colors"
                >
                  Add
                </button>
              </div>

              {/* Quick suggestion chips */}
              <div className="mt-2.5 pt-2 border-t border-[#E7E2DC] flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#777875] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#006C78]" /> Quick Add:
                </span>
                {POPULAR_SYMPTOM_QUICK_CHIPS.filter((s) => !patient.symptoms.includes(s))
                  .slice(0, 5)
                  .map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addDirectSymptom(chip)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#E7E2DC] hover:border-[#86DFF0] hover:bg-[#DDF5F7]/30 text-[11px] text-[#30302E] hover:text-[#006C78] transition-colors"
                      title={`Click to add ${chip}`}
                    >
                      <Plus className="w-2.5 h-2.5 text-[#006C78]" />
                      {chip}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* Existing Conditions */}
          <div className="p-4 rounded-2xl bg-[#F8F5F1] border border-[#E7E2DC]">
            <label className="block text-xs font-bold text-[#30302E] mb-2">
              Existing Medical Conditions
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5 min-h-[32px]">
              {patient.existingConditions.map((cond, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F1EEEA] text-[#30302E] text-xs font-medium border border-[#E7E2DC]"
                >
                  {cond}
                  <button
                    type="button"
                    onClick={() => removeCondition(idx)}
                    aria-label={`Remove condition ${cond}`}
                    className="hover:text-[#DC2626] p-0.5"
                  >
                    &times;
                  </button>
                </span>
              ))}
              {patient.existingConditions.length === 0 && (
                <span className="text-xs text-[#777875] italic">None reported</span>
              )}
            </div>

            <div className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    role="combobox"
                    aria-expanded={showConditionSuggestions && conditionSuggestions.length > 0}
                    aria-autocomplete="list"
                    aria-controls="condition-suggestions-list"
                    placeholder="Add condition (e.g. Hypertension)..."
                    value={newCondition}
                    onFocus={() => setShowConditionSuggestions(true)}
                    onChange={(e) => {
                      setNewCondition(e.target.value);
                      setShowConditionSuggestions(true);
                      setActiveConditionIndex(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveConditionIndex((prev) =>
                          prev < conditionSuggestions.length - 1 ? prev + 1 : 0
                        );
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveConditionIndex((prev) =>
                          prev > 0 ? prev - 1 : conditionSuggestions.length - 1
                        );
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        if (
                          activeConditionIndex >= 0 &&
                          activeConditionIndex < conditionSuggestions.length
                        ) {
                          addDirectCondition(conditionSuggestions[activeConditionIndex]);
                        } else {
                          addCondition(e);
                        }
                      } else if (e.key === "Escape") {
                        setShowConditionSuggestions(false);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setShowConditionSuggestions(false), 200);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-[#E7E2DC] bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none"
                  />
                  {showConditionSuggestions && conditionSuggestions.length > 0 && (
                    <ul
                      id="condition-suggestions-list"
                      role="listbox"
                      className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-xl border border-[#E7E2DC] shadow-inner-card py-1 max-h-48 overflow-y-auto text-xs"
                    >
                      <li className="px-2.5 py-1 text-[10px] uppercase font-bold text-[#777875] bg-[#F8F5F1] border-b border-[#E7E2DC] flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#006C78]" />
                        Suggested Conditions
                      </li>
                      {conditionSuggestions.map((suggestion, idx) => (
                        <li
                          key={suggestion}
                          role="option"
                          aria-selected={idx === activeConditionIndex}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addDirectCondition(suggestion);
                          }}
                          className={`px-3 py-1.5 cursor-pointer flex items-center justify-between transition-colors ${
                            idx === activeConditionIndex
                              ? "bg-[#F1EEEA] text-[#006C78] font-medium"
                              : "hover:bg-[#F1EEEA] text-[#30302E]"
                          }`}
                        >
                          <span>{suggestion}</span>
                          <span className="text-[10px] text-[#006C78] font-semibold">+ Add</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addCondition}
                  aria-label="Add condition"
                  className="px-3 py-1.5 bg-[#006C78] text-white hover:bg-[#075B68] rounded-xl text-xs font-semibold transition-colors"
                >
                  Add
                </button>
              </div>

              {/* Quick condition chips */}
              <div className="mt-2.5 pt-2 border-t border-[#E7E2DC] flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#777875] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#006C78]" /> Quick Add:
                </span>
                {COMMON_CONDITIONS.filter((c) => !patient.existingConditions.includes(c))
                  .slice(0, 4)
                  .map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addDirectCondition(chip)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#E7E2DC] hover:border-[#86DFF0] hover:bg-[#DDF5F7]/30 text-[11px] text-[#30302E] transition-colors"
                      title={`Click to add ${chip}`}
                    >
                      <Plus className="w-2.5 h-2.5 text-[#006C78]" />
                      {chip}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>

        {/* Allergies and Medications Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Allergies */}
          <div className="p-4 rounded-2xl bg-[#F8F5F1] border border-[#E7E2DC]">
            <label className="block text-xs font-bold text-[#30302E] mb-2">
              Known Allergies
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5 min-h-[32px]">
              {patient.allergies.map((allg, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFE8DE] text-[#B91C1C] text-xs font-medium border border-[#FECACA]"
                >
                  {allg}
                  <button
                    type="button"
                    onClick={() => removeAllergy(idx)}
                    aria-label={`Remove allergy ${allg}`}
                    className="hover:text-red-950 p-0.5"
                  >
                    &times;
                  </button>
                </span>
              ))}
              {patient.allergies.length === 0 && (
                <span className="text-xs text-[#777875] italic">No known drug allergies (NKDA)</span>
              )}
            </div>

            <div className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    role="combobox"
                    aria-expanded={showAllergySuggestions && allergySuggestions.length > 0}
                    aria-autocomplete="list"
                    aria-controls="allergy-suggestions-list"
                    placeholder="Add allergy (e.g. Penicillin)..."
                    value={newAllergy}
                    onFocus={() => setShowAllergySuggestions(true)}
                    onChange={(e) => {
                      setNewAllergy(e.target.value);
                      setShowAllergySuggestions(true);
                      setActiveAllergyIndex(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveAllergyIndex((prev) =>
                          prev < allergySuggestions.length - 1 ? prev + 1 : 0
                        );
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveAllergyIndex((prev) =>
                          prev > 0 ? prev - 1 : allergySuggestions.length - 1
                        );
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        if (
                          activeAllergyIndex >= 0 &&
                          activeAllergyIndex < allergySuggestions.length
                        ) {
                          addDirectAllergy(allergySuggestions[activeAllergyIndex]);
                        } else {
                          addAllergy(e);
                        }
                      } else if (e.key === "Escape") {
                        setShowAllergySuggestions(false);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setShowAllergySuggestions(false), 200);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-[#E7E2DC] bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none"
                  />
                  {showAllergySuggestions && allergySuggestions.length > 0 && (
                    <ul
                      id="allergy-suggestions-list"
                      role="listbox"
                      className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-xl border border-[#E7E2DC] shadow-inner-card py-1 max-h-48 overflow-y-auto text-xs"
                    >
                      <li className="px-2.5 py-1 text-[10px] uppercase font-bold text-[#777875] bg-[#F8F5F1] border-b border-[#E7E2DC] flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#DC2626]" />
                        Suggested Allergies
                      </li>
                      {allergySuggestions.map((suggestion, idx) => (
                        <li
                          key={suggestion}
                          role="option"
                          aria-selected={idx === activeAllergyIndex}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addDirectAllergy(suggestion);
                          }}
                          className={`px-3 py-1.5 cursor-pointer flex items-center justify-between transition-colors ${
                            idx === activeAllergyIndex
                              ? "bg-[#FFE8DE] text-[#B91C1C] font-medium"
                              : "hover:bg-[#F1EEEA] text-[#30302E]"
                          }`}
                        >
                          <span>{suggestion}</span>
                          <span className="text-[10px] text-[#DC2626] font-semibold">+ Add</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addAllergy}
                  aria-label="Add allergy"
                  className="px-3 py-1.5 bg-[#006C78] text-white hover:bg-[#075B68] rounded-xl text-xs font-semibold transition-colors"
                >
                  Add
                </button>
              </div>

              {/* Quick allergy chips */}
              <div className="mt-2.5 pt-2 border-t border-[#E7E2DC] flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#777875] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#DC2626]" /> Quick Add:
                </span>
                {COMMON_ALLERGIES.filter((a) => !patient.allergies.includes(a))
                  .slice(0, 4)
                  .map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addDirectAllergy(chip)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#E7E2DC] hover:border-[#FECACA] hover:bg-[#FFE8DE]/40 text-[11px] text-[#30302E] hover:text-[#DC2626] transition-colors"
                      title={`Click to add ${chip}`}
                    >
                      <Plus className="w-2.5 h-2.5 text-[#DC2626]" />
                      {chip}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* Medications */}
          <div className="p-4 rounded-2xl bg-[#F8F5F1] border border-[#E7E2DC]">
            <label className="block text-xs font-bold text-[#30302E] mb-2">
              Active Medications & Supplements
            </label>
            <div className="space-y-1.5 mb-2.5 min-h-[32px]">
              {patient.medications.map((med, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white border border-[#E7E2DC] text-xs shadow-2xs"
                >
                  <span className="font-semibold text-[#30302E]">{med.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#777875] text-[11px]">{med.dosage || "Dose unstated"}</span>
                    <button
                      type="button"
                      onClick={() => removeMedication(idx)}
                      aria-label={`Remove medication ${med.name}`}
                      className="text-[#777875] hover:text-[#DC2626] transition-colors p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
              {patient.medications.length === 0 && (
                <span className="text-xs text-[#777875] italic">No active medications recorded</span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Medication name..."
                value={newMedName}
                onChange={(e) => setNewMedName(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-xl border border-[#E7E2DC] bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none"
              />
              <input
                type="text"
                placeholder="Dosage (e.g. 500mg)..."
                value={newMedDose}
                onChange={(e) => setNewMedDose(e.target.value)}
                className="w-full sm:w-32 px-2.5 py-1.5 text-xs rounded-xl border border-[#E7E2DC] bg-white focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78] focus:outline-none"
              />
              <button
                type="button"
                onClick={addMedication}
                aria-label="Add medication"
                className="px-3 py-1.5 bg-[#006C78] text-white hover:bg-[#075B68] rounded-xl text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Clinical Intake Provenance Stamp */}
        <div className="flex items-center justify-between pt-3 border-t border-[#E7E2DC] text-xs text-[#777875]">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#006C78]" aria-hidden="true" />
            <span>
              Intake Data Origin: <strong className="text-[#006C78]">Patient Provided</strong> (Subjective clinical history)
            </span>
          </div>
          <span className="text-[11px]">Recorded: {new Date(patient.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
};
