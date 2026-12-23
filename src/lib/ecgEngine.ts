import { ECGAnalysis, ECGMeasurement, ECGLeadInfo, ECGCalibration, MedicalObservation, LabResult, RangeStatus } from "./types";
import { GoogleGenAI } from "@google/genai";
import { withGeminiTimeout } from "./gemini";

// Standard adult reference intervals (for educational status benchmarking only)
const STANDARD_ECG_RANGES = {
  heartRate: { min: 60, max: 100, unit: "bpm", label: "60 - 100 bpm" },
  prInterval: { min: 120, max: 200, unit: "ms", label: "120 - 200 ms" },
  qrsDuration: { min: 60, max: 110, unit: "ms", label: "60 - 110 ms" },
  qtInterval: { min: 350, max: 450, unit: "ms", label: "350 - 450 ms" },
  qtcInterval: { min: 360, max: 450, unit: "ms", label: "< 450 ms (M) / < 460 ms (F)" },
  pAxis: { min: 0, max: 75, unit: "deg", label: "0° to +75°" },
  qrsAxis: { min: -30, max: 90, unit: "deg", label: "-30° to +90° (Normal Axis)" },
  tAxis: { min: 0, max: 90, unit: "deg", label: "0° to +90°" },
};

export function evaluateECGMetricStatus(
  metricKey: keyof typeof STANDARD_ECG_RANGES,
  numericVal: number | null
): RangeStatus {
  if (numericVal === null || isNaN(numericVal)) return "NOT_PROVIDED";
  const ref = STANDARD_ECG_RANGES[metricKey];
  if (!ref) return "NOT_PROVIDED";
  if (numericVal < ref.min) return "LOW";
  if (numericVal > ref.max) return "HIGH";
  return "NORMAL";
}

/**
 * Parses numeric value from strings like "78 bpm", "156 ms", "+45 deg"
 */
function parseNumeric(val: string | null | undefined): number | null {
  if (!val) return null;
  const match = val.replace(/,/g, "").match(/[-+]?[0-9]*\.?[0-9]+/);
  if (match) {
    const num = parseFloat(match[0]);
    return isNaN(num) ? null : num;
  }
  return null;
}

/**
 * Deterministic text extractor for ECG reports.
 * Matches standard printed headers from GE MAC, Philips PageWriter, Schiller, Mortara, etc.
 */
