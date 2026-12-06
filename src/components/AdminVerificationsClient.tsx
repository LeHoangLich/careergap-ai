"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface VerificationItem {
  id: string;
  companyId: string;
  documentName: string;
  documentMime: string;
  status: string;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  company: {
    id: string;
    name: string;
    slug: string;
    taxCode: string | null;
    address: string | null;
    city: string;
    website: string | null;
    representativeName: string | null;
    verificationStatus: string;
    ownerId: string | null;
  };
  submittedBy: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    accountStatus: string;
  };
}

interface RecruiterItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  accountStatus: string;
  suspendedReason: string | null;
  company: {
    id: string;
    name: string;
    taxCode: string | null;
    verificationStatus: string;
  } | null;
}

interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  metadataJson: string;
  createdAt: string;
  admin: {
    name: string;
    email: string;
  };
}

interface AdminStats {
  totalUsers: number;
  suspendedUsers: number;
  verifiedCompanies: number;
  pendingCompanies: number;
  pendingJobs: number;
  flaggedJobs: number;
  pendingReports: number;
  totalApplications: number;
}

interface AdminJobItem {
  id: string;
  slug: string;
  title: string;
  isActive: boolean;
  moderationStatus: string;
  moderationReason: string | null;
  flaggedKeywords: string[];
  createdAt: string;
  company: {
    id: string;
    name: string;
    verificationStatus: string;
  };
}

interface AdminReportItem {
  id: string;
  reason: string;
  detail: string;
  status: string;
  resolutionNote: string | null;
  createdAt: string;
  job: {
    id: string;
    slug: string;
    title: string;
    isActive: boolean;
    moderationStatus: string;
    company: { id: string; name: string; ownerId: string | null };
    _count: { reports: number };
  };
  reporter: { id: string; name: string; email: string };
}

interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  adminTier: string | null;
  accountStatus: string;
  warningCount: number;
  suspendedReason: string | null;
  createdAt: string;
}

type AdminTab = "verifications" | "jobs" | "reports" | "users";

