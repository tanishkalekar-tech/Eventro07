import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Cloud,
  Database,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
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

export type AdminSubTab = "cloud" | "activity" | "security";

interface AdminPortalSectionProps {
  adminToken: string | null;
  adminEmail: string | null;
  onAdminAuthenticated: (token: string, email: string) => void;
  onAdminLogout: () => void;
  isGoogleCloudAdmin: boolean;
  onConnectGoogleAdmin: () => void;
  onOpenPlanInUserWorkspace: (plan: FinalEventPlan) => void;
  onPlanDeleted?: (planId: string) => void;
  onSwitchToUser: () => void;
  onNotify: (msg: string) => void;
  activeSubTab: AdminSubTab;
  onSubTabChange: (tab: AdminSubTab) => void;
}

function formatUptime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

const SECURITY_CONTROLS = [
  {
    title: "Salted scrypt + Timing-Safe Verification",
    detail:
      "Admin credentials are never stored in plaintext and are checked with constant-time cryptographic comparison.",
    status: "Enforced",
  },
  {
    title: "In-Memory HMAC-SHA256 Bearer Sessions",
    detail:
      "Signed 4-hour tokens remain strictly in React memory with instant server-side revocation on sign-out.",
    status: "Enforced",
  },
  {
    title: "Brute-Force Login Throttle",
    detail:
      "Admin login and first-run setup endpoints remain locked to 10 attempts per 15-minute window per IP.",
    status: "Enforced",
  },
  {
    title: "Firestore Verified-Admin RBAC & Default-Deny",
    detail:
      "Cross-user event access requires verified admin credentials; standard users can only read and modify their own documents.",
    status: "Enforced",
  },
  {
    title: "Hardened HTTP Security Headers",
    detail:
      "X-Powered-By disabled with nosniff, strict referrer policy, and camera/microphone/geolocation permissions locked.",
    status: "Enforced",
  },
] as const;

const UNLOCKED_CAPABILITIES = [
  "Unlimited AI event plan generations & live refinements (no request throttling)",
  "Unlimited budget ceilings, guest headcounts, and party +1 sizes",
  "Unlimited local & cloud saved plans, schedule slots, budget items, guests, and vendors",
  "Unlimited custom event types, priority tags, venue notes, and refinement instructions",
] as const;

