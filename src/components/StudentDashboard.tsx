import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  Copy,
  FilePlus2,
  Globe,
  Inbox,
  LayoutDashboard,
  Lock,
  Megaphone,
  MessageSquare,
  Pin,
  Search,
  UserCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { extractFriendlyErrorMessage } from '../lib/firebase';
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeAnnouncements,
  subscribeNotifications,
  subscribePublicApprovedSubmissions,
  subscribeStudentSubmissions,
  updateOwnProfile,
} from '../services/campusService';
import {
  formatShortDate,
  formatTimestamp,
  getAnnouncementCategoryLabel,
  getCategoryLabel,
  SUBMISSION_STATUSES,
  VALIDATION_LIMITS,
  type Announcement,
  type AppNotification,
  type Submission,
  type SubmissionStatus,
  type UserProfile,
} from '../types/campus';
import { AppShell, type NavItem } from './AppShell';
import { StatusText } from './StatusText';
import { SubmissionDetailModal } from './SubmissionDetailModal';
import { SubmissionForm } from './SubmissionForm';

type StudentSection =
  | 'overview'
  | 'submit'
  | 'my-submissions'
  | 'public-board'
  | 'announcements'
  | 'notifications'
  | 'contact-admin'
  | 'profile';

interface StudentDashboardProps {
  profile: UserProfile;
  isAdmin: boolean;
  onSwitchToAdmin?: () => void;
  onSignOut: () => void;
}

