import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import type {
  AuditFinding,
  BudgetCategory,
  ChecklistItem,
  CurrencyCode,
  EventInput,
  FinalEventPlan,
  GuestRecord,
  GuestRsvpStatus,
  HuddleMessage,
  MilestoneItem,
  ScheduleSlot,
  VendorRecord,
  VendorStatus,
} from "../types/eventPlan";
import { db, handleFirestoreError, OperationType } from "./firebase";

const VALID_CURRENCIES: ReadonlySet<CurrencyCode> = new Set([
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
]);

const VALID_RSVP_STATUS: ReadonlySet<GuestRsvpStatus> = new Set([
  "Invited",
  "Confirmed",
  "Declined",
]);

const VALID_VENDOR_STATUS: ReadonlySet<VendorStatus> = new Set([
  "Researching",
  "Quoted",
  "Booked",
  "Paid",
]);

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  if (cleaned.length >= 1) return cleaned;
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    val &&
    typeof val === "object" &&
    "toDate" in val &&
    typeof (val as { toDate?: unknown }).toDate === "function"
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === "string" && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeEventInput(inp: EventInput): Record<string, unknown> {
  const safeCurrency: CurrencyCode = VALID_CURRENCIES.has(inp.currency)
    ? inp.currency
    : "USD";
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(inp.eventDate)
    ? inp.eventDate
    : new Date().toISOString().slice(0, 10);
  const safeBudget = Math.min(
    100000000,
    Math.max(50, Math.round(Number(inp.totalBudget) || 50))
  );
  const safeGuests = Math.min(
    100000,
    Math.max(2, Math.round(Number(inp.guestCount) || 2))
  );

  const result: Record<string, unknown> = {
    eventType: (inp.eventType || "Custom Event").trim().slice(0, 120) || "Event",
    eventDate: safeDate,
    totalBudget: safeBudget,
    guestCount: safeGuests,
    currency: safeCurrency,
  };

  if (Array.isArray(inp.priorities)) {
    result.priorities = inp.priorities
      .filter((p): p is string => typeof p === "string" && p.length > 0)
      .slice(0, 4);
  }

  if (typeof inp.notes === "string" && inp.notes.trim().length > 0) {
    result.notes = inp.notes.trim().slice(0, 400);
  }

  return result;
}

function sanitizeMilestones(items: MilestoneItem[]): MilestoneItem[] {
  return (items ?? []).slice(0, 12).map((m, idx) => ({
    id: String(m.id || `m-${idx + 1}`),
    title: String(m.title || "Milestone").slice(0, 140),
    objective: String(m.objective || "").slice(0, 300),
    assignedTo: String(m.assignedTo || "Workhorse").slice(0, 80),
  }));
}

function sanitizeSchedule(slots: ScheduleSlot[]): ScheduleSlot[] {
  return (slots ?? []).slice(0, 40).map((s, idx) => ({
    id: String(s.id || `slot-${idx + 1}`),
    startTime: String(s.startTime || "09:00").slice(0, 16),
    endTime: String(s.endTime || "09:30").slice(0, 16),
    durationMinutes: Math.max(5, Math.round(Number(s.durationMinutes) || 30)),
    title: String(s.title || "Session").slice(0, 140),
    description: String(s.description || "").slice(0, 400),
    owner: String(s.owner || "Event Lead").slice(0, 80),
    category: s.category || "main",
    isBuffer: Boolean(s.isBuffer || s.category === "buffer"),
  }));
}

function sanitizeBudget(categories: BudgetCategory[]): BudgetCategory[] {
  return (categories ?? []).slice(0, 15).map((c, idx) => {
    const items = (c.items ?? []).slice(0, 25).map((it, iIdx) => ({
      id: String(it.id || `b-${idx + 1}-${iIdx + 1}`),
      name: String(it.name || "Item").slice(0, 120),
      cost: Math.max(0, Math.round(Number(it.cost) || 0)),
      notes: String(it.notes || "").slice(0, 240),
    }));
    return {
      id: String(c.id || `cat-${idx + 1}`),
      category: String(c.category || `Category ${idx + 1}`).slice(0, 100),
      color: String(c.color || "#0F766E").slice(0, 20),
      allocated: items.reduce((sum, it) => sum + it.cost, 0),
      items,
    };
  });
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return (items ?? []).slice(0, 60).map((it, idx) => ({
    id: String(it.id || `chk-${idx + 1}`),
    task: String(it.task || "Task").slice(0, 220),
    category: String(it.category || "Logistics").slice(0, 80),
    dueBy: String(it.dueBy || "Before event").slice(0, 80),
    priority: it.priority || "Medium",
    owner: String(it.owner || "Organizer").slice(0, 80),
    completed: Boolean(it.completed),
  }));
}

