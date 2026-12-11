import type { Timestamp } from 'firebase/firestore';

export type AuthProviderType = 'google' | 'phone';
export type UserRole = 'student' | 'admin';
export type AccountStatus = 'active' | 'suspended';

export type SubmissionCategory =
  | 'idea'
  | 'suggestion'
  | 'complaint'
  | 'question'
  | 'campus_info'
  | 'event_proposal'
  | 'technical_issue'
  | 'feedback'
  | 'other';

export type SubmissionVisibility = 'private' | 'public';

export type SubmissionStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'resolved'
  | 'archived';

export type NotificationType =
  | 'submission_received'
  | 'admin_reply'
  | 'student_reply'
  | 'status_changed'
  | 'submission_approved'
  | 'submission_rejected'
  | 'new_submission'
  | 'announcement';

export type AnnouncementCategory =
  | 'general'
  | 'academic'
  | 'event'
  | 'policy'
  | 'urgent';

export type ActivityAction =
  | 'submission_edited'
  | 'submission_approved'
  | 'submission_rejected'
  | 'submission_archived'
  | 'submission_status_changed'
  | 'submission_deleted'
  | 'admin_replied'
  | 'announcement_created'
  | 'announcement_updated'
  | 'announcement_deleted'
  | 'user_suspended'
  | 'user_reactivated'
  | 'admin_added'
  | 'admin_removed';

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  phoneNumber?: string;
  studentIdNumber?: string;
  department?: string;
  yearOfStudy?: string;
  bio?: string;
  photoURL?: string;
  authProvider: AuthProviderType;
  role: UserRole;
  status: AccountStatus;
  profileCompleted: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminRegistryEntry {
  uid: string;
  label: string;
  email?: string;
  grantedBy: string;
  createdAt: Timestamp | null;
}

export interface Submission {
  id: string;
  submissionCode: string;
  studentUid: string;
  studentName: string;
  title: string;
  category: SubmissionCategory;
  description: string;
  visibility: SubmissionVisibility;
  status: SubmissionStatus;
  imageUrl?: string;
  imageName?: string;
  documentUrl?: string;
  documentName?: string;
  adminNotes?: string;
  replyCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReplyMessage {
  id: string;
  submissionId: string;
  studentUid: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAt: Timestamp | null;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  submissionId?: string;
  read: boolean;
  createdAt: Timestamp | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  pinned: boolean;
  published: boolean;
  authorUid: string;
  authorName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: ActivityAction;
  targetType: 'submission' | 'announcement' | 'user' | 'admin';
  targetId: string;
  summary: string;
  createdAt: Timestamp | null;
}

export const SUBMISSION_CATEGORIES: { value: SubmissionCategory; label: string; description: string }[] = [
  { value: 'idea', label: 'Idea', description: 'New campus concepts and creative initiatives' },
  { value: 'suggestion', label: 'Suggestion', description: 'Improvements to services, facilities, or workflows' },
  { value: 'complaint', label: 'Complaint', description: 'Formal concern requiring administrative attention' },
  { value: 'question', label: 'Question', description: 'Direct inquiry for campus administration' },
  { value: 'campus_info', label: 'Campus Information', description: 'Updates, notices, or helpful campus details' },
  { value: 'event_proposal', label: 'Event Proposal', description: 'Student clubs, workshops, or seminar proposals' },
  { value: 'technical_issue', label: 'Technical Problem', description: 'Wi-Fi, portal, lab equipment, or IT reports' },
  { value: 'feedback', label: 'General Feedback', description: 'Observations on campus life and policies' },
  { value: 'other', label: 'Other Contribution', description: 'Anything else you want to share with admin' },
];

export const SUBMISSION_STATUSES: { value: SubmissionStatus; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'archived', label: 'Archived' },
];

export const ANNOUNCEMENT_CATEGORIES: { value: AnnouncementCategory; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'academic', label: 'Academic' },
  { value: 'event', label: 'Campus Event' },
  { value: 'policy', label: 'Policy Update' },
  { value: 'urgent', label: 'Urgent Notice' },
];

export const VALIDATION_LIMITS = {
  displayNameMax: 120,
  studentIdMax: 40,
  departmentMax: 100,
  yearOfStudyMax: 40,
  bioMax: 400,
  titleMin: 3,
  titleMax: 160,
  descriptionMin: 10,
  descriptionMax: 5000,
  adminNotesMax: 2000,
  replyMax: 3000,
  announcementTitleMin: 3,
  announcementTitleMax: 160,
  announcementContentMin: 10,
  announcementContentMax: 5000,
  maxImageBytes: 5 * 1024 * 1024,
  maxDocumentBytes: 10 * 1024 * 1024,
} as const;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export function getCategoryLabel(category: SubmissionCategory): string {
  return SUBMISSION_CATEGORIES.find((c) => c.value === category)?.label ?? 'Other';
}

export function getStatusLabel(status: SubmissionStatus): string {
  return SUBMISSION_STATUSES.find((s) => s.value === status)?.label ?? status;
}

export function getAnnouncementCategoryLabel(category: AnnouncementCategory): string {
  return ANNOUNCEMENT_CATEGORIES.find((c) => c.value === category)?.label ?? category;
}

export function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    const date = ts.toDate();
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Just now';
  }
}

export function formatShortDate(ts: Timestamp | null | undefined): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

export function getTimestampMillis(ts: Timestamp | null | undefined): number {
  if (!ts) return Date.now();
  try {
    return ts.toMillis();
  } catch {
    return 0;
  }
}
