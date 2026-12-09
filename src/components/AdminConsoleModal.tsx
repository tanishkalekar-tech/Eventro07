import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Cloud,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteEventFromCloud,
  fetchAllEventsForAdmin,
} from "../lib/firestoreService";
import type { CurrencyCode, FinalEventPlan } from "../types/eventPlan";
import { formatCurrency, formatEventDate } from "../utils/formatters";

interface AdminStatusResponse {
  adminEmail: string;
  configuredViaEnv: boolean;
  needsSetup: boolean;
}

interface ServerActivityItem {
  id: string;
  action: "plan_generated" | "plan_refined";
  eventType: string;
  budget: number;
  currency: CurrencyCode;
  guestCount: number;
  timestamp: string;
}

interface AdminOverviewResponse {
  adminEmail: string;
  uptimeSeconds: number;
  geminiConfigured: boolean;
  configuredViaEnv: boolean;
  totalPlansGenerated: number;
  totalRefinementsRun: number;
  activeRateLimitedIps: number;
  recentActivity: ServerActivityItem[];
}

interface AdminConsoleModalProps {
  open: boolean;
  onClose: () => void;
  adminToken: string | null;
  adminEmail: string | null;
  onAdminAuthenticated: (token: string, email: string) => void;
  onAdminLogout: () => void;
  isGoogleCloudAdmin: boolean;
  onConnectGoogleAdmin: () => void;
  onOpenPlan: (plan: FinalEventPlan) => void;
  onPlanDeleted?: (planId: string) => void;
  onNotify: (msg: string) => void;
}

