import type {
  FinalEventPlan,
  GuestRecord,
  VendorRecord,
} from "../types/eventPlan";
import { getDefaultFutureDate } from "./formatters";

export function createInstantDemoBundle(): {
  plan: FinalEventPlan;
  guests: GuestRecord[];
  vendors: VendorRecord[];
} {
  const eventDate = getDefaultFutureDate(14);
  const now = new Date().toISOString();
  const planId = `demo-fest-${Date.now().toString(36)}`;

  const plan: FinalEventPlan = {
    id: planId,
    eventTitle: "NovaFest 2026: Campus Tech & Culture Showcase",
    strategySummary:
      "Designed for 350 college attendees at ₹228/guest with a strict ₹80,000 ceiling. Concentrates spend on stage AV, smooth crowd check-in, and quick-serve refreshments while locking a 10% emergency contingency.",
    input: {
      eventType: "College Fest",
      eventDate,
      totalBudget: 80000,
      guestCount: 350,
      currency: "INR",
      priorities: ["Zero Overspend", "High Engagement"],
      notes:
        "Campus auditorium + courtyard stalls, stage AV, student battles, and refreshments.",
    },
    milestones: [
      {
        id: "m-1",
        title: "Venue & Stage Acoustics Lock",
        objective:
          "Confirm auditorium power load, green-room access, and courtyard stall layout 10 days out.",
        assignedTo: "Workhorse",
      },
      {
        id: "m-2",
        title: "Zero-Bottleneck Check-In Flow",
        objective:
          "Split 350 guests across 3 QR registration lanes with pre-printed wristbands.",
        assignedTo: "Workhorse",
      },
      {
        id: "m-3",
        title: "Per-Head Catering & Hydration Cap",
        objective:
          "Keep snack boxes and chilled hydration strictly under ₹85/guest with veg/allergen labels.",
        assignedTo: "Workhorse",
      },
      {
        id: "m-4",
        title: "Contingency & Weather Buffer",
        objective:
          "Reserve ₹8,000 (10%) for generator backup, extra mics, or courtyard rain canopies.",
        assignedTo: "Devil's Advocate",
      },
    ],
    schedule: [
      {
        id: "slot-1",
        startTime: "08:00",
        endTime: "09:00",
        durationMinutes: 60,
        title: "Stage Load-In & Full AV Soundcheck",
        description:
          "Test wireless mics, projector HDMI backup, lighting cues, and courtyard power strips.",
        owner: "AV Tech Lead",
        category: "setup",
        isBuffer: false,
      },
      {
        id: "slot-2",
        startTime: "09:00",
        endTime: "09:45",
        durationMinutes: 45,
        title: "3-Lane QR Check-In & Welcome Desk",
        description:
          "Fast wristband distribution and stall map handout for 350 arriving students.",
        owner: "Registration Team",
        category: "setup",
        isBuffer: false,
      },
      {
        id: "slot-3",
        startTime: "09:45",
        endTime: "10:00",
        durationMinutes: 15,
        title: "Seating Sweep & Mic Handoff Buffer",
        description:
          "Guide late arrivals to auditorium balcony and brief opening hosts backstage.",
        owner: "Stage Manager",
        category: "buffer",
        isBuffer: true,
      },
      {
        id: "slot-4",
        startTime: "10:00",
        endTime: "11:00",
        durationMinutes: 60,
        title: "Opening Keynote & Live Hackathon Demo",
        description:
          "Welcome remarks followed by rapid 5-minute spotlight demos from student builders.",
        owner: "Program Host",
        category: "main",
        isBuffer: false,
      },
      {
        id: "slot-5",
        startTime: "11:00",
        endTime: "12:15",
        durationMinutes: 75,
        title: "Courtyard Interactive Stalls & Maker Expo",
        description:
          "Explore 12 club booths, robotics arena, and photo wall with volunteer crowd guides.",
        owner: "Expo Coordinator",
        category: "main",
        isBuffer: false,
      },
      {
        id: "slot-6",
        startTime: "12:15",
        endTime: "13:15",
        durationMinutes: 60,
        title: "Staggered Refreshments & Networking Break",
        description:
          "Batch-served snack boxes and chilled lemonades across two outdoor service counters.",
        owner: "Catering Lead",
        category: "food",
        isBuffer: false,
      },
      {
        id: "slot-7",
        startTime: "13:15",
        endTime: "13:35",
        durationMinutes: 20,
        title: "Stage Reset & Performer Line-Check Buffer",
        description:
          "Clear keynote podium, tune band instruments, and verify backup audio tracks.",
        owner: "AV Tech Lead",
        category: "buffer",
        isBuffer: true,
      },
      {
        id: "slot-8",
        startTime: "13:35",
        endTime: "15:15",
        durationMinutes: 100,
        title: "Battle of Clubs & Cultural Showcase",
        description:
          "High-energy dance, beatbox, and quiz finals judged live by faculty and alumni.",
        owner: "Cultural Lead",
        category: "main",
        isBuffer: false,
      },
      {
        id: "slot-9",
        startTime: "15:15",
        endTime: "16:00",
        durationMinutes: 45,
        title: "Awards Ceremony & Closing Group Photo",
        description:
          "Distribute trophies, certificates, and capture full-auditorium celebration shot.",
        owner: "Event Chair",
        category: "wrapup",
        isBuffer: false,
      },
      {
        id: "slot-10",
        startTime: "16:00",
        endTime: "16:45",
        durationMinutes: 45,
        title: "Teardown, Vendor Sign-Off & Eco-Cleanup",
        description:
          "Return rented AV gear, segregate recyclables, and settle final vendor balances.",
        owner: "Logistics Lead",
        category: "wrapup",
        isBuffer: false,
      },
    ],
    budget: [
      {
        id: "cat-1",
        category: "Food & Refreshments",
        color: "#5BC0DE",
        allocated: 29500,
        items: [
          {
            id: "b-1-1",
            name: "350 Snack Boxes (Veg + Allergen-Labeled)",
            cost: 24500,
            notes: "₹70/head bulk campus catering rate",
          },
          {
            id: "b-1-2",
            name: "Hydration Dispensers & Cold Beverages",
            cost: 5000,
            notes: "Reusable dispensers + biodegradable cups",
          },
        ],
      },
      {
        id: "cat-2",
        category: "Stage, Sound & AV Tech",
        color: "#D97706",
        allocated: 21500,
        items: [
          {
            id: "b-2-1",
            name: "PA Sound System, Mixer & 4 Wireless Mics",
            cost: 14500,
            notes: "Includes on-site sound engineer",
          },
          {
            id: "b-2-2",
            name: "LED Backdrop & Stage Par Lighting",
            cost: 7000,
            notes: "Full auditorium wash + spotlight cues",
          },
        ],
      },
      {
        id: "cat-3",
        category: "Venue & Courtyard Stalls",
        color: "#F4D6B0",
        allocated: 12000,
        items: [
          {
            id: "b-3-1",
            name: "12 Courtyard Stall Tables & Canopy Setup",
            cost: 8500,
            notes: "Includes electrical extension distribution",
          },
          {
            id: "b-3-2",
            name: "Housekeeping, Security & Waste Bins",
            cost: 3500,
            notes: "Dedicated crew for post-event reset",
          },
        ],
      },
      {
        id: "cat-4",
        category: "Decor, Badges & Prizes",
        color: "#4E7399",
        allocated: 9000,
        items: [
          {
            id: "b-4-1",
            name: "Entrance Arch, Photo Wall & Wayfinding Signs",
            cost: 5000,
            notes: "Reusable fabric banners & standees",
          },
          {
            id: "b-4-2",
            name: "Winner Trophies, Wristbands & Certificates",
            cost: 4000,
            notes: "350 wristbands + 12 award kits",
          },
        ],
      },
      {
        id: "cat-5",
        category: "Contingency Reserve (10%)",
        color: "#2F9BB8",
        allocated: 8000,
        items: [
          {
            id: "b-5-1",
            name: "Emergency Backup & Overflow Fund",
            cost: 8000,
            notes: "Locked 10% cushion for generator/extra food",
          },
        ],
      },
    ],
    checklist: [
      {
        id: "chk-1",
        task: "Lock auditorium booking letter and verify 3-phase power load for stage AV",
        category: "Venue",
        dueBy: "12 days before",
        priority: "High",
        owner: "Event Chair",
        completed: true,
      },
      {
        id: "chk-2",
        task: "Sign catering contract with fixed ₹70/box cap and allergen labels",
        category: "Catering",
        dueBy: "10 days before",
        priority: "High",
        owner: "Catering Lead",
        completed: true,
      },
      {
        id: "chk-3",
        task: "Confirm AV vendor brings spare wireless mic batteries and backup HDMI splitter",
        category: "Tech & AV",
        dueBy: "7 days before",
        priority: "High",
        owner: "AV Tech Lead",
        completed: false,
      },
      {
        id: "chk-4",
        task: "Generate QR tickets and assign 6 volunteers across 3 check-in lanes",
        category: "Operations",
        dueBy: "5 days before",
        priority: "High",
        owner: "Registration Team",
        completed: false,
      },
      {
        id: "chk-5",
        task: "Print directional signage for auditorium, courtyard stalls, and water stations",
        category: "Decor",
        dueBy: "4 days before",
        priority: "Medium",
        owner: "Design Lead",
        completed: false,
      },
      {
        id: "chk-6",
        task: "Collect all performer audio tracks on an offline USB drive as Wi-Fi fallback",
        category: "Tech & AV",
        dueBy: "2 days before",
        priority: "High",
        owner: "Stage Manager",
        completed: false,
      },
      {
        id: "chk-7",
        task: "Prepare first-aid kit, emergency campus contacts, and rain tarp checklist",
        category: "Safety",
        dueBy: "1 day before",
        priority: "High",
        owner: "Logistics Lead",
        completed: false,
      },
      {
        id: "chk-8",
        task: "Run 15-minute volunteer briefing with walkie-talkie channels and run-sheet",
        category: "Operations",
        dueBy: "Event morning",
        priority: "Medium",
        owner: "Event Chair",
        completed: false,
      },
    ],
    findings: [
      {
        id: "F-1",
        severity: "critical",
        area: "schedule",
        title: "Single check-in desk bottleneck for 350 guests",
        detail:
          "Draft 1 allotted only 25 minutes on a single desk, risking a 40-minute queue delaying the opening keynote.",
        fixInstruction:
          "Expand check-in to 45 minutes across 3 parallel QR lanes and insert a 15-minute seating sweep buffer.",
        resolutionSummary:
          "Upgraded check-in to 09:00–09:45 (3 lanes) plus a dedicated 09:45–10:00 Seating Sweep buffer.",
      },
      {
        id: "F-2",
        severity: "warning",
        area: "budget",
        title: "Thin contingency reserve (4%) left no room for power/weather surprises",
        detail:
          "Initial lighting quote consumed ₹11,800, leaving only ₹3,200 in emergency reserve for an outdoor courtyard fest.",
        fixInstruction:
          "Trim decorative lighting to ₹7,000 and restore a locked ₹8,000 (10%) Contingency Reserve strictly under ₹80,000.",
        resolutionSummary:
          "Rebalanced AV lighting to ₹7,000 and locked ₹8,000 (10%) contingency with ₹0 overspend.",
      },
      {
        id: "F-3",
        severity: "suggestion",
        area: "logistics",
        title: "Missing offline audio fallback & stage reset buffer before cultural showcase",
        detail:
          "Jumping straight from lunch into Battle of Clubs risks dead air during mic/instrument changeover.",
        fixInstruction:
          "Insert a 20-minute Stage Reset buffer at 13:15 and add an offline USB audio backup task to the checklist.",
        resolutionSummary:
          "Added 13:15–13:35 Stage Reset & Performer Line-Check buffer and high-priority offline USB task.",
      },
    ],
    huddleLog: [
      {
        id: "hud-1",
        buddy: "mastermind",
        stage: "planning",
        headline: "Brief locked: NovaFest 2026: Campus Tech & Culture Showcase",
        body: "Locked 4 core milestones for 350 guests under ₹80,000 (₹228/guest). Handing off to Workhorse to draft the schedule, line-item budget, and checklist.",
        highlights: [
          "Venue & Stage Acoustics Lock",
          "Zero-Bottleneck Check-In Flow",
          "Per-Head Catering & Hydration Cap",
          "Contingency & Weather Buffer",
        ],
        timestamp: "09:00:01",
      },
      {
        id: "hud-2",
        buddy: "workhorse",
        stage: "drafting",
        headline: "Draft 1 ready (8 slots · ₹80,000 allocated)",
        body: "Completed full-day timeline, 5-category budget split, and campus prep checklist. Passing to Devil's Advocate for stress-testing.",
        timestamp: "09:00:04",
      },
      {
        id: "hud-3",
        buddy: "devils_advocate",
        stage: "auditing",
        headline: "Flagged 3 risks: check-in queue, 4% contingency, missing stage reset",
        body: "Found a 350-guest registration bottleneck, underfunded 4% contingency, and zero transition buffer before the afternoon showcase. Sending surgical patches.",
        timestamp: "09:00:06",
      },
      {
        id: "hud-4",
        buddy: "workhorse",
        stage: "verified",
        headline: "v2 Plan Verified — ₹80,000 / ₹80,000 · 0 Overlaps · 10% Cushion",
        body: "Applied all 3 Devil's Advocate fixes: 3-lane QR check-in, two dedicated transition buffers, offline audio checklist item, and locked 10% contingency.",
        timestamp: "09:00:07",
      },
    ],
    createdAt: now,
    updatedAt: now,
    syncedToCloud: false,
  };

  const guests: GuestRecord[] = [
    {
      id: "demo-g-1",
      eventId: planId,
      name: "Dr. Meera Kulkarni",
      group: "Faculty Chief Guest",
      rsvpStatus: "Confirmed",
      plusOnes: 1,
      dietaryNote: "Vegetarian, no nuts",
      checkedIn: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-g-2",
      eventId: planId,
      name: "Aarav Sharma",
      group: "Alumni Judge",
      rsvpStatus: "Confirmed",
      plusOnes: 0,
      dietaryNote: "",
      checkedIn: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-g-3",
      eventId: planId,
      name: "Priya Deshmukh",
      group: "Sponsor Rep",
      rsvpStatus: "Confirmed",
      plusOnes: 2,
      dietaryNote: "Jain meal preference",
      checkedIn: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-g-4",
      eventId: planId,
      name: "Rohan Verma",
      group: "Tech Club Captain",
      rsvpStatus: "Invited",
      plusOnes: 4,
      dietaryNote: "",
      checkedIn: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const vendors: VendorRecord[] = [
    {
      id: "demo-v-1",
      eventId: planId,
      name: "PulseWave Stage & Sound",
      category: "Stage, Sound & AV Tech",
      quotedCost: 21000,
      depositPaid: 8000,
      status: "Booked",
      contactNote: "Includes 4 wireless mics + engineer @ 8 AM",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-v-2",
      eventId: planId,
      name: "Campus Kitchen Collective",
      category: "Food & Refreshments",
      quotedCost: 29000,
      depositPaid: 10000,
      status: "Booked",
      contactNote: "350 labeled snack boxes + 2 cold drink stations",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-v-3",
      eventId: planId,
      name: "CanopyCraft Stalls",
      category: "Venue & Courtyard Stalls",
      quotedCost: 8500,
      depositPaid: 0,
      status: "Quoted",
      contactNote: "12 tables with power strips & canopy shades",
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { plan, guests, vendors };
}
