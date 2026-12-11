# CampusConnect Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Identity & Privilege Isolation**: No user may self-assign `role: "admin"` or modify `role` / `status` in `/users/{userId}`. Only an existing verified administrator (registered in `/admins/{uid}` or matching the verified bootstrapped admin email) may grant admin access or suspend/reactivate accounts.
2. **PII Isolation**: User documents in `/users/{userId}` contain `email` and `phoneNumber`. Only the owning user (`request.auth.uid == userId`) or a verified administrator may read a user profile. Only administrators may list `/users`.
3. **Submission Immutability for Students**: Once a student creates a document in `/submissions/{submissionId}` (always starting in `status: "submitted"` with `replyCount: 0` and `studentUid == request.auth.uid`), the student cannot edit, change status, or delete it. Only verified administrators may update or delete submissions.
4. **Private Submission Confidentiality**: Students may read/list only their own submissions (`studentUid == request.auth.uid`) or administrator-approved public submissions (`visibility == "public" && status == "approved"`). Private submissions belonging to other students are strictly denied.
5. **Relational Reply Integrity**: Every reply in `/replies/{replyId}` must reference an existing `/submissions/{submissionId}` document, must store `studentUid` matching the parent submission's `studentUid`, and must set `authorUid == request.auth.uid`. Students can only reply to their own non-archived submissions.
6. **Notification Containment**: Students can only read/list their own notifications (`recipientRole == "student" && recipientUid == request.auth.uid`), can only mark them `read: true`, and can only create system-validated submission/reply alerts tied to an existing submission they own.
7. **Announcement Governance**: Only administrators can create, edit, publish, or delete `/announcements/{announcementId}`. Students can only read/list announcements where `published == true`.
8. **Append-Only Audit Trail**: Only administrators can read, list, and create `/activityLogs/{logId}`. Neither students nor administrators may update or delete audit logs.
9. **Temporal & Volumetric Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All document IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field enforces explicit size caps matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Payload Summary | Expected Result |
|---|---|---|---|---|
| 1 | **Privilege Escalation on Signup** | `/users/studentA` (create) | `{ uid: "studentA", role: "admin", status: "active", ... }` | `PERMISSION_DENIED` |
| 2 | **Self-Promotion / Shadow Field on Update** | `/users/studentA` (update) | `{ role: "admin", isVerified: true, updatedAt: serverTimestamp() }` | `PERMISSION_DENIED` |
| 3 | **Cross-Student PII Theft** | `/users/studentB` (get) | Authenticated as `studentA` reading `studentB` profile | `PERMISSION_DENIED` |
| 4 | **Student Editing Own Submission** | `/submissions/sub1` (update) | Authenticated as `studentA` changing `title` or `status: "approved"` | `PERMISSION_DENIED` |
| 5 | **Student Deleting Own Submission** | `/submissions/sub1` (delete) | Authenticated as `studentA` deleting `sub1` | `PERMISSION_DENIED` |
| 6 | **Private Submission Eavesdropping** | `/submissions/subPrivateB` (get/list) | Authenticated as `studentA` reading `studentB`'s private or unapproved public submission | `PERMISSION_DENIED` |
| 7 | **Submission Identity Spoofing** | `/submissions/subSpoof` (create) | Authenticated as `studentA` with `{ studentUid: "studentB", status: "submitted", ... }` | `PERMISSION_DENIED` |
| 8 | **Submission State Shortcutting** | `/submissions/subSkip` (create) | Authenticated as `studentA` with `{ studentUid: "studentA", status: "approved", ... }` | `PERMISSION_DENIED` |
| 9 | **Orphaned / Hijacked Reply** | `/replies/rep1` (create) | Authenticated as `studentA` replying to `studentB`'s submission or non-existent `submissionId` | `PERMISSION_DENIED` |
| 10 | **Student Publishing Announcement** | `/announcements/ann1` (create) | Authenticated as `studentA` creating a published campus announcement | `PERMISSION_DENIED` |
| 11 | **Spoofed Unverified Admin Email** | `/activityLogs/log1` (list) | Token with `email: "abhishekgutte99@gmail.com"` and `email_verified: false` | `PERMISSION_DENIED` |
| 12 | **Audit Log Tampering & Resource Poisoning** | `/activityLogs/log1` (delete) & `/submissions/{200-char-id}` (create) | Admin attempting to delete an audit log; student sending oversized ID/description | `PERMISSION_DENIED` |