export function extractECGFromText(text: string, fileName: string = "ECG_Report.txt"): ECGAnalysis {
  const documentId = `ecg-${Date.now()}`;
  const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);

  let heartRateVal: string | null = null;
  let prVal: string | null = null;
  let qrsVal: string | null = null;
  let qtVal: string | null = null;
  let qtcVal: string | null = null;
  let pAxisVal: string | null = null;
  let qrsAxisVal: string | null = null;
  let tAxisVal: string | null = null;
  let rhythmVal: string | null = null;
  let interpretationVal: string | null = null;
  let paperSpeed = 25;
  let voltageGain = 10;
  let calibrationDetected = false;

  // 1. Scan for values line by line
  for (const line of lines) {
    const lower = line.toLowerCase();

    // A. Sequential printed rhythm & interval line (e.g. GE MAC / Marquette / Philips / Schiller):
    // e.g. "80 bpm 102 ms 186 ms 100 ms 360 ms 416 ms"
    const seqMatch = line.match(/(?:(?:hr|rate|vent\.?\s*rate)[\s:=]*)?([0-9]{2,3})\s*bpm\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms/i);
    if (seqMatch) {
      if (!heartRateVal) heartRateVal = seqMatch[1];
      if (!prVal) prVal = seqMatch[3]; // 102ms is P duration, 186ms is PR interval
      if (!qrsVal) qrsVal = seqMatch[4]; // 100ms is QRS duration
      if (!qtVal) qtVal = seqMatch[5]; // 360ms is QT interval
      if (!qtcVal) qtcVal = seqMatch[6]; // 416ms is QTc interval
    }

    // Shorter sequential line: e.g. "72 bpm 160 ms 90 ms 380 ms 420 ms"
    const shortSeqMatch = line.match(/(?:(?:hr|rate|vent\.?\s*rate)[\s:=]*)?([0-9]{2,3})\s*bpm\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms\s*([0-9]{2,3})\s*ms/i);
    if (shortSeqMatch && !seqMatch) {
      if (!heartRateVal) heartRateVal = shortSeqMatch[1];
      if (!prVal) prVal = shortSeqMatch[2];
      if (!qrsVal) qrsVal = shortSeqMatch[3];
      if (!qtVal) qtVal = shortSeqMatch[4];
      if (!qtcVal) qtcVal = shortSeqMatch[5];
    }

    // B. Triple degree tuple for frontal electrical axes (e.g. "49°, 50°, 49°" or "49 deg, 50 deg, 49 deg")
    if (!pAxisVal || !qrsAxisVal || !tAxisVal) {
      const degMatch = line.match(/([-+]?[0-9]{1,3})[°deg]?\s*,\s*([-+]?[0-9]{1,3})[°deg]?\s*,\s*([-+]?[0-9]{1,3})[°deg]?/i);
      if (degMatch) {
        if (!pAxisVal) pAxisVal = degMatch[1];
        if (!qrsAxisVal) qrsAxisVal = degMatch[2];
        if (!tAxisVal) tAxisVal = degMatch[3];
      }
    }

    // C. Heart Rate / Vent. Rate / HR
    if (!heartRateVal) {
      const hrMatch = line.match(/(?:vent(?:ricular)?\.?\s*rate|heart\s*rate|vent\.?\s*rate|\bhr\b|pulse|\brate\b)[\s:=]*([0-9]{2,3})\s*(?:bpm)?/i);
      if (hrMatch) {
        heartRateVal = hrMatch[1];
      } else {
        const bareHrMatch = line.match(/\b([0-9]{2,3})\s*bpm\b/i);
        if (bareHrMatch) heartRateVal = bareHrMatch[1];
      }
    }

    // D. PR Interval
    if (!prVal) {
      const prMatch = line.match(/(?:pr\s*(?:interval|int)?|p-r)[\s:=]*([0-9]{2,3})\s*(?:ms)?/i);
      if (prMatch) prVal = prMatch[1];
    }

    // E. QRS Duration / Width
    if (!qrsVal) {
      const qrsMatch = line.match(/(?:qrs\s*(?:duration|width|dur)?|q-r-s)[\s:=]*([0-9]{2,3})\s*(?:ms)?/i);
      if (qrsMatch) qrsVal = qrsMatch[1];
    }

    // F. QT / QTc
    if (!qtVal || !qtcVal) {
      const qtcBothMatch = line.match(/(?:qt\s*[\/\-]\s*qtc)[\s:=]*([0-9]{2,3})\s*(?:\/|\s+)\s*([0-9]{2,3})/i);
      if (qtcBothMatch) {
        qtVal = qtcBothMatch[1];
        qtcVal = qtcBothMatch[2];
      } else {
        const qtcSingleMatch = line.match(/(?:qtc\s*(?:interval|int|bazett|fridericia)?|corrected\s*qt)[\s:=]*([0-9]{2,3})\s*(?:ms)?/i);
        if (qtcSingleMatch) qtcVal = qtcSingleMatch[1];
        const qtSingleMatch = line.match(/(?<!q)qt\s*(?:interval|int)?[\s:=]*([0-9]{2,3})\s*(?:ms)?/i);
        if (qtSingleMatch && !line.includes("qtc")) qtVal = qtSingleMatch[1];
      }
    }

    // G. Axes: P - QRS - T
    if (!pAxisVal || !qrsAxisVal || !tAxisVal) {
      const axesMatch = line.match(/(?:p\s*[-–/]\s*qrs\s*[-–/]\s*t\s*axes?|axes)[\s:=]*([-+]?[0-9]{1,3})[\s/,\t]+([-+]?[0-9]{1,3})[\s/,\t]+([-+]?[0-9]{1,3})/i);
      if (axesMatch) {
        pAxisVal = axesMatch[1];
        qrsAxisVal = axesMatch[2];
        tAxisVal = axesMatch[3];
      } else {
        const pMatch = line.match(/p\s*axis[\s:=]*([-+]?[0-9]{1,3})/i);
        if (pMatch) pAxisVal = pMatch[1];
        const qrsAxisMatch = line.match(/qrs\s*axis[\s:=]*([-+]?[0-9]{1,3})/i);
        if (qrsAxisMatch) qrsAxisVal = qrsAxisMatch[1];
        const tAxisMatch = line.match(/t\s*axis[\s:=]*([-+]?[0-9]{1,3})/i);
        if (tAxisMatch) tAxisVal = tAxisMatch[1];
      }
    }

    // H. Rhythm
    if (!rhythmVal) {
      const rhythmMatch = line.match(/(?:rhythm|ecg\s*rhythm|source[\s-]reported\s*rhythm)[\s:=]+([A-Za-z\s]+(?:sinus|fibrillation|flutter|tachycardia|bradycardia|ectopy|paced)[A-Za-z\s]*)/i);
      if (rhythmMatch) {
        rhythmVal = rhythmMatch[1].trim();
      } else if (lower.includes("normal sinus rhythm")) {
        rhythmVal = "Normal Sinus Rhythm";
      } else if (lower.includes("sinus rhythm")) {
        rhythmVal = "Sinus Rhythm";
      } else if (lower.includes("sinus bradycardia")) {
        rhythmVal = "Sinus Bradycardia";
      } else if (lower.includes("sinus tachycardia")) {
        rhythmVal = "Sinus Tachycardia";
      } else if (lower.includes("atrial fibrillation")) {
        rhythmVal = "Atrial Fibrillation";
      }
    }

    // I. Calibration
    if (lower.includes("25 mm/s") || lower.includes("25mm/s")) {
      paperSpeed = 25;
      calibrationDetected = true;
    }
    if (lower.includes("10 mm/mv") || lower.includes("10mm/mv")) {
      voltageGain = 10;
      calibrationDetected = true;
    }

    // J. Printed Interpretation / Diagnosis
    if (!interpretationVal) {
      const labelMatch = line.match(/(?:machine[\s-]generated\s*interpretation|source[\s-]reported\s*interpretation|interpretation|diagnosis|conclusion|impression)[\s:=]+([^,;\n\r]+(?:,\s*[^,;\n\r]+)?)/i);
      if (labelMatch) {
        interpretationVal = labelMatch[1].trim();
      } else if (line.match(/(?:anteroseptal|anterior|inferior|lateral|posterior)\s+(?:infarction|ischemia|injury)/i)) {
        const infMatch = line.match(/((?:anteroseptal|anterior|inferior|lateral|posterior)\s+(?:infarction|ischemia|injury)[^.0-9\n\r]*(?:,\s*probably\s+old)?)/i);
        if (infMatch) interpretationVal = infMatch[1].trim();
      } else if (
        lower.includes("normal electrocardiogram") ||
        lower.includes("normal ecg") ||
        lower.includes("sinus rhythm with unconfirmed") ||
        lower.includes("nonspecific st-t abnormality") ||
        lower.includes("left ventricular hypertrophy") ||
        lower.includes("incomplete right bundle branch block")
      ) {
        interpretationVal = line.trim();
      }
    }
  }

  // Construct structured measurements
  const hrNum = parseNumeric(heartRateVal);
  const prNum = parseNumeric(prVal);
  const qrsNum = parseNumeric(qrsVal);
  const qtNum = parseNumeric(qtVal);
  const qtcNum = parseNumeric(qtcVal);
  const pAxisNum = parseNumeric(pAxisVal);
  const qrsAxisNum = parseNumeric(qrsAxisVal);
  const tAxisNum = parseNumeric(tAxisVal);

  const measurements: ECGAnalysis["measurements"] = {};

  if (heartRateVal) {
    measurements.heartRate = {
      name: "Heart Rate",
      value: heartRateVal,
      numericValue: hrNum,
      unit: "bpm",
      normalRange: STANDARD_ECG_RANGES.heartRate.label,
      status: evaluateECGMetricStatus("heartRate", hrNum),
      confidence: 0.98,
      clinicalNote: hrNum && hrNum < 60 ? "Bradycardia noted" : hrNum && hrNum > 100 ? "Tachycardia noted" : "Normal ventricular rate",
    };
  }

  if (prVal) {
    measurements.prInterval = {
      name: "PR Interval",
      value: prVal,
      numericValue: prNum,
      unit: "ms",
      normalRange: STANDARD_ECG_RANGES.prInterval.label,
      status: evaluateECGMetricStatus("prInterval", prNum),
      confidence: 0.97,
      clinicalNote: prNum && prNum > 200 ? "First-degree AV delay threshold (>200ms)" : "Normal AV nodal conduction time",
    };
  }

  if (qrsVal) {
    measurements.qrsDuration = {
      name: "QRS Duration",
      value: qrsVal,
      numericValue: qrsNum,
      unit: "ms",
      normalRange: STANDARD_ECG_RANGES.qrsDuration.label,
      status: evaluateECGMetricStatus("qrsDuration", qrsNum),
      confidence: 0.98,
      clinicalNote: qrsNum && qrsNum > 120 ? "Intraventricular conduction delay / bundle branch block threshold (>120ms)" : "Normal ventricular depolarization duration",
    };
  }

  if (qtVal) {
    measurements.qtInterval = {
      name: "QT Interval",
      value: qtVal,
      numericValue: qtNum,
      unit: "ms",
      normalRange: STANDARD_ECG_RANGES.qtInterval.label,
      status: evaluateECGMetricStatus("qtInterval", qtNum),
      confidence: 0.95,
      clinicalNote: "Total duration of ventricular electrical activation and recovery",
    };
  }

  if (qtcVal) {
    measurements.qtcInterval = {
      name: "QTc (Corrected)",
      value: qtcVal,
      numericValue: qtcNum,
      unit: "ms",
      normalRange: STANDARD_ECG_RANGES.qtcInterval.label,
      status: evaluateECGMetricStatus("qtcInterval", qtcNum),
      confidence: 0.97,
      clinicalNote: qtcNum && qtcNum > 460 ? "Prolonged QTc interval (>460ms)" : "Normal rate-corrected repolarization time",
    };
    measurements.qtc = measurements.qtcInterval;
  }

  if (pAxisVal) {
    measurements.pAxis = {
      name: "P Axis",
      value: pAxisVal,
      numericValue: pAxisNum,
      unit: "deg",
      normalRange: STANDARD_ECG_RANGES.pAxis.label,
      status: evaluateECGMetricStatus("pAxis", pAxisNum),
      confidence: 0.92,
    };
  }

  if (qrsAxisVal) {
    measurements.qrsAxis = {
      name: "QRS Axis",
      value: qrsAxisVal,
      numericValue: qrsAxisNum,
      unit: "deg",
      normalRange: STANDARD_ECG_RANGES.qrsAxis.label,
      status: evaluateECGMetricStatus("qrsAxis", qrsAxisNum),
      confidence: 0.94,
      clinicalNote: qrsAxisNum && qrsAxisNum < -30 ? "Left axis deviation" : qrsAxisNum && qrsAxisNum > 90 ? "Right axis deviation" : "Normal electrical axis",
    };
  }

  if (tAxisVal) {
    measurements.tAxis = {
      name: "T Axis",
      value: tAxisVal,
      numericValue: tAxisNum,
      unit: "deg",
      normalRange: STANDARD_ECG_RANGES.tAxis.label,
      status: evaluateECGMetricStatus("tAxis", tAxisNum),
      confidence: 0.92,
    };
  }

  if (rhythmVal) {
    measurements.rhythm = {
      name: "Rhythm",
      value: rhythmVal,
      numericValue: null,
      unit: "",
      normalRange: "Sinus Rhythm",
      status: rhythmVal.toLowerCase().includes("sinus") && !rhythmVal.toLowerCase().includes("tachy") && !rhythmVal.toLowerCase().includes("brady") ? "NORMAL" : "NOT_PROVIDED",
      confidence: 0.96,
      clinicalNote: "Source reported baseline rhythm",
    };
  }

  // Detect 12 leads
  const standardLeadNames: ECGLeadInfo["leadName"][] = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
  const leads: ECGLeadInfo[] = standardLeadNames.map((leadName) => {
    const isDetected = text.includes(`Lead ${leadName}`) || text.includes(` ${leadName} `) || text.includes(`\n${leadName}\n`) || calibrationDetected;
    return {
      leadName,
      detected: isDetected,
      signalQuality: "GOOD",
      noiseLevel: "LOW",
      baselineWander: false,
    };
  });

  const calibration: ECGCalibration = {
    paperSpeedMmPerSec: paperSpeed,
    voltageGainMmPerMv: voltageGain,
    gridDetected: calibrationDetected,
    isStandardCalibration: paperSpeed === 25 && voltageGain === 10,
    rawCalibrationText: `${paperSpeed} mm/s, ${voltageGain} mm/mV`,
  };

  // Generate plain-language educational explanation
  const aiExplanation = buildECGEducationalExplanation(measurements, rhythmVal, interpretationVal);

  return {
    documentId,
    sourceReportName: fileName,
    reportDate: new Date().toISOString().split("T")[0],
    measurements,
    calibration,
    leads,
    graphDetected: calibrationDetected || text.includes("grid") || text.includes("strip"),
    waveformQuality: "CLEAR",
    sourceInterpretation: interpretationVal || "No machine-generated diagnostic interpretation printed on document.",
    machineInterpretation: interpretationVal || "No machine-generated diagnostic interpretation printed on document.",
    aiExplanation,
    confidence: 0.95,
    verificationStatus: "UNVERIFIED",
    clinicalDisclaimer: "EDUCATIONAL & INFORMATIONAL USE ONLY. This analysis extracts printed measurements and explains physiological intervals. It does not replace clinical evaluation or diagnostic rhythm interpretation by a board-certified physician or cardiologist.",
  };
}

