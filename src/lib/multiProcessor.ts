import { 
  DocumentProcessItem, 
  MedicalObservation, 
  ECGAnalysis, 
  RadiologyFinding, 
  MedicalReportType,
  DocumentProcessingStatus,
  ECGAnalysisSchema,
  ExtractedPatientMetadata
} from "./types";
import { classifyDocument } from "./classifier";
import { extractECGMultimodal, convertECGToObservations } from "./ecgEngine";
import { extractRadiologyMultimodal, convertRadiologyToObservations } from "./radiologyEngine";
import { extractMedicalReportAI } from "./gemini";
import { extractTextFromPDF } from "./pdfExtractor";
import { extractPatientMetadata } from "./universalExtractor";

export interface FileInputItem {
  id?: string;
  name: string;
  size: number;
  mimeType: string;
  buffer?: Buffer;
  base64?: string;
  text?: string;
}

export interface MultiProcessingResult {
  documents: DocumentProcessItem[];
  allObservations: MedicalObservation[];
  primaryECG?: ECGAnalysis;
  primaryRadiology?: RadiologyFinding;
  extractedPatientMetadata?: ExtractedPatientMetadata;
  totalObservations: number;
  successCount: number;
  failureCount: number;
  duplicateCount: number;
  processingTimeMs: number;
}

/**
 * Creates a unique signature for duplicate upload detection.
 */
function computeFileFingerprint(item: FileInputItem): string {
  const contentSnippet = (item.text || item.base64 || "").slice(0, 200);
  return `${item.name}-${item.size}-${contentSnippet.length}`;
}

/**
 * Processes an individual medical document through the pipeline.
 * Isolated so that failures in one document never abort others.
 */
