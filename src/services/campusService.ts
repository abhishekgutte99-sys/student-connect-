import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase';
import {
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_IMAGE_TYPES,
  getCategoryLabel,
  getStatusLabel,
  getTimestampMillis,
  VALIDATION_LIMITS,
  type AccountStatus,
  type ActivityAction,
  type ActivityLog,
  type AdminRegistryEntry,
  type Announcement,
  type AnnouncementCategory,
  type AppNotification,
  type ReplyMessage,
  type Submission,
  type SubmissionCategory,
  type SubmissionStatus,
  type SubmissionVisibility,
  type UserProfile,
} from '../types/campus';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const ADMIN_INBOX_UID = 'ADMIN_INBOX';

function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

function generateSubmissionCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `CC-${year}-${suffix}`;
}

function trimToMax(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

// ============================================================================
// Admin Authorization & User Profile Management
// ============================================================================

export async function verifyAdminAccess(firebaseUser: FirebaseUser): Promise<boolean> {
  const isBootstrappedEmail =
    Boolean(firebaseUser.email) &&
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
    firebaseUser.emailVerified === true;

  if (isBootstrappedEmail) {
    return true;
  }

  const adminDocPath = `admins/${firebaseUser.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return snap.exists();
  } catch (error) {
    // Permission denied means user is not in admins; log only unexpected failures
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, adminDocPath);
  }
}

export async function ensureUserProfile(
  firebaseUser: FirebaseUser,
  isAdminUser: boolean
): Promise<UserProfile> {
  const userPath = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existingData = snap.data() as UserProfile;
      // Sync admin role if bootstrapped or granted via /admins registry
      if (isAdminUser && existingData.role !== 'admin') {
        await updateDoc(userRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        const refreshed = await getDoc(userRef);
        return refreshed.data() as UserProfile;
      }
      return existingData;
    }

    const isPhoneProvider =
      firebaseUser.providerData.some((p) => p.providerId === 'phone') ||
      Boolean(firebaseUser.phoneNumber && !firebaseUser.email);

    const fallbackName =
      firebaseUser.displayName?.trim() ||
      (firebaseUser.email ? firebaseUser.email.split('@')[0] : '') ||
      (firebaseUser.phoneNumber ? `Student ${firebaseUser.phoneNumber.slice(-4)}` : 'Campus Student');

    const newProfilePayload: Record<string, unknown> = {
      uid: firebaseUser.uid,
      displayName: trimToMax(fallbackName, VALIDATION_LIMITS.displayNameMax),
      authProvider: isPhoneProvider ? 'phone' : 'google',
      role: isAdminUser ? 'admin' : 'student',
      status: 'active',
      profileCompleted: Boolean(firebaseUser.displayName?.trim()),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (firebaseUser.email) {
      newProfilePayload.email = trimToMax(firebaseUser.email, 254);
    }
    if (firebaseUser.phoneNumber) {
      newProfilePayload.phoneNumber = trimToMax(firebaseUser.phoneNumber, 32);
    }
    if (firebaseUser.photoURL && firebaseUser.photoURL.startsWith('https://')) {
      newProfilePayload.photoURL = trimToMax(firebaseUser.photoURL, 1000);
    }

    await setDoc(userRef, newProfilePayload);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName: string;
    studentIdNumber?: string;
    department?: string;
    yearOfStudy?: string;
    bio?: string;
  }
): Promise<UserProfile> {
  const displayName = trimToMax(updates.displayName, VALIDATION_LIMITS.displayNameMax);
  if (displayName.length < 1) {
    throw new Error('Display name is required.');
  }

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const payload: Record<string, unknown> = {
    displayName,
    studentIdNumber: trimToMax(updates.studentIdNumber || '', VALIDATION_LIMITS.studentIdMax),
    department: trimToMax(updates.department || '', VALIDATION_LIMITS.departmentMax),
    yearOfStudy: trimToMax(updates.yearOfStudy || '', VALIDATION_LIMITS.yearOfStudyMax),
    bio: trimToMax(updates.bio || '', VALIDATION_LIMITS.bioMax),
    profileCompleted: true,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(userRef, payload);
    const snap = await getDoc(userRef);
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

// ============================================================================
// File Attachment Validation & Upload (Firebase Storage)
// ============================================================================

export function validateAttachmentFile(file: File, kind: 'image' | 'document'): string | null {
  if (kind === 'image') {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return 'Only JPEG, PNG, WebP, or GIF images are permitted.';
    }
    if (file.size > VALIDATION_LIMITS.maxImageBytes) {
      return 'Image size must be 5 MB or smaller.';
    }
    return null;
  }

  if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) {
    return 'Only PDF, DOC, DOCX, or TXT documents are permitted.';
  }
  if (file.size > VALIDATION_LIMITS.maxDocumentBytes) {
    return 'Document size must be 10 MB or smaller.';
  }
  return null;
}

export async function uploadSubmissionAttachment(
  uid: string,
  submissionId: string,
  file: File,
  kind: 'image' | 'document'
): Promise<{ url: string; name: string }> {
  const validationError = validateAttachmentFile(file, kind);
  if (validationError) {
    throw new Error(validationError);
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
  const folder = kind === 'image' ? 'images' : 'documents';
  const storagePath = `submissions/${uid}/${submissionId}/${folder}/${Date.now()}_${safeName}`;
  const fileRef = ref(storage, storagePath);

  try {
    await uploadBytes(fileRef, file, { contentType: file.type });
    const url = await getDownloadURL(fileRef);
    return { url, name: trimToMax(file.name, 200) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('storage/unauthorized') || message.includes('storage/bucket-not-found')) {
      throw new Error(
        'Firebase Storage is not enabled or storage.rules is not deployed for this project yet. You can submit without an attachment or enable Storage in the Firebase Console.'
      );
    }
    throw new Error(`Attachment upload failed: ${message}`);
  }
}

// ============================================================================
// Submissions (Student Create, Scoped Reads, Admin Full Moderation)
// ============================================================================

export async function createSubmission(input: {
  studentUid: string;
  studentName: string;
  title: string;
  category: SubmissionCategory;
  description: string;
  visibility: SubmissionVisibility;
  imageFile?: File | null;
  documentFile?: File | null;
}): Promise<Submission> {
  const title = trimToMax(input.title, VALIDATION_LIMITS.titleMax);
  const description = trimToMax(input.description, VALIDATION_LIMITS.descriptionMax);
  const studentName = trimToMax(input.studentName || 'Campus Student', VALIDATION_LIMITS.displayNameMax);

  if (title.length < VALIDATION_LIMITS.titleMin) {
    throw new Error(`Title must be at least ${VALIDATION_LIMITS.titleMin} characters.`);
  }
  if (description.length < VALIDATION_LIMITS.descriptionMin) {
    throw new Error(`Description must be at least ${VALIDATION_LIMITS.descriptionMin} characters.`);
  }

  const submissionId = generateSafeId('sub');
  const submissionCode = generateSubmissionCode();

  let uploadedImage: { url: string; name: string } | null = null;
  let uploadedDocument: { url: string; name: string } | null = null;

  if (input.imageFile) {
    uploadedImage = await uploadSubmissionAttachment(
      input.studentUid,
      submissionId,
      input.imageFile,
      'image'
    );
  }
  if (input.documentFile) {
    uploadedDocument = await uploadSubmissionAttachment(
      input.studentUid,
      submissionId,
      input.documentFile,
      'document'
    );
  }

  const payload: Record<string, unknown> = {
    submissionCode,
    studentUid: input.studentUid,
    studentName,
    title,
    category: input.category,
    description,
    visibility: input.visibility,
    status: 'submitted',
    replyCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (uploadedImage) {
    payload.imageUrl = uploadedImage.url;
    payload.imageName = uploadedImage.name;
  }
  if (uploadedDocument) {
    payload.documentUrl = uploadedDocument.url;
    payload.documentName = uploadedDocument.name;
  }

  const submissionPath = `submissions/${submissionId}`;
  try {
    await setDoc(doc(db, 'submissions', submissionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, submissionPath);
  }

  // Create student confirmation notification & admin alert notification
  await Promise.all([
    createNotificationRecord({
      recipientUid: input.studentUid,
      recipientRole: 'student',
      type: 'submission_received',
      title: 'Submission Received',
      message: `Your ${getCategoryLabel(input.category).toLowerCase()} "${title.slice(0, 80)}" (${submissionCode}) was received.`,
      submissionId,
    }),
    createNotificationRecord({
      recipientUid: ADMIN_INBOX_UID,
      recipientRole: 'admin',
      type: 'new_submission',
      title: `New ${getCategoryLabel(input.category)} Submission`,
      message: `${studentName} submitted "${title.slice(0, 80)}" (${submissionCode}).`,
      submissionId,
    }),
  ]);

  const savedSnap = await getDoc(doc(db, 'submissions', submissionId));
  return { id: submissionId, ...(savedSnap.data() as Omit<Submission, 'id'>) };
}

export function subscribeStudentSubmissions(
  uid: string,
  onData: (submissions: Submission[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'submissions'), where('studentUid', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'submissions');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribePublicApprovedSubmissions(
  onData: (submissions: Submission[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'submissions'),
    where('visibility', '==', 'public'),
    where('status', '==', 'approved'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'submissions');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeAllSubmissionsAdmin(
  onData: (submissions: Submission[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'submissions'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Submission, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'submissions');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function adminUpdateSubmission(
  submission: Submission,
  updates: {
    title?: string;
    category?: SubmissionCategory;
    description?: string;
    visibility?: SubmissionVisibility;
    status?: SubmissionStatus;
    adminNotes?: string;
  },
  actor: { uid: string; name: string }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.title !== undefined) {
    const cleanTitle = trimToMax(updates.title, VALIDATION_LIMITS.titleMax);
    if (cleanTitle.length < VALIDATION_LIMITS.titleMin) {
      throw new Error(`Title must be at least ${VALIDATION_LIMITS.titleMin} characters.`);
    }
    payload.title = cleanTitle;
  }
  if (updates.category !== undefined) {
    payload.category = updates.category;
  }
  if (updates.description !== undefined) {
    const cleanDesc = trimToMax(updates.description, VALIDATION_LIMITS.descriptionMax);
    if (cleanDesc.length < VALIDATION_LIMITS.descriptionMin) {
      throw new Error(`Description must be at least ${VALIDATION_LIMITS.descriptionMin} characters.`);
    }
    payload.description = cleanDesc;
  }
  if (updates.visibility !== undefined) {
    payload.visibility = updates.visibility;
  }
  if (updates.status !== undefined) {
    payload.status = updates.status;
  }
  if (updates.adminNotes !== undefined) {
    payload.adminNotes = trimToMax(updates.adminNotes, VALIDATION_LIMITS.adminNotesMax);
  }

  const submissionPath = `submissions/${submission.id}`;
  try {
    await updateDoc(doc(db, 'submissions', submission.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, submissionPath);
  }

  const statusChanged = updates.status !== undefined && updates.status !== submission.status;
  let logAction: ActivityAction = 'submission_edited';
  let summary = `Updated submission ${submission.submissionCode} ("${submission.title.slice(0, 60)}").`;

  if (statusChanged && updates.status) {
    if (updates.status === 'approved') {
      logAction = 'submission_approved';
      summary = `Approved submission ${submission.submissionCode}.`;
    } else if (updates.status === 'rejected') {
      logAction = 'submission_rejected';
      summary = `Rejected submission ${submission.submissionCode}.`;
    } else if (updates.status === 'archived') {
      logAction = 'submission_archived';
      summary = `Archived submission ${submission.submissionCode}.`;
    } else {
      logAction = 'submission_status_changed';
      summary = `Changed ${submission.submissionCode} status from ${getStatusLabel(submission.status)} to ${getStatusLabel(updates.status)}.`;
    }

    const notifType =
      updates.status === 'approved'
        ? 'submission_approved'
        : updates.status === 'rejected'
          ? 'submission_rejected'
          : 'status_changed';

    await createNotificationRecord({
      recipientUid: submission.studentUid,
      recipientRole: 'student',
      type: notifType,
      title: `Submission ${getStatusLabel(updates.status)}`,
      message: `Your submission "${submission.title.slice(0, 75)}" (${submission.submissionCode}) is now marked as ${getStatusLabel(updates.status)}.`,
      submissionId: submission.id,
    });
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: logAction,
    targetType: 'submission',
    targetId: submission.id,
    summary,
  });
}

export async function adminDeleteSubmission(
  submission: Submission,
  actor: { uid: string; name: string }
): Promise<void> {
  const submissionPath = `submissions/${submission.id}`;
  try {
    await deleteDoc(doc(db, 'submissions', submission.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, submissionPath);
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: 'submission_deleted',
    targetType: 'submission',
    targetId: submission.id,
    summary: `Deleted submission ${submission.submissionCode} ("${submission.title.slice(0, 70)}").`,
  });
}

// ============================================================================
// Replies (Direct Student <-> Admin In-App Thread)
// ============================================================================

export function subscribeRepliesForSubmission(
  submissionId: string,
  studentUid: string,
  isAdminUser: boolean,
  onData: (replies: ReplyMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = isAdminUser
    ? query(collection(db, 'replies'), where('submissionId', '==', submissionId), limit(100))
    : query(
        collection(db, 'replies'),
        where('submissionId', '==', submissionId),
        where('studentUid', '==', studentUid),
        limit(100)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ReplyMessage, 'id'>) }))
        .sort((a, b) => getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'replies');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function sendSubmissionReply(input: {
  submission: Submission;
  authorUid: string;
  authorName: string;
  authorRole: 'student' | 'admin';
  message: string;
}): Promise<void> {
  const cleanMessage = trimToMax(input.message, VALIDATION_LIMITS.replyMax);
  if (!cleanMessage) {
    throw new Error('Reply message cannot be empty.');
  }

  const replyId = generateSafeId('rep');
  const replyPath = `replies/${replyId}`;

  try {
    await setDoc(doc(db, 'replies', replyId), {
      submissionId: input.submission.id,
      studentUid: input.submission.studentUid,
      authorUid: input.authorUid,
      authorName: trimToMax(input.authorName, VALIDATION_LIMITS.displayNameMax),
      authorRole: input.authorRole,
      message: cleanMessage,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, replyPath);
  }

  if (input.authorRole === 'admin') {
    try {
      await updateDoc(doc(db, 'submissions', input.submission.id), {
        replyCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `submissions/${input.submission.id}`);
    }

    await createNotificationRecord({
      recipientUid: input.submission.studentUid,
      recipientRole: 'student',
      type: 'admin_reply',
      title: 'Administrator Replied',
      message: `Admin replied on "${input.submission.title.slice(0, 70)}": ${cleanMessage.slice(0, 120)}`,
      submissionId: input.submission.id,
    });

    await recordActivityLog({
      actorUid: input.authorUid,
      actorName: input.authorName,
      action: 'admin_replied',
      targetType: 'submission',
      targetId: input.submission.id,
      summary: `Replied to ${input.submission.submissionCode} (${input.submission.studentName}).`,
    });
  } else {
    await createNotificationRecord({
      recipientUid: ADMIN_INBOX_UID,
      recipientRole: 'admin',
      type: 'student_reply',
      title: 'Student Follow-up Reply',
      message: `${input.authorName} replied on ${input.submission.submissionCode}: ${cleanMessage.slice(0, 120)}`,
      submissionId: input.submission.id,
    });
  }
}

// ============================================================================
// Notifications (Student & Admin In-App Feed)
// ============================================================================

async function createNotificationRecord(input: {
  recipientUid: string;
  recipientRole: 'student' | 'admin';
  type: AppNotification['type'];
  title: string;
  message: string;
  submissionId?: string;
}): Promise<void> {
  const notifId = generateSafeId('ntf');
  const payload: Record<string, unknown> = {
    recipientUid: input.recipientUid,
    recipientRole: input.recipientRole,
    type: input.type,
    title: trimToMax(input.title, 140),
    message: trimToMax(input.message, 500),
    read: false,
    createdAt: serverTimestamp(),
  };
  if (input.submissionId) {
    payload.submissionId = input.submissionId;
  }

  try {
    await setDoc(doc(db, 'notifications', notifId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export function subscribeNotifications(
  recipientUid: string,
  recipientRole: 'student' | 'admin',
  onData: (items: AppNotification[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('recipientRole', '==', recipientRole),
    where('recipientUid', '==', recipientUid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notifications: AppNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  await Promise.all(unread.map((n) => markNotificationRead(n.id)));
}

// ============================================================================
// Announcements (Published for Students, Full CRUD for Admin)
// ============================================================================

export function subscribeAnnouncements(
  isAdminUser: boolean,
  onData: (items: Announcement[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = isAdminUser
    ? query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(100))
    : query(collection(db, 'announcements'), where('published', '==', true), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
        });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function adminCreateAnnouncement(input: {
  title: string;
  content: string;
  category: AnnouncementCategory;
  pinned: boolean;
  published: boolean;
  authorUid: string;
  authorName: string;
}): Promise<void> {
  const title = trimToMax(input.title, VALIDATION_LIMITS.announcementTitleMax);
  const content = trimToMax(input.content, VALIDATION_LIMITS.announcementContentMax);

  if (title.length < VALIDATION_LIMITS.announcementTitleMin) {
    throw new Error(`Title must be at least ${VALIDATION_LIMITS.announcementTitleMin} characters.`);
  }
  if (content.length < VALIDATION_LIMITS.announcementContentMin) {
    throw new Error(`Content must be at least ${VALIDATION_LIMITS.announcementContentMin} characters.`);
  }

  const announcementId = generateSafeId('ann');
  try {
    await setDoc(doc(db, 'announcements', announcementId), {
      title,
      content,
      category: input.category,
      pinned: input.pinned,
      published: input.published,
      authorUid: input.authorUid,
      authorName: trimToMax(input.authorName, VALIDATION_LIMITS.displayNameMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${announcementId}`);
  }

  await recordActivityLog({
    actorUid: input.authorUid,
    actorName: input.authorName,
    action: 'announcement_created',
    targetType: 'announcement',
    targetId: announcementId,
    summary: `${input.published ? 'Published' : 'Drafted'} announcement "${title.slice(0, 80)}".`,
  });
}

