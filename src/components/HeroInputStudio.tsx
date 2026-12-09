import React, { useState } from "react";
import {
  ArrowRight,
  Calendar,
  Cloud,
  LogIn,
  LogOut,
  Plus,
  SlidersHorizontal,
  Square,
  UploadCloud,
  Users,
} from "lucide-react";
import type {
  CurrencyCode,
  EventInput,
  FinalEventPlan,
  PipelineStage,
} from "../types/eventPlan";
import {
  CURRENCY_OPTIONS,
  formatCurrency,
  formatEventDate,
  getDefaultFutureDate,
} from "../utils/formatters";

interface CloudUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
}

interface HeroInputStudioProps {
  input: EventInput;
  onChange: (next: EventInput) => void;
  onSubmit: (e: React.FormEvent) => void;
  onAbort: () => void;
  stage: PipelineStage;
  errorMessage: string | null;
  savedPlans: FinalEventPlan[];
  activePlanId: string | null;
  onSelectSavedPlan: (plan: FinalEventPlan) => void;
  onDeleteSavedPlan: (planId: string) => void;
  onNotify: (msg: string) => void;
  inputRef: React.RefObject<HTMLSelectElement | null>;
  user: CloudUserSummary | null;
  authReady: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  canSyncActivePlan: boolean;
  syncingPlan: boolean;
  onSyncActivePlan: () => void;
  onLoadDemo: () => void;
}

const STANDARD_EVENT_TYPES = [
  "College Fest",
  "Tech & AI Workshop",
  "Birthday Party",
  "Corporate Summit",
  "Hackathon Sprint",
] as const;

const PRESETS: Array<{
  label: string;
  emoji: string;
  eventType: string;
  totalBudget: number;
  guestCount: number;
  currency: CurrencyCode;
  priorities: string[];
  notes: string;
  accentClass: string;
}> = [
  {
    label: "College Fest",
    emoji: "🎓",
    eventType: "College Fest",
    totalBudget: 80000,
    guestCount: 350,
    currency: "INR",
    priorities: ["Zero Overspend", "High Engagement"],
    notes: "Campus auditorium + courtyard stalls, stage AV, student battles, and refreshments.",
    accentClass:
      "bg-[#F4D6B0]/14 hover:bg-[#F4D6B0]/24 text-[#F4D6B0] border-[#F4D6B0]/35",
  },
  {
    label: "AI Workshop",
    emoji: "🤖",
    eventType: "Tech & AI Workshop",
    totalBudget: 25000,
    guestCount: 80,
    currency: "INR",
    priorities: ["Zero Overspend", "High Engagement"],
    notes: "Full-day seminar with high-speed Wi-Fi, projector setup, working lunch, and demos.",
    accentClass:
      "bg-[#5BC0DE]/14 hover:bg-[#5BC0DE]/24 text-[#5BC0DE] border-[#5BC0DE]/35",
  },
  {
    label: "Birthday Bash",
    emoji: "🎂",
    eventType: "Birthday Party",
    totalBudget: 35000,
    guestCount: 60,
    currency: "INR",
    priorities: ["Zero Overspend", "Premium Food"],
    notes: "Evening celebration with photo wall, cake ceremony, playlist, and live dessert counter.",
    accentClass:
      "bg-[#D97706]/18 hover:bg-[#D97706]/28 text-[#F4D6B0] border-[#D97706]/45",
  },
  {
    label: "Corporate Summit",
    emoji: "💼",
    eventType: "Corporate Summit",
    totalBudget: 8500,
    guestCount: 120,
    currency: "USD",
    priorities: ["Zero Overspend", "Eco-Friendly"],
    notes: "Keynotes, panel Q&A with wireless mics, check-in desk, and evening networking reception.",
    accentClass:
      "bg-[#3A506B]/45 hover:bg-[#3A506B]/70 text-[#E2E8F0] border-[#5BC0DE]/30",
  },
];

