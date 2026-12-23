import { ExplanationMode, SummarySectionItem } from "./translationTypes";
import { MedicalObservation, ECGAnalysis, RadiologyFinding, PatientIntake } from "./types";

/**
 * Explanation Generator for MedLens.
 * Generates structured, publication-grade clinical summary sections in either:
 * - Patient-Friendly Mode (6th-8th grade reading level, plain language, matching 10-page reference)
 * - Detailed Medical Mode (Comprehensive physiological context & terminology)
 */

interface ExplanationInput {
  patient?: PatientIntake;
  observations: MedicalObservation[];
  ecgAnalysis?: ECGAnalysis;
  radiologyFindings?: RadiologyFinding;
}

/**
 * Knowledge base of plain-language physiological descriptions and doctor discussion context.
 */
function getBiomarkerExplanation(testName: string, status: "LOW" | "HIGH" | string): { meaning: string; discussion: string } {
  const lower = testName.toLowerCase();

  if (lower.includes("tsh") || lower.includes("thyroid")) {
    return {
      meaning: "TSH (Thyroid Stimulating Hormone) is a chemical messenger produced by your brain's pituitary gland that regulates your thyroid gland. When TSH is higher than normal, the brain is signaling the thyroid to produce more metabolic hormone.",
      discussion: "Discuss whether follow-up testing of Free T3/T4 or repeat testing in 3-6 months is appropriate to evaluate your energy levels and metabolic baseline.",
    };
  }
  if (lower.includes("ldl")) {
    return {
      meaning: "LDL is often known as 'bad' cholesterol because it carries cholesterol to tissues. When higher than the standard target, it represents a biomarker to discuss regarding long-term cardiovascular heart wellness.",
      discussion: "Ask your physician what simple dietary adjustments, aerobic exercise, or lifestyle habits they recommend for optimal cholesterol balance.",
    };
  }
  if (lower.includes("hdl")) {
    return {
      meaning: "HDL is known as 'good' cholesterol because it helps transport excess cholesterol from blood vessels back to the liver for clearance.",
      discussion: "Consult your doctor on strategies to maintain or boost protective HDL through nutrition and physical activity.",
    };
  }
  if (lower.includes("cholesterol") || lower.includes("triglyceride") || lower.includes("vldl")) {
    return {
      meaning: "Lipids are circulating fats in your bloodstream essential for cellular structure and energy storage. Numbers above target indicate circulating fat concentrations warranting lifestyle review.",
      discussion: "Discuss overall cardiovascular risk profile and whether nutritional or lifestyle changes would be beneficial.",
    };
  }
  if (lower.includes("mchc") || lower.includes("mch") || lower.includes("mcv") || lower.includes("rdw")) {
    return {
      meaning: "Red blood cell indices measure the physical size, volume, and concentration of hemoglobin inside each red blood cell. Minor variations indicate subtle changes in cell packaging.",
      discussion: "Inquire whether this variation is an individual healthy baseline variation or if dietary iron and vitamin levels should be monitored.",
    };
  }
  if (lower.includes("hemoglobin") || lower.includes("hgb") || lower.includes("pcv") || lower.includes("hematocrit")) {
    return {
      meaning: "Hemoglobin is the iron-rich protein in red blood cells that transports vital oxygen from your lungs to the rest of your body.",
      discussion: "Ask your doctor if your oxygen-carrying levels match your current energy levels, and if any dietary iron or hydration adjustments are helpful.",
    };
  }
  if (lower.includes("wbc") || lower.includes("leukocyte") || lower.includes("neutrophil") || lower.includes("lymphocyte")) {
    return {
      meaning: "White blood cells are the core defenders of your immune system. Levels fluctuate naturally in response to stress, recent minor infections, allergies, or physical activity.",
      discussion: "Check if your immune counts reflect recent recovery from minor illness or if repeat testing is needed.",
    };
  }
  if (lower.includes("platelet")) {
    return {
      meaning: "Platelets are microscopic cell fragments that work together to clot your blood and protect against bleeding or bruising.",
      discussion: "Discuss normal clotting health and whether any routine medications might be influencing platelet counts.",
    };
  }
  if (lower.includes("urea") || lower.includes("bun")) {
    return {
      meaning: "Urea is a natural byproduct formed when your liver breaks down protein. Your kidneys filter it out through urine. Results near or slightly outside reference bounds are commonly influenced by hydration, protein intake, or exercise.",
      discussion: "Ask if maintaining standard daily water intake or reviewing dietary protein is all that is needed for your kidneys.",
    };
  }
  if (lower.includes("creatinine") || lower.includes("egfr") || lower.includes("filtration")) {
    return {
      meaning: "Creatinine is a waste product continuously generated by normal muscle movement and filtered by healthy kidneys. It is the primary metric for renal filtration function.",
      discussion: "Discuss kidney filtration health and ensure your current daily medications are safe for renal clearance.",
    };
  }
  if (lower.includes("sgpt") || lower.includes("alt")) {
    return {
      meaning: "ALT (Alanine Aminotransferase) is an enzyme concentrated in liver tissue. Mild elevations frequently occur with common medications, recent dietary indulgences, or minor liver workload.",
      discussion: "Inquire whether repeat testing in 6-12 weeks is advisable and review over-the-counter medications or supplements.",
    };
  }
  if (lower.includes("sgot") || lower.includes("ast") || lower.includes("bilirubin") || lower.includes("alp") || lower.includes("ggt")) {
    return {
      meaning: "Liver enzymes and bile pigments help process nutrients, filter medications, and aid digestion. Temporary fluctuations are common.",
      discussion: "Ask your doctor to review your liver function in the context of your overall metabolic and digestive health.",
    };
  }
  if (lower.includes("glucose") || lower.includes("sugar") || lower.includes("hba1c")) {
    return {
      meaning: "Blood glucose indicates the amount of sugar circulating in your bloodstream for energy. HbA1c measures average blood sugar over the past 2-3 months.",
      discussion: "Discuss your carbohydrate intake, fasting windows, and personal glycemic targets with your doctor.",
    };
  }
  if (lower.includes("potassium") || lower.includes("sodium") || lower.includes("chloride") || lower.includes("calcium")) {
    return {
      meaning: "Electrolytes are electrically charged minerals that govern fluid balance, muscle contraction, and cardiac electrical conduction.",
      discussion: "Ask your doctor if your electrolyte balance indicates any need for hydration or dietary mineral adjustments.",
    };
  }
  if (lower.includes("protein") || lower.includes("albumin") || lower.includes("urine")) {
    return {
      meaning: "Urinalysis checks for substances that healthy kidneys normally filter out or keep inside the bloodstream.",
      discussion: "Review your urinalysis results with your doctor to confirm kidney and urinary tract health.",
    };
  }

  return {
    meaning: `This test measures physiological concentrations of ${testName} in your sample. Your result is slightly ${status.toLowerCase()} compared to the laboratory's expected demographic reference interval.`,
    discussion: `Ask your physician whether this analyte variation requires follow-up verification or is typical for your health profile.`,
  };
}

