import React, { useMemo, useState } from "react";
import {
  Check,
  Cloud,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  Utensils,
} from "lucide-react";
import type { GuestRecord, GuestRsvpStatus } from "../types/eventPlan";

interface GuestsTrackerTabProps {
  guests: GuestRecord[];
  targetGuests: number;
  isCloudSynced: boolean;
  isLoading: boolean;
  onAddGuest: (
    guest: Omit<GuestRecord, "id" | "ownerId" | "eventId" | "createdAt" | "updatedAt">
  ) => Promise<void> | void;
  onUpdateRsvp: (guestId: string, status: GuestRsvpStatus) => Promise<void> | void;
  onToggleCheckIn: (guestId: string, checkedIn: boolean) => Promise<void> | void;
  onDeleteGuest: (guestId: string) => Promise<void> | void;
  onSignIn?: () => void;
  onNotify: (msg: string) => void;
}

type GuestFilterMode = "all" | GuestRsvpStatus | "dietary";

const RSVP_OPTIONS: GuestRsvpStatus[] = ["Invited", "Confirmed", "Declined"];

export function GuestsTrackerTab({
  guests,
  targetGuests,
  isCloudSynced,
  isLoading,
  onAddGuest,
  onUpdateRsvp,
  onToggleCheckIn,
  onDeleteGuest,
  onSignIn,
  onNotify,
}: GuestsTrackerTabProps) {
  const [filter, setFilter] = useState<GuestFilterMode>("all");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [group, setGroup] = useState("General");
  const [rsvpStatus, setRsvpStatus] = useState<GuestRsvpStatus>("Confirmed");
  const [plusOnes, setPlusOnes] = useState(0);
  const [dietaryNote, setDietaryNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const stats = useMemo(() => {
    let confirmedHeadcount = 0;
    let invitedHeadcount = 0;
    let declinedCount = 0;
    let checkedInHeadcount = 0;
    let dietaryCount = 0;

    for (const g of guests) {
      const partySize = 1 + Math.max(0, g.plusOnes);
      if (g.rsvpStatus === "Confirmed") confirmedHeadcount += partySize;
      if (g.rsvpStatus === "Invited") invitedHeadcount += partySize;
      if (g.rsvpStatus === "Declined") declinedCount += 1;
      if (g.checkedIn) checkedInHeadcount += partySize;
      if (g.dietaryNote.trim().length > 0) dietaryCount += 1;
    }

    return {
      confirmedHeadcount,
      invitedHeadcount,
      declinedCount,
      checkedInHeadcount,
      dietaryCount,
    };
  }, [guests]);

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (filter === "dietary" && !g.dietaryNote.trim()) return false;
      if (
        (filter === "Invited" ||
          filter === "Confirmed" ||
          filter === "Declined") &&
        g.rsvpStatus !== filter
      ) {
        return false;
      }
      if (q) {
        const hay = `${g.name} ${g.group} ${g.dietaryNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [guests, filter, search]);

  const capacityPct =
    targetGuests > 0
      ? Math.min(100, Math.round((stats.confirmedHeadcount / targetGuests) * 100))
      : 0;
  const isOverCapacity = stats.confirmedHeadcount > targetGuests;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      const trimmed = name.trim();
      await onAddGuest({
        name: trimmed,
        group: group.trim() || "General",
        rsvpStatus,
        plusOnes: Math.min(10, Math.max(0, plusOnes)),
        dietaryNote: dietaryNote.trim(),
        checkedIn: false,
      });
      setName("");
      setPlusOnes(0);
      setDietaryNote("");
      onNotify(`Added ${trimmed} to guest list`);
    } catch {
      onNotify("Could not save guest right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="guests" className="p-5 sm:p-6 space-y-5">
      {/* Header + Capacity Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white">
            🎟️ Guest RSVP & Check-In Tracker
          </h3>
          <p className="text-xs sm:text-sm text-slate-400">
            Track confirmed headcount, plus-ones, dietary requirements, and day-of arrivals against your {targetGuests.toLocaleString("en-US")}-guest plan.
          </p>
        </div>

        <div className="w-full md:w-72 space-y-1.5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium text-slate-300">
              Confirmed vs Target
            </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                isOverCapacity ? "text-[#F59E0B]" : "text-[#5BC0DE]"
              }`}
            >
              {stats.confirmedHeadcount} / {targetGuests} ({capacityPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#0B132B]/90 rounded-full overflow-hidden border border-[#3A506B]/65">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverCapacity
                  ? "bg-gradient-to-r from-[#D97706] to-rose-400"
                  : "bg-gradient-to-r from-[#F4D6B0] to-[#5BC0DE]"
              }`}
              style={{ width: `${capacityPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Sync Prompt when working locally */}
      {!isCloudSynced && onSignIn && (
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#5BC0DE]/12 border border-[#5BC0DE]/35 text-xs">
          <div className="flex items-center gap-2.5 text-slate-200">
            <Cloud className="w-4 h-4 text-[#5BC0DE] shrink-0" />
            <span>
              ☁️ Guest RSVPs are currently saved in this browser. Sign in with Google to sync them to your cloud database.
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

      {/* Compact Metric Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Users className="w-3.5 h-3.5 text-[#5BC0DE]" />
            ✅ Confirmed Guests
          </div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-white mt-1">
            {stats.confirmedHeadcount}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <UserCheck className="w-3.5 h-3.5 text-[#F4D6B0]" />
            🎉 Checked In Today
          </div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-[#5BC0DE] mt-1">
            {stats.checkedInHeadcount}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Utensils className="w-3.5 h-3.5 text-[#D97706]" />
            🍽️ Dietary Notes
          </div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-[#F4D6B0] mt-1">
            {stats.dietaryCount}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60">
          <div className="text-xs text-slate-400">📩 Awaiting / Declined</div>
          <p className="text-lg font-extrabold font-mono tabular-nums text-slate-200 mt-1">
            {stats.invitedHeadcount}{" "}
            <span className="text-xs font-normal text-slate-500">
              / {stats.declinedCount}
            </span>
          </p>
        </div>
      </div>

      {/* Add Guest Inline Form */}
      <form
        onSubmit={handleSubmit}
        className="no-print bg-[#0B132B]/78 border border-[#3A506B]/65 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Guest Name
          </label>
          <input
            type="text"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Priya Nair"
            className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Group
          </label>
          <input
            type="text"
            maxLength={60}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder="VIP, Speakers..."
            className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            RSVP
          </label>
          <select
            value={rsvpStatus}
            onChange={(e) => setRsvpStatus(e.target.value as GuestRsvpStatus)}
            className="w-full h-10 px-2.5 text-sm glass-input rounded-xl cursor-pointer"
          >
            {RSVP_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="bg-[#0B132B]">
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            +1s
          </label>
          <input
            type="number"
            min={0}
            max={10}
            value={plusOnes}
            onChange={(e) =>
              setPlusOnes(Math.min(10, Math.max(0, parseInt(e.target.value, 10) || 0)))
            }
            className="w-full h-10 px-2.5 text-sm font-mono tabular-nums glass-input rounded-xl"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Dietary Note
          </label>
          <input
            type="text"
            maxLength={120}
            value={dietaryNote}
            onChange={(e) => setDietaryNote(e.target.value)}
            placeholder="Vegan, nut allergy..."
            className="w-full h-10 px-3 text-sm glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold text-[#0B132B] bg-[#D97706] hover:bg-[#EA8C1E] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Guest
          </button>
        </div>
      </form>

      {/* Filter & Search Bar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B132B]/85 border border-[#3A506B]/65 rounded-xl w-fit">
          {(
            [
              { id: "all", label: "All" },
              { id: "Confirmed", label: "Confirmed" },
              { id: "Invited", label: "Invited" },
              { id: "Declined", label: "Declined" },
              { id: "dietary", label: "Dietary Notes" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guests or notes..."
            className="w-full h-9 pl-9 pr-3 text-xs glass-input rounded-xl placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Guest List */}
      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-14 rounded-2xl bg-[#0B132B]/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredGuests.length === 0 ? (
        <div className="py-10 text-center rounded-2xl bg-[#0B132B]/55 border border-[#3A506B]/55 space-y-1">
          <p className="text-sm font-medium text-slate-300">
            {guests.length === 0
              ? "No guests added yet"
              : "No guests match this filter"}
          </p>
          <p className="text-xs text-slate-500">
            {guests.length === 0
              ? "Add VIPs, speakers, or attendees above to track RSVPs and day-of check-ins."
              : "Try clearing your search or selecting All."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredGuests.map((guest) => {
            const partyTotal = 1 + Math.max(0, guest.plusOnes);
            return (
              <li
                key={guest.id}
                className="p-3.5 rounded-2xl bg-[#0B132B]/75 border border-[#3A506B]/60 hover:border-[#5BC0DE]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={guest.checkedIn}
                    aria-label={`Check in ${guest.name}`}
                    onClick={() => onToggleCheckIn(guest.id, !guest.checkedIn)}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      guest.checkedIn
                        ? "bg-[#5BC0DE] border-[#5BC0DE] text-[#0B132B]"
                        : "bg-[#0B132B] border-[#3A506B] hover:border-[#5BC0DE]"
                    }`}
                  >
                    {guest.checkedIn && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-semibold text-white">
                        {guest.name}
                      </span>
                      <span className="text-xs text-slate-400">
                        · {guest.group || "General"}
                      </span>
                      {guest.plusOnes > 0 && (
                        <span className="text-xs font-mono tabular-nums text-[#5BC0DE]">
                          +{guest.plusOnes} ({partyTotal} total)
                        </span>
                      )}
                    </div>
                    {guest.dietaryNote && (
                      <p className="text-xs text-[#F4D6B0] mt-0.5">
                        Dietary: {guest.dietaryNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <div className="flex items-center gap-1 p-0.5 bg-[#0B132B]/90 border border-[#3A506B]/60 rounded-xl">
                    {RSVP_OPTIONS.map((st) => {
                      const active = guest.rsvpStatus === st;
                      const activeColor =
                        st === "Confirmed"
                          ? "bg-[#5BC0DE]/22 text-[#5BC0DE]"
                          : st === "Declined"
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-[#F4D6B0]/20 text-[#F4D6B0]";
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            if (!active) onUpdateRsvp(guest.id, st);
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            active
                              ? activeColor
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-label={`Remove ${guest.name}`}
                    onClick={() => {
                      onDeleteGuest(guest.id);
                      onNotify(`Removed ${guest.name}`);
                    }}
                    className="no-print p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