/**
 * Builds patient-friendly educational explanation of ECG intervals.
 */
function buildECGEducationalExplanation(
  measurements: ECGAnalysis["measurements"],
  rhythm: string | null,
  interpretation: string | null
): string {
  const points: string[] = [];

  if (measurements.heartRate) {
    const hr = measurements.heartRate.numericValue;
    if (hr) {
      if (hr >= 60 && hr <= 100) {
        points.push(`Your heart rate is recorded at ${hr} beats per minute, which is within the typical resting range of 60 to 100 bpm.`);
      } else if (hr < 60) {
        points.push(`Your resting heart rate is ${hr} bpm (slower than the standard 60-100 bpm interval, known clinically as sinus bradycardia). This can be normal for well-conditioned athletes or may be influenced by certain medications.`);
      } else {
        points.push(`Your heart rate is ${hr} bpm (faster than 100 bpm, called sinus tachycardia). This may occur with physical activity, dehydration, fever, or temporary stress.`);
      }
    }
  }

  if (measurements.prInterval) {
    points.push(`The PR interval (${measurements.prInterval.value} ms) measures the time it takes for electrical signals to travel from the upper chambers (atria) down through the AV node to the ventricles.`);
  }

  if (measurements.qrsDuration) {
    points.push(`The QRS duration (${measurements.qrsDuration.value} ms) reflects how quickly the main pumping chambers (ventricles) receive the electrical activation signal.`);
  }

  if (measurements.qtcInterval) {
    points.push(`The QTc interval (${measurements.qtcInterval.value} ms) represents the electrical reset time (repolarization) of the heart muscle between beats, corrected for your heart rate.`);
  }

  if (interpretation) {
    points.push(`The device printout notes: "${interpretation}". Your doctor will correlate these computer-calculated metrics with your physical examination and symptoms.`);
  }

  return points.join("\n\n");
}