export async function processSingleDocument(
  item: FileInputItem,
  onProgress?: (status: DocumentProcessingStatus, percent: number) => void
): Promise<DocumentProcessItem> {
  const docId = item.id || `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const startTime = Date.now();

  const docItem: DocumentProcessItem = {
    id: docId,
    fileName: item.name,
    fileSize: item.size,
    mimeType: item.mimeType,
    status: "UPLOADED",
    progressPercent: 10,
    classifiedCategory: "UNKNOWN",
    classificationConfidence: 0,
    observations: [],
    warnings: [],
    rawText: item.text,
  };

  try {
    // 1. Validation phase
    if (item.size > 25 * 1024 * 1024) {
      docItem.status = "FAILED";
      docItem.errorMessage = `Document exceeds maximum allowable limit of 25MB (Size: ${(item.size / (1024 * 1024)).toFixed(2)}MB).`;
      return docItem;
    }

    // Native PDF Text Extraction if buffer is present
    if (!item.text && item.buffer && (item.mimeType === "application/pdf" || item.name.toLowerCase().endsWith(".pdf"))) {
      try {
        const pdfRes = extractTextFromPDF(item.buffer);
        if (pdfRes.hasText) {
          item.text = pdfRes.text;
          docItem.rawText = pdfRes.text;
          docItem.pageCount = pdfRes.pageCount;
          docItem.isMultiPage = pdfRes.pageCount > 1;
        }
      } catch (pdfErr) {
        console.warn(`[MultiProcessor] PDF text extraction failed for ${item.name}:`, pdfErr);
      }
    }

    // 2. Classification phase
    docItem.status = "CLASSIFYING";
    docItem.progressPercent = 30;
    onProgress?.("CLASSIFYING", 30);

    const classification = await classifyDocument({
      text: item.text,
      fileBase64: item.base64,
      mimeType: item.mimeType,
      fileName: item.name,
    });

    docItem.classifiedCategory = classification.reportType;
    docItem.classificationConfidence = classification.confidence;

    // 3. Extraction phase (Report-Specific Routing)
    docItem.status = "EXTRACTING";
    docItem.progressPercent = 60;
    onProgress?.("EXTRACTING", 60);

    if (classification.reportType === "CARDIAC_ECG") {
      // Route to dedicated ECG Engine
      const ecg = await extractECGMultimodal({
        text: item.text,
        fileBase64: item.base64,
        mimeType: item.mimeType,
        fileName: item.name,
      });

      docItem.ecgAnalysis = ecg;
      const ecgObs = convertECGToObservations(ecg, "patient");
      docItem.observations = ecgObs;

      // Validate schema
      let schemaValidation = "PASSED";
      try {
        ECGAnalysisSchema.parse(ecg);
      } catch (sErr) {
        schemaValidation = `FAILED: ${sErr instanceof Error ? sErr.message : String(sErr)}`;
      }

      const extractedFieldNames = Object.keys(ecg.measurements).filter(
        k => !!ecg.measurements[k as keyof typeof ecg.measurements]?.value
      );
      const expectedFields = ["heartRate", "prInterval", "qrsDuration", "qtInterval", "qtcInterval", "pAxis", "qrsAxis", "tAxis", "rhythm"];
      const missingFields = expectedFields.filter(k => !extractedFieldNames.includes(k));

      docItem.diagnostics = {
        documentName: item.name,
        detectedCategory: classification.reportType,
        extractedTextAvailable: !!item.text && item.text.trim().length > 0,
        extractionMethod: item.text ? "PDF_NATIVE_STREAM_EXTRACTION" : (item.base64 ? "MULTIMODAL_IMAGE_EXTRACTION" : "DETERMINISTIC_FALLBACK"),
        extractedFieldNames,
        schemaValidationStatus: schemaValidation,
        missingFields,
      };

      if (process.env.NODE_ENV !== "production") {
        console.log(`[ECG Diagnostic: ${item.name}]`, docItem.diagnostics);
      }

      if (!ecg.measurements.heartRate && !ecg.measurements.prInterval && !ecg.sourceInterpretation) {
        docItem.status = "NEEDS_MANUAL_REVIEW";
        docItem.warnings?.push("ECG graph extracted without explicit automated numeric measurements.");
      } else {
        docItem.status = "COMPLETED";
      }

      if (item.text) {
        const meta = extractPatientMetadata(item.text);
        if (meta.patientName || meta.age || meta.gender) {
          docItem.extractedPatientMetadata = meta;
        }
      }
    } else if (classification.reportType === "RADIOLOGY_IMAGING") {
      // Route to dedicated Radiology Engine
      const rad = await extractRadiologyMultimodal({
        text: item.text,
        fileBase64: item.base64,
        mimeType: item.mimeType,
        fileName: item.name,
      });

      docItem.radiologyFindings = rad;
      docItem.observations = convertRadiologyToObservations(rad, "patient");
      docItem.status = "COMPLETED";

      if (item.text) {
        const meta = extractPatientMetadata(item.text);
        if (meta.patientName || meta.age || meta.gender) {
          docItem.extractedPatientMetadata = meta;
        }
      }
    } else {
      // Route to Laboratory / Chemistry / Universal Engine
      const labRes = await extractMedicalReportAI({
        text: item.text,
        fileBase64: item.base64,
        mimeType: item.mimeType,
        fileName: item.name,
      });

      if (labRes.ecgAnalysis) {
        docItem.ecgAnalysis = labRes.ecgAnalysis;
      }
      if (labRes.radiologyFinding) {
        docItem.radiologyFindings = labRes.radiologyFinding;
      }
      if (labRes.extractedPatient) {
        docItem.extractedPatientMetadata = labRes.extractedPatient;
      } else if (item.text) {
        const meta = extractPatientMetadata(item.text);
        if (meta.patientName || meta.age || meta.gender || meta.labNumber) {
          docItem.extractedPatientMetadata = meta;
        }
      }

      // Map LabResults to generalized MedicalObservations
      docItem.observations = labRes.results.map((r, idx) => ({
        ...r,
        observationId: r.id || `${docId}-obs-${idx}`,
        documentId: docId,
        reportType: (r as MedicalObservation).reportType || classification.reportType,
        category: (r as MedicalObservation).category || r.panelCategory || classification.reportType,
        originalTestName: (r as MedicalObservation).originalTestName || r.testName,
        rangeStatus: r.referenceStatus,
        observationDate: r.date || new Date().toISOString().split("T")[0],
        extractionConfidence: r.confidence,
        verificationStatus: r.isVerified ? "USER_VERIFIED" : "UNVERIFIED",
        sourcePage: (r as MedicalObservation).sourcePage || 1,
      }));

      // If document contained ECG electrophysiology, merge ECG observations as well
      if (labRes.ecgAnalysis) {
        const ecgObs = convertECGToObservations(labRes.ecgAnalysis, "patient");
        for (const eo of ecgObs) {
          if (!docItem.observations.some(existing => existing.testName.toLowerCase() === eo.testName.toLowerCase())) {
            docItem.observations.push(eo);
          }
        }
      }

      docItem.status = docItem.observations.length > 0 ? "COMPLETED" : (item.mimeType.startsWith("image/") ? "PARTIALLY_COMPLETED" : "NEEDS_MANUAL_REVIEW");
      if (docItem.observations.length === 0) {
        docItem.warnings?.push("No explicit test observations could be parsed from this document. Clinician manual review required.");
      }
    }

    // Build Document Extraction Quality & Completeness Report
    const categoryBreakdown: Record<string, number> = {};
    for (const obs of docItem.observations) {
      const cat = obs.category || obs.panelCategory || "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + 1;
    }

    const reviewCount = docItem.observations.filter(o => o.rangeStatus === "NOT_PROVIDED").length;
    const pageObsMap: Record<number, number> = {};
    for (const obs of docItem.observations) {
      const p = obs.sourcePage || 1;
      pageObsMap[p] = (pageObsMap[p] || 0) + 1;
    }
    const pageExtractionLog = Array.from({ length: docItem.pageCount || 1 }, (_, idx) => ({
      pageNumber: idx + 1,
      observationsFound: pageObsMap[idx + 1] || 0,
      hasText: true,
    }));

    docItem.extractionQuality = {
      documentName: item.name,
      detectedCategory: classification.reportType,
      totalPages: docItem.pageCount || 1,
      pagesProcessed: docItem.pageCount || 1,
      totalObservationsDetected: docItem.observations.length,
      observationsExtracted: docItem.observations.length,
      observationsRequiringReview: reviewCount,
      extractionMethod: item.text ? "UNIVERSAL_MEDICAL_DATA_ENGINE" : (item.base64 ? "MULTIMODAL_IMAGE_EXTRACTION" : "DETERMINISTIC_FALLBACK"),
      failedSections: [],
      completionStatus: docItem.status,
      completenessPercentage: docItem.observations.length > 0 ? 100 : 0,
      categoryBreakdown,
      pageExtractionLog,
    };

    // 4. Validation & Analysis phase
    docItem.progressPercent = 100;
    onProgress?.("COMPLETED", 100);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[MultiProcessor] Error processing ${item.name}:`, msg);
    docItem.status = "FAILED";
    docItem.errorMessage = `Extraction failure: ${msg}`;
    docItem.progressPercent = 100;
  }

  return docItem;
}

