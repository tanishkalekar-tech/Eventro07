# 🎉 Eventro — The Agent Trio AI Event Planner

> **Three AI agents. One flawless event.**  
> Built for **PromptWars x Syntax Squad (Hack2Skill)** — *Problem Statement: The Agent Trio (AI Event Planner)*

[![Hackathon](https://img.shields.io/badge/Hackathon-PromptWars%20x%20Syntax%20Squad-D97706?style=for-the-badge)](https://hack2skill.com/)
[![Stack](https://img.shields.io/badge/React%2019%20%7C%20Express%20%7C%20TypeScript-5BC0DE?style=for-the-badge&logo=typescript&logoColor=0B132B)](#tech-stack)
[![AI](https://img.shields.io/badge/Gemini%20Multi--Agent-F4D6B0?style=for-the-badge&logo=google&logoColor=0B132B)](#the-agent-trio-architecture)
[![Database](https://img.shields.io/badge/Firebase%20Firestore%20%2B%20Auth-1C2541?style=for-the-badge&logo=firebase&logoColor=F4D6B0)](#security--cloud-persistence)

🌐 **Live Demo:** [Launch Eventro](https://ais-pre-lmqzrnx4p5o5o77657xwru-436805757018.asia-southeast1.run.app)

---

## 📌 Problem Statement

Organising an event—whether it is a **college fest, technical workshop, birthday party, or corporate meetup**—requires juggling a minute-by-minute schedule, splitting a strict budget, and tracking dozens of small operational tasks. Doing this manually is slow and error-prone, while a **single AI prompt** often hallucinates unrealistic prices, creates overlapping time slots, or forgets critical logistics (like AV checks, buffers, or contingency reserves).

## 💡 Our Solution: Eventro

**Eventro** orchestrates **three specialized AI agents** that plan, build, critically audit, and revise your event in real time—streaming their live collaboration directly to the user over Server-Sent Events (SSE) in **under 8 seconds**.

Enter just **4 core details**—**Event Type, Event Date, Total Budget (with multi-currency support), and Guest Count**—plus optional priority preferences, and Eventro delivers a **conflict-free, strictly budget-capped, ready-to-execute event plan**.

---

## 🤖 The Agent Trio Architecture

```mermaid
flowchart LR
    U[User Brief<br/>Type · Date · Budget · Guests] --> P1

    subgraph P1[Phase 1: Parallel Strategy & Execution]
        M[🧠 Mastermind<br/>The Strategist<br/>Milestones & Task Delegation]
        W[🛠️ Workhorse<br/>The Executor<br/>Schedule, Budget & Checklist]
    end

    P1 --> DA[😈 Devil's Advocate<br/>The Auditor<br/>Catches Overspending, Clashes & Gaps]
    DA --> R[⚡ Auto-Patch & Math Guardrail<br/>Applies Fixes + Guarantees Cost ≤ Budget]
    R --> D[✨ Final Verified Event Plan<br/>Schedule · Budget · Checklist · Audit Log]
```

### Meet the Three Buddies

| Agent | Persona & Color | Responsibility |
| :--- | :--- | :--- |
| 🧠 **Mastermind** | **The Strategist** · Champagne Sand (`#F4D6B0`) | Analyzes event constraints (guest scale, per-head budget, prep window), breaks planning into logical phases, and delegates structured tasks. |
| 🛠️ **Workhorse** | **The Executor** · Glacial Sky (`#5BC0DE`) | Drafts the end-to-end minute-by-minute schedule with setup/buffer windows, a realistic categorized budget split, and a prioritized preparation checklist. |
| 😈 **Devil's Advocate** | **The Auditor** · Burnt Amber (`#D97706`) | Ruthlessly audits the draft for budget overruns, overlapping timestamps, logistical bottlenecks, and forgotten essentials—then emits surgical patches so the final plan is guaranteed conflict-free and within budget. |

### ⚡ Turbo 2-Phase Orchestration
Instead of slow sequential LLM chaining (25–40s), Eventro uses a **2-Phase Turbo Pipeline**:
1. **Parallel Kickoff:** Mastermind and Workhorse run concurrently using structured JSON schemas with low-latency Gemini inference.
2. **Surgical Audit & Deterministic Verification:** Devil's Advocate inspects the draft and outputs targeted patches (fixed schedule slots, revised costs, missing checklist items), followed by a deterministic server-side budget/timeline guardrail so **total spend never exceeds the user's cap**.
3. **Real-Time SSE Streaming:** Every handoff, critique, and fix streams live to the **Buddy Huddle Feed** so judges and users can watch the three agents debate and converge.

---

## ✨ Key Features

- **🎛️ Interactive Event Input Studio** — One-click presets (*College Fest, Tech Workshop, Birthday Party, Corporate Offsite*), multi-currency selector (`INR ₹`, `USD $`, `EUR €`, `GBP £`, `CAD`, `AUD`), interactive guest slider, and priority toggles (*Budget First, Experience First, Balanced*).
- **📡 Live Agent Debate Arena** — Real-time collaboration arena showing live agent states, elapsed timer, task delegations, and a debate terminal highlighting every issue Devil's Advocate caught and fixed.
- **🗓️ Conflict-Free Schedule Timeline** — Chronological run-of-show from setup to wrap-up with duration badges, buffer times, owners, plus interactive add/delete slot controls.
- **💰 Smart Budget Splitter & Donut Chart** — Visual category breakdown (*Venue, Food, Decor, Tech/AV, Contingency*) with inline line-item cost editing, live remaining-budget math, and one-click reset.
- **✅ Actionable Preparation Checklist** — Categorized, prioritized (`High / Medium / Low`) checklist with interactive checkboxes, progress tracking, and custom task creation.
- **🔍 Devil's Advocate Audit Report** — Transparent severity-tagged log showing every flagged risk, why it mattered, and the exact fix applied.
- **👥 Guest RSVP & Check-In Tracker** — Track invitees, RSVP statuses (*Confirmed, Pending, Declined*), dietary notes, and live event-day check-ins.
- **🤝 Vendor Quotes & Deposits Tracker** — Manage vendor contacts, quotes, booking stages (*Shortlisted, Quoted, Booked, Paid*), and compare quoted totals against your planned budget.
- **✨ One-Click AI Plan Refiner** — Ask Eventro to tweak your existing plan in natural language (e.g., *"Make catering 100% vegetarian and save 15%"*) without starting from scratch.
- **📤 Export & Share Controls** — Copy formatted Markdown summary, download `.json` or `.txt` plan files, or print a clean organizer run-sheet.
- **☁️ Cloud Sync & Admin Console** — Sign in with Google via Firebase Authentication to sync plans, guests, and vendors to Cloud Firestore across devices, plus a protected Admin Console for server activity oversight and cloud registry management.

---

## 🎨 Visual Design & Color Palette

Eventro uses a cohesive midnight-luxury palette engineered for contrast and focus:

| Swatch | Hex | Role |
| :--- | :--- | :--- |
| Deep Midnight | `#0B132B` | Primary canvas, inset panels, high-contrast button text |
| Twilight Navy | `#1C2541` | Frosted glass cards and elevated surfaces |
| Steel Slate | `#3A506B` | Borders, dividers, inactive track surfaces |
| Glacial Sky | `#5BC0DE` | Workhorse accent, right ambient glow, focus states & cool metrics |
| Champagne Sand | `#F4D6B0` | Mastermind accent, warm highlights & headings |
| Burnt Amber | `#D97706` | Devil's Advocate accent, primary CTA gradient & left ambient glow |

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons
- **Backend:** Node.js, Express 4, Server-Sent Events (SSE), `tsx`
- **AI Engine:** `@google/genai` SDK (Gemini structured JSON multi-agent orchestration + natural-language plan refinement)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore with owner-scoped Security Rules

---

## 📂 Project Structure

```text
├── server.ts                        # Express backend, SSE 3-agent orchestrator, AI refiner & admin APIs
├── firebase-applet-config.json      # Firebase project client configuration
├── firebase-blueprint.json          # Firestore data schema & security blueprint
├── firestore.rules                  # Firestore RBAC & owner-scoped security rules
├── index.html                       # App entry & metadata
├── package.json                     # Dependencies & scripts
├── .env.example                     # Required environment variables template
└── src/
    ├── App.tsx                      # Root state, SSE stream handler, cloud sync & local persistence
    ├── index.css                    # Tailwind v4 theme tokens, ambient glows & glass utilities
    ├── lib/
    │   ├── firebase.ts              # Firebase SDK initialization
    │   └── firestoreService.ts      # Cloud CRUD for event plans, guests & vendors
    ├── types/
    │   └── eventPlan.ts             # Shared TypeScript interfaces for agents, plans, guests & vendors
    ├── utils/
    │   └── formatters.ts            # Currency, date, Markdown/text export formatters
    └── components/
        ├── Header.tsx               # Sticky navigation bar & quick section jumps
        ├── HeroInputStudio.tsx      # 4-field event configurator, presets & cloud workspace bar
        ├── BuddyAvatar.tsx          # Custom vector avatars & color metadata for all 3 buddies
        ├── BuddyHuddleFeed.tsx      # Live 3-agent collaboration arena & debate terminal
        ├── ResultsDashboard.tsx     # KPI strip, AI refiner, Schedule, Budget, Checklist & Audit tabs
        ├── GuestsTrackerTab.tsx     # Guest list, RSVP status & check-in tracker
        ├── VendorsTrackerTab.tsx    # Vendor quotes, stages & deposit tracker
        ├── ExportSharePanel.tsx     # Copy, Download (.txt / .json) & Print controls
        ├── AdminConsoleModal.tsx    # Protected admin login, server overview & cloud events registry
        └── ErrorBoundary.tsx        # Graceful runtime error fallback
```

---

## 🔌 Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/plan/stream` | Streams the live 3-agent workflow (`Mastermind → Workhorse → Devil's Advocate → Final`) via SSE |
| `POST` | `/api/plan/refine` | Applies natural-language user modifications to an existing plan while preserving budget caps |
| `GET` | `/api/health` | Server health check |
| `GET` | `/api/admin/status` | Checks whether server admin authentication is configured or needs first-run setup |
| `POST` | `/api/admin/setup` | First-run password claim for the configured admin email (hashed with `scrypt`) |
| `POST` | `/api/admin/login` | Verifies admin credentials and returns an in-memory Bearer session token |
| `POST` | `/api/admin/logout` | Revokes the active admin session token |
| `GET` | `/api/admin/overview` | Protected server metrics (plans generated, refinements run, uptime, recent activity) |
| `POST` | `/api/admin/reset-rate-limits` | Protected endpoint to clear active API rate-limit windows |

---

## 🚀 Getting Started (Local Development)

### 1. Prerequisites
- **Node.js 20+** and **npm**
- A **Gemini API Key** from Google AI Studio

### 2. Clone & Install
```bash
git clone <your-repo-url>
cd eventro
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your values (never commit `.env` to version control):

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY="your_gemini_api_key"
APP_URL="http://localhost:3000"
ADMIN_EMAIL="your_admin_email@example.com"
ADMIN_PASSWORD="your_secure_admin_password"
```

### 4. Run the Full-Stack App
```bash
npm run dev
```
The full-stack Express + Vite server runs on **`http://localhost:3000`**.

### 5. Build & Type-Check
```bash
npm run lint
npm run build
```

---

## 🔐 Security & Cloud Persistence

- **Zero Exposed API Keys:** All Gemini API calls run exclusively through server-side Express routes (`/api/plan/*`) using `process.env.GEMINI_API_KEY`.
- **Owner-Scoped Firestore Rules:** Event plans, guest lists, and vendor quotes are protected in `firestore.rules` so each authenticated user can only access their own records (with verified email-based admin oversight).
- **Hardened Admin Auth:** Admin passwords are never hardcoded in source; they are verified via timing-safe `crypto.scrypt` hashes and protected with dedicated rate limiting.
- **Offline-Friendly Local Fallback:** Guests can immediately generate, edit, and export plans without logging in—data automatically persists in `localStorage` and can be synced to Firestore with one click upon signing in.

---

## 🎤 60-Second Hackathon Demo Script

1. **Input (10s):** Pick the **College Fest** preset (or enter a custom budget like `₹50,000` for `150 guests`) and click **Launch Agent Trio**.
2. **Watch the Trio Collaborate (10s):** Point out the live **Buddy Huddle Feed**—Mastermind delegates milestones, Workhorse builds the draft, and Devil's Advocate flags real issues (like missing contingency or tight transitions) and auto-patches them in ~7–8 seconds.
3. **Inspect Verified Deliverables (20s):** Walk through the **Schedule Timeline**, interactive **Budget Donut & Inline Editor** (stays strictly `≤ budget`), **Checklist**, and **Devil's Advocate Audit Log**.
4. **Show Power Features (15s):** Run a quick prompt in the **AI Plan Refiner**, add a guest/vendor, and show **Cloud Sync / Export**.
5. **Wrap-Up (5s):** Recap how multi-agent self-critique eliminates single-prompt planning errors.

---

<p align="center">
  Built with ☕ & multi-agent teamwork for <strong>PromptWars x Syntax Squad</strong><br/>
  <strong>Eventro</strong> — <em>Three AI agents. One flawless event.</em>
</p>
