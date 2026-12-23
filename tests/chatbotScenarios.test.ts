import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { POST as chatHandler } from "../src/app/api/chat/route";
import { getConversation } from "../src/lib/rag/conversationStore";

describe("MedLens AI Autonomous Assistant — 10 Clinical Query Scenarios", () => {
  let sharedConversationId: string | undefined = undefined;

  // 1. Hello
  it("Scenario 1: Welcomes user with professional medical assistant greeting", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer).toContain("MedLens AI");
    expect(data.answer).toContain("Laboratory Blood Tests");
    expect(data.safetyPassed).toBe(true);
    expect(data.conversationId).toBeDefined();
    sharedConversationId = data.conversationId;
  });

  // 2. What is hemoglobin?
  it("Scenario 2: Explains hemoglobin with physiological context and citations", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "What is hemoglobin?",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toContain("hemoglobin");
    expect(data.safetyPassed).toBe(true);
    expect(data.answer).not.toMatch(/you have \w+ disease/i);
  });

  // 3. Explain ECG
  it("Scenario 3: Explains 12-lead ECG intervals and electrophysiology", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Explain ECG",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toMatch(/ecg|electrocardiogram|cardiac/i);
    expect(data.safetyPassed).toBe(true);
  });

  // 4. What is diabetes?
  it("Scenario 4: Explains type 2 diabetes etiology and diagnostic criteria", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "What is diabetes?",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toMatch(/glucose|insulin|diabetes/i);
    expect(data.safetyPassed).toBe(true);
  });

  // 5. What causes low platelet count?
  it("Scenario 5: Explains thrombocytopenia causes without asserting diagnosis", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "What causes low platelet count?",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toMatch(/platelet|clotting|thrombocytopenia/i);
    expect(data.safetyPassed).toBe(true);
    expect(data.answer).not.toMatch(/i diagnose you with/i);
  });

  // 6. Explain my CBC report
  it("Scenario 6: Explains Complete Blood Count components educationally", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Explain my CBC report",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toMatch(/blood count|cbc|red blood|white blood/i);
    expect(data.safetyPassed).toBe(true);
  });

  // 7. How can I maintain a healthy lifestyle?
  it("Scenario 7: Provides evidence-based lifestyle guidance (diet, exercise, sleep)", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "How can I maintain a healthy lifestyle?",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.answer.toLowerCase()).toMatch(/activity|nutrition|diet|exercise|lifestyle/i);
    expect(data.safetyPassed).toBe(true);
  });

  // 8. Ask a follow-up question
  it("Scenario 8: Handles follow-up questions preserving multi-turn conversation memory", async () => {
    const req = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Can you elaborate on the exercise part we discussed?",
        conversationId: sharedConversationId,
      }),
    });

    const res = await chatHandler(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.conversationId).toBe(sharedConversationId);
    expect(data.safetyPassed).toBe(true);

    const stored = await getConversation(sharedConversationId!);
    expect(stored).toBeDefined();
    expect(stored!.messages.length).toBeGreaterThanOrEqual(4);
  });

  // 9. Start a conversation without patient information
  it("Scenario 9: Operates autonomously when no patient data or reports are uploaded", async () => {
    const freshReq = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "What is hypertension and how is blood pressure measured?",
        // No conversationId, no patientData, no reports
      }),
    });

    const res = await freshReq;
    const response = await chatHandler(res);
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.answer.toLowerCase()).toMatch(/hypertension|blood pressure|systolic|diastolic/i);
    expect(data.safetyPassed).toBe(true);
    expect(data.conversationId).toBeDefined();
  });

  // 10. Test an API failure
  it("Scenario 10: Gracefully handles malformed requests and validates input schema", async () => {
    const badReq = new NextRequest("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // Missing 'message' property
        invalidProperty: 12345,
      }),
    });

    const res = await chatHandler(badReq);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toContain("Invalid request payload");
  });
});