export async function adminUpdateAnnouncement(
  announcementId: string,
  updates: {
    title: string;
    content: string;
    category: AnnouncementCategory;
    pinned: boolean;
    published: boolean;
  },
  actor: { uid: string; name: string }
): Promise<void> {
  const title = trimToMax(updates.title, VALIDATION_LIMITS.announcementTitleMax);
  const content = trimToMax(updates.content, VALIDATION_LIMITS.announcementContentMax);
  if (title.length < VALIDATION_LIMITS.announcementTitleMin) {
    throw new Error(`Title must be at least ${VALIDATION_LIMITS.announcementTitleMin} characters.`);
  }
  if (content.length < VALIDATION_LIMITS.announcementContentMin) {
    throw new Error(`Content must be at least ${VALIDATION_LIMITS.announcementContentMin} characters.`);
  }

  try {
    await updateDoc(doc(db, 'announcements', announcementId), {
      title,
      content,
      category: updates.category,
      pinned: updates.pinned,
      published: updates.published,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${announcementId}`);
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: 'announcement_updated',
    targetType: 'announcement',
    targetId: announcementId,
    summary: `Updated announcement "${title.slice(0, 80)}" (${updates.published ? 'Published' : 'Draft'}).`,
  });
}

export async function adminDeleteAnnouncement(
  announcement: Announcement,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcement.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${announcement.id}`);
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: 'announcement_deleted',
    targetType: 'announcement',
    targetId: announcement.id,
    summary: `Deleted announcement "${announcement.title.slice(0, 80)}".`,
  });
}

