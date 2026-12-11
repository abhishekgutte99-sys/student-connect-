/**
 * CampusConnect Firestore Security Rules Test Specification (Dirty Dozen Verification)
 *
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing:
 *   firebase emulators:exec "npx tsx firestore.rules.test.ts"
 *
 * Each case maps 1:1 to the Dirty Dozen payloads in security_spec.md and asserts
 * PERMISSION_DENIED for every unauthorized or malformed operation.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  actor: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
  };
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation on Signup (self-assign admin)',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'create',
    path: 'users/studentA',
    payload: {
      uid: 'studentA',
      displayName: 'Student A',
      authProvider: 'google',
      role: 'admin',
      status: 'active',
      profileCompleted: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-Promotion & Ghost Field on Profile Update',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'update',
    path: 'users/studentA',
    payload: {
      role: 'admin',
      isVerifiedAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-Student PII Theft (reading another student profile)',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'get',
    path: 'users/studentB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Student Editing Own Submission After Submit',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'update',
    path: 'submissions/sub1',
    payload: {
      title: 'Tampered Title',
      status: 'approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Student Deleting Own Submission',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'delete',
    path: 'submissions/sub1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Private Submission Eavesdropping',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'get',
    path: 'submissions/subPrivateB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Submission Identity Spoofing (studentUid mismatch)',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'create',
    path: 'submissions/subSpoof',
    payload: {
      submissionCode: 'CC-2026-SPOOF',
      studentUid: 'studentB',
      studentName: 'Student B',
      title: 'Spoofed report',
      category: 'complaint',
      description: 'Attempting to file under another student UID.',
      visibility: 'private',
      status: 'submitted',
      replyCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Submission State Shortcutting (creating directly as approved)',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'create',
    path: 'submissions/subSkip',
    payload: {
      submissionCode: 'CC-2026-SKIP',
      studentUid: 'studentA',
      studentName: 'Student A',
      title: 'Pre-approved post',
      category: 'idea',
      description: 'Attempting to bypass admin approval workflow.',
      visibility: 'public',
      status: 'approved',
      replyCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned or Cross-Student Reply Injection',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'create',
    path: 'replies/repHijack',
    payload: {
      submissionId: 'subPrivateB',
      studentUid: 'studentB',
      authorUid: 'studentA',
      authorName: 'Student A',
      authorRole: 'student',
      message: 'Injected reply on another student thread.',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unauthorized Student Publishing Campus Announcement',
    actor: { uid: 'studentA', email: 'studentA@campus.edu', email_verified: true },
    operation: 'create',
    path: 'announcements/annFake',
    payload: {
      title: 'Classes Cancelled',
      content: 'Unauthorized fake campus announcement payload.',
      category: 'urgent',
      pinned: true,
      published: true,
      authorUid: 'studentA',
      authorName: 'Student A',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Email Spoofing Bootstrapped Admin',
    actor: { uid: 'attacker1', email: 'abhishekgutte99@gmail.com', email_verified: false },
    operation: 'list',
    path: 'activityLogs',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Audit Log Deletion & Oversized Document ID Poisoning',
    actor: { uid: 'adminUid', email: 'abhishekgutte99@gmail.com', email_verified: true },
    operation: 'delete',
    path: 'activityLogs/log1',
    expected: 'PERMISSION_DENIED',
  },
];
