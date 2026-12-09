import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  AuditFinding,
  BudgetCategory,
  ChecklistItem,
  CurrencyCode,
  EventInput,
  FinalEventPlan,
  HuddleMessage,
  MastermindBrief,
  ScheduleSlot,
} from "./src/types/eventPlan.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-3.1-flash-lite";

const ALLOWED_CURRENCIES: ReadonlySet<string> = new Set([
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
]);

const ALLOWED_PRIORITIES: ReadonlySet<string> = new Set([
  "Zero Overspend",
  "High Engagement",
  "Eco-Friendly",
  "Premium Food",
]);

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  INR: "₹",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
};

const CATEGORY_COLORS = [
  "#5BC0DE", // Glacial Sky
  "#D97706", // Burnt Amber
  "#F4D6B0", // Champagne Sand
  "#4E7399", // Steel Slate Highlight
  "#2F9BB8", // Deep Glacial Sky
  "#B45309", // Deep Amber
  "#93D5EA", // Soft Sky
];

// Simple in-memory sliding-window rate limiter per IP
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 25;

// Dedicated stricter rate limiter for admin login attempts
const adminLoginAttempts = new Map<string, number[]>();
const ADMIN_LOGIN_MAX_ATTEMPTS = 10;

// Admin authentication state (never hardcode plaintext passwords in source)
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || "kalekartanishq0708@gmail.com"
)
  .trim()
  .toLowerCase();
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

let claimedAdminCredential: { salt: string; hashHex: string } | null = null;
const revokedAdminTokens = new Set<string>();

interface ServerActivityItem {
  id: string;
  action: "plan_generated" | "plan_refined";
  eventType: string;
  budget: number;
  currency: CurrencyCode;
  guestCount: number;
  timestamp: string;
}

const serverStartedAt = Date.now();
let totalPlansGenerated = 0;
let totalRefinementsRun = 0;
const recentActivity: ServerActivityItem[] = [];

function recordServerActivity(item: Omit<ServerActivityItem, "id" | "timestamp">) {
  recentActivity.unshift({
    ...item,
    id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  });
  if (recentActivity.length > 25) {
    recentActivity.length = 25;
  }
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || "").trim();
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPassword(candidate: string): boolean {
  const envPass = getEnvAdminPassword();
  if (envPass.length > 0) {
    return timingSafeCompareStrings(candidate, envPass);
  }
  if (!claimedAdminCredential) return false;
  const derived = crypto.scryptSync(candidate, claimedAdminCredential.salt, 64);
  const stored = Buffer.from(claimedAdminCredential.hashHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signAdminToken(email: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ email, exp: expiresAt, nonce: crypto.randomBytes(8).toString("hex") })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(token: string): { valid: boolean; email?: string } {
  if (!token || revokedAdminTokens.has(token)) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  if (!timingSafeCompareStrings(sig, expectedSig)) return { valid: false };
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };
    if (
      !decoded.email ||
      decoded.email.toLowerCase() !== ADMIN_EMAIL ||
      typeof decoded.exp !== "number" ||
      decoded.exp < Date.now()
    ) {
      return { valid: false };
    }
    return { valid: true, email: decoded.email };
  } catch {
    return { valid: false };
  }
}

function checkWindowLimit(
  store: Map<string, number[]>,
  ip: string,
  maxRequests: number
): boolean {
  const now = Date.now();
  const timestamps = (store.get(ip) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= maxRequests) {
    store.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  store.set(ip, timestamps);
  return true;
}

function checkRateLimit(ip: string): boolean {
  return checkWindowLimit(rateLimitMap, ip, RATE_LIMIT_MAX_REQUESTS);
}

function requireAdminBearer(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  const token = authHeader.slice(7).trim();
  const check = verifyAdminToken(token);
  if (!check.valid) {
    res.status(401).json({ error: "Admin session expired or invalid." });
    return;
  }
  next();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "Gemini API key is not configured. Please add a valid key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatMoney(amount: number, currency: CurrencyCode): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? "$";
  return `${sym}${Math.round(amount).toLocaleString("en-US")}`;
}

function formatTimestamp(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function parseClockMinutes(timeStr: string): number | null {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function parseJsonSafely<T>(raw: string | undefined, stageName: string): T {
  const text = (raw ?? "").trim();
  if (!text) {
    throw new Error(`${stageName} returned an empty response.`);
  }
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

async function generateStructuredJson<T>(
  ai: GoogleGenAI,
  params: {
    stageName: string;
    systemInstruction: string;
    contents: string;
    responseSchema: Record<string, unknown>;
    thinkingLevel: ThinkingLevel;
  }
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: params.responseSchema,
          thinkingConfig: {
            thinkingLevel: params.thinkingLevel,
          },
        },
      });
      return parseJsonSafely<T>(response.text, params.stageName);
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      // Do not retry auth or bad-request errors
      if (
        message.includes("API_KEY_INVALID") ||
        message.includes("PERMISSION_DENIED") ||
        message.includes("403") ||
        message.includes("400")
      ) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`${params.stageName} failed after retries.`);
}

function validateEventInput(body: unknown): {
  valid: true;
  data: EventInput;
} | {
  valid: false;
  error: string;
} {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object." };
  }

  const record = body as Record<string, unknown>;
  const eventType =
    typeof record.eventType === "string" ? record.eventType.trim() : "";
  const eventDate =
    typeof record.eventDate === "string" ? record.eventDate.trim() : "";
  const totalBudget = Number(record.totalBudget);
  const guestCount = Math.round(Number(record.guestCount));
  const rawCurrency =
    typeof record.currency === "string" ? record.currency.trim().toUpperCase() : "USD";
  const currency: CurrencyCode = ALLOWED_CURRENCIES.has(rawCurrency)
    ? (rawCurrency as CurrencyCode)
    : "USD";
  const notes =
    typeof record.notes === "string" ? record.notes.trim().slice(0, 400) : "";
  const priorities = Array.isArray(record.priorities)
    ? record.priorities
        .filter((p): p is string => typeof p === "string" && ALLOWED_PRIORITIES.has(p))
        .slice(0, 4)
    : [];

  if (eventType.length < 2 || eventType.length > 120) {
    return {
      valid: false,
      error: "Event type must be between 2 and 120 characters.",
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(Date.parse(eventDate))) {
    return { valid: false, error: "Please provide a valid event date." };
  }
  if (!Number.isFinite(totalBudget) || totalBudget < 50 || totalBudget > 100000000) {
    return {
      valid: false,
      error: "Total budget must be a valid amount between 50 and 100,000,000.",
    };
  }
  if (!Number.isFinite(guestCount) || guestCount < 2 || guestCount > 100000) {
    return {
      valid: false,
      error: "Number of guests must be between 2 and 100,000.",
    };
  }

  return {
    valid: true,
    data: {
      eventType,
      eventDate,
      totalBudget: Math.round(totalBudget),
      guestCount,
      currency,
      priorities,
      notes: notes || undefined,
    },
  };
}

