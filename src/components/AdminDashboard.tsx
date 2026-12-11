import {
  AlertCircle,
  Bell,
  CheckCheck,
  Download,
  FileSpreadsheet,
  Globe,
  History,
  Inbox,
  LayoutDashboard,
  Lock,
  Megaphone,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BOOTSTRAPPED_ADMIN_EMAIL, extractFriendlyErrorMessage } from '../lib/firebase';
import {
  addVerifiedAdminUid,
  ADMIN_INBOX_UID,
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  adminDeleteSubmission,
  adminSetUserStatus,
  adminUpdateAnnouncement,
  exportSubmissionsToCsv,
  listVerifiedAdmins,
  markAllNotificationsRead,
  markNotificationRead,
  removeVerifiedAdminUid,
  subscribeActivityLogsAdmin,
  subscribeAllSubmissionsAdmin,
  subscribeAllUsersAdmin,
  subscribeAnnouncements,
  subscribeNotifications,
} from '../services/campusService';
import {
  ANNOUNCEMENT_CATEGORIES,
  formatShortDate,
  formatTimestamp,
  getAnnouncementCategoryLabel,
  getCategoryLabel,
  getTimestampMillis,
  SUBMISSION_CATEGORIES,
  SUBMISSION_STATUSES,
  VALIDATION_LIMITS,
  type ActivityLog,
  type AdminRegistryEntry,
  type Announcement,
  type AnnouncementCategory,
  type AppNotification,
  type Submission,
  type SubmissionCategory,
  type SubmissionStatus,
  type UserProfile,
} from '../types/campus';
import { AppShell, type NavItem } from './AppShell';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusText } from './StatusText';
import { SubmissionDetailModal } from './SubmissionDetailModal';

type AdminSection =
  | 'overview'
  | 'submissions'
  | 'announcements'
  | 'students'
  | 'notifications'
  | 'audit-logs'
  | 'admin-access';

interface AdminDashboardProps {
  profile: UserProfile;
  onSwitchToStudent: () => void;
  onSignOut: () => void;
}