export function AdminPortalSection({
  adminToken,
  adminEmail,
  onAdminAuthenticated,
  onAdminLogout,
  isGoogleCloudAdmin,
  onConnectGoogleAdmin,
  onOpenPlanInUserWorkspace,
  onPlanDeleted,
  onSwitchToUser,
  onNotify,
  activeSubTab,
  onSubTabChange,
}: AdminPortalSectionProps) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [email, setEmail] = useState("kalekartanishq0708@gmail.com");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [clearingActivity, setClearingActivity] = useState(false);

  const [cloudPlans, setCloudPlans] = useState<FinalEventPlan[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSearch, setCloudSearch] = useState("");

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
      onNotify("Could not fetch cloud events right now");
    } finally {
      setCloudLoading(false);
    }
  }, [isGoogleCloudAdmin, onNotify]);

  useEffect(() => {
    setAuthError(null);
    void loadStatus();
    if (adminToken) {
      void loadOverview(adminToken);
    }
    if (isGoogleCloudAdmin) {
      void loadCloudEvents();
    }
  }, [adminToken, isGoogleCloudAdmin, loadStatus, loadOverview, loadCloudEvents]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAuthError(null);
    setSubmitting(true);

    const endpoint = status?.needsSetup
      ? "/api/admin/setup"
      : "/api/admin/login";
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
          ? "🔐 Admin password claimed & unlocked!"
          : "🛡️ Welcome to Eventro Admin Portal!"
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
    onNotify("👋 Signed out of Admin Portal");
  };

  const handleClearActivity = async () => {
    if (!adminToken || clearingActivity) return;
    setClearingActivity(true);
    try {
      const res = await fetch("/api/admin/clear-activity", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        onNotify("🧹 Cleared server activity feed");
        await loadOverview(adminToken);
      }
    } finally {
      setClearingActivity(false);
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

  const filteredCloudPlans = useMemo(() => {
    const q = cloudSearch.trim().toLowerCase();
    if (!q) return cloudPlans;
    return cloudPlans.filter((p) => {
      const hay =
        `${p.eventTitle} ${p.input.eventType} ${p.input.eventDate} ${p.ownerId || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [cloudPlans, cloudSearch]);

  const totalCloudGuests = useMemo(
    () => cloudPlans.reduce((sum, p) => sum + (p.input?.guestCount || 0), 0),
    [cloudPlans]
  );

  const hasAdminAccess = Boolean(adminToken || isGoogleCloudAdmin);

  return (
    <section
      id="admin-portal"
      aria-label="Eventro Admin Portal"
      className="py-8 sm:py-10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Portal Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#3A506B]/60">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#F4D6B0]">
              Admin Portal · Operations, Cloud Registry & Security
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              🛡️ Eventro Admin Control Center
            </h1>
            <p className="text-sm text-[#B4C5D8] max-w-2xl">
              {hasAdminAccess
                ? `Authenticated as ${adminEmail || "kalekartanishq0708@gmail.com"} — full oversight of cloud events, live AI activity, and active security boundaries.`
                : "Dedicated administration workspace separated from the user event planner. Sign in with verified admin credentials to inspect cloud records and server activity."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchToUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-[#1C2541] border border-[#3A506B] hover:border-[#5BC0DE]/60 hover:bg-[#3A506B]/55 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#5BC0DE]" />
              Back to User Planner
            </button>

            {adminToken && (
              <>
                <button
                  type="button"
                  disabled={overviewLoading}
                  onClick={() => void loadOverview(adminToken)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#5BC0DE] bg-[#5BC0DE]/14 border border-[#5BC0DE]/40 hover:bg-[#5BC0DE]/24 transition-colors whitespace-nowrap cursor-pointer"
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
                  onClick={() => void handleLogoutClick()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>

        {/* Auth Gate when Server Admin Token is not active */}
        {!adminToken && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Security & Unrestricted Capacity Summary */}
            <div className="lg:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#D97706]/20 border border-[#D97706]/45 flex items-center justify-center">
                    <Lock className="w-5 h-5 text-[#F4D6B0]" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">
                      Protected Admin Boundary
                    </h2>
                    <p className="text-xs text-[#B4C5D8]">
                      Security rules stay locked while user planning is unrestricted
                    </p>
                  </div>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-200">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#5BC0DE] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Dedicated Admin Auth:</strong>{" "}
                      scrypt salted password verification, timing-safe checks, and 4-hour HMAC Bearer sessions.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#5BC0DE] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Brute-Force Guard:</strong>{" "}
                      Login and setup endpoints enforce strict IP lockout windows.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Unlock className="w-4 h-4 text-[#F4D6B0] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">No Artificial Caps:</strong>{" "}
                      User planning rate limits, budget ceilings, guest caps, and storage limits are fully unlocked.
                    </span>
                  </li>
                </ul>
              </div>

              {!isGoogleCloudAdmin ? (
                <div className="pt-4 border-t border-[#3A506B]/60 space-y-2.5">
                  <p className="text-xs text-[#B4C5D8]">
                    Want direct Firestore Cloud DB access? Verify your Google admin account too.
                  </p>
                  <button
                    type="button"
                    onClick={onConnectGoogleAdmin}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:brightness-110 transition-all cursor-pointer"
                  >
                    <Cloud className="w-4 h-4" />
                    Verify Google Cloud Admin
                  </button>
                </div>
              ) : (
                <div className="pt-4 border-t border-[#3A506B]/60 text-xs text-[#5BC0DE] font-medium flex items-center gap-2">
                  <Cloud className="w-4 h-4 shrink-0" />
                  Google Cloud Admin verified — Cloud Registry unlocked below.
                </div>
              )}
            </div>

            {/* Right: Admin Login / Claim Form */}
            <div className="lg:col-span-7 glass-card rounded-3xl p-6 sm:p-8 flex flex-col justify-center">
              <form onSubmit={handleAuthSubmit} className="space-y-5">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {status?.needsSetup
                      ? "🔐 First-Run Admin Password Setup"
                      : "🔑 Admin Credentials Sign-In"}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#B4C5D8] mt-1">
                    {status?.needsSetup
                      ? `Claim and lock the server admin password for ${status.adminEmail} (or set ADMIN_PASSWORD in Settings > Secrets).`
                      : "Sign in with your verified admin email and password to unlock live server metrics and activity logs."}
                  </p>
                </div>

                {statusLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#B4C5D8]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#5BC0DE]" />
                    Checking server security status...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="portal-admin-email"
                          className="block text-xs font-semibold text-slate-200"
                        >
                          📧 Admin Email
                        </label>
                        <input
                          id="portal-admin-email"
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
                          htmlFor="portal-admin-password"
                          className="block text-xs font-semibold text-slate-200"
                        >
                          🔒{" "}
                          {status?.needsSetup
                            ? "Set Admin Password"
                            : "Admin Password"}
                        </label>
                        <input
                          id="portal-admin-password"
                          type="password"
                          required
                          minLength={6}
                          maxLength={128}
                          autoComplete={
                            status?.needsSetup
                              ? "new-password"
                              : "current-password"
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
                        className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200"
                      >
                        ⚠️ {authError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-[#D97706]/25"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <KeyRound className="w-4 h-4" />
                        )}
                        {status?.needsSetup
                          ? "Claim & Unlock Admin Portal"
                          : "Unlock Admin Portal"}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          </div>
        )}

        {/* Authenticated Admin Operations Dashboard */}
        {hasAdminAccess && (
          <div className="space-y-6">
            {/* 4-Card Admin KPI Row */}
            <div
              id="admin-overview"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            >
              <div className="glass-card rounded-2xl p-4 sm:p-5">
                <p className="text-xs text-[#B4C5D8]">🚀 Plans Built (Session)</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1">
                  {overview ? overview.totalPlansGenerated : "—"}
                </p>
                <p className="text-xs text-[#5BC0DE] mt-1">
                  {overview
                    ? `${overview.totalRefinementsRun} live refinements`
                    : "Sign in above for server metrics"}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-4 sm:p-5">
                <p className="text-xs text-[#B4C5D8]">☁️ Cloud Events Stored</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-[#5BC0DE] mt-1">
                  {isGoogleCloudAdmin ? cloudPlans.length : "—"}
                </p>
                <p className="text-xs text-[#B4C5D8] mt-1 tabular-nums">
                  {isGoogleCloudAdmin
                    ? `${totalCloudGuests.toLocaleString("en-US")} total planned guests`
                    : "Verify Google Admin to view"}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-4 sm:p-5">
                <p className="text-xs text-[#B4C5D8]">⏱️ Server Uptime</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-[#F4D6B0] mt-1">
                  {overview ? formatUptime(overview.uptimeSeconds) : "—"}
                </p>
                <p className="text-xs text-[#B4C5D8] mt-1">
                  {overview
                    ? overview.geminiConfigured
                      ? "Gemini AI Connected"
                      : "Gemini API Key Missing"
                    : "In-memory Bearer session"}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-4 sm:p-5">
                <p className="text-xs text-[#B4C5D8]">🛡️ Security Posture</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-[#F59E0B] mt-1">
                  5 / 5 Active
                </p>
                <p className="text-xs text-[#F4D6B0] mt-1">
                  User planning limits unlocked
                </p>
              </div>
            </div>

            {/* Segmented Admin Sub-Navigation + Panel Container */}
            <div className="glass-card rounded-3xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#3A506B]/60 bg-[#0B132B]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Admin sections"
                  className="flex flex-wrap gap-1.5"
                >
                  {(
                    [
                      {
                        id: "cloud",
                        label: "☁️ Cloud Events Registry",
                        icon: Database,
                        count: isGoogleCloudAdmin ? cloudPlans.length : null,
                      },
                      {
                        id: "activity",
                        label: "📊 Live Server Activity",
                        icon: Activity,
                        count: overview ? overview.recentActivity.length : null,
                      },
                      {
                        id: "security",
                        label: "🔒 Security & Capacity",
                        icon: ShieldCheck,
                        count: SECURITY_CONTROLS.length,
                      },
                    ] as const
                  ).map((tab) => {
                    const selected = activeSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onSubTabChange(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                          selected
                            ? "bg-[#D97706] text-[#0B132B] font-bold shadow-md shadow-[#D97706]/30"
                            : "text-slate-300 hover:bg-[#3A506B]/45 hover:text-white"
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              selected
                                ? "text-[#0B132B]/80 font-bold"
                                : "text-slate-400"
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  {activeSubTab === "cloud" && isGoogleCloudAdmin && (
                    <button
                      type="button"
                      disabled={cloudLoading}
                      onClick={() => void loadCloudEvents()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#5BC0DE] bg-[#5BC0DE]/14 border border-[#5BC0DE]/35 hover:bg-[#5BC0DE]/24 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          cloudLoading ? "animate-spin" : ""
                        }`}
                      />
                      Sync Cloud DB
                    </button>
                  )}

                  {activeSubTab === "activity" && adminToken && (
                    <button
                      type="button"
                      disabled={clearingActivity}
                      onClick={() => void handleClearActivity()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#F4D6B0] bg-[#D97706]/18 border border-[#D97706]/45 hover:bg-[#D97706]/28 cursor-pointer"
                    >
                      🧹 Clear Activity Log
                    </button>
                  )}
                </div>
              </div>

              {/* TAB 1: Cloud Events Registry */}
              {activeSubTab === "cloud" && (
                <div id="admin-cloud" className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-white">
                        All Cloud Firestore Events
                      </h2>
                      <p className="text-xs sm:text-sm text-[#B4C5D8]">
                        Inspect, open inside the User Planner, or remove any stored event blueprint across your database.
                      </p>
                    </div>

                    {isGoogleCloudAdmin && (
                      <div className="relative w-full sm:w-72">
                        <Search className="w-4 h-4 text-[#B4C5D8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={cloudSearch}
                          onChange={(e) => setCloudSearch(e.target.value)}
                          placeholder="Search by title, type, date..."
                          className="w-full h-10 pl-9 pr-3 text-xs glass-input rounded-xl placeholder:text-[#7F95B0]"
                        />
                      </div>
                    )}
                  </div>

                  {!isGoogleCloudAdmin ? (
                    <div className="p-8 rounded-2xl bg-[#0B132B]/65 border border-[#3A506B]/60 text-center space-y-3">
                      <p className="text-sm font-semibold text-white">
                        Google Admin Verification Required for Firestore DB
                      </p>
                      <p className="text-xs text-[#B4C5D8] max-w-md mx-auto">
                        Firestore enforces verified Google email RBAC for{" "}
                        <span className="font-mono text-[#F4D6B0]">
                          kalekartanishq0708@gmail.com
                        </span>
                        . Sign in with Google to inspect and manage all cloud events.
                      </p>
                      <button
                        type="button"
                        onClick={onConnectGoogleAdmin}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:brightness-110 transition-all cursor-pointer"
                      >
                        <Cloud className="w-4 h-4" />
                        Sign in with Google Admin
                      </button>
                    </div>
                  ) : cloudLoading ? (
                    <div className="space-y-2.5">
                      {[1, 2, 3].map((row) => (
                        <div
                          key={row}
                          className="h-16 rounded-2xl bg-[#0B132B]/70 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredCloudPlans.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#0B132B]/60 border border-[#3A506B]/50 text-center space-y-1">
                      <p className="text-sm font-semibold text-slate-200">
                        {cloudPlans.length === 0
                          ? "No cloud event plans stored yet"
                          : "No events match your search"}
                      </p>
                      <p className="text-xs text-[#B4C5D8]">
                        Plans created while signed in with Google automatically appear here.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredCloudPlans.map((p) => (
                        <li
                          key={p.id}
                          className="p-4 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60 hover:border-[#5BC0DE]/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-bold text-white truncate">
                              🎉 {p.eventTitle}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#B4C5D8] font-mono tabular-nums">
                              <span>{p.input.eventType}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatEventDate(p.input.eventDate)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#5BC0DE]">
                                {formatCurrency(
                                  p.input.totalBudget,
                                  p.input.currency
                                )}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {p.input.guestCount.toLocaleString("en-US")} guests
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => onOpenPlanInUserWorkspace(p)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#5BC0DE] bg-[#5BC0DE]/14 border border-[#5BC0DE]/35 hover:bg-[#5BC0DE]/25 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open in User Planner
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${p.eventTitle}`}
                              onClick={() => void handleAdminDeleteCloudPlan(p)}
                              className="p-2 rounded-xl text-[#B4C5D8] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 2: Live Server Activity */}
              {activeSubTab === "activity" && (
                <div id="admin-activity" className="p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white">
                      Recent Server Activity Feed
                    </h2>
                    <p className="text-xs sm:text-sm text-[#B4C5D8]">
                      Real-time record of plans generated and refined on this server instance (up to 200 latest operations).
                    </p>
                  </div>

                  {!adminToken ? (
                    <div className="p-6 rounded-2xl bg-[#0B132B]/60 border border-[#3A506B]/55 text-xs text-[#B4C5D8] text-center">
                      Sign in with your Admin Email & Password above to view live server activity logs.
                    </div>
                  ) : !overview || overview.recentActivity.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#0B132B]/60 border border-[#3A506B]/55 text-center space-y-1">
                      <p className="text-sm font-semibold text-slate-200">
                        No server activity logged yet
                      </p>
                      <p className="text-xs text-[#B4C5D8]">
                        Every AI plan generation and refinement will appear here immediately.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                      {overview.recentActivity.map((act) => (
                        <li
                          key={act.id}
                          className="px-4 py-3 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/55 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span>
                              {act.action === "plan_generated" ? "🚀" : "✨"}
                            </span>
                            <span className="font-semibold text-white">
                              {act.eventType}
                            </span>
                            <span className="text-[#7F95B0]">·</span>
                            <span className="text-[#F4D6B0]">
                              {act.action === "plan_generated"
                                ? "Plan Generated"
                                : "AI Refinement"}
                            </span>
                            <span className="text-[#7F95B0]">·</span>
                            <span className="font-mono tabular-nums text-[#5BC0DE]">
                              {formatCurrency(act.budget, act.currency)}
                            </span>
                            <span className="text-[#7F95B0]">·</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {act.guestCount.toLocaleString("en-US")} guests
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#B4C5D8] tabular-nums">
                            {new Date(act.timestamp).toLocaleTimeString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 3: Security & Capacity Overview */}
              {activeSubTab === "security" && (
                <div
                  id="admin-security"
                  className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6"
                >
                  <div className="space-y-3">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#5BC0DE]" />
                      Active Security Protections (Strictly Enforced)
                    </h2>
                    <ul className="space-y-2.5">
                      {SECURITY_CONTROLS.map((ctrl) => (
                        <li
                          key={ctrl.title}
                          className="p-3.5 rounded-2xl bg-[#0B132B]/78 border border-[#3A506B]/60 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold text-white">
                              {ctrl.title}
                            </span>
                            <span className="text-[11px] font-semibold text-[#5BC0DE]">
                              ✅ {ctrl.status}
                            </span>
                          </div>
                          <p className="text-xs text-[#B4C5D8] leading-relaxed">
                            {ctrl.detail}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Unlock className="w-4 h-4 text-[#F4D6B0]" />
                      Unrestricted User & Operational Capacity
                    </h2>
                    <div className="p-4 rounded-2xl bg-[#0B132B]/78 border border-[#D97706]/40 space-y-3">
                      <p className="text-xs text-[#B4C5D8] leading-relaxed">
                        All non-security artificial ceilings have been lifted across the frontend, Express API, and Firestore validation layer:
                      </p>
                      <ul className="space-y-2.5">
                        {UNLOCKED_CAPABILITIES.map((cap) => (
                          <li
                            key={cap}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-100"
                          >
                            <span className="text-[#F4D6B0] shrink-0">⚡</span>
                            <span>{cap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
