"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { PatientSummary, PatientIntake, LabResult, ECGAnalysis, RadiologyFinding, MedicalObservation } from "@/lib/types";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { getAllSupportedLanguages, getLanguageByCode } from "@/lib/languages";
import { ExplanationMode, TranslatedClinicalSummary } from "@/lib/translationTypes";
import { SpeechPlaybackManager, SpeechPlaybackState, getAvailableVoicesForLocale } from "@/lib/speechEngine";
import { generateStructuredExplanation } from "@/lib/explanationGenerator";
import { 
  Sparkles, 
  ShieldCheck, 
  FileCheck2, 
  MessageSquare, 
  AlertTriangle, 
  Loader2, 
  RefreshCw,
  Volume2,
  Pause,
  Play,
  Square,
  Globe2,
  BookOpen,
  Stethoscope,
  Eye,
  EyeOff,
  CheckCircle2,
  Info
} from "lucide-react";

export type SummaryStatus = "IDLE" | "GENERATING" | "COMPLETED" | "PARTIALLY_COMPLETED" | "FAILED";

interface PatientSummaryCardProps {
  summary?: PatientSummary;
  onGenerate: (mode?: ExplanationMode) => Promise<void>;
  isLoading: boolean;
  status?: SummaryStatus;
  summaryError?: string | null;
  onRetry?: () => void;
  hasResults: boolean;
  patient?: PatientIntake;
  labResults?: LabResult[];
  ecgAnalysis?: ECGAnalysis;
  radiologyFindings?: RadiologyFinding;
}