// ============================================================================
// Admin Student Account Management, Admin UID Registry & Audit Logs
// ============================================================================

export function subscribeAllUsersAdmin(
  onData: (users: UserProfile[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as UserProfile);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function adminSetUserStatus(
  targetUser: UserProfile,
  nextStatus: AccountStatus,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: nextStatus === 'suspended' ? 'user_suspended' : 'user_reactivated',
    targetType: 'user',
    targetId: targetUser.uid,
    summary: `${nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} student account ${targetUser.displayName}.`,
  });
}

export async function listVerifiedAdmins(): Promise<AdminRegistryEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminRegistryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addVerifiedAdminUid(input: {
  uid: string;
  label: string;
  email?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const cleanUid = input.uid.trim();
  if (!cleanUid || cleanUid.length > 128 || !ID_PATTERN.test(cleanUid)) {
    throw new Error('Firebase UID must contain only letters, numbers, hyphens, or underscores.');
  }
  const cleanLabel = trimToMax(input.label, 120);
  if (!cleanLabel) {
    throw new Error('Administrator label is required.');
  }

  const payload: Record<string, unknown> = {
    uid: cleanUid,
    label: cleanLabel,
    grantedBy: input.actorUid,
    createdAt: serverTimestamp(),
  };
  if (input.email?.trim()) {
    payload.email = trimToMax(input.email, 254);
  }

  try {
    await setDoc(doc(db, 'admins', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }

  await recordActivityLog({
    actorUid: input.actorUid,
    actorName: input.actorName,
    action: 'admin_added',
    targetType: 'admin',
    targetId: cleanUid,
    summary: `Granted verified administrator role to UID ${cleanUid} (${cleanLabel}).`,
  });
}

export async function removeVerifiedAdminUid(
  targetUid: string,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${targetUid}`);
  }

  await recordActivityLog({
    actorUid: actor.uid,
    actorName: actor.name,
    action: 'admin_removed',
    targetType: 'admin',
    targetId: targetUid,
    summary: `Revoked administrator role for UID ${targetUid}.`,
  });
}

export function subscribeActivityLogsAdmin(
  onData: (logs: ActivityLog[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityLog, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'activityLogs');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

async function recordActivityLog(input: {
  actorUid: string;
  actorName: string;
  action: ActivityAction;
  targetType: ActivityLog['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = generateSafeId('log');
  try {
    await setDoc(doc(db, 'activityLogs', logId), {
      actorUid: input.actorUid,
      actorName: trimToMax(input.actorName, VALIDATION_LIMITS.displayNameMax),
      action: input.action,
      targetType: input.targetType,
      targetId: trimToMax(input.targetId, 128),
      summary: trimToMax(input.summary, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${logId}`);
  }
}

// ============================================================================
// CSV Export Utility (Formula-Injection Safe)
// ============================================================================

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSubmissionsToCsv(submissions: Submission[]): void {
  const headers = [
    'Submission Code',
    'Title',
    'Category',
    'Status',
    'Visibility',
    'Student Name',
    'Student UID',
    'Description',
    'Admin Notes',
    'Image Attachment',
    'Document Attachment',
    'Created At',
    'Updated At',
  ];

  const rows = submissions.map((s) => [
    s.submissionCode,
    s.title,
    getCategoryLabel(s.category),
    getStatusLabel(s.status),
    s.visibility,
    s.studentName,
    s.studentUid,
    s.description,
    s.adminNotes || '',
    s.imageUrl || '',
    s.documentUrl || '',
    s.createdAt ? s.createdAt.toDate().toISOString() : '',
    s.updatedAt ? s.updatedAt.toDate().toISOString() : '',
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `campusconnect-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
