export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP' | 'CAD' | 'AUD';

export type BuddyId = 'mastermind' | 'workhorse' | 'devils_advocate';

export interface EventInput {
  eventType: string;
  eventDate: string;
  totalBudget: number;
  guestCount: number;
  currency: CurrencyCode;
  priorities?: string[];
  notes?: string;
}

export interface MilestoneItem {
  id: string;
  title: string;
  objective: string;
  assignedTo: string;
}

export interface MastermindBrief {
  eventTitle: string;
  strategySummary: string;
  perGuestBudget: number;
  milestones: MilestoneItem[];
  handoffMessage: string;
}

export type ScheduleCategory = 'setup' | 'main' | 'food' | 'buffer' | 'wrapup';

export interface ScheduleSlot {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  title: string;
  description: string;
  owner: string;
  category: ScheduleCategory;
  isBuffer: boolean;
}

export interface BudgetLineItem {
  id: string;
  name: string;
  cost: number;
  notes: string;
}

export interface BudgetCategory {
  id: string;
  category: string;
  color: string;
  allocated: number;
  items: BudgetLineItem[];
}

export type ChecklistPriority = 'High' | 'Medium' | 'Low';

export interface ChecklistItem {
  id: string;
  task: string;
  category: string;
  dueBy: string;
  priority: ChecklistPriority;
  owner: string;
  completed?: boolean;
}

export interface AuditFinding {
  id: string;
  severity: 'critical' | 'warning' | 'suggestion';
  area: 'budget' | 'schedule' | 'checklist' | 'logistics';
  title: string;
  detail: string;
  fixInstruction: string;
  resolutionSummary?: string;
}

export interface HuddleMessage {
  id: string;
  buddy: BuddyId;
  stage: 'planning' | 'drafting' | 'auditing' | 'revising' | 'verified';
  headline: string;
  body: string;
  timestamp: string;
  highlights?: string[];
}

export interface FinalEventPlan {
  id: string;
  createdAt: string;
  input: EventInput;
  eventTitle: string;
  strategySummary: string;
  milestones: MilestoneItem[];
  schedule: ScheduleSlot[];
  budget: BudgetCategory[];
  checklist: ChecklistItem[];
  findings: AuditFinding[];
  huddleLog: HuddleMessage[];
  draftSummary?: {
    initialBudgetTotal: number;
    initialSlotCount: number;
    initialChecklistCount: number;
  };
  updatedAt?: string;
  ownerId?: string;
  syncedToCloud?: boolean;
}

export type GuestRsvpStatus = 'Invited' | 'Confirmed' | 'Declined';

export interface GuestRecord {
  id: string;
  ownerId?: string;
  eventId: string;
  name: string;
  group: string;
  rsvpStatus: GuestRsvpStatus;
  plusOnes: number;
  dietaryNote: string;
  checkedIn: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type VendorStatus = 'Researching' | 'Quoted' | 'Booked' | 'Paid';

export interface VendorRecord {
  id: string;
  ownerId?: string;
  eventId: string;
  name: string;
  category: string;
  quotedCost: number;
  depositPaid: number;
  status: VendorStatus;
  contactNote: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlanRefinementResult {
  eventTitle: string;
  strategySummary: string;
  schedule: ScheduleSlot[];
  budget: BudgetCategory[];
  checklist: ChecklistItem[];
  newFinding: AuditFinding;
  huddleMessages: HuddleMessage[];
  changeSummary: string;
}

export type PipelineStage =
  | 'idle'
  | 'mastermind'
  | 'workhorse_draft'
  | 'devils_advocate'
  | 'workhorse_revision'
  | 'complete'
  | 'error';
