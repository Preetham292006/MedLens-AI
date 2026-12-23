import { NextRequest, NextResponse } from "next/server";
import { extractMedicalReportAI } from "@/lib/gemini";
import { processMultipleDocuments, FileInputItem } from "@/lib/multiProcessor";
import { extractTextFromPDF } from "@/lib/pdfExtractor";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Maximum allowable file size: 25MB
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
];

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // 1. Multipart Form Data (Single or Multiple File Upload)
    let isFormData = contentType.includes("multipart/form-data") || contentType.includes("multipart");
    if (!isFormData && !contentType.includes("application/json") && typeof req.formData === "function") {
      isFormData = true;
    }

    if (isFormData) {
      let formData: FormData;
      try {
        formData = await req.formData();
      } catch {
        formData = new FormData();
      }
      
      // Support both single "file" and multi-file "files" fields
      const allFiles: File[] = [];
      const fileSingle = formData.get("file") as File | null;
      if (fileSingle) allFiles.push(fileSingle);

      const filesMulti = formData.getAll("files") as File[];
      for (const f of filesMulti) {
        if (!allFiles.some(existing => existing.name === f.name && existing.size === f.size)) {
          allFiles.push(f);
        }
      }

      const textParam = formData.get("text") as string | null;

      if (allFiles.length === 0 && !textParam) {
        return NextResponse.json(
          { error: "No file or text content provided in request." },
          { status: 400 }
        );
      }

      // If multiple files or single file, route through Multi-File Processing Pipeline
      if (allFiles.length > 0) {
        const fileItems: FileInputItem[] = [];

        for (const file of allFiles) {
          if (file.size > MAX_FILE_SIZE_BYTES) {
            return NextResponse.json(
              { error: `File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)}MB) exceeds 25MB limit.` },
              { status: 400 }
            );
          }

          if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
            return NextResponse.json(
              { error: `Unsupported file format for "${file.name}" (${file.type}). Allowed: PDF, PNG, JPEG, WEBP, TXT.` },
              { status: 400 }
            );
          }

          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const isPlainText = file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt");
          const isPDF = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

          if (isPlainText) {
            fileItems.push({
              name: file.name,
              size: file.size,
              mimeType: "text/plain",
              text: buffer.toString("utf-8"),
              buffer,
            });
          } else if (isPDF) {
            let extractedPdfText: string | undefined;
            try {
              const pdfRes = extractTextFromPDF(buffer);
              if (pdfRes.hasText) {
                extractedPdfText = pdfRes.text;
              }
            } catch (pdfErr) {
              console.warn(`[Extract API] Failed native text extraction for ${file.name}:`, pdfErr);
            }

            fileItems.push({
              name: file.name,
              size: file.size,
              mimeType: "application/pdf",
              text: extractedPdfText,
              base64: buffer.toString("base64"),
              buffer,
            });
          } else {
            const resolvedMime = file.type || 
              (file.name.toLowerCase().endsWith(".png") ? "image/png" : 
               file.name.toLowerCase().endsWith(".jpg") || file.name.toLowerCase().endsWith(".jpeg") ? "image/jpeg" : 
               "application/pdf");

            fileItems.push({
              name: file.name,
              size: file.size,
              mimeType: resolvedMime,
              base64: buffer.toString("base64"),
              buffer,
            });
          }
        }

        const multiResult = await processMultipleDocuments(fileItems);
        const rawKey = process.env.GEMINI_API_KEY || "";
        const aiConfigured = rawKey.trim().length > 0 && rawKey.trim() !== "your_gemini_api_key_here";

        return NextResponse.json({
          results: multiResult.allObservations,
          observations: multiResult.allObservations,
          documents: multiResult.documents,
          ecgAnalysis: multiResult.primaryECG,
          radiologyFinding: multiResult.primaryRadiology,
          extractedPatient: multiResult.extractedPatientMetadata,
          totalObservations: multiResult.totalObservations,
          successCount: multiResult.successCount,
          failureCount: multiResult.failureCount,
          duplicateCount: multiResult.duplicateCount,
          isMultiDocument: fileItems.length > 1,
          isMockFallback: !aiConfigured,
        });
      }

      if (textParam) {
        const extraction = await extractMedicalReportAI({
          text: textParam,
          fileName: "Pasted_Clinical_Notes.txt",
        });
        return NextResponse.json({
          ...extraction,
          observations: extraction.results,
        });
      }
    }

    // 2. JSON Payload (Pasted Text, Direct Raw String, or array of texts)
    if (contentType.includes("application/json")) {
      const body = await req.json();
      
      // Support array of documents in JSON payload
      if (Array.isArray(body.documents)) {
        const fileItems: FileInputItem[] = body.documents.map((d: { text: string; fileName?: string }) => ({
          name: d.fileName || "Document.txt",
          size: d.text.length,
          mimeType: "text/plain",
          text: d.text,
        }));
        const multiResult = await processMultipleDocuments(fileItems);
        return NextResponse.json({
          results: multiResult.allObservations,
          observations: multiResult.allObservations,
          documents: multiResult.documents,
          ecgAnalysis: multiResult.primaryECG,
          radiologyFinding: multiResult.primaryRadiology,
          totalObservations: multiResult.totalObservations,
          isMultiDocument: true,
        });
      }

      if (!body.text || typeof body.text !== "string" || body.text.trim() === "") {
        return NextResponse.json(
          { error: "Empty or invalid text content provided." },
          { status: 400 }
        );
      }

      const extraction = await extractMedicalReportAI({
        text: body.text,
        fileName: body.fileName || "Pasted_Lab_Report.txt",
      });

      return NextResponse.json({
        ...extraction,
        observations: extraction.results,
      });
    }

    return NextResponse.json(
      { error: "Unsupported Content-Type. Use multipart/form-data or application/json." },
      { status: 400 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API/extract] Internal server error:", message);
    return NextResponse.json(
      { error: "Failed to process medical report: " + message },
      { status: 500 }
    );
  }
}

