"use client";

import React from "react";
import { Citation } from "@/lib/rag/types";
import { ShieldAlert, ExternalLink } from "lucide-react";

interface MarkdownRendererProps {
  content: string;
  citations?: Citation[];
  onCitationClick?: (citationIndex: number) => void;
}

/**
 * Safely parses and renders Markdown text into React nodes without dangerouslySetInnerHTML.
 * Supports headings, bullet lists, numbered lists, tables, bold, italics, inline code,
 * medical disclaimer blocks, and interactive [1], [2] citation chips.
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  citations = [],
  onCitationClick,
}) => {
  // 1. Separate clinical safety disclaimer if present
  let bodyText = content;
  let disclaimerText: string | null = null;

  const disclaimerMatch = content.match(
    /(?:DISCLAIMER:|Clinical Safety Notice:)([\s\S]*?)(?:licensed healthcare physician\.?|$)/i
  );
  if (disclaimerMatch) {
    disclaimerText = disclaimerMatch[0].trim();
    bodyText = content.replace(disclaimerMatch[0], "").trim();
  }

  // 2. Helper to render inline formatting (bold, italic, code, citation chips)
  const renderInline = (text: string): React.ReactNode[] => {
    // Split by citation markers [1], [2], bold **text**, and backticks `code`
    const tokens = text.split(/(\[\d+\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);

    return tokens.map((token, i) => {
      // Citation chip [1]
      const citMatch = token.match(/^\[(\d+)\]$/);
      if (citMatch) {
        const citIndex = parseInt(citMatch[1], 10);
        const citation = citations.find((c) => c.index === citIndex);
        return (
          <button
            key={`cit-${i}`}
            type="button"
            onClick={() => onCitationClick && onCitationClick(citIndex)}
            title={citation ? `${citation.documentTitle} (${citation.sourceOrganization})` : `Citation [${citIndex}]`}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 text-xs font-semibold rounded bg-sky-100 text-sky-800 hover:bg-sky-200 border border-sky-300 transition-colors cursor-pointer align-baseline"
          >
            [{citIndex}]
          </button>
        );
      }

      // Bold text **bold**
      if (token.startsWith("**") && token.endsWith("**") && token.length >= 4) {
        return <strong key={`b-${i}`} className="font-semibold text-slate-900">{token.slice(2, -2)}</strong>;
      }

      // Italic text *italic*
      if (token.startsWith("*") && token.endsWith("*") && token.length >= 2) {
        return <em key={`em-${i}`} className="italic text-slate-700">{token.slice(1, -1)}</em>;
      }

      // Inline code `code`
      if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
        return (
          <code key={`code-${i}`} className="px-1 py-0.5 text-xs bg-slate-100 text-slate-800 rounded font-mono border border-slate-200">
            {token.slice(1, -1)}
          </code>
        );
      }

      return token;
    });
  };

  // 3. Render block-level elements
  const lines = bodyText.split("\n");
  const elements: React.ReactNode[] = [];
  let currentList: { type: "ul" | "ol"; items: React.ReactNode[] } | null = null;
  let inTable = false;
  let tableRows: string[][] = [];

  const flushList = () => {
    if (currentList) {
      if (currentList.type === "ul") {
        elements.push(
          <ul key={`ul-${elements.length}`} className="my-2.5 ml-5 list-disc space-y-1.5 text-slate-700 leading-relaxed">
            {currentList.items.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        );
      } else {
        elements.push(
          <ol key={`ol-${elements.length}`} className="my-2.5 ml-5 list-decimal space-y-1.5 text-slate-700 leading-relaxed">
            {currentList.items.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ol>
        );
      }
      currentList = null;
    }
  };

  const flushTable = () => {
    if (inTable && tableRows.length > 0) {
      const headerRow = tableRows[0];
      const bodyRows = tableRows.slice(1).filter((r) => !r.every((c) => /^[-:| ]+$/.test(c)));

      elements.push(
        <div key={`table-${elements.length}`} className="my-3 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-800">
              <tr>
                {headerRow.map((cell, idx) => (
                  <th key={idx} className="px-3 py-2 text-left">{renderInline(cell.trim())}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/50">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2">{renderInline(cell.trim())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      inTable = false;
      tableRows = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Table row detection (| cell | cell |)
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      flushList();
      inTable = true;
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      tableRows.push(cells);
      continue;
    } else {
      flushTable();
    }

    // Empty lines
    if (!trimmed) {
      flushList();
      continue;
    }

    // Headings
    if (trimmed.startsWith("### ")) {
      flushList();
      elements.push(
        <h4 key={`h4-${i}`} className="text-sm font-bold text-slate-900 mt-4 mb-1.5 tracking-tight">
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      continue;
    }
    if (trimmed.startsWith("## ")) {
      flushList();
      elements.push(
        <h3 key={`h3-${i}`} className="text-base font-bold text-slate-900 mt-4 mb-2 tracking-tight">
          {renderInline(trimmed.slice(3))}
        </h3>
      );
      continue;
    }
    if (trimmed.startsWith("# ")) {
      flushList();
      elements.push(
        <h2 key={`h2-${i}`} className="text-lg font-bold text-slate-900 mt-5 mb-2.5 tracking-tight">
          {renderInline(trimmed.slice(2))}
        </h2>
      );
      continue;
    }

    // Unordered list items (* or -)
    const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      if (!currentList || currentList.type !== "ul") {
        flushList();
        currentList = { type: "ul", items: [] };
      }
      currentList.items.push(renderInline(ulMatch[1]));
      continue;
    }

    // Ordered list items (1., 2.)
    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (!currentList || currentList.type !== "ol") {
        flushList();
        currentList = { type: "ol", items: [] };
      }
      currentList.items.push(renderInline(olMatch[1]));
      continue;
    }

    // Paragraph
    flushList();
    elements.push(
      <p key={`p-${i}`} className="my-2 text-sm text-slate-700 leading-relaxed">
        {renderInline(trimmed)}
      </p>
    );
  }

  flushList();
  flushTable();

  return (
    <div className="space-y-1">
      {elements}

      {/* Structured Clinical Safety Disclaimer Banner */}
      {disclaimerText && (
        <div className="mt-4 p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <span className="font-semibold text-amber-950 block">Responsible AI Clinical Notice</span>
            <p className="text-amber-800 leading-normal">{disclaimerText.replace(/^DISCLAIMER:\s*/i, "")}</p>
          </div>
        </div>
      )}
    </div>
  );
};
