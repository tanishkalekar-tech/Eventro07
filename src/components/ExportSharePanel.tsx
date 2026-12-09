import { useState } from "react";
import {
  CalendarPlus,
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
} from "lucide-react";
import type { FinalEventPlan } from "../types/eventPlan";
import {
  downloadTextFile,
  formatCurrency,
  formatEventDate,
  planToCsv,
  planToIcs,
  planToMarkdown,
  planToShareSummary,
} from "../utils/formatters";

interface ExportSharePanelProps {
  plan: FinalEventPlan;
  onNotify: (msg: string) => void;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "eventro-event-plan"
  );
}

export function ExportSharePanel({ plan, onNotify }: ExportSharePanelProps) {
  const [copiedMode, setCopiedMode] = useState<"markdown" | "summary" | null>(
    null
  );
  const [showSummaryPreview, setShowSummaryPreview] = useState(false);

  const totalAllocated = plan.budget.reduce((sum, c) => sum + c.allocated, 0);
  const fileBase = `${slugify(plan.eventTitle)}-${plan.input.eventDate}`;

  const copyText = async (
    text: string,
    mode: "markdown" | "summary",
    toastMsg: string
  ) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopiedMode(mode);
      onNotify(toastMsg);
      setTimeout(() => setCopiedMode(null), 2200);
    } catch {
      setShowSummaryPreview(true);
      onNotify("Preview opened — select and copy text below");
    }
  };

  const handleDownloadMarkdown = () => {
    downloadTextFile(
      planToMarkdown(plan),
      `${fileBase}.md`,
      "text/markdown;charset=utf-8"
    );
    onNotify("Exported Markdown report (.md)");
  };

  const handleDownloadCsv = () => {
    downloadTextFile(
      planToCsv(plan),
      `${fileBase}.csv`,
      "text/csv;charset=utf-8"
    );
    onNotify("Exported spreadsheet (.csv)");
  };

  const handleDownloadIcs = () => {
    downloadTextFile(
      planToIcs(plan),
      `${fileBase}.ics`,
      "text/calendar;charset=utf-8"
    );
    onNotify("📅 Exported calendar schedule (.ics) for Google / Apple Calendar");
  };

  return (
    <section id="export" className="no-print py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-white">
                📤 Export & Share Your Verified Plan
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                🎉 {plan.eventTitle} · {formatEventDate(plan.input.eventDate)} ·{" "}
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatCurrency(totalAllocated, plan.input.currency)}
                </span>{" "}
                for{" "}
                <span className="font-mono text-slate-200 tabular-nums">
                  {plan.input.guestCount}
                </span>{" "}
                guests
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    planToMarkdown(plan),
                    "markdown",
                    "📋 Full verified plan copied to clipboard"
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 rounded-xl shadow-md shadow-[#D97706]/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedMode === "markdown" ? (
                  <>
                    <Check className="w-4 h-4" />
                    ✅ Copied Full Plan
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    📋 Copy Full Plan
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void copyText(
                    planToShareSummary(plan),
                    "summary",
                    "🔗 Shareable summary copied to clipboard"
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-100 bg-[#0B132B]/80 border border-[#3A506B] hover:border-[#5BC0DE]/60 hover:bg-[#1C2541] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedMode === "summary" ? (
                  <>
                    <Check className="w-4 h-4 text-[#5BC0DE]" />
                    ✅ Copied Summary
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 text-[#F4D6B0]" />
                    🔗 Copy Team Summary
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#5BC0DE] bg-[#5BC0DE]/15 border border-[#5BC0DE]/40 hover:bg-[#5BC0DE]/25 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                📄 Download .md
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 bg-[#0B132B]/80 border border-[#3A506B] hover:border-[#F4D6B0]/55 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#F4D6B0]" />
                📊 Download CSV
              </button>

              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#F4D6B0] bg-[#D97706]/16 border border-[#D97706]/45 hover:bg-[#D97706]/26 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                📅 Calendar (.ics)
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 bg-[#0B132B]/80 border border-[#3A506B] hover:border-[#5BC0DE]/55 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#5BC0DE]" />
                🖨️ Print / PDF
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#3A506B]/60 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowSummaryPreview((prev) => !prev)}
              className="text-xs font-medium text-[#5BC0DE] hover:text-[#F4D6B0] underline underline-offset-4 cursor-pointer"
            >
              {showSummaryPreview
                ? "Hide shareable text preview"
                : "Preview shareable text summary"}
            </button>
            <span className="text-xs text-slate-400">
              Ready for Notion, Google Sheets, Slack, or print handouts
            </span>
          </div>

          {showSummaryPreview && (
            <pre className="p-4 text-xs font-mono text-slate-200 bg-[#0B132B]/85 border border-[#3A506B]/70 rounded-2xl overflow-x-auto whitespace-pre-wrap leading-relaxed select-all">
              {planToShareSummary(plan)}
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