const PRIORITY_OPTIONS = [
  {
    id: "Zero Overspend",
    emoji: "🛡️",
    activeClass: "bg-[#5BC0DE]/20 text-[#5BC0DE] border-[#5BC0DE]/50",
  },
  {
    id: "High Engagement",
    emoji: "⚡",
    activeClass: "bg-[#F4D6B0]/20 text-[#F4D6B0] border-[#F4D6B0]/50",
  },
  {
    id: "Eco-Friendly",
    emoji: "🌿",
    activeClass: "bg-[#3A506B]/65 text-[#F4D6B0] border-[#5BC0DE]/45",
  },
  {
    id: "Premium Food",
    emoji: "🍽️",
    activeClass: "bg-[#D97706]/25 text-[#F4D6B0] border-[#D97706]/55",
  },
] as const;

export function HeroInputStudio({
  input,
  onChange,
  onSubmit,
  onAbort,
  stage,
  errorMessage,
  savedPlans,
  activePlanId,
  onSelectSavedPlan,
  onDeleteSavedPlan,
  onNotify,
  inputRef,
  user,
  authReady,
  authBusy,
  onSignIn,
  onSignOut,
  canSyncActivePlan,
  syncingPlan,
  onSyncActivePlan,
  onLoadDemo,
}: HeroInputStudioProps) {
  const isStandardType = (STANDARD_EVENT_TYPES as readonly string[]).includes(
    input.eventType
  );
  const [isCustomMode, setIsCustomMode] = useState(!isStandardType);
  const [showNotes, setShowNotes] = useState(Boolean(input.notes));
  const [customPriority, setCustomPriority] = useState("");

  const isRunning =
    stage === "mastermind" ||
    stage === "workhorse_draft" ||
    stage === "devils_advocate" ||
    stage === "workhorse_revision";

  const perGuest =
    input.guestCount > 0 && input.totalBudget > 0
      ? Math.round(input.totalBudget / input.guestCount)
      : 0;

  const activePriorities = input.priorities ?? [];

  const togglePriority = (priority: string) => {
    const exists = activePriorities.includes(priority);
    const next = exists
      ? activePriorities.filter((p) => p !== priority)
      : [...activePriorities, priority];
    onChange({ ...input, priorities: next });
  };

  const addCustomPriority = () => {
    const trimmed = customPriority.trim();
    if (!trimmed) return;
    if (!activePriorities.includes(trimmed)) {
      onChange({ ...input, priorities: [...activePriorities, trimmed] });
    }
    setCustomPriority("");
  };

  const customOnlyPriorities = activePriorities.filter(
    (p) => !PRIORITY_OPTIONS.some((opt) => opt.id === p)
  );

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setIsCustomMode(false);
    setShowNotes(true);
    onChange({
      eventType: preset.eventType,
      eventDate: input.eventDate || getDefaultFutureDate(14),
      totalBudget: preset.totalBudget,
      guestCount: preset.guestCount,
      currency: preset.currency,
      priorities: preset.priorities,
      notes: preset.notes,
    });
    onNotify(`Loaded ${preset.label} preset`);
  };

  const handleSelectChange = (val: string) => {
    if (val === "__custom__") {
      setIsCustomMode(true);
      onChange({ ...input, eventType: "" });
    } else {
      setIsCustomMode(false);
      onChange({ ...input, eventType: val });
    }
  };

  return (
    <section id="brief" className="pt-8 pb-6 sm:pt-12 sm:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Centered Atmospheric Hero */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <p className="text-xs sm:text-sm font-medium text-[#5BC0DE] tracking-wide">
            🧠 Mastermind · 🛠️ Workhorse · 😈 Devil's Advocate
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
            Plan Any Event With{" "}
            <span className="gradient-text">Three AI Buddies</span> ✨
          </h1>
          <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl mx-auto leading-relaxed">
            Three AI buddies. One flawless event.{" "}
            <strong className="text-[#F4D6B0] font-semibold">🧠 Mastermind</strong>{" "}
            strategizes,{" "}
            <strong className="text-[#5BC0DE] font-semibold">🛠️ Workhorse</strong>{" "}
            builds your schedule, budget & checklist, and{" "}
            <strong className="text-[#F59E0B] font-semibold">
              😈 Devil's Advocate
            </strong>{" "}
            hunts down mistakes before you spend a dime.
          </p>
        </div>

        {/* Full-Width Frosted Glass Event Configurator */}
        <div className="glass-card rounded-3xl p-5 sm:p-8 relative overflow-hidden">
          {/* Dual-tone atmospheric corner glows echoing Burnt Amber + Glacial Sky */}
          <div
            aria-hidden="true"
            className="absolute -top-28 -left-28 w-80 h-80 bg-[#D97706]/18 rounded-full blur-3xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-28 -right-28 w-80 h-80 bg-[#5BC0DE]/18 rounded-full blur-3xl pointer-events-none"
          />

          <div className="relative z-10 space-y-6">
            {/* Card Header + One-Click Quick Fill Presets */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#3A506B]/60">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  🎯 Configure Your Event
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Tell Eventro your event details and get a checked, ready-to-use plan in seconds!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-300 mr-1">⚡ Quick Fill:</span>
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isRunning}
                    onClick={() => applyPreset(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer ${preset.accentClass}`}
                  >
                    {preset.emoji} {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onLoadDemo}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:brightness-110 transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  🎬 Instant Demo
                </button>
              </div>
            </div>

            {/* 4-Column Form Grid */}
            <form onSubmit={onSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* 1. Event Type */}
                <div className="space-y-2">
                  <label
                    htmlFor="event-type-select"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    🎪 Event Type
                  </label>
                  <select
                    ref={inputRef}
                    id="event-type-select"
                    disabled={isRunning}
                    value={isCustomMode ? "__custom__" : input.eventType}
                    onChange={(e) => handleSelectChange(e.target.value)}
                    className="w-full h-12 glass-input rounded-2xl px-3.5 text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    {STANDARD_EVENT_TYPES.map((t) => (
                      <option key={t} value={t} className="bg-[#0B132B] text-slate-100">
                        {t}
                      </option>
                    ))}
                    <option value="__custom__" className="bg-[#0B132B] text-slate-100">
                      Custom Event...
                    </option>
                  </select>
                  {isCustomMode && (
                    <input
                      type="text"
                      required
                      disabled={isRunning}
                      value={input.eventType}
                      onChange={(e) =>
                        onChange({ ...input, eventType: e.target.value })
                      }
                      placeholder="Describe any custom event..."
                      className="w-full h-10 glass-input rounded-xl px-3.5 text-sm placeholder:text-slate-500"
                    />
                  )}
                </div>

                {/* 2. Event Date */}
                <div className="space-y-2">
                  <label
                    htmlFor="event-date"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    📅 Event Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="event-date"
                      type="date"
                      required
                      disabled={isRunning}
                      value={input.eventDate}
                      onChange={(e) =>
                        onChange({ ...input, eventDate: e.target.value })
                      }
                      className="w-full h-12 pl-10 pr-3.5 glass-input rounded-2xl text-sm font-medium font-mono tabular-nums disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* 3. Total Budget */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="total-budget"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      💰 Total Budget
                    </label>
                    {perGuest > 0 && (
                      <span className="text-xs font-mono tabular-nums text-[#F4D6B0]">
                        {formatCurrency(perGuest, input.currency)}/guest
                      </span>
                    )}
                  </div>
                  <div className="flex h-12 rounded-2xl overflow-hidden glass-input">
                    <select
                      aria-label="Currency"
                      disabled={isRunning}
                      value={input.currency}
                      onChange={(e) =>
                        onChange({
                          ...input,
                          currency: e.target.value as CurrencyCode,
                        })
                      }
                      className="bg-[#1C2541] text-[#F4D6B0] font-semibold px-3 text-sm border-r border-[#3A506B]/70 focus:outline-none cursor-pointer"
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option
                          key={opt.code}
                          value={opt.code}
                          className="bg-[#0B132B] text-slate-100"
                        >
                          {opt.symbol} {opt.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="total-budget"
                      type="number"
                      required
                      min={1}
                      step={1}
                      disabled={isRunning}
                      value={input.totalBudget || ""}
                      onChange={(e) =>
                        onChange({
                          ...input,
                          totalBudget: Math.max(
                            0,
                            parseInt(e.target.value, 10) || 0
                          ),
                        })
                      }
                      placeholder="50000"
                      className="w-full bg-transparent px-3.5 text-sm font-semibold font-mono tabular-nums text-white focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* 4. Guest Count + Synced Slider */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="guest-count"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      👥 Guest Count
                    </label>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[#5BC0DE]">
                      {input.guestCount.toLocaleString("en-US")} guests
                    </span>
                  </div>
                  <div className="relative">
                    <Users className="w-4 h-4 text-[#5BC0DE]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="guest-count"
                      type="number"
                      required
                      min={1}
                      step={1}
                      disabled={isRunning}
                      value={input.guestCount || ""}
                      onChange={(e) =>
                        onChange({
                          ...input,
                          guestCount: Math.max(
                            0,
                            parseInt(e.target.value, 10) || 0
                          ),
                        })
                      }
                      className="w-full h-12 pl-10 pr-3.5 glass-input rounded-2xl text-sm font-semibold font-mono tabular-nums disabled:opacity-60"
                    />
                  </div>
                  <input
                    aria-label="Adjust guest count"
                    type="range"
                    min={1}
                    max={5000}
                    step={10}
                    disabled={isRunning}
                    value={Math.min(5000, Math.max(1, input.guestCount || 1))}
                    onChange={(e) =>
                      onChange({
                        ...input,
                        guestCount: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full accent-[#5BC0DE] cursor-pointer h-1.5 bg-[#0B132B] rounded-lg disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Optional Venue / Vibe Notes */}
              {showNotes && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="event-notes"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Venue, Vibe, or Dietary Notes (unlimited length)
                  </label>
                  <textarea
                    id="event-notes"
                    rows={2}
                    disabled={isRunning}
                    value={input.notes ?? ""}
                    onChange={(e) =>
                      onChange({ ...input, notes: e.target.value })
                    }
                    placeholder="Outdoor courtyard, vegetarian catering, high-speed Wi-Fi, evening lighting, accessibility notes..."
                    className="w-full glass-input rounded-xl px-4 py-2.5 text-sm placeholder:text-slate-500 resize-y"
                  />
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3.5 text-sm text-rose-200 bg-rose-500/15 border border-rose-500/35 rounded-xl"
                >
                  {errorMessage}
                </div>
              )}

              {/* Priorities Toggle Bar + Primary Launch CTA */}
              <div className="pt-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400 mr-1">
                    ⭐ Priorities:
                  </span>
                  {PRIORITY_OPTIONS.map((opt) => {
                    const isSelected = activePriorities.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isRunning}
                        aria-pressed={isSelected}
                        onClick={() => togglePriority(opt.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? opt.activeClass
                            : "bg-[#0B132B]/75 text-slate-300 border-[#3A506B]/75 hover:border-[#5BC0DE]/60 hover:text-white"
                        }`}
                      >
                        {opt.emoji} {opt.id}
                      </button>
                    );
                  })}

                  {customOnlyPriorities.map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      disabled={isRunning}
                      aria-pressed="true"
                      onClick={() => togglePriority(custom)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border bg-[#5BC0DE]/20 text-[#5BC0DE] border-[#5BC0DE]/50 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      ✨ {custom} ×
                    </button>
                  ))}

                  <div className="inline-flex items-center rounded-xl border border-[#3A506B]/75 bg-[#0B132B]/75 overflow-hidden">
                    <input
                      type="text"
                      disabled={isRunning}
                      value={customPriority}
                      onChange={(e) => setCustomPriority(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomPriority();
                        }
                      }}
                      placeholder="Custom priority..."
                      aria-label="Add custom priority"
                      className="w-32 bg-transparent px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isRunning || !customPriority.trim()}
                      onClick={addCustomPriority}
                      aria-label="Add custom priority"
                      className="px-2 py-1.5 text-[#5BC0DE] hover:bg-[#3A506B]/50 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNotes((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-[#F4D6B0] border border-transparent hover:border-[#3A506B] transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    {showNotes ? "Hide Notes" : "📝 Add Notes"}
                  </button>
                </div>

                {isRunning ? (
                  <button
                    type="button"
                    onClick={onAbort}
                    className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-bold text-slate-100 bg-[#3A506B] hover:bg-[#496382] border border-[#5BC0DE]/40 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    ⏹️ Stop Agent Run
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="w-full lg:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] via-[#F2B366] to-[#D97706] hover:brightness-110 shadow-lg shadow-[#D97706]/30 transition-all hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>🚀 Launch Eventro Agents</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>

            {/* Cloud Workspace Sync Bar, Admin Access & Saved Plans Switcher */}
            <div className="pt-5 border-t border-[#3A506B]/60 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Cloud
                    className={`w-4 h-4 shrink-0 ${
                      user ? "text-[#5BC0DE]" : "text-slate-400"
                    }`}
                  />
                  {!authReady ? (
                    <span className="text-slate-400">
                      ☁️ Checking cloud workspace...
                    </span>
                  ) : user ? (
                    <span className="text-slate-200">
                      Signed in as{" "}
                      <strong className="text-white font-semibold">
                        {user.displayName || user.email}
                      </strong>{" "}
                      <span className="text-[#5BC0DE]">· ☁️ Cloud synced</span>
                    </span>
                  ) : (
                    <span className="text-slate-300/80">
                      💻 Local workspace · Sign in with Google to save plans, guests, and vendor quotes to the cloud.
                    </span>
                  )}
                </div>

                {authReady && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {user ? (
                      <>
                        {canSyncActivePlan && (
                          <button
                            type="button"
                            disabled={syncingPlan}
                            onClick={onSyncActivePlan}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#5BC0DE]/18 hover:bg-[#5BC0DE]/28 text-[#5BC0DE] border border-[#5BC0DE]/40 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          >
                            <UploadCloud className="w-3.5 h-3.5" />
                            {syncingPlan ? "Syncing..." : "☁️ Save Active Plan"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onSignOut}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0B132B]/80 hover:bg-[#3A506B]/60 text-slate-200 border border-[#3A506B] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign Out
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onSignIn}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#5BC0DE] hover:bg-[#74CBE5] text-[#0B132B] shadow-sm shadow-[#5BC0DE]/25 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        {authBusy
                          ? "Connecting..."
                          : "☁️ Sign in with Google"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {savedPlans.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <span className="text-xs font-semibold text-slate-400 shrink-0">
                    Saved plans:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {savedPlans.map((p) => {
                      const isSelected = p.id === activePlanId;
                      return (
                        <div
                          key={p.id}
                          className={`inline-flex items-center rounded-xl border text-xs transition-colors ${
                            isSelected
                              ? "bg-[#5BC0DE]/18 text-[#F4D6B0] border-[#5BC0DE]/55"
                              : "bg-[#0B132B]/75 text-slate-300 border-[#3A506B]/70 hover:border-[#5BC0DE]/50"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectSavedPlan(p)}
                            className="px-3 py-1.5 font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                          >
                            {p.syncedToCloud && (
                              <Cloud
                                className="w-3 h-3 text-[#5BC0DE] shrink-0"
                                aria-label="Saved in cloud"
                              />
                            )}
                            <span>
                              {p.eventTitle} · {formatEventDate(p.input.eventDate)}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${p.eventTitle}`}
                            onClick={() => onDeleteSavedPlan(p.id)}
                            className="pr-2.5 pl-1 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