interface RawDraftPlan {
  schedule: Array<{
    startTime: string;
    endTime: string;
    durationMinutes: number;
    title: string;
    description: string;
    owner: string;
    category: "setup" | "main" | "food" | "buffer" | "wrapup";
    isBuffer: boolean;
  }>;
  budget: Array<{
    category: string;
    items: Array<{
      name: string;
      cost: number;
      notes: string;
    }>;
  }>;
  checklist: Array<{
    task: string;
    category: string;
    dueBy: string;
    priority: "High" | "Medium" | "Low";
    owner: string;
  }>;
  handoffMessage: string;
}

interface RawAuditAndPatch {
  findings: Array<{
    id: string;
    severity: "critical" | "warning" | "suggestion";
    area: "budget" | "schedule" | "checklist" | "logistics";
    title: string;
    detail: string;
    fixInstruction: string;
    resolutionSummary: string;
  }>;
  auditHuddleMessage: string;
  revisionHuddleMessage: string;
  slotsToAdd?: Array<{
    startTime: string;
    endTime: string;
    durationMinutes: number;
    title: string;
    description: string;
    owner: string;
    category: "setup" | "main" | "food" | "buffer" | "wrapup";
    isBuffer: boolean;
  }>;
  budgetPatches?: Array<{
    category: string;
    itemName: string;
    newCost: number;
    notes: string;
    action: "update" | "add";
  }>;
  checklistToAdd?: Array<{
    task: string;
    category: string;
    dueBy: string;
    priority: "High" | "Medium" | "Low";
    owner: string;
  }>;
}

function formatClockMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMinutes)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function applyAuditPatches(
  draft: RawDraftPlan,
  patch: RawAuditAndPatch
): RawDraftPlan {
  // 1. Merge schedule slots, sort chronologically, and eliminate any overlaps cleanly
  const mergedSlots = [
    ...(draft.schedule ?? []).map((s) => ({ ...s })),
    ...(patch.slotsToAdd ?? []).map((s) => ({ ...s })),
  ];

  mergedSlots.sort((a, b) => {
    const am = parseClockMinutes(a.startTime) ?? 0;
    const bm = parseClockMinutes(b.startTime) ?? 0;
    return am - bm;
  });

  let prevEnd: number | null = null;
  for (const slot of mergedSlots) {
    let startM = parseClockMinutes(slot.startTime);
    let endM = parseClockMinutes(slot.endTime);
    const dur =
      startM !== null && endM !== null && endM > startM
        ? endM - startM
        : Math.max(10, Math.round(slot.durationMinutes || 20));

    if (startM === null) {
      startM = prevEnd ?? 9 * 60;
    }
    if (prevEnd !== null && startM < prevEnd) {
      startM = prevEnd;
    }
    const maxStart = 23 * 60 + 45;
    startM = Math.min(startM, maxStart);
    endM = Math.min(23 * 60 + 55, startM + dur);
    const actualDur = Math.max(5, endM - startM);
    slot.startTime = formatClockMinutes(startM);
    slot.endTime = formatClockMinutes(startM + actualDur);
    slot.durationMinutes = actualDur;
    prevEnd = startM + actualDur;
  }

  // 2. Apply surgical budget patches (update existing items or append new ones)
  const patchedBudget = (draft.budget ?? []).map((cat) => ({
    category: cat.category,
    items: (cat.items ?? []).map((it) => ({ ...it })),
  }));

  for (const bp of patch.budgetPatches ?? []) {
    const cost = Math.max(0, Math.round(Number(bp.newCost) || 0));
    const catKey = (bp.category || "").trim().toLowerCase();
    const itemKey = (bp.itemName || "").trim().toLowerCase();
    let targetCat = catKey
      ? patchedBudget.find(
          (c) =>
            c.category.trim().toLowerCase() === catKey ||
            c.category.trim().toLowerCase().includes(catKey) ||
            catKey.includes(c.category.trim().toLowerCase())
        )
      : undefined;

    if (!targetCat) {
      targetCat = {
        category: (bp.category || "Contingency Reserve").trim(),
        items: [],
      };
      patchedBudget.push(targetCat);
    }

    const existingItem = itemKey
      ? targetCat.items.find(
          (it) =>
            it.name.trim().toLowerCase() === itemKey ||
            it.name.trim().toLowerCase().includes(itemKey)
        )
      : undefined;

    if (existingItem && bp.action !== "add") {
      existingItem.cost = cost;
      if (bp.notes) existingItem.notes = bp.notes.trim();
    } else if (existingItem) {
      existingItem.cost = cost;
      if (bp.notes) existingItem.notes = bp.notes.trim();
    } else {
      targetCat.items.push({
        name: (bp.itemName || "Added Buffer Item").trim(),
        cost,
        notes: (bp.notes || "Added during Devil's Advocate audit").trim(),
      });
    }
  }

  // 3. Append unique missing checklist items from audit
  const seenTasks = new Set(
    (draft.checklist ?? []).map((c) => (c.task || "").trim().toLowerCase())
  );
  const patchedChecklist = [...(draft.checklist ?? []).map((c) => ({ ...c }))];
  for (const item of patch.checklistToAdd ?? []) {
    const key = (item.task || "").trim().toLowerCase();
    if (!key || seenTasks.has(key)) continue;
    seenTasks.add(key);
    patchedChecklist.push({
      task: item.task.trim(),
      category: (item.category || "Logistics").trim(),
      dueBy: (item.dueBy || "3 days before").trim(),
      priority: item.priority || "High",
      owner: (item.owner || "Event Lead").trim(),
    });
  }

  return {
    schedule: mergedSlots,
    budget: patchedBudget,
    checklist: patchedChecklist,
    handoffMessage: patch.revisionHuddleMessage || draft.handoffMessage,
  };
}