/**
 * Multimodal AI ECG Extractor with full graph and waveform support.
 */
export async function extractECGMultimodal(input: {
  fileBase64?: string;
  mimeType?: string;
  text?: string;
  fileName?: string;
}): Promise<ECGAnalysis> {
  const fileName = input.fileName || "Uploaded_ECG.png";

  // Extract text baseline if text is provided
  const textBaseline = input.text ? extractECGFromText(input.text, fileName) : null;
  if (textBaseline && (textBaseline.measurements.heartRate || textBaseline.measurements.prInterval || textBaseline.measurements.qrsDuration)) {
    return textBaseline;
  }

  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey || apiKey.trim() === "" || apiKey === "your_gemini_api_key_here" || !input.fileBase64 || !input.mimeType) {
    // Deterministic fallback
    return extractECGFromText(input.text || "", fileName);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const prompt = `You are an expert Clinical Electrocardiography (ECG) Informatics Specialist.
Carefully examine this ECG document (scanned 12-lead ECG, graph strip, or digital report).

EXTRACT THE EXACT MEASUREMENTS:
1. Heart Rate / Ventricular Rate (bpm)
2. PR Interval (ms)
3. QRS Duration (ms)
4. QT Interval (ms)
5. QTc (Corrected QT) (ms)
6. P Axis, QRS Axis, T Axis (degrees)
7. Source-reported Rhythm (e.g. "Normal Sinus Rhythm", "Sinus Tachycardia", "Atrial Fibrillation")
8. Machine-reported Interpretation printed on the report (e.g. "Normal ECG", "Anterior infarct unconfirmed")
9. Calibration: Paper speed (mm/s, usually 25), Voltage gain (mm/mV, usually 10)
10. Leads present: identify Lead I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6
11. Signal quality: check for motion artifact, baseline wander, or clear waveform.

CRITICAL SAFETY RULES:
- Do NOT invent or fabricate measurements that are illegible or missing.
- Separate source-printed machine interpretations from educational explanations.
- Return structured JSON matching this schema.`;

    const res = await withGeminiTimeout(
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { text: prompt },
          {
            inlineData: {
              mimeType: input.mimeType,
              data: input.fileBase64,
            },
          },
        ],
        config: {
          responseMimeType: "application/json",
        },
      }),
      8000,
      "Multimodal ECG model"
    );

    const parsed = JSON.parse(res.text || "{}");
    const documentId = `ecg-${Date.now()}`;

    const rawHr = parsed.heartRate || parsed.heart_rate || parsed.HR || parsed.ventricularRate || parsed.ventRate;
    const rawPr = parsed.prInterval || parsed.pr_interval || parsed.PR || parsed.pr;
    const rawQrs = parsed.qrsDuration || parsed.qrs_duration || parsed.QRS || parsed.qrsWidth;
    const rawQt = parsed.qtInterval || parsed.qt_interval || parsed.QT || parsed.qt;
    const rawQtc = parsed.qtc || parsed.qtcInterval || parsed.qtc_interval || parsed.QTc || parsed.correctedQT;
    const rawPAxis = parsed.pAxis || parsed.p_axis || parsed.PAxis;
    const rawQrsAxis = parsed.qrsAxis || parsed.qrs_axis || parsed.QRSAxis;
    const rawTAxis = parsed.tAxis || parsed.t_axis || parsed.TAxis;
    const rawRhythm = parsed.rhythm || parsed.ecgRhythm || parsed.sourceRhythm;
    const rawInterp = parsed.machineInterpretation || parsed.sourceInterpretation || parsed.interpretation || parsed.diagnosis || parsed.conclusion;

    const measurements: ECGAnalysis["measurements"] = {};

    if (rawHr) {
      const num = parseNumeric(rawHr);
      measurements.heartRate = {
        name: "Heart Rate",
        value: String(rawHr),
        numericValue: num,
        unit: "bpm",
        normalRange: STANDARD_ECG_RANGES.heartRate.label,
        status: evaluateECGMetricStatus("heartRate", num),
        confidence: 0.96,
      };
    }

    if (rawPr) {
      const num = parseNumeric(rawPr);
      measurements.prInterval = {
        name: "PR Interval",
        value: String(rawPr),
        numericValue: num,
        unit: "ms",
        normalRange: STANDARD_ECG_RANGES.prInterval.label,
        status: evaluateECGMetricStatus("prInterval", num),
        confidence: 0.95,
      };
    }

    if (rawQrs) {
      const num = parseNumeric(rawQrs);
      measurements.qrsDuration = {
        name: "QRS Duration",
        value: String(rawQrs),
        numericValue: num,
        unit: "ms",
        normalRange: STANDARD_ECG_RANGES.qrsDuration.label,
        status: evaluateECGMetricStatus("qrsDuration", num),
        confidence: 0.96,
      };
    }

    if (rawQt) {
      const num = parseNumeric(rawQt);
      measurements.qtInterval = {
        name: "QT Interval",
        value: String(rawQt),
        numericValue: num,
        unit: "ms",
        normalRange: STANDARD_ECG_RANGES.qtInterval.label,
        status: evaluateECGMetricStatus("qtInterval", num),
        confidence: 0.95,
      };
    }

    if (rawQtc) {
      const num = parseNumeric(rawQtc);
      measurements.qtcInterval = {
        name: "QTc (Corrected)",
        value: String(rawQtc),
        numericValue: num,
        unit: "ms",
        normalRange: STANDARD_ECG_RANGES.qtcInterval.label,
        status: evaluateECGMetricStatus("qtcInterval", num),
        confidence: 0.95,
      };
      measurements.qtc = measurements.qtcInterval;
    }

    if (rawPAxis) {
      const num = parseNumeric(rawPAxis);
      measurements.pAxis = {
        name: "P Axis",
        value: String(rawPAxis),
        numericValue: num,
        unit: "deg",
        normalRange: STANDARD_ECG_RANGES.pAxis.label,
        status: evaluateECGMetricStatus("pAxis", num),
        confidence: 0.93,
      };
    }

    if (rawQrsAxis) {
      const num = parseNumeric(rawQrsAxis);
      measurements.qrsAxis = {
        name: "QRS Axis",
        value: String(rawQrsAxis),
        numericValue: num,
        unit: "deg",
        normalRange: STANDARD_ECG_RANGES.qrsAxis.label,
        status: evaluateECGMetricStatus("qrsAxis", num),
        confidence: 0.94,
      };
    }

    if (rawTAxis) {
      const num = parseNumeric(rawTAxis);
      measurements.tAxis = {
        name: "T Axis",
        value: String(rawTAxis),
        numericValue: num,
        unit: "deg",
        normalRange: STANDARD_ECG_RANGES.tAxis.label,
        status: evaluateECGMetricStatus("tAxis", num),
        confidence: 0.92,
      };
    }

    if (rawRhythm) {
      measurements.rhythm = {
        name: "Rhythm",
        value: String(rawRhythm),
        numericValue: null,
        unit: "",
        normalRange: "Sinus Rhythm",
        status: String(rawRhythm).toLowerCase().includes("sinus") ? "NORMAL" : "NOT_PROVIDED",
        confidence: 0.95,
      };
    }

    const leads: ECGLeadInfo[] = (parsed.leadsDetected || ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]).map((l: string) => ({
      leadName: l as ECGLeadInfo["leadName"],
      detected: true,
      signalQuality: "GOOD",
      noiseLevel: "LOW",
      baselineWander: false,
    }));

    const calibration: ECGCalibration = {
      paperSpeedMmPerSec: parseNumeric(parsed.paperSpeed) || 25,
      voltageGainMmPerMv: parseNumeric(parsed.voltageGain) || 10,
      gridDetected: true,
      isStandardCalibration: true,
      rawCalibrationText: `${parsed.paperSpeed || 25} mm/s, ${parsed.voltageGain || 10} mm/mV`,
    };

    const interpretationText = rawInterp || "Extracted from printed ECG document.";

    return {
      documentId,
      sourceReportName: fileName,
      reportDate: parsed.reportDate || new Date().toISOString().split("T")[0],
      measurements,
      calibration,
      leads,
      graphDetected: true,
      waveformQuality: parsed.signalQuality || "CLEAR",
      graphImageBase64: input.fileBase64,
      sourceInterpretation: interpretationText,
      machineInterpretation: interpretationText,
      aiExplanation: buildECGEducationalExplanation(measurements, rawRhythm || null, interpretationText),
      confidence: 0.94,
      verificationStatus: "UNVERIFIED",
      clinicalDisclaimer: "EDUCATIONAL & INFORMATIONAL USE ONLY. This analysis extracts printed measurements and explains physiological intervals. It does not replace clinical evaluation or diagnostic rhythm interpretation by a board-certified physician or cardiologist.",
    };
  } catch {
    return extractECGFromText(input.text || "", fileName);
  }
}

