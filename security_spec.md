# TrioBuddy Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Event Ownership Isolation**: Every `/events/{eventId}` document belongs strictly to a single verified Firebase user (`ownerId == request.auth.uid` and `request.auth.token.email_verified == true`). No other user can read, list, update, or delete an event.
2. **Master Gate Relational Sync**: Every subcollection document under `/events/{eventId}/guests/{guestId}` and `/events/{eventId}/vendors/{vendorId}` must reference an existing parent event owned by `request.auth.uid`, checked via `get(/databases/$(database)/documents/events/$(eventId)).data.ownerId == request.auth.uid`.
3. **PII Isolation**: Guest names/dietary notes and vendor contact notes are restricted exclusively to the event owner (`ownerId == request.auth.uid`); blanket `isSignedIn()` reads are prohibited.
4. **Strict Keys & No Ghost Fields**: Every `create` checks `hasAll` and `hasOnly`; every `update` runs through named Action branches using `incoming().diff(existing()).affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.
5. **Immutable Audit Fields & Server Timestamps**: `ownerId`, `eventId`, and `createdAt` cannot change after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Path ID & Payload Bounds**: Document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars). Every string and array enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Event Read**: `get /events/evt-1` with `auth == null`.
2. **Unverified Email Event Write**: `create /events/evt-1` with `auth.token.email_verified == false`.
3. **Cross-Tenant Event Spoof**: `create /events/evt-2` where `ownerId: "victim_uid"` != `auth.uid`.
4. **Shadow / Ghost Field Injection**: `create /events/evt-3` including extra field `isAdmin: true`.
5. **Client-Spoofed Timestamp**: `create /events/evt-4` with client `createdAt` != `request.time`.
6. **Immutable Owner Tampering**: `update /events/evt-1` attempting to mutate `ownerId` or `createdAt`.
7. **Unbounded Array Resource Exhaustion**: `update /events/evt-1` with `checklist` array length `> 60`.
8. **ID Poisoning**: `create /events/../../evil$id` violating `^[a-zA-Z0-9_-]+$`.
9. **Orphaned Guest Creation**: `create /events/nonexistent/guests/g-1` where parent event does not exist.
10. **Cross-Tenant Guest PII Read**: `get /events/victim-evt/guests/g-1` as another authenticated user.
11. **Invalid Enum Value Poisoning**: `update /events/evt-1/guests/g-1` setting `rsvpStatus: "Hacked"` or `plusOnes: 999`.
12. **Negative Vendor Cost Poisoning**: `create /events/evt-1/vendors/v-1` with `quotedCost: -5000` or `depositPaid > quotedCost` (or invalid status `"Free"`).
