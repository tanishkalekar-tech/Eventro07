import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { BuddyHuddleFeed } from "./components/BuddyHuddleFeed";
import { Header, type PortalSection } from "./components/Header";
import { HeroInputStudio } from "./components/HeroInputStudio";
import {
  ResultsDashboard,
  type ResultTabId,
} from "./components/ResultsDashboard";
import type { AdminSubTab } from "./components/AdminPortalSection";
import { createInstantDemoBundle } from "./utils/demoBlueprint";
import { auth, googleProvider } from "./lib/firebase";
import {
  addGuestToCloud,
  addVendorToCloud,
  createEventInCloud,
  deleteEventFromCloud,
  deleteGuestFromCloud,
  deleteVendorFromCloud,
  fetchEventGuests,
  fetchEventVendors,
  fetchUserEvents,
  sanitizeDocId,
  toggleGuestCheckInInCloud,
  updateEventBudgetInCloud,
  updateEventChecklistInCloud,
  updateEventRefinementInCloud,
  updateEventScheduleInCloud,
  updateGuestRsvpInCloud,
  updateVendorDetailsInCloud,
  updateVendorStatusInCloud,
} from "./lib/firestoreService";
import type {
  AuditFinding,
  BudgetCategory,
  ChecklistItem,
  EventInput,
  FinalEventPlan,
  GuestRecord,
  GuestRsvpStatus,
  HuddleMessage,
  MastermindBrief,
  PipelineStage,
  PlanRefinementResult,
  ScheduleSlot,
  VendorRecord,
  VendorStatus,
} from "./types/eventPlan";
import {
  getDefaultFutureDate,
  loadSavedPlans,
  savePlansToStorage,
} from "./utils/formatters";

const AdminPortalSection = lazy(() =>
  import("./components/AdminPortalSection").then((m) => ({
    default: m.AdminPortalSection,
  }))
);
const ExportSharePanel = lazy(() =>
  import("./components/ExportSharePanel").then((m) => ({
    default: m.ExportSharePanel,
  }))
);