/**
 * Transforms an ECGAnalysis result into a list of MedicalObservations.
 * Ensures seamless inclusion into the MedLens ResultsTable and observation matrix.
 */
export function convertECGToObservations(
  ecg: ECGAnalysis,
  patientId: string = "patient"
): MedicalObservation[] {
  const observations: MedicalObservation[] = [];
  const baseDate = ecg.reportDate || new Date().toISOString().split("T")[0];

  for (const [key, m] of Object.entries(ecg.measurements)) {
    if (!m) continue;
    // Avoid duplicate observation entry if both qtc and qtcInterval aliases are set
    if (key === "qtc" && ecg.measurements.qtcInterval) continue;
    observations.push({
      id: `${ecg.documentId}-${key}`,
      observationId: `${ecg.documentId}-${key}`,
      patientId,
      documentId: ecg.documentId,
      reportType: "CARDIAC_ECG",
      category: "Cardiac Electrophysiology (ECG)",
      panelCategory: "Cardiac Electrophysiology (ECG)",
      testName: m.name,
      originalTestName: m.name,
      value: m.value,
      numericValue: m.numericValue,
      unit: m.unit,
      referenceRange: m.normalRange || null,
      referenceStatus: m.status || "NOT_PROVIDED",
      rangeStatus: m.status || "NOT_PROVIDED",
      sourceReportName: ecg.sourceReportName,
      date: baseDate,
      observationDate: baseDate,
      observation: m.clinicalNote,
      confidence: m.confidence,
      provenance: "REPORT_EXTRACTED",
      isVerified: false,
      verificationStatus: "UNVERIFIED",
      extractionConfidence: m.confidence,
      sourceLocation: "ECG Automated Measurement Header",
    });
  }

  // Also include source-reported machine interpretation if present
  if (ecg.sourceInterpretation && ecg.sourceInterpretation !== "No machine-generated diagnostic interpretation printed on document.") {
    observations.push({
      id: `${ecg.documentId}-interpretation`,
      observationId: `${ecg.documentId}-interpretation`,
      patientId,
      documentId: ecg.documentId,
      reportType: "CARDIAC_ECG",
      category: "Cardiac Electrophysiology (ECG)",
      panelCategory: "Cardiac Electrophysiology (ECG)",
      testName: "Machine ECG Interpretation",
      originalTestName: "ECG Device Diagnosis Printout",
      value: ecg.sourceInterpretation,
      numericValue: null,
      unit: "",
      referenceRange: null,
      referenceStatus: "NOT_PROVIDED",
      rangeStatus: "NOT_PROVIDED",
      sourceReportName: ecg.sourceReportName,
      date: baseDate,
      observationDate: baseDate,
      confidence: 0.95,
      provenance: "DERIVED_FROM_SOURCE",
      isVerified: false,
      verificationStatus: "UNVERIFIED",
      extractionConfidence: 0.95,
      sourceLocation: "Printed Diagnostic Footer",
    });
  }

  return observations;
}