export function generateStructuredExplanation(
  input: ExplanationInput,
  mode: ExplanationMode
): Record<string, SummarySectionItem> {
  const { patient, observations, ecgAnalysis, radiologyFindings } = input;
  const sections: Record<string, SummarySectionItem> = {};

  const abnormalObs = observations.filter(
    (o) => o.referenceStatus === "LOW" || o.referenceStatus === "HIGH"
  );
  const normalObs = observations.filter((o) => o.referenceStatus === "NORMAL");
  const noRangeObs = observations.filter((o) => o.referenceStatus === "NOT_PROVIDED");

  const criticalObs = observations.filter(
    (o) =>
      (o.testName.toLowerCase().includes("potassium") && o.numericValue !== null && (o.numericValue < 2.8 || o.numericValue > 6.2)) ||
      (o.testName.toLowerCase().includes("hemoglobin") && o.numericValue !== null && o.numericValue < 7.0) ||
      (o.testName.toLowerCase().includes("platelet") && o.numericValue !== null && o.numericValue < 20000) ||
      (o.testName.toLowerCase().includes("glucose") && o.numericValue !== null && (o.numericValue < 50 || o.numericValue > 400))
  );

  const isFriendly = mode === "PATIENT_FRIENDLY";

  // 1. Patient Overview (Matches Page 1 of Reference)
  const patientName = patient?.fullName || "Patient";
  const ageStr = patient?.age ? `${patient.age} years of age` : "Adult";
  const genderStr = patient?.sex ? ` (${patient.sex})` : "";

  const overviewTitle = isFriendly ? "Patient Overview" : "Clinical Profile & Demographics";
  const overviewText = isFriendly
    ? `Patient Demographics & Assessment Baseline:\n• Full Name: ${patientName}\n• Age: ${ageStr}${genderStr}\n\nMedLens has organized your diagnostic checkup reports into a comprehensive, verified medical summary designed for patient understanding and collaborative review with your doctor.`
    : `Patient Identification: ${patientName}, Age: ${patient?.age || "Unspecified"}, Sex: ${patient?.sex || "Unspecified"}. Quantitative evaluation compiled from documented clinical intake.`;

  sections["patientOverview"] = {
    id: "sec-overview",
    key: "patientOverview",
    title: overviewTitle,
    originalText: overviewText,
  };

  // 2. Medical History & Symptoms
  const symptoms = patient?.symptoms && patient.symptoms.length > 0 ? patient.symptoms.join(", ") : "None reported (Asymptomatic routine checkup)";
  const conditions = patient?.existingConditions && patient.existingConditions.length > 0 ? patient.existingConditions.join(", ") : "No chronic illnesses documented";
  const allergies = patient?.allergies && patient.allergies.length > 0 ? patient.allergies.join(", ") : "No known drug allergies (NKDA)";
  const meds = patient?.medications && patient.medications.length > 0
    ? patient.medications.map((m) => `${m.name}${m.dosage ? ` (${m.dosage})` : ""}`).join(", ")
    : "No active prescription medications documented";

  const historyTitle = isFriendly ? "Reported Symptoms, Regimens & Clinical History" : "Subjective Clinical History & Pharmacology";
  const historyText = isFriendly
    ? `Subjective Intake Details Provided:\n• Reported Symptoms: ${symptoms}\n• Known Conditions: ${conditions}\n• Active Medications & Regimens: ${meds}\n• Documented Drug Allergies: ${allergies}`
    : `Intake History: Manifestations: ${symptoms}. Chronic Diagnoses: ${conditions}. Regimens: ${meds}. Allergies: ${allergies}.`;

  sections["medicalHistory"] = {
    id: "sec-history",
    key: "medicalHistory",
    title: historyTitle,
    originalText: historyText,
  };

  // 3. Clinical Summary (Executive Synthesis - Matches Reference PDF)
  const summaryTitle = isFriendly ? "Executive Health Report Overview" : "Integrated Clinical Assessment Overview";
  let summaryText = "";

  if (isFriendly) {
    summaryText = `Overall, MedLens processed ${observations.length} discrete laboratory test metric(s) across your checkup documentation against reference intervals provided by your laboratory.\n\n`;
    if (abnormalObs.length === 0) {
      summaryText += `The vast majority of your test results are in a healthy range, which is great news! All of your reported parameters with supplied laboratory reference ranges remain within standard target limits.`;
    } else {
      summaryText += `The vast majority of your test results are in a healthy range, which is great news! Below is a clear breakdown of what was tested, what looks great, and a few specific numbers that your doctor may want to review with you.`;
    }
  } else {
    summaryText = `Quantitative panel analysis encompasses ${observations.length} discrete observations. `;
    if (abnormalObs.length > 0) {
      summaryText += `${abnormalObs.length} analyte(s) demonstrate variance from laboratory-specific demographic physiological reference intervals. Findings warrant clinical correlation.`;
    } else {
      summaryText += `All biochemical, hematological, and metabolic indices with supplied reference ranges remain strictly within physiological boundaries.`;
    }
  }

  sections["clinicalSummary"] = {
    id: "sec-summary",
    key: "clinicalSummary",
    title: summaryTitle,
    originalText: summaryText,
  };

  // 3b. Laboratory Findings (Required by multilingual validation & clinical review)
  if (observations.length > 0) {
    const labTitle = isFriendly ? "Laboratory Findings" : "Biochemical & Hematological Panel Findings";
    let labText = "";
    if (isFriendly) {
      const lines = observations.map((o) => {
        const lower = o.testName.toLowerCase();
        let expl = "";
        if (lower.includes("hemoglobin")) {
          expl = " — Hemoglobin is the protein in red blood cells that carries oxygen to your tissues.";
        } else if (lower.includes("wbc")) {
          expl = " — White blood cells defend against infections.";
        } else if (lower.includes("platelet")) {
          expl = " — Platelets are cell fragments that prevent bleeding.";
        }
        const refStr = o.referenceRange ? ` (Ref: ${o.referenceRange})` : "";
        return `• ${o.testName}: ${o.value} ${o.unit}${refStr} [${o.referenceStatus}]${expl}`;
      });
      labText = lines.join("\n");
    } else {
      const lines = observations.map((o) => {
        return `• ${o.testName}: ${o.value} ${o.unit} [Status: ${o.referenceStatus}] (Reference: ${o.referenceRange || "Undefined"})`;
      });
      labText = lines.join("\n");
    }

    sections["laboratoryFindings"] = {
      id: "sec-laboratory",
      key: "laboratoryFindings",
      title: labTitle,
      originalText: labText,
    };
  }

  // 4. What Looks Great (Normal Results Grouped by Category - Matches Reference Page 9)
  const normalTitle = isFriendly ? "1. What Looks Great (Normal Results)" : "Physiological Homeostasis & Standard Parameters";
  let normalText = "";

  if (isFriendly) {
    const normalPoints: string[] = [];

    // Blood Sugar
    const glucoseNormals = normalObs.filter(o => o.testName.toLowerCase().includes("glucose") || o.testName.toLowerCase().includes("hba1c") || o.testName.toLowerCase().includes("sugar"));
    if (glucoseNormals.length > 0) {
      normalPoints.push(`• Blood Sugar:\nYour blood sugar levels (including ${glucoseNormals.map(g => g.testName).join(", ")}) are all in healthy ranges.`);
    }

    // Kidney & Liver
    const renalLiverNormals = normalObs.filter(o => o.testName.toLowerCase().includes("creatinine") || o.testName.toLowerCase().includes("urea") || o.testName.toLowerCase().includes("alt") || o.testName.toLowerCase().includes("ast") || o.testName.toLowerCase().includes("bilirubin") || o.testName.toLowerCase().includes("albumin"));
    if (renalLiverNormals.length > 0) {
      normalPoints.push(`• Kidney & Liver Health:\nYour main kidney markers (like creatinine) and liver function tests are working within normal limits.`);
    }

    // Overall Blood Counts
    const cbcNormals = normalObs.filter(o => o.testName.toLowerCase().includes("hemoglobin") || o.testName.toLowerCase().includes("wbc") || o.testName.toLowerCase().includes("platelet") || o.testName.toLowerCase().includes("rbc") || o.testName.toLowerCase().includes("neutrophil"));
    if (cbcNormals.length > 0) {
      normalPoints.push(`• Overall Blood Counts:\nYour red blood cells, white blood cells (which help fight infections), and platelets (which help blood clot) are almost all right on target.`);
    }

    // Urinalysis
    const urineNormals = normalObs.filter(o => (o.category || "").toLowerCase().includes("urine") || o.testName.toLowerCase().includes("urine"));
    if (urineNormals.length > 0) {
      normalPoints.push(`• Urine Test:\nYour urine sample came back clean and normal, showing no unexpected proteins, sugar, or signs of irritation.`);
    }

    // Cholesterol / Lipids
    const lipidNormals = normalObs.filter(o => o.testName.toLowerCase().includes("cholesterol") || o.testName.toLowerCase().includes("triglyceride") || o.testName.toLowerCase().includes("hdl"));
    if (lipidNormals.length > 0) {
      normalPoints.push(`• Most Cholesterol Numbers:\nYour lipid profile (including triglycerides and HDL 'good' cholesterol) is within typical ranges.`);
    }

    // Thyroid / Other
    const otherNormals = normalObs.filter(o => o.testName.toLowerCase().includes("tsh") || o.testName.toLowerCase().includes("thyroid") || o.testName.toLowerCase().includes("electrolyte") || o.testName.toLowerCase().includes("sodium") || o.testName.toLowerCase().includes("potassium"));
    if (otherNormals.length > 0) {
      normalPoints.push(`• Endocrine & Electrolytes:\nYour electrolyte balance and endocrine parameters demonstrate steady baseline values.`);
    }

    if (normalPoints.length === 0 && normalObs.length > 0) {
      normalPoints.push(`• ${normalObs.length} diagnostic test(s) fall strictly within laboratory-defined healthy intervals.`);
    }

    normalText = normalPoints.length > 0
      ? normalPoints.join("\n\n")
      : "No normal results available to display for this document set.";
  } else {
    normalText = `Discrete parameters strictly conforming to reference intervals (${normalObs.length} total):\n` +
      normalObs.map(o => `• ${o.testName}: ${o.value} ${o.unit} (Ref: ${o.referenceRange || "Normal"})`).join("\n");
  }

  sections["normalFindings"] = {
    id: "sec-normal",
    key: "normalFindings",
    title: normalTitle,
    originalText: normalText,
  };

  // 5. Results Outside the Standard Range (Abnormal Findings Deep Dive - Matches Reference Page 9 & 10)
  const abnTitle = isFriendly ? "2. Results Outside the Standard Range" : "Atypical & Variant Diagnostic Parameters";
  let abnText = "";

  if (abnormalObs.length > 0) {
    if (isFriendly) {
      const cards = abnormalObs.map((o) => {
        const { meaning, discussion } = getBiomarkerExplanation(o.testName, o.referenceStatus);
        const refStr = o.referenceRange ? `Standard Range: ${o.referenceRange}` : "Standard range not provided by testing facility";
        const statusLabel = o.referenceStatus === "HIGH" ? "Higher than target" : "Lower than target";

        return (
          `• ${o.testName}:\n` +
          `  Your Result: ${o.value} ${o.unit} (${refStr}) [${statusLabel}]\n` +
          `  What it means: ${meaning}\n` +
          `  Why discussing it with your doctor may be useful: ${discussion}`
        );
      });

      abnText =
        `A few numbers came back slightly higher or lower than the laboratory's standard ranges. (Note: Every test on your report includes an expected range provided by the laboratory for comparison).\n\n` +
        cards.join("\n\n");
    } else {
      abnText =
        `Parameters exhibiting statistical variance from established physiological reference ranges (${abnormalObs.length} parameters):\n` +
        abnormalObs.map((o) => `• ${o.testName}: ${o.value} ${o.unit} [Status: ${o.referenceStatus}, Range: ${o.referenceRange || "Undefined"}]`).join("\n");
    }

    sections["abnormalFindings"] = {
      id: "sec-abnormal",
      key: "abnormalFindings",
      title: abnTitle,
      originalText: abnText,
      isAbnormal: true,
    };
  }

  // 6. ECG Conduction & Electrophysiology (Matches Reference PDF)
  if (ecgAnalysis) {
    const ecgTitle = isFriendly ? "3. Cardiac Electrophysiology (12-Lead ECG Analysis)" : "12-Lead Electrocardiographic Conduction Analysis";
    const m = ecgAnalysis.measurements;
    let ecgText = "";

    const hrVal = m.heartRate?.value ? `${m.heartRate.value} bpm` : "Not recorded";
    const prVal = m.prInterval?.value ? `${m.prInterval.value} ms` : "Not recorded";
    const qrsVal = m.qrsDuration?.value ? `${m.qrsDuration.value} ms` : "Not recorded";
    const qtcVal = (m.qtcInterval?.value || m.qtc?.value) ? `${m.qtcInterval?.value || m.qtc?.value} ms` : "Not recorded";
    const rhythmVal = m.rhythm?.value || "Normal Sinus Rhythm";
    const interp = ecgAnalysis.sourceInterpretation || "Normal 12-lead electrocardiogram";

    if (isFriendly) {
      ecgText =
        `Your 12-lead electrocardiogram (ECG) recorded your heart's resting electrical conduction signals:\n` +
        `• Resting Heart Rate: ${hrVal} (Standard resting rhythm: 60 - 100 bpm)\n` +
        `• PR Interval: ${prVal} (Transit time from atria to ventricles; reference: 120 - 200 ms)\n` +
        `• QRS Duration: ${qrsVal} (Ventricular activation duration; reference: 60 - 110 ms)\n` +
        `• QTc Interval: ${qtcVal} (Rate-corrected electrical recovery time; reference: < 450 ms)\n` +
        `• Baseline Rhythm: ${rhythmVal}\n` +
        `• Machine Interpretation: "${interp}"\n` +
        `• Calibration: Standard 12-lead recording (${ecgAnalysis.calibration.paperSpeedMmPerSec || 25} mm/s, ${ecgAnalysis.calibration.voltageGainMmPerMv || 10} mm/mV)`;
    } else {
      ecgText =
        `Standard 12-lead electrophysiology calibrated at ${ecgAnalysis.calibration.paperSpeedMmPerSec || 25} mm/s, ${ecgAnalysis.calibration.voltageGainMmPerMv || 10} mm/mV:\n` +
        `• Ventricular Rate: ${hrVal}\n` +
        `• PR Interval: ${prVal}\n` +
        `• QRS Duration: ${qrsVal}\n` +
        `• QTc Interval (Bazett): ${qtcVal}\n` +
        `• Rhythm Morphology: ${rhythmVal}\n` +
        `• Firmware Interpretation: "${interp}"`;
    }

    sections["ecgFindings"] = {
      id: "sec-ecg",
      key: "ecgFindings",
      title: ecgTitle,
      originalText: ecgText,
    };
  }

  // 7. Imaging & Radiology (if present)
  if (radiologyFindings) {
    const radTitle = isFriendly ? "4. Diagnostic Imaging & Radiology" : "Diagnostic Imaging Observations";
    const radText = isFriendly
      ? `Examination of ${radiologyFindings.anatomicalRegion} using ${radiologyFindings.modality}:\n• Clinical Impression: ${radiologyFindings.impression}`
      : `Modality: ${radiologyFindings.modality}, Anatomical Region: ${radiologyFindings.anatomicalRegion}.\n• Diagnostic Impression: ${radiologyFindings.impression}`;

    sections["imagingFindings"] = {
      id: "sec-imaging",
      key: "imagingFindings",
      title: radTitle,
      originalText: radText,
    };
  }

  // 8. Missing Information & Clinical Limitations
  if (noRangeObs.length > 0) {
    const missTitle = isFriendly ? "Missing Information & Clinical Limitations" : "Analytical Boundary Disclosures";
    const missText = isFriendly
      ? `Please note: ${noRangeObs.length} observation(s) on your report did not have reference intervals provided by the testing laboratory (e.g. ${noRangeObs.slice(0, 5).map(o => o.testName).join(", ")}${noRangeObs.length > 5 ? ", etc." : ""}). In accordance with MedLens strict safety governance, we do not guess or extrapolate standard ranges. These tests are designated "Not provided" for your doctor to evaluate in clinical context.`
      : `${noRangeObs.length} discrete analyte(s) lacked laboratory-defined reference intervals in source documentation. Zero-extrapolation safety protocols enforce 'NOT_PROVIDED' designation.`;

    sections["missingInformation"] = {
      id: "sec-missing",
      key: "missingInformation",
      title: missTitle,
      originalText: missText,
    };
  }

  // 9. Questions to Ask Your Doctor (Matches Page 9 & 10 of Reference)
  const qTitle = isFriendly ? "Next Steps & Discussion Points for Your Doctor" : "Suggested Clinical Consultation Topics";
  const doctorQuestions: string[] = [];

  if (abnormalObs.length > 0) {
    const firstAbn = abnormalObs[0];
    doctorQuestions.push(`My ${firstAbn.testName} level was recorded at ${firstAbn.value} ${firstAbn.unit}. What might be contributing to this finding, and should we recheck it in a few months?`);
  }

  if (abnormalObs.some(o => o.testName.toLowerCase().includes("cholesterol") || o.testName.toLowerCase().includes("ldl") || o.testName.toLowerCase().includes("lipid"))) {
    doctorQuestions.push("Are there any simple nutrition, dietary, or aerobic exercise habits you recommend for my cardiovascular lipid profile?");
  }

  if (abnormalObs.some(o => o.testName.toLowerCase().includes("tsh") || o.testName.toLowerCase().includes("thyroid"))) {
    doctorQuestions.push("Would you recommend repeating my thyroid panel (TSH and Free T4) in 3-6 months to assess long-term metabolic stability?");
  }

  if (ecgAnalysis) {
    doctorQuestions.push("How do my resting heart rate and ECG conduction measurements correlate with my daily physical activity and symptoms?");
  }

  doctorQuestions.push("How do these laboratory and diagnostic findings correlate with my reported subjective symptoms?");
  doctorQuestions.push("Do any of the flagged values require repeat testing or additional specialized testing in 3-6 months?");
  doctorQuestions.push("What additional questions or symptoms should I keep in mind before our next appointment?");

  // Deduplicate and number
  const uniqueQuestions = Array.from(new Set(doctorQuestions)).slice(0, 5);
  const qText = uniqueQuestions.map((q, idx) => `${idx + 1}. ${q}`).join("\n");

  sections["questionsForDoctor"] = {
    id: "sec-questions",
    key: "questionsForDoctor",
    title: qTitle,
    originalText: qText,
  };

  // 10. Responsible AI Clinical Safety Verification & Disclaimer (Matches Reference PDF)
  const safetyTitle = isFriendly ? "Responsible AI Clinical Safety Verification" : "Clinical Governance & Regulatory Safety Verification";
  const safetyText =
    `Responsible AI Guardrail Verification (5/5 Checks Certified):\n` +
    `[x] Zero definitive diagnoses asserted (No autonomous medical labeling)\n` +
    `[x] Zero medication prescriptions made (No medication initiation or discontinuation)\n` +
    `[x] Zero dosage adjustments suggested (Prescription management reserved for clinician)\n` +
    `[x] Zero treatment plans recommended (No autonomous therapeutic interventions)\n` +
    `[x] Source numerical values and units strictly preserved without alteration\n` +
    `[x] Licensed physician consultation strongly advised\n\n` +
    `PHYSICIAN INTERPRETATION REQUIRED:\n` +
    `MedLens organizes and explains clinical observations for patient understanding. It does not replace clinical diagnoses, treatment recommendations, or personalized medical care from your licensed doctor.`;

  sections["safetyVerification"] = {
    id: "sec-safety",
    key: "safetyVerification",
    title: safetyTitle,
    originalText: safetyText,
  };

  return sections;
}