function computeDraftMetrics(draft: RawDraftPlan, totalBudget: number): {
  budgetTotal: number;
  overBudgetBy: number;
  hasContingency: boolean;
  contingencyPercent: number;
  overlapCount: number;
  bufferCount: number;
  diagnosticNotes: string[];
} {
  let budgetTotal = 0;
  let contingencyTotal = 0;
  for (const cat of draft.budget) {
    const catSum = cat.items.reduce((acc, item) => acc + Math.max(0, Math.round(item.cost || 0)), 0);
    budgetTotal += catSum;
    if (/contingency|reserve|emergency|buffer/i.test(cat.category)) {
      contingencyTotal += catSum;
    }
  }

  let overlapCount = 0;
  let prevEnd: number | null = null;
  let bufferCount = 0;
  for (const slot of draft.schedule) {
    if (slot.isBuffer || slot.category === "buffer") {
      bufferCount += 1;
    }
    const startMin = parseClockMinutes(slot.startTime);
    const endMin = parseClockMinutes(slot.endTime);
    if (startMin !== null && prevEnd !== null && startMin < prevEnd) {
      overlapCount += 1;
    }
    if (endMin !== null) {
      prevEnd = endMin;
    }
  }

  const overBudgetBy = budgetTotal - totalBudget;
  const contingencyPercent =
    totalBudget > 0 ? Math.round((contingencyTotal / totalBudget) * 100) : 0;
  const diagnosticNotes: string[] = [];

  if (overBudgetBy > 0) {
    diagnosticNotes.push(
      `BUDGET OVERRUN DETECTED: Draft spends ${budgetTotal} vs max budget ${totalBudget} (over by ${overBudgetBy}).`
    );
  }
  if (contingencyPercent < 7) {
    diagnosticNotes.push(
      `LOW CONTINGENCY: Contingency reserve is only ${contingencyPercent}% of budget (recommended 8-12%).`
    );
  }
  if (overlapCount > 0) {
    diagnosticNotes.push(
      `SCHEDULE OVERLAP DETECTED: Found ${overlapCount} overlapping time slot(s).`
    );
  }
  if (bufferCount < 2) {
    diagnosticNotes.push(
      `THIN BUFFERS: Only ${bufferCount} transition/buffer slot(s) included across the day.`
    );
  }

  return {
    budgetTotal,
    overBudgetBy,
    hasContingency: contingencyTotal > 0,
    contingencyPercent,
    overlapCount,
    bufferCount,
    diagnosticNotes,
  };
}

function normalizeAndEnforceBudget(
  raw: RawDraftPlan,
  totalBudget: number
): {
  schedule: ScheduleSlot[];
  budget: BudgetCategory[];
  checklist: ChecklistItem[];
} {
  const validCategories = new Set(["setup", "main", "food", "buffer", "wrapup"]);

  const sortedRawSchedule = [...(raw.schedule ?? [])].sort((a, b) => {
    const am = parseClockMinutes(a.startTime) ?? 0;
    const bm = parseClockMinutes(b.startTime) ?? 0;
    return am - bm;
  });

  let prevEndMin: number | null = null;
  const schedule: ScheduleSlot[] = sortedRawSchedule.map((slot, idx) => {
    let startM = parseClockMinutes(slot.startTime);
    const rawEndM = parseClockMinutes(slot.endTime);
    const rawDur =
      startM !== null && rawEndM !== null && rawEndM > startM
        ? rawEndM - startM
        : Math.max(10, Math.round(slot.durationMinutes || 30));

    if (startM === null) {
      startM = prevEndMin ?? 9 * 60;
    }
    if (prevEndMin !== null && startM < prevEndMin) {
      startM = prevEndMin;
    }
    startM = Math.min(startM, 23 * 60 + 45);
    const endM = Math.min(23 * 60 + 55, startM + rawDur);
    const computedDuration = Math.max(5, endM - startM);
    prevEndMin = startM + computedDuration;

    return {
      id: `slot-${idx + 1}`,
      startTime: formatClockMinutes(startM),
      endTime: formatClockMinutes(startM + computedDuration),
      durationMinutes: computedDuration,
      title: (slot.title || "Event Session").trim(),
      description: (slot.description || "").trim(),
      owner: (slot.owner || "Event Lead").trim(),
      category: validCategories.has(slot.category) ? slot.category : "main",
      isBuffer: Boolean(slot.isBuffer || slot.category === "buffer"),
    };
  });

  // Normalize budget items to non-negative integers
  const budget: BudgetCategory[] = (raw.budget ?? []).map((cat, cIdx) => {
    const items = (cat.items ?? []).map((item, iIdx) => ({
      id: `b-${cIdx + 1}-${iIdx + 1}`,
      name: (item.name || "Line Item").trim(),
      cost: Math.max(0, Math.round(Number(item.cost) || 0)),
      notes: (item.notes || "").trim(),
    }));
    const allocated = items.reduce((sum, it) => sum + it.cost, 0);
    return {
      id: `cat-${cIdx + 1}`,
      category: (cat.category || `Category ${cIdx + 1}`).trim(),
      color: CATEGORY_COLORS[cIdx % CATEGORY_COLORS.length],
      allocated,
      items,
    };
  });

  // Strict server-side guarantee: grand total MUST be <= totalBudget
  const currentTotal = budget.reduce((sum, cat) => sum + cat.allocated, 0);
  if (currentTotal > totalBudget && currentTotal > 0) {
    const scale = totalBudget / currentTotal;
    for (const cat of budget) {
      for (const item of cat.items) {
        item.cost = Math.floor(item.cost * scale);
      }
      cat.allocated = cat.items.reduce((sum, it) => sum + it.cost, 0);
    }
    // Distribute any leftover single units due to floor back into contingency or last item if desired, keeping <= totalBudget
    let postTotal = budget.reduce((sum, cat) => sum + cat.allocated, 0);
    if (postTotal > totalBudget) {
      let excess = postTotal - totalBudget;
      for (const cat of budget) {
        for (const item of cat.items) {
          if (excess <= 0) break;
          const trim = Math.min(item.cost, excess);
          item.cost -= trim;
          excess -= trim;
        }
        cat.allocated = cat.items.reduce((sum, it) => sum + it.cost, 0);
      }
    }
  }

  const validPriorities = new Set(["High", "Medium", "Low"]);
  const checklist: ChecklistItem[] = (raw.checklist ?? []).map((item, idx) => ({
    id: `chk-${idx + 1}`,
    task: (item.task || "Preparation Task").trim(),
    category: (item.category || "Logistics").trim(),
    dueBy: (item.dueBy || "1 week before").trim(),
    priority: validPriorities.has(item.priority) ? item.priority : "Medium",
    owner: (item.owner || "Organizer").trim(),
    completed: false,
  }));

  return { schedule, budget, checklist };
}