export function AdminVerificationsClient({
  isVi,
  adminTier = "moderator",
}: {
  isVi: boolean;
  adminTier?: string;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>("verifications");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [recruiters, setRecruiters] = useState<RecruiterItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [adminJobs, setAdminJobs] = useState<AdminJobItem[]>([]);
  const [adminReports, setAdminReports] = useState<AdminReportItem[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [suspendTarget, setSuspendTarget] = useState<{
    id: string;
    name: string;
    suspended: boolean;
  } | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const userSearchRef = useRef(userSearch);
  const userRoleFilterRef = useRef(userRoleFilter);
  const didMountUsersEffectRef = useRef(false);

  userSearchRef.current = userSearch;
  userRoleFilterRef.current = userRoleFilter;

  const loadUsers = useCallback(async (search: string, role: string) => {
    try {
      const userParams = new URLSearchParams();
      if (search.trim()) userParams.set("q", search.trim());
      if (role) userParams.set("role", role);
      const usersRes = await fetch(`/api/admin/users?${userParams.toString()}`, {
        cache: "no-store",
      });
      if (usersRes.ok) {
        const u = (await usersRes.json()) as { users?: AdminUserItem[] };
        setAdminUsers(u.users ?? []);
      }
    } catch {
      // Keep existing list on transient search error
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userParams = new URLSearchParams();
      if (userSearchRef.current.trim()) {
        userParams.set("q", userSearchRef.current.trim());
      }
      if (userRoleFilterRef.current) {
        userParams.set("role", userRoleFilterRef.current);
      }

      const [verRes, statsRes, jobsRes, reportsRes, usersRes] = await Promise.all([
        fetch("/api/admin/verifications", { cache: "no-store" }),
        fetch("/api/admin/stats", { cache: "no-store" }),
        fetch("/api/admin/jobs", { cache: "no-store" }),
        fetch("/api/admin/reports", { cache: "no-store" }),
        fetch(`/api/admin/users?${userParams.toString()}`, { cache: "no-store" }),
      ]);

      const verData = (await verRes.json()) as {
        verifications?: VerificationItem[];
        recruiters?: RecruiterItem[];
        auditLogs?: AuditLogItem[];
        error?: string;
      };
      if (!verRes.ok) {
        setError(verData.error || "Failed to load admin data.");
        return;
      }
      setVerifications(verData.verifications ?? []);
      setRecruiters(verData.recruiters ?? []);
      setAuditLogs(verData.auditLogs ?? []);

      if (statsRes.ok) {
        const s = (await statsRes.json()) as { stats?: AdminStats };
        setStats(s.stats ?? null);
      }
      if (jobsRes.ok) {
        const j = (await jobsRes.json()) as { jobs?: AdminJobItem[] };
        setAdminJobs(j.jobs ?? []);
      }
      if (reportsRes.ok) {
        const r = (await reportsRes.json()) as { reports?: AdminReportItem[] };
        setAdminReports(r.reports ?? []);
      }
      if (usersRes.ok) {
        const u = (await usersRes.json()) as { users?: AdminUserItem[] };
        setAdminUsers(u.users ?? []);
      }
    } catch {
      setError("Network error while loading admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleJobModeration = async (
    jobId: string,
    decision: "approve" | "reject" | "remove",
  ) => {
    const reason =
      decision === "approve"
        ? undefined
        : window.prompt(
            isVi ? "Nhập lý do kiểm duyệt:" : "Enter moderation reason:",
          ) ?? "";
    if (decision !== "approve" && !reason?.trim()) return;

    setBusyId(jobId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to moderate job.");
        return;
      }
      await loadData();
    } catch {
      setError("Network error.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReportAction = async (
    reportId: string,
    action: "dismiss" | "remove_job" | "warn_recruiter" | "suspend_recruiter",
  ) => {
    const resolutionNote =
      window.prompt(
        isVi ? "Nhập ghi chú xử lý:" : "Enter resolution note:",
        action === "dismiss" ? "No violation found" : "",
      ) ?? "";
    if (!resolutionNote.trim()) return;

    setBusyId(reportId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, resolutionNote }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to resolve report.");
        return;
      }
      await loadData();
    } catch {
      setError("Network error.");
    } finally {
      setBusyId(null);
    }
  };

  const handleUserAction = async (
    userId: string,
    action: "suspend" | "activate" | "soft_delete" | "set_admin_tier",
    newTier?: "super_admin" | "moderator",
  ) => {
    let reason: string | undefined;
    if (action === "suspend" || action === "soft_delete") {
      reason =
        window.prompt(isVi ? "Nhập lý do:" : "Enter reason:") ?? "";
      if (!reason.trim()) return;
    }

    setBusyId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason, adminTier: newTier }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to update user.");
        return;
      }
      await loadData();
    } catch {
      setError("Network error.");
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!didMountUsersEffectRef.current) {
      didMountUsersEffectRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void loadUsers(userSearch, userRoleFilter);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [userSearch, userRoleFilter, loadUsers]);

  const handleDecision = async (
    id: string,
    decision: "approve" | "reject",
    reason?: string,
  ) => {
    if (decision === "reject" && !reason?.trim()) {
      setError(
        isVi
          ? "Vui lòng nhập lý do từ chối."
          : "Rejection reason is required.",
      );
      return;
    }

    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/verifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: reason?.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to update verification.");
        return;
      }
      setRejectingId(null);
      setRejectReason("");
      await loadData();
    } catch {
      setError("Network error while updating verification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    if (suspendReason.trim().length < 3) {
      setError(
        isVi
          ? "Vui lòng nhập lý do (ít nhất 3 ký tự)."
          : "Reason is required (at least 3 characters).",
      );
      return;
    }

    setBusyId(suspendTarget.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/recruiters/${suspendTarget.id}/suspend`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            suspended: suspendTarget.suspended,
            reason: suspendReason.trim(),
          }),
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to update recruiter status.");
        return;
      }
      setSuspendTarget(null);
      setSuspendReason("");
      await loadData();
    } catch {
      setError("Network error while updating recruiter status.");
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (status: string) => {
    if (status === "approved" || status === "verified" || status === "active") {
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    }
    if (status === "rejected" || status === "suspended") {
      return "bg-red-100 text-red-800 border-red-200";
    }
    return "bg-amber-100 text-amber-800 border-amber-200";
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {isVi
            ? "Xét duyệt hồ sơ doanh nghiệp (MST & GPKD), quản lý trạng thái nhà tuyển dụng và theo dõi nhật ký hệ thống."
            : "Review company verification requests (MST & ERC), manage recruiter account status, and inspect audit logs."}
        </p>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{isVi ? "Làm mới" : "Refresh"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger"
        >
          {error}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
            <p className="text-xs font-medium text-muted">
              {isVi ? "Người dùng" : "Users"}
            </p>
            <p className="mt-1 text-2xl font-bold text-ink">{stats.totalUsers}</p>
            <p className="mt-0.5 text-xs text-muted">
              {stats.suspendedUsers} {isVi ? "bị khoá" : "suspended"}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
            <p className="text-xs font-medium text-muted">
              {isVi ? "Công ty" : "Companies"}
            </p>
            <p className="mt-1 text-2xl font-bold text-ink">
              {stats.verifiedCompanies}
            </p>
            <p className="mt-0.5 text-xs text-amber-600">
              {stats.pendingCompanies} {isVi ? "chờ duyệt" : "pending"}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
            <p className="text-xs font-medium text-muted">
              {isVi ? "Tin tuyển dụng" : "Jobs Moderation"}
            </p>
            <p className="mt-1 text-2xl font-bold text-ink">{stats.pendingJobs}</p>
            <p className="mt-0.5 text-xs text-amber-600">
              {stats.flaggedJobs} {isVi ? "bị gắn cờ" : "flagged"}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
            <p className="text-xs font-medium text-muted">
              {isVi ? "Báo cáo chờ xử lý" : "Pending Reports"}
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-600">
              {stats.pendingReports}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {stats.totalApplications} {isVi ? "ứng tuyển" : "applications"}
            </p>
          </div>
        </div>
      )}

      <div role="tablist" className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(
          [
            {
              id: "verifications",
              label: isVi ? "Xác thực Công ty" : "Company Verifications",
            },
            {
              id: "jobs",
              label: isVi ? "Kiểm duyệt Tin" : "Job Moderation",
            },
            {
              id: "reports",
              label: isVi ? "Báo cáo Vi phạm" : "Violation Reports",
            },
            {
              id: "users",
              label: isVi ? "Người dùng" : "Users",
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-brand-700 text-white"
                : "border border-line bg-card text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "verifications" && (
        <>

      {/* 1. Verification Requests */}
      <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
        <h2 className="text-lg font-bold text-ink">
          {isVi ? "Hồ sơ Xác minh Doanh nghiệp" : "Company Verification Requests"}
        </h2>

        {loading && verifications.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            {isVi ? "Đang tải..." : "Loading..."}
          </p>
        ) : verifications.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            {isVi
              ? "Chưa có yêu cầu xác minh nào."
              : "No verification requests yet."}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {verifications.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-ink">
                        {item.company.name}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadge(
                          item.status,
                        )}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-1.5 grid gap-1 text-xs text-muted sm:grid-cols-2 sm:gap-x-6">
                      <p>
                        <strong className="text-ink">MST:</strong>{" "}
                        {item.company.taxCode || "—"}
                      </p>
                      <p>
                        <strong className="text-ink">
                          {isVi ? "Người đại diện:" : "Representative:"}
                        </strong>{" "}
                        {item.company.representativeName || "—"}
                      </p>
                      <p>
                        <strong className="text-ink">
                          {isVi ? "Địa chỉ:" : "Address:"}
                        </strong>{" "}
                        {item.company.address || item.company.city}
                      </p>
                      <p>
                        <strong className="text-ink">
                          {isVi ? "Người nộp:" : "Submitted by:"}
                        </strong>{" "}
                        {item.submittedBy.name} ({item.submittedBy.email})
                      </p>
                    </div>
                    {item.rejectionReason && (
                      <p className="mt-2 text-xs font-medium text-danger">
                        {isVi ? "Lý do từ chối:" : "Rejection reason:"}{" "}
                        {item.rejectionReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/admin/verifications/${item.id}/document`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-50"
                    >
                      <FileText className="h-3.5 w-3.5 text-brand-700" />
                      <span>{item.documentName}</span>
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDecision(item.id, "approve")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isVi ? "Duyệt" : "Approve"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => {
                        setRejectingId(
                          rejectingId === item.id ? null : item.id,
                        );
                        setRejectReason("");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-danger/40 bg-danger/10 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{isVi ? "Từ chối" : "Reject"}</span>
                    </button>
                  </div>
                </div>

                {rejectingId === item.id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder={
                        isVi
                          ? "Nhập lý do từ chối (bắt buộc)..."
                          : "Enter rejection reason (required)..."
                      }
                      className="min-w-[240px] flex-1 rounded-lg border border-line bg-card px-3 py-1.5 text-xs text-ink focus:border-brand-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() =>
                        void handleDecision(item.id, "reject", rejectReason)
                      }
                      className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {isVi ? "Xác nhận từ chối" : "Confirm Reject"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Recruiters Management */}
      <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
        <h2 className="text-lg font-bold text-ink">
          {isVi ? "Quản lý Nhà tuyển dụng" : "Recruiter Accounts"}
        </h2>

        {suspendTarget && (
          <form
            onSubmit={(e) => void handleSuspendSubmit(e)}
            className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3"
          >
            <span className="text-xs font-semibold text-ink">
              {suspendTarget.suspended
                ? isVi
                  ? `Tạm khóa ${suspendTarget.name}:`
                  : `Suspend ${suspendTarget.name}:`
                : isVi
                  ? `Kích hoạt lại ${suspendTarget.name}:`
                  : `Reactivate ${suspendTarget.name}:`}
            </span>
            <input
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder={
                isVi ? "Nhập lý do (tối thiểu 3 ký tự)..." : "Enter reason..."
              }
              className="min-w-[220px] flex-1 rounded-lg border border-line bg-card px-3 py-1.5 text-xs text-ink"
            />
            <button
              type="submit"
              disabled={busyId === suspendTarget.id}
              className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              {isVi ? "Xác nhận" : "Confirm"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSuspendTarget(null);
                setSuspendReason("");
              }}
              className="rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-medium text-ink"
            >
              {isVi ? "Hủy" : "Cancel"}
            </button>
          </form>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Nhà tuyển dụng" : "Recruiter"}
                </th>
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Công ty / MST" : "Company / MST"}
                </th>
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Trạng thái" : "Status"}
                </th>
                <th className="py-2 text-right font-semibold">
                  {isVi ? "Hành động" : "Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recruiters.map((rec) => {
                const isSuspended = rec.accountStatus === "suspended";
                return (
                  <tr key={rec.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-ink">{rec.name}</p>
                      <p className="text-muted">{rec.email}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      {rec.company ? (
                        <div>
                          <p className="font-medium text-ink">
                            {rec.company.name}
                          </p>
                          <p className="text-muted">
                            MST: {rec.company.taxCode || "—"} (
                            {rec.company.verificationStatus})
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 font-semibold ${statusBadge(
                          rec.accountStatus,
                        )}`}
                      >
                        {rec.accountStatus}
                      </span>
                      {rec.suspendedReason && (
                        <p className="mt-1 text-danger">{rec.suspendedReason}</p>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => {
                          setSuspendTarget({
                            id: rec.id,
                            name: rec.name,
                            suspended: !isSuspended,
                          });
                          setSuspendReason("");
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
                          isSuspended
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20"
                        }`}
                      >
                        {isSuspended ? (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{isVi ? "Mở khóa" : "Reactivate"}</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{isVi ? "Tạm khóa" : "Suspend"}</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Recent Admin Audit Log */}
      <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
        <h2 className="text-lg font-bold text-ink">
          {isVi ? "Nhật ký Quản trị gần đây" : "Recent Admin Audit Log"}
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Thời gian" : "Time"}
                </th>
                <th className="py-2 pr-3 font-semibold">Admin</th>
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Hành động" : "Action"}
                </th>
                <th className="py-2 pr-3 font-semibold">
                  {isVi ? "Đối tượng" : "Target"}
                </th>
                <th className="py-2 font-semibold">
                  {isVi ? "Lý do" : "Reason"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3 text-ink">{log.admin.email}</td>
                  <td className="py-2 pr-3 font-mono text-ink">{log.action}</td>
                  <td className="py-2 pr-3 text-muted">
                    {log.targetType} ({log.targetId.slice(0, 8)}…)
                  </td>
                  <td className="py-2 text-muted">{log.reason || "—"}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-muted">
                    {isVi ? "Chưa có nhật ký nào." : "No audit logs yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}

      {activeTab === "jobs" && (
        <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
          <h2 className="text-lg font-bold text-ink">
            {isVi ? "Kiểm duyệt Tin tuyển dụng" : "Job Moderation"} ({adminJobs.length})
          </h2>
          <div className="mt-4 space-y-3">
            {adminJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{job.title}</span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                      {job.moderationStatus}
                    </span>
                    {!job.isActive && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        {isVi ? "Đã ẩn" : "Inactive"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {job.company.name}
                    {job.flaggedKeywords.length > 0 &&
                      ` • Flagged: ${job.flaggedKeywords.join(", ")}`}
                  </p>
                  {job.moderationReason && (
                    <p className="mt-1 text-xs text-rose-600">
                      {job.moderationReason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => void handleJobModeration(job.id, "approve")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isVi ? "Duyệt" : "Approve"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => void handleJobModeration(job.id, "reject")}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {isVi ? "Từ chối" : "Reject"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => void handleJobModeration(job.id, "remove")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {isVi ? "Gỡ tin" : "Remove"}
                  </button>
                </div>
              </div>
            ))}
            {adminJobs.length === 0 && (
              <p className="text-sm text-muted">
                {isVi ? "Không có tin nào." : "No jobs found."}
              </p>
            )}
          </div>
        </section>
      )}

      {activeTab === "reports" && (
        <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
          <h2 className="text-lg font-bold text-ink">
            {isVi ? "Báo cáo Vi phạm" : "Violation Reports"} ({adminReports.length})
          </h2>
          <div className="mt-4 space-y-3">
            {adminReports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{rep.job.title}</span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {rep.job.company.name} • {isVi ? "Lý do:" : "Reason:"} {rep.reason}
                  </p>
                  {rep.detail && (
                    <p className="mt-1 text-xs text-ink">{rep.detail}</p>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    {isVi ? "Người báo cáo:" : "Reporter:"} {rep.reporter.email}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportAction(rep.id, "dismiss")}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
                  >
                    {isVi ? "Bỏ qua" : "Dismiss"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportAction(rep.id, "remove_job")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {isVi ? "Gỡ tin" : "Remove Job"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportAction(rep.id, "warn_recruiter")}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {isVi ? "Cảnh cáo NTD" : "Warn Recruiter"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportAction(rep.id, "suspend_recruiter")}
                    className="rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
                  >
                    {isVi ? "Khoá NTD" : "Suspend Recruiter"}
                  </button>
                </div>
              </div>
            ))}
            {adminReports.length === 0 && (
              <p className="text-sm text-muted">
                {isVi ? "Chưa có báo cáo nào." : "No reports found."}
              </p>
            )}
          </div>
        </section>
      )}

      {activeTab === "users" && (
        <section className="rounded-2xl border border-line bg-card p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">
              {isVi ? "Quản lý Người dùng" : "User Management"} ({adminUsers.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={isVi ? "Tìm tên / email..." : "Search name / email..."}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs"
              />
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs"
              >
                <option value="">{isVi ? "Tất cả vai trò" : "All roles"}</option>
                <option value="candidate">candidate</option>
                <option value="recruiter">recruiter</option>
                <option value="admin">admin</option>
              </select>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {adminUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{u.name}</span>
                    <span className="text-xs text-muted">{u.email}</span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                      {u.role}
                      {u.adminTier ? ` (${u.adminTier})` : ""}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs ${statusBadge(u.accountStatus)}`}
                    >
                      {u.accountStatus}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {u.accountStatus !== "suspended" ? (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => void handleUserAction(u.id, "suspend")}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {isVi ? "Khoá" : "Suspend"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => void handleUserAction(u.id, "activate")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isVi ? "Mở khoá" : "Activate"}
                    </button>
                  )}
                  {adminTier === "super_admin" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => void handleUserAction(u.id, "soft_delete")}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isVi ? "Xoá mềm" : "Soft Delete"}
                      </button>
                      {u.role === "admin" && (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() =>
                            void handleUserAction(
                              u.id,
                              "set_admin_tier",
                              u.adminTier === "super_admin"
                                ? "moderator"
                                : "super_admin",
                            )
                          }
                          className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
                        >
                          {u.adminTier === "super_admin"
                            ? "Set Moderator"
                            : "Set Super Admin"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
