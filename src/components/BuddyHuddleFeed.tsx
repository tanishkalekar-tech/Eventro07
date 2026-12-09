import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import type {
  AuditFinding,
  HuddleMessage,
  MastermindBrief,
  PipelineStage,
} from "../types/eventPlan";
import { BUDDY_META, BuddyAvatar } from "./BuddyAvatar";

interface BuddyHuddleFeedProps {
  stage: PipelineStage;
  huddleLog: HuddleMessage[];
  brief: MastermindBrief | null;
  findings: AuditFinding[];
  isFinalized: boolean;
  elapsedSeconds?: number | null;
  onInspectAudit?: () => void;
}

const STAGE_ORDER: Record<PipelineStage, number> = {
  idle: -1,
  mastermind: 0,
  workhorse_draft: 1,
  devils_advocate: 2,
  workhorse_revision: 3,
  complete: 4,
  error: -1,
};

export function BuddyHuddleFeed({
  stage,
  huddleLog,
  brief,
  findings,
  isFinalized,
  elapsedSeconds,
  onInspectAudit,
}: BuddyHuddleFeedProps) {
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const currentIdx = STAGE_ORDER[stage];

  // Auto-scroll debate feed to latest message as buddies collaborate
  useEffect(() => {
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [huddleLog.length]);

  const mastermindActive = stage === "mastermind";
  const mastermindDone = currentIdx > 0 || stage === "complete";

  const workhorseActive =
    stage === "workhorse_draft" || stage === "workhorse_revision";
  const workhorseDone = stage === "complete";

  const devilActive = stage === "devils_advocate";
  const devilDone = currentIdx > 2 || stage === "complete";

  const progressFraction =
    stage === "complete"
      ? 100
      : stage === "workhorse_revision"
      ? 82
      : stage === "devils_advocate"
      ? 62
      : stage === "workhorse_draft"
      ? 38
      : stage === "mastermind"
      ? 16
      : 0;

  const mastermindStatus = mastermindActive
    ? "Strategizing..."
    : mastermindDone
    ? "Assigned"
    : "Standby";

  const workhorseStatus =
    stage === "workhorse_draft"
      ? "Drafting v1..."
      : stage === "workhorse_revision"
      ? "Patching v2..."
      : workhorseDone
      ? "Revised v2"
      : currentIdx > 1
      ? "Draft v1 Ready"
      : "Standby";

  const devilStatus = devilActive
    ? "Auditing Draft..."
    : devilDone && findings.length > 0
    ? `${findings.length} Flaw${findings.length === 1 ? "" : "s"} Caught`
    : devilDone
    ? "Verified"
    : "Standby";

  return (
    <section id="huddle" className="py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Arena Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              🤖 The Agent Trio Arena
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Watch how your three AI buddies divide, execute, stress-test, and refine the plan in real time.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-300">
            {stage === "complete"
              ? `⚡ Verified${elapsedSeconds ? ` in ${elapsedSeconds.toFixed(1)}s` : ""} · ${findings.length} risks mitigated`
              : stage === "idle"
              ? "✨ Ready to collaborate"
              : stage === "error"
              ? "⚠️ Run interrupted"
              : `⚡ Turbo multi-agent run${elapsedSeconds !== null && elapsedSeconds !== undefined ? ` · ${elapsedSeconds.toFixed(1)}s` : "..."}`}
          </div>
        </div>

        {/* Animated Live Handoff Connector Bar */}
        <div
          role="progressbar"
          aria-label="Multi-agent workflow progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressFraction}
          className="h-1.5 w-full rounded-full bg-[#1C2541] border border-[#3A506B]/50 overflow-hidden"
        >
          <motion.div
            className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#F4D6B0] via-[#5BC0DE] to-[#D97706]"
            initial={false}
            animate={{ scaleX: progressFraction / 100 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* Three Elevated Glass Agent Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {/* Buddy 1: Mastermind */}
          <motion.div
            animate={{ y: mastermindActive ? -4 : 0 }}
            transition={{ duration: 0.2 }}
            className={`glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 border transition-all duration-300 ${
              mastermindActive
                ? "agent-glow-sand"
                : "border-[#F4D6B0]/30 hover:border-[#F4D6B0]/55"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BuddyAvatar
                    buddy="mastermind"
                    size="lg"
                    active={mastermindActive}
                  />
                  <div className="min-w-0">
                    <h3 className="font-bold text-white text-base truncate">
                      🧠 Mastermind
                    </h3>
                    <span className="text-xs font-medium text-[#F4D6B0]">
                      The Strategist
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4D6B0] shrink-0">
                  {mastermindActive && (
                    <Loader2 className="w-3.5 h-3.5 text-[#F4D6B0] animate-spin" />
                  )}
                  {mastermindDone && (
                    <Check className="w-3.5 h-3.5 text-[#5BC0DE]" />
                  )}
                  <span>{mastermindStatus}</span>
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {brief
                  ? brief.strategySummary
                  : "Decomposes your event into operational phases, sets realistic per-guest guardrails, and delegates execution tracks to Workhorse."}
              </p>
            </div>

            <div className="pt-3 border-t border-[#3A506B]/60 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>Task Decomposition</span>
              <span className="text-[#F4D6B0]">
                {brief ? `${brief.milestones.length} phases · Step 01` : "Step 01"}
              </span>
            </div>
          </motion.div>

          {/* Buddy 2: Workhorse */}
          <motion.div
            animate={{ y: workhorseActive ? -4 : 0 }}
            transition={{ duration: 0.2 }}
            className={`glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 border transition-all duration-300 ${
              workhorseActive
                ? "agent-glow-sky"
                : "border-[#5BC0DE]/30 hover:border-[#5BC0DE]/55"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BuddyAvatar
                    buddy="workhorse"
                    size="lg"
                    active={workhorseActive}
                  />
                  <div className="min-w-0">
                    <h3 className="font-bold text-white text-base truncate">
                      🛠️ Workhorse
                    </h3>
                    <span className="text-xs font-medium text-[#5BC0DE]">
                      The Executor
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5BC0DE] shrink-0">
                  {workhorseActive && (
                    <Loader2 className="w-3.5 h-3.5 text-[#5BC0DE] animate-spin" />
                  )}
                  {workhorseDone && (
                    <Check className="w-3.5 h-3.5 text-[#5BC0DE]" />
                  )}
                  <span>{workhorseStatus}</span>
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {workhorseDone
                  ? "Drafted the conflict-free schedule, balanced 100% of budget with contingency cushion, and patched every issue flagged during audit."
                  : "Builds the minute-by-minute timeline, line-item budget split, and preparation checklist—then executes revisions after audit."}
              </p>
            </div>

            <div className="pt-3 border-t border-[#3A506B]/60 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>Draft & Revise</span>
              <span className="text-[#5BC0DE]">
                {workhorseDone ? "v2 Verified · Step 04" : "Steps 02 & 04"}
              </span>
            </div>
          </motion.div>

          {/* Buddy 3: Devil's Advocate */}
          <motion.div
            animate={{ y: devilActive ? -4 : 0 }}
            transition={{ duration: 0.2 }}
            className={`glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 border transition-all duration-300 ${
              devilActive
                ? "agent-glow-amber"
                : "border-[#D97706]/35 hover:border-[#D97706]/65"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BuddyAvatar
                    buddy="devils_advocate"
                    size="lg"
                    active={devilActive}
                  />
                  <div className="min-w-0">
                    <h3 className="font-bold text-white text-base truncate">
                      😈 Devil's Advocate
                    </h3>
                    <span className="text-xs font-medium text-[#F59E0B]">
                      The Risk Auditor
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4D6B0] shrink-0">
                  {devilActive && (
                    <Loader2 className="w-3.5 h-3.5 text-[#D97706] animate-spin" />
                  )}
                  {devilDone && (
                    <Check className="w-3.5 h-3.5 text-[#5BC0DE]" />
                  )}
                  <span>{devilStatus}</span>
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {findings.length > 0
                  ? `Stress-tested Draft v1 and flagged ${findings.length} risks across timings, vendor margins, and guest bottlenecks before sign-off.`
                  : "Stress-tests timings, budget margins, and guest bottlenecks. Rejects v1 drafts until safety buffers and setup gaps are fixed."}
              </p>
            </div>

            <div className="pt-3 border-t border-[#3A506B]/60 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>Stress-Test & Audit</span>
              {isFinalized && findings.length > 0 && onInspectAudit ? (
                <button
                  type="button"
                  onClick={onInspectAudit}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#F4D6B0] hover:text-[#D97706] cursor-pointer"
                >
                  Inspect Audit
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="text-[#F59E0B]">Step 03</span>
              )}
            </div>
          </motion.div>
        </div>

        {/* Live Agent Debate / Collaboration Terminal Feed */}
        <div className="glass-card rounded-3xl p-4 sm:p-5 border border-[#3A506B]/60">
          <div className="flex items-center justify-between pb-3 border-b border-[#3A506B]/60">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-mono font-semibold text-[#F4D6B0]">
                💬 Eventro Live Agent Debate Log
              </span>
              <span aria-hidden="true" className="text-[#3A506B]">
                ·
              </span>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {huddleLog.length} update{huddleLog.length === 1 ? "" : "s"}
              </span>
            </div>
            <span className="text-xs font-mono text-[#5BC0DE]">
              🔁 Auto-Audit Revision Loop
            </span>
          </div>

          {huddleLog.length === 0 ? (
            <div className="py-7 text-center text-xs sm:text-sm text-slate-400">
              Launch the Eventro team above to watch real-time handoffs, risk flags, and automated v2 fixes stream live here.
            </div>
          ) : (
            <div
              ref={logContainerRef}
              className="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1"
            >
              {huddleLog.map((entry) => {
                const meta = BUDDY_META[entry.buddy];
                const isVerifiedMsg = entry.stage === "verified";
                return (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="p-3 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/55 flex items-start gap-3"
                  >
                    <BuddyAvatar buddy={entry.buddy} size="sm" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 text-xs">
                          <span
                            className={`font-mono font-semibold ${
                              isVerifiedMsg ? "text-[#5BC0DE]" : meta.inkClass
                            }`}
                          >
                            {meta.name}
                          </span>
                          <span aria-hidden="true" className="text-[#3A506B]">
                            ·
                          </span>
                          <span className="text-slate-100 font-medium">
                            {entry.headline}
                          </span>
                        </div>
                        <time className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {entry.timestamp}
                        </time>
                      </div>
                      <p className="text-xs text-slate-300/90 leading-relaxed">
                        {entry.body}
                      </p>
                      {entry.highlights && entry.highlights.length > 0 && (
                        <ul className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#F4D6B0]/80 font-mono">
                          {entry.highlights.map((h, i) => (
                            <li key={i}>— {h}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {brief && brief.milestones.length > 0 && (
            <div className="mt-4 pt-4 border-t border-[#3A506B]/60">
              <p className="text-xs font-semibold text-slate-400 mb-3">
                Mastermind's delegated planning tracks
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {brief.milestones.map((m, i) => (
                  <div key={m.id || i} className="text-xs space-y-0.5">
                    <p className="font-semibold text-slate-100">
                      <span className="font-mono text-[#F4D6B0] mr-1.5">
                        {String(i + 1).padStart(2, "0")}.
                      </span>
                      {m.title}
                    </p>
                    <p className="text-slate-400 leading-snug">{m.objective}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
