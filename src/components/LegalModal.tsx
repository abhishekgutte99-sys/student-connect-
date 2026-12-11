import { X } from 'lucide-react';

interface LegalModalProps {
  mode: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export function LegalModal({ mode, onClose }: LegalModalProps) {
  if (!mode) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="legal-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              {mode === 'privacy' ? 'CampusConnect Privacy Notice' : 'CampusConnect Terms of Use'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Effective December 2026 · Student-to-Administrator Platform Policy
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal dialog"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'privacy' ? (
          <div className="space-y-4 py-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                1. Identity & Authentication Protection
              </h3>
              <p>
                CampusConnect uses Firebase Authentication (Google Sign-In and Phone OTP) to verify
                your identity. Passwords, verification codes, and one-time passcodes are never
                stored in the application database.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                2. Strict Isolation of Personal Contact Details
              </h3>
              <p>
                Your phone number, email address, student ID, and authentication metadata are
                stored exclusively in your private profile record and are protected by Firestore
                Security Rules. Other students cannot view your phone number, email, or private
                profile information.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                3. Private vs. Public Submissions
              </h3>
              <p>
                Submissions marked Private to Admin are visible solely to you and verified campus
                administrators. Submissions marked Public to Students remain private until an
                administrator explicitly reviews and approves them for the public campus board.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                4. Auditability & Retention
              </h3>
              <p>
                Administrative moderation actions (approvals, status updates, edits, deletions, and
                account status changes) are logged in an append-only audit trail for campus
                governance accountability.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-4 py-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                1. Constructive Campus Communication
              </h3>
              <p>
                CampusConnect is provided to help students share ideas, report technical or campus
                issues, ask questions, and propose events directly to administration without needing
                external email. Submissions must remain respectful, accurate, and relevant to campus
                life.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                2. Submission Finality
              </h3>
              <p>
                To preserve an accurate record for administrative review, student submissions cannot
                be edited or deleted by the submitter after posting. You may send follow-up context
                inside your submission thread at any time while it remains open.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                3. Attachments & File Safety
              </h3>
              <p>
                Uploaded images and documents must belong to you or be authorized for campus review,
                adhere to allowed formats (JPEG, PNG, WebP, GIF, PDF, DOC, DOCX, TXT), and remain
                within file size limits.
              </p>
            </section>
            <section>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                4. Account Moderation
              </h3>
              <p>
                Verified campus administrators reserve the right to edit, reject, archive, or remove
                inappropriate submissions and suspend accounts that misuse the platform.
              </p>
            </section>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
