import { AlertCircle, ShieldAlert } from 'lucide-react';

export function FirebaseSetupScreen() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
        <div className="flex items-center gap-3 mb-4">
          <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Firebase Configuration Required
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          CampusConnect requires a live Firebase project for Authentication, Cloud Firestore, and
          Storage. Credentials are currently missing or using placeholder values.
        </p>

        <div className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5 text-sm text-slate-700 dark:text-slate-300">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              1. Create a local environment file
            </h2>
            <p className="text-slate-600 dark:text-slate-400">
              Copy <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">.env.example</code> to{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">.env</code> and fill in your Firebase Web App credentials from the Firebase Console.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              2. Enable Authentication & Deploy Rules
            </h2>
            <p className="text-slate-600 dark:text-slate-400">
              Enable Google Sign-In and Phone Authentication in Firebase Authentication, create a
              Firestore database, and deploy <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">firestore.rules</code> and{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">storage.rules</code>.
            </p>
          </div>
          <div className="flex items-start gap-2.5 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              See <code className="font-mono">README.md</code> for complete Firebase, GitHub, and
              Vercel deployment instructions.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