/**
 * Cross-maps medical observations into ECG measurements if measurements are missing or partially extracted.
 * Ensures that if values are present in observations, they are never blank in the ECG dashboard.
 */
export function enrichECGMeasurementsFromObservations(
  ecg: ECGAnalysis,
  observations: Array<MedicalObservation | LabResult>
): ECGAnalysis {
  const m = { ...ecg.measurements };

  for (const obs of observations) {
    const name = obs.testName.toLowerCase();
    const val = obs.value;
    const num = obs.numericValue ?? parseNumeric(val);

    if (!m.heartRate && (name.includes("heart rate") || name.includes("ventricular rate") || name === "hr")) {
      m.heartRate = {
        name: "Heart Rate",
        value: val,
        numericValue: num,
        unit: obs.unit || "bpm",
        normalRange: STANDARD_ECG_RANGES.heartRate.label,
        status: evaluateECGMetricStatus("heartRate", num),
        confidence: obs.confidence || 0.95,
      };
    } else if (!m.prInterval && (name.includes("pr interval") || name === "pr")) {
      m.prInterval = {
        name: "PR Interval",
        value: val,
        numericValue: num,
        unit: obs.unit || "ms",
        normalRange: STANDARD_ECG_RANGES.prInterval.label,
        status: evaluateECGMetricStatus("prInterval", num),
        confidence: obs.confidence || 0.95,
      };
    } else if (!m.qrsDuration && (name.includes("qrs duration") || name === "qrs")) {
      m.qrsDuration = {
        name: "QRS Duration",
        value: val,
        numericValue: num,
        unit: obs.unit || "ms",
        normalRange: STANDARD_ECG_RANGES.qrsDuration.label,
        status: evaluateECGMetricStatus("qrsDuration", num),
        confidence: obs.confidence || 0.95,
      };
    } else if (!m.qtInterval && (name.includes("qt interval") || name === "qt")) {
      m.qtInterval = {
        name: "QT Interval",
        value: val,
        numericValue: num,
        unit: obs.unit || "ms",
        normalRange: STANDARD_ECG_RANGES.qtInterval.label,
        status: evaluateECGMetricStatus("qtInterval", num),
        confidence: obs.confidence || 0.95,
      };
    } else if (!m.qtcInterval && (name.includes("qtc") || name.includes("corrected qt"))) {
      m.qtcInterval = {
        name: "QTc (Corrected)",
        value: val,
        numericValue: num,
        unit: obs.unit || "ms",
        normalRange: STANDARD_ECG_RANGES.qtcInterval.label,
        status: evaluateECGMetricStatus("qtcInterval", num),
        confidence: obs.confidence || 0.95,
      };
    } else if (!m.pAxis && (name.includes("p axis") || name === "p-axis")) {
      m.pAxis = {
        name: "P Axis",
        value: val,
        numericValue: num,
        unit: obs.unit || "deg",
        normalRange: STANDARD_ECG_RANGES.pAxis.label,
        status: evaluateECGMetricStatus("pAxis", num),
        confidence: obs.confidence || 0.92,
      };
    } else if (!m.qrsAxis && (name.includes("qrs axis") || name === "qrs-axis")) {
      m.qrsAxis = {
        name: "QRS Axis",
        value: val,
        numericValue: num,
        unit: obs.unit || "deg",
        normalRange: STANDARD_ECG_RANGES.qrsAxis.label,
        status: evaluateECGMetricStatus("qrsAxis", num),
        confidence: obs.confidence || 0.94,
      };
    } else if (!m.tAxis && (name.includes("t axis") || name === "t-axis")) {
      m.tAxis = {
        name: "T Axis",
        value: val,
        numericValue: num,
        unit: obs.unit || "deg",
        normalRange: STANDARD_ECG_RANGES.tAxis.label,
        status: evaluateECGMetricStatus("tAxis", num),
        confidence: obs.confidence || 0.92,
      };
    } else if (!m.rhythm && (name.includes("rhythm") || name.includes("sinus rhythm"))) {
      m.rhythm = {
        name: "Rhythm",
        value: val,
        numericValue: null,
        unit: "",
        normalRange: "Sinus Rhythm",
        status: val.toLowerCase().includes("sinus") ? "NORMAL" : "NOT_PROVIDED",
        confidence: obs.confidence || 0.95,
      };
    }
  }

  return {
    ...ecg,
    measurements: m,
  };
}