export function AdminDashboard({
  profile,
  onSwitchToStudent,
  onSignOut,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [adminRegistry, setAdminRegistry] = useState<AdminRegistryEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Submission filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SubmissionCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'private' | 'public'>('all');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [submissionToDelete, setSubmissionToDelete] = useState<Submission | null>(null);
  const [deletingSubmission, setDeletingSubmission] = useState(false);

  // Student filters & confirmation
  const [studentSearch, setStudentSearch] = useState('');
  const [studentStatusTarget, setStudentStatusTarget] = useState<{
    user: UserProfile;
    nextStatus: 'active' | 'suspended';
  } | null>(null);
  const [updatingStudent, setUpdatingStudent] = useState(false);

  // Announcement form state
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('general');
  const [annContent, setAnnContent] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annPublished, setAnnPublished] = useState(true);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [announcementToDelete, setAnnouncementToDelete] = useState<Announcement | null>(null);
  const [deletingAnnouncement, setDeletingAnnouncement] = useState(false);

  // Admin UID Registry form state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminToRevoke, setAdminToRevoke] = useState<AdminRegistryEntry | null>(null);
  const [revokingAdmin, setRevokingAdmin] = useState(false);

  useEffect(() => {
    setErrorMsg(null);

    const unsubSubs = subscribeAllSubmissionsAdmin(
      (items) => {
        setSubmissions(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(extractFriendlyErrorMessage(err));
        setLoading(false);
      }
    );

    const unsubUsers = subscribeAllUsersAdmin(
      (items) => setUsers(items),
      (err) => setErrorMsg(extractFriendlyErrorMessage(err))
    );

    const unsubAnnouncements = subscribeAnnouncements(
      true,
      (items) => setAnnouncements(items),
      (err) => setErrorMsg(extractFriendlyErrorMessage(err))
    );

    const unsubNotifications = subscribeNotifications(
      ADMIN_INBOX_UID,
      'admin',
      (items) => setNotifications(items),
      (err) => setErrorMsg(extractFriendlyErrorMessage(err))
    );

    const unsubLogs = subscribeActivityLogsAdmin(
      (items) => setActivityLogs(items),
      (err) => setErrorMsg(extractFriendlyErrorMessage(err))
    );

    void listVerifiedAdmins()
      .then(setAdminRegistry)
      .catch((err) => setErrorMsg(extractFriendlyErrorMessage(err)));

    return () => {
      unsubSubs();
      unsubUsers();
      unsubAnnouncements();
      unsubNotifications();
      unsubLogs();
    };
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedSubmissionId) || null,
    [submissions, selectedSubmissionId]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const cutoffMs =
      dateFilter === 'today'
        ? now - 24 * 60 * 60 * 1000
        : dateFilter === '7d'
          ? now - 7 * 24 * 60 * 60 * 1000
          : dateFilter === '30d'
            ? now - 30 * 24 * 60 * 60 * 1000
            : 0;

    return submissions.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (visibilityFilter !== 'all' && item.visibility !== visibilityFilter) return false;
      if (cutoffMs > 0 && getTimestampMillis(item.createdAt) < cutoffMs) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.submissionCode.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        getCategoryLabel(item.category).toLowerCase().includes(q)
      );
    });
  }, [submissions, searchQuery, categoryFilter, statusFilter, dateFilter, visibilityFilter]);

  const filteredUsers = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phoneNumber || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        (u.studentIdNumber || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, studentSearch]);

  const submissionCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    submissions.forEach((s) => {
      map.set(s.studentUid, (map.get(s.studentUid) || 0) + 1);
    });
    return map;
  }, [submissions]);

  const analytics = useMemo(() => {
    const pending = submissions.filter(
      (s) => s.status === 'submitted' || s.status === 'under_review'
    ).length;
    const approvedOrResolved = submissions.filter(
      (s) => s.status === 'approved' || s.status === 'resolved'
    ).length;
    const suspendedUsers = users.filter((u) => u.status === 'suspended').length;
    const categoryCounts = SUBMISSION_CATEGORIES.map((cat) => ({
      ...cat,
      count: submissions.filter((s) => s.category === cat.value).length,
    })).filter((c) => c.count > 0);

    return {
      totalSubmissions: submissions.length,
      pending,
      approvedOrResolved,
      totalUsers: users.length,
      suspendedUsers,
      categoryCounts,
    };
  }, [submissions, users]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Admin Overview', icon: LayoutDashboard },
    { id: 'submissions', label: 'All Submissions', icon: Inbox, count: analytics.pending },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'students', label: 'Student Accounts', icon: Users, count: users.length },
    { id: 'notifications', label: 'Inbox Alerts', icon: Bell, count: unreadCount },
    { id: 'audit-logs', label: 'Activity Logs', icon: History },
    { id: 'admin-access', label: 'Admin Security', icon: ShieldCheck },
  ];

  const sectionTitles: Record<AdminSection, string> = {
    overview: 'Administrator Overview',
    submissions: 'Submission Management',
    announcements: 'Announcements Publisher',
    students: 'Student Directory & Accounts',
    notifications: 'Administrator Alerts',
    'audit-logs': 'Audit & Activity Logs',
    'admin-access': 'Administrator UID Registry',
  };

  const resetAnnouncementForm = () => {
    setEditingAnnouncement(null);
    setAnnTitle('');
    setAnnCategory('general');
    setAnnContent('');
    setAnnPinned(false);
    setAnnPublished(true);
  };

  const startEditAnnouncement = (ann: Announcement) => {
    setEditingAnnouncement(ann);
    setAnnTitle(ann.title);
    setAnnCategory(ann.category);
    setAnnContent(ann.content);
    setAnnPinned(ann.pinned);
    setAnnPublished(ann.published);
  };

  const handleSaveAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setActionNotice(null);
    setSavingAnnouncement(true);
    try {
      if (editingAnnouncement) {
        await adminUpdateAnnouncement(
          editingAnnouncement.id,
          {
            title: annTitle,
            content: annContent,
            category: annCategory,
            pinned: annPinned,
            published: annPublished,
          },
          { uid: profile.uid, name: profile.displayName }
        );
        setActionNotice('Announcement updated successfully.');
      } else {
        await adminCreateAnnouncement({
          title: annTitle,
          content: annContent,
          category: annCategory,
          pinned: annPinned,
          published: annPublished,
          authorUid: profile.uid,
          authorName: profile.displayName,
        });
        setActionNotice(annPublished ? 'Announcement published to students.' : 'Announcement saved as draft.');
      }
      resetAnnouncementForm();
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleConfirmDeleteAnnouncement = async () => {
    if (!announcementToDelete) return;
    setDeletingAnnouncement(true);
    setErrorMsg(null);
    try {
      await adminDeleteAnnouncement(announcementToDelete, {
        uid: profile.uid,
        name: profile.displayName,
      });
      if (editingAnnouncement?.id === announcementToDelete.id) {
        resetAnnouncementForm();
      }
      setAnnouncementToDelete(null);
      setActionNotice('Announcement deleted.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setDeletingAnnouncement(false);
    }
  };

  const handleConfirmDeleteSubmission = async () => {
    if (!submissionToDelete) return;
    setDeletingSubmission(true);
    setErrorMsg(null);
    try {
      await adminDeleteSubmission(submissionToDelete, {
        uid: profile.uid,
        name: profile.displayName,
      });
      setSubmissionToDelete(null);
      setActionNotice('Submission deleted and logged in audit history.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setDeletingSubmission(false);
    }
  };

  const handleConfirmStudentStatus = async () => {
    if (!studentStatusTarget) return;
    setUpdatingStudent(true);
    setErrorMsg(null);
    try {
      await adminSetUserStatus(studentStatusTarget.user, studentStatusTarget.nextStatus, {
        uid: profile.uid,
        name: profile.displayName,
      });
      setActionNotice(
        `${studentStatusTarget.user.displayName} is now ${studentStatusTarget.nextStatus}.`
      );
      setStudentStatusTarget(null);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setUpdatingStudent(false);
    }
  };

  const handleAddAdminUid = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setActionNotice(null);
    setSavingAdmin(true);
    try {
      await addVerifiedAdminUid({
        uid: newAdminUid,
        label: newAdminLabel,
        email: newAdminEmail,
        actorUid: profile.uid,
        actorName: profile.displayName,
      });
      setNewAdminUid('');
      setNewAdminLabel('');
      setNewAdminEmail('');
      const refreshed = await listVerifiedAdmins();
      setAdminRegistry(refreshed);
      setActionNotice('Verified administrator UID added to Firestore registry.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRevokeAdmin = async () => {
    if (!adminToRevoke) return;
    setRevokingAdmin(true);
    setErrorMsg(null);
    try {
      await removeVerifiedAdminUid(adminToRevoke.uid, {
        uid: profile.uid,
        name: profile.displayName,
      });
      setAdminToRevoke(null);
      const refreshed = await listVerifiedAdmins();
      setAdminRegistry(refreshed);
      setActionNotice('Administrator UID revoked.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err));
    } finally {
      setRevokingAdmin(false);
    }
  };

  return (
    <AppShell
      workspaceLabel="Admin Console"
      activeNav={section}
      activeNavTitle={sectionTitles[section]}
      navItems={navItems}
      onSelectNav={(id) => {
        setSection(id as AdminSection);
        setActionNotice(null);
      }}
      userDisplayName={profile.displayName}
      userSubtitle="Verified Administrator"
      isAdmin={true}
      currentMode="admin"
      onSwitchMode={(mode) => {
        if (mode === 'student') onSwitchToStudent();
      }}
      onSignOut={onSignOut}
      primaryAction={
        <button
          type="button"
          onClick={() => exportSubmissionsToCsv(filteredSubmissions)}
          disabled={filteredSubmissions.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          Export CSV
        </button>
      }
    >
      {errorMsg && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionNotice && (
        <div className="mb-6 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs">
          {actionNotice}
        </div>
      )}

      {/* ==================== ADMIN OVERVIEW ==================== */}
      {section === 'overview' && (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
                Campus Governance & Moderation
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Administrator Console
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Review incoming student submissions, publish announcements, manage accounts, and
                audit activity in real time.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSection('announcements')}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Publish Announcement
              </button>
              <button
                type="button"
                onClick={() => setSection('submissions')}
                className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
              >
                Review Queue
              </button>
            </div>
          </div>

          {/* 4-Column KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Submissions
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
                {analytics.totalSubmissions}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Needs Review
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-2">
                {analytics.pending}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Approved & Resolved
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-2">
                {analytics.approvedOrResolved}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Registered Accounts
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
                {analytics.totalUsers}
                {analytics.suspendedUsers > 0 && (
                  <span className="text-xs font-sans font-normal text-rose-600 dark:text-rose-400 ml-2">
                    ({analytics.suspendedUsers} suspended)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Latest Submissions */}
            <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Latest Student Submissions
                </h2>
                <button
                  type="button"
                  onClick={() => setSection('submissions')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Open full queue
                </button>
              </div>
              {loading ? (
                <div className="p-6 space-y-3 animate-pulse">
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                </div>
              ) : submissions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No student submissions have been filed yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {submissions.slice(0, 6).map((item) => (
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
                          <span>{item.studentName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getCategoryLabel(item.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatShortDate(item.createdAt)}</span>
                        </div>
                      </div>
                      <StatusText status={item.status} />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Category Breakdown & Recent Audit */}
            <div className="lg:col-span-5 space-y-6">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                  Submissions by Category
                </h2>
                {analytics.categoryCounts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Category distribution will appear once students begin submitting entries.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {analytics.categoryCounts.map((cat) => {
                      const pct =
                        analytics.totalSubmissions > 0
                          ? Math.round((cat.count / analytics.totalSubmissions) * 100)
                          : 0;
                      return (
                        <div key={cat.value}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-slate-700 dark:text-slate-300 font-medium">
                              {cat.label}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {cat.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-blue-700 dark:bg-blue-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Recent Audit Activity
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('audit-logs')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Full log
                  </button>
                </div>
                {activityLogs.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
                    Administrative edits, approvals, replies, and account changes are logged here.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activityLogs.slice(0, 4).map((log) => (
                      <div key={log.id} className="px-6 py-3.5 text-xs">
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                          {log.summary}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 mt-1 font-mono">
                          {log.actorName} · {formatTimestamp(log.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ALL SUBMISSIONS ==================== */}
      {section === 'submissions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                All Student Submissions
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Search, filter, moderate, reply to students, view attachments, or export records to
                CSV.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportSubmissionsToCsv(filteredSubmissions)}
              disabled={filteredSubmissions.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Filtered ({filteredSubmissions.length})
            </button>
          </div>

          {/* Search & Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="relative lg:col-span-4">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, code, student..."
                className="w-full min-h-[40px] pl-10 pr-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | SubmissionCategory)}
              className="lg:col-span-2 min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="all">All Categories</option>
              {SUBMISSION_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | SubmissionStatus)}
              className="lg:col-span-2 min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="all">All Statuses</option>
              {SUBMISSION_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by date range"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
              className="lg:col-span-2 min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="all">Any Date</option>
              <option value="today">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            <select
              aria-label="Filter by visibility"
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as 'all' | 'private' | 'public')}
              className="lg:col-span-2 min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="all">All Visibility</option>
              <option value="private">Private Only</option>
              <option value="public">Public Only</option>
            </select>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {loading ? (
              <div className="p-6 space-y-3 animate-pulse">
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg" />
              </div>
            ) : filteredSubmissions.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No submissions match your active filters
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Adjust category, status, date range, or search terms to view other entries.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Submission</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Visibility</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Date</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredSubmissions.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td
                          onClick={() => setSelectedSubmissionId(item.id)}
                          className="py-3.5 px-5 max-w-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.title}
                            </p>
                            {(item.imageUrl || item.documentUrl) && (
                              <Paperclip
                                className="w-3.5 h-3.5 text-slate-400 shrink-0"
                                aria-label="Has attachment"
                              />
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.submissionCode}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {item.studentName}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {getCategoryLabel(item.category)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {item.visibility === 'private' ? (
                              <>
                                <Lock className="w-3 h-3" /> Private
                              </>
                            ) : (
                              <>
                                <Globe className="w-3 h-3" /> Public
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusText status={item.status} />
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right whitespace-nowrap">
                          {formatShortDate(item.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedSubmissionId(item.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors"
                            >
                              Manage
                            </button>
                            <button
                              type="button"
                              onClick={() => setSubmissionToDelete(item)}
                              aria-label={`Delete ${item.submissionCode}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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

      {/* ==================== ANNOUNCEMENTS PUBLISHER ==================== */}
      {section === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create / Edit Form */}
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-2 mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingAnnouncement ? 'Edit Announcement' : 'New Announcement'}
              </h2>
              {editingAnnouncement && (
                <button
                  type="button"
                  onClick={resetAnnouncementForm}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-4">
              <div>
                <label
                  htmlFor="ann-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Title
                </label>
                <input
                  id="ann-title"
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.announcementTitleMax}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Official campus notice headline"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="ann-cat"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="ann-cat"
                  value={annCategory}
                  onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {ANNOUNCEMENT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ann-content"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Announcement Content
                </label>
                <textarea
                  id="ann-content"
                  rows={6}
                  required
                  maxLength={VALIDATION_LIMITS.announcementContentMax}
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  placeholder="Provide clear dates, details, and action steps for students..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annPublished}
                    onChange={(e) => setAnnPublished(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                  Published (visible to students)
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                  Pin to top
                </label>
              </div>

              <button
                type="submit"
                disabled={savingAnnouncement}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {savingAnnouncement
                  ? 'Saving...'
                  : editingAnnouncement
                    ? 'Update Announcement'
                    : annPublished
                      ? 'Publish Announcement'
                      : 'Save Draft'}
              </button>
            </form>
          </section>

          {/* Existing Announcements List */}
          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                All Announcements ({announcements.length})
              </h2>
            </div>

            {announcements.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No announcements created yet. Use the form to publish your first campus notice.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {announcements.map((ann) => (
                  <div key={ann.id} className="p-6 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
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
                          <span
                            className={
                              ann.published
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                            }
                          >
                            {ann.published ? 'Published' : 'Draft'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatShortDate(ann.createdAt)}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {ann.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditAnnouncement(ann)}
                          aria-label={`Edit ${ann.title}`}
                          className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnnouncementToDelete(ann)}
                          aria-label={`Delete ${ann.title}`}
                          className="p-2 text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {ann.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== STUDENT ACCOUNTS ==================== */}
      {section === 'students' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Student Accounts
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                View authenticated student profiles and suspend or reactivate platform access.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search students or UID..."
                className="w-full min-h-[40px] pl-10 pr-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredUsers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching user accounts found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Name & Identity</th>
                      <th className="py-3 px-4">Academic Details</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4 text-right">Submissions</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Account Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredUsers.map((u) => {
                      const isSelf = u.uid === profile.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3.5 px-5">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {u.displayName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {u.email || u.phoneNumber || '—'} ·{' '}
                              <span className="font-mono">{u.uid.slice(0, 10)}…</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            {u.department || u.studentIdNumber || u.yearOfStudy ? (
                              <span>
                                {[u.department, u.yearOfStudy, u.studentIdNumber]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">Profile incomplete</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {u.role === 'admin' ? 'Administrator' : 'Student'}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right">
                            {submissionCountByUid.get(u.uid) || 0}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                            <span
                              className={
                                u.status === 'active'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }
                            >
                              {u.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isSelf || u.role === 'admin' ? (
                              <span className="text-xs text-slate-400">Protected</span>
                            ) : u.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setStudentStatusTarget({ user: u, nextStatus: 'suspended' })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setStudentStatusTarget({ user: u, nextStatus: 'active' })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md transition-colors"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Reactivate
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== ADMIN NOTIFICATIONS ==================== */}
      {section === 'notifications' && (
        <div className="space-y-6 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Administrator Inbox Alerts
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Live alerts for new student submissions and follow-up messages.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(notifications)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <CheckCheck className="w-4 h-4" />
                Mark all read
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {notifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No incoming administrator alerts yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={async () => {
                      if (!notif.read) await markNotificationRead(notif.id);
                      if (notif.submissionId) setSelectedSubmissionId(notif.submissionId);
                    }}
                    className={`w-full text-left px-6 py-4 transition-colors flex items-start justify-between gap-4 ${
                      notif.read
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        : 'bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/70 dark:hover:bg-blue-950/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs mb-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {notif.title}
                        </span>
                        {!notif.read && (
                          <span className="font-medium text-blue-700 dark:text-blue-400">
                            · Unread
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{notif.message}</p>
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

      {/* ==================== AUDIT & ACTIVITY LOGS ==================== */}
      {section === 'audit-logs' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Administrator Activity Logs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Append-only audit trail protected by Firestore Security Rules (cannot be edited or
              deleted).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {activityLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No audit events recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-4">Administrator</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-5">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {activityLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatTimestamp(log.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {log.actorName}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-3.5 px-5 text-slate-700 dark:text-slate-300">
                          {log.summary}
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

      {/* ==================== ADMIN UID REGISTRY ==================== */}
      {section === 'admin-access' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Assign Verified Admin UID
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Grant administrator permissions by adding a user&apos;s verified Firebase UID to
                the protected <code className="font-mono">/admins/{'{uid}'}</code> collection.
                Ordinary registration can never grant admin privileges.
              </p>
            </div>

            <form onSubmit={handleAddAdminUid} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-uid-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Verified Firebase UID
                </label>
                <input
                  id="admin-uid-input"
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Paste Firebase Auth UID"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-label-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Administrator Name / Role Label
                </label>
                <input
                  id="admin-label-input"
                  type="text"
                  required
                  value={newAdminLabel}
                  onChange={(e) => setNewAdminLabel(e.target.value)}
                  placeholder="e.g. Dean of Student Affairs"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-email-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Reference Email (Optional)
                </label>
                <input
                  id="admin-email-input"
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="admin@campus.edu"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingAdmin}
                className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50"
              >
                {savingAdmin ? 'Adding...' : 'Authorize Administrator UID'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Authorized Administrators
              </h2>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              <div className="px-6 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Primary Verified Owner
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {BOOTSTRAPPED_ADMIN_EMAIL} · Enforced via verified email token in Firestore
                    Security Rules
                  </p>
                </div>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  Bootstrapped
                </span>
              </div>

              {adminRegistry.map((entry) => (
                <div
                  key={entry.uid}
                  className="px-6 py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {entry.label}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {entry.uid} {entry.email ? `· ${entry.email}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdminToRevoke(entry)}
                    className="px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors whitespace-nowrap"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Submission Moderation Modal */}
      <SubmissionDetailModal
        submission={selectedSubmission}
        currentUser={profile}
        isAdminView={true}
        onClose={() => setSelectedSubmissionId(null)}
        onDeleted={() => setActionNotice('Submission deleted and logged in audit history.')}
      />

      {/* Delete Submission Confirmation */}
      <ConfirmDialog
        open={Boolean(submissionToDelete)}
        title="Delete Submission Permanently"
        description={
          submissionToDelete
            ? `Permanently delete "${submissionToDelete.title}" (${submissionToDelete.submissionCode})? This cannot be undone and will be logged.`
            : ''
        }
        confirmLabel="Delete Submission"
        destructive
        busy={deletingSubmission}
        onConfirm={handleConfirmDeleteSubmission}
        onCancel={() => setSubmissionToDelete(null)}
      />

      {/* Delete Announcement Confirmation */}
      <ConfirmDialog
        open={Boolean(announcementToDelete)}
        title="Delete Announcement"
        description={
          announcementToDelete
            ? `Remove announcement "${announcementToDelete.title}" permanently?`
            : ''
        }
        confirmLabel="Delete Announcement"
        destructive
        busy={deletingAnnouncement}
        onConfirm={handleConfirmDeleteAnnouncement}
        onCancel={() => setAnnouncementToDelete(null)}
      />

      {/* Suspend / Reactivate Student Confirmation */}
      <ConfirmDialog
        open={Boolean(studentStatusTarget)}
        title={
          studentStatusTarget?.nextStatus === 'suspended'
            ? 'Suspend Student Account'
            : 'Reactivate Student Account'
        }
        description={
          studentStatusTarget
            ? studentStatusTarget.nextStatus === 'suspended'
              ? `Suspend ${studentStatusTarget.user.displayName}? Firestore Security Rules will immediately block new submissions and replies from this account.`
              : `Restore full student submission privileges for ${studentStatusTarget.user.displayName}?`
            : ''
        }
        confirmLabel={
          studentStatusTarget?.nextStatus === 'suspended' ? 'Suspend Account' : 'Reactivate Account'
        }
        destructive={studentStatusTarget?.nextStatus === 'suspended'}
        busy={updatingStudent}
        onConfirm={handleConfirmStudentStatus}
        onCancel={() => setStudentStatusTarget(null)}
      />

      {/* Revoke Admin UID Confirmation */}
      <ConfirmDialog
        open={Boolean(adminToRevoke)}
        title="Revoke Administrator Access"
        description={
          adminToRevoke
            ? `Remove administrator privileges for "${adminToRevoke.label}" (${adminToRevoke.uid})?`
            : ''
        }
        confirmLabel="Revoke Access"
        destructive
        busy={revokingAdmin}
        onConfirm={handleRevokeAdmin}
        onCancel={() => setAdminToRevoke(null)}
      />
    </AppShell>
  );
}
