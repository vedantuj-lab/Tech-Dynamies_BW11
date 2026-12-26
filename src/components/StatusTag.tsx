import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';

interface StatusTagProps {
  status: string;
}

export const StatusTag: React.FC<StatusTagProps> = ({ status }) => {
  const norm = status.toLowerCase();

  if (
    norm === 'verified' ||
    norm === 'active' ||
    norm === 'approved' ||
    norm === 'accept' ||
    norm === 'resolved' ||
    norm === 'completed' ||
    norm === 'passed'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#143D2B]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    norm === 'denied' ||
    norm === 'revoked' ||
    norm === 'expired' ||
    norm === 'failed' ||
    norm === 'reject' ||
    norm === 'rejected' ||
    norm === 'escalated'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#991B1B]">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    norm === 'human_review' ||
    norm === 'under_human_review' ||
    norm === 'suspended' ||
    norm === 'partial' ||
    norm === 'stale_status_list' ||
    norm === 'open' ||
    norm === 'held'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#9A5B13]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (norm === 'missing_evidence' || norm === 'incomplete') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#7C2D12]">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#4A504B]">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};
