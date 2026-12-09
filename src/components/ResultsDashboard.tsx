import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  ChecklistItem,
  ChecklistPriority,
  FinalEventPlan,
  GuestRecord,
  GuestRsvpStatus,
  ScheduleCategory,
  ScheduleSlot,
  VendorRecord,
  VendorStatus,
} from "../types/eventPlan";
import {
  downloadTextFile,
  formatCurrency,
  formatDuration,
  formatEventDate,
  planToMarkdown,
} from "../utils/formatters";
import { BuddyAvatar } from "./BuddyAvatar";
import { GuestsTrackerTab } from "./GuestsTrackerTab";
import { VendorsTrackerTab } from "./VendorsTrackerTab";

export type ResultTabId =
  | "schedule"
  | "budget"
  | "checklist"
  | "guests"
  | "vendors"
  | "audit";

// Harmonized Midnight Sky & Burnt Amber palette for high-contrast dark charts
const DARK_CHART_PALETTE = [
  "#5BC0DE", // Glacial Sky
  "#D97706", // Burnt Amber
  "#F4D6B0", // Champagne Sand
  "#4E7399", // Luminous Steel Blue
  "#2F9BB8", // Deep Glacial Teal
  "#B45309", // Warm Rust Gold
  "#93D5EA", // Pale Ice Sky
];

const QUICK_REFINEMENTS = [
  "Cut total spend by 15% and boost contingency",
  "Shift the entire timeline 2 hours later",
  "Add an outdoor rain backup plan & checklist tasks",
  "Switch catering to 100% vegetarian & allergen-labeled",
] as const;

