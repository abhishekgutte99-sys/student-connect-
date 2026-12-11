import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Globe,
  Image as ImageIcon,
  Lock,
  Send,
  X,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { extractFriendlyErrorMessage } from '../lib/firebase';
import { createSubmission, validateAttachmentFile } from '../services/campusService';
import {
  formatTimestamp,
  getCategoryLabel,
  SUBMISSION_CATEGORIES,
  VALIDATION_LIMITS,
  type Submission,
  type SubmissionCategory,
  type SubmissionVisibility,
  type UserProfile,
} from '../types/campus';

interface SubmissionFormProps {
  profile: UserProfile;
  initialCategory?: SubmissionCategory;
  initialVisibility?: SubmissionVisibility;
  heading?: string;
  subtitle?: string;
  onSuccess?: (created: Submission) => void;
  onViewSubmission?: (submission: Submission) => void;
}

export function SubmissionForm({
  profile,
  initialCategory = 'idea',
  initialVisibility = 'private',
  heading = 'Submit New Contribution',
  subtitle = 'Send ideas, report campus issues, or share proposals directly with administration. No email required.',
  onSuccess,
  onViewSubmission,
}: SubmissionFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SubmissionCategory>(initialCategory);
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<SubmissionVisibility>(initialVisibility);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdSubmission, setCreatedSubmission] = useState<Submission | null>(null);

  const isSuspended = profile.status === 'suspended';

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setImageFile(null);
      return;
    }
    const err = validateAttachmentFile(file, 'image');
    if (err) {
      setErrorMessage(err);
      e.target.value = '';
      return;
    }
    setImageFile(file);
  };

  const handleDocumentChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setDocumentFile(null);
      return;
    }
    const err = validateAttachmentFile(file, 'document');
    if (err) {
      setErrorMessage(err);
      e.target.value = '';
      return;
    }
    setDocumentFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      setErrorMessage('Your account is currently suspended and cannot create new submissions.');
      return;
    }

    setErrorMessage(null);

    if (title.trim().length < VALIDATION_LIMITS.titleMin) {
      setErrorMessage(`Please enter a title of at least ${VALIDATION_LIMITS.titleMin} characters.`);
      return;
    }
    if (description.trim().length < VALIDATION_LIMITS.descriptionMin) {
      setErrorMessage(
        `Please enter a detailed description of at least ${VALIDATION_LIMITS.descriptionMin} characters.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSubmission({
        studentUid: profile.uid,
        studentName: profile.displayName,
        title,
        category,
        description,
        visibility,
        imageFile,
        documentFile,
      });
      setCreatedSubmission(created);
      setTitle('');
      setDescription('');
      setImageFile(null);
      setDocumentFile(null);
      onSuccess?.(created);
    } catch (error) {
      setErrorMessage(extractFriendlyErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (createdSubmission) {
    return (
      <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex items-start gap-3 mb-4">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Contribution Submitted
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Your contribution has been recorded in Firebase and routed to campus administration.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 my-5 border-y border-slate-200 dark:border-slate-800 text-sm">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Reference ID</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5">
              {createdSubmission.submissionCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Category</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
              {getCategoryLabel(createdSubmission.category)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Visibility</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
              {createdSubmission.visibility === 'private'
                ? 'Private to Administration'
                : 'Public (upon Admin Approval)'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Submitted At</dt>
            <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 mt-1">
              {formatTimestamp(createdSubmission.createdAt)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-3">
          {onViewSubmission && (
            <button
              type="button"
              onClick={() => onViewSubmission(createdSubmission)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              View Submission & Thread
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreatedSubmission(null)}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Submit Another Contribution
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
      <div className="mb-6 pb-5 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{heading}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>
      </div>

      {isSuspended && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>
            Your student account is suspended. You can still review previous submissions and
            announcements, but creating new submissions is disabled.
          </span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Title */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="sub-title"
              className="text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Submission Title
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {title.length}/{VALIDATION_LIMITS.titleMax}
            </span>
          </div>
          <input
            id="sub-title"
            type="text"
            required
            disabled={isSuspended || submitting}
            maxLength={VALIDATION_LIMITS.titleMax}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Summarize your idea, report, or question clearly"
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent disabled:opacity-60"
          />
        </div>

        {/* Category & Visibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="sub-category"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Category
            </label>
            <select
              id="sub-category"
              disabled={isSuspended || submitting}
              value={category}
              onChange={(e) => setCategory(e.target.value as SubmissionCategory)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent disabled:opacity-60"
            >
              {SUBMISSION_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {SUBMISSION_CATEGORIES.find((c) => c.value === category)?.description}
            </p>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Visibility
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSuspended || submitting}
                onClick={() => setVisibility('private')}
                className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  visibility === 'private'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                Private to Admin
              </button>
              <button
                type="button"
                disabled={isSuspended || submitting}
                onClick={() => setVisibility('public')}
                className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  visibility === 'public'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                Public to Students
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {visibility === 'private'
                ? 'Visible only to you and verified campus administrators.'
                : 'Appears on the Campus Board after administrator review and approval.'}
            </p>
          </div>
        </div>

        {/* Detailed Description */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="sub-description"
              className="text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Detailed Description
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {description.length}/{VALIDATION_LIMITS.descriptionMax}
            </span>
          </div>
          <textarea
            id="sub-description"
            rows={6}
            required
            disabled={isSuspended || submitting}
            maxLength={VALIDATION_LIMITS.descriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include relevant campus location, dates, context, or specific suggestions..."
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent disabled:opacity-60 leading-relaxed"
          />
        </div>

        {/* Optional Attachments */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
            <label
              htmlFor="sub-image"
              className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-slate-500" />
              Optional Image Attachment
            </label>
            {imageFile ? (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                <span className="truncate">
                  {imageFile.name} ({(imageFile.size / 1024).toFixed(0)} KB)
                </span>
                <button
                  type="button"
                  onClick={() => setImageFile(null)}
                  aria-label="Remove image"
                  className="p-1 text-slate-500 hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <input
                  id="sub-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={isSuspended || submitting}
                  onChange={handleImageChange}
                  className="block w-full text-xs text-slate-600 dark:text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-slate-200 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-200 hover:file:bg-slate-300 dark:hover:file:bg-slate-700"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  JPEG, PNG, WebP, or GIF up to 5 MB.
                </p>
              </>
            )}
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
            <label
              htmlFor="sub-document"
              className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-500" />
              Optional Document Attachment
            </label>
            {documentFile ? (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                <span className="truncate">
                  {documentFile.name} ({(documentFile.size / 1024).toFixed(0)} KB)
                </span>
                <button
                  type="button"
                  onClick={() => setDocumentFile(null)}
                  aria-label="Remove document"
                  className="p-1 text-slate-500 hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <input
                  id="sub-document"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,application/pdf,text/plain"
                  disabled={isSuspended || submitting}
                  onChange={handleDocumentChange}
                  className="block w-full text-xs text-slate-600 dark:text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-slate-200 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-200 hover:file:bg-slate-300 dark:hover:file:bg-slate-700"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  PDF, DOC, DOCX, or TXT up to 10 MB.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Finality Notice & Submit */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
            Once submitted, entries cannot be edited or deleted by students. You may add follow-up
            replies to the administrator thread at any time.
          </p>
          <button
            type="submit"
            disabled={isSuspended || submitting}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4 shrink-0" />
            {submitting ? 'Submitting...' : 'Submit Contribution'}
          </button>
        </div>
      </form>
    </div>
  );
}