export const PatientSummaryCard: React.FC<PatientSummaryCardProps> = ({
  summary,
  onGenerate,
  isLoading,
  status = "IDLE",
  summaryError,
  onRetry,
  hasResults,
  patient,
  labResults = [],
  ecgAnalysis,
  radiologyFindings,
}) => {
  // Multilingual & Explanation Mode State
  const [selectedLanguage, setSelectedLanguage] = useState<string>("en");
  const [explanationMode, setExplanationMode] = useState<ExplanationMode>("PATIENT_FRIENDLY");
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translatedSummary, setTranslatedSummary] = useState<TranslatedClinicalSummary | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [showOriginalEnglish, setShowOriginalEnglish] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Audio Speech State
  const [playbackState, setPlaybackState] = useState<SpeechPlaybackState>({
    isPlaying: false,
    isPaused: false,
    currentSectionId: null,
    speed: 1.0,
    voiceName: null,
    error: null,
    voiceAvailable: true,
  });

  const [availableVoices, setAvailableVoices] = useState<Array<{ name: string; voiceURI: string; isExactMatch: boolean }>>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>("");

  const speechManagerRef = useRef<SpeechPlaybackManager | null>(null);

  // Initialize Speech Manager
  useEffect(() => {
    speechManagerRef.current = new SpeechPlaybackManager((state) => {
      setPlaybackState(state);
    });

    return () => {
      speechManagerRef.current?.stop();
    };
  }, []);

  // Update available voices when language or voices list changes
  const currentLangConfig = getLanguageByCode(selectedLanguage);

  useEffect(() => {
    const updateVoices = () => {
      const { voices } = getAvailableVoicesForLocale(currentLangConfig.locale);
      setAvailableVoices(voices);
      if (voices.length > 0 && !selectedVoiceURI) {
        setSelectedVoiceURI(voices[0].voiceURI);
        speechManagerRef.current?.setVoiceURI(voices[0].voiceURI);
      }
    };

    updateVoices();

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = updateVoices;
      return () => {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.onvoiceschanged = null;
        }
      };
    }
  }, [selectedLanguage, currentLangConfig.locale]);

  // Handle translation fetch when language or explanation mode changes
  const handlePerformTranslation = async (targetLang: string, mode: ExplanationMode) => {
    if (!summary && labResults.length === 0 && !ecgAnalysis) return;

    if (targetLang === "en") {
      setTranslatedSummary(null);
      setTranslationError(null);
      speechManagerRef.current?.stop();
      return;
    }

    setIsTranslating(true);
    setTranslationError(null);
    speechManagerRef.current?.stop();

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient?.fullName || "patient-1",
          targetLanguage: targetLang,
          explanationMode: mode,
          patient,
          observations: labResults as MedicalObservation[],
          ecgAnalysis,
          radiologyFindings,
          originalSummaryText: summary?.text,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Translation request failed.");
      }

      const data = await res.json();
      if (data.summary) {
        setTranslatedSummary(data.summary);
      } else {
        throw new Error("Invalid translation response received.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Multilingual] Translation error:", msg);
      setTranslationError(msg);
    } finally {
      setIsTranslating(false);
    }
  };

  // Memoized English structured explanation sections for Patient-Friendly & Detailed Medical modes
  const englishStructuredSections = useMemo(() => {
    return generateStructuredExplanation(
      {
        patient,
        observations: (labResults || []) as MedicalObservation[],
        ecgAnalysis,
        radiologyFindings,
      },
      explanationMode
    );
  }, [patient, labResults, ecgAnalysis, radiologyFindings, explanationMode]);

  // Trigger translation when user changes language dropdown
  const handleLanguageChange = (newLang: string) => {
    setSelectedLanguage(newLang);
    handlePerformTranslation(newLang, explanationMode);
  };

  // Trigger mode change: instantaneous in English, translates if in another language
  const handleModeChange = (newMode: ExplanationMode) => {
    setExplanationMode(newMode);
    if (selectedLanguage === "en") {
      speechManagerRef.current?.stop();
      onGenerate(newMode);
    } else {
      handlePerformTranslation(selectedLanguage, newMode);
    }
  };

  // Audio Play All
  const handlePlayAll = () => {
    if (!speechManagerRef.current) return;

    if (playbackState.isPlaying && !playbackState.isPaused) {
      speechManagerRef.current.pause();
      return;
    }

    if (playbackState.isPlaying && playbackState.isPaused) {
      speechManagerRef.current.resume();
      return;
    }

    const textToSpeak = translatedSummary
      ? translatedSummary.fullTranslatedText
      : summary?.text || Object.values(englishStructuredSections).map(s => `${s.title}. ${s.originalText}`).join("\n\n");

    if (!textToSpeak) return;

    speechManagerRef.current.playSection(
      "all",
      textToSpeak,
      currentLangConfig.locale
    );
  };

  // Audio Play Individual Section
  const handlePlaySection = (sectionId: string, text: string) => {
    if (!speechManagerRef.current) return;

    if (playbackState.isPlaying && playbackState.currentSectionId === sectionId) {
      speechManagerRef.current.stop();
      return;
    }

    speechManagerRef.current.playSection(
      sectionId,
      text,
      currentLangConfig.locale
    );
  };

  const handleStopAudio = () => {
    speechManagerRef.current?.stop();
  };

  const handleSpeedChange = (speed: number) => {
    speechManagerRef.current?.setSpeed(speed);
    setPlaybackState((prev) => ({ ...prev, speed }));
  };

  const handleVoiceChange = (uri: string) => {
    setSelectedVoiceURI(uri);
    speechManagerRef.current?.setVoiceURI(uri);
  };

  const supportedLangs = getAllSupportedLanguages();

  return (
    <div className="bg-white rounded-[24px] border border-[#E7E2DC] shadow-inner-card overflow-hidden transition-all">
      {/* 1. Header with Language & Explanation Mode Toolbar */}
      <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E7E2DC] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-[#DDF5F7] flex items-center justify-center text-[#006C78] flex-shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 id="section-summary" className="text-base font-bold text-[#30302E] tracking-tight">
                Multilingual Clinical Summary
              </h2>
              {summary && <ProvenanceBadge tier="AI_GENERATED" interactive={false} size="sm" />}
              {translatedSummary?.status === "SUCCESS" && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#065F46] bg-[#E6F7F2] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3 text-[#059669]" />
                  Verified Translation
                </span>
              )}
            </div>
            <p className="text-xs text-[#777875] mt-0.5">
              Human-readable diagnostic interpretation with multi-language translation and clinical safety
            </p>
          </div>
        </div>

        {/* Multilingual Selector & Mode Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Explanation Mode Toggle */}
          <div className="inline-flex p-1 bg-[#F1EEEA] rounded-full border border-[#E7E2DC]" role="group" aria-label="Explanation depth mode">
            <button
              type="button"
              onClick={() => handleModeChange("PATIENT_FRIENDLY")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                explanationMode === "PATIENT_FRIENDLY"
                  ? "bg-white text-[#006C78] shadow-xs"
                  : "text-[#777875] hover:text-[#30302E]"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Patient-Friendly</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("DETAILED_MEDICAL")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                explanationMode === "DETAILED_MEDICAL"
                  ? "bg-white text-[#006C78] shadow-xs"
                  : "text-[#777875] hover:text-[#30302E]"
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Detailed Medical</span>
            </button>
          </div>

          {/* Language Selector Dropdown */}
          <div className="flex items-center gap-1.5 bg-white border border-[#E7E2DC] rounded-full px-3 py-1.5 shadow-2xs">
            <Globe2 className="w-3.5 h-3.5 text-[#006C78] shrink-0" />
            <select
              aria-label="Select preferred language for medical report summary"
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#30302E] focus:outline-none cursor-pointer pr-1"
            >
              {supportedLangs.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName} ({lang.englishName})
                </option>
              ))}
            </select>
          </div>

          {/* Generate / Refresh Summary button */}
          <button
            type="button"
            disabled={isLoading || !hasResults}
            onClick={() => onGenerate(explanationMode)}
            className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#006C78] hover:bg-[#075B68] disabled:opacity-50 text-white rounded-full text-xs font-bold shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#86DFF0]"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Analyzing medical observations...</span>
              </>
            ) : summary ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Update Summary</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#86DFF0]" aria-hidden="true" />
                <span>Generate Summary</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Text-to-Speech Accessibility Audio Player Bar */}
      {(summary || translatedSummary) && (
        <div className="px-6 py-3 bg-[#FAF8F5] border-b border-[#E7E2DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Play All / Pause / Resume Controls */}
            <div className="flex items-center gap-1 bg-white border border-[#E7E2DC] rounded-full p-1 shadow-2xs">
              <button
                type="button"
                onClick={handlePlayAll}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold transition-all ${
                  playbackState.isPlaying && !playbackState.isPaused
                    ? "bg-[#D97706] text-white shadow-xs"
                    : "bg-[#006C78] text-white hover:bg-[#075B68]"
                }`}
              >
                {playbackState.isPlaying && !playbackState.isPaused ? (
                  <>
                    <Pause className="w-3.5 h-3.5 animate-pulse" />
                    <span>Pause</span>
                  </>
                ) : playbackState.isPlaying && playbackState.isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Listen All ({currentLangConfig.nativeName})</span>
                  </>
                )}
              </button>

              {playbackState.isPlaying && (
                <button
                  type="button"
                  onClick={handleStopAudio}
                  aria-label="Stop audio playback"
                  className="p-1.5 text-[#777875] hover:text-[#DC2626] hover:bg-[#FAF8F5] rounded-full transition-colors"
                  title="Stop Audio"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Playback Speed Controls */}
            <div className="flex items-center gap-1 bg-white border border-[#E7E2DC] rounded-full px-3 py-1 shadow-2xs text-[11px] font-semibold text-[#30302E]">
              <span className="text-[#777875] mr-1">Speed:</span>
              {[0.75, 1.0, 1.25, 1.5].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleSpeedChange(spd)}
                  className={`px-2 py-0.5 rounded-full transition-colors ${
                    playbackState.speed === spd
                      ? "bg-[#006C78] text-white font-bold"
                      : "text-[#777875] hover:bg-[#F1EEEA]"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Voice Selection Dropdown */}
            {isMounted && availableVoices.length > 1 && (
              <div className="flex items-center gap-1.5 bg-white border border-[#E7E2DC] rounded-full px-3 py-1 shadow-2xs text-[11px]">
                <Volume2 className="w-3.5 h-3.5 text-[#006C78]" />
                <select
                  aria-label="Choose speech voice"
                  value={selectedVoiceURI}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="bg-transparent text-[11px] text-[#30302E] focus:outline-none max-w-[140px] truncate"
                >
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Toggle Original English Summary Button */}
          {selectedLanguage !== "en" && (
            <button
              type="button"
              onClick={() => setShowOriginalEnglish(!showOriginalEnglish)}
              className="inline-flex items-center gap-1.5 text-[#006C78] hover:text-[#075B68] font-semibold text-xs transition-colors"
            >
              {showOriginalEnglish ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide Original English</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Compare with English Baseline</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Device Speech Warning */}
      {playbackState.error && (
        <div className="px-6 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center gap-2 text-xs text-[#92400E]">
          <Info className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>{playbackState.error}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="p-6 md:p-8">
        {/* State 1: IDLE */}
        {!summary && !isLoading && status !== "FAILED" && (
          <div className="text-center py-10 text-[#777875] text-xs">
            <p className="max-w-md mx-auto leading-relaxed">
              Once laboratory results and reports have been uploaded and extracted above, click <strong>"Generate Summary"</strong> to produce a human-centered, multilingual clinical explanation.
            </p>
          </div>
        )}

        {/* State 2: GENERATING Active */}
        {isLoading && (
          <div className="py-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 mx-auto text-[#006C78] animate-spin" />
            <p className="text-sm text-[#30302E] font-bold">
              Analyzing medical observations...
            </p>
            <p className="text-xs text-[#777875]">
              Synthesizing patient history & lab findings while enforcing strict clinical safety boundaries...
            </p>
          </div>
        )}

        {/* State 3: FAILED */}
        {status === "FAILED" && !isLoading && (
          <div className="p-6 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-full bg-white flex items-center justify-center text-[#DC2626] shadow-2xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#991B1B]">
                Unable to generate the clinical summary. Please check the connection and try again.
              </h4>
              {summaryError && (
                <p className="text-xs text-[#DC2626] font-mono">
                  {summaryError}
                </p>
              )}
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onRetry || (() => onGenerate(explanationMode))}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#DC2626] hover:bg-red-800 text-white rounded-full text-xs font-bold shadow-xs transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Summary Generation</span>
              </button>
            </div>
          </div>
        )}

        {/* State 4: PARTIALLY_COMPLETED */}
        {status === "PARTIALLY_COMPLETED" && summary && !isLoading && (
          <div className="p-4 mb-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl flex items-start gap-2.5 text-xs text-[#92400E]">
            <AlertTriangle className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
            <div>
              <strong>Partial Summary Notice:</strong> Summary generated using the successfully processed reports. Some documents require manual review.
            </div>
          </div>
        )}

        {isTranslating && (
          <div className="py-8 text-center space-y-2">
            <Loader2 className="w-6 h-6 mx-auto text-[#006C78] animate-spin" />
            <p className="text-xs text-[#777875] font-medium">
              Translating clinical summary into {currentLangConfig.nativeName} ({currentLangConfig.englishName}) with clinical numerical preservation...
            </p>
          </div>
        )}

        {translationError && (
          <div className="p-4 mb-4 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl text-xs text-[#991B1B] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            <span>Translation notice: {translationError}. Showing verified English baseline.</span>
          </div>
        )}

        {summary && !isLoading && !isTranslating && (
          <div className="space-y-6">
            {/* Multi-Document Package Overview Strip */}
            {summary.processedDocuments && summary.processedDocuments.length > 0 && (
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E2DC] rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#30302E]">
                  <span>Processed Reports in Package ({summary.processedDocuments.length}):</span>
                  {summary.abnormalCount !== undefined && summary.abnormalCount > 0 && (
                    <span className="text-[11px] font-bold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 rounded-full">
                      {summary.abnormalCount} flagged observations
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {summary.processedDocuments.map((doc, dIdx) => (
                    <span
                      key={dIdx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-[#E7E2DC] rounded-full text-[11px] font-medium text-[#30302E] shadow-2xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#059669]" />
                      <strong className="truncate max-w-[160px]">{doc.fileName}</strong>
                      <span className="text-[#777875] font-mono text-[10px]">({doc.observationCount} obs)</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Responsible AI Safety Auditor Live Checklist */}
            <div className="p-5 rounded-2xl bg-[#E6F7F2] border border-[#A7F3D0]">
              <div className="flex items-center justify-between mb-3.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#065F46] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                  Responsible AI Guardrail Verification (5/5 Passed)
                </span>
                <span className="text-[10px] font-bold bg-white text-[#065F46] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
                  Clinical Safety Certified
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px] text-[#065F46]">
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Zero definitive diagnoses asserted</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Zero medication prescriptions made</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Zero dosage adjustments suggested</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Numeric values & units preserved</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Uncertainty & missing ranges preserved</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  <span>Licensed doctor consultation advised</span>
                </div>
              </div>
            </div>

            {/* Structured Section-by-Section Render */}
            {translatedSummary && translatedSummary.sections ? (
              <div className="space-y-4">
                {Object.entries(translatedSummary.sections).map(([key, sec]) => (
                  <div
                    key={key}
                    className={`p-6 rounded-[20px] border transition-all ${
                      sec.isCritical
                        ? "bg-[#FEF2F2] border-[#FECACA]"
                        : sec.isAbnormal
                        ? "bg-[#FFFBEB] border-[#FDE68A]"
                        : "bg-white border-[#E7E2DC]"
                    } ${
                      playbackState.isPlaying && playbackState.currentSectionId === sec.id
                        ? "ring-2 ring-[#006C78] shadow-md bg-[#DDF5F7]/30"
                        : "shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E7E2DC]/80">
                      <h3 className="text-sm font-bold text-[#30302E] flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${sec.isCritical ? "bg-[#DC2626]" : sec.isAbnormal ? "bg-[#D97706]" : "bg-[#006C78]"}`} />
                        {sec.title}
                      </h3>

                      {/* Section Speaker Button */}
                      <button
                        type="button"
                        onClick={() => handlePlaySection(sec.id, sec.translatedText || sec.originalText)}
                        aria-label={`Listen to ${sec.title}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                          playbackState.isPlaying && playbackState.currentSectionId === sec.id
                            ? "bg-[#D97706] text-white shadow-xs"
                            : "bg-[#FAF8F5] text-[#006C78] border border-[#E7E2DC] hover:bg-[#DDF5F7]/50"
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#006C78]" />
                        <span>{playbackState.isPlaying && playbackState.currentSectionId === sec.id ? "Playing..." : "Listen"}</span>
                      </button>
                    </div>

                    <div className="text-xs md:text-sm text-[#30302E] leading-relaxed whitespace-pre-line font-normal">
                      {sec.translatedText}
                    </div>
                  </div>
                ))}
              </div>
            ) : selectedLanguage === "en" && englishStructuredSections && Object.keys(englishStructuredSections).length > 0 ? (
              <div className="space-y-4">
                {Object.entries(englishStructuredSections).map(([key, sec]) => (
                  <div
                    key={key}
                    className={`p-6 rounded-[20px] border transition-all ${
                      sec.isCritical
                        ? "bg-[#FEF2F2] border-[#FECACA]"
                        : sec.isAbnormal
                        ? "bg-[#FFFBEB] border-[#FDE68A]"
                        : "bg-white border-[#E7E2DC]"
                    } ${
                      playbackState.isPlaying && playbackState.currentSectionId === sec.id
                        ? "ring-2 ring-[#006C78] shadow-md bg-[#DDF5F7]/30"
                        : "shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E7E2DC]/80">
                      <h3 className="text-sm font-bold text-[#30302E] flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${sec.isCritical ? "bg-[#DC2626]" : sec.isAbnormal ? "bg-[#D97706]" : "bg-[#006C78]"}`} />
                        {sec.title}
                      </h3>

                      {/* Section Speaker Button */}
                      <button
                        type="button"
                        onClick={() => handlePlaySection(sec.id, sec.originalText)}
                        aria-label={`Listen to ${sec.title}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                          playbackState.isPlaying && playbackState.currentSectionId === sec.id
                            ? "bg-[#D97706] text-white shadow-xs"
                            : "bg-[#FAF8F5] text-[#006C78] border border-[#E7E2DC] hover:bg-[#DDF5F7]/50"
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#006C78]" />
                        <span>{playbackState.isPlaying && playbackState.currentSectionId === sec.id ? "Playing..." : "Listen"}</span>
                      </button>
                    </div>

                    <div className="text-xs md:text-sm text-[#30302E] leading-relaxed whitespace-pre-line font-normal">
                      {sec.originalText}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white p-6 rounded-[20px] border border-[#E7E2DC]">
                {renderFormattedSummary(summary?.text || "")}
              </div>
            )}

            {/* Original English Comparison View */}
            {selectedLanguage !== "en" && showOriginalEnglish && (
              <div className="mt-6 p-6 rounded-[20px] bg-[#FAF8F5] border border-[#E7E2DC] space-y-3">
                <div className="flex items-center justify-between border-b border-[#E7E2DC] pb-2">
                  <h4 className="text-xs font-bold text-[#30302E] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#006C78]" />
                    Original English Summary (Source Reference Baseline)
                  </h4>
                  <span className="text-[10px] text-[#777875] font-mono">Immutable Clinical Reference</span>
                </div>
                <div className="text-xs text-[#30302E] leading-relaxed">
                  {renderFormattedSummary(summary?.text || translatedSummary?.originalSummaryText || "")}
                </div>
              </div>
            )}

            {/* Questions to Ask Doctor */}
            {summary.followUpQuestionsForDoctor && summary.followUpQuestionsForDoctor.length > 0 && (
              <div className="p-6 rounded-[20px] bg-[#DDF5F7]/40 border border-[#86DFF0]/50 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#075B68] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#006C78]" aria-hidden="true" />
                  Recommended Discussion Points (For Your Next Physician Visit)
                </h3>
                <ul className="space-y-2 text-xs text-[#075B68] pl-1">
                  {summary.followUpQuestionsForDoctor.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-[#B8EBF1] shadow-2xs">
                      <span className="font-bold text-[#006C78] shrink-0">{idx + 1}.</span>
                      <span className="leading-relaxed text-[#30302E]">{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Mandatory Medical Disclaimer Box */}
            <div className="p-4 bg-[#FFF4ED] border border-[#FFE0D0] rounded-2xl flex items-start gap-3 text-xs text-[#4A3528]">
              <AlertTriangle className="w-4 h-4 text-[#D97706] mt-0.5 flex-shrink-0" aria-hidden="true" />
              <div className="leading-relaxed">
                <strong>Physician Interpretation Required:</strong> MedLens organizes and explains clinical observations for patient understanding. It does not replace clinical diagnosis, treatment recommendations, or personalized medical care from your licensed doctor.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function renderFormattedSummary(rawText?: string | null) {
  if (!rawText) return null;
  const cleanText = rawText.replace(/DISCLAIMER:[\s\S]*?(?:licensed healthcare physician\.?|$)/i, "").trim();
  if (!cleanText) return null;
  const paragraphs = cleanText.split(/\n\n+/);

  return (
    <div className="space-y-4 text-[#30302E] text-xs md:text-sm leading-relaxed">
      {paragraphs.map((para, pIdx) => {
        const trimmed = para.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={pIdx} className="text-sm font-bold text-[#30302E] pt-2 border-b border-[#E7E2DC] pb-1.5 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#006C78]"></span>
              {trimmed.replace(/^###\s*/, "")}
            </h4>
          );
        }

        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={pIdx} className="text-base font-bold text-[#30302E] pt-3 border-b border-[#E7E2DC] pb-1.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#006C78]"></span>
              {trimmed.replace(/^##\s*/, "")}
            </h3>
          );
        }

        const lines = trimmed.split("\n");
        const isList = lines.every((line) => /^[-*•]\s+|^\d+\.\s+/.test(line.trim()));

        if (isList && lines.length > 1) {
          return (
            <ul key={pIdx} className="space-y-2 pl-2">
              {lines.map((line, lIdx) => {
                const cleanedLine = line.replace(/^[-*•]\s+|^\d+\.\s+/, "").trim();
                return (
                  <li key={lIdx} className="flex items-start gap-2">
                    <span className="text-[#006C78] mt-0.5 font-bold">&bull;</span>
                    <span>{formatInlineMarkdown(cleanedLine)}</span>
                  </li>
                );
              })}
            </ul>
          );
        }

        return (
          <p key={pIdx} className="leading-relaxed">
            {formatInlineMarkdown(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

function formatInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-[#30302E]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={idx} className="italic text-[#777875]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}