function sanitizeFindings(items: AuditFinding[]): AuditFinding[] {
  return (items ?? []).slice(0, 20).map((f, idx) => ({
    id: String(f.id || `F-${idx + 1}`),
    severity: f.severity || "warning",
    area: f.area || "logistics",
    title: String(f.title || "Audit check").slice(0, 160),
    detail: String(f.detail || "").slice(0, 500),
    fixInstruction: String(f.fixInstruction || "").slice(0, 400),
    resolutionSummary: String(f.resolutionSummary || "").slice(0, 500),
  }));
}

function sanitizeHuddleLog(items: HuddleMessage[]): HuddleMessage[] {
  return (items ?? []).slice(-40).map((h, idx) => {
    const clean: HuddleMessage = {
      id: String(h.id || `hud-${idx + 1}`),
      buddy: h.buddy || "workhorse",
      stage: h.stage || "verified",
      headline: String(h.headline || "").slice(0, 180),
      body: String(h.body || "").slice(0, 600),
      timestamp: String(h.timestamp || "00:00:00").slice(0, 24),
    };
    if (Array.isArray(h.highlights) && h.highlights.length > 0) {
      clean.highlights = h.highlights
        .filter((x): x is string => typeof x === "string")
        .slice(0, 8)
        .map((x) => x.slice(0, 140));
    }
    return clean;
  });
}

// ── EVENTS COLLECTION ────────────────────────────────────────────────────────

