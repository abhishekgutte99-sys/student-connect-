import {
  Archive,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  XCircle,
} from 'lucide-react';
import { getStatusLabel, type SubmissionStatus } from '../types/campus';

interface StatusTextProps {
  status: SubmissionStatus;
}

export function StatusText({ status }: StatusTextProps) {
  const config: Record<
    SubmissionStatus,
    { colorClass: string; Icon: typeof Clock }
  > = {
    submitted: {
      colorClass: 'text-slate-700 dark:text-slate-300',
      Icon: Clock,
    },
    under_review: {
      colorClass: 'text-amber-700 dark:text-amber-400',
      Icon: Eye,
    },
    approved: {
      colorClass: 'text-emerald-700 dark:text-emerald-400',
      Icon: CheckCircle2,
    },
    rejected: {
      colorClass: 'text-rose-700 dark:text-rose-400',
      Icon: XCircle,
    },
    resolved: {
      colorClass: 'text-blue-700 dark:text-blue-400',
      Icon: FileCheck2,
    },
    archived: {
      colorClass: 'text-slate-500 dark:text-slate-400',
      Icon: Archive,
    },
  };

  const { colorClass, Icon } = config[status] || config.submitted;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{getStatusLabel(status)}</span>
    </span>
  );
}
