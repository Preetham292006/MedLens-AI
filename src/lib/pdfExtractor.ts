
import zlib from "zlib";

export interface PDFExtractionResult {
  text: string;
  pageCount: number;
  hasText: boolean;
  extractionMethod: "NATIVE_PDF_STREAM_CMAP" | "PLAIN_TEXT_FALLBACK" | "EMPTY";
  metadata?: {
    title?: string;
    producer?: string;
    creationDate?: string;
  };
  diagnostics: {
    streamCount: number;
    textStreamCount: number;
    cmapEntriesCount: number;
    extractedCharCount: number;
    foundEcgMarkers: boolean;
  };
}

/**
 * Safely decodes PDF literal strings.
 * Handles UTF-16BE encoding (alternating null bytes), standard escape sequences, and PDF literals.
 */
function decodePdfLiteralString(raw: string): string {
  if (raw.includes("\u0000")) {
    let clean = "";
    for (let i = 0; i < raw.length; i++) {
      if (raw.charCodeAt(i) === 0 && i + 1 < raw.length) {
        clean += raw[i + 1];
        i++;
      } else if (raw.charCodeAt(i) !== 0) {
        clean += raw[i];
      }
    }
    return clean;
  }
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

/**
 * Robust extraction of digital text and electrophysiology markers from a PDF Buffer.
 * Supports embedded font CMaps, Identity-H ToUnicode tables, multi-stream arrays, and plain text streams.
 */
export function extractTextFromPDF(pdfBuffer: Buffer): PDFExtractionResult {
  const bufLen = pdfBuffer.length;
  let textStreamCount = 0;
  let cmapEntriesCount = 0;

  // 1. Extract all streams using linear buffer search (O(N), no ReDoS)
  const streams: Array<{ index: number; data: Buffer }> = [];
  let sSearchIdx = 0;
  while ((sSearchIdx = pdfBuffer.indexOf(Buffer.from("stream"), sSearchIdx)) !== -1) {
    const end = pdfBuffer.indexOf(Buffer.from("endstream"), sSearchIdx);
    if (end === -1) break;

    let sStart = sSearchIdx + 6;
    if (pdfBuffer[sStart] === 0x0d && pdfBuffer[sStart + 1] === 0x0a) sStart += 2;
    else if (pdfBuffer[sStart] === 0x0a || pdfBuffer[sStart] === 0x0d) sStart += 1;

    const chunk = pdfBuffer.subarray(sStart, end);
    try {
      const uncompressed = zlib.inflateSync(chunk);
      streams.push({ index: streams.length, data: uncompressed });
    } catch {
      streams.push({ index: streams.length, data: chunk });
    }
    sSearchIdx = end + 9;
  }

  // 2. Linear scan of PDF objects for ToUnicode CMaps and fonts
  const charMaps = new Map<string, string>();
  for (const s of streams) {
    const str = s.data.toString("latin1");
    if (str.includes("beginbfchar")) {
      const bfcharMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
      for (const match of bfcharMatches) {
        const srcHex = match[1].toUpperCase();
        const dstHex = match[2];
        let decoded = "";
        for (let i = 0; i < dstHex.length; i += 4) {
          const chunk = dstHex.substring(i, i + 4);
          if (chunk.length === 4) {
            const code = parseInt(chunk, 16);
            if (!isNaN(code)) decoded += String.fromCharCode(code);
          }
        }
        if (!decoded && dstHex.length === 2) {
          const code = parseInt(dstHex, 16);
          if (!isNaN(code)) decoded = String.fromCharCode(code);
        }

        if (decoded) {
          charMaps.set(srcHex, decoded);
          if (srcHex.length === 2) {
            charMaps.set("00" + srcHex, decoded);
          } else if (srcHex.length === 4 && srcHex.startsWith("00")) {
            charMaps.set(srcHex.substring(2), decoded);
          }
          cmapEntriesCount++;
        }
      }
    }

    if (str.includes("beginbfrange")) {
      const bfrangeMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
      for (const match of bfrangeMatches) {
        const startC = parseInt(match[1], 16);
        const endC = parseInt(match[2], 16);
        let dstVal = parseInt(match[3], 16);
        const srcLen = match[1].length;

        if (!isNaN(startC) && !isNaN(endC) && !isNaN(dstVal) && endC >= startC) {
          for (let c = startC; c <= endC; c++) {
            const srcHex = c.toString(16).toUpperCase().padStart(srcLen, "0");
            try {
              const ch = String.fromCharCode(dstVal);
              charMaps.set(srcHex, ch);
              if (srcHex.length === 2) charMaps.set("00" + srcHex, ch);
              else if (srcHex.length === 4 && srcHex.startsWith("00")) charMaps.set(srcHex.substring(2), ch);
              cmapEntriesCount++;
            } catch {}
            dstVal++;
          }
        }
      }
    }
  }

  // 3. Extract text from BT...ET blocks and TJ/Tj operators across all content streams
  const fullExtractedLines: string[] = [];
  let pageCounter = 0;

  for (const s of streams) {
    const str = s.data.toString("latin1");
    if (str.includes("BT") && str.includes("ET")) {
      const streamLines: string[] = [];

      // A. Scan <hex> Tj
      const tjMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g);
      let line = "";
      for (const m of tjMatches) {
        const hex = m[1].toUpperCase();
        let decoded = "";
        const step = hex.length % 4 === 0 && (hex.length > 2 || !charMaps.has(hex)) ? 4 : 2;
        for (let i = 0; i < hex.length; i += step) {
          const chunk = hex.substring(i, i + step);
          const ch = charMaps.get(chunk) || charMaps.get("00" + chunk);
          if (ch) {
            decoded += ch;
          } else if (step === 2) {
            const num = parseInt(chunk, 16);
            if (num >= 32 && num <= 126) decoded += String.fromCharCode(num);
          }
        }
        line += decoded;
      }
      if (line.trim()) {
        streamLines.push(line.trim());
      }

      // B. Scan literal (text) Tj
      const strTj = str.matchAll(/\(([^()]+)\)\s*Tj/g);
      for (const m of strTj) {
        const lit = decodePdfLiteralString(m[1]).trim();
        if (lit) streamLines.push(lit);
      }

      // C. Scan array [ ... ] TJ
      const arrayTjMatches = str.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
      for (const m of arrayTjMatches) {
        const inner = m[1];
        let arrLine = "";
        const items = inner.matchAll(/<([0-9A-Fa-f]+)>|\(([^()]*)\)|(-?\d+)/g);
        for (const item of items) {
          if (item[1]) {
            const hex = item[1].toUpperCase();
            let decoded = "";
            const step = hex.length % 4 === 0 && (hex.length > 2 || !charMaps.has(hex)) ? 4 : 2;
            for (let i = 0; i < hex.length; i += step) {
              const chunk = hex.substring(i, i + step);
              const ch = charMaps.get(chunk) || charMaps.get("00" + chunk);
              if (ch) {
                decoded += ch;
              } else if (step === 2) {
                const num = parseInt(chunk, 16);
                if (num >= 32 && num <= 126) decoded += String.fromCharCode(num);
              }
            }
            arrLine += decoded;
          } else if (item[2] !== undefined) {
            arrLine += decodePdfLiteralString(item[2]);
          } else if (item[3] !== undefined) {
            const offset = parseInt(item[3], 10);
            if (offset < -140) arrLine += " ";
          }
        }
        if (arrLine.trim()) {
          streamLines.push(arrLine.trim());
        }
      }

      if (streamLines.length > 0) {
        textStreamCount++;
        pageCounter++;
        fullExtractedLines.push(`--- PAGE ${pageCounter} ---`, ...streamLines);
      }
    }
  }

  // 4. Page count detection
  const rawString = pdfBuffer.toString("latin1");
  const pageMatches = rawString.match(/\/Type\s*\/Page\b/g);
  const rawPageCount = pageMatches ? pageMatches.length : 1;
  const pageCount = rawPageCount > 0 ? rawPageCount : Math.max(pageCounter, 1);

  let combinedText = fullExtractedLines.join("\n");

  // Fallback to plain ASCII / Latin1 token scan if BT/ET streams didn't produce enough text
  if (combinedText.trim().length < 50 && streams.length > 0 && textStreamCount > 0) {
    const printableMatches = rawString.match(/[A-Za-z0-9\s:.,/%()<>=+_-]{10,}/g);
    if (printableMatches && printableMatches.length > 0) {
      combinedText = printableMatches.join("\n");
    }
  }

  const hasText = combinedText.trim().length > 30;
  const lower = combinedText.toLowerCase();
  const foundEcgMarkers =
    lower.includes("bpm") ||
    lower.includes("vent. rate") ||
    lower.includes("heart rate") ||
    lower.includes("pr interval") ||
    lower.includes("qrs duration") ||
    lower.includes("qtc") ||
    lower.includes("12-lead") ||
    lower.includes("sinus rhythm");

  return {
    text: combinedText,
    pageCount: Math.max(1, pageCount),
    hasText,
    extractionMethod: hasText ? "NATIVE_PDF_STREAM_CMAP" : "EMPTY",
    diagnostics: {
      streamCount: streams.length,
      textStreamCount,
      cmapEntriesCount,
      extractedCharCount: combinedText.length,
      foundEcgMarkers,
    },
  };
}
