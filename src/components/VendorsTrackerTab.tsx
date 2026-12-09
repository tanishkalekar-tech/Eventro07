import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Cloud,
  Pencil,
  Plus,
  Store,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  BudgetCategory,
  CurrencyCode,
  VendorRecord,
  VendorStatus,
} from "../types/eventPlan";
import { formatCurrency } from "../utils/formatters";

interface VendorsTrackerTabProps {
  vendors: VendorRecord[];
  budgetCategories: BudgetCategory[];
  totalBudget: number;
  currency: CurrencyCode;
  isCloudSynced: boolean;
  isLoading: boolean;
  onAddVendor: (
    vendor: Omit<VendorRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => Promise<void> | void;
  onUpdateStatus: (vendorId: string, status: VendorStatus) => Promise<void> | void;
  onUpdateVendor: (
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
  onSignIn?: () => void;
  onNotify: (msg: string) => void;
}

const VENDOR_STATUSES: VendorStatus[] = [
  "Researching",
  "Quoted",
  "Booked",
  "Paid",
];

export function VendorsTrackerTab({
  vendors,
  budgetCategories,
  totalBudget,
  currency,
  isCloudSynced,
  isLoading,
  onAddVendor,
  onUpdateStatus,
  onUpdateVendor,
  onDeleteVendor,
  onSignIn,
  onNotify,
}: VendorsTrackerTabProps) {
  const defaultCategory = budgetCategories[0]?.category || "Venue";
  const [filter, setFilter] = useState<"all" | VendorStatus>("all");

  // Add form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState(defaultCategory);
  const [quotedCost, setQuotedCost] = useState<number>(0);
  const [depositPaid, setDepositPaid] = useState<number>(0);
  const [status, setStatus] = useState<VendorStatus>("Quoted");
  const [contactNote, setContactNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Inline edit state (commits only on explicit Save click)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuoted, setEditQuoted] = useState<number>(0);
  const [editDeposit, setEditDeposit] = useState<number>(0);
  const [editNote, setEditNote] = useState<string>("");

  const categoryChoices = useMemo(() => {
    const names = budgetCategories.map((c) => c.category);
    if (!names.includes("Other")) names.push("Other");
    return names;
  }, [budgetCategories]);

  useEffect(() => {
    if (!categoryChoices.includes(category)) {
      setCategory(defaultCategory);
    }
  }, [categoryChoices, category, defaultCategory]);

  const metrics = useMemo(() => {
    let totalQuoted = 0;
    let totalDeposits = 0;
    let bookedOrPaid = 0;

    for (const v of vendors) {
      totalQuoted += Math.max(0, v.quotedCost);
      totalDeposits += Math.max(0, v.depositPaid);
      if (v.status === "Booked" || v.status === "Paid") {
        bookedOrPaid += 1;
      }
    }

    return {
      totalQuoted,
      totalDeposits,
      balanceDue: Math.max(0, totalQuoted - totalDeposits),
      bookedOrPaid,
    };
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    if (filter === "all") return vendors;
    return vendors.filter((v) => v.status === filter);
  }, [vendors, filter]);

  const quotesExceedBudget = metrics.totalQuoted > totalBudget;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      const trimmed = name.trim();
      await onAddVendor({
        name: trimmed,
        category: category || defaultCategory,
        quotedCost: Math.max(0, quotedCost),
        depositPaid: Math.max(0, depositPaid),
        status,
        contactNote: contactNote.trim(),
      });
      setName("");
      setQuotedCost(0);
      setDepositPaid(0);
      setContactNote("");
      onNotify(`Added vendor ${trimmed}`);
    } catch {
      onNotify("Could not save vendor right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (v: VendorRecord) => {
    setEditingId(v.id);
    setEditQuoted(v.quotedCost);
    setEditDeposit(v.depositPaid);
    setEditNote(v.contactNote);
  };

  const saveEditing = async (v: VendorRecord) => {
    try {
      await onUpdateVendor(v.id, {
        name: v.name,
        category: v.category,
        quotedCost: Math.max(0, editQuoted),
        depositPaid: Math.max(0, editDeposit),
        status: v.status,
        contactNote: editNote.trim(),
      });
      setEditingId(null);
      onNotify(`Updated ${v.name}`);
    } catch {
      onNotify("Could not update vendor details right now.");
    }
  };

  return (
    <div id="vendors" className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white">
            🏪 Vendor Quotes & Deposit Tracker
          </h3>
          <p className="text-xs sm:text-sm text-slate-400">
            Compare real vendor quotes and deposits paid against your{" "}
            <span className="font-mono font-semibold text-white tabular-nums">
              {formatCurrency(totalBudget, currency)}
            </span>{" "}
            budget ceiling.
          </p>
        </div>

        <span
          className={`text-xs font-semibold tabular-nums ${
            quotesExceedBudget ? "text-rose-400" : "text-[#5BC0DE]"
          }`}
        >
          {quotesExceedBudget
            ? `⚠️ Quotes exceed budget by ${formatCurrency(
                metrics.totalQuoted - totalBudget,
                currency
              )}`
            : `✅ ${formatCurrency(
                Math.max(0, totalBudget - metrics.totalQuoted),
                currency
              )} unquoted headroom`}
        </span>
      </div>

      {!isCloudSynced && onSignIn && (
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 text-xs">
          <div className="flex items-center gap-2.5 text-slate-200">
            <Cloud className="w-4 h-4 text-[#5BC0DE] shrink-0" />
            <span>
              ☁️ Vendor quotes are stored locally right now. Sign in with Google to persist them in your cloud workspace.
            </span>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-3.5 py-1.5 rounded-xl font-bold text-[#0B132B] bg-[#5BC0DE] hover:bg-[#74CBE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ☁️ Sync to Cloud
          </button>
        </div>
      )}

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Store className="w-3.5 h-3.5 text-[#F4D6B0]" />
            🧾 Total Quoted
          </div>
          <p
            className={`text-lg font-extrabold font-mono tabular-nums mt-1 ${
              quotesExceedBudget ? "text-rose-400" : "text-white"
            }`}
          >
            {formatCurrency(metrics.totalQuoted, currency)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Wallet className="w-3.5 h-3.5 text-[#5BC0DE]" />
            💳 Deposits Paid
          </div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-[#5BC0DE] mt-1">
            {formatCurrency(metrics.totalDeposits, currency)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="text-xs text-slate-400">⏳ Balance Due</div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-[#F59E0B] mt-1">
            {formatCurrency(metrics.balanceDue, currency)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="text-xs text-slate-400">📌 Locked Vendors</div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-[#F4D6B0] mt-1">
            {metrics.bookedOrPaid}{" "}
            <span className="text-xs font-normal text-slate-500">
              / {vendors.length}
            </span>
          </p>
        </div>
      </div>

      {/* Add Vendor Inline Form */}
      <form
        onSubmit={handleAddSubmit}
        className="no-print bg-[#0B132B]/78 border border-[#3A506B]/65 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Vendor / Supplier
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., SoundCraft AV"
            className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-10 px-2.5 text-sm glass-input rounded-xl cursor-pointer"
          >
            {categoryChoices.map((cat) => (
              <option key={cat} value={cat} className="bg-[#0B132B]">
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Quoted ({currency})
          </label>
          <input
            type="number"
            min={0}
            step={50}
            value={quotedCost || ""}
            onChange={(e) =>
              setQuotedCost(Math.max(0, parseInt(e.target.value, 10) || 0))
            }
            placeholder="0"
            className="w-full h-10 px-3 text-sm font-mono tabular-nums glass-input rounded-xl"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Deposit Paid
          </label>
          <input
            type="number"
            min={0}
            step={50}
            value={depositPaid || ""}
            onChange={(e) =>
              setDepositPaid(Math.max(0, parseInt(e.target.value, 10) || 0))
            }
            placeholder="0"
            className="w-full h-10 px-3 text-sm font-mono tabular-nums glass-input rounded-xl"
          />
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Stage
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as VendorStatus)}
            className="w-full h-10 px-2 text-xs glass-input rounded-xl cursor-pointer"
          >
            {VENDOR_STATUSES.map((st) => (
              <option key={st} value={st} className="bg-[#0B132B]">
                {st}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:bg-[#74CBE5] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Vendor
          </button>
        </div>
        <div className="sm:col-span-12">
          <input
            type="text"
            maxLength={160}
            value={contactNote}
            onChange={(e) => setContactNote(e.target.value)}
            placeholder="Optional contact person, delivery time, or invoice terms..."
            className="w-full h-9 px-3 text-xs glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
      </form>

      {/* Filter Bar */}
      <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-[#0B132B]/85 border border-[#3A506B]/65 rounded-xl w-fit">
        {(["all", ...VENDOR_STATUSES] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === st
                ? "bg-[#3A506B] text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {st === "all" ? "All Vendors" : st}
          </button>
        ))}
      </div>

      {/* Vendor List */}
      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-16 rounded-2xl bg-[#0B132B]/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredVendors.length === 0 ? (
        <div className="py-10 text-center rounded-2xl bg-[#0B132B]/55 border border-[#3A506B]/55 space-y-1">
          <p className="text-sm font-medium text-slate-300">
            {vendors.length === 0
              ? "No vendor quotes tracked yet"
              : "No vendors in this stage"}
          </p>
          <p className="text-xs text-slate-500">
            Log caterers, AV teams, decorators, or venue quotes above to track deposits and stay inside budget.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filteredVendors.map((vendor) => {
            const isEditing = editingId === vendor.id;
            const balance = Math.max(0, vendor.quotedCost - vendor.depositPaid);

            return (
              <li
                key={vendor.id}
                className="p-4 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60 hover:border-[#5BC0DE]/50 space-y-3 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h4 className="text-sm font-bold text-white">
                        {vendor.name}
                      </h4>
                      <span className="text-xs text-[#5BC0DE] font-medium">
                        · {vendor.category}
                      </span>
                    </div>
                    {!isEditing && vendor.contactNote && (
                      <p className="text-xs text-slate-400">
                        {vendor.contactNote}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {!isEditing && (
                      <div className="text-right font-mono tabular-nums text-xs">
                        <div className="text-sm font-bold text-white">
                          {formatCurrency(vendor.quotedCost, currency)}
                        </div>
                        <div className="text-slate-400">
                          Paid {formatCurrency(vendor.depositPaid, currency)} · Due{" "}
                          <span className="text-[#F4D6B0]">
                            {formatCurrency(balance, currency)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1 p-0.5 bg-[#0B132B]/90 border border-[#3A506B]/60 rounded-xl">
                      {VENDOR_STATUSES.map((st) => {
                        const active = vendor.status === st;
                        const activeClass =
                          st === "Paid"
                            ? "bg-[#5BC0DE]/25 text-[#5BC0DE]"
                            : st === "Booked"
                            ? "bg-[#F4D6B0]/20 text-[#F4D6B0]"
                            : st === "Quoted"
                            ? "bg-[#D97706]/25 text-[#F4D6B0]"
                            : "bg-[#3A506B] text-slate-100";
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              if (!active) onUpdateStatus(vendor.id, st);
                            }}
                            className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                              active
                                ? activeClass
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>

                    <div className="no-print flex items-center gap-1">
                      {!isEditing && (
                        <button
                          type="button"
                          aria-label={`Edit ${vendor.name}`}
                          onClick={() => startEditing(vendor)}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${vendor.name}`}
                        onClick={() => {
                          onDeleteVendor(vendor.id);
                          onNotify(`Removed ${vendor.name}`);
                        }}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {isEditing && (
                  <div className="pt-3 border-t border-[#3A506B]/55 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Quoted Cost
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={editQuoted}
                        onChange={(e) =>
                          setEditQuoted(Math.max(0, parseInt(e.target.value, 10) || 0))
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums glass-input rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Deposit Paid
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={editDeposit}
                        onChange={(e) =>
                          setEditDeposit(Math.max(0, parseInt(e.target.value, 10) || 0))
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums glass-input rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Contact / Note
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="w-full h-9 px-2.5 text-xs glass-input rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void saveEditing(vendor)}
                        className="flex-1 h-9 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-bold text-[#0B132B] bg-[#5BC0DE] hover:bg-[#74CBE5] rounded-lg cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel edit"
                        className="h-9 px-2.5 text-slate-200 bg-[#3A506B] hover:bg-[#496382] rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
