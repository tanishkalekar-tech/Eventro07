/**
 * TrioBuddy Firestore Security Rules — Dirty Dozen Adversarial Test Matrix
 * Verifies all 12 attack vectors defined in security_spec.md against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: "get" | "list" | "create" | "update" | "delete";
  path: string;
  expected: "PERMISSION_DENIED";
  rationale: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: "Unauthenticated Event Read",
    operation: "get",
    path: "/events/evt-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by isVerifiedUser() requiring request.auth != null.",
  },
  {
    id: 2,
    name: "Unverified Email Event Create",
    operation: "create",
    path: "/events/evt-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by request.auth.token.email_verified == true.",
  },
  {
    id: 3,
    name: "Cross-Tenant Owner Spoofing",
    operation: "create",
    path: "/events/evt-2",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by isValidEventPlan() enforcing data.ownerId == request.auth.uid.",
  },
  {
    id: 4,
    name: "Ghost / Shadow Field Injection",
    operation: "create",
    path: "/events/evt-3",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by data.keys().hasOnly([...]) strict allowlist.",
  },
  {
    id: 5,
    name: "Client-Spoofed Timestamp",
    operation: "create",
    path: "/events/evt-4",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by incoming().createdAt == request.time && incoming().updatedAt == request.time.",
  },
  {
    id: 6,
    name: "Immutable Owner / CreatedAt Mutation",
    operation: "update",
    path: "/events/evt-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by ownerId/createdAt immutability checks and affectedKeys().hasOnly(...).",
  },
  {
    id: 7,
    name: "Unbounded Array Resource Exhaustion",
    operation: "update",
    path: "/events/evt-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by checklist.size() <= 60 and bounded sizes on all arrays.",
  },
  {
    id: 8,
    name: "Path Variable ID Poisoning",
    operation: "create",
    path: "/events/bad$id..injection",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by isValidId(eventId) regex ^[a-zA-Z0-9_-]+$ and <= 128 chars.",
  },
  {
    id: 9,
    name: "Orphaned Guest Creation",
    operation: "create",
    path: "/events/nonexistent-evt/guests/g-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by Master Gate isEventOwner(eventId) checking exists() and ownerId.",
  },
  {
    id: 10,
    name: "Cross-Tenant Guest PII Read",
    operation: "get",
    path: "/events/victim-evt/guests/g-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by existing().ownerId == request.auth.uid && isEventOwner(eventId).",
  },
  {
    id: 11,
    name: "Invalid Guest RSVP Enum or PlusOnes Overflow",
    operation: "update",
    path: "/events/evt-1/guests/g-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by isValidGuest() checking rsvpStatus in allowlist and plusOnes <= 10.",
  },
  {
    id: 12,
    name: "Negative Vendor Cost or Invalid Booking Status",
    operation: "create",
    path: "/events/evt-1/vendors/v-1",
    expected: "PERMISSION_DENIED",
    rationale: "Blocked by isValidVendor() checking quotedCost >= 0 and status allowlist.",
  },
];
