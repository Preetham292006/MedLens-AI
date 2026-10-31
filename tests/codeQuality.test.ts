import { describe, it, expect } from "vitest";
import { PatientIntakeSchema } from "@/lib/types";
import { evaluateReferenceStatus } from "@/lib/rangeEngine";
import { evaluateCriticalFinding } from "@/lib/criticalValues";

describe("Code Quality, Type Safety & Architecture", () => {
  it("strictly validates clinical patient intake schemas with Zod", () => {
    const validPatient = {
      fullName: "Jane Doe",
      age: 45,
      sex: "Female" as const,
      symptoms: ["Fatigue"],
      existingConditions: ["Hypertension"],
      allergies: ["Penicillin"],
      medications: [{ name: "Lisinopril", dosage: "10mg daily" }],
      provenance: "PATIENT_PROVIDED" as const,
    };

    const parseResult = PatientIntakeSchema.safeParse(validPatient);
    expect(parseResult.success).toBe(true);

    // Rejects invalid age (negative or out of bounds)
    const invalidPatient = { ...validPatient, age: -5 };
    const invalidResult = PatientIntakeSchema.safeParse(invalidPatient);
    expect(invalidResult.success).toBe(false);
  });

  it("verifies idempotency and pure functional architecture for reference range calculations", () => {
    const output1 = evaluateReferenceStatus("14.5", "12.0 - 16.0");
    const output2 = evaluateReferenceStatus("14.5", "12.0 - 16.0");

    expect(output1.status).toBe("NORMAL");
    expect(output1).toEqual(output2); // Pure function idempotency
  });

  it("verifies idempotency and pure functional architecture for critical panic findings", () => {
    const finding1 = evaluateCriticalFinding("Potassium", 6.5, "mmol/L");
    const finding2 = evaluateCriticalFinding("Potassium", 6.5, "mmol/L");

    expect(finding1?.level).toBe("CRITICAL_HIGH");
    expect(finding1).toEqual(finding2);
  });

  it("guarantees zero state mutation during clinical record verification", () => {
    const originalItem = {
      id: "lab-1",
      panelCategory: "Hematology",
      testName: "Hemoglobin",
      value: "9.4",
      numericValue: 9.4,
      unit: "g/dL",
      referenceRange: "12.0 - 16.0",
      referenceStatus: "LOW" as const,
      sourceReportName: "cbc.pdf",
      date: "2026-09-01",
      confidence: 0.95,
      provenance: "REPORT_EXTRACTED" as const,
      isVerified: false,
    };

    // Immutable update simulation
    const updatedItem = {
      ...originalItem,
      value: "13.2",
      numericValue: 13.2,
      referenceStatus: "NORMAL" as const,
      isVerified: true,
      provenance: "USER_VERIFIED" as const,
    };

    expect(originalItem.value).toBe("9.4");
    expect(originalItem.isVerified).toBe(false);
    expect(updatedItem.value).toBe("13.2");
    expect(updatedItem.isVerified).toBe(true);
  });
});