export async function fetchUserEvents(uid: string): Promise<FinalEventPlan[]> {
  const path = "events";
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const plans: FinalEventPlan[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId || uid),
        syncedToCloud: true,
        eventTitle: String(data.eventTitle || "Untitled Event"),
        strategySummary: String(data.strategySummary || ""),
        input: data.input as EventInput,
        milestones: (data.milestones as MilestoneItem[]) ?? [],
        schedule: (data.schedule as ScheduleSlot[]) ?? [],
        budget: (data.budget as BudgetCategory[]) ?? [],
        checklist: (data.checklist as ChecklistItem[]) ?? [],
        findings: (data.findings as AuditFinding[]) ?? [],
        huddleLog: (data.huddleLog as HuddleMessage[]) ?? [],
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });

    plans.sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
    return plans;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllEventsForAdmin(): Promise<FinalEventPlan[]> {
  const path = "events";
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    const plans: FinalEventPlan[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId || ""),
        syncedToCloud: true,
        eventTitle: String(data.eventTitle || "Untitled Event"),
        strategySummary: String(data.strategySummary || ""),
        input: data.input as EventInput,
        milestones: (data.milestones as MilestoneItem[]) ?? [],
        schedule: (data.schedule as ScheduleSlot[]) ?? [],
        budget: (data.budget as BudgetCategory[]) ?? [],
        checklist: (data.checklist as ChecklistItem[]) ?? [],
        findings: (data.findings as AuditFinding[]) ?? [],
        huddleLog: (data.huddleLog as HuddleMessage[]) ?? [],
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });

    plans.sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
    return plans;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createEventInCloud(
  uid: string,
  plan: FinalEventPlan
): Promise<FinalEventPlan> {
  const eventId = sanitizeDocId(plan.id);
  const path = `events/${eventId}`;
  try {
    const payload = {
      ownerId: uid,
      eventTitle: (plan.eventTitle || "Event Plan").trim().slice(0, 160),
      strategySummary: (plan.strategySummary || "").trim().slice(0, 1200),
      input: sanitizeEventInput(plan.input),
      milestones: sanitizeMilestones(plan.milestones),
      schedule: sanitizeSchedule(plan.schedule),
      budget: sanitizeBudget(plan.budget),
      checklist: sanitizeChecklist(plan.checklist),
      findings: sanitizeFindings(plan.findings),
      huddleLog: sanitizeHuddleLog(plan.huddleLog),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "events", eventId), payload);
    return {
      ...plan,
      id: eventId,
      ownerId: uid,
      syncedToCloud: true,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEventScheduleInCloud(
  eventId: string,
  schedule: ScheduleSlot[]
): Promise<void> {
  const safeId = sanitizeDocId(eventId);
  const path = `events/${safeId}`;
  try {
    await updateDoc(doc(db, "events", safeId), {
      schedule: sanitizeSchedule(schedule),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEventBudgetInCloud(
  eventId: string,
  budget: BudgetCategory[]
): Promise<void> {
  const safeId = sanitizeDocId(eventId);
  const path = `events/${safeId}`;
  try {
    await updateDoc(doc(db, "events", safeId), {
      budget: sanitizeBudget(budget),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEventChecklistInCloud(
  eventId: string,
  checklist: ChecklistItem[]
): Promise<void> {
  const safeId = sanitizeDocId(eventId);
  const path = `events/${safeId}`;
  try {
    await updateDoc(doc(db, "events", safeId), {
      checklist: sanitizeChecklist(checklist),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEventRefinementInCloud(
  eventId: string,
  refined: {
    eventTitle: string;
    strategySummary: string;
    schedule: ScheduleSlot[];
    budget: BudgetCategory[];
    checklist: ChecklistItem[];
    findings: AuditFinding[];
    huddleLog: HuddleMessage[];
  }
): Promise<void> {
  const safeId = sanitizeDocId(eventId);
  const path = `events/${safeId}`;
  try {
    await updateDoc(doc(db, "events", safeId), {
      eventTitle: (refined.eventTitle || "Event Plan").trim().slice(0, 160),
      strategySummary: (refined.strategySummary || "").trim().slice(0, 1200),
      schedule: sanitizeSchedule(refined.schedule),
      budget: sanitizeBudget(refined.budget),
      checklist: sanitizeChecklist(refined.checklist),
      findings: sanitizeFindings(refined.findings),
      huddleLog: sanitizeHuddleLog(refined.huddleLog),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEventFromCloud(eventId: string): Promise<void> {
  const safeId = sanitizeDocId(eventId);
  const path = `events/${safeId}`;
  try {
    await deleteDoc(doc(db, "events", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── GUESTS SUBCOLLECTION ─────────────────────────────────────────────────────

export async function fetchEventGuests(
  uid: string,
  eventId: string
): Promise<GuestRecord[]> {
  const safeEventId = sanitizeDocId(eventId);
  const path = `events/${safeEventId}/guests`;
  try {
    const q = query(
      collection(db, "events", safeEventId, "guests"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows: GuestRecord[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId || uid),
        eventId: safeEventId,
        name: String(d.name || "Guest"),
        group: String(d.group || "General"),
        rsvpStatus: VALID_RSVP_STATUS.has(d.rsvpStatus)
          ? (d.rsvpStatus as GuestRsvpStatus)
          : "Invited",
        plusOnes: Math.min(10, Math.max(0, Math.round(Number(d.plusOnes) || 0))),
        dietaryNote: String(d.dietaryNote || ""),
        checkedIn: Boolean(d.checkedIn),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });
    rows.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addGuestToCloud(
  uid: string,
  eventId: string,
  guest: Omit<GuestRecord, "ownerId" | "eventId" | "createdAt" | "updatedAt">
): Promise<GuestRecord> {
  const safeEventId = sanitizeDocId(eventId);
  const guestId = sanitizeDocId(guest.id);
  const path = `events/${safeEventId}/guests/${guestId}`;
  const cleanStatus: GuestRsvpStatus = VALID_RSVP_STATUS.has(guest.rsvpStatus)
    ? guest.rsvpStatus
    : "Invited";
  const cleanPlusOnes = Math.min(
    10,
    Math.max(0, Math.round(Number(guest.plusOnes) || 0))
  );
  const cleanName = guest.name.trim().slice(0, 100) || "Guest";
  const cleanGroup = guest.group.trim().slice(0, 60);
  const cleanDietary = guest.dietaryNote.trim().slice(0, 120);

  try {
    await setDoc(doc(db, "events", safeEventId, "guests", guestId), {
      ownerId: uid,
      eventId: safeEventId,
      name: cleanName,
      group: cleanGroup,
      rsvpStatus: cleanStatus,
      plusOnes: cleanPlusOnes,
      dietaryNote: cleanDietary,
      checkedIn: Boolean(guest.checkedIn),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id: guestId,
      ownerId: uid,
      eventId: safeEventId,
      name: cleanName,
      group: cleanGroup,
      rsvpStatus: cleanStatus,
      plusOnes: cleanPlusOnes,
      dietaryNote: cleanDietary,
      checkedIn: Boolean(guest.checkedIn),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGuestRsvpInCloud(
  eventId: string,
  guestId: string,
  rsvpStatus: GuestRsvpStatus
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeGuestId = sanitizeDocId(guestId);
  const path = `events/${safeEventId}/guests/${safeGuestId}`;
  try {
    await updateDoc(doc(db, "events", safeEventId, "guests", safeGuestId), {
      rsvpStatus: VALID_RSVP_STATUS.has(rsvpStatus) ? rsvpStatus : "Invited",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleGuestCheckInInCloud(
  eventId: string,
  guestId: string,
  checkedIn: boolean
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeGuestId = sanitizeDocId(guestId);
  const path = `events/${safeEventId}/guests/${safeGuestId}`;
  try {
    await updateDoc(doc(db, "events", safeEventId, "guests", safeGuestId), {
      checkedIn: Boolean(checkedIn),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGuestFromCloud(
  eventId: string,
  guestId: string
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeGuestId = sanitizeDocId(guestId);
  const path = `events/${safeEventId}/guests/${safeGuestId}`;
  try {
    await deleteDoc(doc(db, "events", safeEventId, "guests", safeGuestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── VENDORS SUBCOLLECTION ────────────────────────────────────────────────────

export async function fetchEventVendors(
  uid: string,
  eventId: string
): Promise<VendorRecord[]> {
  const safeEventId = sanitizeDocId(eventId);
  const path = `events/${safeEventId}/vendors`;
  try {
    const q = query(
      collection(db, "events", safeEventId, "vendors"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows: VendorRecord[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId || uid),
        eventId: safeEventId,
        name: String(d.name || "Vendor"),
        category: String(d.category || "General"),
        quotedCost: Math.max(0, Math.round(Number(d.quotedCost) || 0)),
        depositPaid: Math.max(0, Math.round(Number(d.depositPaid) || 0)),
        status: VALID_VENDOR_STATUS.has(d.status)
          ? (d.status as VendorStatus)
          : "Researching",
        contactNote: String(d.contactNote || ""),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });
    rows.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addVendorToCloud(
  uid: string,
  eventId: string,
  vendor: Omit<VendorRecord, "ownerId" | "eventId" | "createdAt" | "updatedAt">
): Promise<VendorRecord> {
  const safeEventId = sanitizeDocId(eventId);
  const vendorId = sanitizeDocId(vendor.id);
  const path = `events/${safeEventId}/vendors/${vendorId}`;
  const cleanStatus: VendorStatus = VALID_VENDOR_STATUS.has(vendor.status)
    ? vendor.status
    : "Researching";
  const cleanName = vendor.name.trim().slice(0, 120) || "Vendor";
  const cleanCategory = vendor.category.trim().slice(0, 80) || "General";
  const cleanQuoted = Math.min(
    100000000,
    Math.max(0, Math.round(Number(vendor.quotedCost) || 0))
  );
  const cleanDeposit = Math.min(
    100000000,
    Math.max(0, Math.round(Number(vendor.depositPaid) || 0))
  );
  const cleanNote = vendor.contactNote.trim().slice(0, 160);

  try {
    await setDoc(doc(db, "events", safeEventId, "vendors", vendorId), {
      ownerId: uid,
      eventId: safeEventId,
      name: cleanName,
      category: cleanCategory,
      quotedCost: cleanQuoted,
      depositPaid: cleanDeposit,
      status: cleanStatus,
      contactNote: cleanNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id: vendorId,
      ownerId: uid,
      eventId: safeEventId,
      name: cleanName,
      category: cleanCategory,
      quotedCost: cleanQuoted,
      depositPaid: cleanDeposit,
      status: cleanStatus,
      contactNote: cleanNote,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVendorStatusInCloud(
  eventId: string,
  vendorId: string,
  status: VendorStatus
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeVendorId = sanitizeDocId(vendorId);
  const path = `events/${safeEventId}/vendors/${safeVendorId}`;
  try {
    await updateDoc(doc(db, "events", safeEventId, "vendors", safeVendorId), {
      status: VALID_VENDOR_STATUS.has(status) ? status : "Researching",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVendorDetailsInCloud(
  eventId: string,
  vendorId: string,
  vendor: {
    name: string;
    category: string;
    quotedCost: number;
    depositPaid: number;
    status: VendorStatus;
    contactNote: string;
  }
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeVendorId = sanitizeDocId(vendorId);
  const path = `events/${safeEventId}/vendors/${safeVendorId}`;
  try {
    await updateDoc(doc(db, "events", safeEventId, "vendors", safeVendorId), {
      name: vendor.name.trim().slice(0, 120) || "Vendor",
      category: vendor.category.trim().slice(0, 80) || "General",
      quotedCost: Math.min(
        100000000,
        Math.max(0, Math.round(Number(vendor.quotedCost) || 0))
      ),
      depositPaid: Math.min(
        100000000,
        Math.max(0, Math.round(Number(vendor.depositPaid) || 0))
      ),
      status: VALID_VENDOR_STATUS.has(vendor.status)
        ? vendor.status
        : "Researching",
      contactNote: vendor.contactNote.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVendorFromCloud(
  eventId: string,
  vendorId: string
): Promise<void> {
  const safeEventId = sanitizeDocId(eventId);
  const safeVendorId = sanitizeDocId(vendorId);
  const path = `events/${safeEventId}/vendors/${safeVendorId}`;
  try {
    await deleteDoc(doc(db, "events", safeEventId, "vendors", safeVendorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
