import type { BuddyId } from "../types/eventPlan";

export interface BuddyMeta {
  id: BuddyId;
  name: string;
  numberLabel: string;
  role: string;
  shortDesc: string;
  inkClass: string;
  softBgClass: string;
  borderClass: string;
  glowClass: string;
  accentHex: string;
}

export const BUDDY_META: Record<BuddyId, BuddyMeta> = {
  mastermind: {
    id: "mastermind",
    name: "Mastermind",
    numberLabel: "Step 01",
    role: "The Strategist",
    shortDesc:
      "Breaks constraints into clear operational phases, sets per-guest guardrails, and delegates execution tracks to Workhorse.",
    inkClass: "text-[#F4D6B0]",
    softBgClass: "bg-[#F4D6B0]/15",
    borderClass: "border-[#F4D6B0]/35",
    glowClass: "agent-glow-sand",
    accentHex: "#F4D6B0",
  },
  workhorse: {
    id: "workhorse",
    name: "Workhorse",
    numberLabel: "Step 02 & 04",
    role: "The Executor",
    shortDesc:
      "Builds the conflict-free schedule, splits every dollar across categories, and applies revisions requested by Devil's Advocate.",
    inkClass: "text-[#5BC0DE]",
    softBgClass: "bg-[#5BC0DE]/15",
    borderClass: "border-[#5BC0DE]/35",
    glowClass: "agent-glow-sky",
    accentHex: "#5BC0DE",
  },
  devils_advocate: {
    id: "devils_advocate",
    name: "Devil's Advocate",
    numberLabel: "Step 03",
    role: "The Risk Auditor",
    shortDesc:
      "Stress-tests timings, budget margins, and guest bottlenecks—sending flagged flaws back for automated revision before sign-off.",
    inkClass: "text-[#F59E0B]",
    softBgClass: "bg-[#D97706]/20",
    borderClass: "border-[#D97706]/45",
    glowClass: "agent-glow-amber",
    accentHex: "#D97706",
  },
};

interface BuddyAvatarProps {
  buddy: BuddyId;
  size?: "sm" | "md" | "lg";
  active?: boolean;
}

export function BuddyAvatar({
  buddy,
  size = "md",
  active = false,
}: BuddyAvatarProps) {
  const dim =
    size === "sm"
      ? "w-8 h-8 rounded-xl"
      : size === "lg"
      ? "w-12 h-12 rounded-2xl"
      : "w-10 h-10 rounded-xl";

  if (buddy === "mastermind") {
    return (
      <div
        className={`${dim} bg-[#F4D6B0]/18 border border-[#F4D6B0]/45 flex items-center justify-center shrink-0 transition-all ${
          active ? "ring-2 ring-[#F4D6B0]/85 shadow-lg shadow-[#F4D6B0]/25" : ""
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="w-full h-full p-1.5" fill="none">
          <rect x="7" y="11" width="26" height="21" rx="7" fill="#3A506B" />
          <path
            d="M15 11L20 5.5L25 11"
            stroke="#F4D6B0"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="15.5" cy="21" r="3.4" fill="#F4D6B0" />
          <circle cx="24.5" cy="21" r="3.4" fill="#F4D6B0" />
          <path d="M18.9 21H21.1" stroke="#F4D6B0" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="15.5" cy="21" r="1.4" fill="#0B132B" />
          <circle cx="24.5" cy="21" r="1.4" fill="#0B132B" />
          <path
            d="M16.5 27C17.8 28.2 22.2 28.2 23.5 27"
            stroke="#F4D6B0"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (buddy === "workhorse") {
    return (
      <div
        className={`${dim} bg-[#5BC0DE]/18 border border-[#5BC0DE]/45 flex items-center justify-center shrink-0 transition-all ${
          active ? "ring-2 ring-[#5BC0DE]/85 shadow-lg shadow-[#5BC0DE]/30" : ""
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="w-full h-full p-1.5" fill="none">
          <path d="M10 14C10 9.5 14.5 7 20 7C25.5 7 30 9.5 30 14H10Z" fill="#3A506B" />
          <rect x="7" y="13" width="26" height="20" rx="7" fill="#5BC0DE" />
          <circle cx="15.5" cy="21.5" r="2.2" fill="#0B132B" />
          <circle cx="24.5" cy="21.5" r="2.2" fill="#0B132B" />
          <path
            d="M15.5 27C17.2 28.8 22.8 28.8 24.5 27"
            stroke="#0B132B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M17.5 10.6L19.3 12.4L23 8.8"
            stroke="#F4D6B0"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${dim} bg-[#D97706]/22 border border-[#D97706]/50 flex items-center justify-center shrink-0 transition-all ${
        active ? "ring-2 ring-[#D97706]/90 shadow-lg shadow-[#D97706]/35" : ""
      }`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full p-1.5" fill="none">
        <path d="M10 13.5L8 7L15 10.8" fill="#F4D6B0" />
        <path d="M30 13.5L32 7L25 10.8" fill="#F4D6B0" />
        <rect x="7" y="10.5" width="26" height="21.5" rx="7" fill="#D97706" />
        <path
          d="M12.5 16.8L18 18.2"
          stroke="#F4D6B0"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="15.2" cy="21.5" r="2" fill="#0B132B" />
        <circle
          cx="24.8"
          cy="21"
          r="3.7"
          stroke="#F4D6B0"
          strokeWidth="1.8"
          fill="#FFF7ED"
        />
        <circle cx="24.8" cy="21" r="1.4" fill="#0B132B" />
        <path
          d="M16 27.3C18.5 26.5 21.5 26.3 24 27.5"
          stroke="#F4D6B0"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