export function StudentDashboard({
  profile,
  isAdmin,
  onSwitchToAdmin,
  onSignOut,
}: StudentDashboardProps) {
  const [section, setSection] = useState<StudentSection>('overview');
  const [mySubmissions, setMySubmissions] = useState<Submission[]>([]);
  const [publicSubmissions, setPublicSubmissions] = useState<Submission[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [loadingSubmissions, setLoadingSubmissions] = useState(true);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Filters & active detail modal
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [studentIdNumber, setStudentIdNumber] = useState(profile.studentIdNumber || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [yearOfStudy, setYearOfStudy] = useState(profile.yearOfStudy || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [copiedUid, setCopiedUid] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setStudentIdNumber(profile.studentIdNumber || '');
    setDepartment(profile.department || '');
    setYearOfStudy(profile.yearOfStudy || '');
    setBio(profile.bio || '');
  }, [profile]);

  useEffect(() => {
    setDataError(null);
    const unsubMy = subscribeStudentSubmissions(
      profile.uid,
      (items) => {
        setMySubmissions(items);
        setLoadingSubmissions(false);
      },
      (err) => {
        setDataError(extractFriendlyErrorMessage(err));
        setLoadingSubmissions(false);
      }
    );

    const unsubPublic = subscribePublicApprovedSubmissions(
      (items) => setPublicSubmissions(items),
      (err) => setDataError(extractFriendlyErrorMessage(err))
    );

    const unsubAnnouncements = subscribeAnnouncements(
      false,
      (items) => {
        setAnnouncements(items);
        setLoadingAnnouncements(false);
      },
      (err) => {
        setDataError(extractFriendlyErrorMessage(err));
        setLoadingAnnouncements(false);
      }
    );

    const unsubNotifications = subscribeNotifications(
      profile.uid,
      'student',
      (items) => setNotifications(items),
      (err) => setDataError(extractFriendlyErrorMessage(err))
    );

    return () => {
      unsubMy();
      unsubPublic();
      unsubAnnouncements();
      unsubNotifications();
    };
  }, [profile.uid]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const selectedSubmission = useMemo(() => {
    if (!selectedSubmissionId) return null;
    return (
      mySubmissions.find((s) => s.id === selectedSubmissionId) ||
      publicSubmissions.find((s) => s.id === selectedSubmissionId) ||
      null
    );
  }, [selectedSubmissionId, mySubmissions, publicSubmissions]);

  const filteredMySubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mySubmissions.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.submissionCode.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        getCategoryLabel(item.category).toLowerCase().includes(q)
      );
    });
  }, [mySubmissions, searchTerm, statusFilter]);

  const metrics = useMemo(() => {
    const activeReview = mySubmissions.filter(
      (s) => s.status === 'submitted' || s.status === 'under_review'
    ).length;
    const approvedOrResolved = mySubmissions.filter(
      (s) => s.status === 'approved' || s.status === 'resolved'
    ).length;
    return {
      total: mySubmissions.length,
      activeReview,
      approvedOrResolved,
      unread: unreadCount,
    };
  }, [mySubmissions, unreadCount]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'submit', label: 'New Contribution', icon: FilePlus2 },
    { id: 'my-submissions', label: 'My Submissions', icon: Inbox, count: mySubmissions.length },
    { id: 'public-board', label: 'Campus Board', icon: Globe },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadCount },
    { id: 'contact-admin', label: 'Contact Admin', icon: MessageSquare },
    { id: 'profile', label: 'Student Profile', icon: UserCircle },
  ];

  const sectionTitles: Record<StudentSection, string> = {
    overview: 'Dashboard Overview',
    submit: 'Submit New Contribution',
    'my-submissions': 'My Submissions',
    'public-board': 'Approved Campus Board',
    announcements: 'Campus Announcements',
    notifications: 'Notifications',
    'contact-admin': 'Contact Administrator',
    profile: 'Student Profile',
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    setSavingProfile(true);
    try {
      await updateOwnProfile(profile.uid, {
        displayName,
        studentIdNumber,
        department,
        yearOfStudy,
        bio,
      });
      setProfileNotice({ type: 'ok', text: 'Your student profile has been saved.' });
    } catch (err) {
      setProfileNotice({ type: 'err', text: extractFriendlyErrorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(profile.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleNotificationClick = async (notif: AppNotification) => {
    if (!notif.read) {
      try {
        await markNotificationRead(notif.id);
      } catch (err) {
        setDataError(extractFriendlyErrorMessage(err));
      }
    }
    if (notif.submissionId) {
      setSelectedSubmissionId(notif.submissionId);
    }
  };

  return (
    <AppShell
      workspaceLabel="Student Portal"
      activeNav={section}
      activeNavTitle={sectionTitles[section]}
      navItems={navItems}
      onSelectNav={(id) => setSection(id as StudentSection)}
      userDisplayName={profile.displayName}
      userSubtitle={profile.department || (profile.authProvider === 'phone' ? 'Phone Verified' : 'Google Verified')}
      isAdmin={isAdmin}
      currentMode="student"
      onSwitchMode={(mode) => {
        if (mode === 'admin' && onSwitchToAdmin) onSwitchToAdmin();
      }}
      onSignOut={onSignOut}
      primaryAction={
        <button
          type="button"
          onClick={() => setSection('submit')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
          New Contribution
        </button>
      }
    >
      {dataError && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{dataError}</span>
        </div>
      )}

      {profile.status === 'suspended' && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Account Suspended</p>
            <p className="text-xs mt-0.5 opacity-90">
              An administrator has temporarily suspended this account. You may view your past
              records and public announcements, but submitting new contributions is disabled.
            </p>
          </div>
        </div>
      )}

      {!profile.profileCompleted && section === 'overview' && (
        <div className="mb-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Complete your student profile
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Add your department, student ID, and year of study so administrators can route your
              contributions faster.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSection('profile')}
            className="px-4 py-2 text-xs font-medium text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-900/70 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Complete Profile
          </button>
        </div>
      )}

      {/* ==================== OVERVIEW ==================== */}
      {section === 'overview' && (
        <div className="space-y-8">
          {/* Welcome Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
                Every Student Has a Voice
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Welcome back, {profile.displayName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Track your contributions, read official campus announcements, or message
                administration directly.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSection('contact-admin')}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Contact Administrator
              </button>
              <button
                type="button"
                onClick={() => setSection('submit')}
                className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
              >
                Submit Contribution
              </button>
            </div>
          </div>

          {/* 4-Column Metric Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                My Submissions
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
                {metrics.total}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending / In Review
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-2">
                {metrics.activeReview}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Approved & Resolved
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-2">
                {metrics.approvedOrResolved}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Unread Alerts
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-2">
                {metrics.unread}
              </p>
            </div>
          </div>

          {/* Two-Column Overview Content */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Recent Submissions */}
            <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Submissions
                </h2>
                <button
                  type="button"
                  onClick={() => setSection('my-submissions')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  View all
                </button>
              </div>

              {loadingSubmissions ? (
                <div className="p-6 space-y-3 animate-pulse">
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                </div>
              ) : mySubmissions.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    No contributions submitted yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
                    Share an idea, report a campus problem, or ask administration a question.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('submit')}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors"
                  >
                    Create Your First Submission
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {mySubmissions.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedSubmissionId(item.id)}
                      className="w-full text-left px-6 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <span className="font-mono">{item.submissionCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getCategoryLabel(item.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(item.createdAt)}</span>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <StatusText status={item.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Latest Announcements */}
            <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Campus Announcements
                </h2>
                <button
                  type="button"
                  onClick={() => setSection('announcements')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  View all
                </button>
              </div>

              {loadingAnnouncements ? (
                <div className="p-6 space-y-3 animate-pulse">
                  <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                </div>
              ) : announcements.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    No announcements published yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Official updates from campus administration will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {announcements.slice(0, 4).map((ann) => (
                    <div key={ann.id} className="px-6 py-4">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        {ann.pinned && (
                          <>
                            <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400">
                              <Pin className="w-3 h-3" /> Pinned
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{getAnnouncementCategoryLabel(ann.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(ann.createdAt)}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ann.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {ann.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== SUBMIT NEW CONTRIBUTION ==================== */}
      {section === 'submit' && (
        <SubmissionForm
          profile={profile}
          onViewSubmission={(created) => {
            setSection('my-submissions');
            setSelectedSubmissionId(created.id);
          }}
        />
      )}

      {/* ==================== MY SUBMISSIONS ==================== */}
      {section === 'my-submissions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                My Submissions
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Monitor review status and read administrator replies on every item you have filed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection('submit')}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Submit New Contribution
            </button>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by title, code, or category..."
                className="w-full min-h-[40px] pl-10 pr-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                All
              </button>
              {SUBMISSION_STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStatusFilter(s.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === s.value
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {loadingSubmissions ? (
              <div className="p-6 space-y-3 animate-pulse">
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
              </div>
            ) : filteredMySubmissions.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No matching submissions found
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {mySubmissions.length === 0
                    ? 'Create your first contribution to get started.'
                    : 'Try clearing your search or selecting another status filter.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Reference & Title</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Visibility</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredMySubmissions.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedSubmissionId(item.id)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-5 max-w-md">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.submissionCode}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {getCategoryLabel(item.category)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {item.visibility === 'private' ? (
                              <>
                                <Lock className="w-3 h-3 text-slate-400" /> Private
                              </>
                            ) : (
                              <>
                                <Globe className="w-3 h-3 text-slate-400" /> Public
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusText status={item.status} />
                        </td>
                        <td className="py-3.5 px-5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right whitespace-nowrap">
                          {formatShortDate(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== APPROVED CAMPUS BOARD ==================== */}
      {section === 'public-board' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Approved Campus Board
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Public student ideas, proposals, and campus information reviewed and approved by
              administration. Private submissions are never shown here.
            </p>
          </div>

          {publicSubmissions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No approved public contributions yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
                When students share public ideas and administration approves them, they appear here.
              </p>
              <button
                type="button"
                onClick={() => setSection('submit')}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors"
              >
                Share a Public Idea
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {publicSubmissions.map((item) => (
                <article
                  key={item.id}
                  onClick={() => setSelectedSubmissionId(item.id)}
                  className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                      <span>{getCategoryLabel(item.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(item.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <StatusText status={item.status} />
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 line-clamp-3 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Shared by {item.studentName}</span>
                    <span className="font-mono">{item.submissionCode}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== ANNOUNCEMENTS ==================== */}
      {section === 'announcements' && (
        <div className="space-y-6 max-w-4xl">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Campus Announcements
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Official notices and policy updates published by campus administration.
            </p>
          </div>

          {loadingAnnouncements ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
              <div className="h-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
            </div>
          ) : announcements.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No announcements published yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Check back soon for official campus notices.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {announcements.map((ann) => (
                <article
                  key={ann.id}
                  className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    {ann.pinned && (
                      <>
                        <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className={ann.category === 'urgent' ? 'font-semibold text-rose-700 dark:text-rose-400' : ''}>
                      {getAnnouncementCategoryLabel(ann.category)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Published {formatTimestamp(ann.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>By {ann.authorName}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {ann.title}
                  </h2>
                  <p className="text-sm text-slate-700 dark:text-slate-300 mt-2.5 whitespace-pre-wrap leading-relaxed">
                    {ann.content}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== NOTIFICATIONS ==================== */}
      {section === 'notifications' && (
        <div className="space-y-6 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Notifications
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Real-time alerts when submissions are received, reviewed, or replied to by
                administration.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(notifications)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                Mark all read
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {notifications.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  You are all caught up
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Notifications for submission receipts, status updates, and administrator replies
                  will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => void handleNotificationClick(notif)}
                    className={`w-full text-left px-6 py-4 transition-colors flex items-start justify-between gap-4 ${
                      notif.read
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        : 'bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/70 dark:hover:bg-blue-950/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {notif.title}
                        </span>
                        {!notif.read && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-blue-700 dark:text-blue-400">
                              Unread
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      {formatShortDate(notif.createdAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== CONTACT ADMINISTRATOR ==================== */}
      {section === 'contact-admin' && (
        <div className="space-y-8">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Contact Administrator Directly
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Start a private conversation with campus administration directly inside CampusConnect.
              No external email account is needed.
            </p>
          </div>

          <SubmissionForm
            profile={profile}
            initialCategory="question"
            initialVisibility="private"
            heading="Send a Private Message to Administration"
            subtitle="Creates a private, tracked conversation thread visible only to you and verified campus administrators."
            onViewSubmission={(created) => setSelectedSubmissionId(created.id)}
          />

          {mySubmissions.length > 0 && (
            <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Continue an Existing Thread
                </h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {mySubmissions.slice(0, 6).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubmissionId(sub.id)}
                    className="w-full text-left px-6 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {sub.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono">{sub.submissionCode}</span> ·{' '}
                        {getCategoryLabel(sub.category)}
                      </p>
                    </div>
                    <StatusText status={sub.status} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== STUDENT PROFILE ==================== */}
      {section === 'profile' && (
        <div className="max-w-3xl space-y-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Student Profile
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Your contact information and Firebase UID are private and never visible to other
              students.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 mb-6 border-b border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Verified Firebase UID
                </dt>
                <dd className="flex items-center gap-2 mt-1">
                  <code className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                    {profile.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyUid()}
                    aria-label="Copy Firebase UID"
                    className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded"
                  >
                    {copiedUid ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Private Sign-In Identity
                </dt>
                <dd className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1">
                  {profile.email || profile.phoneNumber || 'Authenticated User'} ·{' '}
                  {profile.authProvider === 'phone' ? 'Phone OTP' : 'Google Sign-In'}
                </dd>
              </div>
            </dl>

            {profileNotice && (
              <div
                className={`mb-5 p-3.5 rounded-lg border text-xs ${
                  profileNotice.type === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                }`}
              >
                {profileNotice.text}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <label
                  htmlFor="prof-name"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.displayNameMax}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="prof-sid"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Student ID (Optional)
                  </label>
                  <input
                    id="prof-sid"
                    type="text"
                    maxLength={VALIDATION_LIMITS.studentIdMax}
                    value={studentIdNumber}
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                    placeholder="e.g. STU-2026-042"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-dept"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Department (Optional)
                  </label>
                  <input
                    id="prof-dept"
                    type="text"
                    maxLength={VALIDATION_LIMITS.departmentMax}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-year"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Year of Study (Optional)
                  </label>
                  <input
                    id="prof-year"
                    type="text"
                    maxLength={VALIDATION_LIMITS.yearOfStudyMax}
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value)}
                    placeholder="e.g. Junior / Year 3"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prof-bio"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Short Bio / Campus Clubs (Optional)
                </label>
                <textarea
                  id="prof-bio"
                  rows={3}
                  maxLength={VALIDATION_LIMITS.bioMax}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Student organizations, research interests, or campus roles..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingProfile || profile.status === 'suspended'}
                  className="min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submission Detail & Thread Modal */}
      <SubmissionDetailModal
        submission={selectedSubmission}
        currentUser={profile}
        isAdminView={false}
        onClose={() => setSelectedSubmissionId(null)}
      />
    </AppShell>
  );
}