interface ResultsDashboardProps {
  plan: FinalEventPlan;
  activeTab: ResultTabId;
  onTabChange: (tab: ResultTabId) => void;
  onAddSlot: (slot: Omit<ScheduleSlot, "id">) => void;
  onDeleteSlot: (slotId: string) => void;
  onUpdateItemCost: (categoryId: string, itemId: string, newCost: number) => void;
  onResetBudget: () => void;
  onAutoFitBudget: () => void;
  hasManualBudgetEdits: boolean;
  onToggleChecklistItem: (id: string) => void;
  onAddChecklistItem: (item: Omit<ChecklistItem, "id" | "completed">) => void;
  onDeleteChecklistItem: (id: string) => void;
  guests: GuestRecord[];
  guestsLoading: boolean;
  onAddGuest: (
    guest: Omit<GuestRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => Promise<void> | void;
  onUpdateGuestRsvp: (guestId: string, status: GuestRsvpStatus) => Promise<void> | void;
  onToggleGuestCheckIn: (guestId: string, checkedIn: boolean) => Promise<void> | void;
  onDeleteGuest: (guestId: string) => Promise<void> | void;
  vendors: VendorRecord[];
  vendorsLoading: boolean;
  onAddVendor: (
    vendor: Omit<VendorRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => Promise<void> | void;
  onUpdateVendorStatus: (vendorId: string, status: VendorStatus) => Promise<void> | void;
  onUpdateVendorDetails: (
    vendorId: string,
    updates: {
      name: string;
      category: string;
      quotedCost: number;
      depositPaid: number;
      status: VendorStatus;
      contactNote: string;
    }
  ) => Promise<void> | void;
  onDeleteVendor: (vendorId: string) => Promise<void> | void;
  isCloudSynced: boolean;
  onSignIn?: () => void;
  onRefinePlan: (instruction: string) => Promise<boolean>;
  isRefining: boolean;
  onNotify: (msg: string) => void;
}

const SCHEDULE_FILTERS: Array<{ id: "all" | ScheduleCategory; label: string }> = [
  { id: "all", label: "✨ All Slots" },
  { id: "setup", label: "🔧 Setup" },
  { id: "main", label: "🎯 Main Program" },
  { id: "food", label: "🍕 Food & Breaks" },
  { id: "buffer", label: "⏳ Buffers" },
  { id: "wrapup", label: "🧹 Wrap-Up" },
];

const SCHEDULE_LABELS: Record<ScheduleCategory, string> = {
  setup: "🔧 Setup",
  main: "🎯 Main Program",
  food: "🍕 Food & Break",
  buffer: "⏳ Buffer Window",
  wrapup: "🧹 Wrap-Up",
};

type ChecklistFilterMode = "all" | "remaining" | "High" | "Medium" | "Low";

export function ResultsDashboard({
  plan,
  activeTab,
  onTabChange,
  onAddSlot,
  onDeleteSlot,
  onUpdateItemCost,
  onResetBudget,
  onAutoFitBudget,
  hasManualBudgetEdits,
  onToggleChecklistItem,
  onAddChecklistItem,
  onDeleteChecklistItem,
  guests,
  guestsLoading,
  onAddGuest,
  onUpdateGuestRsvp,
  onToggleGuestCheckIn,
  onDeleteGuest,
  vendors,
  vendorsLoading,
  onAddVendor,
  onUpdateVendorStatus,
  onUpdateVendorDetails,
  onDeleteVendor,
  isCloudSynced,
  onSignIn,
  onRefinePlan,
  isRefining,
  onNotify,
}: ResultsDashboardProps) {
  const { input, schedule, budget, checklist, findings } = plan;

  const [copiedQuick, setCopiedQuick] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState("");

  const countdownLabel = useMemo(() => {
    const target = new Date(`${input.eventDate}T00:00:00`);
    if (Number.isNaN(target.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round(
      (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 0) return "Event day";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays > 1) return `${diffDays} days away`;
    return `${Math.abs(diffDays)}d ago`;
  }, [input.eventDate]);

  const confirmedGuestHeadcount = useMemo(
    () =>
      guests
        .filter((g) => g.rsvpStatus === "Confirmed")
        .reduce((sum, g) => sum + 1 + Math.max(0, g.plusOnes), 0),
    [guests]
  );

  const handleRefineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = refinePrompt.trim();
    if (text.length < 2 || isRefining) return;
    const ok = await onRefinePlan(text);
    if (ok) {
      setRefinePrompt("");
    }
  };

  // Schedule form state
  const [schedFilter, setSchedFilter] = useState<"all" | ScheduleCategory>("all");
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [slotStart, setSlotStart] = useState("18:00");
  const [slotEnd, setSlotEnd] = useState("18:30");
  const [slotTitle, setSlotTitle] = useState("");
  const [slotDesc, setSlotDesc] = useState("");
  const [slotOwner, setSlotOwner] = useState("Event Lead");
  const [slotCategory, setSlotCategory] = useState<ScheduleCategory>("main");

  // Budget UI state
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>(
    () => {
      const map: Record<string, boolean> = {};
      budget.forEach((c, idx) => {
        map[c.id] = idx < 3;
      });
      return map;
    }
  );

  // Checklist UI state
  const [chkFilter, setChkFilter] = useState<ChecklistFilterMode>("all");
  const [chkSearch, setChkSearch] = useState("");
  const [newTaskText, setNewTaskText] = useState("");
  const [newTaskCategory, setNewTaskCategory] = useState("Logistics");
  const [newTaskDue, setNewTaskDue] = useState("3 days before");
  const [newTaskPriority, setNewTaskPriority] =
    useState<ChecklistPriority>("Medium");

  // Derived KPI metrics
  const totalAllocated = useMemo(
    () => budget.reduce((sum, cat) => sum + cat.allocated, 0),
    [budget]
  );
  const remainingBudget = input.totalBudget - totalAllocated;
  const isOverBudget = remainingBudget < 0;
  const perGuestCost =
    input.guestCount > 0 ? Math.round(totalAllocated / input.guestCount) : 0;
  const utilizationPct =
    input.totalBudget > 0
      ? Math.round((totalAllocated / input.totalBudget) * 100)
      : 0;

  const bufferCount = useMemo(
    () => schedule.filter((s) => s.isBuffer || s.category === "buffer").length,
    [schedule]
  );
  const totalScheduleMins = useMemo(
    () => schedule.reduce((sum, s) => sum + s.durationMinutes, 0),
    [schedule]
  );

  const completedTasks = useMemo(
    () => checklist.filter((item) => item.completed).length,
    [checklist]
  );
  const checklistPct =
    checklist.length > 0
      ? Math.round((completedTasks / checklist.length) * 100)
      : 0;

  const filteredSchedule = useMemo(() => {
    if (schedFilter === "all") return schedule;
    if (schedFilter === "buffer") {
      return schedule.filter((s) => s.isBuffer || s.category === "buffer");
    }
    return schedule.filter((s) => s.category === schedFilter);
  }, [schedule, schedFilter]);

  // Luminous Donut & Stacked Bar data
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const chartBase = Math.max(input.totalBudget, totalAllocated, 1);

  const budgetSegments = useMemo(() => {
    let offset = 0;
    return budget.map((cat, idx) => {
      const color = DARK_CHART_PALETTE[idx % DARK_CHART_PALETTE.length];
      const fraction = cat.allocated / chartBase;
      const dashLength = fraction * circumference;
      const pctOfBudget =
        input.totalBudget > 0
          ? Math.round((cat.allocated / input.totalBudget) * 100)
          : 0;
      const seg = {
        id: cat.id,
        category: cat.category,
        color,
        allocated: cat.allocated,
        pctOfBudget,
        barWidth: Math.max(3, Math.round(fraction * 100)),
        dashArray: `${Math.max(0, dashLength - 1.5)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return seg;
    });
  }, [budget, chartBase, circumference, input.totalBudget]);

  const activeDonutSegment =
    budgetSegments.find((s) => s.id === hoveredCatId) ?? null;

  const groupedChecklist = useMemo(() => {
    const q = chkSearch.trim().toLowerCase();
    const filtered = checklist.filter((item) => {
      if (chkFilter === "remaining" && item.completed) return false;
      if (
        (chkFilter === "High" ||
          chkFilter === "Medium" ||
          chkFilter === "Low") &&
        item.priority !== chkFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${item.task} ${item.category} ${item.owner} ${item.dueBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const map = new Map<string, ChecklistItem[]>();
    for (const item of filtered) {
      const arr = map.get(item.category) ?? [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return Array.from(map.entries());
  }, [checklist, chkFilter, chkSearch]);

  const handleQuickCopy = async () => {
    const md = planToMarkdown(plan);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(md);
      } else {
        const area = document.createElement("textarea");
        area.value = md;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopiedQuick(true);
      onNotify("Full verified plan copied to clipboard");
      setTimeout(() => setCopiedQuick(false), 2000);
    } catch {
      document.getElementById("export")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleQuickExport = () => {
    const slug =
      plan.eventTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "eventro-plan";
    downloadTextFile(
      planToMarkdown(plan),
      `${slug}-${input.eventDate}.md`,
      "text/markdown;charset=utf-8"
    );
    onNotify("Downloaded Markdown event report");
  };

  const submitNewSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTitle.trim()) return;
    const [sh, sm] = slotStart.split(":").map(Number);
    const [eh, em] = slotEnd.split(":").map(Number);
    const startTotal = !Number.isNaN(sh) && !Number.isNaN(sm) ? sh * 60 + sm : 9 * 60;
    const endTotal = !Number.isNaN(eh) && !Number.isNaN(em) ? eh * 60 + em : startTotal + 30;
    if (endTotal <= startTotal) {
      onNotify("End time must be later than start time");
      return;
    }
    const diff = Math.max(5, endTotal - startTotal);
    onAddSlot({
      startTime: slotStart,
      endTime: slotEnd,
      durationMinutes: diff,
      title: slotTitle.trim(),
      description: slotDesc.trim() || "Added manually to event schedule.",
      owner: slotOwner.trim() || "Event Lead",
      category: slotCategory,
      isBuffer: slotCategory === "buffer",
    });
    setSlotTitle("");
    setSlotDesc("");
    setShowAddSlot(false);
    onNotify("Added custom schedule slot");
  };

  const submitNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    onAddChecklistItem({
      task: newTaskText.trim(),
      category: newTaskCategory.trim() || "Logistics",
      dueBy: newTaskDue.trim() || "Before event",
      priority: newTaskPriority,
      owner: "Organizer",
    });
    setNewTaskText("");
    onNotify("Added task to checklist");
  };

  return (
    <section id="results" className="py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Plan Title Banner + Event Day Countdown */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="text-[#F4D6B0]">
                ✨ Verified Blueprint · {formatEventDate(input.eventDate)}
              </span>
              {countdownLabel && (
                <>
                  <span aria-hidden="true" className="text-[#3A506B]">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#5BC0DE]">
                    <CalendarClock className="w-3.5 h-3.5" />
                    ⏳ {countdownLabel}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
              🎉 {plan.eventTitle}
            </h2>
          </div>
          <p className="text-xs font-mono text-slate-300 tabular-nums">
            🎪 {input.eventType} · 👥 {input.guestCount.toLocaleString("en-US")} target guests
            {confirmedGuestHeadcount > 0
              ? ` (✅ ${confirmedGuestHeadcount} confirmed)`
              : ""}
          </p>
        </div>

        {/* 4-Card Dark Glass KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs text-slate-400">💰 Total Budget</p>
            <p
              className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums mt-1 ${
                isOverBudget ? "text-rose-400" : "text-white"
              }`}
            >
              {formatCurrency(totalAllocated, input.currency)}
            </p>
            <p
              className={`text-xs mt-1 tabular-nums ${
                isOverBudget ? "text-rose-300" : "text-[#5BC0DE]"
              }`}
            >
              {isOverBudget
                ? `⚠️ Over cap by ${formatCurrency(Math.abs(remainingBudget), input.currency)}`
                : `${formatCurrency(perGuestCost, input.currency)} / guest · ${utilizationPct}% allocated`}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs text-slate-400">📅 Schedule Blocks</p>
            <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#5BC0DE] mt-1">
              {schedule.length} Slots
            </p>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              {formatDuration(totalScheduleMins)} · {bufferCount} buffer
              {bufferCount === 1 ? "" : "s"}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs text-slate-400">✅ Action Checklist</p>
            <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#F4D6B0] mt-1">
              {completedTasks} / {checklist.length} Done
            </p>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              {checklistPct}% completed
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs text-slate-400">😈 Risks Mitigated</p>
            <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#F59E0B] mt-1">
              {findings.length} Caught
            </p>
            <p className="text-xs text-[#F4D6B0]/90 mt-1">
              Fixed by Devil's Advocate
            </p>
          </div>
        </div>

        {/* Ask Eventro to Refine Bar */}
        <div className="no-print glass-card rounded-2xl p-4 sm:p-5 space-y-3 border-[#5BC0DE]/30">
          <form
            onSubmit={handleRefineSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <Sparkles className="w-4 h-4 text-[#F4D6B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                disabled={isRefining}
                value={refinePrompt}
                onChange={(e) => setRefinePrompt(e.target.value)}
                placeholder="✨ Ask Workhorse & Devil's Advocate to adjust this plan (e.g., 'Make it outdoor-ready' or 'Trim AV by 20%')..."
                className="w-full h-11 pl-10 pr-4 text-sm glass-input rounded-xl placeholder:text-slate-500 disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={isRefining || refinePrompt.trim().length < 2}
              className="h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl text-xs sm:text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRefining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Refining & Re-Auditing...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  ✨ Refine Plan
                </>
              )}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              ⚡ Quick tweaks:
            </span>
            {QUICK_REFINEMENTS.map((promptText) => (
              <button
                key={promptText}
                type="button"
                disabled={isRefining}
                onClick={() => setRefinePrompt(promptText)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#0B132B]/80 hover:bg-[#3A506B]/60 text-slate-200 border border-[#3A506B]/75 hover:border-[#5BC0DE]/60 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {promptText}
              </button>
            ))}
          </div>
        </div>

        {/* Main Frosted Glass Tabbed Dashboard */}
        <div className="glass-card rounded-3xl overflow-hidden">
          {/* Tab Bar + Quick Actions */}
          <div className="no-print p-4 sm:p-5 border-b border-[#3A506B]/60 bg-[#0B132B]/55 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Event plan deliverables"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: "schedule", label: "📅 Event Schedule", count: schedule.length },
                  { id: "budget", label: "💰 Budget Split", count: budget.length },
                  { id: "checklist", label: "✅ Smart Checklist", count: checklist.length },
                  { id: "guests", label: "🎟️ Guests & RSVPs", count: guests.length },
                  { id: "vendors", label: "🏪 Vendor Quotes", count: vendors.length },
                  { id: "audit", label: "😈 Devil's Audit", count: findings.length },
                ] as const
              ).map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onTabChange(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-[#D97706] text-[#0B132B] font-bold shadow-md shadow-[#D97706]/30"
                        : "text-slate-300 hover:bg-[#3A506B]/45 hover:text-white"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? "text-[#0B132B]/80 font-bold" : "text-slate-400"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleQuickCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#1C2541] hover:bg-[#3A506B]/70 text-slate-100 border border-[#3A506B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedQuick ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#5BC0DE]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#F4D6B0]" />
                    Copy Plan
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleQuickExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#5BC0DE]/18 hover:bg-[#5BC0DE]/28 text-[#5BC0DE] border border-[#5BC0DE]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Report
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {/* ── TAB 1: EVENT SCHEDULE ──────────────────────────────────────── */}
            {activeTab === "schedule" && (
              <motion.div
                key="schedule"
                id="schedule"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Conflict-Free Event Timeline
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400">
                      Engineered with transition buffers so setup never clashes with guest arrival.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddSlot((prev) => !prev)}
                    className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:bg-[#74CBE5] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showAddSlot ? "Close Slot Form" : "Add Time Slot"}
                  </button>
                </div>

                {/* Category Filter Tabs */}
                <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-[#0B132B]/85 border border-[#3A506B]/65 rounded-xl w-fit">
                  {SCHEDULE_FILTERS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSchedFilter(opt.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        schedFilter === opt.id
                          ? "bg-[#3A506B] text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {showAddSlot && (
                  <form
                    onSubmit={submitNewSlot}
                    className="no-print bg-[#0B132B]/80 border border-[#3A506B]/70 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Start
                      </label>
                      <input
                        type="time"
                        required
                        value={slotStart}
                        onChange={(e) => setSlotStart(e.target.value)}
                        className="w-full h-10 px-3 text-sm glass-input rounded-xl font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        End
                      </label>
                      <input
                        type="time"
                        required
                        value={slotEnd}
                        onChange={(e) => setSlotEnd(e.target.value)}
                        className="w-full h-10 px-3 text-sm glass-input rounded-xl font-mono tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Activity Title
                      </label>
                      <input
                        type="text"
                        required
                        value={slotTitle}
                        onChange={(e) => setSlotTitle(e.target.value)}
                        placeholder="e.g., Speaker mic check & lighting cue"
                        className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Type
                      </label>
                      <select
                        value={slotCategory}
                        onChange={(e) =>
                          setSlotCategory(e.target.value as ScheduleCategory)
                        }
                        className="w-full h-10 px-2.5 text-sm glass-input rounded-xl cursor-pointer"
                      >
                        <option value="setup" className="bg-[#0B132B]">Setup</option>
                        <option value="main" className="bg-[#0B132B]">Main Program</option>
                        <option value="food" className="bg-[#0B132B]">Food & Break</option>
                        <option value="buffer" className="bg-[#0B132B]">Buffer Window</option>
                        <option value="wrapup" className="bg-[#0B132B]">Wrap-Up</option>
                      </select>
                    </div>
                    <div>
                      <button
                        type="submit"
                        className="w-full h-10 px-4 text-xs font-bold text-[#0B132B] bg-[#D97706] hover:bg-[#EA8C1E] rounded-xl transition-colors cursor-pointer"
                      >
                        Add Slot
                      </button>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Notes
                      </label>
                      <input
                        type="text"
                        value={slotDesc}
                        onChange={(e) => setSlotDesc(e.target.value)}
                        placeholder="Handoffs, equipment notes, or venue cues..."
                        className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Owner
                      </label>
                      <input
                        type="text"
                        value={slotOwner}
                        onChange={(e) => setSlotOwner(e.target.value)}
                        className="w-full h-10 px-3 text-sm glass-input rounded-xl"
                      />
                    </div>
                  </form>
                )}

                {filteredSchedule.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    No schedule slots match this filter.
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {filteredSchedule.map((slot) => {
                      const isBuffer =
                        slot.isBuffer || slot.category === "buffer";
                      return (
                        <li
                          key={slot.id}
                          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5 transition-colors ${
                            isBuffer
                              ? "bg-[#D97706]/14 border-[#D97706]/40 hover:border-[#F4D6B0]/60"
                              : "bg-[#0B132B]/72 border-[#3A506B]/60 hover:border-[#5BC0DE]/55"
                          }`}
                        >
                          <div className="sm:w-40 shrink-0 flex sm:flex-col items-baseline justify-between gap-1.5">
                            <span
                              className={`font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${
                                isBuffer ? "text-[#F59E0B]" : "text-[#F4D6B0]"
                              }`}
                            >
                              {slot.startTime} – {slot.endTime}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                              <Clock className="w-3 h-3 text-slate-500" />
                              {formatDuration(slot.durationMinutes)}
                            </span>
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <h4 className="text-sm sm:text-base font-semibold text-white">
                                {slot.title}
                              </h4>
                              <span aria-hidden="true" className="text-[#3A506B] text-xs">
                                ·
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  isBuffer ? "text-[#F4D6B0]" : "text-[#5BC0DE]"
                                }`}
                              >
                                {SCHEDULE_LABELS[slot.category]}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                              {slot.description}
                            </p>
                          </div>

                          <div className="sm:w-40 shrink-0 flex sm:flex-col sm:items-end justify-between gap-2">
                            <div className="text-xs text-slate-400 sm:text-right">
                              <span className="text-slate-500">Owner: </span>
                              <span className="font-medium text-slate-200">
                                {slot.owner}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSlot(slot.id);
                                onNotify("Removed schedule slot");
                              }}
                              aria-label={`Remove ${slot.title}`}
                              className="no-print p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </motion.div>
            )}

            {/* ── TAB 2: SMART BUDGET SPLIT ──────────────────────────────────── */}
            {activeTab === "budget" && (
              <motion.div
                key="budget"
                id="budget"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="p-5 sm:p-6 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Intelligent Budget Allocation
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400">
                      Dynamically scaled for {input.guestCount.toLocaleString("en-US")} guests under your{" "}
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {formatCurrency(input.totalBudget, input.currency)}
                      </span>{" "}
                      limit. Edit any line item inline to rebalance live.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`text-xs font-semibold ${
                        isOverBudget ? "text-rose-300" : "text-[#5BC0DE]"
                      }`}
                    >
                      {isOverBudget
                        ? `⚠️ Exceeds cap by ${formatCurrency(Math.abs(remainingBudget), input.currency)}`
                        : `✅ Zero Overspend · ${formatCurrency(remainingBudget, input.currency)} cushion`}
                    </span>
                    {isOverBudget && (
                      <button
                        type="button"
                        onClick={() => {
                          onAutoFitBudget();
                          onNotify("⚖️ Proportionally rebalanced items to fit your budget cap");
                        }}
                        className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        ⚖️ Auto-Fit to Cap
                      </button>
                    )}
                    {hasManualBudgetEdits && (
                      <button
                        type="button"
                        onClick={() => {
                          onResetBudget();
                          onNotify("Restored verified budget split");
                        }}
                        className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#0B132B]/85 border border-[#3A506B] rounded-xl hover:bg-[#3A506B]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Verified Split
                      </button>
                    )}
                  </div>
                </div>

                {/* Stacked Proportional Bar */}
                <div className="space-y-2.5">
                  <div className="w-full h-4 rounded-full overflow-hidden flex bg-[#0B132B]/90 border border-[#3A506B]/50 p-0.5 gap-0.5">
                    {budgetSegments.map((seg) => (
                      <div
                        key={seg.id}
                        style={{
                          width: `${seg.barWidth}%`,
                          backgroundColor: seg.color,
                        }}
                        title={`${seg.category}: ${formatCurrency(seg.allocated, input.currency)} (${seg.pctOfBudget}%)`}
                        onMouseEnter={() => setHoveredCatId(seg.id)}
                        onMouseLeave={() => setHoveredCatId(null)}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-opacity cursor-pointer"
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
                    {budgetSegments.map((seg) => (
                      <span key={seg.id} className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-slate-200">
                          {seg.category}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          ({seg.pctOfBudget}%)
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Interactive Donut Chart + Expandable Dark Category Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4 border-t border-[#3A506B]/60 items-start">
                  <div className="lg:col-span-4 flex flex-col items-center">
                    <div className="relative w-56 h-56 flex items-center justify-center">
                      <svg
                        viewBox="0 0 220 220"
                        className="w-full h-full -rotate-90"
                        role="img"
                        aria-label="Budget allocation donut chart"
                      >
                        <circle
                          cx="110"
                          cy="110"
                          r={radius}
                          fill="none"
                          stroke="#0B132B"
                          strokeWidth="26"
                        />
                        {budgetSegments.map((seg) => {
                          const isHighlighted = hoveredCatId === seg.id;
                          const isDimmed =
                            hoveredCatId !== null && !isHighlighted;
                          return (
                            <circle
                              key={seg.id}
                              cx="110"
                              cy="110"
                              r={radius}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth={isHighlighted ? 30 : 26}
                              strokeDasharray={seg.dashArray}
                              strokeDashoffset={seg.dashOffset}
                              opacity={isDimmed ? 0.3 : 1}
                              className="transition-all duration-150 cursor-pointer"
                              onMouseEnter={() => setHoveredCatId(seg.id)}
                              onMouseLeave={() => setHoveredCatId(null)}
                              onClick={() =>
                                setExpandedCatIds((prev) => ({
                                  ...prev,
                                  [seg.id]: !prev[seg.id],
                                }))
                              }
                            />
                          );
                        })}
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                        <span className="text-xs font-medium text-slate-400 truncate max-w-[130px]">
                          {activeDonutSegment
                            ? activeDonutSegment.category
                            : "Total Allocated"}
                        </span>
                        <span className="text-xl font-extrabold font-mono tabular-nums text-white mt-0.5">
                          {formatCurrency(
                            activeDonutSegment
                              ? activeDonutSegment.allocated
                              : totalAllocated,
                            input.currency
                          )}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#5BC0DE]">
                          {activeDonutSegment
                            ? `${activeDonutSegment.pctOfBudget}% share`
                            : `${utilizationPct}% of cap`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-8 space-y-3">
                    {budget.map((cat, idx) => {
                      const isOpen = Boolean(expandedCatIds[cat.id]);
                      const color =
                        DARK_CHART_PALETTE[idx % DARK_CHART_PALETTE.length];
                      const sharePct =
                        input.totalBudget > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (cat.allocated / input.totalBudget) * 100
                              )
                            )
                          : 0;

                      return (
                        <div
                          key={cat.id}
                          onMouseEnter={() => setHoveredCatId(cat.id)}
                          onMouseLeave={() => setHoveredCatId(null)}
                          className="rounded-2xl bg-[#0B132B]/72 border border-[#3A506B]/60 hover:border-[#5BC0DE]/50 transition-colors overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCatIds((prev) => ({
                                ...prev,
                                [cat.id]: !prev[cat.id],
                              }))
                            }
                            aria-expanded={isOpen}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: color }}
                                    aria-hidden="true"
                                  />
                                  <span className="text-sm font-bold text-white truncate">
                                    {cat.category}
                                  </span>
                                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                                    {cat.items.length} item
                                    {cat.items.length === 1 ? "" : "s"}
                                  </span>
                                </div>
                                <div className="mt-2 h-1.5 w-full bg-[#1C2541] rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-200"
                                    style={{
                                      width: `${sharePct}%`,
                                      backgroundColor: color,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-sm font-bold text-white">
                                {formatCurrency(cat.allocated, input.currency)}
                              </div>
                              <div className="text-xs text-slate-400">
                                {sharePct}%
                              </div>
                            </div>
                          </button>

                          {isOpen && (
                            <div className="px-5 pb-3.5 pt-1 border-t border-[#3A506B]/55 divide-y divide-[#3A506B]/45">
                              {cat.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-200">
                                      {item.name}
                                    </p>
                                    {item.notes && (
                                      <p className="text-xs text-slate-400">
                                        {item.notes}
                                      </p>
                                    )}
                                  </div>
                                  <div className="shrink-0 self-end sm:self-center">
                                    <label
                                      htmlFor={`cost-${item.id}`}
                                      className="sr-only"
                                    >
                                      Cost for {item.name}
                                    </label>
                                    <input
                                      id={`cost-${item.id}`}
                                      type="number"
                                      min={0}
                                      step={10}
                                      value={item.cost}
                                      onChange={(e) => {
                                        const next = Math.max(
                                          0,
                                          parseInt(e.target.value, 10) || 0
                                        );
                                        onUpdateItemCost(cat.id, item.id, next);
                                      }}
                                      className="w-28 h-8 px-2.5 text-right text-sm font-mono tabular-nums glass-input rounded-lg"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 3: SMART CHECKLIST ─────────────────────────────────────── */}
            {activeTab === "checklist" && (
              <motion.div
                key="checklist"
                id="checklist"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Prioritized Preparation Checklist
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400">
                      Tailored for {input.guestCount.toLocaleString("en-US")} guests. Checkmarks save automatically.
                    </p>
                  </div>

                  <div className="w-full md:w-72 space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-slate-300">
                        Execution progress
                      </span>
                      <span className="font-mono tabular-nums text-[#5BC0DE]">
                        {completedTasks}/{checklist.length} ({checklistPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#0B132B]/90 rounded-full overflow-hidden border border-[#3A506B]/65">
                      <div
                        className="h-full bg-gradient-to-r from-[#F4D6B0] via-[#5BC0DE] to-[#D97706] rounded-full transition-all duration-300"
                        style={{ width: `${checklistPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Filter & Search Row */}
                <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B132B]/85 border border-[#3A506B]/65 rounded-xl w-fit">
                    {(
                      [
                        { id: "all", label: "All Tasks" },
                        { id: "remaining", label: "Remaining" },
                        { id: "High", label: "High Priority" },
                        { id: "Medium", label: "Medium" },
                        { id: "Low", label: "Low" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setChkFilter(tab.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          chkFilter === tab.id
                            ? "bg-[#3A506B] text-white"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={chkSearch}
                      onChange={(e) => setChkSearch(e.target.value)}
                      placeholder="Filter tasks or owners..."
                      className="w-full h-9 pl-9 pr-3 text-xs glass-input rounded-xl placeholder:text-slate-500"
                    />
                  </div>
                </div>

                {groupedChecklist.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    No tasks match your current filter.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {groupedChecklist.map(([category, items]) => {
                      const catDone = items.filter((i) => i.completed).length;
                      return (
                        <div
                          key={category}
                          className="p-4 rounded-2xl bg-[#0B132B]/72 border border-[#3A506B]/60 space-y-3"
                        >
                          <div className="flex items-center justify-between pb-2.5 border-b border-[#3A506B]/55">
                            <h4 className="font-bold text-sm text-[#F4D6B0]">
                              {category}
                            </h4>
                            <span className="text-xs font-mono tabular-nums text-slate-400">
                              {catDone}/{items.length} done
                            </span>
                          </div>

                          <ul className="space-y-1.5">
                            {items.map((item) => {
                              const priorityColor =
                                item.priority === "High"
                                  ? "text-[#F59E0B]"
                                  : item.priority === "Medium"
                                  ? "text-[#F4D6B0]"
                                  : "text-[#5BC0DE]";

                              return (
                                <li
                                  key={item.id}
                                  className="p-2 rounded-xl hover:bg-[#1C2541]/70 flex items-start gap-3 transition-colors"
                                >
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={Boolean(item.completed)}
                                    aria-label={`Mark "${item.task}" as ${
                                      item.completed ? "incomplete" : "complete"
                                    }`}
                                    onClick={() => onToggleChecklistItem(item.id)}
                                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                      item.completed
                                        ? "bg-[#5BC0DE] border-[#5BC0DE] text-[#0B132B]"
                                        : "bg-[#0B132B] border-[#3A506B] hover:border-[#5BC0DE]"
                                    }`}
                                  >
                                    {item.completed && (
                                      <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                                    )}
                                  </button>

                                  <div className="flex-1 min-w-0">
                                    <p
                                      className={`text-xs sm:text-sm leading-snug ${
                                        item.completed
                                          ? "line-through text-slate-500"
                                          : "text-slate-100 font-medium"
                                      }`}
                                    >
                                      {item.task}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                      <span className={`font-medium ${priorityColor}`}>
                                        {item.priority} priority
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>Due {item.dueBy}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.owner}</span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteChecklistItem(item.id);
                                      onNotify("Removed checklist item");
                                    }}
                                    aria-label={`Delete task ${item.task}`}
                                    className="no-print p-1 text-slate-500 hover:text-rose-400 rounded transition-colors shrink-0 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add Custom Task Form */}
                <form
                  onSubmit={submitNewTask}
                  className="no-print bg-[#0B132B]/78 border border-[#3A506B]/65 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="new-checklist-task"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Add custom checklist item
                    </label>
                    <input
                      id="new-checklist-task"
                      type="text"
                      value={newTaskText}
                      onChange={(e) => setNewTaskText(e.target.value)}
                      placeholder="e.g., Confirm extension cords & gaffer tape..."
                      className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      value={newTaskCategory}
                      onChange={(e) => setNewTaskCategory(e.target.value)}
                      className="w-full h-10 px-3 text-sm glass-input rounded-xl"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Due By
                    </label>
                    <input
                      type="text"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="w-full h-10 px-3 text-sm glass-input rounded-xl"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Priority
                    </label>
                    <select
                      value={newTaskPriority}
                      onChange={(e) =>
                        setNewTaskPriority(e.target.value as ChecklistPriority)
                      }
                      className="w-full h-10 px-2 text-sm glass-input rounded-xl cursor-pointer"
                    >
                      <option value="High" className="bg-[#0B132B]">High</option>
                      <option value="Medium" className="bg-[#0B132B]">Medium</option>
                      <option value="Low" className="bg-[#0B132B]">Low</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:bg-[#74CBE5] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Task
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {/* ── TAB 4: GUESTS & RSVPS ──────────────────────────────────────── */}
            {activeTab === "guests" && (
              <motion.div
                key="guests"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                <GuestsTrackerTab
                  guests={guests}
                  targetGuests={input.guestCount}
                  isCloudSynced={isCloudSynced}
                  isLoading={guestsLoading}
                  onAddGuest={onAddGuest}
                  onUpdateRsvp={onUpdateGuestRsvp}
                  onToggleCheckIn={onToggleGuestCheckIn}
                  onDeleteGuest={onDeleteGuest}
                  onSignIn={onSignIn}
                  onNotify={onNotify}
                />
              </motion.div>
            )}

            {/* ── TAB 5: VENDOR QUOTES ───────────────────────────────────────── */}
            {activeTab === "vendors" && (
              <motion.div
                key="vendors"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                <VendorsTrackerTab
                  vendors={vendors}
                  budgetCategories={budget}
                  totalBudget={input.totalBudget}
                  currency={input.currency}
                  isCloudSynced={isCloudSynced}
                  isLoading={vendorsLoading}
                  onAddVendor={onAddVendor}
                  onUpdateStatus={onUpdateVendorStatus}
                  onUpdateVendor={onUpdateVendorDetails}
                  onDeleteVendor={onDeleteVendor}
                  onSignIn={onSignIn}
                  onNotify={onNotify}
                />
              </motion.div>
            )}

            {/* ── TAB 6: DEVIL'S ADVOCATE AUDIT ──────────────────────────────── */}
            {activeTab === "audit" && (
              <motion.div
                key="audit"
                id="audit"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#D97706]/15 border border-[#D97706]/40">
                  <BuddyAvatar buddy="devils_advocate" size="md" />
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-[#F4D6B0]">
                      Why Eventro Beats a Single AI
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      A single AI often generates optimistic schedules that collide or budgets that ignore hidden fees. Below are the exact flaws{" "}
                      <strong className="text-[#F4D6B0]">Devil's Advocate</strong>{" "}
                      caught in Workhorse's v1 draft and forced to be fixed before finalizing.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {findings.map((finding, idx) => {
                    const severityLabel =
                      finding.severity === "critical"
                        ? "High Risk Caught"
                        : finding.severity === "warning"
                        ? "Risk Flagged"
                        : "Optimization";

                    const severityColor =
                      finding.severity === "critical"
                        ? "text-[#F59E0B]"
                        : finding.severity === "warning"
                        ? "text-[#F4D6B0]"
                        : "text-[#5BC0DE]";

                    return (
                      <div
                        key={finding.id}
                        className="p-4 sm:p-5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono text-slate-500 tabular-nums">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            {finding.severity === "critical" ? (
                              <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-[#F4D6B0] shrink-0" />
                            )}
                            <span className={`font-semibold ${severityColor}`}>
                              {severityLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#3A506B]">
                              ·
                            </span>
                            <span className="text-slate-400 capitalize">
                              {finding.area}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5BC0DE]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Resolved in v2
                          </span>
                        </div>

                        <h4 className="text-sm sm:text-base font-bold text-white">
                          {finding.title}
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                          <div className="p-3.5 rounded-xl bg-[#D97706]/14 border border-[#D97706]/35 space-y-1">
                            <p className="font-semibold text-[#F4D6B0] text-xs">
                              What Devil's Advocate caught in v1
                            </p>
                            <p className="text-slate-200 leading-relaxed">
                              {finding.detail}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 space-y-1">
                            <p className="font-semibold text-[#5BC0DE] text-xs">
                              How Workhorse fixed it in v2
                            </p>
                            <p className="text-slate-200 leading-relaxed">
                              {finding.resolutionSummary || finding.fixInstruction}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