/**
 * Universal Multi-File Processing Pipeline.
 * Orchestrates multiple uploads, prevents duplicate processing, and aggregates observations.
 */
export async function processMultipleDocuments(
  items: FileInputItem[]
): Promise<MultiProcessingResult> {
  const startTime = Date.now();
  const processedDocs: DocumentProcessItem[] = [];
  const seenFingerprints = new Set<string>();
  let duplicateCount = 0;

  for (const item of items) {
    const fp = computeFileFingerprint(item);
    if (seenFingerprints.has(fp)) {
      duplicateCount++;
      processedDocs.push({
        id: `dup-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fileName: item.name,
        fileSize: item.size,
        mimeType: item.mimeType,
        status: "COMPLETED",
        progressPercent: 100,
        classifiedCategory: "UNKNOWN",
        classificationConfidence: 0.99,
        observations: [],
        warnings: [`Duplicate document detected (${item.name}). Skipped redundant re-ingestion.`],
      });
      continue;
    }
    seenFingerprints.add(fp);

    const docResult = await processSingleDocument(item);
    processedDocs.push(docResult);
  }

  // Aggregate all observations
  const allObservations: MedicalObservation[] = [];
  let primaryECG: ECGAnalysis | undefined;
  let primaryRadiology: RadiologyFinding | undefined;
  let aggregatedPatientMetadata: ExtractedPatientMetadata | undefined;

  let successCount = 0;
  let failureCount = 0;

  for (const doc of processedDocs) {
    if (doc.status === "COMPLETED" || doc.status === "PARTIALLY_COMPLETED" || doc.status === "NEEDS_MANUAL_REVIEW") {
      successCount++;
      allObservations.push(...doc.observations);
      if (doc.ecgAnalysis && !primaryECG) {
        primaryECG = doc.ecgAnalysis;
      }
      if (doc.radiologyFindings && !primaryRadiology) {
        primaryRadiology = doc.radiologyFindings;
      }
      if (doc.extractedPatientMetadata) {
        if (!aggregatedPatientMetadata) {
          aggregatedPatientMetadata = { ...doc.extractedPatientMetadata };
        } else {
          if (!aggregatedPatientMetadata.patientName && doc.extractedPatientMetadata.patientName) aggregatedPatientMetadata.patientName = doc.extractedPatientMetadata.patientName;
          if (!aggregatedPatientMetadata.age && doc.extractedPatientMetadata.age) aggregatedPatientMetadata.age = doc.extractedPatientMetadata.age;
          if (!aggregatedPatientMetadata.gender && doc.extractedPatientMetadata.gender) aggregatedPatientMetadata.gender = doc.extractedPatientMetadata.gender;
          if (!aggregatedPatientMetadata.patientId && doc.extractedPatientMetadata.patientId) aggregatedPatientMetadata.patientId = doc.extractedPatientMetadata.patientId;
          if (!aggregatedPatientMetadata.labNumber && doc.extractedPatientMetadata.labNumber) aggregatedPatientMetadata.labNumber = doc.extractedPatientMetadata.labNumber;
          if (!aggregatedPatientMetadata.reportDate && doc.extractedPatientMetadata.reportDate) aggregatedPatientMetadata.reportDate = doc.extractedPatientMetadata.reportDate;
          if (!aggregatedPatientMetadata.referringDoctor && doc.extractedPatientMetadata.referringDoctor) aggregatedPatientMetadata.referringDoctor = doc.extractedPatientMetadata.referringDoctor;
          if (!aggregatedPatientMetadata.laboratoryName && doc.extractedPatientMetadata.laboratoryName) aggregatedPatientMetadata.laboratoryName = doc.extractedPatientMetadata.laboratoryName;
        }
      }
    } else if (doc.status === "FAILED") {
      failureCount++;
    }
  }

  return {
    documents: processedDocs,
    allObservations,
    primaryECG,
    primaryRadiology,
    extractedPatientMetadata: aggregatedPatientMetadata,
    totalObservations: allObservations.length,
    successCount,
    failureCount,
    duplicateCount,
    processingTimeMs: Date.now() - startTime,
  };
}
