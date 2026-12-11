/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AlertCircle, Building2, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseSetupScreen } from './components/FirebaseSetupScreen';
import { StudentDashboard } from './components/StudentDashboard';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { isFirebaseConfigured } from './lib/firebase';

function CampusConnectRouter() {
  const { firebaseUser, profile, isAdmin, authReady, authError, signOutUser, refreshProfile } =
    useAuth();
  const [workspaceMode, setWorkspaceMode] = useState<'student' | 'admin'>('student');

  // Default verified administrators directly into Admin Console on sign-in
  useEffect(() => {
    if (isAdmin) {
      setWorkspaceMode('admin');
    } else {
      setWorkspaceMode('student');
    }
  }, [isAdmin]);

  if (!isFirebaseConfigured) {
    return <FirebaseSetupScreen />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600 dark:text-slate-400">
          <Building2 className="w-7 h-7 text-blue-700 dark:text-blue-400" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Loading CampusConnect...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (authError || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400 mb-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Account Sync Interrupted
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
            {authError || 'We could not load your CampusConnect profile from Firestore.'}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isAdmin && workspaceMode === 'admin') {
    return (
      <AdminDashboard
        profile={profile}
        onSwitchToStudent={() => setWorkspaceMode('student')}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  return (
    <StudentDashboard
      profile={profile}
      isAdmin={isAdmin}
      onSwitchToAdmin={isAdmin ? () => setWorkspaceMode('admin') : undefined}
      onSignOut={() => void signOutUser()}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <CampusConnectRouter />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
