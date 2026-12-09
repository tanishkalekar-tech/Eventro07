import type { CurrencyCode, FinalEventPlan } from "../types/eventPlan";

export const CURRENCY_OPTIONS: Array<{
  code: CurrencyCode;
  symbol: string;
  label: string;
}> = [
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "INR", symbol: "₹", label: "INR (₹)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "CAD", symbol: "CA$", label: "CAD (CA$)" },
  { code: "AUD", symbol: "A$", label: "AUD (A$)" },
];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  INR: "₹",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
};

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? "$";
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString("en-US");
  return rounded < 0 ? `-${sym}${absFormatted}` : `${sym}${absFormatted}`;
}

export function formatEventDate(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getDefaultFutureDate(daysAhead = 21): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function planToMarkdown(plan: FinalEventPlan): string {
  const { input } = plan;
  const totalAllocated = plan.budget.reduce((sum, c) => sum + c.allocated, 0);
  const remaining = input.totalBudget - totalAllocated;

  const lines: string[] = [
    `# ${plan.eventTitle}`,
    ``,
    `> Planned & verified by Eventro (Mastermind · Workhorse · Devil's Advocate)`,
    ``,
    `- **Event Type:** ${input.eventType}`,
    `- **Date:** ${formatEventDate(input.eventDate)} (${input.eventDate})`,
    `- **Guests:** ${input.guestCount}`,
    `- **Budget:** ${formatCurrency(totalAllocated, input.currency)} allocated of ${formatCurrency(input.totalBudget, input.currency)} (${formatCurrency(remaining, input.currency)} remaining)`,
    `- **Per Guest:** ${formatCurrency(totalAllocated / Math.max(1, input.guestCount), input.currency)}`,
    ``,
    `## Strategy`,
    plan.strategySummary,
    ``,
    `## Devil's Advocate Audit & Resolutions`,
    ...plan.findings.map(
      (f, i) =>
        `${i + 1}. **[${f.area.toUpperCase()}] ${f.title}** — ${f.detail}\n   - *Fix applied:* ${f.resolutionSummary || f.fixInstruction}`
    ),
    ``,
    `## Event Day Schedule`,
    `| Time | Duration | Activity | Owner | Notes |`,
    `| --- | --- | --- | --- | --- |`,
    ...plan.schedule.map(
      (s) =>
        `| ${s.startTime}–${s.endTime} | ${formatDuration(s.durationMinutes)} | ${s.isBuffer ? "[Buffer] " : ""}${s.title} | ${s.owner} | ${s.description.replace(/\|/g, "/")} |`
    ),
    ``,
    `## Smart Budget Breakdown`,
    ...plan.budget.flatMap((cat) => [
      `### ${cat.category} — ${formatCurrency(cat.allocated, input.currency)}`,
      ...cat.items.map(
        (it) =>
          `- ${it.name}: **${formatCurrency(it.cost, input.currency)}**${it.notes ? ` — ${it.notes}` : ""}`
      ),
      ``,
    ]),
    `## Actionable Preparation Checklist`,
    ...plan.checklist.map(
      (c) =>
        `- [${c.completed ? "x" : " "}] **${c.task}** (${c.category} · ${c.priority} priority · Due: ${c.dueBy} · Owner: ${c.owner})`
    ),
    ``,
  ];

  return lines.join("\n");
}

export function planToShareSummary(plan: FinalEventPlan): string {
  const { input } = plan;
  const totalAllocated = plan.budget.reduce((sum, c) => sum + c.allocated, 0);
  const doneCount = plan.checklist.filter((c) => c.completed).length;

  const topBudget = plan.budget
    .slice(0, 5)
    .map(
      (c) =>
        `  • ${c.category}: ${formatCurrency(c.allocated, input.currency)} (${Math.round((c.allocated / Math.max(1, input.totalBudget)) * 100)}%)`
    )
    .join("\n");

  const keyTimes = plan.schedule
    .filter((s) => !s.isBuffer)
    .slice(0, 6)
    .map((s) => `  • ${s.startTime}–${s.endTime}: ${s.title}`)
    .join("\n");

  return [
    `${plan.eventTitle} — Eventro Verified Plan`,
    `Date: ${formatEventDate(input.eventDate)} | Guests: ${input.guestCount} | Budget: ${formatCurrency(totalAllocated, input.currency)} / ${formatCurrency(input.totalBudget, input.currency)}`,
    ``,
    `Key Schedule Highlights:`,
    keyTimes,
    ``,
    `Budget Allocation:`,
    topBudget,
    ``,
    `Checklist Progress: ${doneCount}/${plan.checklist.length} completed`,
    `Audit Checks Resolved: ${plan.findings.length} risks caught & fixed before event day.`,
  ].join("\n");
}

export function planToCsv(plan: FinalEventPlan): string {
  const esc = (val: string | number | boolean) =>
    `"${String(val).replace(/"/g, '""')}"`;

  const rows: string[] = [
    ["Section", "Category / Time", "Item / Activity", "Amount / Priority", "Owner / Due", "Notes / Status"].map(esc).join(","),
  ];

  for (const slot of plan.schedule) {
    rows.push(
      [
        "Schedule",
        `${slot.startTime}-${slot.endTime}`,
        slot.title,
        `${slot.durationMinutes} min${slot.isBuffer ? " (Buffer)" : ""}`,
        slot.owner,
        slot.description,
      ]
        .map(esc)
        .join(",")
    );
  }

  for (const cat of plan.budget) {
    for (const item of cat.items) {
      rows.push(
        [
          "Budget",
          cat.category,
          item.name,
          `${item.cost} ${plan.input.currency}`,
          "",
          item.notes,
        ]
          .map(esc)
          .join(",")
      );
    }
  }

  for (const task of plan.checklist) {
    rows.push(
      [
        "Checklist",
        task.category,
        task.task,
        task.priority,
        `${task.owner} (${task.dueBy})`,
        task.completed ? "Completed" : "Pending",
      ]
        .map(esc)
        .join(",")
    );
  }

  return rows.join("\n");
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const STORAGE_KEY = "triobuddy_saved_plans_v1";

export function loadSavedPlans(): FinalEventPlan[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FinalEventPlan[]) : [];
  } catch {
    return [];
  }
}

export function savePlansToStorage(plans: FinalEventPlan[]): void {
  try {
    // Keep up to 8 most recent plans
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plans.slice(0, 8)));
  } catch {
    // Ignore storage quota issues gracefully
  }
}