function loadLocalSubcollection<T>(prefix: string, eventId: string): T[] {
  try {
    const raw = window.localStorage.getItem(`${prefix}_${eventId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function saveLocalSubcollection<T>(
  prefix: string,
  eventId: string,
  items: T[]
): void {
  try {
    window.localStorage.setItem(`${prefix}_${eventId}`, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncingPlan, setSyncingPlan] = useState(false);

  // Dedicated portal switcher ("user" planner vs "admin" operations section)
  const [activePortal, setActivePortal] = useState<PortalSection>("user");
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>("cloud");

  // Admin session held strictly in React memory (never persisted to localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [savedPlans, setSavedPlans] = useState<FinalEventPlan[]>(() =>
    loadSavedPlans()
  );
  const [activePlan, setActivePlan] = useState<FinalEventPlan | null>(
    () => loadSavedPlans()[0] ?? null
  );
  const [activeTab, setActiveTab] = useState<ResultTabId>("schedule");
  const [originalBudgetMap, setOriginalBudgetMap] = useState<
    Record<string, BudgetCategory[]>
  >({});

  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [guestsLoading, setGuestsLoading] = useState(false);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [isRefining, setIsRefining] = useState(false);

  const [input, setInput] = useState<EventInput>(() => {
    const first = loadSavedPlans()[0];
    if (first) return first.input;
    return {
      eventType: "College Fest",
      eventDate: getDefaultFutureDate(14),
      totalBudget: 80000,
      guestCount: 350,
      currency: "INR",
      priorities: ["Zero Overspend", "High Engagement"],
      notes:
        "Campus auditorium + courtyard stalls, stage AV, student battles, and refreshments.",
    };
  });

  const [stage, setStage] = useState<PipelineStage>(() =>
    loadSavedPlans()[0] ? "complete" : "idle"
  );
  const [huddleLog, setHuddleLog] = useState<HuddleMessage[]>(
    () => loadSavedPlans()[0]?.huddleLog ?? []
  );
  const [brief, setBrief] = useState<MastermindBrief | null>(() => {
    const first = loadSavedPlans()[0];
    if (!first) return null;
    return {
      eventTitle: first.eventTitle,
      strategySummary: first.strategySummary,
      perGuestBudget: Math.round(
        first.input.totalBudget / Math.max(1, first.input.guestCount)
      ),
      milestones: first.milestones,
      handoffMessage: "",
    };
  });
  const [findings, setFindings] = useState<AuditFinding[]>(
    () => loadSavedPlans()[0]?.findings ?? []
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const runStartRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const budgetSyncTimerRef = useRef<number | null>(null);
  const eventTypeSelectRef = useRef<HTMLSelectElement | null>(null);
  const activePlanIdRef = useRef<string | null>(activePlan?.id ?? null);
  const userRef = useRef<User | null>(user);

  const isPipelineRunning =
    stage === "mastermind" ||
    stage === "workhorse_draft" ||
    stage === "devils_advocate" ||
    stage === "workhorse_revision";

  useEffect(() => {
    if (!isPipelineRunning || runStartRef.current === null) return;
    const id = window.setInterval(() => {
      if (runStartRef.current !== null) {
        setElapsedSeconds((performance.now() - runStartRef.current) / 1000);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isPipelineRunning]);

  useEffect(() => {
    activePlanIdRef.current = activePlan?.id ?? null;
  }, [activePlan?.id]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  const persistPlanLocally = useCallback((updated: FinalEventPlan) => {
    setActivePlan(updated);
    setSavedPlans((prev) => {
      const idx = prev.findIndex((p) => p.id === updated.id);
      const next =
        idx >= 0
          ? prev.map((p) => (p.id === updated.id ? updated : p))
          : [updated, ...prev];
      savePlansToStorage(next);
      return next;
    });
  }, []);

  const selectPlanIntoWorkspace = useCallback((plan: FinalEventPlan) => {
    setActivePlan(plan);
    setInput(plan.input);
    setStage("complete");
    setHuddleLog(plan.huddleLog);
    setFindings(plan.findings);
    setBrief({
      eventTitle: plan.eventTitle,
      strategySummary: plan.strategySummary,
      perGuestBudget: Math.round(
        plan.input.totalBudget / Math.max(1, plan.input.guestCount)
      ),
      milestones: plan.milestones,
      handoffMessage: "",
    });
    setErrorMessage(null);
  }, []);

  // ── FIREBASE AUTH SUBSCRIPTION & CLOUD PLAN HYDRATION ──────────────────────
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        const locals = loadSavedPlans().map((p) => ({
          ...p,
          syncedToCloud: false,
        }));
        setSavedPlans(locals);
        setActivePlan((prev) =>
          prev ? { ...prev, syncedToCloud: false } : null
        );
        return;
      }

      try {
        const cloudPlans = await fetchUserEvents(fbUser.uid);
        const localPlans = loadSavedPlans();
        const cloudIds = new Set(cloudPlans.map((p) => p.id));
        const localUnsynced = localPlans
          .filter((p) => !cloudIds.has(p.id))
          .map((p) => ({ ...p, syncedToCloud: false }));

        const merged = [...cloudPlans, ...localUnsynced];
        setSavedPlans(merged);
        savePlansToStorage(merged);

        const currentId = activePlanIdRef.current;
        if (currentId) {
          const updatedMatch = merged.find((p) => p.id === currentId);
          if (updatedMatch) {
            setActivePlan(updatedMatch);
          }
        } else if (merged.length > 0) {
          selectPlanIntoWorkspace(merged[0]);
        }
      } catch (err) {
        console.error("Failed to fetch cloud plans:", err);
        notify("Signed in — could not refresh cloud plans yet");
      }
    });

    return () => unsubscribe();
  }, [notify, selectPlanIntoWorkspace]);

  // ── LOAD GUESTS & VENDORS FOR ACTIVE EVENT ─────────────────────────────────
  useEffect(() => {
    const eventId = activePlan?.id;
    const isCloud = Boolean(user && activePlan?.syncedToCloud);

    if (!eventId) {
      setGuests([]);
      setVendors([]);
      return;
    }

    if (!isCloud || !user) {
      setGuests(loadLocalSubcollection<GuestRecord>("triobuddy_guests", eventId));
      setVendors(
        loadLocalSubcollection<VendorRecord>("triobuddy_vendors", eventId)
      );
      setGuestsLoading(false);
      setVendorsLoading(false);
      return;
    }

    let cancelled = false;
    setGuestsLoading(true);
    setVendorsLoading(true);

    const ownerUid = activePlan?.ownerId || user.uid;
    Promise.all([
      fetchEventGuests(ownerUid, eventId),
      fetchEventVendors(ownerUid, eventId),
    ])
      .then(([cloudGuests, cloudVendors]) => {
        if (cancelled) return;
        setGuests(cloudGuests);
        setVendors(cloudVendors);
      })
      .catch((err) => {
        console.error("Failed to load event subcollections:", err);
      })
      .finally(() => {
        if (!cancelled) {
          setGuestsLoading(false);
          setVendorsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activePlan?.id, activePlan?.ownerId, activePlan?.syncedToCloud, user]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (budgetSyncTimerRef.current) {
        window.clearTimeout(budgetSyncTimerRef.current);
      }
    };
  }, []);

  // ── AUTH ACTIONS ───────────────────────────────────────────────────────────
  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      notify(
        `Signed in as ${cred.user.displayName || cred.user.email || "Google user"}`
      );
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        notify("Could not sign in with Google. Please allow popups and try again.");
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signOut(auth);
      notify("Signed out of cloud workspace");
    } catch {
      notify("Could not sign out right now");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncActivePlan = async () => {
    if (!user || !activePlan || activePlan.syncedToCloud || syncingPlan) return;
    setSyncingPlan(true);
    try {
      const synced = await createEventInCloud(user.uid, activePlan);
      // Upload any locally created guests & vendors attached to this plan
      const localGuests = loadLocalSubcollection<GuestRecord>(
        "triobuddy_guests",
        activePlan.id
      );
      const localVendors = loadLocalSubcollection<VendorRecord>(
        "triobuddy_vendors",
        activePlan.id
      );
      await Promise.all([
        ...localGuests.map((g) => addGuestToCloud(user.uid, synced.id, g)),
        ...localVendors.map((v) => addVendorToCloud(user.uid, synced.id, v)),
      ]);
      const previousId = activePlan.id;
      setActivePlan(synced);
      setSavedPlans((prev) => {
        const filtered = prev.filter(
          (p) => p.id !== previousId && p.id !== synced.id
        );
        const next = [synced, ...filtered];
        savePlansToStorage(next);
        return next;
      });
      notify("Saved event plan, guests & vendors to cloud");
    } catch (err) {
      console.error("Failed to sync active plan:", err);
      notify("Could not sync plan to cloud");
    } finally {
      setSyncingPlan(false);
    }
  };

  // ── PLAN GENERATION (SSE) ──────────────────────────────────────────────────
  const handleAbort = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    runStartRef.current = null;
    setElapsedSeconds(null);
    if (activePlan) {
      setStage("complete");
      setHuddleLog(activePlan.huddleLog);
      setFindings(activePlan.findings);
      setBrief({
        eventTitle: activePlan.eventTitle,
        strategySummary: activePlan.strategySummary,
        perGuestBudget: Math.round(
          activePlan.input.totalBudget / Math.max(1, activePlan.input.guestCount)
        ),
        milestones: activePlan.milestones,
        handoffMessage: "",
      });
    } else {
      setStage("idle");
    }
    notify("Stopped agent run");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!input.eventType.trim()) {
      setErrorMessage("Please enter an event type.");
      return;
    }
    if (!input.eventDate) {
      setErrorMessage("Please select an event date.");
      return;
    }
    if (input.totalBudget < 1) {
      setErrorMessage("Total budget must be at least 1.");
      return;
    }
    if (input.guestCount < 1) {
      setErrorMessage("Please enter at least 1 guest.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    runStartRef.current = performance.now();
    setElapsedSeconds(0);
    setStage("mastermind");
    setHuddleLog([]);
    setBrief(null);
    setFindings([]);

    document.getElementById("huddle")?.scrollIntoView({ behavior: "smooth" });

    try {
      const response = await fetch("/api/plan/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errText =
          "Could not start the Eventro workflow. Please try again.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) errText = payload.error;
        } catch {
          // ignore
        }
        setErrorMessage(errText);
        setStage("error");
        return;
      }

      if (!response.body) {
        setErrorMessage("Live streaming is unavailable in this browser.");
        setStage("error");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const dataLine = frame
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;

          const jsonStr = dataLine.slice(6).trim();
          if (!jsonStr) continue;

          let parsed: { type: string; data: unknown };
          try {
            parsed = JSON.parse(jsonStr) as { type: string; data: unknown };
          } catch {
            continue;
          }

          if (parsed.type === "stage") {
            setStage(parsed.data as PipelineStage);
          } else if (parsed.type === "huddle") {
            const msg = parsed.data as HuddleMessage;
            setHuddleLog((prev) => [...prev, msg]);
          } else if (parsed.type === "mastermind") {
            setBrief(parsed.data as MastermindBrief);
          } else if (parsed.type === "audit") {
            setFindings(parsed.data as AuditFinding[]);
          } else if (parsed.type === "final") {
            const finalPlan = parsed.data as FinalEventPlan;
            setFindings(finalPlan.findings);
            setHuddleLog(finalPlan.huddleLog);
            setOriginalBudgetMap((prev) => ({
              ...prev,
              [finalPlan.id]: structuredClone(finalPlan.budget),
            }));
            persistPlanLocally(finalPlan);
            setActiveTab("schedule");

            const durationSec =
              runStartRef.current !== null
                ? (performance.now() - runStartRef.current) / 1000
                : null;
            if (durationSec !== null) {
              setElapsedSeconds(durationSec);
            }
            const speedTag =
              durationSec !== null ? ` in ${durationSec.toFixed(1)}s` : "";

            const currentUser = userRef.current;
            if (currentUser) {
              createEventInCloud(currentUser.uid, finalPlan)
                .then((synced) => {
                  persistPlanLocally(synced);
                  notify(`⚡ Plan verified${speedTag} & saved to cloud`);
                })
                .catch((err) => {
                  console.error("Auto cloud save failed:", err);
                  notify(`⚡ Plan verified${speedTag} & saved locally`);
                });
            } else {
              notify(`⚡ Eventro verified your event plan${speedTag}`);
            }
          } else if (parsed.type === "error") {
            const errObj = parsed.data as { message?: string };
            setErrorMessage(
              errObj.message ||
                "An unexpected error occurred while building the event plan."
            );
            setStage("error");
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMessage(
        "Connection interrupted while reaching Eventro. Please try again."
      );
      setStage("error");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  // ── AI PLAN REFINER ────────────────────────────────────────────────────────
  const handleRefinePlan = async (instruction: string): Promise<boolean> => {
    if (!activePlan || isRefining) return false;
    setIsRefining(true);
    try {
      const response = await fetch("/api/plan/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction,
          plan: activePlan,
        }),
      });

      const data = (await response.json()) as PlanRefinementResult & {
        error?: string;
      };
      if (!response.ok) {
        notify(data.error || "Could not refine plan right now");
        return false;
      }

      const nextFindings = [data.newFinding, ...activePlan.findings];
      const nextHuddleLog = [
        ...activePlan.huddleLog,
        ...data.huddleMessages,
      ];

      const updatedPlan: FinalEventPlan = {
        ...activePlan,
        eventTitle: data.eventTitle,
        strategySummary: data.strategySummary,
        schedule: data.schedule,
        budget: data.budget,
        checklist: data.checklist,
        findings: nextFindings,
        huddleLog: nextHuddleLog,
        updatedAt: new Date().toISOString(),
      };

      setOriginalBudgetMap((prev) => ({
        ...prev,
        [updatedPlan.id]: structuredClone(updatedPlan.budget),
      }));
      setFindings(nextFindings);
      setHuddleLog(nextHuddleLog);
      setBrief((prev) =>
        prev
          ? {
              ...prev,
              eventTitle: updatedPlan.eventTitle,
              strategySummary: updatedPlan.strategySummary,
            }
          : prev
      );
      persistPlanLocally(updatedPlan);

      if (user && activePlan.syncedToCloud) {
        await updateEventRefinementInCloud(updatedPlan.id, {
          eventTitle: updatedPlan.eventTitle,
          strategySummary: updatedPlan.strategySummary,
          schedule: updatedPlan.schedule,
          budget: updatedPlan.budget,
          checklist: updatedPlan.checklist,
          findings: updatedPlan.findings,
          huddleLog: updatedPlan.huddleLog,
        });
      }

      notify(data.changeSummary || "Eventro refined and re-verified your plan");
      return true;
    } catch (err) {
      console.error("Plan refinement error:", err);
      notify("Connection interrupted while refining plan");
      return false;
    } finally {
      setIsRefining(false);
    }
  };

  // ── PLAN SELECTION & MUTATIONS ─────────────────────────────────────────────
  const handleSelectSavedPlan = (plan: FinalEventPlan) => {
    abortRef.current?.abort();
    selectPlanIntoWorkspace(plan);
    notify(`Switched to ${plan.eventTitle}`);
  };

  const removePlanFromWorkspace = useCallback(
    (planId: string) => {
      try {
        window.localStorage.removeItem(`triobuddy_guests_${planId}`);
        window.localStorage.removeItem(`triobuddy_vendors_${planId}`);
      } catch {
        // ignore storage errors
      }
      const next = savedPlans.filter((p) => p.id !== planId);
      setSavedPlans(next);
      savePlansToStorage(next);
      if (activePlan?.id === planId) {
        const fallback = next[0] ?? null;
        if (fallback) {
          selectPlanIntoWorkspace(fallback);
        } else {
          setActivePlan(null);
          setStage("idle");
          setHuddleLog([]);
          setFindings([]);
          setBrief(null);
          setGuests([]);
          setVendors([]);
        }
      }
    },
    [savedPlans, activePlan?.id, selectPlanIntoWorkspace]
  );

  const handleDeleteSavedPlan = (planId: string) => {
    const target = savedPlans.find((p) => p.id === planId);
    if (user && target?.syncedToCloud) {
      deleteEventFromCloud(planId).catch((err) => {
        console.error("Failed to delete cloud plan:", err);
      });
    }
    removePlanFromWorkspace(planId);
    notify("Removed event plan");
  };

  const handleAddSlot = (slot: Omit<ScheduleSlot, "id">) => {
    if (!activePlan) return;
    const newSlot: ScheduleSlot = {
      ...slot,
      id: `slot-custom-${Date.now()}`,
    };
    const nextSchedule = [...activePlan.schedule, newSlot].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
    persistPlanLocally({ ...activePlan, schedule: nextSchedule });
    if (user && activePlan.syncedToCloud) {
      updateEventScheduleInCloud(activePlan.id, nextSchedule).catch((err) =>
        console.error("Schedule cloud sync error:", err)
      );
    }
  };

  const handleDeleteSlot = (slotId: string) => {
    if (!activePlan) return;
    const nextSchedule = activePlan.schedule.filter((s) => s.id !== slotId);
    persistPlanLocally({ ...activePlan, schedule: nextSchedule });
    if (user && activePlan.syncedToCloud) {
      updateEventScheduleInCloud(activePlan.id, nextSchedule).catch((err) =>
        console.error("Schedule cloud sync error:", err)
      );
    }
  };

  const scheduleBudgetCloudSync = useCallback(
    (planId: string, syncedToCloud: boolean | undefined, nextBudget: BudgetCategory[]) => {
      if (!userRef.current || !syncedToCloud) return;
      if (budgetSyncTimerRef.current) {
        window.clearTimeout(budgetSyncTimerRef.current);
      }
      budgetSyncTimerRef.current = window.setTimeout(() => {
        updateEventBudgetInCloud(planId, nextBudget).catch((err) =>
          console.error("Budget cloud sync error:", err)
        );
      }, 1200);
    },
    []
  );

  const handleUpdateItemCost = (
    categoryId: string,
    itemId: string,
    newCost: number
  ) => {
    if (!activePlan) return;
    if (!originalBudgetMap[activePlan.id]) {
      setOriginalBudgetMap((prev) => ({
        ...prev,
        [activePlan.id]: structuredClone(activePlan.budget),
      }));
    }
    const nextBudget = activePlan.budget.map((cat) => {
      if (cat.id !== categoryId) return cat;
      const nextItems = cat.items.map((item) =>
        item.id === itemId ? { ...item, cost: newCost } : item
      );
      const allocated = nextItems.reduce((sum, it) => sum + it.cost, 0);
      return { ...cat, items: nextItems, allocated };
    });
    persistPlanLocally({ ...activePlan, budget: nextBudget });
    scheduleBudgetCloudSync(activePlan.id, activePlan.syncedToCloud, nextBudget);
  };

  const handleResetBudget = () => {
    if (!activePlan) return;
    const original = originalBudgetMap[activePlan.id];
    if (!original) return;
    const cloned = structuredClone(original);
    persistPlanLocally({ ...activePlan, budget: cloned });
    if (user && activePlan.syncedToCloud) {
      updateEventBudgetInCloud(activePlan.id, cloned).catch((err) =>
        console.error("Budget reset cloud sync error:", err)
      );
    }
  };

  const handleAutoFitBudget = () => {
    if (!activePlan) return;
    const cap = activePlan.input.totalBudget;
    const currentTotal = activePlan.budget.reduce(
      (sum, cat) => sum + cat.allocated,
      0
    );
    if (currentTotal <= cap || currentTotal <= 0) return;

    if (!originalBudgetMap[activePlan.id]) {
      setOriginalBudgetMap((prev) => ({
        ...prev,
        [activePlan.id]: structuredClone(activePlan.budget),
      }));
    }

    const scale = cap / currentTotal;
    const nextBudget = activePlan.budget.map((cat) => {
      const scaledItems = cat.items.map((item) => ({
        ...item,
        cost: Math.floor(item.cost * scale),
      }));
      return {
        ...cat,
        items: scaledItems,
        allocated: scaledItems.reduce((sum, it) => sum + it.cost, 0),
      };
    });

    persistPlanLocally({ ...activePlan, budget: nextBudget });
    scheduleBudgetCloudSync(activePlan.id, activePlan.syncedToCloud, nextBudget);
  };

  const handleLoadDemo = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    runStartRef.current = null;
    const { plan, guests: demoGuests, vendors: demoVendors } =
      createInstantDemoBundle();
    saveLocalSubcollection("triobuddy_guests", plan.id, demoGuests);
    saveLocalSubcollection("triobuddy_vendors", plan.id, demoVendors);
    setOriginalBudgetMap((prev) => ({
      ...prev,
      [plan.id]: structuredClone(plan.budget),
    }));
    persistPlanLocally(plan);
    selectPlanIntoWorkspace(plan);
    setGuests(demoGuests);
    setVendors(demoVendors);
    setActiveTab("schedule");
    setElapsedSeconds(6.8);
    notify("🎬 Loaded instant verified demo plan (with sample guests & vendors)");
    window.setTimeout(() => {
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleToggleChecklistItem = (id: string) => {
    if (!activePlan) return;
    const nextChecklist = activePlan.checklist.map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item
    );
    persistPlanLocally({ ...activePlan, checklist: nextChecklist });
    if (user && activePlan.syncedToCloud) {
      updateEventChecklistInCloud(activePlan.id, nextChecklist).catch((err) =>
        console.error("Checklist cloud sync error:", err)
      );
    }
  };

  const handleAddChecklistItem = (
    item: Omit<ChecklistItem, "id" | "completed">
  ) => {
    if (!activePlan) return;
    const nextChecklist: ChecklistItem[] = [
      ...activePlan.checklist,
      {
        ...item,
        id: `chk-custom-${Date.now()}`,
        completed: false,
      },
    ];
    persistPlanLocally({ ...activePlan, checklist: nextChecklist });
    if (user && activePlan.syncedToCloud) {
      updateEventChecklistInCloud(activePlan.id, nextChecklist).catch((err) =>
        console.error("Checklist cloud sync error:", err)
      );
    }
  };

  const handleDeleteChecklistItem = (id: string) => {
    if (!activePlan) return;
    const nextChecklist = activePlan.checklist.filter((item) => item.id !== id);
    persistPlanLocally({ ...activePlan, checklist: nextChecklist });
    if (user && activePlan.syncedToCloud) {
      updateEventChecklistInCloud(activePlan.id, nextChecklist).catch((err) =>
        console.error("Checklist cloud sync error:", err)
      );
    }
  };

  // ── GUESTS SUBCOLLECTION HANDLERS ──────────────────────────────────────────
  const handleAddGuest = async (
    draft: Omit<GuestRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => {
    if (!activePlan) return;
    const guestId = sanitizeDocId(`guest-${crypto.randomUUID()}`);
    if (user && activePlan.syncedToCloud) {
      const created = await addGuestToCloud(user.uid, activePlan.id, {
        ...draft,
        id: guestId,
      });
      setGuests((prev) => [created, ...prev]);
    } else {
      const localRecord: GuestRecord = {
        ...draft,
        id: guestId,
        eventId: activePlan.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setGuests((prev) => {
        const next = [localRecord, ...prev];
        saveLocalSubcollection("triobuddy_guests", activePlan.id, next);
        return next;
      });
    }
  };

  const handleUpdateGuestRsvp = async (
    guestId: string,
    status: GuestRsvpStatus
  ) => {
    if (!activePlan) return;
    setGuests((prev) => {
      const next = prev.map((g) =>
        g.id === guestId ? { ...g, rsvpStatus: status } : g
      );
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_guests", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      try {
        await updateGuestRsvpInCloud(activePlan.id, guestId, status);
      } catch (err) {
        console.error("Failed to sync guest RSVP:", err);
        notify("Could not sync guest RSVP to cloud");
      }
    }
  };

  const handleToggleGuestCheckIn = async (
    guestId: string,
    checkedIn: boolean
  ) => {
    if (!activePlan) return;
    setGuests((prev) => {
      const next = prev.map((g) =>
        g.id === guestId ? { ...g, checkedIn } : g
      );
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_guests", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      try {
        await toggleGuestCheckInInCloud(activePlan.id, guestId, checkedIn);
      } catch (err) {
        console.error("Failed to sync guest check-in:", err);
        notify("Could not sync guest check-in to cloud");
      }
    }
  };

  const handleDeleteGuest = async (guestId: string) => {
    if (!activePlan) return;
    setGuests((prev) => {
      const next = prev.filter((g) => g.id !== guestId);
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_guests", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      try {
        await deleteGuestFromCloud(activePlan.id, guestId);
      } catch (err) {
        console.error("Failed to delete guest in cloud:", err);
        notify("Could not delete guest from cloud");
      }
    }
  };

  // ── VENDORS SUBCOLLECTION HANDLERS ─────────────────────────────────────────
  const handleAddVendor = async (
    draft: Omit<VendorRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => {
    if (!activePlan) return;
    const vendorId = sanitizeDocId(`vendor-${crypto.randomUUID()}`);
    if (user && activePlan.syncedToCloud) {
      const created = await addVendorToCloud(user.uid, activePlan.id, {
        ...draft,
        id: vendorId,
      });
      setVendors((prev) => [created, ...prev]);
    } else {
      const localRecord: VendorRecord = {
        ...draft,
        id: vendorId,
        eventId: activePlan.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setVendors((prev) => {
        const next = [localRecord, ...prev];
        saveLocalSubcollection("triobuddy_vendors", activePlan.id, next);
        return next;
      });
    }
  };

  const handleUpdateVendorStatus = async (
    vendorId: string,
    status: VendorStatus
  ) => {
    if (!activePlan) return;
    setVendors((prev) => {
      const next = prev.map((v) =>
        v.id === vendorId ? { ...v, status } : v
      );
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_vendors", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      try {
        await updateVendorStatusInCloud(activePlan.id, vendorId, status);
      } catch (err) {
        console.error("Failed to sync vendor status:", err);
        notify("Could not sync vendor status to cloud");
      }
    }
  };

  const handleUpdateVendorDetails = async (
    vendorId: string,
    updates: {
      name: string;
      category: string;
      quotedCost: number;
      depositPaid: number;
      status: VendorStatus;
      contactNote: string;
    }
  ) => {
    if (!activePlan) return;
    setVendors((prev) => {
      const next = prev.map((v) =>
        v.id === vendorId ? { ...v, ...updates } : v
      );
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_vendors", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      await updateVendorDetailsInCloud(activePlan.id, vendorId, updates);
    }
  };

  const handleDeleteVendor = async (vendorId: string) => {
    if (!activePlan) return;
    setVendors((prev) => {
      const next = prev.filter((v) => v.id !== vendorId);
      if (!user || !activePlan.syncedToCloud) {
        saveLocalSubcollection("triobuddy_vendors", activePlan.id, next);
      }
      return next;
    });
    if (user && activePlan.syncedToCloud) {
      try {
        await deleteVendorFromCloud(activePlan.id, vendorId);
      } catch (err) {
        console.error("Failed to delete vendor in cloud:", err);
        notify("Could not delete vendor from cloud");
      }
    }
  };

  // ── HEADER & NAVIGATION HELPERS ────────────────────────────────────────────
  const handleHeaderPrimaryAction = () => {
    if (activePortal === "admin") {
      setActivePortal("user");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (activePlan) {
      document.getElementById("export")?.scrollIntoView({ behavior: "smooth" });
    } else {
      document.getElementById("brief")?.scrollIntoView({ behavior: "smooth" });
      eventTypeSelectRef.current?.focus();
    }
  };

  const handleOpenPlanFromAdmin = (plan: FinalEventPlan) => {
    abortRef.current?.abort();
    selectPlanIntoWorkspace(plan);
    setActivePortal("user");
    notify(`Opened "${plan.eventTitle}" in User Planner`);
    window.setTimeout(() => {
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleInspectAudit = () => {
    setActiveTab("audit");
    document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
  };

  const hasManualBudgetEdits =
    Boolean(activePlan) &&
    Boolean(originalBudgetMap[activePlan!.id]) &&
    JSON.stringify(activePlan!.budget) !==
      JSON.stringify(originalBudgetMap[activePlan!.id]);

  const isRunning =
    stage === "mastermind" ||
    stage === "workhorse_draft" ||
    stage === "devils_advocate" ||
    stage === "workhorse_revision";

  const isActivePlanCloudSynced = Boolean(user && activePlan?.syncedToCloud);
  const isGoogleCloudAdmin = Boolean(
    user?.emailVerified &&
      user.email?.toLowerCase() === "kalekartanishq0708@gmail.com"
  );
  const isAdminActive = Boolean(adminToken || isGoogleCloudAdmin);

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#F4D6B0] focus:text-[#0B132B] focus:font-bold focus:text-sm"
      >
        Skip to main content
      </a>

      {/* Floating Glass Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="no-print fixed bottom-5 right-5 z-50 glass-card border-[#5BC0DE]/45 px-4 py-3 rounded-2xl flex items-center gap-2.5 shadow-2xl max-w-md"
          >
            <CheckCircle2 className="w-4 h-4 text-[#5BC0DE] shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-slate-100">
              {toastMsg}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <Header
        activePortal={activePortal}
        hasPlan={Boolean(activePlan)}
        onSelectPortal={(portal) => {
          setActivePortal(portal);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onSelectResultTab={setActiveTab}
        onSelectAdminSubTab={setAdminSubTab}
        onPrimaryAction={handleHeaderPrimaryAction}
      />

      {/* Dedicated User / Admin Section Switcher Ribbon */}
      <div className="no-print border-b border-[#3A506B]/45 bg-[#0B132B]/65">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1C2541]/90 border border-[#3A506B]/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePortal === "user"}
              onClick={() => setActivePortal("user")}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activePortal === "user"
                  ? "bg-[#5BC0DE] text-[#0B132B] font-bold shadow-sm shadow-[#5BC0DE]/30"
                  : "text-[#CBD5E1] hover:text-white"
              }`}
            >
              👤 User Workspace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activePortal === "admin"}
              onClick={() => setActivePortal("admin")}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activePortal === "admin"
                  ? "bg-gradient-to-r from-[#F4D6B0] to-[#D97706] text-[#0B132B] font-bold shadow-sm shadow-[#D97706]/30"
                  : "text-[#F4D6B0] hover:text-white"
              }`}
            >
              🛡️ Admin Portal{isAdminActive ? " · Unlocked" : ""}
            </button>
          </div>

          <p className="text-xs text-[#B4C5D8] hidden sm:block">
            {activePortal === "user"
              ? "User Planner · Unlimited AI events, budgets, guests & vendors"
              : "Admin Operations · Protected RBAC oversight & cloud database"}
          </p>
        </div>
      </div>

      <main id="main-content" className="flex-1 pb-10">
        {activePortal === "admin" ? (
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="glass-card rounded-3xl p-8 space-y-4">
                  <div className="h-6 w-56 bg-[#3A506B]/60 rounded animate-pulse" />
                  <div className="h-4 w-96 bg-[#3A506B]/40 rounded animate-pulse" />
                  <div className="h-36 w-full bg-[#0B132B]/70 rounded-2xl animate-pulse" />
                </div>
              </div>
            }
          >
            <AdminPortalSection
              adminToken={adminToken}
              adminEmail={
                adminEmail || (isGoogleCloudAdmin ? user?.email || null : null)
              }
              onAdminAuthenticated={(token, email) => {
                setAdminToken(token);
                setAdminEmail(email);
              }}
              onAdminLogout={() => {
                setAdminToken(null);
                setAdminEmail(null);
              }}
              isGoogleCloudAdmin={isGoogleCloudAdmin}
              onConnectGoogleAdmin={handleSignIn}
              onOpenPlanInUserWorkspace={handleOpenPlanFromAdmin}
              onPlanDeleted={removePlanFromWorkspace}
              onSwitchToUser={() => {
                setActivePortal("user");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onNotify={notify}
              activeSubTab={adminSubTab}
              onSubTabChange={setAdminSubTab}
            />
          </Suspense>
        ) : (
          <>
            {/* Step 1: User Section — Hero & Event Configurator */}
            <HeroInputStudio
              input={input}
              onChange={setInput}
              onSubmit={handleSubmit}
              onAbort={handleAbort}
              stage={stage}
              errorMessage={errorMessage}
              savedPlans={savedPlans}
              activePlanId={activePlan?.id ?? null}
              onSelectSavedPlan={handleSelectSavedPlan}
              onDeleteSavedPlan={handleDeleteSavedPlan}
              onNotify={notify}
              inputRef={eventTypeSelectRef}
              user={
                user
                  ? {
                      uid: user.uid,
                      displayName: user.displayName,
                      email: user.email,
                    }
                  : null
              }
              authReady={authReady}
              authBusy={authBusy}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              canSyncActivePlan={Boolean(
                user && activePlan && !activePlan.syncedToCloud
              )}
              syncingPlan={syncingPlan}
              onSyncActivePlan={handleSyncActivePlan}
              onLoadDemo={handleLoadDemo}
            />

            {/* Step 2: Live Agent Trio Arena & Debate Log */}
            <BuddyHuddleFeed
              stage={stage}
              huddleLog={huddleLog}
              brief={brief}
              findings={findings}
              isFinalized={stage === "complete"}
              elapsedSeconds={elapsedSeconds}
              onInspectAudit={activePlan ? handleInspectAudit : undefined}
            />

            {/* Dark Glass Skeleton while first plan generates */}
            {isRunning && !activePlan && (
              <section className="py-8">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                  <div className="glass-card rounded-3xl p-6 space-y-4">
                    <div className="h-5 w-48 bg-[#3A506B]/60 rounded animate-pulse" />
                    <div className="h-3.5 w-80 bg-[#3A506B]/40 rounded animate-pulse" />
                    <div className="space-y-3 pt-2">
                      {[1, 2, 3, 4].map((row) => (
                        <div
                          key={row}
                          className="h-12 w-full bg-[#0B132B]/70 border border-[#3A506B]/30 rounded-xl animate-pulse"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Step 3: 4-KPI Strip, AI Refiner & Tabbed Results Dashboard + Export Panel */}
            {activePlan && (
              <>
                <ResultsDashboard
                  plan={activePlan}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  onAddSlot={handleAddSlot}
                  onDeleteSlot={handleDeleteSlot}
                  onUpdateItemCost={handleUpdateItemCost}
                  onResetBudget={handleResetBudget}
                  onAutoFitBudget={handleAutoFitBudget}
                  hasManualBudgetEdits={hasManualBudgetEdits}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onAddChecklistItem={handleAddChecklistItem}
                  onDeleteChecklistItem={handleDeleteChecklistItem}
                  guests={guests}
                  guestsLoading={guestsLoading}
                  onAddGuest={handleAddGuest}
                  onUpdateGuestRsvp={handleUpdateGuestRsvp}
                  onToggleGuestCheckIn={handleToggleGuestCheckIn}
                  onDeleteGuest={handleDeleteGuest}
                  vendors={vendors}
                  vendorsLoading={vendorsLoading}
                  onAddVendor={handleAddVendor}
                  onUpdateVendorStatus={handleUpdateVendorStatus}
                  onUpdateVendorDetails={handleUpdateVendorDetails}
                  onDeleteVendor={handleDeleteVendor}
                  isCloudSynced={isActivePlanCloudSynced}
                  onSignIn={
                    !user
                      ? handleSignIn
                      : !activePlan.syncedToCloud
                      ? handleSyncActivePlan
                      : undefined
                  }
                  onRefinePlan={handleRefinePlan}
                  isRefining={isRefining}
                  onNotify={notify}
                />

                <Suspense fallback={null}>
                  <ExportSharePanel plan={activePlan} onNotify={notify} />
                </Suspense>
              </>
            )}
          </>
        )}
      </main>

      <footer className="no-print border-t border-[#3A506B]/60 bg-[#0B132B]/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#B4C5D8]">
          <p className="font-medium text-slate-200">
            🎉 Eventro — Three AI agents. One flawless event. ✨
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setActivePortal("user");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`transition-colors cursor-pointer ${
                activePortal === "user"
                  ? "text-[#5BC0DE] font-semibold"
                  : "text-[#B4C5D8] hover:text-white"
              }`}
            >
              👤 User Workspace
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setActivePortal("admin");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`transition-colors cursor-pointer ${
                activePortal === "admin"
                  ? "text-[#F4D6B0] font-semibold"
                  : "text-[#B4C5D8] hover:text-[#F4D6B0]"
              }`}
            >
              🛡️ Admin Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