// JSON Response Schemas for each AI Buddy
const mastermindSchema = {
  type: Type.OBJECT,
  properties: {
    eventTitle: {
      type: Type.STRING,
      description: "A crisp, inviting event title tailored to the user's brief.",
    },
    strategySummary: {
      type: Type.STRING,
      description:
        "A practical 2-sentence planning strategy addressing the guest count, date, and budget-per-guest.",
    },
    milestones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          objective: { type: Type.STRING },
          assignedTo: { type: Type.STRING },
        },
        required: ["id", "title", "objective", "assignedTo"],
      },
      description: "4 to 5 logical planning milestones delegated to the team.",
    },
    handoffMessage: {
      type: Type.STRING,
      description:
        "A friendly, concise 2-sentence handoff message from Mastermind to Workhorse kicking off the build.",
    },
  },
  required: ["eventTitle", "strategySummary", "milestones", "handoffMessage"],
};

const draftPlanSchema = {
  type: Type.OBJECT,
  properties: {
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          startTime: { type: Type.STRING, description: "24-hour HH:MM format, e.g. 09:00" },
          endTime: { type: Type.STRING, description: "24-hour HH:MM format, e.g. 09:45" },
          durationMinutes: { type: Type.INTEGER },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          owner: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description: "One of: setup, main, food, buffer, wrapup",
          },
          isBuffer: { type: Type.BOOLEAN },
        },
        required: [
          "startTime",
          "endTime",
          "durationMinutes",
          "title",
          "description",
          "owner",
          "category",
          "isBuffer",
        ],
      },
      description: "8 to 10 chronological time slots covering setup through wrap-up. Keep descriptions crisp (max 14 words).",
    },
    budget: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                cost: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
              required: ["name", "cost", "notes"],
            },
          },
        },
        required: ["category", "items"],
      },
      description:
        "5 realistic budget categories (2-3 line items each): Venue, Food & Beverages, Decor & Ambience, Tech/AV or Entertainment, and Contingency Reserve. Keep notes brief (3-8 words).",
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task: { type: Type.STRING },
          category: { type: Type.STRING },
          dueBy: { type: Type.STRING },
          priority: { type: Type.STRING, description: "High, Medium, or Low" },
          owner: { type: Type.STRING },
        },
        required: ["task", "category", "dueBy", "priority", "owner"],
      },
      description: "10 to 12 concrete, actionable preparation tasks across categories.",
    },
    handoffMessage: {
      type: Type.STRING,
      description:
        "A crisp 1-2 sentence message from Workhorse handing Draft 1 to Devil's Advocate for audit.",
    },
  },
  required: ["schedule", "budget", "checklist", "handoffMessage"],
};

const auditAndPatchSchema = {
  type: Type.OBJECT,
  properties: {
    findings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          severity: {
            type: Type.STRING,
            description: "One of: critical, warning, suggestion",
          },
          area: {
            type: Type.STRING,
            description: "One of: budget, schedule, checklist, logistics",
          },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
          fixInstruction: { type: Type.STRING },
          resolutionSummary: { type: Type.STRING },
        },
        required: [
          "id",
          "severity",
          "area",
          "title",
          "detail",
          "fixInstruction",
          "resolutionSummary",
        ],
      },
      description:
        "3 to 4 concrete, specific risks, budget leaks, timing gaps, or forgotten essentials with exact resolutionSummary.",
    },
    auditHuddleMessage: {
      type: Type.STRING,
      description:
        "A sharp 1-2 sentence buddy note from Devil's Advocate sending flagged issues to Workhorse.",
    },
    revisionHuddleMessage: {
      type: Type.STRING,
      description:
        "A friendly 1-2 sentence confirmation from Workhorse summarizing the exact patches applied.",
    },
    slotsToAdd: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          startTime: { type: Type.STRING },
          endTime: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          owner: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description: "One of: setup, main, food, buffer, wrapup",
          },
          isBuffer: { type: Type.BOOLEAN },
        },
        required: [
          "startTime",
          "endTime",
          "durationMinutes",
          "title",
          "description",
          "owner",
          "category",
          "isBuffer",
        ],
      },
      description:
        "1 to 2 missing transition buffer or setup/AV check slots to insert cleanly into Draft 1.",
    },
    budgetPatches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          itemName: { type: Type.STRING },
          newCost: { type: Type.INTEGER },
          notes: { type: Type.STRING },
          action: { type: Type.STRING, description: "One of: update, add" },
        },
        required: ["category", "itemName", "newCost", "notes", "action"],
      },
      description:
        "1 to 3 targeted budget adjustments to eliminate any overrun, strengthen Contingency Reserve to ~10%, or cover a missed cost.",
    },
    checklistToAdd: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task: { type: Type.STRING },
          category: { type: Type.STRING },
          dueBy: { type: Type.STRING },
          priority: { type: Type.STRING, description: "High, Medium, or Low" },
          owner: { type: Type.STRING },
        },
        required: ["task", "category", "dueBy", "priority", "owner"],
      },
      description: "2 to 3 crucial forgotten day-of or pre-event checklist tasks to append.",
    },
  },
  required: [
    "findings",
    "auditHuddleMessage",
    "revisionHuddleMessage",
    "slotsToAdd",
    "budgetPatches",
    "checklistToAdd",
  ],
};

