import {
  AlertCircle,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { extractFriendlyErrorMessage } from '../lib/firebase';
import {
  adminDeleteSubmission,
  adminUpdateSubmission,
  sendSubmissionReply,
  subscribeRepliesForSubmission,
} from '../services/campusService';
import {
  formatTimestamp,
  getCategoryLabel,
  SUBMISSION_CATEGORIES,
  SUBMISSION_STATUSES,
  VALIDATION_LIMITS,
  type ReplyMessage,
  type Submission,
  type SubmissionCategory,
  type SubmissionStatus,
  type SubmissionVisibility,
  type UserProfile,
} from '../types/campus';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusText } from './StatusText';

interface SubmissionDetailModalProps {
  submission: Submission | null;
  currentUser: UserProfile;
  isAdminView: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function SubmissionDetailModal({
  submission,
  currentUser,
  isAdminView,
  onClose,
  onDeleted,
}: SubmissionDetailModalProps) {
  const [replies, setReplies] = useState<ReplyMessage[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  // Admin editing state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<SubmissionCategory>('idea');
  const [editDescription, setEditDescription] = useState('');
  const [editVisibility, setEditVisibility] = useState<SubmissionVisibility>('private');
  const [editStatus, setEditStatus] = useState<SubmissionStatus>('submitted');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canSeeThread = Boolean(
    submission && (isAdminView || submission.studentUid === currentUser.uid)
  );

  useEffect(() => {
    if (!submission) return;
    setEditTitle(submission.title);
    setEditCategory(submission.category);
    setEditDescription(submission.description);
    setEditVisibility(submission.visibility);
    setEditStatus(submission.status);
    setEditAdminNotes(submission.adminNotes || '');
    setEditing(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setImgBroken(false);
  }, [submission]);

  useEffect(() => {
    if (!submission || !canSeeThread) {
      setReplies([]);
      return;
    }
    setRepliesLoading(true);
    const unsub = subscribeRepliesForSubmission(
      submission.id,
      submission.studentUid,
      isAdminView,
      (items) => {
        setReplies(items);
        setRepliesLoading(false);
      },
      (err) => {
        setErrorMsg(extractFriendlyErrorMessage(err));
        setRepliesLoading(false);
      }
    );
    return unsub;
  }, [submission, canSeeThread, isAdminView]);

  if (!submission) return null;

  const isOwner = submission.studentUid === currentUser.uid;
  const canStudentReply =
    !isAdminView &&
    isOwner &&
    currentUser.status === 'active' &&
    submission.status !== 'archived';

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setReplyBusy(true);
    try {
      await sendSubmissionReply({
        submission,
        authorUid: currentUser.uid,
        authorName: currentUser.displayName,
        authorRole: isAdminView ? 'admin' : 'student',
        message: replyText,
      });
      setReplyText('');
      setSuccessMsg(isAdminView ? 'Reply sent and student notified.' : 'Follow-up message sent to administration.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setReplyBusy(false);
    }
  };

  const handleQuickStatus = async (nextStatus: SubmissionStatus) => {
    if (!isAdminView) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingEdit(true);
    try {
      await adminUpdateSubmission(
        submission,
        { status: nextStatus },
        { uid: currentUser.uid, name: currentUser.displayName }
      );
      setEditStatus(nextStatus);
      setSuccessMsg(`Status updated to ${nextStatus.replace('_', ' ')} and student notified.`);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveAdminEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdminView) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingEdit(true);
    try {
      await adminUpdateSubmission(
        submission,
        {
          title: editTitle,
          category: editCategory,
          description: editDescription,
          visibility: editVisibility,
          status: editStatus,
          adminNotes: editAdminNotes,
        },
        { uid: currentUser.uid, name: currentUser.displayName }
      );
      setEditing(false);
      setSuccessMsg('Submission updated and recorded in audit history.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isAdminView) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await adminDeleteSubmission(submission, {
        uid: currentUser.uid,
        name: currentUser.displayName,
      });
      setConfirmDeleteOpen(false);
      onDeleted?.();
      onClose();
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="submission-detail-title"
      >
        <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {submission.submissionCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getCategoryLabel(submission.category)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {submission.visibility === 'private' ? (
                    <>
                      <Lock className="w-3 h-3" /> Private
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3" /> Public
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <StatusText status={submission.status} />
              </div>
              <h2
                id="submission-detail-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug"
              >
                {submission.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close submission detail"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs">
                {successMsg}
              </div>
            )}

            {/* Admin Quick Moderation Toolbar */}
            {isAdminView && (
              <div className="pb-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Administrator Moderation
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleQuickStatus('under_review')}
                      className="px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Under Review
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleQuickStatus('approved')}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleQuickStatus('rejected')}
                      className="px-3 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleQuickStatus('resolved')}
                      className="px-3 py-1.5 text-xs font-medium text-blue-800 dark:text-blue-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleQuickStatus('archived')}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Archive
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {editing ? 'Cancel Edit' : 'Edit Submission'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Submission
                  </button>
                </div>
              </div>
            )}

            {/* Admin Inline Edit Form */}
            {isAdminView && editing ? (
              <form
                onSubmit={handleSaveAdminEdit}
                className="space-y-4 pb-5 border-b border-slate-200 dark:border-slate-800"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.titleMax}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as SubmissionCategory)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {SUBMISSION_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as SubmissionStatus)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {SUBMISSION_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Visibility
                    </label>
                    <select
                      value={editVisibility}
                      onChange={(e) => setEditVisibility(e.target.value as SubmissionVisibility)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="private">Private to Admin</option>
                      <option value="public">Public to Students</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    required
                    maxLength={VALIDATION_LIMITS.descriptionMax}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Internal Administrator Notes (Private)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={VALIDATION_LIMITS.adminNotesMax}
                    value={editAdminNotes}
                    onChange={(e) => setEditAdminNotes(e.target.value)}
                    placeholder="Record review context, department routing, or follow-up details..."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg disabled:opacity-50"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Metadata Strip */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Submitted by{' '}
                    <strong className="font-medium text-slate-800 dark:text-slate-200">
                      {submission.studentName}
                    </strong>
                  </span>
                  <span className="font-mono">Created {formatTimestamp(submission.createdAt)}</span>
                  <span className="font-mono">Updated {formatTimestamp(submission.updatedAt)}</span>
                </div>

                {/* Description */}
                <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {submission.description}
                </div>

                {/* Internal Admin Notes (Visible only to Admin) */}
                {isAdminView && submission.adminNotes && (
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Internal Administrator Notes
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                      {submission.adminNotes}
                    </p>
                  </div>
                )}

                {/* Attachments */}
                {(submission.imageUrl || submission.documentUrl) && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Attachments
                    </p>
                    {submission.imageUrl && (
                      <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        {!imgBroken ? (
                          <img
                            src={submission.imageUrl}
                            alt={submission.imageName || 'Submission image attachment'}
                            referrerPolicy="no-referrer"
                            onError={() => setImgBroken(true)}
                            className="max-h-80 w-full object-contain bg-slate-100 dark:bg-slate-950"
                          />
                        ) : (
                          <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                            Image preview unavailable. Use the link below to open the file directly.
                          </div>
                        )}
                        <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                          <span className="truncate text-slate-600 dark:text-slate-400">
                            {submission.imageName || 'Image Attachment'}
                          </span>
                          <a
                            href={submission.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}

                    {submission.documentUrl && (
                      <a
                        href={submission.documentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-xs"
                      >
                        <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium truncate">
                          <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                          <span className="truncate">
                            {submission.documentName || 'Supporting Document'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0">
                          Download <ExternalLink className="w-3 h-3" />
                        </span>
                      </a>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Direct Communication Thread */}
            {canSeeThread && (
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-slate-500" />
                    Direct Communication Thread
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {replies.length} {replies.length === 1 ? 'message' : 'messages'}
                  </span>
                </div>

                {repliesLoading ? (
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                    <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  </div>
                ) : replies.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                    No replies yet. Messages sent here stay directly inside CampusConnect—no email
                    required.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {replies.map((reply) => (
                      <div
                        key={reply.id}
                        className={`p-4 rounded-lg border ${
                          reply.authorRole === 'admin'
                            ? 'bg-blue-50/50 dark:bg-blue-950/25 border-blue-200/80 dark:border-blue-900/60'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {reply.authorName}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              {' '}
                              · {reply.authorRole === 'admin' ? 'Administrator' : 'Student'}
                            </span>
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {formatTimestamp(reply.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {reply.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply Composer */}
                {(isAdminView || canStudentReply) && (
                  <form onSubmit={handleSendReply} className="space-y-2.5 pt-2">
                    <label
                      htmlFor="thread-reply-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {isAdminView ? 'Reply to Student' : 'Send Follow-up to Administration'}
                    </label>
                    <textarea
                      id="thread-reply-input"
                      rows={3}
                      maxLength={VALIDATION_LIMITS.replyMax}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={
                        isAdminView
                          ? 'Write an official administrative response...'
                          : 'Add clarification or respond to the administrator...'
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={replyBusy || !replyText.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {replyBusy ? 'Sending...' : 'Send Message'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Submission Permanently"
        description={`Are you sure you want to delete "${submission.title}" (${submission.submissionCode})? This action cannot be undone and will be logged in the administrator audit history.`}
        confirmLabel="Delete Submission"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