function formatUptime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function AdminConsoleModal({
  open,
  onClose,
  adminToken,
  adminEmail,
  onAdminAuthenticated,
  onAdminLogout,
  isGoogleCloudAdmin,
  onConnectGoogleAdmin,
  onOpenPlan,
  onPlanDeleted,
  onNotify,
}: AdminConsoleModalProps) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [email, setEmail] = useState("kalekartanishq0708@gmail.com");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [resettingLimits, setResettingLimits] = useState(false);

  const [cloudPlans, setCloudPlans] = useState<FinalEventPlan[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/admin/status");
      if (res.ok) {
        const data = (await res.json()) as AdminStatusResponse;
        setStatus(data);
        if (data.adminEmail) {
          setEmail(data.adminEmail);
        }
      }
    } catch {
      // ignore transient network error
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadOverview = useCallback(
    async (token: string) => {
      setOverviewLoading(true);
      try {
        const res = await fetch("/api/admin/overview", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          onAdminLogout();
          setAuthError("Admin session expired. Please sign in again.");
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as AdminOverviewResponse;
          setOverview(data);
        }
      } finally {
        setOverviewLoading(false);
      }
    },
    [onAdminLogout]
  );

  const loadCloudEvents = useCallback(async () => {
    if (!isGoogleCloudAdmin) {
      setCloudPlans([]);
      return;
    }
    setCloudLoading(true);
    try {
      const all = await fetchAllEventsForAdmin();
      setCloudPlans(all);
    } catch (err) {
      console.error("Admin cloud events load failed:", err);
    } finally {
      setCloudLoading(false);
    }
  }, [isGoogleCloudAdmin]);

  useEffect(() => {
    if (!open) return;
    setAuthError(null);
    void loadStatus();
    if (adminToken) {
      void loadOverview(adminToken);
    }
    if (isGoogleCloudAdmin) {
      void loadCloudEvents();
    }
  }, [open, adminToken, isGoogleCloudAdmin, loadStatus, loadOverview, loadCloudEvents]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAuthError(null);
    setSubmitting(true);

    const endpoint = status?.needsSetup ? "/api/admin/setup" : "/api/admin/login";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as {
        token?: string;
        adminEmail?: string;
        error?: string;
        needsSetup?: boolean;
        claimed?: boolean;
      };
      if (!res.ok || !data.token) {
        if (data.needsSetup) {
          await loadStatus();
        }
        setAuthError(data.error || "Could not verify admin credentials.");
        return;
      }

      setPassword("");
      onAdminAuthenticated(data.token, data.adminEmail || email.trim());
      onNotify(
        data.claimed
          ? "🔐 Admin password claimed & signed in!"
          : "🛡️ Welcome back, Admin!"
      );
      await loadStatus();
    } catch {
      setAuthError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutClick = async () => {
    if (adminToken) {
      try {
        await fetch("/api/admin/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // proceed with local logout regardless
      }
    }
    setOverview(null);
    onAdminLogout();
    onNotify("👋 Signed out of Admin Console");
  };

  const handleResetRateLimits = async () => {
    if (!adminToken || resettingLimits) return;
    setResettingLimits(true);
    try {
      const res = await fetch("/api/admin/reset-rate-limits", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        onNotify("🧹 Cleared active API rate-limit windows");
        await loadOverview(adminToken);
      }
    } finally {
      setResettingLimits(false);
    }
  };

  const handleAdminDeleteCloudPlan = async (plan: FinalEventPlan) => {
    try {
      await deleteEventFromCloud(plan.id);
      setCloudPlans((prev) => prev.filter((p) => p.id !== plan.id));
      onPlanDeleted?.(plan.id);
      onNotify(`🗑️ Deleted "${plan.eventTitle}" from cloud`);
    } catch {
      onNotify("Could not delete cloud plan");
    }
  };

  const hasAdminAccess = Boolean(adminToken || isGoogleCloudAdmin);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B132B]/85 backdrop-blur-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Eventro Admin Console"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="glass-card w-full max-w-3xl rounded-3xl border border-[#3A506B] overflow-hidden shadow-2xl my-auto"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#3A506B]/60 bg-[#0B132B]/80 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-[#D97706]/20 border border-[#D97706]/45 flex items-center justify-center text-base">
                  🛡️
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Eventro Admin Console
                  </h2>
                  <p className="text-xs text-[#94A8BE]">
                    {hasAdminAccess
                      ? `Signed in as ${adminEmail || "kalekartanishq0708@gmail.com"}`
                      : "Protected organizer & cloud administration"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close admin console"
                className="p-2 rounded-xl text-[#94A8BE] hover:text-white hover:bg-[#3A506B]/40 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Auth Form (when Bearer admin token is not yet active) */}
              {!adminToken && (
                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  {statusLoading ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#94A8BE]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#5BC0DE]" />
                      Checking admin security status...
                    </div>
                  ) : (
                    <>
                      {status?.needsSetup ? (
                        <div className="p-4 rounded-2xl bg-[#D97706]/14 border border-[#D97706]/40 space-y-1">
                          <p className="text-xs font-bold text-[#F4D6B0]">
                            🔐 First-Run Admin Password Setup
                          </p>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            No server admin password is set yet. Enter your chosen password for{" "}
                            <strong className="text-white">{status.adminEmail}</strong>{" "}
                            below to hash and lock your admin login (or configure{" "}
                            <span className="font-mono text-[#F4D6B0]">ADMIN_PASSWORD</span>{" "}
                            in Settings &gt; Secrets).
                          </p>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 text-xs text-slate-200">
                          🔑 Sign in with your verified admin email & password to access server controls, activity metrics, and cloud oversight.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="admin-email"
                            className="block text-xs font-semibold text-slate-200"
                          >
                            📧 Admin Email
                          </label>
                          <input
                            id="admin-email"
                            type="email"
                            required
                            autoComplete="username"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full h-11 px-3.5 text-sm glass-input rounded-xl"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="admin-password"
                            className="block text-xs font-semibold text-slate-200"
                          >
                            🔒 {status?.needsSetup ? "Set Admin Password" : "Admin Password"}
                          </label>
                          <input
                            id="admin-password"
                            type="password"
                            required
                            minLength={6}
                            maxLength={128}
                            autoComplete={
                              status?.needsSetup ? "new-password" : "current-password"
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter admin password..."
                            className="w-full h-11 px-3.5 text-sm glass-input rounded-xl placeholder:text-[#7F95B0]"
                          />
                        </div>
                      </div>

                      {authError && (
                        <div
                          role="alert"
                          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200"
                        >
                          ⚠️ {authError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-[#D97706]/25"
                        >
                          {submitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <KeyRound className="w-4 h-4" />
                          )}
                          {status?.needsSetup
                            ? "Claim & Unlock Admin Console"
                            : "Sign In as Admin"}
                        </button>

                        {!isGoogleCloudAdmin && (
                          <button
                            type="button"
                            onClick={onConnectGoogleAdmin}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#5BC0DE] bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 hover:bg-[#5BC0DE]/22 transition-colors cursor-pointer"
                          >
                            <Cloud className="w-3.5 h-3.5" />
                            Or Verify via Google Admin
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </form>
              )}

              {/* Server Controls & Telemetry (requires Bearer admin token) */}
              {adminToken && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#5BC0DE]">
                      <ShieldCheck className="w-4 h-4" />
                      Server Admin Session Active (in-memory Bearer token)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={overviewLoading}
                        onClick={() => void loadOverview(adminToken)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-100 bg-[#1C2541] border border-[#3A506B] hover:bg-[#3A506B]/60 transition-colors cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            overviewLoading ? "animate-spin" : ""
                          }`}
                        />
                        Refresh
                      </button>
                      <button
                        type="button"
                        disabled={resettingLimits}
                        onClick={() => void handleResetRateLimits()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#F4D6B0] bg-[#D97706]/18 border border-[#D97706]/45 hover:bg-[#D97706]/28 transition-colors cursor-pointer"
                      >
                        🧹 Reset Rate Limits
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLogoutClick()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>

                  {overview && (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60">
                          <p className="text-xs text-[#94A8BE]">🚀 Plans Built</p>
                          <p className="text-xl font-extrabold font-mono tabular-nums text-white mt-1">
                            {overview.totalPlansGenerated}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60">
                          <p className="text-xs text-[#94A8BE]">✨ Refinements</p>
                          <p className="text-xl font-extrabold font-mono tabular-nums text-[#5BC0DE] mt-1">
                            {overview.totalRefinementsRun}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60">
                          <p className="text-xs text-[#94A8BE]">⏱️ Server Uptime</p>
                          <p className="text-xl font-extrabold font-mono tabular-nums text-[#F4D6B0] mt-1">
                            {formatUptime(overview.uptimeSeconds)}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60">
                          <p className="text-xs text-[#94A8BE]">🤖 Gemini AI</p>
                          <p
                            className={`text-sm font-bold mt-2 ${
                              overview.geminiConfigured
                                ? "text-[#5BC0DE]"
                                : "text-rose-300"
                            }`}
                          >
                            {overview.geminiConfigured ? "✅ Connected" : "⚠️ Missing Key"}
                          </p>
                        </div>
                      </div>

                      {/* Recent Server Activity */}
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold text-[#F4D6B0]">
                          📋 Recent Server Activity
                        </h3>
                        {overview.recentActivity.length === 0 ? (
                          <p className="p-4 rounded-2xl bg-[#0B132B]/60 border border-[#3A506B]/50 text-xs text-[#94A8BE] text-center">
                            No event plans generated since server boot yet.
                          </p>
                        ) : (
                          <ul className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                            {overview.recentActivity.map((act) => (
                              <li
                                key={act.id}
                                className="px-3.5 py-2.5 rounded-xl bg-[#0B132B]/78 border border-[#3A506B]/55 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  <span>
                                    {act.action === "plan_generated" ? "🚀" : "✨"}
                                  </span>
                                  <span className="font-semibold text-white">
                                    {act.eventType}
                                  </span>
                                  <span className="text-[#7F95B0]">·</span>
                                  <span className="font-mono tabular-nums text-[#5BC0DE]">
                                    {formatCurrency(act.budget, act.currency)}
                                  </span>
                                  <span className="text-[#7F95B0]">·</span>
                                  <span className="font-mono tabular-nums text-slate-200">
                                    {act.guestCount} guests
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-[#94A8BE] tabular-nums">
                                  {new Date(act.timestamp).toLocaleTimeString()}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Cloud Firestore Admin Directory */}
              {hasAdminAccess && (
                <div className="pt-4 border-t border-[#3A506B]/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        ☁️ Cloud Firestore Events Registry
                      </h3>
                      <p className="text-xs text-[#94A8BE]">
                        Verified Google Admin access for{" "}
                        <span className="font-mono text-[#F4D6B0]">
                          kalekartanishq0708@gmail.com
                        </span>
                      </p>
                    </div>

                    {isGoogleCloudAdmin ? (
                      <button
                        type="button"
                        disabled={cloudLoading}
                        onClick={() => void loadCloudEvents()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#5BC0DE] bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 hover:bg-[#5BC0DE]/22 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            cloudLoading ? "animate-spin" : ""
                          }`}
                        />
                        Sync Cloud List
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onConnectGoogleAdmin}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:brightness-110 cursor-pointer"
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        Sign in with Google Admin to View Cloud DB
                      </button>
                    )}
                  </div>

                  {isGoogleCloudAdmin &&
                    (cloudLoading ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#94A8BE]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#5BC0DE]" />
                        Loading cloud events...
                      </div>
                    ) : cloudPlans.length === 0 ? (
                      <p className="p-4 rounded-2xl bg-[#0B132B]/60 border border-[#3A506B]/50 text-xs text-[#94A8BE] text-center">
                        No cloud event plans stored in Firestore yet.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {cloudPlans.map((p) => (
                          <li
                            key={p.id}
                            className="p-3 rounded-xl bg-[#0B132B]/78 border border-[#3A506B]/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">
                                🎉 {p.eventTitle}
                              </p>
                              <p className="text-[#94A8BE] font-mono tabular-nums mt-0.5">
                                {formatEventDate(p.input.eventDate)} ·{" "}
                                {formatCurrency(p.input.totalBudget, p.input.currency)} ·{" "}
                                {p.input.guestCount} guests
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenPlan(p);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold text-[#5BC0DE] bg-[#5BC0DE]/14 hover:bg-[#5BC0DE]/25 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Open
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${p.eventTitle}`}
                                onClick={() => void handleAdminDeleteCloudPlan(p)}
                                className="p-1.5 rounded-lg text-[#94A8BE] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ))}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
