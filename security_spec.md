# Yatra Wise Firestore Security Specification

## 1. Data Invariants
1. **User PII Isolation**: `/users/{userId}` documents contain private email addresses and travel preferences; only the authenticated owner (`request.auth.uid == userId`) may read, create, update, or delete their profile.
2. **Trip Ownership & Relational Integrity**: `/trips/{tripId}` documents belong strictly to `ownerId == request.auth.uid`. `ownerId` and `createdAt` are immutable after creation.
3. **Expense Master Gate**: `/trips/{tripId}/expenses/{expenseId}` requires `get()` verification of the parent `/trips/{tripId}` document to confirm the caller owns the parent trip.
4. **Community Reality Reports**: `/realityReports/{reportId}` prevents users from self-assigning `verified_visit` status on create (client creations must set `verificationStatus == 'unverified_opinion'`), and restricts `list` queries to `resource.data.moderationStatus == 'approved' || resource.data.authorId == request.auth.uid`.
5. **Temporal & Volumetric Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All strings and bounded arrays enforce strict `.size()` limits, and all single-document IDs match `^[a-zA-Z0-9_\\-]+$`.

## 2. The Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Trip Create**: User A attempts to create `/trips/trip-1` with `ownerId: "user-B"`.
2. **Shadow Field Injection (Ghost Field)**: User A creates `/trips/trip-2` with extra field `isAdminApproved: true`.
3. **PII Blanket Read**: User B attempts `get` on `/users/user-A`.
4. **Unverified Email Write**: User with `email_verified: false` attempts to write to `/trips/trip-3`.
5. **Immutable Field Tampering**: User A updates `/trips/trip-1` attempting to alter `ownerId` or `createdAt`.
6. **Terminal State Violation**: User A updates `/trips/trip-archived` after `status == 'archived'`.
7. **Orphaned Expense Write**: User B creates `/trips/trip-of-A/expenses/exp-1` under a trip owned by User A.
8. **ID Poisoning**: User A writes to `/trips/../../../etc/passwd` or a 200-char ID.
9. **Array Overflow**: User A submits `groupMemberNames` with 25 entries (limit is 10).
10. **Value Poisoning**: User A updates `budgetTotal` to a string `"unlimited"` or negative number `-500`.
11. **Self-Assigned Verification**: User A submits `/realityReports/rep-1` with `verificationStatus: "verified_visit"`.
12. **Client-Trusted Timestamp Spoofing**: User A creates `/trips/trip-4` with backdated `createdAt` instead of `serverTimestamp()`.