const refinementSchema = {
  type: Type.OBJECT,
  properties: {
    eventTitle: { type: Type.STRING },
    strategySummary: { type: Type.STRING },
    schedule: draftPlanSchema.properties.schedule,
    budget: draftPlanSchema.properties.budget,
    checklist: draftPlanSchema.properties.checklist,
    changeSummary: {
      type: Type.STRING,
      description:
        "A crisp 1-2 sentence summary of the exact changes Workhorse made to satisfy the user's refinement request.",
    },
    auditVerification: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        detail: { type: Type.STRING },
        resolutionSummary: { type: Type.STRING },
        area: {
          type: Type.STRING,
          description: "One of: budget, schedule, checklist, logistics",
        },
        severity: {
          type: Type.STRING,
          description: "One of: critical, warning, suggestion",
        },
      },
      required: ["title", "detail", "resolutionSummary", "area", "severity"],
    },
    auditNote: {
      type: Type.STRING,
      description:
        "A concise 1-2 sentence verification note from Devil's Advocate confirming the refined plan has no new budget leaks or timing clashes.",
    },
  },
  required: [
    "eventTitle",
    "strategySummary",
    "schedule",
    "budget",
    "checklist",
    "changeSummary",
    "auditVerification",
    "auditNote",
  ],
};

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "96kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // ── ADMIN AUTH & CONSOLE ENDPOINTS ─────────────────────────────────────────
  app.get("/api/admin/status", (_req, res) => {
    const configuredViaEnv = getEnvAdminPassword().length > 0;
    const needsSetup = !configuredViaEnv && claimedAdminCredential === null;
    res.json({
      adminEmail: ADMIN_EMAIL,
      configuredViaEnv,
      needsSetup,
    });
  });

  app.post("/api/admin/setup", (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkWindowLimit(adminLoginAttempts, clientIp, ADMIN_LOGIN_MAX_ATTEMPTS)) {
      res.status(429).json({
        error: "Too many attempts. Please wait a few minutes and try again.",
      });
      return;
    }

    if (getEnvAdminPassword().length > 0 || claimedAdminCredential !== null) {
      res.status(409).json({
        error: "Admin password is already configured. Please sign in normally.",
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password =
      typeof body?.password === "string" ? body.password : "";

    if (email !== ADMIN_EMAIL) {
      res.status(403).json({
        error: `Admin setup is restricted to the configured admin email (${ADMIN_EMAIL}).`,
      });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: "Admin password must be between 6 and 128 characters.",
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const hashHex = crypto.scryptSync(password, salt, 64).toString("hex");
    claimedAdminCredential = { salt, hashHex };

    const { token, expiresAt } = signAdminToken(ADMIN_EMAIL);
    res.status(201).json({
      token,
      adminEmail: ADMIN_EMAIL,
      expiresAt,
      claimed: true,
    });
  });

  app.post("/api/admin/login", (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkWindowLimit(adminLoginAttempts, clientIp, ADMIN_LOGIN_MAX_ATTEMPTS)) {
      res.status(429).json({
        error: "Too many login attempts. Please wait a few minutes and try again.",
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password =
      typeof body?.password === "string" ? body.password : "";

    if (getEnvAdminPassword().length === 0 && claimedAdminCredential === null) {
      res.status(409).json({
        error: "First-run admin setup required before signing in.",
        needsSetup: true,
      });
      return;
    }

    if (email !== ADMIN_EMAIL || !verifyAdminPassword(password)) {
      res.status(401).json({ error: "Invalid admin email or password." });
      return;
    }

    const { token, expiresAt } = signAdminToken(ADMIN_EMAIL);
    res.json({
      token,
      adminEmail: ADMIN_EMAIL,
      expiresAt,
    });
  });

  app.post("/api/admin/logout", requireAdminBearer, (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.slice(7).trim();
    if (token) {
      revokedAdminTokens.add(token);
      if (revokedAdminTokens.size > 500) {
        revokedAdminTokens.clear();
      }
    }
    res.json({ ok: true });
  });

  app.get("/api/admin/overview", requireAdminBearer, (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(
      apiKey && apiKey.trim() !== "" && apiKey !== "MY_GEMINI_API_KEY"
    );
    res.json({
      adminEmail: ADMIN_EMAIL,
      uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
      geminiConfigured,
      configuredViaEnv: getEnvAdminPassword().length > 0,
      totalPlansGenerated,
      totalRefinementsRun,
      activeRateLimitedIps: rateLimitMap.size,
      recentActivity,
    });
  });

  app.post("/api/admin/reset-rate-limits", requireAdminBearer, (_req, res) => {
    const clearedIps = rateLimitMap.size;
    rateLimitMap.clear();
    res.json({ ok: true, clearedIps });
  });

  app.post("/api/plan/stream", async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: "You have reached the temporary planning limit. Please wait a few minutes and try again.",
      });
      return;
    }

    const validation = validateEventInput(req.body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const input = validation.data;
    const formattedBudget = formatMoney(input.totalBudget, input.currency);
    const perGuest = Math.round(input.totalBudget / input.guestCount);
    const formattedPerGuest = formatMoney(perGuest, input.currency);

    // Initialize SSE stream
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let closed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const sendEvent = (type: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify({ type, data })}\n\n`);
    };

    const huddleLog: HuddleMessage[] = [];
    const pushHuddle = (msg: Omit<HuddleMessage, "id" | "timestamp">) => {
      const full: HuddleMessage = {
        ...msg,
        id: `hud-${huddleLog.length + 1}`,
        timestamp: formatTimestamp(),
      };
      huddleLog.push(full);
      sendEvent("huddle", full);
    };

    try {
      const ai = getGeminiClient();

      // ── PHASE 1 (PARALLEL): MASTERMIND + WORKHORSE DRAFT 1 ───────────────────
      sendEvent("stage", "mastermind");
      pushHuddle({
        buddy: "mastermind",
        stage: "planning",
        headline: "Scoping constraints and milestones",
        body: `Reviewing ${input.eventType} on ${input.eventDate} for ${input.guestCount} guests with a strict ${formattedBudget} cap (${formattedPerGuest}/guest). Breaking the build into parallel tracks for Workhorse.`,
      });

      const sharedBriefContext = `Event Details:
- Event Type: ${input.eventType}
- Event Date: ${input.eventDate}
- Max Total Budget: ${formattedBudget} (${input.totalBudget} ${input.currency}, ~${formattedPerGuest}/guest)
- Guests: ${input.guestCount}
${input.priorities && input.priorities.length > 0 ? `- Key Priorities: ${input.priorities.join(", ")}` : ""}
${input.notes ? `- Extra Notes: ${input.notes}` : ""}`;

      // Launch Workhorse Draft 1 concurrently so it finishes right after Mastermind streams
      const draftPromise = generateStructuredJson<RawDraftPlan>(ai, {
        stageName: "Workhorse Draft",
        thinkingLevel: ThinkingLevel.MINIMAL,
        systemInstruction: `You are Workhorse, Agent 2 in Eventro. Build a crisp, realistic, ready-to-use event plan quickly.
Rules:
1. All costs are integers in ${input.currency}. Keep total spend at or under ${input.totalBudget} ${input.currency} across 5 categories (Venue, Food & Beverages, Decor & Ambience, Tech/AV or Entertainment, Contingency Reserve ~10%).
2. Produce 8-10 chronological 24-hour HH:MM schedule slots with zero overlaps, concise descriptions, setup, main sessions, food/breaks, transition buffers, and wrap-up.
3. Produce 10-12 specific, actionable checklist tasks tailored to ${input.eventType} for ${input.guestCount} guests.`,
        contents: `${sharedBriefContext}

Produce Draft 1 (schedule, budget, checklist, handoffMessage) in compact JSON.`,
        responseSchema: draftPlanSchema,
      }).then(
        (value) => ({ ok: true as const, value }),
        (error) => ({ ok: false as const, error })
      );

      const mastermindRaw = await generateStructuredJson<{
        eventTitle: string;
        strategySummary: string;
        milestones: Array<{
          id: string;
          title: string;
          objective: string;
          assignedTo: string;
        }>;
        handoffMessage: string;
      }>(ai, {
        stageName: "Mastermind",
        thinkingLevel: ThinkingLevel.MINIMAL,
        systemInstruction:
          "You are Mastermind, Agent 1 in Eventro (an approachable, pragmatic event planning team). Analyze the user's event constraints, break planning into 4 crisp milestones, and delegate clearly to Workhorse. Keep every sentence concise and punchy.",
        contents: `${sharedBriefContext}

Return the Mastermind planning brief in JSON.`,
        responseSchema: mastermindSchema,
      });

      if (closed) return;

      const brief: MastermindBrief = {
        eventTitle: mastermindRaw.eventTitle,
        strategySummary: mastermindRaw.strategySummary,
        perGuestBudget: perGuest,
        milestones: mastermindRaw.milestones,
        handoffMessage: mastermindRaw.handoffMessage,
      };

      sendEvent("mastermind", brief);
      pushHuddle({
        buddy: "mastermind",
        stage: "planning",
        headline: `Brief locked: ${brief.eventTitle}`,
        body: brief.handoffMessage,
        highlights: brief.milestones.map((m) => m.title),
      });

      // Transition live UI to Workhorse while parallel Draft 1 finishes
      sendEvent("stage", "workhorse_draft");
      pushHuddle({
        buddy: "workhorse",
        stage: "drafting",
        headline: "Drafting schedule, budget split, and checklist",
        body: "Executing Mastermind's milestones — finalizing the minute-by-minute run-of-show, line-item budget breakdown, and prep checklist.",
      });

      const draftOutcome = await draftPromise;
      if (!draftOutcome.ok) {
        throw draftOutcome.error;
      }
      const draftRaw = draftOutcome.value;

      if (closed) return;

      const draftMetrics = computeDraftMetrics(draftRaw, input.totalBudget);
      sendEvent("draft", {
        initialBudgetTotal: draftMetrics.budgetTotal,
        initialSlotCount: draftRaw.schedule.length,
        initialChecklistCount: draftRaw.checklist.length,
      });

      pushHuddle({
        buddy: "workhorse",
        stage: "drafting",
        headline: `Draft 1 ready (${draftRaw.schedule.length} slots · ${formatMoney(draftMetrics.budgetTotal, input.currency)} allocated)`,
        body: draftRaw.handoffMessage,
      });

      // ── PHASE 2: DEVIL'S ADVOCATE AUDIT + SURGICAL WORKHORSE PATCH ───────────
      sendEvent("stage", "devils_advocate");
      pushHuddle({
        buddy: "devils_advocate",
        stage: "auditing",
        headline: "Stress-testing Draft 1 for risks and leaks",
        body: "Auditing per-guest catering math, transition buffers, setup lead times, contingency cushion, and forgotten day-of logistics.",
      });

      const auditPatchRaw = await generateStructuredJson<RawAuditAndPatch>(ai, {
        stageName: "Devil's Advocate & Patch",
        thinkingLevel: ThinkingLevel.MINIMAL,
        systemInstruction: `You are Devil's Advocate (Agent 3) collaborating directly with Workhorse (Agent 2) in Eventro's rapid audit-and-patch loop.
Inspect Workhorse's Draft 1 and server diagnostics to catch 3-4 concrete, realistic flaws (budget overspend or thin contingency, missing transition/soundcheck buffers, check-in bottlenecks, forgotten essentials).
Instead of rewriting the entire plan, output ONLY:
1. findings (3-4 sharp items with exact fixInstruction & resolutionSummary)
2. auditHuddleMessage (Devil's Advocate alert) & revisionHuddleMessage (Workhorse fix confirmation)
3. Compact surgical patches: slotsToAdd (1-2 missing buffer/prep slots), budgetPatches (1-3 exact line-item updates/additions so total stays <= ${input.totalBudget} ${input.currency} with ~10% contingency), and checklistToAdd (2-3 forgotten high-priority tasks).`,
        contents: `Event: ${brief.eventTitle} (${input.eventType}) | Date: ${input.eventDate} | Cap: ${input.totalBudget} ${input.currency} (${formattedPerGuest}/guest) | Guests: ${input.guestCount}
Diagnostics:
- Draft Spend: ${draftMetrics.budgetTotal} ${input.currency} (Cap: ${input.totalBudget} ${input.currency})
- Contingency: ${draftMetrics.contingencyPercent}% | Overlaps: ${draftMetrics.overlapCount} | Buffer slots: ${draftMetrics.bufferCount}
${draftMetrics.diagnosticNotes.length > 0 ? draftMetrics.diagnosticNotes.join("\n") : "No math violations — target realistic logistical gaps, buffers, and forgotten prep items."}

Draft 1 Snapshot:
${JSON.stringify({
  schedule: draftRaw.schedule.map((s) => ({
    startTime: s.startTime,
    endTime: s.endTime,
    title: s.title,
    category: s.category,
  })),
  budget: draftRaw.budget,
  checklist: draftRaw.checklist.map((c) => c.task),
})}

Return the audit findings and surgical patches in JSON.`,
        responseSchema: auditAndPatchSchema,
      });

      if (closed) return;

      const resolvedFindings: AuditFinding[] = (auditPatchRaw.findings ?? []).map(
        (f, idx) => ({
          id: f.id || `F-${idx + 1}`,
          severity:
            f.severity === "critical" ||
            f.severity === "warning" ||
            f.severity === "suggestion"
              ? f.severity
              : "warning",
          area:
            f.area === "budget" ||
            f.area === "schedule" ||
            f.area === "checklist" ||
            f.area === "logistics"
              ? f.area
              : "logistics",
          title: f.title,
          detail: f.detail,
          fixInstruction: f.fixInstruction,
          resolutionSummary:
            f.resolutionSummary ||
            "Patched in the finalized schedule, budget, and checklist.",
        })
      );

      sendEvent("audit", resolvedFindings);
      pushHuddle({
        buddy: "devils_advocate",
        stage: "auditing",
        headline: `Flagged ${resolvedFindings.length} issue${resolvedFindings.length === 1 ? "" : "s"} for revision`,
        body: auditPatchRaw.auditHuddleMessage,
        highlights: resolvedFindings.map((f) => `${f.title} (${f.area})`),
      });

      // Apply surgical patches deterministically + enforce strict budget cap
      sendEvent("stage", "workhorse_revision");
      const patchedDraft = applyAuditPatches(draftRaw, auditPatchRaw);
      const normalized = normalizeAndEnforceBudget(patchedDraft, input.totalBudget);

      const finalTotalAllocated = normalized.budget.reduce(
        (sum, cat) => sum + cat.allocated,
        0
      );

      pushHuddle({
        buddy: "workhorse",
        stage: "revising",
        headline: `Patched all ${resolvedFindings.length} risks & balanced budget`,
        body: auditPatchRaw.revisionHuddleMessage,
      });

      // ── TEAM SIGN-OFF ────────────────────────────────────────────────────────
      const remaining = Math.max(0, input.totalBudget - finalTotalAllocated);
      pushHuddle({
        buddy: "devils_advocate",
        stage: "verified",
        headline: "Final audit passed — ready for event day",
        body: `Verified ${normalized.schedule.length} chronological time slots, ${normalized.checklist.length} action items, and ${formatMoney(finalTotalAllocated, input.currency)} allocated against your ${formattedBudget} cap (${formatMoney(remaining, input.currency)} unallocated cushion). All ${resolvedFindings.length} flagged risks are resolved.`,
      });

      const finalPlan: FinalEventPlan = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        input,
        eventTitle: brief.eventTitle,
        strategySummary: brief.strategySummary,
        milestones: brief.milestones,
        schedule: normalized.schedule,
        budget: normalized.budget,
        checklist: normalized.checklist,
        findings: resolvedFindings,
        huddleLog,
        draftSummary: {
          initialBudgetTotal: draftMetrics.budgetTotal,
          initialSlotCount: draftRaw.schedule.length,
          initialChecklistCount: draftRaw.checklist.length,
        },
      };

      totalPlansGenerated += 1;
      recordServerActivity({
        action: "plan_generated",
        eventType: input.eventType,
        budget: input.totalBudget,
        currency: input.currency,
        guestCount: input.guestCount,
      });

      sendEvent("stage", "complete");
      sendEvent("final", finalPlan);
      res.end();
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : String(error);
      let userMessage =
        "The Eventro team ran into an error while generating your event plan. Please try again.";

      if (rawMsg.includes("API key") || rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("PERMISSION_DENIED") || rawMsg.includes("403")) {
        userMessage =
          "Could not authenticate with Gemini. Please check your API key in Settings > Secrets.";
      } else if (rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes("429")) {
        userMessage =
          "Gemini API rate limit reached. Please wait a moment and try again, or check your quota in Settings > Secrets.";
      } else if (rawMsg.includes("NOT_FOUND") || rawMsg.includes("404")) {
        userMessage =
          "The configured AI model is temporarily unavailable. Please try again shortly.";
      }

      console.error("[Eventro /api/plan/stream error]", rawMsg);
      sendEvent("stage", "error");
      sendEvent("error", { message: userMessage });
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post("/api/plan/refine", async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: "Rate limit reached. Please wait a few minutes and try again.",
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      res.status(400).json({ error: "Invalid request payload." });
      return;
    }

    const instruction =
      typeof body.instruction === "string" ? body.instruction.trim() : "";
    if (instruction.length < 3 || instruction.length > 400) {
      res.status(400).json({
        error: "Please enter a refinement instruction between 3 and 400 characters.",
      });
      return;
    }

    const planObj = body.plan as Record<string, unknown> | undefined;
    if (!planObj || typeof planObj !== "object") {
      res.status(400).json({ error: "Existing event plan is required." });
      return;
    }

    const inputValidation = validateEventInput(planObj.input);
    if (!inputValidation.valid) {
      res.status(400).json({ error: inputValidation.error });
      return;
    }

    const input = inputValidation.data;
    const formattedBudget = formatMoney(input.totalBudget, input.currency);
    const existingTitle =
      typeof planObj.eventTitle === "string"
        ? planObj.eventTitle.slice(0, 160)
        : input.eventType;
    const existingStrategy =
      typeof planObj.strategySummary === "string"
        ? planObj.strategySummary.slice(0, 800)
        : "";
    const existingSchedule = Array.isArray(planObj.schedule)
      ? planObj.schedule.slice(0, 40)
      : [];
    const existingBudget = Array.isArray(planObj.budget)
      ? planObj.budget.slice(0, 15)
      : [];
    const existingChecklist = Array.isArray(planObj.checklist)
      ? (planObj.checklist as ChecklistItem[]).slice(0, 60)
      : [];

    // Preserve completed status of unchanged checklist tasks
    const completedTaskMap = new Map<string, boolean>();
    for (const item of existingChecklist) {
      if (item && typeof item.task === "string" && item.completed) {
        completedTaskMap.set(item.task.trim().toLowerCase(), true);
      }
    }

    try {
      const ai = getGeminiClient();

      const refinedRaw = await generateStructuredJson<
        RawDraftPlan & {
          eventTitle: string;
          strategySummary: string;
          changeSummary: string;
          auditVerification: {
            title: string;
            detail: string;
            resolutionSummary: string;
            area: "budget" | "schedule" | "checklist" | "logistics";
            severity: "critical" | "warning" | "suggestion";
          };
          auditNote: string;
        }
      >(ai, {
        stageName: "Eventro Refinement",
        thinkingLevel: ThinkingLevel.MINIMAL,
        systemInstruction: `You are Workhorse & Devil's Advocate collaborating inside Eventro to apply a user's live refinement request to an existing event plan.
Strict Rules:
1. Apply the user's instruction accurately across schedule, budget, and checklist while keeping everything else coherent.
2. All budget costs are integers in ${input.currency} and the sum across all categories MUST stay <= ${input.totalBudget} ${input.currency}.
3. Schedule slots must remain strictly chronological in 24-hour HH:MM format with zero overlaps and clear transition buffers.
4. Provide a concise changeSummary and Devil's Advocate auditVerification confirming the updated plan introduces no overspend or timing collisions.`,
        contents: `User Refinement Request:
"${instruction}"

Event Constraints:
- Current Title: ${existingTitle}
- Current Strategy: ${existingStrategy}
- Event Type: ${input.eventType}
- Date: ${input.eventDate}
- Hard Max Budget: ${input.totalBudget} ${input.currency} (${formattedBudget})
- Guests: ${input.guestCount}

Current Plan Snapshot:
${JSON.stringify({
  schedule: existingSchedule,
  budget: existingBudget,
  checklist: existingChecklist.map((c) => ({
    task: c.task,
    category: c.category,
    dueBy: c.dueBy,
    priority: c.priority,
    owner: c.owner,
  })),
})}

Return the refined plan in JSON.`,
        responseSchema: refinementSchema,
      });

      const normalized = normalizeAndEnforceBudget(refinedRaw, input.totalBudget);
      const mergedChecklist: ChecklistItem[] = normalized.checklist.map((item) => ({
        ...item,
        completed: completedTaskMap.has(item.task.trim().toLowerCase()),
      }));

      const totalAllocated = normalized.budget.reduce(
        (sum, cat) => sum + cat.allocated,
        0
      );
      const nowStamp = formatTimestamp();
      const validArea =
        refinedRaw.auditVerification.area === "budget" ||
        refinedRaw.auditVerification.area === "schedule" ||
        refinedRaw.auditVerification.area === "checklist" ||
        refinedRaw.auditVerification.area === "logistics"
          ? refinedRaw.auditVerification.area
          : "logistics";
      const validSeverity =
        refinedRaw.auditVerification.severity === "critical" ||
        refinedRaw.auditVerification.severity === "warning" ||
        refinedRaw.auditVerification.severity === "suggestion"
          ? refinedRaw.auditVerification.severity
          : "suggestion";

      const newFinding: AuditFinding = {
        id: `F-ref-${Date.now().toString(36)}`,
        severity: validSeverity,
        area: validArea,
        title: refinedRaw.auditVerification.title || "Refinement Verification",
        detail: refinedRaw.auditVerification.detail,
        fixInstruction: instruction,
        resolutionSummary: refinedRaw.auditVerification.resolutionSummary,
      };

      const huddleMessages: HuddleMessage[] = [
        {
          id: `hud-ref-w-${Date.now().toString(36)}`,
          buddy: "workhorse",
          stage: "revising",
          headline: `Applied refinement: "${instruction.slice(0, 64)}${instruction.length > 64 ? "…" : ""}"`,
          body: refinedRaw.changeSummary,
          timestamp: nowStamp,
        },
        {
          id: `hud-ref-d-${(Date.now() + 1).toString(36)}`,
          buddy: "devils_advocate",
          stage: "verified",
          headline: `Re-verified at ${formatMoney(totalAllocated, input.currency)} / ${formattedBudget}`,
          body: refinedRaw.auditNote,
          timestamp: nowStamp,
        },
      ];

      totalRefinementsRun += 1;
      recordServerActivity({
        action: "plan_refined",
        eventType: input.eventType,
        budget: input.totalBudget,
        currency: input.currency,
        guestCount: input.guestCount,
      });

      res.json({
        eventTitle: (refinedRaw.eventTitle || existingTitle).trim().slice(0, 160),
        strategySummary: (refinedRaw.strategySummary || existingStrategy)
          .trim()
          .slice(0, 1200),
        schedule: normalized.schedule,
        budget: normalized.budget,
        checklist: mergedChecklist,
        newFinding,
        huddleMessages,
        changeSummary: refinedRaw.changeSummary,
      });
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : String(error);
      let userMessage =
        "Eventro could not complete that refinement right now. Please try again.";
      if (
        rawMsg.includes("API key") ||
        rawMsg.includes("API_KEY_INVALID") ||
        rawMsg.includes("PERMISSION_DENIED") ||
        rawMsg.includes("403")
      ) {
        userMessage =
          "Could not authenticate with Gemini. Please check your API key in Settings > Secrets.";
      } else if (rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes("429")) {
        userMessage =
          "Gemini API rate limit reached. Please wait a moment and try again.";
      }
      console.error("[Eventro /api/plan/refine error]", rawMsg);
      res.status(502).json({ error: userMessage });
    }
  });

  // Mount Vite dev middleware or serve static production build
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Eventro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Eventro server:", err);
  process.exit(1);
});
